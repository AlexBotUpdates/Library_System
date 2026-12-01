'use strict';

const bcrypt = require('bcrypt');
const request = require('supertest');
const {
  setupTestEnv,
  signTestToken,
  extractCookieHeader,
  createStatefulMockDb,
} = require('./helpers/testDbHarness');

setupTestEnv();

let mockActiveDb = createStatefulMockDb();
const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'mock-smtp-id' });

jest.mock('../backend/src/config/db', () => ({
  query: (...args) => mockActiveDb.query(...args),
  getClient: () => mockActiveDb.getClient(),
  pool: { end: () => mockActiveDb.pool.end() },
}));

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({
    sendMail: (...args) => mockSendMail(...args),
  })),
}));

const app = require('../backend/src/index');
const authController = require('../backend/src/controllers/authController');

describe('Phase 12 — Authentication Gate & Mock OTP Verification Tokens', () => {
  let customerHash;
  let librarianHash;

  beforeAll(async () => {
    customerHash = await bcrypt.hash('CustomerPass!23', 4);
    librarianHash = await bcrypt.hash('LibrarianPass!23', 4);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    authController.otpStore.clear();
    process.env.SMTP_USER = '';
    process.env.SMTP_PASS = '';

    mockActiveDb = createStatefulMockDb({
      users: [
        {
          id: 10,
          email: 'patron.one@libsys.dev',
          password_hash: customerHash,
          role: 'CUSTOMER',
          is_active: true,
          created_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 11,
          email: 'patron.two@libsys.dev',
          password_hash: customerHash,
          role: 'CUSTOMER',
          is_active: true,
          created_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 12,
          email: 'suspended@libsys.dev',
          password_hash: customerHash,
          role: 'CUSTOMER',
          is_active: false,
          created_at: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 20,
          email: 'chief.librarian@libsys.dev',
          password_hash: librarianHash,
          role: 'LIBRARIAN',
          is_active: true,
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      customers: [
        { id: 101, user_id: 10, full_name: 'Patron One', phone: '+919800000001', address_id: null },
        { id: 102, user_id: 11, full_name: 'Patron Two', phone: '+919800000002', address_id: null },
        { id: 103, user_id: 12, full_name: 'Suspended Patron', phone: null, address_id: null },
      ],
      librarians: [
        { id: 201, user_id: 20, full_name: 'Chief Librarian', employee_code: 'EMP-001', branch_id: 1 },
      ],
      branches: [
        { id: 1, name: 'Central Library', address_id: 1, is_active: true },
      ],
      books: [
        { id: 1, title: 'Designing Data-Intensive Applications', isbn: '9781449373320', language: 'English' },
      ],
      copies: [
        { id: 501, book_id: 1, branch_id: 1, barcode: 'BC-501', condition: 'GOOD', status: 'ISSUED', is_active: true },
      ],
      issues: [
        {
          id: 901,
          customer_id: 101,
          copy_id: 501,
          branch_id: 1,
          issued_at: '2026-11-01T00:00:00.000Z',
          due_at: '2026-11-15T00:00:00.000Z',
          status: 'ACTIVE',
        },
      ],
    });
  });

  describe('Authentication Gate & RBAC Boundaries', () => {
    test('rejects unauthenticated requests to protected routes with 401', async () => {
      const endpoints = [
        { method: 'get', path: '/api/auth/me' },
        { method: 'get', path: '/api/profile' },
        { method: 'get', path: '/api/issues' },
        { method: 'get', path: '/api/fines' },
        { method: 'get', path: '/api/reports/summary' },
      ];

      for (const ep of endpoints) {
        const res = await request(app)[ep.method](ep.path);
        expect(res.status).toBe(401);
        expect(res.body.error).toMatch(/Authentication required/i);
      }
    });

    test('rejects tampered, malformed, and Bearer-invalid JWT tokens with 401', async () => {
      const tamperedRes = await request(app)
        .get('/api/auth/me')
        .set('Cookie', 'libsys_token=eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MTB9.bad_sig');
      expect(tamperedRes.status).toBe(401);
      expect(tamperedRes.body.error).toMatch(/Invalid or expired token/i);

      const bearerRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.value');
      expect(bearerRes.status).toBe(401);
    });

    test('authenticates customer with HttpOnly cookie and resolves profile via token', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'PATRON.ONE@LIBSYS.DEV', password: 'CustomerPass!23' });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.role).toBe('CUSTOMER');
      expect(loginRes.body.data.email).toBe('patron.one@libsys.dev');

      const rawCookie = loginRes.headers['set-cookie'][0];
      expect(rawCookie).toMatch(/libsys_token=/);
      expect(rawCookie).toMatch(/HttpOnly/i);
      expect(rawCookie).toMatch(/SameSite=Strict/i);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Cookie', extractCookieHeader(loginRes));

      expect(meRes.status).toBe(200);
      expect(meRes.body.data.customerId).toBe(101);
      expect(meRes.body.data.fullName).toBe('Patron One');
    });

    test('blocks deactivated accounts with 403 and invalid passwords with 401', async () => {
      const deactivatedRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'suspended@libsys.dev', password: 'CustomerPass!23' });
      expect(deactivatedRes.status).toBe(403);
      expect(deactivatedRes.body.error).toMatch(/deactivated/i);

      const wrongPassRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'patron.one@libsys.dev', password: 'WrongPassword!' });
      expect(wrongPassRes.status).toBe(401);
      expect(wrongPassRes.body.error).toMatch(/Invalid email or password/i);
    });

    test('enforces role gate blocking CUSTOMER from LIBRARIAN routes with 403', async () => {
      const customerToken = signTestToken({
        id: 10,
        email: 'patron.one@libsys.dev',
        role: 'CUSTOMER',
      });

      const reportRes = await request(app)
        .get('/api/reports/summary')
        .set('Cookie', `libsys_token=${customerToken}`);
      expect(reportRes.status).toBe(403);

      const waiveRes = await request(app)
        .post('/api/fines/1/waive')
        .set('Cookie', `libsys_token=${customerToken}`)
        .send({ reason: 'Unauthorized attempt' });
      expect(waiveRes.status).toBe(403);

      const createBranchRes = await request(app)
        .post('/api/branches')
        .set('Cookie', `libsys_token=${customerToken}`)
        .send({
          name: 'Rogue Branch',
          street: '100 Main',
          city: 'Mumbai',
          state: 'MH',
          postalCode: '400001',
        });
      expect(createBranchRes.status).toBe(403);

      const librarianToken = signTestToken({
        id: 20,
        email: 'chief.librarian@libsys.dev',
        role: 'LIBRARIAN',
      });
      const allowedReportRes = await request(app)
        .get('/api/reports/summary')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(allowedReportRes.status).toBe(200);
    });

    test('prevents cross-customer record access on issues and fine queries', async () => {
      const patronTwoToken = signTestToken({
        id: 11,
        email: 'patron.two@libsys.dev',
        role: 'CUSTOMER',
      });

      const crossIssueRes = await request(app)
        .get('/api/issues/901')
        .set('Cookie', `libsys_token=${patronTwoToken}`);
      expect(crossIssueRes.status).toBe(403);

      const crossFinesRes = await request(app)
        .get('/api/fines?customerId=101')
        .set('Cookie', `libsys_token=${patronTwoToken}`);
      expect(crossFinesRes.status).toBe(200);
      const fineQueries = mockActiveDb.queryLog.filter((q) => q.sql.includes('FROM fine f'));
      expect(fineQueries.some((q) => q.params.includes(102) && !q.params.includes(101))).toBe(true);
    });

    test('clears auth cookie on logout', async () => {
      const token = signTestToken({ id: 10, email: 'patron.one@libsys.dev', role: 'CUSTOMER' });
      const res = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', `libsys_token=${token}`);

      expect(res.status).toBe(200);
      expect(res.headers['set-cookie'][0]).toMatch(/libsys_token=;/);
    });
  });

  describe('Mock OTP Verification Token Lifecycle', () => {
    test('generates cryptographically uniform 6-digit numeric OTP tokens', () => {
      for (let i = 0; i < 25; i++) {
        const otp = authController.generateOtpToken();
        expect(otp).toMatch(/^\d{6}$/);
        const numeric = Number(otp);
        expect(numeric).toBeGreaterThanOrEqual(100000);
        expect(numeric).toBeLessThan(1000000);
      }
    });

    test('stores and dispatches mock OTP via /api/auth/send-otp with normalized email', async () => {
      process.env.SMTP_USER = 'mock.sender@gmail.com';
      process.env.SMTP_PASS = 'mock-app-password';

      const res = await request(app)
        .post('/api/auth/send-otp')
        .send({ email: '  New.Patron@LibSys.Dev  ' });

      expect(res.status).toBe(200);
      expect(res.body.message).toMatch(/new\.patron@libsys\.dev/);

      const stored = authController.otpStore.get('new.patron@libsys.dev');
      expect(stored).toBeDefined();
      expect(stored.otp).toMatch(/^\d{6}$/);
      expect(stored.expiresAt).toBeGreaterThan(Date.now());

      expect(mockSendMail).toHaveBeenCalledTimes(1);
      const mailArg = mockSendMail.mock.calls[0][0];
      expect(mailArg.to).toBe('new.patron@libsys.dev');
      expect(mailArg.subject).toContain(stored.otp);
    });

    test('verifies OTP once via /api/auth/verify-otp and enforces single-use consumption', async () => {
      const sendRes = await request(app)
        .post('/api/auth/request-otp')
        .send({ email: 'verify.flow@libsys.dev' });
      expect(sendRes.status).toBe(200);

      const stored = authController.otpStore.get('verify.flow@libsys.dev');
      expect(stored).toBeDefined();

      const wrongRes = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'verify.flow@libsys.dev', otp: '000000' === stored.otp ? '111111' : '000000' });
      expect(wrongRes.status).toBe(400);
      expect(authController.otpStore.has('verify.flow@libsys.dev')).toBe(true);

      const validRes = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'VERIFY.FLOW@libsys.dev', otp: ` ${stored.otp} ` });
      expect(validRes.status).toBe(200);
      expect(validRes.body.message).toMatch(/OTP verified successfully/i);
      expect(authController.otpStore.has('verify.flow@libsys.dev')).toBe(false);

      const replayRes = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'verify.flow@libsys.dev', otp: stored.otp });
      expect(replayRes.status).toBe(400);
      expect(replayRes.body.error).toMatch(/Invalid or expired OTP/i);
    });

    test('rejects expired OTP tokens and purges them from otpStore', async () => {
      authController.storeOtp('expired.user@libsys.dev', '654321');
      const record = authController.otpStore.get('expired.user@libsys.dev');
      record.expiresAt = Date.now() - 1000;

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'expired.user@libsys.dev', otp: '654321' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Invalid or expired OTP/i);
      expect(authController.otpStore.has('expired.user@libsys.dev')).toBe(false);
    });

    test('rejects malformed OTP request and verification payloads with 400', async () => {
      const missingEmail = await request(app).post('/api/auth/send-otp').send({});
      expect(missingEmail.status).toBe(400);

      const missingOtp = await request(app)
        .post('/api/auth/verify-otp')
        .send({ email: 'user@libsys.dev' });
      expect(missingOtp.status).toBe(400);
    });
  });
});
