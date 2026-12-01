'use strict';

const request = require('supertest');
const app = require('../src/index');
const db = require('../src/config/db');
const { calculateHaversineDistance, isValidCoordinate } = require('../src/utils/geoUtils');

function extractCookie(res) {
  const header = res.headers['set-cookie'];
  if (!header) return null;
  return Array.isArray(header) ? header[0].split(';')[0] : header.split(';')[0];
}

describe('Phase 6 — Branch Operations, Dropboxes, Couriers & Haversine Calculations', () => {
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

  describe('Haversine Geodesic Math', () => {
    test('Identical coordinates yield 0.00 km distance', () => {
      const dist = calculateHaversineDistance(12.9716, 77.5946, 12.9716, 77.5946);
      expect(dist).toBe(0.0);
    });

    test('Accurately computes distance between known coordinates (Bangalore to Mumbai ~845 km)', () => {
      const dist = calculateHaversineDistance(12.9716, 77.5946, 19.0760, 72.8777);
      expect(dist).toBeGreaterThan(830);
      expect(dist).toBeLessThan(860);
    });

    test('Validates coordinates and handles invalid inputs gracefully', () => {
      expect(isValidCoordinate(90.1, 0)).toBe(false);
      expect(isValidCoordinate(-90.1, 0)).toBe(false);
      expect(isValidCoordinate(0, 180.1)).toBe(false);
      expect(isValidCoordinate(0, -180.1)).toBe(false);
      expect(isValidCoordinate('abc', 'def')).toBe(false);
      expect(isValidCoordinate(12.9716, 77.5946)).toBe(true);

      const invalidDist = calculateHaversineDistance('invalid', 77.5946, 12.9716, 77.5946);
      expect(invalidDist).toBeNull();
    });
  });

  describe('Branch API Endpoints', () => {
    test('Public can browse branches with inventory summary', async () => {
      const res = await request(app).get('/api/branches');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.items)).toBe(true);
      if (res.body.data.items.length > 0) {
        const b = res.body.data.items[0];
        expect(b.name).toBeDefined();
        expect(b.address).toBeDefined();
        expect(typeof b.total_copies).toBe('number');
        expect(typeof b.available_copies).toBe('number');
      }
    });

    test('Nearby branch search returns distance_km calculated via Haversine', async () => {
      const res = await request(app)
        .get('/api/branches')
        .query({ lat: 12.9716, lng: 77.5946 });

      expect(res.status).toBe(200);
      expect(res.body.data.userLocation).toEqual({ lat: 12.9716, lng: 77.5946 });
      if (res.body.data.items.length > 0) {
        const first = res.body.data.items[0];
        if (first.lat && first.lng) {
          expect(first.distance_km).toBeDefined();
          expect(parseFloat(first.distance_km)).toBeGreaterThanOrEqual(0);
        }
      }
    });

    test('Customer is blocked from creating a branch (403)', async () => {
      if (!customerCookie) return;
      const res = await request(app)
        .post('/api/branches')
        .set('Cookie', customerCookie)
        .send({
          name: 'Unauthorized Branch',
          street: '123 Fake St',
          city: 'Bangalore',
          state: 'Karnataka',
          postalCode: '560001',
        });
      expect(res.status).toBe(403);
    });

    test('Librarian creates a branch with coordinates and address', async () => {
      if (!librarianCookie) return;

      const res = await request(app)
        .post('/api/branches')
        .set('Cookie', librarianCookie)
        .send({
          name: `Tech Park Branch ${Date.now()}`,
          phone: '+91-80-12345678',
          email: 'techpark@libsys.dev',
          lat: 12.9352,
          lng: 77.6245,
          street: 'Outer Ring Road, Kadubeesanahalli',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560103',
          country: 'India',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toMatch(/Tech Park Branch/);
      expect(parseFloat(res.body.data.lat)).toBeCloseTo(12.9352, 4);
      expect(parseFloat(res.body.data.lng)).toBeCloseTo(77.6245, 4);
      expect(res.body.data.address.city).toBe('Bengaluru');
    });
  });

  describe('Dropbox Proximity API', () => {
    test('Public can browse dropboxes and calculate proximity', async () => {
      const res = await request(app)
        .get('/api/dropboxes')
        .query({ lat: 12.9716, lng: 77.5946 });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.items)).toBe(true);
    });

    test('Customer blocked from adding dropbox (403)', async () => {
      if (!customerCookie) return;
      const res = await request(app)
        .post('/api/dropboxes')
        .set('Cookie', customerCookie)
        .send({
          branchId: 1,
          label: 'Hacker Dropbox',
        });
      expect(res.status).toBe(403);
    });
  });

  describe('Courier Delivery Tracking', () => {
    test('Customer or Librarian can request delivery for an issue', async () => {
      if (!customerCookie) return;

      const issuesRes = await request(app)
        .get('/api/issues')
        .set('Cookie', customerCookie)
        .query({ status: 'ACTIVE', limit: 1 });

      if (issuesRes.body.data?.items?.length > 0) {
        const issueId = issuesRes.body.data.items[0].id;

        const delRes = await request(app)
          .post('/api/deliveries')
          .set('Cookie', customerCookie)
          .send({
            issueId,
            notes: 'Leave at front desk with security',
          });

        if (delRes.status === 201) {
          expect(delRes.body.data.status).toBe('PENDING');
          expect(delRes.body.data.integration_mode).toMatch(/SIMULATED/i);

          if (librarianCookie) {
            const dispatchRes = await request(app)
              .patch(`/api/deliveries/${delRes.body.data.id}/status`)
              .set('Cookie', librarianCookie)
              .send({ status: 'DISPATCHED', notes: 'Simulated courier picked up package' });

            expect(dispatchRes.status).toBe(200);
            expect(dispatchRes.body.data.status).toBe('DISPATCHED');
            expect(dispatchRes.body.data.dispatched_at).toBeDefined();

            const deliverRes = await request(app)
              .patch(`/api/deliveries/${delRes.body.data.id}/status`)
              .set('Cookie', librarianCookie)
              .send({ status: 'DELIVERED', notes: 'Package delivered and signed by customer' });

            expect(deliverRes.status).toBe(200);
            expect(deliverRes.body.data.status).toBe('DELIVERED');
            expect(deliverRes.body.data.delivered_at).toBeDefined();
          }
        } else {
          expect(delRes.status).toBe(409);
        }
      }
    });
  });
});
