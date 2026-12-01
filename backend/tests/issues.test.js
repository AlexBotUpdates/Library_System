'use strict';

const request = require('supertest');
const app = require('../src/index');
const db = require('../src/config/db');

function extractCookie(res) {
  const header = res.headers['set-cookie'];
  if (!header) return null;
  return Array.isArray(header) ? header[0].split(';')[0] : header.split(';')[0];
}

describe('Phase 5 — Borrowing, Renewals, Returns & Fines', () => {
  let customerCookie;
  let customer2Cookie;
  let librarianCookie;

  beforeAll(async () => {
    const custRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'password123' });
    if (custRes.status === 200) {
      customerCookie = extractCookie(custRes);
    }

    const cust2Res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer2@libsys.dev', password: 'password123' });
    if (cust2Res.status === 200) {
      customer2Cookie = extractCookie(cust2Res);
    }

    const libRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'librarian1@libsys.dev', password: 'password123' });
    if (libRes.status === 200) {
      librarianCookie = extractCookie(libRes);
    }
  });

  afterAll(async () => {
    await db.pool.end();
  });

  test('TC-08: Borrow succeeds when a copy is available', async () => {
    if (!customerCookie || !librarianCookie) return;

    const copiesRes = await request(app)
      .get('/api/book-copies')
      .query({ status: 'AVAILABLE', limit: 1 });

    expect(copiesRes.status).toBe(200);
    const availableCopy = copiesRes.body.data.items[0];
    if (!availableCopy) return;

    const borrowRes = await request(app)
      .post('/api/issues')
      .set('Cookie', customerCookie)
      .send({ copyId: availableCopy.id, days: 14 });

    expect(borrowRes.status).toBe(201);
    expect(borrowRes.body.data.copy_id).toBe(availableCopy.id);
    expect(borrowRes.body.data.status).toBe('ACTIVE');
    expect(new Date(borrowRes.body.data.due_at).getTime()).toBeGreaterThan(Date.now());

    const copyDetail = await request(app).get(`/api/book-copies/${availableCopy.id}`);
    expect(copyDetail.body.data.status).toBe('ISSUED');
    expect(copyDetail.body.data.is_available).toBe(false);
  });

  test('TC-09: Borrow rejected when requested copy is already issued (409)', async () => {
    if (!customerCookie) return;

    const copiesRes = await request(app)
      .get('/api/book-copies')
      .query({ status: 'ISSUED', limit: 1 });

    if (copiesRes.body.data?.items?.length > 0) {
      const issuedCopy = copiesRes.body.data.items[0];
      const borrowRes = await request(app)
        .post('/api/issues')
        .set('Cookie', customerCookie)
        .send({ copyId: issuedCopy.id });

      expect(borrowRes.status).toBe(409);
      expect(borrowRes.body.error).toMatch(/unavailable|already/i);
    }
  });

  test('TC-10: Concurrent requests cannot double-allocate the same copy', async () => {
    if (!customerCookie || !customer2Cookie || !librarianCookie) return;

    const bookRes = await request(app).get('/api/books').query({ limit: 1 });
    if (!bookRes.body.data.items.length) return;
    const bookId = bookRes.body.data.items[0].id;

    const barcode = `CONC-${Date.now()}`;
    const copyCreate = await request(app)
      .post('/api/book-copies')
      .set('Cookie', librarianCookie)
      .send({
        bookId,
        branchId: 1,
        barcode,
        condition: 'NEW',
        status: 'AVAILABLE',
      });
    expect(copyCreate.status).toBe(201);
    const targetCopyId = copyCreate.body.data.id;

    const [req1, req2] = await Promise.all([
      request(app)
        .post('/api/issues')
        .set('Cookie', customerCookie)
        .send({ copyId: targetCopyId }),
      request(app)
        .post('/api/issues')
        .set('Cookie', customer2Cookie)
        .send({ copyId: targetCopyId }),
    ]);

    const statuses = [req1.status, req2.status];
    expect(statuses).toContain(201);
    expect(statuses).toContain(409);

    const activeIssuesRes = await db.query(
      `SELECT COUNT(*)::int AS count FROM issue WHERE copy_id = $1 AND status IN ('ACTIVE', 'OVERDUE')`,
      [targetCopyId]
    );
    expect(activeIssuesRes.rows[0].count).toBe(1);
  });

  test('TC-Renew: Customer can renew active issue', async () => {
    if (!customerCookie) return;

    const issuesRes = await request(app)
      .get('/api/issues')
      .set('Cookie', customerCookie)
      .query({ status: 'ACTIVE', limit: 1 });

    if (issuesRes.body.data?.items?.length > 0) {
      const issue = issuesRes.body.data.items[0];
      const initialDue = new Date(issue.due_at).getTime();

      const renewRes = await request(app)
        .post(`/api/issues/${issue.id}/renew`)
        .set('Cookie', customerCookie)
        .send({ extensionDays: 7 });

      expect(renewRes.status).toBe(200);
      const newDue = new Date(renewRes.body.data.due_at).getTime();
      expect(newDue).toBeGreaterThan(initialDue);
    }
  });

  test('TC-11: Verified deposit records deposited_at and transitions status to IN_DROPBOX', async () => {
    if (!customerCookie) return;

    const issuesRes = await request(app)
      .get('/api/issues')
      .set('Cookie', customerCookie)
      .query({ status: 'ACTIVE', limit: 1 });

    if (!issuesRes.body.data?.items?.length) return;
    const issueId = issuesRes.body.data.items[0].id;

    const initRes = await request(app)
      .post('/api/returns')
      .set('Cookie', customerCookie)
      .send({ issueId, dropboxId: 1 });

    expect(initRes.status).toBe(201);
    expect(initRes.body.data.returnCode).toBeDefined();
    const returnCode = initRes.body.data.returnCode;

    const depositRes = await request(app)
      .post('/api/returns/verify-deposit')
      .send({ returnCode, dropboxId: 1 });

    expect(depositRes.status).toBe(200);
    expect(depositRes.body.data.success).toBe(true);
    expect(depositRes.body.data.depositedAt).toBeDefined();
    expect(depositRes.body.data.returnTransaction.status).toBe('IN_DROPBOX');
    expect(depositRes.body.data.returnTransaction.deposited_at).toBeDefined();
  });

  test('TC-12: Expired or invalid return code is rejected (400/410)', async () => {
    const res = await request(app)
      .post('/api/returns/verify-deposit')
      .send({ returnCode: 'INVALID-CODE-XYZ' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid|used/i);
  });

  test('TC-Isolation: Customer cannot view another customer issue details', async () => {
    if (!customerCookie || !customer2Cookie) return;

    const myIssues = await request(app)
      .get('/api/issues')
      .set('Cookie', customerCookie)
      .query({ limit: 1 });

    if (myIssues.body.data?.items?.length > 0) {
      const c1IssueId = myIssues.body.data.items[0].id;

      const blockedRes = await request(app)
        .get(`/api/issues/${c1IssueId}`)
        .set('Cookie', customer2Cookie);

      expect(blockedRes.status).toBe(403);
    }
  });

  test('TC-ReturnCompletion: Librarian finalizes return and restores copy availability', async () => {
    if (!librarianCookie) return;

    const returnsRes = await request(app)
      .get('/api/returns')
      .set('Cookie', librarianCookie)
      .query({ status: 'IN_DROPBOX', limit: 1 });

    if (returnsRes.body.data?.items?.length > 0) {
      const rt = returnsRes.body.data.items[0];

      const collectRes = await request(app)
        .patch(`/api/returns/${rt.id}/collect`)
        .set('Cookie', librarianCookie);
      expect(collectRes.status).toBe(200);

      const receiveRes = await request(app)
        .patch(`/api/returns/${rt.id}/receive`)
        .set('Cookie', librarianCookie);
      expect(receiveRes.status).toBe(200);

      const completeRes = await request(app)
        .post(`/api/returns/${rt.id}/complete`)
        .set('Cookie', librarianCookie)
        .send({ copyCondition: 'GOOD' });

      expect(completeRes.status).toBe(200);
      expect(completeRes.body.data.copyStatus).toBe('AVAILABLE');
      expect(completeRes.body.data.returnTransaction.status).toBe('RETURN_COMPLETED');
    }
  });
});
