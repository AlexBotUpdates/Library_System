'use strict';

const express = require('express');
const dropboxCtrl = require('../controllers/dropboxController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', dropboxCtrl.listDropboxes);

router.get('/:id', dropboxCtrl.getDropbox);

router.post(
  '/',
  authenticate,
  requireRole('LIBRARIAN'),
  dropboxCtrl.validateCreate,
  dropboxCtrl.createDropbox
);

router.put(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  dropboxCtrl.validateUpdate,
  dropboxCtrl.updateDropbox
);

router.patch(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  dropboxCtrl.validateUpdate,
  dropboxCtrl.updateDropbox
);

router.delete(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  dropboxCtrl.deactivateDropbox
);

module.exports = router;
