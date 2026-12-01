'use strict';

const { z } = require('zod');
const returnService = require('../services/returnService');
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

const initiateReturnSchema = z.object({
  issueId: z.coerce.number().int().positive('Valid issueId is required.'),
  dropboxId: z.coerce.number().int().positive().optional().nullable(),
});

const verifyDepositSchema = z.object({
  returnCode: z.string().min(1, 'Return code is required.').max(50),
  dropboxId: z.coerce.number().int().positive().optional().nullable(),
});

const inspectionSchema = z.object({
  copyCondition: z.enum(['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED']).optional().default('GOOD'),
  conditionNotes: z.string().optional().nullable(),
});

const directReturnSchema = z.object({
  issueId: z.coerce.number().int().positive('Valid issueId is required.'),
  copyCondition: z.enum(['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED']).optional().default('GOOD'),
});

async function initiate(req, res, next) {
  try {
    const customerId = await resolveCustomerId(req);
    const result = await returnService.initiateReturn({
      issueId: req.body.issueId,
      customerId,
      role: req.user.role,
      dropboxId: req.body.dropboxId,
    });
    return res.status(201).json({ status: 201, data: result });
  } catch (err) {
    return next(err);
  }
}

async function verifyDeposit(req, res, next) {
  try {
    const result = await returnService.verifyDropboxDeposit({
      returnCode: req.body.returnCode,
      dropboxId: req.body.dropboxId,
    });
    return res.json({ status: 200, data: result });
  } catch (err) {
    return next(err);
  }
}

async function collect(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid ID.' });

    const result = await returnService.collectFromDropbox(id);
    return res.json({ status: 200, data: result });
  } catch (err) {
    return next(err);
  }
}

async function receive(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid ID.' });

    const result = await returnService.receiveAtBranch(id);
    return res.json({ status: 200, data: result });
  } catch (err) {
    return next(err);
  }
}

async function complete(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid ID.' });

    const result = await returnService.completeReturnInspection({
      returnTransactionId: id,
      copyCondition: req.body.copyCondition,
      conditionNotes: req.body.conditionNotes,
    });
    return res.json({ status: 200, data: result });
  } catch (err) {
    return next(err);
  }
}

async function directReturn(req, res, next) {
  try {
    const result = await returnService.directDeskReturn({
      issueId: req.body.issueId,
      copyCondition: req.body.copyCondition,
    });
    return res.json({ status: 200, data: result });
  } catch (err) {
    return next(err);
  }
}

async function listReturns(req, res, next) {
  try {
    let customerId = null;
    if (req.user.role === 'CUSTOMER') {
      customerId = await resolveCustomerId(req);
    } else if (req.query.customerId) {
      customerId = parseInt(req.query.customerId, 10);
    }

    const { status, limit, offset } = req.query;
    const data = await returnService.listReturns({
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

module.exports = {
  validateInitiate: validate(initiateReturnSchema),
  validateDeposit: validate(verifyDepositSchema),
  validateInspection: validate(inspectionSchema),
  validateDirect: validate(directReturnSchema),
  initiate,
  verifyDeposit,
  collect,
  receive,
  complete,
  directReturn,
  listReturns,
};
