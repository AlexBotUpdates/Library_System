'use strict';

const { z } = require('zod');
const branchService = require('../services/branchService');
const { validate } = require('../middleware/validate');

const createBranchSchema = z.object({
  name: z.string().min(1, 'Branch name is required').max(200),
  phone: z.string().max(20).optional().nullable(),
  email: z.string().email().max(255).optional().nullable(),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
  street: z.string().min(1, 'Street is required'),
  city: z.string().min(1, 'City is required').max(100),
  state: z.string().min(1, 'State is required').max(100),
  postalCode: z.string().min(1, 'Postal code is required').max(20),
  country: z.string().max(100).optional().default('India'),
});

const updateBranchSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    phone: z.string().max(20).optional().nullable(),
    email: z.string().email().max(255).optional().nullable(),
    lat: z.coerce.number().min(-90).max(90).optional().nullable(),
    lng: z.coerce.number().min(-180).max(180).optional().nullable(),
    isActive: z.boolean().optional(),
    street: z.string().optional(),
    city: z.string().max(100).optional(),
    state: z.string().max(100).optional(),
    postalCode: z.string().max(20).optional(),
    country: z.string().max(100).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update.',
  });

async function listBranches(req, res, next) {
  try {
    const { lat, lng, radiusKm, search, city, isActive, limit, offset } = req.query;
    const data = await branchService.listBranches({
      lat,
      lng,
      radiusKm,
      search,
      city,
      isActive: isActive === 'false' ? false : isActive === 'all' ? 'all' : true,
      limit,
      offset,
    });
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getBranch(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid branch ID.' });

    const { lat, lng } = req.query;
    const branch = await branchService.getBranchById(id, { lat, lng });

    if (!branch) {
      return res.status(404).json({ status: 404, error: 'Branch not found.' });
    }

    return res.json({ status: 200, data: branch });
  } catch (err) {
    return next(err);
  }
}

async function createBranch(req, res, next) {
  try {
    const branch = await branchService.createBranch(req.body);
    return res.status(201).json({ status: 201, data: branch });
  } catch (err) {
    return next(err);
  }
}

async function updateBranch(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid branch ID.' });

    const updated = await branchService.updateBranch(id, req.body);
    return res.json({ status: 200, data: updated });
  } catch (err) {
    return next(err);
  }
}

async function deactivateBranch(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid branch ID.' });

    const result = await branchService.deactivateBranch(id);
    return res.json({
      status: 200,
      message: 'Branch deactivated successfully.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateCreate: validate(createBranchSchema),
  validateUpdate: validate(updateBranchSchema),
  listBranches,
  getBranch,
  createBranch,
  updateBranch,
  deactivateBranch,
};
