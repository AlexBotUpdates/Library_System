'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();

app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

const cookieParser = require('cookie-parser');
app.use(cookieParser());

const { authRouter, profileRouter }   = require('./backend/src/routes/auth');
const booksRouter                     = require('./backend/src/routes/books');
const copiesRouter                    = require('./backend/src/routes/copies');
const issuesRouter                    = require('./backend/src/routes/issues');
const returnsRouter                   = require('./backend/src/routes/returns');
const { finesRouter, paymentsRouter } = require('./backend/src/routes/fines');
const branchesRouter                  = require('./backend/src/routes/branches');
const dropboxesRouter                 = require('./backend/src/routes/dropboxes');
const deliveriesRouter                = require('./backend/src/routes/deliveries');
const reportsRouter                   = require('./backend/src/routes/reports');

app.use('/api/auth',        authRouter);
app.use('/api/profile',     profileRouter);
app.use('/api/books',       booksRouter);
app.use('/api/book-copies', copiesRouter);
app.use('/api/issues',      issuesRouter);
app.use('/api/returns',     returnsRouter);
app.use('/api/fines',       finesRouter);
app.use('/api/payments',    paymentsRouter);
app.use('/api/branches',    branchesRouter);
app.use('/api/dropboxes',   dropboxesRouter);
app.use('/api/deliveries',  deliveriesRouter);
app.use('/api/reports',     reportsRouter);

app.use((_req, res) => {
  res.status(404).json({ status: 404, error: 'Route not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('[SERVER ERROR]', err);
  const status = err.status || 500;
  res.status(status).json({
    status,
    error: err.message || 'Internal Server Error'
  });
});

if (require.main === module) {
  const PORT = parseInt(process.env.PORT || '5000', 10);
  app.listen(PORT, () => {
    console.info(`[SERVER] Library Management System API running on port ${PORT}`);
    console.info(`[SERVER] Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

module.exports = app;
