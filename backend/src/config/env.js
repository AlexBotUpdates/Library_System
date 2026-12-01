'use strict';

const required = [
  'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD',
  'JWT_SECRET', 'PORT',
];

function validateEnv() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `[ENV] Missing required environment variables: ${missing.join(', ')}\n` +
      'Copy .env.example to .env and fill in all values.'
    );
  }

  if (process.env.JWT_SECRET.length < 32) {
    throw new Error('[ENV] JWT_SECRET must be at least 32 characters long.');
  }

  console.info('[ENV] All required environment variables present.');
}

module.exports = { validateEnv };
