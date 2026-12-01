'use strict';
require('dotenv').config({ path: '../.env' });
require('dotenv').config({ path: '.env' });
const db = require('./src/config/db');
const { hashPassword } = require('./src/utils/hashUtils');

async function seed() {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const passwordHash = await hashPassword('password123');
    console.log('Generated hash for password123:', passwordHash);

    // 1. Seed Librarians
    const librarians = [
      {
        email: 'librarian1@libsys.dev',
        fullName: 'Meena Krishnan',
        employeeCode: 'LIB-001',
        branchId: 1,
      },
      {
        email: 'librarian2@libsys.dev',
        fullName: 'Rajesh Kumar',
        employeeCode: 'LIB-002',
        branchId: 2,
      },
    ];

    for (const lib of librarians) {
      const userRes = await client.query(
        `INSERT INTO app_user (email, password_hash, role)
         VALUES ($1, $2, 'LIBRARIAN')
         ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'LIBRARIAN', is_active = true
         RETURNING id`,
        [lib.email, passwordHash]
      );
      const userId = userRes.rows[0].id;

      await client.query(
        `INSERT INTO librarian (user_id, full_name, employee_code, branch_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE SET full_name = $2, employee_code = $3, branch_id = $4`,
        [userId, lib.fullName, lib.employeeCode, lib.branchId]
      );
      console.log(`Seeded librarian: ${lib.email}`);
    }

    // 2. Seed Customers
    const customers = [
      {
        email: 'customer1@libsys.dev',
        fullName: 'Priya Sharma',
        phone: '+91-9800000001',
      },
      {
        email: 'customer2@libsys.dev',
        fullName: 'Arjun Mehta',
        phone: '+91-9800000002',
      },
      {
        email: 'customer3@libsys.dev',
        fullName: 'Kavita Rao',
        phone: '+91-9800000003',
      },
    ];

    for (const cust of customers) {
      const userRes = await client.query(
        `INSERT INTO app_user (email, password_hash, role)
         VALUES ($1, $2, 'CUSTOMER')
         ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'CUSTOMER', is_active = true
         RETURNING id`,
        [cust.email, passwordHash]
      );
      const userId = userRes.rows[0].id;

      await client.query(
        `INSERT INTO customer (user_id, full_name, phone)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET full_name = $2, phone = $3`,
        [userId, cust.fullName, cust.phone]
      );
      console.log(`Seeded customer: ${cust.email}`);
    }

    await client.query('COMMIT');
    console.log('Seeding completed successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding failed:', err);
    throw err;
  } finally {
    client.release();
    process.exit(0);
  }
}

seed();
