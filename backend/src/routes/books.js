'use strict';

const express = require('express');
const bookCtrl = require('../controllers/bookController');
const copyCtrl = require('../controllers/copyController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/filters', bookCtrl.getFilters);

router.get('/', bookCtrl.listBooks);

router.get('/:id', bookCtrl.getBook);

router.get('/:id/copies', copyCtrl.listCopiesForBook);

router.post(
  '/',
  authenticate,
  requireRole('LIBRARIAN'),
  bookCtrl.validateCreate,
  bookCtrl.createBook
);

router.put(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  bookCtrl.validateUpdate,
  bookCtrl.updateBook
);

router.patch(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  bookCtrl.validateUpdate,
  bookCtrl.updateBook
);

router.delete(
  '/:id',
  authenticate,
  requireRole('LIBRARIAN'),
  bookCtrl.deactivateBook
);

router.post(
  '/:id/copies',
  authenticate,
  requireRole('LIBRARIAN'),
  copyCtrl.createCopyForBook
);

module.exports = router;
