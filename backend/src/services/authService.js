'use strict';

const db           = require('../config/db');
const { hashPassword, comparePassword } = require('../utils/hashUtils');

async function registerCustomer({ email, password, fullName, phone, address }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const exists = await client.query(
      'SELECT id FROM app_user WHERE email = $1',
      [email.toLowerCase()]
    );
    if (exists.rowCount > 0) {
      const err = new Error('An account with this email already exists.');
      err.status = 409;
      throw err;
    }

    const passwordHash = await hashPassword(password);

    const userRes = await client.query(
      `INSERT INTO app_user (email, password_hash, role)
       VALUES ($1, $2, 'CUSTOMER')
       RETURNING id, email, role, created_at`,
      [email.toLowerCase(), passwordHash]
    );
    const user = userRes.rows[0];

    let addressId = null;
    if (address) {
      const addrRes = await client.query(
        `INSERT INTO address (street, city, state, postal_code, country)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          address.street,
          address.city,
          address.state,
          address.postalCode,
          address.country || 'India',
        ]
      );
      addressId = addrRes.rows[0].id;
    }

    const custRes = await client.query(
      `INSERT INTO customer (user_id, full_name, phone, address_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, phone`,
      [user.id, fullName, phone || null, addressId]
    );
    const customer = custRes.rows[0];

    await client.query('COMMIT');

    return {
      id:         user.id,
      email:      user.email,
      role:       user.role,
      customerId: customer.id,
      fullName:   customer.full_name,
      phone:      customer.phone,
      createdAt:  user.created_at,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function loginUser(email, password) {
  const res = await db.query(
    `SELECT u.id, u.email, u.password_hash, u.role, u.is_active
     FROM app_user u
     WHERE u.email = $1`,
    [email.toLowerCase()]
  );

  if (res.rowCount === 0) return null;

  const user = res.rows[0];

  if (!user.is_active) {
    const err = new Error('Account is deactivated. Please contact the library.');
    err.status = 403;
    throw err;
  }

  const valid = await comparePassword(password, user.password_hash);
  if (!valid) return null;

  return { id: user.id, email: user.email, role: user.role };
}

async function getMyProfile(userId, role) {
  if (role === 'CUSTOMER') {
    const res = await db.query(
      `SELECT
         u.id AS user_id, u.email, u.role, u.is_active, u.created_at,
         c.id AS customer_id, c.full_name, c.phone,
         a.street, a.city, a.state, a.postal_code, a.country
       FROM app_user u
       JOIN customer c ON c.user_id = u.id
       LEFT JOIN address a ON a.id = c.address_id
       WHERE u.id = $1`,
      [userId]
    );
    if (res.rowCount === 0) {
      const err = new Error('Profile not found.'); err.status = 404; throw err;
    }
    return formatCustomerProfile(res.rows[0]);
  }

  if (role === 'LIBRARIAN') {
    const res = await db.query(
      `SELECT
         u.id AS user_id, u.email, u.role, u.is_active, u.created_at,
         l.id AS librarian_id, l.full_name, l.employee_code,
         lb.id AS branch_id, lb.name AS branch_name
       FROM app_user u
       JOIN librarian l ON l.user_id = u.id
       LEFT JOIN library_branch lb ON lb.id = l.branch_id
       WHERE u.id = $1`,
      [userId]
    );
    if (res.rowCount === 0) {
      const err = new Error('Profile not found.'); err.status = 404; throw err;
    }
    return formatLibrarianProfile(res.rows[0]);
  }

  const err = new Error('Unknown role.'); err.status = 400; throw err;
}

async function updateCustomerProfile(userId, { fullName, phone, address }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const custRes = await client.query(
      'SELECT id, address_id FROM customer WHERE user_id = $1',
      [userId]
    );
    if (custRes.rowCount === 0) {
      const err = new Error('Customer profile not found.'); err.status = 404; throw err;
    }
    const customer = custRes.rows[0];

    if (address) {
      if (customer.address_id) {
        await client.query(
          `UPDATE address
           SET street=$1, city=$2, state=$3, postal_code=$4, country=$5
           WHERE id=$6`,
          [
            address.street, address.city, address.state,
            address.postalCode, address.country || 'India',
            customer.address_id,
          ]
        );
      } else {
        const addrRes = await client.query(
          `INSERT INTO address (street, city, state, postal_code, country)
           VALUES ($1,$2,$3,$4,$5) RETURNING id`,
          [
            address.street, address.city, address.state,
            address.postalCode, address.country || 'India',
          ]
        );
        await client.query(
          'UPDATE customer SET address_id=$1 WHERE id=$2',
          [addrRes.rows[0].id, customer.id]
        );
      }
    }

    await client.query(
      `UPDATE customer
       SET full_name = COALESCE($1, full_name),
           phone     = COALESCE($2, phone)
       WHERE id = $3`,
      [fullName || null, phone || null, customer.id]
    );

    await client.query('COMMIT');
    return getMyProfile(userId, 'CUSTOMER');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function formatCustomerProfile(row) {
  return {
    userId:     row.user_id,
    email:      row.email,
    role:       row.role,
    isActive:   row.is_active,
    createdAt:  row.created_at,
    customerId: row.customer_id,
    fullName:   row.full_name,
    phone:      row.phone,
    address: row.street ? {
      street:     row.street,
      city:       row.city,
      state:      row.state,
      postalCode: row.postal_code,
      country:    row.country,
    } : null,
  };
}

function formatLibrarianProfile(row) {
  return {
    userId:       row.user_id,
    email:        row.email,
    role:         row.role,
    isActive:     row.is_active,
    createdAt:    row.created_at,
    librarianId:  row.librarian_id,
    fullName:     row.full_name,
    employeeCode: row.employee_code,
    branch: row.branch_id ? {
      id:   row.branch_id,
      name: row.branch_name,
    } : null,
  };
}

module.exports = {
  registerCustomer,
  loginUser,
  getMyProfile,
  updateCustomerProfile,
};
