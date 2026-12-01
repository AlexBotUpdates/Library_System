'use strict';

const db = require('../config/db');
const { calculateOverdueFine } = require('./fineService');

async function borrowBook({ customerId, bookId, copyId, branchId, days = 14 }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const custRes = await client.query(
      `SELECT c.id, u.is_active
       FROM customer c
       JOIN app_user u ON u.id = c.user_id
       WHERE c.id = $1`,
      [customerId]
    );

    if (custRes.rowCount === 0) {
      const err = new Error('Customer account not found.');
      err.status = 404;
      throw err;
    }

    if (!custRes.rows[0].is_active) {
      const err = new Error('Customer account is deactivated.');
      err.status = 403;
      throw err;
    }

    const fineRes = await client.query(
      `SELECT COUNT(*)::int AS unpaid_fines, COALESCE(SUM(amount), 0)::numeric AS total_due
       FROM fine
       WHERE customer_id = $1 AND status = 'UNPAID'`,
      [customerId]
    );
    if (parseFloat(fineRes.rows[0].total_due) > 500) {
      const err = new Error(
        `Borrowing blocked: outstanding unpaid fines totaling INR ${fineRes.rows[0].total_due}. Please clear fines first.`
      );
      err.status = 403;
      throw err;
    }

    let allocatedCopyId = copyId;
    let allocatedBranchId = branchId;

    if (copyId) {
      const copyRes = await client.query(
        `SELECT bc.id, bc.book_id, bc.branch_id, bc.status, bc.is_active
         FROM book_copy bc
         WHERE bc.id = $1
         FOR UPDATE`,
        [copyId]
      );

      if (copyRes.rowCount === 0) {
        const err = new Error('Requested book copy not found.');
        err.status = 404;
        throw err;
      }

      const copy = copyRes.rows[0];
      if (!copy.is_active || copy.status !== 'AVAILABLE') {
        const err = new Error(`Copy is currently unavailable (Status: ${copy.status}).`);
        err.status = 409;
        throw err;
      }

      const activeIssueRes = await client.query(
        `SELECT id FROM issue
         WHERE copy_id = $1 AND status IN ('ACTIVE', 'OVERDUE')
         FOR UPDATE`,
        [copyId]
      );

      if (activeIssueRes.rowCount > 0) {
        const err = new Error('Copy is already actively issued.');
        err.status = 409;
        throw err;
      }

      allocatedBranchId = copy.branch_id;
    } else {
      if (!bookId) {
        const err = new Error('Either bookId or copyId must be provided.');
        err.status = 400;
        throw err;
      }

      const findCopySql = `
        SELECT bc.id, bc.branch_id
        FROM book_copy bc
        WHERE bc.book_id = $1
          AND bc.is_active = TRUE
          AND bc.status = 'AVAILABLE'
          ${branchId ? 'AND bc.branch_id = $2' : ''}
          AND NOT EXISTS (
            SELECT 1 FROM issue i
            WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
          )
        ORDER BY bc.id ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
      const findParams = branchId ? [bookId, branchId] : [bookId];
      const availRes = await client.query(findCopySql, findParams);

      if (availRes.rowCount === 0) {
        const err = new Error('No available copies found for the selected book.');
        err.status = 409;
        throw err;
      }

      allocatedCopyId = availRes.rows[0].id;
      allocatedBranchId = availRes.rows[0].branch_id;
    }

    await client.query(
      `UPDATE book_copy SET status = 'ISSUED', updated_at = NOW() WHERE id = $1`,
      [allocatedCopyId]
    );

    const loanDurationDays = Math.max(1, parseInt(days, 10) || 14);
    const insertIssueSql = `
      INSERT INTO issue (
        customer_id, copy_id, branch_id, issued_at, due_at, status
      ) VALUES (
        $1, $2, $3, NOW(), NOW() + ($4 || ' days')::interval, 'ACTIVE'
      )
      RETURNING *
    `;

    const issueRes = await client.query(insertIssueSql, [
      customerId,
      allocatedCopyId,
      allocatedBranchId,
      loanDurationDays,
    ]);

    const createdIssue = issueRes.rows[0];

    await client.query('COMMIT');

    return getIssueById(createdIssue.id, { customerId, role: 'LIBRARIAN' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function renewIssue({ issueId, customerId, role, extensionDays = 14 }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const issueRes = await client.query(
      `SELECT * FROM issue WHERE id = $1 FOR UPDATE`,
      [issueId]
    );

    if (issueRes.rowCount === 0) {
      const err = new Error('Issue record not found.');
      err.status = 404;
      throw err;
    }

    const issue = issueRes.rows[0];

    if (role === 'CUSTOMER' && issue.customer_id !== customerId) {
      const err = new Error('Forbidden: cannot renew another customer issue.');
      err.status = 403;
      throw err;
    }

    if (issue.status !== 'ACTIVE') {
      const err = new Error(`Cannot renew issue with status: ${issue.status}.`);
      err.status = 400;
      throw err;
    }

    if (new Date(issue.due_at) < new Date()) {
      const err = new Error('Overdue books cannot be renewed online. Please return or contact librarian.');
      err.status = 409;
      throw err;
    }

    const extDays = Math.max(1, Math.min(30, parseInt(extensionDays, 10) || 14));
    const updateRes = await client.query(
      `UPDATE issue
       SET due_at = due_at + ($1 || ' days')::interval, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [extDays, issueId]
    );

    await client.query('COMMIT');

    return getIssueById(issueId, { customerId, role });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function listIssues({
  customerId,
  role,
  status,
  bookId,
  branchId,
  isOverdue,
  limit = 20,
  offset = 0,
}) {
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
    conditions.push(`i.status = $${pIdx++}`);
    params.push(status);
  }

  if (bookId) {
    conditions.push(`bc.book_id = $${pIdx++}`);
    params.push(parseInt(bookId, 10));
  }

  if (branchId) {
    conditions.push(`i.branch_id = $${pIdx++}`);
    params.push(parseInt(branchId, 10));
  }

  if (isOverdue === 'true' || isOverdue === true) {
    conditions.push(`i.status = 'ACTIVE' AND i.due_at < NOW()`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM issue i
    JOIN book_copy bc ON bc.id = i.copy_id
    ${whereClause}
  `;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      i.id,
      i.customer_id,
      c.full_name AS customer_name,
      u.email AS customer_email,
      i.copy_id,
      bc.barcode AS copy_barcode,
      bc.condition AS copy_condition,
      b.id AS book_id,
      b.title AS book_title,
      b.isbn AS book_isbn,
      b.language AS book_language,
      b.cover_url AS book_cover_url,
      i.branch_id,
      lb.name AS branch_name,
      i.issued_at,
      i.due_at,
      i.returned_at,
      i.status,
      i.created_at,
      i.updated_at,
      (i.status = 'ACTIVE' AND i.due_at < NOW()) AS is_overdue,
      COALESCE(
        (SELECT json_agg(json_build_object(
          'id', rt.id,
          'status', rt.status,
          'dropboxId', rt.dropbox_id,
          'initiatedAt', rt.initiated_at,
          'depositedAt', rt.deposited_at
        ))
        FROM return_transaction rt
        WHERE rt.issue_id = i.id), '[]'::json
      ) AS return_transactions,
      COALESCE(
        (SELECT json_agg(json_build_object(
          'id', f.id,
          'amount', f.amount,
          'status', f.status,
          'reason', f.reason
        ))
        FROM fine f
        WHERE f.issue_id = i.id), '[]'::json
      ) AS fines
    FROM issue i
    JOIN customer c ON c.id = i.customer_id
    JOIN app_user u ON u.id = c.user_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = i.branch_id
    ${whereClause}
    ORDER BY i.issued_at DESC
    LIMIT $${pIdx++} OFFSET $${pIdx++}
  `;

  const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
  const dataParams = [...params, parsedLimit, parsedOffset];

  const dataRes = await db.query(dataSql, dataParams);

  const items = dataRes.rows.map((row) => {
    if (row.status === 'ACTIVE' && row.is_overdue) {
      const calc = calculateOverdueFine(row.due_at, new Date());
      row.accrued_fine = calc.amount;
      row.overdue_days = calc.overdueDays;
    } else {
      row.accrued_fine = '0.00';
      row.overdue_days = 0;
    }
    return row;
  });

  return {
    items,
    pagination: {
      total,
      limit: parsedLimit,
      offset: parsedOffset,
      page: Math.floor(parsedOffset / parsedLimit) + 1,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

async function getIssueById(id, { customerId, role }) {
  const sql = `
    SELECT
      i.id,
      i.customer_id,
      c.full_name AS customer_name,
      u.email AS customer_email,
      c.phone AS customer_phone,
      i.copy_id,
      bc.barcode AS copy_barcode,
      bc.condition AS copy_condition,
      b.id AS book_id,
      b.title AS book_title,
      b.isbn AS book_isbn,
      b.language AS book_language,
      b.cover_url AS book_cover_url,
      i.branch_id,
      lb.name AS branch_name,
      i.issued_at,
      i.due_at,
      i.returned_at,
      i.status,
      i.created_at,
      i.updated_at,
      (i.status = 'ACTIVE' AND i.due_at < NOW()) AS is_overdue,
      COALESCE(
        (SELECT json_agg(json_build_object(
          'id', rt.id,
          'status', rt.status,
          'dropboxId', rt.dropbox_id,
          'initiatedAt', rt.initiated_at,
          'depositedAt', rt.deposited_at,
          'completedAt', rt.completed_at
        ))
        FROM return_transaction rt
        WHERE rt.issue_id = i.id), '[]'::json
      ) AS return_transactions,
      COALESCE(
        (SELECT json_agg(json_build_object(
          'id', f.id,
          'amount', f.amount,
          'status', f.status,
          'reason', f.reason,
          'assessedAt', f.assessed_at
        ))
        FROM fine f
        WHERE f.issue_id = i.id), '[]'::json
      ) AS fines
    FROM issue i
    JOIN customer c ON c.id = i.customer_id
    JOIN app_user u ON u.id = c.user_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = i.branch_id
    WHERE i.id = $1
  `;

  const res = await db.query(sql, [id]);
  if (res.rowCount === 0) return null;

  const issue = res.rows[0];

  if (role === 'CUSTOMER' && issue.customer_id !== customerId) {
    const err = new Error('Forbidden: cannot access another customer records.');
    err.status = 403;
    throw err;
  }

  if (issue.status === 'ACTIVE' && issue.is_overdue) {
    const calc = calculateOverdueFine(issue.due_at, new Date());
    issue.accrued_fine = calc.amount;
    issue.overdue_days = calc.overdueDays;
  } else {
    issue.accrued_fine = '0.00';
    issue.overdue_days = 0;
  }

  return issue;
}

module.exports = {
  borrowBook,
  renewIssue,
  listIssues,
  getIssueById,
};
