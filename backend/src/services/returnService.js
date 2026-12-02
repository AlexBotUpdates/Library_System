'use strict';

const crypto = require('crypto');
const db = require('../config/db');
const { calculateOverdueFine, assessFine } = require('./fineService');

function generateReturnToken() {
  const plainCode = crypto.randomBytes(3).toString('hex').toUpperCase();
  const hash = crypto.createHash('sha256').update(plainCode).digest('hex');
  return { plainCode, hash };
}

function hashReturnCode(code) {
  return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

async function initiateReturn({ issueId, customerId, role, dropboxId }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const issueRes = await client.query(
      `SELECT i.*, bc.book_id
       FROM issue i
       JOIN book_copy bc ON bc.id = i.copy_id
       WHERE i.id = $1
       FOR UPDATE`,
      [issueId]
    );

    if (issueRes.rowCount === 0) {
      const err = new Error('Issue record not found.');
      err.status = 404;
      throw err;
    }

    const issue = issueRes.rows[0];

    if (role === 'CUSTOMER' && issue.customer_id !== customerId) {
      const err = new Error('Forbidden: cannot initiate return for another customer issue.');
      err.status = 403;
      throw err;
    }

    if (issue.status === 'RETURNED' || issue.status === 'CANCELLED') {
      const err = new Error(`Issue has already been resolved (Status: ${issue.status}).`);
      err.status = 409;
      throw err;
    }

    const activeDeliveryRes = await client.query(
      `SELECT id, status
       FROM delivery
       WHERE issue_id = $1 AND status NOT IN ('DELIVERED', 'CANCELLED')`,
      [issueId]
    );

    if (activeDeliveryRes.rowCount > 0) {
      const err = new Error(
        `Smart dropbox return is blocked while a courier delivery is active (Status: ${activeDeliveryRes.rows[0].status}).`
      );
      err.status = 409;
      throw err;
    }

    const activeRtRes = await client.query(
      `SELECT id, status, code_expires_at
       FROM return_transaction
       WHERE issue_id = $1 AND status NOT IN ('RETURN_COMPLETED', 'CANCELLED')`,
      [issueId]
    );

    if (activeRtRes.rowCount > 0) {
      const activeRt = activeRtRes.rows[0];
      if (
        ['RETURN_REQUESTED', 'DROPBOX_SELECTED', 'AWAITING_DEPOSIT'].includes(activeRt.status) &&
        new Date(activeRt.code_expires_at) < new Date()
      ) {
        await client.query(
          `UPDATE return_transaction
           SET status = 'CANCELLED', cancelled_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [activeRt.id]
        );
      } else {
        const err = new Error(
          `An active return process is already pending (Status: ${activeRt.status}).`
        );
        err.status = 409;
        throw err;
      }
    }

    if (dropboxId) {
      const dropRes = await client.query(
        `SELECT id, is_active FROM dropbox WHERE id = $1`,
        [dropboxId]
      );
      if (dropRes.rowCount === 0 || !dropRes.rows[0].is_active) {
        const err = new Error('Selected dropbox is inactive or not found.');
        err.status = 404;
        throw err;
      }
    }

    const { plainCode, hash } = generateReturnToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const initialStatus = dropboxId ? 'DROPBOX_SELECTED' : 'RETURN_REQUESTED';

    const insertSql = `
      INSERT INTO return_transaction (
        issue_id, dropbox_id, return_code_hash, code_expires_at, status, initiated_at
      ) VALUES ($1, $2, $3, $4, $5, NOW())
      RETURNING *
    `;

    const rtRes = await client.query(insertSql, [
      issueId,
      dropboxId || null,
      hash,
      expiresAt,
      initialStatus,
    ]);

    const returnTx = rtRes.rows[0];

    await client.query('COMMIT');

    return {
      returnTransaction: returnTx,
      returnCode: plainCode,
      expiresAt,
      instruction:
        'Deposit book at the selected dropbox within 24 hours and enter this Return Code on the deposit terminal.',
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function verifyDropboxDeposit({ returnCode, dropboxId }) {
  if (!returnCode || !returnCode.trim()) {
    const err = new Error('Return code is required.');
    err.status = 400;
    throw err;
  }

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const codeHash = hashReturnCode(returnCode);

    const rtRes = await client.query(
      `SELECT rt.*, i.customer_id, i.due_at, i.copy_id
       FROM return_transaction rt
       JOIN issue i ON i.id = rt.issue_id
       WHERE rt.return_code_hash = $1
         AND rt.status IN ('RETURN_REQUESTED', 'DROPBOX_SELECTED', 'AWAITING_DEPOSIT')
       FOR UPDATE`,
      [codeHash]
    );

    if (rtRes.rowCount === 0) {
      const err = new Error('Invalid or already used return code.');
      err.status = 400;
      throw err;
    }

    const rt = rtRes.rows[0];

    if (new Date(rt.code_expires_at) < new Date()) {
      const err = new Error('Return code has expired. Please initiate a new return request.');
      err.status = 410;
      throw err;
    }

    const depositedAt = new Date();

    const updateRtRes = await client.query(
      `UPDATE return_transaction
       SET status = 'IN_DROPBOX',
           deposited_at = $1,
           dropbox_id = COALESCE($2, dropbox_id),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [depositedAt, dropboxId || null, rt.id]
    );

    let assessedFine = null;
    if (depositedAt > new Date(rt.due_at)) {
      const { amount, overdueDays } = calculateOverdueFine(rt.due_at, depositedAt);
      assessedFine = await assessFine(client, {
        issueId: rt.issue_id,
        customerId: rt.customer_id,
        amount,
        reason: `Overdue late return (${overdueDays} days late). Clock stopped at verified deposit: ${depositedAt.toISOString()}`,
      });
    }

    await client.query('COMMIT');

    return {
      success: true,
      message: 'Deposit verified. Status updated to IN_DROPBOX. Fine accrual stopped.',
      depositedAt,
      returnTransaction: updateRtRes.rows[0],
      fine: assessedFine,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function collectFromDropbox(returnTransactionId) {
  const res = await db.query(
    `UPDATE return_transaction
     SET status = 'COLLECTED', collected_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND status = 'IN_DROPBOX'
     RETURNING *`,
    [returnTransactionId]
  );

  if (res.rowCount === 0) {
    const err = new Error('Return transaction not in IN_DROPBOX status.');
    err.status = 400;
    throw err;
  }

  return res.rows[0];
}

async function receiveAtBranch(returnTransactionId) {
  const res = await db.query(
    `UPDATE return_transaction
     SET status = 'RECEIVED_AT_BRANCH', received_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND status = 'COLLECTED'
     RETURNING *`,
    [returnTransactionId]
  );

  if (res.rowCount === 0) {
    const err = new Error('Return transaction not in COLLECTED status.');
    err.status = 400;
    throw err;
  }

  return res.rows[0];
}

async function completeReturnInspection({
  returnTransactionId,
  copyCondition = 'GOOD',
  conditionNotes,
}) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const rtRes = await client.query(
      `SELECT rt.*, i.copy_id, i.due_at, i.customer_id
       FROM return_transaction rt
       JOIN issue i ON i.id = rt.issue_id
       WHERE rt.id = $1
       FOR UPDATE`,
      [returnTransactionId]
    );

    if (rtRes.rowCount === 0) {
      const err = new Error('Return transaction not found.');
      err.status = 404;
      throw err;
    }

    const rt = rtRes.rows[0];
    if (rt.status === 'RETURN_COMPLETED') {
      const err = new Error('Return transaction is already completed.');
      err.status = 409;
      throw err;
    }

    const completedAt = new Date();
    const effectiveReturnAt = rt.deposited_at || completedAt;

    const updatedRtRes = await client.query(
      `UPDATE return_transaction
       SET status = 'RETURN_COMPLETED', completed_at = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [completedAt, rt.id]
    );

    await client.query(
      `UPDATE issue
       SET status = 'RETURNED', returned_at = $1, updated_at = NOW()
       WHERE id = $2`,
      [effectiveReturnAt, rt.issue_id]
    );

    const nextStatus = copyCondition === 'DAMAGED' ? 'MAINTENANCE' : 'AVAILABLE';
    await client.query(
      `UPDATE book_copy
       SET status = $1, condition = $2, updated_at = NOW()
       WHERE id = $3`,
      [nextStatus, copyCondition, rt.copy_id]
    );

    let finalFine = null;
    if (new Date(effectiveReturnAt) > new Date(rt.due_at)) {
      const { amount, overdueDays } = calculateOverdueFine(rt.due_at, effectiveReturnAt);
      finalFine = await assessFine(client, {
        issueId: rt.issue_id,
        customerId: rt.customer_id,
        amount,
        reason: `Late return completed (${overdueDays} days overdue). Accrual stopped at ${effectiveReturnAt.toISOString()}`,
      });
    }

    await client.query('COMMIT');

    return {
      returnTransaction: updatedRtRes.rows[0],
      fine: finalFine,
      copyStatus: 'AVAILABLE',
      copyCondition,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function directDeskReturn({ issueId, copyCondition = 'GOOD' }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const issueRes = await client.query(
      `SELECT * FROM issue WHERE id = $1 FOR UPDATE`,
      [issueId]
    );

    if (issueRes.rowCount === 0) {
      const err = new Error('Issue not found.');
      err.status = 404;
      throw err;
    }

    const issue = issueRes.rows[0];
    if (issue.status === 'RETURNED') {
      const err = new Error('Issue has already been returned.');
      err.status = 409;
      throw err;
    }

    const returnTime = new Date();

    await client.query(
      `UPDATE issue SET status = 'RETURNED', returned_at = $1, updated_at = NOW() WHERE id = $2`,
      [returnTime, issue.id]
    );

    const nextStatus = copyCondition === 'DAMAGED' ? 'MAINTENANCE' : 'AVAILABLE';
    await client.query(
      `UPDATE book_copy SET status = $1, condition = $2, updated_at = NOW() WHERE id = $3`,
      [nextStatus, copyCondition, issue.copy_id]
    );

    let fine = null;
    if (returnTime > new Date(issue.due_at)) {
      const { amount, overdueDays } = calculateOverdueFine(issue.due_at, returnTime);
      fine = await assessFine(client, {
        issueId: issue.id,
        customerId: issue.customer_id,
        amount,
        reason: `In-person desk return (${overdueDays} days late). Returned: ${returnTime.toISOString()}`,
      });
    }

    await client.query('COMMIT');

    return {
      issueId: issue.id,
      status: 'RETURNED',
      returnedAt: returnTime,
      fine,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function listReturns({ customerId, role, status, limit = 50, offset = 0 }) {
  const conditions = [];
  const params = [];
  let pIdx = 1;

  if (role === 'CUSTOMER') {
    conditions.push(`i.customer_id = $${pIdx++}`);
    params.push(customerId);
  } else if (customerId) {
    conditions.push(`i.customer_id = $${pIdx++}`);
    params.push(parseInt(customerId, 10));
  }

  if (status) {
    conditions.push(`rt.status = $${pIdx++}`);
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM return_transaction rt
    JOIN issue i ON i.id = rt.issue_id
    ${whereClause}
  `;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      rt.id,
      rt.issue_id,
      rt.dropbox_id,
      d.label AS dropbox_label,
      i.customer_id,
      c.full_name AS customer_name,
      b.title AS book_title,
      bc.barcode AS copy_barcode,
      rt.status,
      rt.code_expires_at,
      rt.initiated_at,
      rt.deposited_at,
      rt.collected_at,
      rt.received_at,
      rt.completed_at,
      rt.cancelled_at,
      rt.created_at,
      rt.updated_at
    FROM return_transaction rt
    JOIN issue i ON i.id = rt.issue_id
    JOIN customer c ON c.id = i.customer_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    LEFT JOIN dropbox d ON d.id = rt.dropbox_id
    ${whereClause}
    ORDER BY rt.initiated_at DESC
    LIMIT $${pIdx++} OFFSET $${pIdx++}
  `;

  const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
  const dataParams = [...params, parsedLimit, parsedOffset];

  const dataRes = await db.query(dataSql, dataParams);

  return {
    items: dataRes.rows,
    pagination: {
      total,
      limit: parsedLimit,
      offset: parsedOffset,
      page: Math.floor(parsedOffset / parsedLimit) + 1,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

module.exports = {
  initiateReturn,
  verifyDropboxDeposit,
  collectFromDropbox,
  receiveAtBranch,
  completeReturnInspection,
  directDeskReturn,
  listReturns,
};
