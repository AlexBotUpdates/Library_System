'use strict';

const express = require('express');
const returnCtrl = require('../controllers/returnController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, returnCtrl.validateInitiate, returnCtrl.initiate);

router.post('/verify-deposit', returnCtrl.validateDeposit, returnCtrl.verifyDeposit);

router.post(
  '/direct',
  authenticate,
  requireRole('LIBRARIAN'),
  returnCtrl.validateDirect,
  returnCtrl.directReturn
);

router.patch(
  '/:id/collect',
  authenticate,
  requireRole('LIBRARIAN'),
  returnCtrl.collect
);

router.patch(
  '/:id/receive',
  authenticate,
  requireRole('LIBRARIAN'),
  returnCtrl.receive
);

router.post(
  '/:id/complete',
  authenticate,
  requireRole('LIBRARIAN'),
  returnCtrl.validateInspection,
  returnCtrl.complete
);

router.get('/', authenticate, returnCtrl.listReturns);

module.exports = router;
