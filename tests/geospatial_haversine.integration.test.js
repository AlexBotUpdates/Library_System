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
const {
  EARTH_RADIUS_KM,
  isValidCoordinate,
  calculateHaversineDistance,
  getHaversineSqlExpression,
} = require('../backend/src/utils/geoUtils');

describe('Phase 12 — Haversine Distance Fallback & 50km Inter-City Return Radius Filter', () => {
  const INTERCITY_RADIUS_KM = 50;
  const BENGALURU = { lat: 12.9716, lng: 77.5946 };
  const MUMBAI = { lat: 19.076, lng: 72.8777 };
  const DELHI = { lat: 28.6304, lng: 77.2177 };
  const CHENNAI = { lat: 13.0827, lng: 80.2707 };

  let patronToken;

  beforeEach(() => {
    jest.clearAllMocks();
    patronToken = signTestToken({ id: 10, email: 'patron1@libsys.dev', role: 'CUSTOMER' });

    mockActiveDb = createStatefulMockDb({
      users: [
        { id: 10, email: 'patron1@libsys.dev', role: 'CUSTOMER', is_active: true },
      ],
      customers: [
        { id: 101, user_id: 10, full_name: 'Patron One' },
      ],
      addresses: [
        { id: 1, street: 'MG Road', city: 'Bengaluru', state: 'KA', postal_code: '560001', country: 'India' },
        { id: 2, street: 'Outer Ring', city: 'Tumakuru Border', state: 'KA', postal_code: '562123', country: 'India' },
        { id: 3, street: 'Highway Edge', city: 'Outskirts', state: 'KA', postal_code: '562124', country: 'India' },
        { id: 4, street: 'Fort', city: 'Mumbai', state: 'MH', postal_code: '400001', country: 'India' },
        { id: 5, street: 'Connaught Place', city: 'Delhi', state: 'DL', postal_code: '110001', country: 'India' },
      ],
      branches: [
        { id: 1, name: 'Bengaluru Central', address_id: 1, lat: 12.9716, lng: 77.5946, is_active: true },
        { id: 2, name: 'North 50km Boundary Branch', address_id: 2, lat: 13.4212608, lng: 77.5946, is_active: true },
        { id: 3, name: 'Beyond 50km Edge Branch', address_id: 3, lat: 13.4213507, lng: 77.5946, is_active: true },
        { id: 4, name: 'Mumbai Flagship', address_id: 4, lat: 19.076, lng: 72.8777, is_active: true },
        { id: 5, name: 'Delhi Central', address_id: 5, lat: 28.6304, lng: 77.2177, is_active: true },
      ],
      dropboxes: [
        { id: 11, branch_id: 1, label: 'BLR-MG-DROP-01', lat: 12.9716, lng: 77.5946, is_active: true },
        { id: 12, branch_id: 1, label: 'BLR-INNER-12KM', lat: 13.0795, lng: 77.5946, is_active: true },
        { id: 13, branch_id: 2, label: 'BLR-EXACT-50KM', lat: 13.4212608, lng: 77.5946, is_active: true },
        { id: 14, branch_id: 3, label: 'OUTSIDE-50.01KM', lat: 13.4213507, lng: 77.5946, is_active: true },
        { id: 15, branch_id: 4, label: 'MUM-INTERCITY-845KM', lat: 19.076, lng: 72.8777, is_active: true },
        { id: 16, branch_id: 5, label: 'DEL-INTERCITY-1740KM', lat: 28.6304, lng: 77.2177, is_active: true },
        { id: 17, branch_id: 1, label: 'NO-GPS-DROPBOX', lat: null, lng: null, is_active: true },
      ],
      books: [
        { id: 1, title: 'Geospatial Algorithms', isbn: '9781000000099', language: 'English' },
      ],
      copies: [
        { id: 501, book_id: 1, branch_id: 1, barcode: 'GEO-501', condition: 'GOOD', status: 'ISSUED', is_active: true },
      ],
      issues: [
        {
          id: 901,
          customer_id: 101,
          copy_id: 501,
          branch_id: 1,
          issued_at: '2026-11-01T00:00:00.000Z',
          due_at: '2026-11-30T00:00:00.000Z',
          status: 'ACTIVE',
        },
      ],
      returns: [],
    });
  });

  describe('Haversine Fallback Mathematics & Boundary Validation', () => {
    test('uses Earth radius 6371.0 km and yields 0.00 for identical coordinates', () => {
      expect(EARTH_RADIUS_KM).toBe(6371.0);
      expect(calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, BENGALURU.lat, BENGALURU.lng)).toBe(0.0);
    });

    test('evaluates strict 50.00 km boundary inclusion and 50.01 km exclusion', () => {
      const within4999 = calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, 13.4211709, BENGALURU.lng);
      const exact5000 = calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, 13.4212608, BENGALURU.lng);
      const outside5001 = calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, 13.4213507, BENGALURU.lng);

      expect(within4999).toBe(49.99);
      expect(within4999 <= INTERCITY_RADIUS_KM).toBe(true);

      expect(exact5000).toBe(50.0);
      expect(exact5000 <= INTERCITY_RADIUS_KM).toBe(true);

      expect(outside5001).toBe(50.01);
      expect(outside5001 <= INTERCITY_RADIUS_KM).toBe(false);
    });

    test('computes inter-city geodesic distances strictly above the 50km threshold', () => {
      const blrToMum = calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, MUMBAI.lat, MUMBAI.lng);
      const blrToDel = calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, DELHI.lat, DELHI.lng);
      const blrToChe = calculateHaversineDistance(BENGALURU.lat, BENGALURU.lng, CHENNAI.lat, CHENNAI.lng);

      expect(blrToMum).toBeGreaterThan(830);
      expect(blrToMum).toBeLessThan(860);
      expect(blrToDel).toBeGreaterThan(1720);
      expect(blrToDel).toBeLessThan(1760);
      expect(blrToChe).toBeGreaterThan(280);
      expect(blrToChe).toBeLessThan(305);

      expect(blrToMum <= INTERCITY_RADIUS_KM).toBe(false);
      expect(blrToDel <= INTERCITY_RADIUS_KM).toBe(false);
      expect(blrToChe <= INTERCITY_RADIUS_KM).toBe(false);
    });

    test('validates coordinate ranges and returns null for malformed inputs', () => {
      expect(isValidCoordinate(90, 180)).toBe(true);
      expect(isValidCoordinate(-90, -180)).toBe(true);
      expect(isValidCoordinate(90.0001, 0)).toBe(false);
      expect(isValidCoordinate(-90.0001, 0)).toBe(false);
      expect(isValidCoordinate(0, 180.0001)).toBe(false);
      expect(isValidCoordinate(0, -180.0001)).toBe(false);
      expect(isValidCoordinate(null, 77.5)).toBe(false);
      expect(isValidCoordinate(12.9, undefined)).toBe(false);
      expect(isValidCoordinate('NaN', '77.5')).toBe(false);

      expect(calculateHaversineDistance(null, 77.5, 12.9, 77.5)).toBeNull();
      expect(calculateHaversineDistance('bad', 77.5, 12.9, 77.5)).toBeNull();
    });

    test('builds clamped SQL Haversine fallback expression rounded to NUMERIC scale 2', () => {
      const expr = getHaversineSqlExpression('$2', '$3', 'd.lat', 'd.lng');
      expect(expr).toContain('6371');
      expect(expr).toContain('LEAST(1.0, GREATEST(-1.0,');
      expect(expr).toContain('radians($2)');
      expect(expr).toContain('radians(d.lat)');
      expect(expr).toContain('radians(d.lng) - radians($3)');
      expect(expr).toContain('::numeric, 2)');
    });
  });

  describe('API Strict 50km Radius Filtering & Inter-City Return Isolation', () => {
    test('filters /api/dropboxes to <= 50km, excludes 50.01km and inter-city terminals, and sorts nearest-first', async () => {
      const res = await request(app)
        .get('/api/dropboxes')
        .query({ lat: BENGALURU.lat, lng: BENGALURU.lng, radiusKm: INTERCITY_RADIUS_KM });

      expect(res.status).toBe(200);
      expect(res.body.data.userLocation).toEqual({ lat: BENGALURU.lat, lng: BENGALURU.lng });

      const labels = res.body.data.items.map((d) => d.label);
      expect(labels).toEqual([
        'BLR-MG-DROP-01',
        'BLR-INNER-12KM',
        'BLR-EXACT-50KM',
      ]);

      expect(labels).not.toContain('OUTSIDE-50.01KM');
      expect(labels).not.toContain('MUM-INTERCITY-845KM');
      expect(labels).not.toContain('DEL-INTERCITY-1740KM');
      expect(labels).not.toContain('NO-GPS-DROPBOX');

      const distances = res.body.data.items.map((d) => parseFloat(d.distance_km));
      expect(distances[0]).toBe(0);
      expect(distances[1]).toBe(12);
      expect(distances[2]).toBe(50);
      expect(distances.every((d) => d <= INTERCITY_RADIUS_KM)).toBe(true);

      const sqlCall = mockActiveDb.queryLog.find((q) => q.sql.includes('FROM dropbox d') && q.sql.includes('acos('));
      expect(sqlCall).toBeDefined();
      expect(sqlCall.sql).toContain('<= $4');
      expect(sqlCall.params).toContain(50);
    });

    test('filters /api/branches to <= 50km and isolates inter-city branches', async () => {
      const res = await request(app)
        .get('/api/branches')
        .query({ lat: BENGALURU.lat, lng: BENGALURU.lng, radiusKm: INTERCITY_RADIUS_KM });

      expect(res.status).toBe(200);
      const branchNames = res.body.data.items.map((b) => b.name);
      expect(branchNames).toEqual([
        'Bengaluru Central',
        'North 50km Boundary Branch',
      ]);
      expect(branchNames).not.toContain('Beyond 50km Edge Branch');
      expect(branchNames).not.toContain('Mumbai Flagship');
      expect(branchNames).not.toContain('Delhi Central');
    });

    test('falls back safely without crashing when coordinates are missing or out of bounds', async () => {
      const invalidRes = await request(app)
        .get('/api/dropboxes')
        .query({ lat: 120.5, lng: 77.5946, radiusKm: INTERCITY_RADIUS_KM });

      expect(invalidRes.status).toBe(200);
      expect(invalidRes.body.data.userLocation).toBeNull();
      expect(invalidRes.body.data.items.length).toBe(7);
      expect(invalidRes.body.data.items.every((d) => d.distance_km === null)).toBe(true);

      const missingRes = await request(app).get('/api/branches');
      expect(missingRes.status).toBe(200);
      expect(missingRes.body.data.userLocation).toBeNull();
      expect(missingRes.body.data.items.length).toBe(5);
    });

    test('returns empty dropbox list for remote city anchor with no terminals within 50km and allows eligible local return', async () => {
      const chennaiRes = await request(app)
        .get('/api/dropboxes')
        .query({ lat: CHENNAI.lat, lng: CHENNAI.lng, radiusKm: INTERCITY_RADIUS_KM });

      expect(chennaiRes.status).toBe(200);
      expect(chennaiRes.body.data.items).toHaveLength(0);

      const localRes = await request(app)
        .get('/api/dropboxes')
        .query({ lat: MUMBAI.lat, lng: MUMBAI.lng, radiusKm: INTERCITY_RADIUS_KM });

      expect(localRes.status).toBe(200);
      expect(localRes.body.data.items).toHaveLength(1);
      expect(localRes.body.data.items[0].label).toBe('MUM-INTERCITY-845KM');

      const blrRes = await request(app)
        .get('/api/dropboxes')
        .query({ lat: BENGALURU.lat, lng: BENGALURU.lng, radiusKm: INTERCITY_RADIUS_KM });
      const selectedDropboxId = blrRes.body.data.items[0].id;

      const returnRes = await request(app)
        .post('/api/returns')
        .set('Cookie', `libsys_token=${patronToken}`)
        .send({ issueId: 901, dropboxId: selectedDropboxId });

      expect(returnRes.status).toBe(201);
      expect(returnRes.body.data.returnTransaction.dropbox_id).toBe(selectedDropboxId);
      expect(returnRes.body.data.returnTransaction.status).toBe('DROPBOX_SELECTED');
    });
  });
});
