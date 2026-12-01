'use strict';

const { z } = require('zod');
const dropboxService = require('../services/dropboxService');
const { validate } = require('../middleware/validate');

const createDropboxSchema = z.object({
  branchId: z.coerce.number().int().positive('Valid branchId required'),
  label: z.string().min(1, 'Label is required').max(100),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
});

const updateDropboxSchema = z
  .object({
    branchId: z.coerce.number().int().positive().optional(),
    label: z.string().min(1).max(100).optional(),
    lat: z.coerce.number().min(-90).max(90).optional().nullable(),
    lng: z.coerce.number().min(-180).max(180).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update.',
  });

async function listDropboxes(req, res, next) {
  try {
    const { lat, lng, radiusKm, branchId, isActive, limit, offset } = req.query;
    const data = await dropboxService.listDropboxes({
      lat,
      lng,
      radiusKm,
      branchId,
      isActive: isActive === 'false' ? false : isActive === 'all' ? 'all' : true,
      limit,
      offset,
    });
    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getDropbox(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid dropbox ID.' });

    const { lat, lng } = req.query;
    const box = await dropboxService.getDropboxById(id, { lat, lng });

    if (!box) {
      return res.status(404).json({ status: 404, error: 'Dropbox not found.' });
    }

    return res.json({ status: 200, data: box });
  } catch (err) {
    return next(err);
  }
}

async function createDropbox(req, res, next) {
  try {
    const box = await dropboxService.createDropbox(req.body);
    return res.status(201).json({ status: 201, data: box });
  } catch (err) {
    return next(err);
  }
}

async function updateDropbox(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid dropbox ID.' });

    const updated = await dropboxService.updateDropbox(id, req.body);
    return res.json({ status: 200, data: updated });
  } catch (err) {
    return next(err);
  }
}

async function deactivateDropbox(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ status: 400, error: 'Invalid dropbox ID.' });

    const result = await dropboxService.deactivateDropbox(id);
    return res.json({
      status: 200,
      message: 'Dropbox deactivated successfully.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateCreate: validate(createDropboxSchema),
  validateUpdate: validate(updateDropboxSchema),
  listDropboxes,
  getDropbox,
  createDropbox,
  updateDropbox,
  deactivateDropbox,
};
