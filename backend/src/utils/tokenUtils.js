'use strict';

const jwt = require('jsonwebtoken');

const COOKIE_NAME    = 'libsys_token';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge:   7 * 24 * 60 * 60 * 1000,
};

function issueToken(res, payload) {
  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);
  return token;
}

function clearToken(res) {
  res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
}

function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { issueToken, clearToken, verifyToken, COOKIE_NAME };
