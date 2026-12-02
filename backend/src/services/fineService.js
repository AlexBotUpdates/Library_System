'use strict';

const crypto = require('crypto');
const db = require('../config/db');

const SYSTEM_CURRENCY = (process.env.SYSTEM_CURRENCY || 'INR').trim().toUpperCase();

const FINE_BLOCK_THRESHOLD_PAISE = Math.round(
  parseFloat(process.env.FINE_BLOCK_THRESHOLD_INR || '500.00') * 100
);

function getDailyFineRatePaise() {
  const rateFloat = parseFloat(process.env.DAILY_FINE_RATE_INR || '10.00');
  const safeRate = (isNaN(rateFloat) || rateFloat < 0) ? 10.00 : rateFloat;
  return Math.round(safeRate * 100);
}

function toSafePaise(raw) {
  const f = parseFloat(raw);
  if (isNaN(f) || f < 0) {
    const err = new Error(`Invalid monetary amount: "${raw}".`);
    err.status = 400;
    throw err;
  }
  const rounded = Math.round(f * 100);
  const reformatted = (rounded / 100).toFixed(2);
  if (Math.abs(parseFloat(reformatted) - f) > 0.001) {
    const err = new Error(
      `Amount "${f}" has sub-paisa precision and cannot be safely stored. Use at most 2 decimal places.`
    );
    err.status = 422;
    throw err;
  }
  return { paise: rounded, formatted: reformatted };
}

function calculateOverdueFine(dueAt, stopAt = new Date()) {
  const dueDate  = new Date(dueAt);
  const stopDate = new Date(stopAt);

  if (stopDate <= dueDate) {
    return {
      overdueDays: 0,
      amount: '0.00',
      dailyRate: (getDailyFineRatePaise() / 100).toFixed(2),
    };
  }

  const diffMs       = stopDate.getTime() - dueDate.getTime();
  const overdueDays  = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const dailyRatePaise = getDailyFineRatePaise();
  const totalPaise   = overdueDays * dailyRatePaise;

  return {
    overdueDays,
    amount: (totalPaise / 100).toFixed(2),
    dailyRate: (dailyRatePaise / 100).toFixed(2),
  };
}

async function assessFine(clientOrDb, { issueId, customerId, amount, reason }) {
  let safePaise;
  try {
    safePaise = toSafePaise(amount);
  } catch (e) {
    if (e.status === 422 || e.status === 400) throw e;
    return null;
  }
  if (safePaise.paise <= 0) return null;

  const formattedAmount = safePaise.formatted;

  const existing = await clientOrDb.query(
    `SELECT id, amount, status FROM fine WHERE issue_id = $1 FOR UPDATE`,
    [issueId]
  );

  if (existing.rowCount > 0) {
    const currentFine = existing.rows[0];
    if (currentFine.status === 'PAID' || currentFine.status === 'WAIVED') {
      return currentFine;
    }
    const updateRes = await clientOrDb.query(
      `UPDATE fine
       SET amount = $1, reason = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [formattedAmount, reason, currentFine.id]
    );
    return updateRes.rows[0];
  }

  const insertRes = await clientOrDb.query(
    `INSERT INTO fine (issue_id, customer_id, amount, reason, status, currency)
     VALUES ($1, $2, $3, $4, 'UNPAID', $5)
     RETURNING *`,
    [issueId, customerId, formattedAmount, reason, SYSTEM_CURRENCY]
  );
  return insertRes.rows[0];
}

async function listFines({ customerId, role, status, limit = 50, offset = 0 }) {
  const conditions = [];
  const params = [];
  let pIdx = 1;

  if (role === 'CUSTOMER') {
    conditions.push(`f.customer_id = $${pIdx++}`);
    params.push(customerId);
  } else if (customerId) {
    conditions.push(`f.customer_id = $${pIdx++}`);
    params.push(parseInt(customerId, 10));
  }

  if (status) {
    const allowed = ['UNPAID', 'PAID', 'WAIVED'];
    if (!allowed.includes(status)) {
      const err = new Error(`Invalid fine status filter "${status}". Must be one of: ${allowed.join(', ')}.`);
      err.status = 400;
      throw err;
    }
    conditions.push(`f.status = $${pIdx++}`);
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*)::int AS total FROM fine f ${whereClause}`;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const parsedLimit  = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);

  const dataSql = `
    SELECT
      f.id,
      f.issue_id,
      f.customer_id,
      c.full_name       AS customer_name,
      b.title           AS book_title,
      bc.barcode        AS copy_barcode,
      f.amount::text    AS amount,
      f.currency,
      f.reason,
      f.status,
      f.assessed_at,
      f.updated_at,
      p.id              AS payment_id,
      p.method          AS payment_method,
      p.paid_at         AS payment_date,
      p.reference       AS payment_reference
    FROM fine f
    JOIN customer   c  ON c.id  = f.customer_id
    JOIN issue      i  ON i.id  = f.issue_id
    JOIN book_copy  bc ON bc.id = i.copy_id
    JOIN book       b  ON b.id  = bc.book_id
    LEFT JOIN payment p ON p.fine_id = f.id AND p.status = 'COMPLETED'
    ${whereClause}
    ORDER BY f.assessed_at DESC
    LIMIT $${pIdx++} OFFSET $${pIdx++}
  `;

  const dataParams = [...params, parsedLimit, parsedOffset];
  const dataRes    = await db.query(dataSql, dataParams);

  return {
    items: dataRes.rows,
    pagination: {
      total,
      limit:      parsedLimit,
      offset:     parsedOffset,
      page:       Math.floor(parsedOffset / parsedLimit) + 1,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

async function payFine({ fineId, customerId, role, amount, method = 'SIMULATED', reference }) {
  const VALID_METHODS = ['CASH', 'UPI', 'CARD', 'SIMULATED'];
  const resolvedMethod = (method && VALID_METHODS.includes(method)) ? method : 'SIMULATED';

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const fineRes = await client.query(
      `SELECT * FROM fine WHERE id = $1 FOR UPDATE`,
      [fineId]
    );

    if (fineRes.rowCount === 0) {
      const err = new Error('Fine record not found.');
      err.status = 404;
      throw err;
    }

    const fine = fineRes.rows[0];

    if (role === 'CUSTOMER' && fine.customer_id !== customerId) {
      const err = new Error('Forbidden: cannot settle fines belonging to another customer.');
      err.status = 403;
      throw err;
    }

    if (fine.status === 'PAID') {
      const err = new Error('This fine has already been paid and settled.');
      err.status = 409;
      throw err;
    }

    if (fine.status === 'WAIVED') {
      const err = new Error('This fine has been administratively waived and requires no payment.');
      err.status = 409;
      throw err;
    }

    const { paise: fineAmountPaise } = toSafePaise(fine.amount);
    let payAmountPaise;
    if (amount !== undefined && amount !== null && amount !== '') {
      const { paise } = toSafePaise(amount);
      payAmountPaise = paise;
    } else {
      payAmountPaise = fineAmountPaise;
    }

    if (payAmountPaise <= 0) {
      const err = new Error('Payment amount must be greater than zero.');
      err.status = 400;
      throw err;
    }

    if (payAmountPaise < fineAmountPaise) {
      const err = new Error(
        `Partial payments are not permitted. Full settlement of ${SYSTEM_CURRENCY} ` +
        `${(fineAmountPaise / 100).toFixed(2)} is required.`
      );
      err.status = 422;
      throw err;
    }

    const formattedPayAmount = (payAmountPaise / 100).toFixed(2);
    const paymentRef = (reference && reference.trim())
      ? reference.trim()
      : `SIM-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const currency = (fine.currency && fine.currency.trim()) ? fine.currency.trim().toUpperCase() : SYSTEM_CURRENCY;

    const paymentRes = await client.query(
      `INSERT INTO payment (
        fine_id, customer_id, amount, currency, method, reference, status, paid_at
      ) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', NOW())
      RETURNING *`,
      [fine.id, fine.customer_id, formattedPayAmount, currency, resolvedMethod, paymentRef]
    );

    const updatedFineRes = await client.query(
      `UPDATE fine
       SET status = 'PAID', updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [fine.id]
    );

    await client.query('COMMIT');

    return {
      success: true,
      settledFine: updatedFineRes.rows[0],
      paymentTransaction: paymentRes.rows[0],
      gatewaySimulation: {
        method:    resolvedMethod,
        reference: paymentRef,
        status:    'COMPLETED',
        note:      'Labelled development simulated payment workflow; no real monetary transfer performed.',
      },
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function payAllFines({ customerId, method = 'SIMULATED', reference }) {
  const VALID_METHODS = ['CASH', 'UPI', 'CARD', 'SIMULATED'];
  const resolvedMethod = (method && VALID_METHODS.includes(method)) ? method : 'SIMULATED';

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const finesRes = await client.query(
      `SELECT * FROM fine
       WHERE customer_id = $1 AND status = 'UNPAID'
       ORDER BY id ASC
       FOR UPDATE`,
      [customerId]
    );

    if (finesRes.rowCount === 0) {
      const err = new Error('No outstanding unpaid fines found for this account.');
      err.status = 404;
      throw err;
    }

    const unpaidFines = finesRes.rows;
    let totalSettledPaise = 0;
    const settledPayments = [];
    const baseRef = (reference && reference.trim())
      ? reference.trim()
      : `SIM-ALL-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    for (let i = 0; i < unpaidFines.length; i++) {
      const fine = unpaidFines[i];
      const { paise: finePaise, formatted: formattedAmount } = toSafePaise(fine.amount);
      totalSettledPaise += finePaise;
      const fineRef = `${baseRef}-${i + 1}`;
      const currency = (fine.currency && fine.currency.trim()) ? fine.currency.trim().toUpperCase() : SYSTEM_CURRENCY;

      const payRes = await client.query(
        `INSERT INTO payment (
          fine_id, customer_id, amount, currency, method, reference, status, paid_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', NOW())
        RETURNING *`,
        [fine.id, fine.customer_id, formattedAmount, currency, resolvedMethod, fineRef]
      );

      await client.query(
        `UPDATE fine SET status = 'PAID', updated_at = NOW() WHERE id = $1`,
        [fine.id]
      );

      settledPayments.push(payRes.rows[0]);
    }

    await client.query('COMMIT');

    return {
      success:            true,
      finesSettledCount:  unpaidFines.length,
      totalAmountSettled: (totalSettledPaise / 100).toFixed(2),
      currency:           SYSTEM_CURRENCY,
      payments:           settledPayments,
      referenceBatch:     baseRef,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function waiveFine({ fineId, reason }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const fineRes = await client.query(
      `SELECT id, status, reason FROM fine WHERE id = $1 FOR UPDATE`,
      [fineId]
    );

    if (fineRes.rowCount === 0) {
      const err = new Error('Fine record not found.');
      err.status = 404;
      throw err;
    }

    const fine = fineRes.rows[0];

    if (fine.status === 'PAID') {
      const err = new Error('Cannot waive an already paid and settled fine.');
      err.status = 409;
      throw err;
    }

    if (fine.status === 'WAIVED') {
      const err = new Error('Fine has already been waived.');
      err.status = 409;
      throw err;
    }

    const waiveNote   = (reason && reason.trim()) ? reason.trim() : 'Administrative waiver authorized by librarian';
    const existingReason = fine.reason ?? '';
    const updatedReason  = existingReason
      ? `${existingReason} [WAIVED: ${waiveNote}]`
      : `[WAIVED: ${waiveNote}]`;

    const updated = await client.query(
      `UPDATE fine
       SET status     = 'WAIVED',
           reason     = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [updatedReason, fineId]
    );

    await client.query('COMMIT');
    return updated.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getCustomerFinancialSummary(customerId) {
  const sql = `
    SELECT
      COALESCE(SUM(amount),                                          0)::numeric(10,2) AS total_assessed,
      COALESCE(SUM(CASE WHEN status = 'UNPAID' THEN amount ELSE 0 END), 0)::numeric(10,2) AS total_unpaid,
      COALESCE(SUM(CASE WHEN status = 'PAID'   THEN amount ELSE 0 END), 0)::numeric(10,2) AS total_paid,
      COALESCE(SUM(CASE WHEN status = 'WAIVED' THEN amount ELSE 0 END), 0)::numeric(10,2) AS total_waived,
      COUNT(CASE WHEN status = 'UNPAID' THEN 1 END)::int AS unpaid_fines_count
    FROM fine
    WHERE customer_id = $1
  `;

  const res = await db.query(sql, [customerId]);
  const row = res.rows[0] || {};

  const totalUnpaidPaise = Math.round(parseFloat(row.total_unpaid || '0') * 100);

  return {
    customerId,
    totalAssessed: row.total_assessed    || '0.00',
    totalUnpaid:   row.total_unpaid      || '0.00',
    totalPaid:     row.total_paid        || '0.00',
    totalWaived:   row.total_waived      || '0.00',
    unpaidCount:   row.unpaid_fines_count || 0,
    currency:      SYSTEM_CURRENCY,
    isBlockedFromBorrowing: totalUnpaidPaise >= FINE_BLOCK_THRESHOLD_PAISE,
  };
}

module.exports = {
  getDailyFineRatePaise,
  calculateOverdueFine,
  toSafePaise,
  assessFine,
  listFines,
  payFine,
  payAllFines,
  waiveFine,
  getCustomerFinancialSummary,
};
