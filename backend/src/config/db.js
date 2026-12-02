'use strict';

const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  idleTimeoutMillis:         15000,
  connectionTimeoutMillis:   10000,
  keepAlive:                 true,
  keepAliveInitialDelayMillis: 10000,
  max: 20,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected error on idle client:', err.message);
});

async function query(text, params) {
  const start = Date.now();
  let res;
  try {
    res = await pool.query(text, params);
  } catch (err) {
    const isTransient =
      err.code === 'ECONNRESET' ||
      err.code === '57P01' ||
      /Connection terminated/i.test(err.message || '');
    if (!isTransient) throw err;
    res = await pool.query(text, params);
  }
  const duration = Date.now() - start;
  if (process.env.NODE_ENV === 'development') {
    console.debug('[DB] query', { text: text.substring(0, 80), duration, rows: res.rowCount });
  }
  return res;
}

async function getClient() {
  return pool.connect();
}

module.exports = { query, getClient, pool };
