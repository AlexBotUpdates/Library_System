'use strict';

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

describe('Phase 12 — Atomic Copy Allocation & SELECT ... FOR UPDATE Concurrency Guard', () => {
  let patron1Token;
  let patron2Token;
  let patron3Token;

  beforeEach(() => {
    jest.clearAllMocks();

    patron1Token = signTestToken({ id: 10, email: 'patron1@libsys.dev', role: 'CUSTOMER' });
    patron2Token = signTestToken({ id: 11, email: 'patron2@libsys.dev', role: 'CUSTOMER' });
    patron3Token = signTestToken({ id: 12, email: 'patron3@libsys.dev', role: 'CUSTOMER' });

    mockActiveDb = createStatefulMockDb({
      users: [
        { id: 10, email: 'patron1@libsys.dev', role: 'CUSTOMER', is_active: true },
        { id: 11, email: 'patron2@libsys.dev', role: 'CUSTOMER', is_active: true },
        { id: 12, email: 'patron3@libsys.dev', role: 'CUSTOMER', is_active: true },
      ],
      customers: [
        { id: 101, user_id: 10, full_name: 'Patron One' },
        { id: 102, user_id: 11, full_name: 'Patron Two' },
        { id: 103, user_id: 12, full_name: 'Patron Three' },
      ],
      branches: [
        { id: 1, name: 'Central Library', address_id: 1, is_active: true },
      ],
      books: [
        { id: 1, title: 'PostgreSQL Internals', isbn: '9781000000001', language: 'English' },
        { id: 2, title: 'Operating Systems', isbn: '9781000000002', language: 'English' },
      ],
      copies: [
        { id: 1001, book_id: 1, branch_id: 1, barcode: 'PG-001', condition: 'NEW', status: 'AVAILABLE', is_active: true },
        { id: 2001, book_id: 2, branch_id: 1, barcode: 'OS-001', condition: 'GOOD', status: 'AVAILABLE', is_active: true },
        { id: 2002, book_id: 2, branch_id: 1, barcode: 'OS-002', condition: 'GOOD', status: 'AVAILABLE', is_active: true },
      ],
      issues: [],
      fines: [
        { id: 701, issue_id: 999, customer_id: 103, amount: '550.00', status: 'UNPAID', currency: 'INR' },
      ],
    });
  });

  test('blocks concurrent double-checkout on a single explicit copyId via SELECT ... FOR UPDATE', async () => {
    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/issues')
        .set('Cookie', `libsys_token=${patron1Token}`)
        .send({ copyId: 1001, days: 14 }),
      request(app)
        .post('/api/issues')
        .set('Cookie', `libsys_token=${patron2Token}`)
        .send({ copyId: 1001, days: 14 }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const winner = resA.status === 201 ? resA : resB;
    const loser = resA.status === 409 ? resA : resB;

    expect(winner.body.data.copy_id).toBe(1001);
    expect(winner.body.data.status).toBe('ACTIVE');
    expect(loser.body.error).toMatch(/unavailable|already/i);

    const activeIssuesForCopy = mockActiveDb.state.issues.filter(
      (i) => i.copy_id === 1001 && (i.status === 'ACTIVE' || i.status === 'OVERDUE')
    );
    expect(activeIssuesForCopy).toHaveLength(1);

    const targetCopy = mockActiveDb.state.copies.find((c) => c.id === 1001);
    expect(targetCopy.status).toBe('ISSUED');

    const lockQueries = mockActiveDb.queryLog.filter((q) =>
      q.sql.includes('FROM book_copy bc WHERE bc.id = $1 FOR UPDATE')
    );
    expect(lockQueries.length).toBeGreaterThanOrEqual(2);

    const rollbacks = mockActiveDb.queryLog.filter((q) => q.sql === 'ROLLBACK');
    const commits = mockActiveDb.queryLog.filter((q) => q.sql === 'COMMIT');
    expect(commits).toHaveLength(1);
    expect(rollbacks).toHaveLength(1);
  });

  test('prevents duplicate allocation on concurrent bookId requests using FOR UPDATE SKIP LOCKED', async () => {
    const [resA, resB, resC] = await Promise.all([
      request(app)
        .post('/api/issues')
        .set('Cookie', `libsys_token=${patron1Token}`)
        .send({ bookId: 1, days: 14 }),
      request(app)
        .post('/api/issues')
        .set('Cookie', `libsys_token=${patron2Token}`)
        .send({ bookId: 1, days: 14 }),
      request(app)
        .post('/api/issues')
        .set('Cookie', `libsys_token=${patron1Token}`)
        .send({ bookId: 1, days: 14 }),
    ]);

    const results = [resA, resB, resC];
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(2);
    expect(mockActiveDb.state.issues.filter((i) => i.copy_id === 1001)).toHaveLength(1);

    const skipLockedCalls = mockActiveDb.queryLog.filter((q) =>
      q.sql.includes('FOR UPDATE SKIP LOCKED')
    );
    expect(skipLockedCalls.length).toBe(3);
  });

  test('allocates distinct physical copies across 5 concurrent requests for a 2-copy book', async () => {
    const requests = Array.from({ length: 5 }, (_, idx) =>
      request(app)
        .post('/api/issues')
        .set('Cookie', `libsys_token=${idx % 2 === 0 ? patron1Token : patron2Token}`)
        .send({ bookId: 2, days: 7 })
    );

    const responses = await Promise.all(requests);
    const created = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 409);

    expect(created).toHaveLength(2);
    expect(rejected).toHaveLength(3);

    const allocatedCopyIds = created.map((r) => r.body.data.copy_id).sort((a, b) => a - b);
    expect(allocatedCopyIds).toEqual([2001, 2002]);
    expect(new Set(allocatedCopyIds).size).toBe(2);

    expect(mockActiveDb.state.copies.find((c) => c.id === 2001).status).toBe('ISSUED');
    expect(mockActiveDb.state.copies.find((c) => c.id === 2002).status).toBe('ISSUED');
  });

  test('blocks borrowing with 403 and rolls back when unpaid fines exceed 500.00 INR', async () => {
    const res = await request(app)
      .post('/api/issues')
      .set('Cookie', `libsys_token=${patron3Token}`)
      .send({ copyId: 1001, days: 14 });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Borrowing blocked/i);
    expect(mockActiveDb.state.copies.find((c) => c.id === 1001).status).toBe('AVAILABLE');
    expect(mockActiveDb.queryLog.some((q) => q.sql === 'ROLLBACK')).toBe(true);
  });
});
