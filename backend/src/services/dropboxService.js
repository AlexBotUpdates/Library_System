'use strict';

const db = require('../config/db');
const { isValidCoordinate, calculateHaversineDistance, getHaversineSqlExpression } = require('../utils/geoUtils');

async function listDropboxes({
  lat,
  lng,
  radiusKm,
  branchId,
  isActive = true,
  limit = 50,
  offset = 0,
}) {
  const conditions = [];
  const params = [];
  let pIdx = 1;

  if (isActive !== null && isActive !== undefined && isActive !== 'all') {
    conditions.push(`d.is_active = $${pIdx++}`);
    params.push(Boolean(isActive));
  }

  if (branchId) {
    conditions.push(`d.branch_id = $${pIdx++}`);
    params.push(parseInt(branchId, 10));
  }

  const hasGeo = isValidCoordinate(lat, lng);
  let distanceSelect = 'NULL::numeric AS distance_km';
  let orderBy = 'd.label ASC';

  if (hasGeo) {
    const latIdx = pIdx++;
    const lngIdx = pIdx++;
    params.push(parseFloat(lat), parseFloat(lng));

    const distExpr = getHaversineSqlExpression(`$${latIdx}`, `$${lngIdx}`, 'd.lat', 'd.lng');
    distanceSelect = `CASE WHEN d.lat IS NOT NULL AND d.lng IS NOT NULL THEN ${distExpr} ELSE NULL END AS distance_km`;

    if (radiusKm && parseFloat(radiusKm) > 0) {
      const radIdx = pIdx++;
      params.push(parseFloat(radiusKm));
      conditions.push(`d.lat IS NOT NULL AND d.lng IS NOT NULL AND ${distExpr} <= $${radIdx}`);
    }

    orderBy = 'distance_km ASC NULLS LAST, d.label ASC';
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `SELECT COUNT(*)::int AS total FROM dropbox d ${whereClause}`;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      d.id,
      d.branch_id,
      lb.name AS branch_name,
      d.label,
      d.lat,
      d.lng,
      d.is_active,
      d.created_at,
      ${distanceSelect}
    FROM dropbox d
    JOIN library_branch lb ON lb.id = d.branch_id
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT $${pIdx++} OFFSET $${pIdx++}
  `;

  const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
  const dataParams = [...params, parsedLimit, parsedOffset];

  const dataRes = await db.query(dataSql, dataParams);

  return {
    items: dataRes.rows,
    userLocation: hasGeo ? { lat: parseFloat(lat), lng: parseFloat(lng) } : null,
    pagination: {
      total,
      limit: parsedLimit,
      offset: parsedOffset,
      page: Math.floor(parsedOffset / parsedLimit) + 1,
      totalPages: Math.ceil(total / parsedLimit),
    },
  };
}

async function getDropboxById(id, { lat, lng } = {}) {
  const sql = `
    SELECT
      d.id,
      d.branch_id,
      lb.name AS branch_name,
      d.label,
      d.lat,
      d.lng,
      d.is_active,
      d.created_at
    FROM dropbox d
    JOIN library_branch lb ON lb.id = d.branch_id
    WHERE d.id = $1
  `;

  const res = await db.query(sql, [id]);
  if (res.rowCount === 0) return null;

  const box = res.rows[0];

  if (isValidCoordinate(lat, lng) && isValidCoordinate(box.lat, box.lng)) {
    box.distance_km = calculateHaversineDistance(lat, lng, box.lat, box.lng);
  } else {
    box.distance_km = null;
  }

  return box;
}

async function createDropbox({ branchId, label, lat, lng }) {
  const branchRes = await db.query('SELECT id FROM library_branch WHERE id = $1', [branchId]);
  if (branchRes.rowCount === 0) {
    const err = new Error('Referenced branch not found.');
    err.status = 404;
    throw err;
  }

  const sql = `
    INSERT INTO dropbox (branch_id, label, lat, lng, is_active)
    VALUES ($1, $2, $3, $4, TRUE)
    RETURNING *
  `;

  const res = await db.query(sql, [
    parseInt(branchId, 10),
    label.trim(),
    lat !== undefined && lat !== null ? parseFloat(lat) : null,
    lng !== undefined && lng !== null ? parseFloat(lng) : null,
  ]);

  return getDropboxById(res.rows[0].id);
}

async function updateDropbox(id, fields) {
  const current = await db.query('SELECT * FROM dropbox WHERE id = $1', [id]);
  if (current.rowCount === 0) {
    const err = new Error('Dropbox not found.');
    err.status = 404;
    throw err;
  }

  if (fields.branchId) {
    const branchRes = await db.query('SELECT id FROM library_branch WHERE id = $1', [fields.branchId]);
    if (branchRes.rowCount === 0) {
      const err = new Error('Referenced branch not found.');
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
  if (fields.label !== undefined) {
    updates.push(`label = $${pIdx++}`);
    params.push(fields.label.trim());
  }
  if (fields.lat !== undefined) {
    updates.push(`lat = $${pIdx++}`);
    params.push(fields.lat !== null ? parseFloat(fields.lat) : null);
  }
  if (fields.lng !== undefined) {
    updates.push(`lng = $${pIdx++}`);
    params.push(fields.lng !== null ? parseFloat(fields.lng) : null);
  }
  if (fields.isActive !== undefined) {
    updates.push(`is_active = $${pIdx++}`);
    params.push(Boolean(fields.isActive));
  }

  if (updates.length > 0) {
    params.push(id);
    await db.query(
      `UPDATE dropbox SET ${updates.join(', ')} WHERE id = $${pIdx}`,
      params
    );
  }

  return getDropboxById(id);
}

async function deactivateDropbox(id) {
  const res = await db.query(
    `UPDATE dropbox SET is_active = FALSE
     WHERE id = $1
     RETURNING id, label, is_active`,
    [id]
  );
  if (res.rowCount === 0) {
    const err = new Error('Dropbox not found.');
    err.status = 404;
    throw err;
  }
  return res.rows[0];
}

module.exports = {
  listDropboxes,
  getDropboxById,
  createDropbox,
  updateDropbox,
  deactivateDropbox,
};
