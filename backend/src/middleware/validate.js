'use strict';

const { ZodError } = require('zod');

function validate(schema) {
  return function (req, res, next) {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.errors.map((e) => ({
        field:   e.path.join('.'),
        message: e.message,
      }));
      return res.status(422).json({ status: 422, error: 'Validation failed.', details: errors });
    }
    req.body = result.data;
    return next();
  };
}

module.exports = { validate };
