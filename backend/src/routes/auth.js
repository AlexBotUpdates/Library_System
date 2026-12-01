'use strict';

const express         = require('express');
const ctrl            = require('../controllers/authController');
const { authenticate, requireRole } = require('../middleware/auth');
const { loginLimiter }              = require('../middleware/rateLimiter');

const authRouter    = express.Router();
const profileRouter = express.Router();

authRouter.post('/register', ctrl.validateRegister, ctrl.register);

authRouter.post('/login', loginLimiter, ctrl.validateLogin, ctrl.login);

authRouter.post('/send-otp', ctrl.requestOtp);
authRouter.post('/request-otp', ctrl.requestOtp);
authRouter.post('/verify-otp', ctrl.verifyOtpEndpoint);

authRouter.post('/logout', authenticate, ctrl.logout);

authRouter.get('/me', authenticate, ctrl.me);

profileRouter.get('/', authenticate, ctrl.me);

profileRouter.patch(
  '/',
  authenticate,
  requireRole('CUSTOMER'),
  ctrl.validateUpdateProfile,
  ctrl.updateProfile
);

module.exports = { authRouter, profileRouter };
