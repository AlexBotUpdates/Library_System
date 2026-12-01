'use strict';

const crypto = require('crypto');
const request = require('supertest');
const {
  setupTestEnv,
  signTestToken,
  createStatefulMockDb,
} = require('./helpers/testDbHarness');

setupTestEnv();

let mockActiveDb = createStatefulMockDb();

jest.mock('../backend/src/config/db', () => ({
  query: (...args) => mockActiveDb.query(...args),
  getClient: () => mockActiveDb.getClient(),
  pool: { end: () => mockActiveDb.pool.end() },
}));

const app = require('../backend/src/index');
const fineService = require('../backend/src/services/fineService');

describe('Phase 12 — Financial Currency Precision (NUMERIC & DAILY_FINE_RATE_INR)', () => {
  const ORIGINAL_DAILY_RATE = process.env.DAILY_FINE_RATE_INR;
  let patronToken;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.DAILY_FINE_RATE_INR = '10.00';
    patronToken = signTestToken({ id: 10, email: 'patron1@libsys.dev', role: 'CUSTOMER' });

    const returnCode = 'DEP777';
    const returnCodeHash = crypto.createHash('sha256').update(returnCode).digest('hex');
    const nearlyFiveDaysMs = 5 * 86400000 - 60000;

    mockActiveDb = createStatefulMockDb({
      users: [
        { id: 10, email: 'patron1@libsys.dev', role: 'CUSTOMER', is_active: true },
      ],
      customers: [
        { id: 101, user_id: 10, full_name: 'Patron One' },
      ],
      branches: [
        { id: 1, name: 'Central Library', address_id: 1, is_active: true },
      ],
      dropboxes: [
        { id: 11, branch_id: 1, label: 'DROP-01', lat: 12.9716, lng: 77.5946, is_active: true },
      ],
      books: [
        { id: 1, title: 'Numerical Computing', isbn: '9781000000100', language: 'English' },
      ],
      copies: [
        { id: 501, book_id: 1, branch_id: 1, barcode: 'NUM-501', condition: 'GOOD', status: 'ISSUED', is_active: true },
        { id: 502, book_id: 1, branch_id: 1, barcode: 'NUM-502', condition: 'GOOD', status: 'ISSUED', is_active: true },
      ],
      issues: [
        {
          id: 901,
          customer_id: 101,
          copy_id: 501,
          branch_id: 1,
          issued_at: new Date(Date.now() - 20 * 86400000).toISOString(),
          due_at: new Date(Date.now() - nearlyFiveDaysMs).toISOString(),
          status: 'ACTIVE',
        },
        {
          id: 902,
          customer_id: 101,
          copy_id: 502,
          branch_id: 1,
          issued_at: new Date(Date.now() - 20 * 86400000).toISOString(),
          due_at: new Date(Date.now() - nearlyFiveDaysMs).toISOString(),
          status: 'ACTIVE',
        },
      ],
      returns: [
        {
          id: 801,
          issue_id: 902,
          dropbox_id: 11,
          return_code_hash: returnCodeHash,
          code_expires_at: new Date(Date.now() + 86400000).toISOString(),
          status: 'DROPBOX_SELECTED',
        },
      ],
      fines: [
        { id: 301, issue_id: 901, customer_id: 101, amount: '0.10', reason: 'Drift check A', status: 'UNPAID', currency: 'INR' },
        { id: 302, issue_id: 901, customer_id: 101, amount: '0.20', reason: 'Drift check B', status: 'UNPAID', currency: 'INR' },
        { id: 303, issue_id: 901, customer_id: 101, amount: '19.99', reason: 'Drift check C', status: 'UNPAID', currency: 'INR' },
        { id: 304, issue_id: 901, customer_id: 101, amount: '10.01', reason: 'Drift check D', status: 'UNPAID', currency: 'INR' },
      ],
      payments: [],
    });
  });

  afterAll(() => {
    if (ORIGINAL_DAILY_RATE === undefined) {
      delete process.env.DAILY_FINE_RATE_INR;
    } else {
      process.env.DAILY_FINE_RATE_INR = ORIGINAL_DAILY_RATE;
    }
  });

  describe('Integer Paise Arithmetic & IEEE-754 Drift Prevention', () => {
    test('computes exact DAILY_FINE_RATE_INR totals as NUMERIC(10,2) strings for IEEE-754 hazard rates', () => {
      const baseTime = Date.UTC(2026, 10, 1, 12, 0, 0);

      process.env.DAILY_FINE_RATE_INR = '0.10';
      const threeDayMicro = fineService.calculateOverdueFine(
        new Date(baseTime),
        new Date(baseTime + 3 * 86400000)
      );
      expect(threeDayMicro.overdueDays).toBe(3);
      expect(threeDayMicro.dailyRate).toBe('0.10');
      expect(threeDayMicro.amount).toBe('0.30');
      expect(typeof threeDayMicro.amount).toBe('string');

      process.env.DAILY_FINE_RATE_INR = '19.99';
      const sevenDayOdd = fineService.calculateOverdueFine(
        new Date(baseTime),
        new Date(baseTime + 7 * 86400000)
      );
      expect(sevenDayOdd.overdueDays).toBe(7);
      expect(sevenDayOdd.dailyRate).toBe('19.99');
      expect(sevenDayOdd.amount).toBe('139.93');

      process.env.DAILY_FINE_RATE_INR = '33.33';
      const threeDayThirds = fineService.calculateOverdueFine(
        new Date(baseTime),
        new Date(baseTime + 3 * 86400000)
      );
      expect(threeDayThirds.amount).toBe('99.99');

      process.env.DAILY_FINE_RATE_INR = '10.00';
      const defaultTenDay = fineService.calculateOverdueFine(
        new Date(baseTime),
        new Date(baseTime + 14 * 86400000)
      );
      expect(defaultTenDay.amount).toBe('140.00');
      expect(defaultTenDay.amount).toMatch(/^\d+\.\d{2}$/);
    });

    test('returns 0.00 when return occurs on or before due_at and falls back safely on invalid rate', () => {
      const due = new Date('2026-11-10T12:00:00.000Z');
      const early = new Date('2026-11-10T11:59:59.000Z');
      const exact = new Date('2026-11-10T12:00:00.000Z');

      expect(fineService.calculateOverdueFine(due, early)).toEqual({
        overdueDays: 0,
        amount: '0.00',
        dailyRate: '10.00',
      });
      expect(fineService.calculateOverdueFine(due, exact).amount).toBe('0.00');

      process.env.DAILY_FINE_RATE_INR = '-25.00';
      expect(fineService.getDailyFineRatePaise()).toBe(1000);

      process.env.DAILY_FINE_RATE_INR = 'not-a-number';
      expect(fineService.getDailyFineRatePaise()).toBe(1000);
    });

    test('rejects sub-paisa precision with 422 and negative or NaN values with 400', () => {
      expect(fineService.toSafePaise('19.99')).toEqual({ paise: 1999, formatted: '19.99' });
      expect(fineService.toSafePaise(10.5)).toEqual({ paise: 1050, formatted: '10.50' });

      expect(() => fineService.toSafePaise('10.125')).toThrow(/sub-paisa precision/i);
      try {
        fineService.toSafePaise('0.001');
      } catch (err) {
        expect(err.status).toBe(422);
      }

      try {
        fineService.toSafePaise(-5);
      } catch (err) {
        expect(err.status).toBe(400);
      }

      try {
        fineService.toSafePaise('abc');
      } catch (err) {
        expect(err.status).toBe(400);
      }
    });
  });

  describe('NUMERIC End-to-End Persistence, Fine Clock Stop & Atomic Settlement', () => {
    test('persists exact NUMERIC(10,2) fine using DAILY_FINE_RATE_INR when dropbox deposit stops clock', async () => {
      process.env.DAILY_FINE_RATE_INR = '19.99';

      const res = await request(app)
        .post('/api/returns/verify-deposit')
        .send({ returnCode: 'DEP777', dropboxId: 11 });

      expect(res.status).toBe(200);
      expect(res.body.data.returnTransaction.status).toBe('IN_DROPBOX');
      expect(res.body.data.fine).toBeDefined();
      expect(res.body.data.fine.amount).toBe('99.95');
      expect(typeof res.body.data.fine.amount).toBe('string');
      expect(res.body.data.fine.amount).toMatch(/^\d+\.\d{2}$/);

      const insertCall = mockActiveDb.queryLog.find((q) => q.sql.startsWith('INSERT INTO fine'));
      expect(insertCall).toBeDefined();
      expect(insertCall.params[2]).toBe('99.95');
    });

    test('returns NUMERIC amounts as exact 2-decimal strings on /api/fines and /api/fines/summary', async () => {
      const listRes = await request(app)
        .get('/api/fines')
        .set('Cookie', `libsys_token=${patronToken}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data.items).toHaveLength(4);
      for (const item of listRes.body.data.items) {
        expect(typeof item.amount).toBe('string');
        expect(item.amount).toMatch(/^\d+\.\d{2}$/);
      }

      const summaryRes = await request(app)
        .get('/api/fines/summary')
        .set('Cookie', `libsys_token=${patronToken}`);

      expect(summaryRes.status).toBe(200);
      expect(summaryRes.body.data.totalAssessed).toBe('30.30');
      expect(summaryRes.body.data.totalUnpaid).toBe('30.30');
      expect(summaryRes.body.data.totalPaid).toBe('0.00');
      expect(summaryRes.body.data.currency).toBe('INR');
    });

    test('settles multiple decimal fines in /api/fines/pay-all with zero floating-point drift', async () => {
      const payAllRes = await request(app)
        .post('/api/fines/pay-all')
        .set('Cookie', `libsys_token=${patronToken}`)
        .send({ method: 'SIMULATED' });

      expect(payAllRes.status).toBe(200);
      expect(payAllRes.body.data.finesSettledCount).toBe(4);
      expect(payAllRes.body.data.totalAmountSettled).toBe('30.30');
      expect(typeof payAllRes.body.data.totalAmountSettled).toBe('string');

      const summaryAfter = await request(app)
        .get('/api/fines/summary')
        .set('Cookie', `libsys_token=${patronToken}`);

      expect(summaryAfter.body.data.totalUnpaid).toBe('0.00');
      expect(summaryAfter.body.data.totalPaid).toBe('30.30');
    });

    test('rejects partial payment with 422 and blocks concurrent double-payment with 409 via FOR UPDATE', async () => {
      const partialRes = await request(app)
        .post('/api/fines/303/pay')
        .set('Cookie', `libsys_token=${patronToken}`)
        .send({ amount: 10.0, method: 'SIMULATED' });

      expect(partialRes.status).toBe(422);
      expect(partialRes.body.error).toMatch(/Partial payments are not permitted/i);

      const [payA, payB] = await Promise.all([
        request(app)
          .post('/api/fines/303/pay')
          .set('Cookie', `libsys_token=${patronToken}`)
          .send({ amount: 19.99, method: 'UPI' }),
        request(app)
          .post('/api/fines/303/pay')
          .set('Cookie', `libsys_token=${patronToken}`)
          .send({ amount: 19.99, method: 'UPI' }),
      ]);

      const statuses = [payA.status, payB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const completedPayments = mockActiveDb.state.payments.filter((p) => p.fine_id === 303);
      expect(completedPayments).toHaveLength(1);
      expect(completedPayments[0].amount).toBe('19.99');

      const lockQuery = mockActiveDb.queryLog.find((q) =>
        q.sql.includes('SELECT * FROM fine WHERE id = $1 FOR UPDATE')
      );
      expect(lockQuery).toBeDefined();
    });
  });
});
