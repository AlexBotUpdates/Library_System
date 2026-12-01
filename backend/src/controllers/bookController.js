'use strict';

const { z } = require('zod');
const bookService = require('../services/bookService');
const { validate } = require('../middleware/validate');

const createBookSchema = z.object({
  title: z.string().min(1, 'Title is required').max(500),
  isbn: z.string().max(20).optional().nullable(),
  language: z.string().max(60).optional().default('English'),
  publisher: z.string().max(200).optional().nullable(),
  publishYear: z.coerce.number().int().min(1000).max(2100).optional().nullable(),
  description: z.string().optional().nullable(),
  coverUrl: z.string().max(1000).optional().nullable(),
  authorIds: z.array(z.coerce.number().int()).optional().default([]),
  authorNames: z.array(z.string().min(1)).optional().default([]),
  categoryIds: z.array(z.coerce.number().int()).optional().default([]),
  categoryNames: z.array(z.string().min(1)).optional().default([]),
});

const updateBookSchema = z
  .object({
    title: z.string().min(1).max(500).optional(),
    isbn: z.string().max(20).optional().nullable(),
    language: z.string().max(60).optional(),
    publisher: z.string().max(200).optional().nullable(),
    publishYear: z.coerce.number().int().min(1000).max(2100).optional().nullable(),
    description: z.string().optional().nullable(),
    coverUrl: z.string().max(1000).optional().nullable(),
    isActive: z.boolean().optional(),
    authorIds: z.array(z.coerce.number().int()).optional(),
    authorNames: z.array(z.string().min(1)).optional(),
    categoryIds: z.array(z.coerce.number().int()).optional(),
    categoryNames: z.array(z.string().min(1)).optional(),
  })
  .refine(
    (d) => Object.keys(d).length > 0,
    { message: 'Provide at least one field to update.' }
  );

async function listBooks(req, res, next) {
  try {
    const {
      q,
      title,
      author,
      language,
      category,
      branchId,
      availableOnly,
      isActive,
      limit,
      offset,
    } = req.query;

    const data = await bookService.listBooks({
      q,
      title,
      author,
      language,
      category,
      branchId,
      availableOnly: availableOnly === 'true' || availableOnly === true,
      isActive: isActive === 'false' ? false : isActive === 'all' ? 'all' : true,
      limit,
      offset,
    });

    return res.json({ status: 200, data });
  } catch (err) {
    return next(err);
  }
}

async function getBook(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid book ID.' });
    }

    const book = await bookService.getBookById(id);
    if (!book) {
      return res.status(404).json({ status: 404, error: 'Book not found.' });
    }

    return res.json({ status: 200, data: book });
  } catch (err) {
    return next(err);
  }
}

async function createBook(req, res, next) {
  try {
    const book = await bookService.createBook(req.body);
    return res.status(201).json({ status: 201, data: book });
  } catch (err) {
    return next(err);
  }
}

async function updateBook(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid book ID.' });
    }

    const updated = await bookService.updateBook(id, req.body);
    return res.json({ status: 200, data: updated });
  } catch (err) {
    return next(err);
  }
}

async function deactivateBook(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ status: 400, error: 'Invalid book ID.' });
    }

    const result = await bookService.deactivateBook(id);
    return res.json({
      status: 200,
      message: 'Book deactivated successfully (historical references preserved).',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getFilters(_req, res, next) {
  try {
    const filters = await bookService.getFilterOptions();
    return res.json({ status: 200, data: filters });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateCreate: validate(createBookSchema),
  validateUpdate: validate(updateBookSchema),
  listBooks,
  getBook,
  createBook,
  updateBook,
  deactivateBook,
  getFilters,
};
