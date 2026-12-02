'use strict';

const db = require('../config/db');

async function createDelivery({ issueId, branchId, notes, estimatedAt }) {
  const issueRes = await db.query(
    `SELECT i.id, i.branch_id, i.customer_id, i.status
     FROM issue i
     WHERE i.id = $1`,
    [issueId]
  );

  if (issueRes.rowCount === 0) {
    const err = new Error('Issue not found.');
    err.status = 404;
    throw err;
  }

  const issue = issueRes.rows[0];
  const targetBranchId = branchId || issue.branch_id;

  const existingRes = await db.query(
    'SELECT id, status FROM delivery WHERE issue_id = $1',
    [issueId]
  );
  if (existingRes.rowCount > 0) {
    const err = new Error(`Delivery record already exists (Status: ${existingRes.rows[0].status}).`);
    err.status = 409;
    throw err;
  }

  const activeReturnRes = await db.query(
    `SELECT id, status
     FROM return_transaction
     WHERE issue_id = $1 AND status NOT IN ('RETURN_COMPLETED', 'CANCELLED')`,
    [issueId]
  );

  if (activeReturnRes.rowCount > 0) {
    const err = new Error(
      `Courier dispatch is blocked while a smart dropbox return is active (Status: ${activeReturnRes.rows[0].status}).`
    );
    err.status = 409;
    throw err;
  }

  const insertSql = `
    INSERT INTO delivery (
      issue_id, branch_id, status, notes, estimated_at
    ) VALUES ($1, $2, 'PENDING', $3, $4)
    RETURNING *
  `;

  const res = await db.query(insertSql, [
    issueId,
    targetBranchId,
    notes || 'Standard courier delivery requested',
    estimatedAt ? new Date(estimatedAt) : new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
  ]);

  return getDeliveryById(res.rows[0].id);
}

async function updateDeliveryStatus(deliveryId, { status, notes }) {
  const allowed = ['PENDING', 'PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'];
  if (!allowed.includes(status)) {
    const err = new Error(`Invalid status. Must be one of: ${allowed.join(', ')}`);
    err.status = 422;
    throw err;
  }

  const currentRes = await db.query('SELECT * FROM delivery WHERE id = $1', [deliveryId]);
  if (currentRes.rowCount === 0) {
    const err = new Error('Delivery record not found.');
    err.status = 404;
    throw err;
  }

  const updates = ['status = $1', 'updated_at = NOW()'];
  const params = [status];
  let pIdx = 2;

  if (notes !== undefined) {
    updates.push(`notes = $${pIdx++}`);
    params.push(notes);
  }

  const now = new Date();
  if (status === 'DISPATCHED') {
    updates.push(`dispatched_at = COALESCE(dispatched_at, $${pIdx++})`);
    params.push(now);
  } else if (status === 'DELIVERED') {
    updates.push(`delivered_at = COALESCE(delivered_at, $${pIdx++})`);
    params.push(now);
  } else if (status === 'CANCELLED') {
    updates.push(`cancelled_at = COALESCE(cancelled_at, $${pIdx++})`);
    params.push(now);
  }

  params.push(deliveryId);
  const sql = `UPDATE delivery SET ${updates.join(', ')} WHERE id = $${pIdx} RETURNING *`;
  const res = await db.query(sql, params);

  return getDeliveryById(deliveryId);
}

async function getDeliveryById(id, { customerId, role } = {}) {
  const sql = `
    SELECT
      d.id,
      d.issue_id,
      i.customer_id,
      c.full_name AS customer_name,
      c.phone AS customer_phone,
      a.street AS delivery_street,
      a.city AS delivery_city,
      a.state AS delivery_state,
      a.postal_code AS delivery_postal_code,
      b.title AS book_title,
      bc.barcode AS copy_barcode,
      d.branch_id,
      lb.name AS branch_name,
      d.status,
      d.notes,
      d.estimated_at,
      d.dispatched_at,
      d.delivered_at,
      d.cancelled_at,
      d.created_at,
      d.updated_at,
      '[SIMULATED COURIER DISPATCH WORKFLOW]' AS integration_mode
    FROM delivery d
    JOIN issue i ON i.id = d.issue_id
    JOIN customer c ON c.id = i.customer_id
    LEFT JOIN address a ON a.id = c.address_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = d.branch_id
    WHERE d.id = $1
  `;

  const res = await db.query(sql, [id]);
  if (res.rowCount === 0) return null;

  const delivery = res.rows[0];

  if (role === 'CUSTOMER' && customerId && delivery.customer_id !== customerId) {
    const err = new Error('Forbidden: cannot access another customer delivery.');
    err.status = 403;
    throw err;
  }

  return delivery;
}

async function listDeliveries({ customerId, role, status, branchId, limit = 50, offset = 0 }) {
  const conditions = [];
  const params = [];
  let pIdx = 1;

  if (role === 'CUSTOMER') {
    conditions.push(`i.customer_id = $${pIdx++}`);
    params.push(customerId);
  } else if (customerId) {
    conditions.push(`i.customer_id = $${pIdx++}`);
    params.push(parseInt(customerId, 10));
  }

  if (status) {
    conditions.push(`d.status = $${pIdx++}`);
    params.push(status);
  }

  if (branchId) {
    conditions.push(`d.branch_id = $${pIdx++}`);
    params.push(parseInt(branchId, 10));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM delivery d
    JOIN issue i ON i.id = d.issue_id
    ${whereClause}
  `;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      d.id,
      d.issue_id,
      i.customer_id,
      c.full_name AS customer_name,
      b.title AS book_title,
      bc.barcode AS copy_barcode,
      d.branch_id,
      lb.name AS branch_name,
      d.status,
      d.notes,
      d.estimated_at,
      d.dispatched_at,
      d.delivered_at,
      d.cancelled_at,
      d.created_at,
      d.updated_at
    FROM delivery d
    JOIN issue i ON i.id = d.issue_id
    JOIN customer c ON c.id = i.customer_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = d.branch_id
    ${whereClause}
    ORDER BY d.created_at DESC
    LIMIT $${pIdx++} OFFSET $${pIdx++}
  `;

  const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
  const dataParams = [...params, parsedLimit, parsedOffset];

  const dataRes = await db.query(dataSql, dataParams);

  return {
    items: dataRes.rows,
    pagination: {
      total,
      limit: parsedLimit,
      offset: parsedOffset,
      page: Math.floor(parsedOffset / parsedLimit) + 1,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

module.exports = {
  createDelivery,
  updateDeliveryStatus,
  getDeliveryById,
  listDeliveries,
};
