'use strict';

function errorHandler(err, _req, res, _next) {
  const status  = err.status || err.statusCode || 500;
  const isDev   = process.env.NODE_ENV !== 'production';

  console.error(
    `[ERROR] ${err.message}`,
    isDev ? err.stack : ''
  );

  if (err.code === '23505') {
    return res.status(409).json({
      status: 409,
      error: 'A record with those details already exists.',
    });
  }

  if (err.code === '23503') {
    return res.status(409).json({
      status: 409,
      error: 'Referenced record does not exist.',
    });
  }

  res.status(status).json({
    status,
    error: status < 500 ? err.message : 'Internal server error.',
    ...(isDev && status >= 500 ? { stack: err.stack } : {}),
  });
}

module.exports = { errorHandler };
