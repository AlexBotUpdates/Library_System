'use strict';

const { verifyToken, COOKIE_NAME } = require('../utils/tokenUtils');

function authenticate(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME] || req.cookies?.token || req.headers?.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) {
    return res.status(401).json({ status: 401, error: 'Authentication required.' });
  }
  try {
    const decoded = verifyToken(token);
    req.user = { id: decoded.id, email: decoded.email, role: decoded.role };
    return next();
  } catch {
    return res.status(401).json({ status: 401, error: 'Invalid or expired token.' });
  }
}

function requireRole(...roles) {
  const allowed = roles.flat();
  return function (req, res, next) {
    if (!req.user) {
      return res.status(401).json({ status: 401, error: 'Authentication required.' });
    }
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ status: 403, error: 'Forbidden: insufficient permissions.' });
    }
    return next();
  };
}

module.exports = { authenticate, requireRole };
