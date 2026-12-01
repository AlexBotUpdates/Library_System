'use strict';

const { z } = require('zod');
const deliveryService = require('../services/deliveryService');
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

const createDeliverySchema = z.object({
  issueId: z.coerce.number().int().positive('Valid issueId required'),
  branchId: z.coerce.number().int().positive().optional(),
  notes: z.string().max(500).optional(),
  estimatedAt: z.string().datetime().or(z.string().min(1)).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['PENDING', 'PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED']),
  notes: z.string().max(500).optional(),
});

async function createDelivery(req, res, next) {
  try {
    const delivery = await deliveryService.createDelivery(req.body);
    return res.status(201).json({ status: 201, data: delivery });
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid delivery ID.' });

    const updated = await deliveryService.updateDeliveryStatus(id, req.body);
    return res.json({ status: 200, data: updated });
  } catch (err) {
    return next(err);
  }
}

async function getDelivery(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid delivery ID.' });

    const customerId = await resolveCustomerId(req);
    const delivery = await deliveryService.getDeliveryById(id, {
      customerId,
      role: req.user.role,
    });

    if (!delivery) {
      return res.status(404).json({ status: 404, error: 'Delivery record not found.' });
    }

    return res.json({ status: 200, data: delivery });
  } catch (err) {
    return next(err);
  }
}

async function listDeliveries(req, res, next) {
  try {
    let customerId = null;
    if (req.user.role === 'CUSTOMER') {
      customerId = await resolveCustomerId(req);
    } else if (req.query.customerId) {
      customerId = parseInt(req.query.customerId, 10);
    }

    const { status, branchId, limit, offset } = req.query;

    const data = await deliveryService.listDeliveries({
      customerId,
      role: req.user.role,
      status,
      branchId,
      limit,
      offset,
    });

    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateCreate: validate(createDeliverySchema),
  validateUpdateStatus: validate(updateStatusSchema),
  createDelivery,
  updateStatus,
  getDelivery,
  listDeliveries,
};
