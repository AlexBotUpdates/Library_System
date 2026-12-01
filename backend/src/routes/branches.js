'use strict';

const express = require('express');
const branchCtrl = require('../controllers/branchController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', branchCtrl.listBranches);

router.get('/:id', branchCtrl.getBranch);

router.post(
  '/',
  authenticate,
  requireRole('LIBRARIAN'),
  branchCtrl.validateCreate,
  branchCtrl.createBranch
);

router.put(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  branchCtrl.validateUpdate,
  branchCtrl.updateBranch
);

router.patch(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  branchCtrl.validateUpdate,
  branchCtrl.updateBranch
);

router.delete(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  branchCtrl.deactivateBranch
);

module.exports = router;
