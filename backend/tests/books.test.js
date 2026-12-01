'use strict';

const request = require('supertest');
const app = require('../src/index');
const db = require('../src/config/db');

function extractCookie(res) {
  const header = res.headers['set-cookie'];
  if (!header) return null;
  return Array.isArray(header) ? header[0].split(';')[0] : header.split(';')[0];
}

describe('Phase 4 — Books, Editions, Copies, Search & Availability', () => {
  let customerCookie;
  let librarianCookie;

  beforeAll(async () => {
    const custRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'password123' });
    if (custRes.status === 200) {
      customerCookie = extractCookie(custRes);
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

  test('TC-06a: Public catalog browsing and search with pagination', async () => {
    const res = await request(app).get('/api/books').query({ limit: 5, offset: 0 });
    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data.items)).toBe(true);
    expect(res.body.data.pagination).toBeDefined();
    expect(res.body.data.pagination.limit).toBe(5);
  });

  test('TC-06b: Filter books by language or title query', async () => {
    const res = await request(app).get('/api/books').query({ language: 'English' });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    for (const book of res.body.data.items) {
      expect(book.language).toMatch(/english/i);
    }
  });

  test('TC-06c: Get book details by ID with branch availability breakdown', async () => {
    const listRes = await request(app).get('/api/books').query({ limit: 1 });
    expect(listRes.status).toBe(200);
    if (listRes.body.data.items.length > 0) {
      const bookId = listRes.body.data.items[0].id;
      const detailRes = await request(app).get(`/api/books/${bookId}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.id).toBe(bookId);
      expect(detailRes.body.data.title).toBeDefined();
      expect(Array.isArray(detailRes.body.data.authors)).toBe(true);
      expect(Array.isArray(detailRes.body.data.categories)).toBe(true);
      expect(Array.isArray(detailRes.body.data.copies)).toBe(true);
      expect(Array.isArray(detailRes.body.data.branches)).toBe(true);
    }
  });

  test('TC-07: Availability counters derive dynamically from copies and active issues', async () => {
    const listRes = await request(app).get('/api/books').query({ limit: 10 });
    expect(listRes.status).toBe(200);
    for (const book of listRes.body.data.items) {
      expect(typeof book.total_copies).toBe('number');
      expect(typeof book.available_copies).toBe('number');
      expect(book.available_copies).toBeLessThanOrEqual(book.total_copies);
    }
  });

  test('TC-08: Customer blocked from adding book (403)', async () => {
    if (!customerCookie) return;
    const res = await request(app)
      .post('/api/books')
      .set('Cookie', customerCookie)
      .send({
        title: 'Unauthorized Book Addition',
        isbn: '978-0000000001',
      });
    expect(res.status).toBe(403);
  });

  test('TC-09: Unauthenticated request to add book is rejected (401)', async () => {
    const res = await request(app)
      .post('/api/books')
      .send({
        title: 'Unauthenticated Book Addition',
      });
    expect(res.status).toBe(401);
  });

  test('TC-10: Customer blocked from adding a physical copy (403)', async () => {
    if (!customerCookie) return;
    const res = await request(app)
      .post('/api/book-copies')
      .set('Cookie', customerCookie)
      .send({
        bookId: 1,
        branchId: 1,
        barcode: 'CUST-HACK-001',
      });
    expect(res.status).toBe(403);
  });

  test('TC-11: Librarian creates a book and adds physical copies', async () => {
    if (!librarianCookie) return;

    const testIsbn = `978-${Date.now().toString().slice(-9)}`;
    const createRes = await request(app)
      .post('/api/books')
      .set('Cookie', librarianCookie)
      .send({
        title: 'Advanced Distributed Systems in Practice',
        isbn: testIsbn,
        language: 'English',
        publisher: 'Academic Press',
        publishYear: 2024,
        description: 'Comprehensive guide to modern distributed architectures.',
        authorNames: ['Leslie Lamport', 'Martin Kleppmann'],
        categoryNames: ['Computer Science', 'Distributed Systems'],
      });

    expect(createRes.status).toBe(201);
    const createdBook = createRes.body.data;
    expect(createdBook.title).toBe('Advanced Distributed Systems in Practice');
    expect(createdBook.isbn).toBe(testIsbn);
    expect(createdBook.authors.some((a) => a.name === 'Leslie Lamport')).toBe(true);

    const testBarcode = `BARCODE-${Date.now()}`;
    const copyRes = await request(app)
      .post('/api/book-copies')
      .set('Cookie', librarianCookie)
      .send({
        bookId: createdBook.id,
        branchId: 1,
        barcode: testBarcode,
        condition: 'NEW',
        status: 'AVAILABLE',
      });

    expect(copyRes.status).toBe(201);
    expect(copyRes.body.data.barcode).toBe(testBarcode);
    expect(copyRes.body.data.is_available).toBe(true);

    const updatedBookRes = await request(app).get(`/api/books/${createdBook.id}`);
    expect(updatedBookRes.status).toBe(200);
    expect(updatedBookRes.body.data.total_copies).toBeGreaterThanOrEqual(1);
    expect(updatedBookRes.body.data.available_copies).toBeGreaterThanOrEqual(1);

    const deactRes = await request(app)
      .delete(`/api/books/${createdBook.id}`)
      .set('Cookie', librarianCookie);
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.data.is_active).toBe(false);
  });

  test('TC-12: Duplicate barcode is rejected (409)', async () => {
    if (!librarianCookie) return;

    const copiesRes = await request(app).get('/api/book-copies').query({ limit: 1 });
    if (copiesRes.body.data?.items?.length > 0) {
      const existingBarcode = copiesRes.body.data.items[0].barcode;
      const res = await request(app)
        .post('/api/book-copies')
        .set('Cookie', librarianCookie)
        .send({
          bookId: copiesRes.body.data.items[0].book_id,
          branchId: 1,
          barcode: existingBarcode,
        });
      expect(res.status).toBe(409);
    }
  });

  test('TC-13: Invalid input payload is rejected with 422', async () => {
    if (!librarianCookie) return;
    const res = await request(app)
      .post('/api/books')
      .set('Cookie', librarianCookie)
      .send({
        title: '',
      });
    expect(res.status).toBe(422);
    expect(res.body.details).toBeDefined();
  });
});
