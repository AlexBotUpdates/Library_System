'use strict';

const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { validateCreate, listCategories, createCategory } = require('../controllers/categoryController');

const categoriesRouter = Router();

categoriesRouter.get('/',  listCategories);
categoriesRouter.post('/', authenticate, requireRole('LIBRARIAN'), validateCreate, createCategory);

module.exports = { categoriesRouter };
