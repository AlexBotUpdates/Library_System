'use strict';

const express = require('express');
const reportCtrl = require('../controllers/reportController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('LIBRARIAN'));

router.get('/summary', reportCtrl.getSummary);
router.get('/inventory', reportCtrl.getInventory);
router.get('/overdue', reportCtrl.getOverdue);
router.get('/returns', reportCtrl.getReturns);
router.get('/financials', reportCtrl.getFinancials);
router.get('/branches', reportCtrl.getBranchCounts);

module.exports = router;
