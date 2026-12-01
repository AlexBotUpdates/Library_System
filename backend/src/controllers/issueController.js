'use strict';

const { z } = require('zod');
const issueService = require('../services/issueService');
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
  return req.body.customerId ? parseInt(req.body.customerId, 10) : null;
}

const borrowSchema = z
  .object({
    bookId: z.coerce.number().int().positive().optional(),
    copyId: z.coerce.number().int().positive().optional(),
    branchId: z.coerce.number().int().positive().optional(),
    customerId: z.coerce.number().int().positive().optional(),
    days: z.coerce.number().int().min(1).max(60).optional().default(14),
  })
  .refine((d) => d.bookId || d.copyId, {
    message: 'Either bookId or copyId must be provided to borrow.',
  });

const renewSchema = z.object({
  extensionDays: z.coerce.number().int().min(1).max(30).optional().default(14),
});

async function borrow(req, res, next) {
  try {
    let customerId;
    if (req.user.role === 'CUSTOMER') {
      customerId = await resolveCustomerId(req);
    } else {
      if (!req.body.customerId) {
        return res.status(400).json({ status: 400, error: 'customerId is required when issuing as librarian.' });
      }
      customerId = parseInt(req.body.customerId, 10);
    }

    const result = await issueService.borrowBook({
      customerId,
      bookId: req.body.bookId,
      copyId: req.body.copyId,
      branchId: req.body.branchId,
      days: req.body.days,
    });

    return res.status(201).json({ status: 201, data: result });
  } catch (err) {
    return next(err);
  }
}

async function renew(req, res, next) {
  try {
    const issueId = parseInt(req.params.id, 10);
    if (isNaN(issueId)) {
      return res.status(400).json({ status: 400, error: 'Invalid issue ID.' });
    }

    const customerId = req.user.role === 'CUSTOMER' ? await resolveCustomerId(req) : null;

    const result = await issueService.renewIssue({
      issueId,
      customerId,
      role: req.user.role,
      extensionDays: req.body.extensionDays,
    });

    return res.json({ status: 200, data: result });
  } catch (err) {
    return next(err);
  }
}

async function listIssues(req, res, next) {
  try {
    let customerId = null;
    if (req.user.role === 'CUSTOMER') {
      customerId = await resolveCustomerId(req);
    } else if (req.query.customerId) {
      customerId = parseInt(req.query.customerId, 10);
    }

    const { status, bookId, branchId, isOverdue, limit, offset } = req.query;

    const data = await issueService.listIssues({
      customerId,
      role: req.user.role,
      status,
      bookId,
      branchId,
      isOverdue,
      limit,
      offset,
    });

    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getIssue(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid issue ID.' });
    }

    const customerId = req.user.role === 'CUSTOMER' ? await resolveCustomerId(req) : null;

    const issue = await issueService.getIssueById(id, {
      customerId,
      role: req.user.role,
    });

    if (!issue) {
      return res.status(404).json({ status: 404, error: 'Issue record not found.' });
    }

    return res.json({ status: 200, data: issue });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateBorrow: validate(borrowSchema),
  validateRenew: validate(renewSchema),
  borrow,
  renew,
  listIssues,
  getIssue,
};
