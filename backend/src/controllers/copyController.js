'use strict';

const { z } = require('zod');
const copyService = require('../services/copyService');
const { validate } = require('../middleware/validate');

const copyConditionEnum = z.enum(['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED']);
const copyStatusEnum = z.enum([
  'AVAILABLE',
  'ISSUED',
  'RESERVED',
  'MAINTENANCE',
  'DECOMMISSIONED',
]);

const createCopySchema = z.object({
  bookId: z.coerce.number().int().positive('Valid bookId required'),
  branchId: z.coerce.number().int().positive('Valid branchId required'),
  barcode: z.string().min(1, 'Barcode is required').max(100),
  condition: copyConditionEnum.optional().default('GOOD'),
  status: copyStatusEnum.optional().default('AVAILABLE'),
});

const updateCopySchema = z
  .object({
    branchId: z.coerce.number().int().positive().optional(),
    barcode: z.string().min(1).max(100).optional(),
    condition: copyConditionEnum.optional(),
    status: copyStatusEnum.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (d) => Object.keys(d).length > 0,
    { message: 'Provide at least one field to update.' }
  );

async function listCopies(req, res, next) {
  try {
    const { bookId, branchId, status, barcode, isActive, limit, offset } = req.query;
    const data = await copyService.listCopies({
      bookId,
      branchId,
      status,
      barcode,
      isActive: isActive === 'false' ? false : isActive === 'all' ? 'all' : true,
      limit,
      offset,
    });
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getCopy(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid copy ID.' });
    }

    const copy = await copyService.getCopyById(id);
    if (!copy) {
      return res.status(404).json({ status: 404, error: 'Book copy not found.' });
    }

    return res.json({ status: 200, data: copy });
  } catch (err) {
    return next(err);
  }
}

async function createCopy(req, res, next) {
  try {
    const copy = await copyService.createCopy(req.body);
    return res.status(201).json({ status: 201, data: copy });
  } catch (err) {
    return next(err);
  }
}

async function updateCopy(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid copy ID.' });
    }

    const copy = await copyService.updateCopy(id, req.body);
    return res.json({ status: 200, data: copy });
  } catch (err) {
    return next(err);
  }
}

async function deactivateCopy(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid copy ID.' });
    }

    const result = await copyService.deactivateCopy(id);
    return res.json({
      status: 200,
      message: 'Book copy decommissioned successfully (historical records preserved).',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function listCopiesForBook(req, res, next) {
  try {
    const bookId = parseInt(req.params.id || req.params.bookId, 10);
    if (isNaN(bookId)) {
      return res.status(400).json({ status: 400, error: 'Invalid book ID.' });
    }

    const { branchId, status, limit, offset } = req.query;
    const data = await copyService.listCopies({
      bookId,
      branchId,
      status,
      limit,
      offset,
    });
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function createCopyForBook(req, res, next) {
  try {
    const bookId = parseInt(req.params.id || req.params.bookId, 10);
    if (isNaN(bookId)) {
      return res.status(400).json({ status: 400, error: 'Invalid book ID.' });
    }

    const copy = await copyService.createCopy({
      ...req.body,
      bookId,
    });
    return res.status(201).json({ status: 201, data: copy });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateCreate: validate(createCopySchema),
  validateUpdate: validate(updateCopySchema),
  listCopies,
  getCopy,
  createCopy,
  updateCopy,
  deactivateCopy,
  listCopiesForBook,
  createCopyForBook,
};
