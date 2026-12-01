'use strict';

const express = require('express');
const fineCtrl = require('../controllers/fineController');
const { authenticate, requireRole } = require('../middleware/auth');

const finesRouter = express.Router();
const paymentsRouter = express.Router();

finesRouter.get('/', authenticate, fineCtrl.listFines);

finesRouter.get('/summary', authenticate, fineCtrl.getFinancialSummary);

finesRouter.post('/pay-all', authenticate, fineCtrl.validatePayAll, fineCtrl.payAllFines);

finesRouter.post('/:id/pay', authenticate, fineCtrl.validatePay, fineCtrl.payFine);

finesRouter.post(
  '/:id/waive',
  authenticate,
  requireRole('LIBRARIAN'),
  fineCtrl.validateWaive,
  fineCtrl.waiveFine
);

paymentsRouter.get('/', authenticate, fineCtrl.listPayments);

paymentsRouter.post('/simulate-confirm', authenticate, fineCtrl.validateSimulateConfirm, fineCtrl.simulateConfirm);

module.exports = { finesRouter, paymentsRouter };
