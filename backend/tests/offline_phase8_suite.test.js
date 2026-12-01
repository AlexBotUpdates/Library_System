'use strict';

const mockQuery = jest.fn();
const mockClientQuery = jest.fn();
const mockClientRelease = jest.fn();
const mockGetClient = jest.fn().mockResolvedValue({
  query: mockClientQuery,
  release: mockClientRelease,
});

jest.mock('../src/config/db', () => ({
  query: (...args) => mockQuery(...args),
  getClient: () => mockGetClient(),
  pool: { end: jest.fn().mockResolvedValue(true) },
}));

const request = require('supertest');
const bcrypt  = require('bcrypt');
const jwt     = require('jsonwebtoken');
const app     = require('../src/index');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_corporate_library_token_change_in_prod';

function createToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

describe('Phase 8 — Offline Master Validation Suite (TC-01 through TC-15)', () => {

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('TC-01: Customer login success returns JWT cookie and customer profile', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        id: 10,
        email: 'customer1@libsys.dev',
        password_hash: passwordHash,
        role: 'CUSTOMER',
        is_active: true,
      }],
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('customer1@libsys.dev');
    expect(res.body.data.user.role).toBe('CUSTOMER');
    expect(res.headers['set-cookie']).toBeDefined();
  });

  test('TC-02: Librarian login success returns JWT cookie and librarian role', async () => {
    const passwordHash = await bcrypt.hash('librarianPass', 10);
    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        id: 20,
        email: 'librarian1@libsys.dev',
        password_hash: passwordHash,
        role: 'LIBRARIAN',
        is_active: true,
      }],
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'librarian1@libsys.dev', password: 'librarianPass' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('LIBRARIAN');
  });

  test('TC-03: Invalid credentials are rejected with 401', async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nonexistent@libsys.dev', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Invalid email or password/i);
  });

  test('TC-04: Customer blocked from librarian-only API with 403 Forbidden', async () => {
    const customerToken = createToken({ id: 10, email: 'customer1@libsys.dev', role: 'CUSTOMER' });

    const res = await request(app)
      .get('/api/reports/summary')
      .set('Cookie', `token=${customerToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Forbidden/i);
  });

  test('TC-05: Customer cannot query another customer private records', async () => {
    const customerToken = createToken({ id: 10, email: 'customer1@libsys.dev', role: 'CUSTOMER' });

    mockQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 5 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] });

    const res = await request(app)
      .get('/api/fines?customerId=99')
      .set('Cookie', `token=${customerToken}`);

    expect(res.status).toBe(200);
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('f.customer_id = $1'),
      expect.arrayContaining([5])
    );
  });

  test('TC-06: Book search and book details return metadata with copies', async () => {
    mockQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ total: 1 }] })
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{
          id: 1,
          title: 'Clean Code',
          isbn: '9780132350884',
          total_copies: 3,
          available_copies: 2,
        }],
      });

    const res = await request(app).get('/api/books?search=Clean');
    expect(res.status).toBe(200);
    expect(res.body.data.items[0].title).toBe('Clean Code');
    expect(res.body.data.items[0].available_copies).toBe(2);
  });

  test('TC-07: Availability is derived from physical book_copy status records', async () => {
    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        book_id: 1,
        total_copies: 2,
        available_copies: 1,
        issued_copies: 1,
      }],
    });

    const { getBookById } = require('../src/services/bookService');
    const book = await getBookById(1);

    expect(book).toBeDefined();
    expect(book.total_copies).toBe(2);
    expect(book.available_copies).toBe(1);
    expect(book.issued_copies).toBe(1);
  });

  test('TC-08: Borrow succeeds with transaction and row lock when copy is available', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 5, is_active: true }] });
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ unpaid_fines: 0, total_due: '0.00' }] });
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 101, branch_id: 1 }] });
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        id: 50,
        customer_id: 5,
        copy_id: 101,
        branch_id: 1,
        status: 'ACTIVE',
        issued_at: new Date().toISOString(),
        due_at: new Date(Date.now() + 14 * 86400000).toISOString(),
      }],
    });
    mockClientQuery.mockResolvedValueOnce({});

    const { borrowBook } = require('../src/services/issueService');
    const result = await borrowBook({ customerId: 5, bookId: 1, days: 14 });

    expect(result.id).toBe(50);
    expect(result.status).toBe('ACTIVE');
    expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
    expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
  });

  test('TC-09: Borrow rejected with 409 when no copies are available', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 5, is_active: true }] });
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ unpaid_fines: 0, total_due: '0.00' }] });
    mockClientQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    mockClientQuery.mockResolvedValueOnce({});

    const { borrowBook } = require('../src/services/issueService');
    await expect(borrowBook({ customerId: 5, bookId: 1 })).rejects.toMatchObject({
      status: 409,
      message: /No available copies found/i,
    });
  });

  test('TC-10: Concurrency safety prevents duplicate active issue on single copy', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 5, is_active: true }] });
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ unpaid_fines: 0, total_due: '0.00' }] });
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: 101, book_id: 1, branch_id: 1, status: 'AVAILABLE', is_active: true }],
    });
    mockClientQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 49 }] });
    mockClientQuery.mockResolvedValueOnce({});

    const { borrowBook } = require('../src/services/issueService');
    await expect(borrowBook({ customerId: 5, copyId: 101 })).rejects.toMatchObject({
      status: 409,
      message: /Copy is already actively issued/i,
    });
  });

  test('TC-11: Verified deposit immediately sets status to IN_DROPBOX and records deposited_at', async () => {
    const futureDue = new Date(Date.now() + 5 * 86400000);
    const returnCode = 'RET123';

    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        id: 77,
        issue_id: 50,
        customer_id: 5,
        copy_id: 101,
        due_at: futureDue,
        code_expires_at: new Date(Date.now() + 86400000),
        status: 'DROPBOX_SELECTED',
      }],
    });
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        id: 77,
        status: 'IN_DROPBOX',
        deposited_at: new Date(),
      }],
    });
    mockClientQuery.mockResolvedValueOnce({});

    const { verifyDropboxDeposit } = require('../src/services/returnService');
    const res = await verifyDropboxDeposit({ returnCode, dropboxId: 2 });

    expect(res.success).toBe(true);
    expect(res.returnTransaction.status).toBe('IN_DROPBOX');
    expect(res.depositedAt).toBeDefined();
    expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
  });

  test('TC-12: Fine accrual clock stops at deposited_at timestamp rather than staff receipt', async () => {
    const pastDue = new Date(Date.now() - 5 * 86400000);
    const depositedAt = new Date(Date.now() - 2 * 86400000);

    const { calculateOverdueFine } = require('../src/services/fineService');
    const fineAtDeposit = calculateOverdueFine(pastDue, depositedAt);
    const fineAtCurrentTime = calculateOverdueFine(pastDue, new Date());

    expect(fineAtDeposit.overdueDays).toBe(3);
    expect(fineAtDeposit.amount).toBe('30.00');
    expect(fineAtCurrentTime.overdueDays).toBe(5);
    expect(fineAtCurrentTime.amount).toBe('50.00');
  });

  test('TC-13: Invalid or expired return code is rejected with 400/410', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    mockClientQuery.mockResolvedValueOnce({});

    const { verifyDropboxDeposit } = require('../src/services/returnService');
    await expect(verifyDropboxDeposit({ returnCode: 'BADCODE' })).rejects.toMatchObject({
      status: 400,
      message: /Invalid or already used return code/i,
    });

    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        id: 78,
        code_expires_at: new Date(Date.now() - 10000),
        status: 'RETURN_REQUESTED',
      }],
    });
    mockClientQuery.mockResolvedValueOnce({});

    await expect(verifyDropboxDeposit({ returnCode: 'EXPIRED' })).rejects.toMatchObject({
      status: 410,
      message: /Return code has expired/i,
    });
  });

  test('TC-14: Invalid input is rejected by Zod validation with 400 Bad Request', async () => {
    const res = await request(app)
      .post('/api/returns/verify-deposit')
      .send({ returnCode: '' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Validation failed/i);
  });

  test('TC-15: Librarian report summary endpoint aggregates real database figures', async () => {
    const librarianToken = createToken({ id: 20, email: 'librarian1@libsys.dev', role: 'LIBRARIAN' });

    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{
        total_books: 120,
        total_copies: 350,
        available_copies: 280,
        issued_copies: 60,
        maintenance_copies: 10,
        active_issues: 60,
        overdue_issues: 5,
        total_active_customers: 210,
        pending_returns: 4,
        active_dropboxes: 8,
        active_branches: 3,
        total_unpaid_fines: '450.00',
        total_revenue_collected: '3200.00',
      }],
    });

    const res = await request(app)
      .get('/api/reports/summary')
      .set('Cookie', `token=${librarianToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.inventory.totalBooks).toBe(120);
    expect(res.body.data.inventory.availableCopies).toBe(280);
    expect(res.body.data.operations.overdueIssues).toBe(5);
    expect(res.body.data.financials.totalUnpaidFines).toBe('450.00');
    expect(res.body.data.financials.totalRevenueCollected).toBe('3200.00');
  });

  test('Phase 9 — Currency Safety: Integer paise math prevents floating point precision drift', () => {
    const { calculateOverdueFine } = require('../src/services/fineService');
    const pastDue = new Date(Date.now() - 7 * 86400000);
    const calc = calculateOverdueFine(pastDue, new Date());

    expect(calc.overdueDays).toBe(7);
    expect(calc.amount).toBe('70.00');
    expect(calc.dailyRate).toBe('10.00');
  });

  test('Phase 9 — Transaction Safety: Partial payments are strictly rejected with 422', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: 1, customer_id: 5, amount: '50.00', status: 'UNPAID', currency: 'INR' }],
    });
    mockClientQuery.mockResolvedValueOnce({});

    const { payFine } = require('../src/services/fineService');
    await expect(payFine({ fineId: 1, customerId: 5, role: 'CUSTOMER', amount: 25 })).rejects.toMatchObject({
      status: 422,
      message: /Partial payments are not permitted/i,
    });
    expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK');
  });

  test('Phase 9 — Concurrency Guard: Paying an already PAID fine is rejected with 409 Conflict', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: 2, customer_id: 5, amount: '30.00', status: 'PAID', currency: 'INR' }],
    });
    mockClientQuery.mockResolvedValueOnce({});

    const { payFine } = require('../src/services/fineService');
    await expect(payFine({ fineId: 2, customerId: 5, role: 'CUSTOMER' })).rejects.toMatchObject({
      status: 409,
      message: /This fine has already been paid/i,
    });
    expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK');
  });

  test('Phase 9 — Atomic Batch Settlement: Settle all customer fines inside a single transaction', async () => {
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 2,
      rows: [
        { id: 10, customer_id: 5, amount: '20.00', status: 'UNPAID', currency: 'INR' },
        { id: 11, customer_id: 5, amount: '30.00', status: 'UNPAID', currency: 'INR' },
      ],
    });
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: 101, fine_id: 10, amount: '20.00', status: 'COMPLETED' }],
    });
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ id: 102, fine_id: 11, amount: '30.00', status: 'COMPLETED' }],
    });
    mockClientQuery.mockResolvedValueOnce({});
    mockClientQuery.mockResolvedValueOnce({});

    const { payAllFines } = require('../src/services/fineService');
    const result = await payAllFines({ customerId: 5, method: 'SIMULATED' });

    expect(result.success).toBe(true);
    expect(result.finesSettledCount).toBe(2);
    expect(result.totalAmountSettled).toBe('50.00');
    expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
    expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
  });

});
