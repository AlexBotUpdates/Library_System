'use strict';

const { z } = require('zod');
const fineService = require('../services/fineService');
const db = require('../config/db');
const { validate } = require('../middleware/validate');

async function resolveCustomerId(req) {
  if (req.user.role === 'CUSTOMER') {
    const res = await db.query('SELECT id FROM customer WHERE user_id = $1', [req.user.id]);
    if (res.rowCount === 0) {
      const err = new Error('Customer profile not found.');
      err.status = 404;
      throw err;
    }
    return res.rows[0].id;
  }
  return null;
}

const payFineSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than zero').optional(),
  method: z.enum(['CASH', 'UPI', 'CARD', 'SIMULATED']).optional().default('SIMULATED'),
  reference: z.string().max(200).optional(),
});

const payAllFinesSchema = z.object({
  method: z.enum(['CASH', 'UPI', 'CARD', 'SIMULATED']).optional().default('SIMULATED'),
  reference: z.string().max(200).optional(),
});

const waiveFineSchema = z.object({
  reason: z.string().min(1, 'Reason for administrative waiver is required.').max(500),
});

async function listFines(req, res, next) {
  try {
    let customerId = null;
    if (req.user.role === 'CUSTOMER') {
      customerId = await resolveCustomerId(req);
    } else if (req.query.customerId) {
      customerId = parseInt(req.query.customerId, 10);
    }

    const { status, limit, offset } = req.query;

    const data = await fineService.listFines({
      customerId,
      role: req.user.role,
      status,
      limit,
      offset,
    });

    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function payFine(req, res, next) {
  try {
    const fineId = parseInt(req.params.id, 10);
    if (isNaN(fineId)) return res.status(400).json({ status: 400, error: 'Invalid fine ID.' });

    const customerId = req.user.role === 'CUSTOMER' ? await resolveCustomerId(req) : null;

    const result = await fineService.payFine({
      fineId,
      customerId,
      role: req.user.role,
      amount: req.body.amount,
      method: req.body.method,
      reference: req.body.reference,
    });

    return res.json({
      status: 200,
      message: 'Payment simulated and recorded successfully. Fine settled.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function payAllFines(req, res, next) {
  try {
    const customerId = await resolveCustomerId(req);
    const result = await fineService.payAllFines({
      customerId,
      method: req.body.method,
      reference: req.body.reference,
    });

    return res.json({
      status: 200,
      message: `Successfully settled all ${result.finesSettledCount} unpaid fines totaling INR ${result.totalAmountSettled}.`,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function waiveFine(req, res, next) {
  try {
    const fineId = parseInt(req.params.id, 10);
    if (isNaN(fineId)) return res.status(400).json({ status: 400, error: 'Invalid fine ID.' });

    const result = await fineService.waiveFine({
      fineId,
      reason: req.body.reason,
    });

    return res.json({
      status: 200,
      message: 'Fine waived successfully by authorized staff.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getFinancialSummary(req, res, next) {
  try {
    const customerId = req.user.role === 'CUSTOMER'
      ? await resolveCustomerId(req)
      : parseInt(req.params.customerId || req.query.customerId, 10);

    if (!customerId || isNaN(customerId)) {
      return res.status(400).json({ status: 400, error: 'Valid customer ID is required.' });
    }

    const summary = await fineService.getCustomerFinancialSummary(customerId);
    return res.json({ status: 200, data: summary });
  } catch (err) {
    return next(err);
  }
}

async function listPayments(req, res, next) {
  try {
    let customerId = null;
    if (req.user.role === 'CUSTOMER') {
      customerId = await resolveCustomerId(req);
    } else if (req.query.customerId) {
      customerId = parseInt(req.query.customerId, 10);
    }

    const conditions = [];
    const params = [];
    let pIdx = 1;

    if (customerId) {
      conditions.push(`p.customer_id = $${pIdx++}`);
      params.push(customerId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        p.id,
        p.fine_id,
        p.customer_id,
        c.full_name AS customer_name,
        p.amount,
        p.currency,
        p.method,
        p.reference,
        p.status,
        p.paid_at,
        p.created_at
      FROM payment p
      JOIN customer c ON c.id = p.customer_id
      ${whereClause}
      ORDER BY p.paid_at DESC
      LIMIT $${pIdx++} OFFSET $${pIdx++}
    `;

    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);

    const result = await db.query(sql, [...params, limit, offset]);

    return res.json({
      status: 200,
      data: {
        items: result.rows,
        pagination: { limit, offset },
      },
    });
  } catch (err) {
    return next(err);
  }
}

const simulateConfirmSchema = z.object({
  fineId: z.number().int().positive(),
  method: z.enum(['SIMULATED_UPI', 'SIMULATED_CARD']),
  reference: z.string().max(200).optional(),
});

function validateSimulateConfirm(req, res, next) {
  const result = simulateConfirmSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ status: 400, error: result.error.errors });
  }
  req.body = result.data;
  return next();
}

async function simulateConfirm(req, res, next) {
  const { fineId, method, reference } = req.body;
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const fineRes = await client.query(
      'SELECT id, customer_id, amount, status FROM fine WHERE id = $1 FOR UPDATE',
      [fineId]
    );

    if (fineRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ status: 404, error: 'Fine record not found.' });
    }

    const row = fineRes.rows[0];

    if (row.status !== 'UNPAID') {
      await client.query('ROLLBACK');
      return res.status(409).json({ status: 409, error: 'Fine is already settled.' });
    }

    if (req.user.role === 'CUSTOMER') {
      const customerId = await resolveCustomerId(req);
      if (row.customer_id !== customerId) {
        await client.query('ROLLBACK');
        return res.status(403).json({ status: 403, error: 'Access denied.' });
      }
    }

    const payRef = (reference && reference.trim()) ? reference.trim() : `SIM-${Date.now()}`;
    const dbMethod = method === 'SIMULATED_UPI' ? 'UPI' : method === 'SIMULATED_CARD' ? 'CARD' : 'SIMULATED';

    const txRes = await client.query(
      `INSERT INTO payment (fine_id, customer_id, amount, currency, method, reference, status, paid_at)
       VALUES ($1, $2, $3, 'INR', $4, $5, 'COMPLETED', NOW())
       RETURNING *`,
      [row.id, row.customer_id, row.amount, dbMethod, payRef]
    );

    await client.query(
      `UPDATE fine SET status = 'PAID', updated_at = NOW() WHERE id = $1`,
      [row.id]
    );

    await client.query('COMMIT');

    const txRow = txRes.rows[0];
    return res.json({
      status: 200,
      data: {
        payment: txRow,
        fine: { id: fineId, status: 'PAID', amount: row.amount },
        receipt: {
          id: txRow.id,
          amount: txRow.amount,
          method,
          timestamp: txRow.paid_at || new Date().toISOString(),
        },
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

module.exports = {
  validatePay: validate(payFineSchema),
  validatePayAll: validate(payAllFinesSchema),
  validateWaive: validate(waiveFineSchema),
  validateSimulateConfirm,
  listFines,
  payFine,
  payAllFines,
  waiveFine,
  getFinancialSummary,
  listPayments,
  simulateConfirm,
};
