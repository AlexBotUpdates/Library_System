'use strict';
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const db = require('../src/config/db');

async function seedLogistics() {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    console.log('Connected to DB. Starting national logistics asset expansion...');

    const branchesData = [
      {
        name: 'Mumbai Central Hub',
        street: 'Dr. D.N. Road, Fort',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400001',
        phone: '+91-22-22661234',
        email: 'mumbai.hub@library.org',
        lat: 19.0760,
        lng: 72.8777,
        dropboxes: [
          { label: 'Bandra Kurla Complex (BKC) Smart Kiosk', lat: 19.0657, lng: 72.8683 },
          { label: 'Chhatrapati Shivaji Maharaj Terminus (CSMT) Box', lat: 18.9400, lng: 72.8354 }
        ]
      },
      {
        name: 'Delhi Connaught Place Hub',
        street: 'Inner Circle, Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        postal_code: '110001',
        phone: '+91-11-23415678',
        email: 'delhi.hub@library.org',
        lat: 28.6304,
        lng: 77.2177,
        dropboxes: [
          { label: 'Nehru Place Metro Smart Vault', lat: 28.5494, lng: 77.2528 },
          { label: 'Cyber City Transit Drop Kiosk', lat: 28.4952, lng: 77.0894 }
        ]
      },
      {
        name: 'Bengaluru Tech Campus Node',
        street: 'Library Tech Park, Electronic City Phase 1',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560100',
        phone: '+91-80-28520000',
        email: 'bengaluru.hub@library.org',
        lat: 12.9716,
        lng: 77.5946,
        dropboxes: [
          { label: 'Indiranagar 100ft Road Drop Kiosk', lat: 12.9784, lng: 77.6408 },
          { label: 'Whitefield ITPL Transit Dropbox', lat: 12.9863, lng: 77.7327 }
        ]
      },
      {
        name: 'Kolkata Salt Lake Desk',
        street: 'Sector V, Bidhannagar, Salt Lake',
        city: 'Kolkata',
        state: 'West Bengal',
        postal_code: '700091',
        phone: '+91-33-23571122',
        email: 'kolkata.hub@library.org',
        lat: 22.5726,
        lng: 88.3639,
        dropboxes: [
          { label: 'Park Street Metro Drop Station', lat: 22.5510, lng: 88.3524 },
          { label: 'Howrah Terminal Express Kiosk', lat: 22.5847, lng: 88.3426 }
        ]
      },
      {
        name: 'Chennai Egmore Node',
        street: 'Gandhi Irwin Road, Egmore',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postal_code: '600008',
        phone: '+91-44-28193344',
        email: 'chennai.hub@library.org',
        lat: 13.0827,
        lng: 80.2707,
        dropboxes: [
          { label: 'T. Nagar Panagal Park Kiosk', lat: 13.0405, lng: 80.2337 },
          { label: 'OMR Sholinganallur Tech Corridor Dropbox', lat: 12.9010, lng: 80.2279 }
        ]
      }
    ];

    let seededBranches = 0;
    let seededDropboxes = 0;

    for (const b of branchesData) {
      const addrRes = await client.query(
        `INSERT INTO address (street, city, state, postal_code, country)
         VALUES ($1, $2, $3, $4, 'India')
         RETURNING id`,
        [b.street, b.city, b.state, b.postal_code]
      );
      const addressId = addrRes.rows[0].id;

      const existingBranch = await client.query(
        `SELECT id FROM library_branch WHERE name = $1`,
        [b.name]
      );

      let branchId;
      if (existingBranch.rows.length > 0) {
        branchId = existingBranch.rows[0].id;
        await client.query(
          `UPDATE library_branch
           SET address_id = $1, phone = $2, email = $3, lat = $4, lng = $5, is_active = TRUE, updated_at = NOW()
           WHERE id = $6`,
          [addressId, b.phone, b.email, b.lat, b.lng, branchId]
        );
      } else {
        const branchRes = await client.query(
          `INSERT INTO library_branch (name, address_id, phone, email, lat, lng, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE)
           RETURNING id`,
          [b.name, addressId, b.phone, b.email, b.lat, b.lng]
        );
        branchId = branchRes.rows[0].id;
      }
      seededBranches++;

      for (const d of b.dropboxes) {
        const existingDrop = await client.query(
          `SELECT id FROM dropbox WHERE branch_id = $1 AND label = $2`,
          [branchId, d.label]
        );

        if (existingDrop.rows.length > 0) {
          await client.query(
            `UPDATE dropbox SET lat = $1, lng = $2, is_active = TRUE WHERE id = $3`,
            [d.lat, d.lng, existingDrop.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO dropbox (branch_id, label, lat, lng, is_active)
             VALUES ($1, $2, $3, $4, TRUE)`,
            [branchId, d.label, d.lat, d.lng]
          );
        }
        seededDropboxes++;
      }
    }

    await client.query('COMMIT');
    console.log(`Seeding complete: ${seededBranches} branches and ${seededDropboxes} dropboxes configured.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to seed logistics assets:', err);
    throw err;
  } finally {
    client.release();
    process.exit(0);
  }
}

seedLogistics();
