'use strict';

const express = require('express');
const issueCtrl = require('../controllers/issueController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, issueCtrl.validateBorrow, issueCtrl.borrow);

router.get('/', authenticate, issueCtrl.listIssues);

router.get('/:id', authenticate, issueCtrl.getIssue);

router.post('/:id/renew', authenticate, issueCtrl.validateRenew, issueCtrl.renew);

module.exports = router;
