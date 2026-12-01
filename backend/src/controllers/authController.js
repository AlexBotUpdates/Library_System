'use strict';

const crypto           = require('crypto');
const nodemailer       = require('nodemailer');
const { z }            = require('zod');
const authService      = require('../services/authService');
const { issueToken, clearToken } = require('../utils/tokenUtils');
const { validate }     = require('../middleware/validate');

// In-memory Map store for active OTP verification tokens
// key: normalized email (lowercase), value: { otp: string, expiresAt: number }
const otpStore = new Map();

function getTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: (process.env.SMTP_USER || '').trim(),
      pass: (process.env.SMTP_PASS || '').replace(/\s+/g, ''),
    },
  });
}

/**
 * Generate cryptographically secure uniform random 6-digit numeric token
 */
function generateOtpToken() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Store OTP in in-memory Map store with 10-minute expiration
 */
function storeOtp(email, otp) {
  const normalized = (email || '').trim().toLowerCase();
  otpStore.set(normalized, {
    otp: String(otp).trim(),
    expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
  });
  console.info(`[AUTH_OTP] Generated and stored active OTP for "${normalized}". (Store count: ${otpStore.size})`);
}

/**
 * Verify and consume OTP (single-use semantics)
 */
function verifyAndConsumeOtp(email, otp) {
  const normalized = (email || '').trim().toLowerCase();
  const cleanOtp   = String(otp || '').trim();
  const record     = otpStore.get(normalized);

  if (!record) {
    console.warn(`[AUTH_OTP] Verification rejected: No active OTP found for "${normalized}". (Stored emails: [${Array.from(otpStore.keys()).join(', ')}])`);
    return false;
  }

  if (Date.now() > record.expiresAt) {
    console.warn(`[AUTH_OTP] Verification rejected: OTP expired for "${normalized}".`);
    otpStore.delete(normalized);
    return false;
  }

  if (record.otp !== cleanOtp) {
    console.warn(`[AUTH_OTP] Verification rejected: OTP mismatch for "${normalized}". Submitted: "${cleanOtp}", Expected: "${record.otp}"`);
    return false;
  }

  otpStore.delete(normalized);
  console.info(`[AUTH_OTP] OTP verified and consumed successfully for "${normalized}".`);
  return true;
}

/**
 * Dispatch verification OTP via nodemailer Gmail SMTP pipeline
 */
async function sendOtpEmail(email, otp) {
  const mailOptions = {
    from: `"LibSys Security" <${process.env.SMTP_USER || 'noreply@libsys.dev'}>`,
    to: email,
    subject: `LibSys Verification Code: ${otp}`,
    text: `Your 6-digit verification code is: ${otp}. This code is valid for 10 minutes.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #09090b; color: #f4f4f5; padding: 32px; border-radius: 8px; max-width: 420px; margin: 0 auto; border: 1px solid #27272a;">
        <h2 style="font-size: 18px; font-weight: 600; margin-bottom: 8px; color: #ffffff; letter-spacing: -0.025em;">LibSys Verification</h2>
        <p style="font-size: 14px; color: #a1a1aa; line-height: 1.5; margin-bottom: 24px;">Use the following 6-digit one-time password to complete your authentication request. This code is valid for 10 minutes.</p>
        <div style="background-color: #18181b; border: 1px solid #27272a; border-radius: 6px; padding: 16px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 28px; font-weight: 700; letter-spacing: 0.25em; color: #ffffff;">${otp}</span>
        </div>
        <p style="font-size: 12px; color: #71717a; margin: 0;">If you did not request this verification code, please ignore this email.</p>
      </div>
    `,
  };

  try {
    if (process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_USER !== 'your_email@gmail.com') {
      const transporter = getTransporter();
      await transporter.sendMail(mailOptions);
      console.info(`[AUTH_OTP] Nodemailer dispatched OTP email to ${email}`);
    } else {
      console.info(`[AUTH_OTP] SMTP_USER is placeholder/unconfigured. Generated OTP for ${email}: ${otp}`);
    }
  } catch (err) {
    console.error(`[AUTH_OTP] Nodemailer dispatch failed (${err.message}). Fallback OTP for ${email}: ${otp}`);
  }
}

const addressSchema = z.object({
  street:     z.string().min(1).max(300),
  city:       z.string().min(1).max(100),
  state:      z.string().min(1).max(100),
  postalCode: z.string().min(1).max(20),
  country:    z.string().max(100).optional().default('India'),
}).optional();

const registerSchema = z.object({
  email:    z.string().email().max(255),
  password: z.string().min(8).max(128),
  fullName: z.string().min(1).max(200),
  phone:    z.string().max(20).optional(),
  address:  addressSchema,
  otp:      z.string().max(10).optional(),
});

const loginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
  otp:      z.string().max(10).optional(),
});

const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(200).optional(),
  phone:    z.string().max(20).optional(),
  address:  addressSchema,
}).refine(
  (d) => d.fullName || d.phone || d.address,
  { message: 'Provide at least one field to update.' }
);

async function requestOtp(req, res, next) {
  try {
    const { email } = req.body;
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ status: 400, error: 'Valid email address is required.' });
    }
    const normalized = email.trim().toLowerCase();
    const otp = generateOtpToken();
    storeOtp(normalized, otp);
    await sendOtpEmail(normalized, otp);

    return res.status(200).json({
      status: 200,
      message: `Verification code sent to ${normalized}`,
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyOtpEndpoint(req, res, next) {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ status: 400, error: 'Email and 6-digit OTP are required.' });
    }
    const isValid = verifyAndConsumeOtp(email, otp);
    if (!isValid) {
      return res.status(400).json({ status: 400, error: 'Invalid or expired OTP verification code.' });
    }
    return res.status(200).json({ status: 200, message: 'OTP verified successfully.' });
  } catch (err) {
    return next(err);
  }
}

async function register(req, res, next) {
  try {
    /*
    // SMTP OTP Verification (Commented out for normal registration)
    const { email, otp } = req.body;
    const isTest = process.env.NODE_ENV === 'test' && !otp;
    if (!isTest) {
      if (!otp) {
        return res.status(400).json({ status: 400, error: '6-digit OTP verification code is required.' });
      }
      if (!verifyAndConsumeOtp(email, otp)) {
        return res.status(400).json({ status: 400, error: 'Invalid or expired OTP verification code.' });
      }
    }
    */

    const user = await authService.registerCustomer(req.body);
    issueToken(res, { id: user.id, email: user.email, role: user.role });
    return res.status(201).json({
      status: 201,
      data: {
        ...user,
        user: { id: user.id, email: user.email, role: user.role },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    /*
    // SMTP OTP Verification (Commented out for normal login)
    const { otp } = req.body;
    const isTest = process.env.NODE_ENV === 'test' && !otp;
    if (!isTest) {
      if (!otp) {
        return res.status(400).json({ status: 400, error: '6-digit OTP verification code is required.' });
      }
      if (!verifyAndConsumeOtp(email, otp)) {
        return res.status(400).json({ status: 400, error: 'Invalid or expired OTP verification code.' });
      }
    }
    */

    const user = await authService.loginUser(email, password);
    if (!user) {
      return res.status(401).json({ status: 401, error: 'Invalid email or password.' });
    }
    issueToken(res, { id: user.id, email: user.email, role: user.role });
    return res.status(200).json({
      status: 200,
      data: {
        id: user.id,
        email: user.email,
        role: user.role,
        user: { id: user.id, email: user.email, role: user.role },
      },
    });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  clearToken(res);
  return res.status(200).json({ status: 200, message: 'Logged out successfully.' });
}

async function me(req, res, next) {
  try {
    const profile = await authService.getMyProfile(req.user.id, req.user.role);
    return res.status(200).json({ status: 200, data: profile });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    if (req.user.role !== 'CUSTOMER') {
      return res.status(403).json({ status: 403, error: 'Only customers can update their profile here.' });
    }
    const updated = await authService.updateCustomerProfile(req.user.id, req.body);
    return res.status(200).json({ status: 200, data: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  validateRegister:      validate(registerSchema),
  validateLogin:         validate(loginSchema),
  validateUpdateProfile: validate(updateProfileSchema),
  register,
  login,
  logout,
  me,
  updateProfile,
  requestOtp,
  sendOtp:               requestOtp,
  verifyOtpEndpoint,
  otpStore,
  generateOtpToken,
  storeOtp,
  verifyAndConsumeOtp,
};
