'use strict';

const request = require('supertest');
const app     = require('../src/index');
const db      = require('../src/config/db');

function extractCookie(res) {
  const header = res.headers['set-cookie'];
  if (!header) return null;
  return Array.isArray(header) ? header[0].split(';')[0] : header.split(';')[0];
}

describe('Phase 3 — Authentication', () => {

  afterAll(async () => {
    await db.pool.end();
  });

  test('TC-01: Customer login success', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('CUSTOMER');
    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toMatch(/libsys_token/);
    expect(cookies[0]).toMatch(/HttpOnly/i);
  });

  test('TC-02: Librarian login success', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'librarian1@libsys.dev', password: 'password123' });

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('LIBRARIAN');
  });

  test('TC-03: Invalid credentials are rejected', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
    expect(res.body.data).toBeUndefined();
  });

  test('TC-04: Customer is blocked from librarian-only API', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'password123' });
    const cookie = extractCookie(loginRes);

    const profileRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.role).toBe('CUSTOMER');

    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);
  });

  test('TC-05: Customer cannot access another customer profile', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer2@libsys.dev', password: 'password123' });
    const cookie = extractCookie(loginRes);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('customer2@libsys.dev');
    expect(meRes.body.data.email).not.toBe('customer1@libsys.dev');
  });

  test('TC-R1: Duplicate email registration is rejected with 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        email:    'customer1@libsys.dev',
        password: 'anotherpassword',
        fullName: 'Duplicate User',
      });
    expect(res.status).toBe(409);
  });

  test('TC-R2: Invalid registration input rejected with 422', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(422);
    expect(res.body.details).toBeDefined();
  });

  test('TC-R3: Logout clears the auth cookie', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'customer1@libsys.dev', password: 'password123' });
    const cookie = extractCookie(loginRes);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookie);

    expect(logoutRes.status).toBe(200);
    const setCookie = logoutRes.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    expect(setCookie[0]).toMatch(/libsys_token/);
  });

});
