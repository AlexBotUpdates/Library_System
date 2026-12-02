'use strict';

const { z } = require('zod');
const { query } = require('../config/db');

const createCategorySchema = z.object({
  name:        z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
});

function validateCreate(req, res, next) {
  const result = createCategorySchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ status: 400, error: result.error.flatten() });
  }
  req.body = result.data;
  next();
}

async function listCategories(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT c.id, c.name, c.description, COUNT(bc.book_id)::int AS book_count
       FROM category c
       LEFT JOIN book_category bc ON bc.category_id = c.id
       GROUP BY c.id, c.name, c.description
       ORDER BY c.name ASC`
    );
    return res.status(200).json({ status: 200, data: rows });
  } catch (err) {
    next(err);
  }
}

async function createCategory(req, res, next) {
  const { name, description } = req.body;
  try {
    const { rows } = await query(
      'INSERT INTO category (name, description) VALUES ($1, $2) RETURNING id, name, description, 0::int AS book_count',
      [name, description || null],
    );
    return res.status(201).json({ status: 201, data: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ status: 409, error: 'Category name already exists.' });
    }
    next(err);
  }
}

module.exports = { validateCreate, listCategories, createCategory };
