'use strict';

const path = require('path');
require('dotenv').config();
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { validateEnv } = require('./config/env');
validateEnv();

const express      = require('express');
const cors         = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit    = require('express-rate-limit');

const { authRouter, profileRouter }   = require('./routes/auth');
const booksRouter                     = require('./routes/books');
const copiesRouter                    = require('./routes/copies');
const issuesRouter                    = require('./routes/issues');
const returnsRouter                   = require('./routes/returns');
const { finesRouter, paymentsRouter } = require('./routes/fines');
const branchesRouter                  = require('./routes/branches');
const dropboxesRouter                 = require('./routes/dropboxes');
const deliveriesRouter                = require('./routes/deliveries');
const reportsRouter                   = require('./routes/reports');
const { categoriesRouter }            = require('./routes/categories');
const { errorHandler }                = require('./middleware/errorHandler');

const app = express();

app.use(cors({
  origin:      process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  max:      parseInt(process.env.RATE_LIMIT_MAX       || '1000',   10),
  standardHeaders: true,
  legacyHeaders:   false,
  message: { status: 429, error: 'Too many requests. Please try again later.' },
});
app.use('/api', globalLimiter);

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
app.use('/api/categories',  categoriesRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((_req, res) => {
  res.status(404).json({ status: 404, error: 'Route not found.' });
});

app.use(errorHandler);

if (require.main === module) {
  const PORT = parseInt(process.env.PORT || '5000', 10);
  app.listen(PORT, () => {
    console.info(`[SERVER] Library Management System API running on port ${PORT}`);
    console.info(`[SERVER] Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

module.exports = app;
