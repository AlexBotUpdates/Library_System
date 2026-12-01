'use strict';

const bcrypt = require('bcrypt');

const ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12', 10);

async function hashPassword(plaintext) {
  return bcrypt.hash(plaintext, ROUNDS);
}

async function comparePassword(plaintext, hash) {
  return bcrypt.compare(plaintext, hash);
}

async function hashToken(plaintext) {
  return bcrypt.hash(plaintext, 10);
}

async function compareToken(plaintext, hash) {
  return bcrypt.compare(plaintext, hash);
}

module.exports = { hashPassword, comparePassword, hashToken, compareToken };
