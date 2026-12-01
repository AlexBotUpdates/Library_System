'use strict';

const express = require('express');
const deliveryCtrl = require('../controllers/deliveryController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, deliveryCtrl.listDeliveries);

router.post(
  '/',
  authenticate,
  deliveryCtrl.validateCreate,
  deliveryCtrl.createDelivery
);

router.get('/:id', authenticate, deliveryCtrl.getDelivery);

router.patch(
  '/:id/status',
  authenticate,
  requireRole('LIBRARIAN'),
  deliveryCtrl.validateUpdateStatus,
  deliveryCtrl.updateStatus
);

module.exports = router;
