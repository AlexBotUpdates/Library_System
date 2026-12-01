'use strict';

const express = require('express');
const copyCtrl = require('../controllers/copyController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', copyCtrl.listCopies);

router.get('/:id', copyCtrl.getCopy);

router.post(
  '/',
  authenticate,
  requireRole('LIBRARIAN'),
  copyCtrl.validateCreate,
  copyCtrl.createCopy
);

router.put(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  copyCtrl.validateUpdate,
  copyCtrl.updateCopy
);

router.patch(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  copyCtrl.validateUpdate,
  copyCtrl.updateCopy
);

router.delete(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  copyCtrl.deactivateCopy
);

module.exports = router;
