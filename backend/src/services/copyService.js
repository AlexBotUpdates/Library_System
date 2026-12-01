'use strict';

const db = require('../config/db');

async function listCopies({
  bookId,
  branchId,
  status,
  barcode,
  isActive = true,
  limit = 50,
  offset = 0,
}) {
  const conditions = [];
  const params = [];
  let pIdx = 1;

  if (isActive !== null && isActive !== undefined && isActive !== 'all') {
    conditions.push(`bc.is_active = $${pIdx++}`);
    params.push(Boolean(isActive));
  }

  if (bookId) {
    conditions.push(`bc.book_id = $${pIdx++}`);
    params.push(parseInt(bookId, 10));
  }

  if (branchId) {
    conditions.push(`bc.branch_id = $${pIdx++}`);
    params.push(parseInt(branchId, 10));
  }

  if (status) {
    conditions.push(`bc.status = $${pIdx++}`);
    params.push(status);
  }

  if (barcode && barcode.trim()) {
    conditions.push(`bc.barcode ILIKE $${pIdx++}`);
    params.push(`%${barcode.trim()}%`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*)::int AS total FROM book_copy bc ${whereClause}`;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      bc.id,
      bc.book_id,
      b.title AS book_title,
      b.isbn AS book_isbn,
      b.language AS book_language,
      bc.branch_id,
      lb.name AS branch_name,
      bc.barcode,
      bc.condition,
      bc.status,
      bc.is_active,
      bc.created_at,
      bc.updated_at,
      (
        bc.is_active = TRUE
        AND bc.status = 'AVAILABLE'
        AND NOT EXISTS (
          SELECT 1 FROM issue i
          WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
        )
      ) AS is_available,
      (
        SELECT json_build_object(
          'id', i.id,
          'customerId', i.customer_id,
          'issuedAt', i.issued_at,
          'dueAt', i.due_at,
          'status', i.status
        )
        FROM issue i
        WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
        LIMIT 1
      ) AS active_issue
    FROM book_copy bc
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = bc.branch_id
    ${whereClause}
    ORDER BY bc.id DESC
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

async function getCopyById(id) {
  const sql = `
    SELECT
      bc.id,
      bc.book_id,
      b.title AS book_title,
      b.isbn AS book_isbn,
      b.language AS book_language,
      bc.branch_id,
      lb.name AS branch_name,
      bc.barcode,
      bc.condition,
      bc.status,
      bc.is_active,
      bc.created_at,
      bc.updated_at,
      (
        bc.is_active = TRUE
        AND bc.status = 'AVAILABLE'
        AND NOT EXISTS (
          SELECT 1 FROM issue i
          WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
        )
      ) AS is_available,
      (
        SELECT json_build_object(
          'id', i.id,
          'customerId', i.customer_id,
          'issuedAt', i.issued_at,
          'dueAt', i.due_at,
          'status', i.status
        )
        FROM issue i
        WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
        LIMIT 1
      ) AS active_issue
    FROM book_copy bc
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = bc.branch_id
    WHERE bc.id = $1
  `;

  const res = await db.query(sql, [id]);
  if (res.rowCount === 0) return null;
  return res.rows[0];
}

async function createCopy({ bookId, branchId, barcode, condition = 'GOOD', status = 'AVAILABLE' }) {
  const bookRes = await db.query('SELECT id FROM book WHERE id = $1', [bookId]);
  if (bookRes.rowCount === 0) {
    const err = new Error('Referenced book does not exist.');
    err.status = 404;
    throw err;
  }

  const branchRes = await db.query('SELECT id FROM library_branch WHERE id = $1', [branchId]);
  if (branchRes.rowCount === 0) {
    const err = new Error('Referenced branch does not exist.');
    err.status = 404;
    throw err;
  }

  const barcodeRes = await db.query('SELECT id FROM book_copy WHERE barcode = $1', [barcode.trim()]);
  if (barcodeRes.rowCount > 0) {
    const err = new Error('A copy with this barcode already exists.');
    err.status = 409;
    throw err;
  }

  const sql = `
    INSERT INTO book_copy (book_id, branch_id, barcode, condition, status)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id
  `;

  const res = await db.query(sql, [
    parseInt(bookId, 10),
    parseInt(branchId, 10),
    barcode.trim(),
    condition || 'GOOD',
    status || 'AVAILABLE',
  ]);

  return getCopyById(res.rows[0].id);
}

async function updateCopy(id, fields) {
  const current = await db.query('SELECT * FROM book_copy WHERE id = $1', [id]);
  if (current.rowCount === 0) {
    const err = new Error('Book copy not found.');
    err.status = 404;
    throw err;
  }

  if (fields.barcode && fields.barcode.trim() && fields.barcode.trim() !== current.rows[0].barcode) {
    const clash = await db.query('SELECT id FROM book_copy WHERE barcode = $1 AND id != $2', [
      fields.barcode.trim(),
      id,
    ]);
    if (clash.rowCount > 0) {
      const err = new Error('A copy with this barcode already exists.');
      err.status = 409;
      throw err;
    }
  }

  if (fields.branchId) {
    const branchRes = await db.query('SELECT id FROM library_branch WHERE id = $1', [fields.branchId]);
    if (branchRes.rowCount === 0) {
      const err = new Error('Referenced branch does not exist.');
      err.status = 404;
      throw err;
    }
  }

  const updates = [];
  const params = [];
  let pIdx = 1;

  if (fields.branchId !== undefined) {
    updates.push(`branch_id = $${pIdx++}`);
    params.push(parseInt(fields.branchId, 10));
  }
  if (fields.barcode !== undefined) {
    updates.push(`barcode = $${pIdx++}`);
    params.push(fields.barcode.trim());
  }
  if (fields.condition !== undefined) {
    updates.push(`condition = $${pIdx++}`);
    params.push(fields.condition);
  }
  if (fields.status !== undefined) {
    updates.push(`status = $${pIdx++}`);
    params.push(fields.status);
  }
  if (fields.isActive !== undefined) {
    updates.push(`is_active = $${pIdx++}`);
    params.push(Boolean(fields.isActive));
  }

  if (updates.length > 0) {
    params.push(id);
    await db.query(
      `UPDATE book_copy SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${pIdx}`,
      params
    );
  }

  return getCopyById(id);
}

async function deactivateCopy(id) {
  const res = await db.query(
    `UPDATE book_copy
     SET is_active = FALSE, status = 'DECOMMISSIONED', updated_at = NOW()
     WHERE id = $1
     RETURNING id, barcode, status, is_active, updated_at`,
    [id]
  );
  if (res.rowCount === 0) {
    const err = new Error('Book copy not found.');
    err.status = 404;
    throw err;
  }
  return res.rows[0];
}

module.exports = {
  listCopies,
  getCopyById,
  createCopy,
  updateCopy,
  deactivateCopy,
};
