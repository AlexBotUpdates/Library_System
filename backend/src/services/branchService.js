'use strict';

const db = require('../config/db');
const { isValidCoordinate, calculateHaversineDistance, getHaversineSqlExpression } = require('../utils/geoUtils');

async function listBranches({
  lat,
  lng,
  radiusKm,
  search,
  city,
  isActive = true,
  limit = 50,
  offset = 0,
}) {
  const conditions = [];
  const params = [];
  let pIdx = 1;

  if (isActive !== null && isActive !== undefined && isActive !== 'all') {
    conditions.push(`b.is_active = $${pIdx++}`);
    params.push(Boolean(isActive));
  }

  if (search && search.trim()) {
    conditions.push(`(b.name ILIKE $${pIdx} OR a.city ILIKE $${pIdx} OR a.street ILIKE $${pIdx})`);
    params.push(`%${search.trim()}%`);
    pIdx++;
  }

  if (city && city.trim()) {
    conditions.push(`a.city ILIKE $${pIdx++}`);
    params.push(city.trim());
  }

  const hasGeo = isValidCoordinate(lat, lng);
  let distanceSelect = 'NULL::numeric AS distance_km';
  let orderBy = 'b.name ASC';

  if (hasGeo) {
    const latIdx = pIdx++;
    const lngIdx = pIdx++;
    params.push(parseFloat(lat), parseFloat(lng));

    const distExpr = getHaversineSqlExpression(`$${latIdx}`, `$${lngIdx}`, 'b.lat', 'b.lng');
    distanceSelect = `CASE WHEN b.lat IS NOT NULL AND b.lng IS NOT NULL THEN ${distExpr} ELSE NULL END AS distance_km`;

    if (radiusKm && parseFloat(radiusKm) > 0) {
      const radiusVal = parseFloat(radiusKm);
      const radIdx = pIdx++;
      params.push(radiusVal);
      conditions.push(`b.lat IS NOT NULL AND b.lng IS NOT NULL AND ${distExpr} <= $${radIdx}`);
    }

    orderBy = 'distance_km ASC NULLS LAST, b.name ASC';
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM library_branch b
    JOIN address a ON a.id = b.address_id
    ${whereClause}
  `;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  const dataSql = `
    SELECT
      b.id,
      b.name,
      b.phone,
      b.email,
      b.lat,
      b.lng,
      b.is_active,
      b.created_at,
      b.updated_at,
      json_build_object(
        'id', a.id,
        'street', a.street,
        'city', a.city,
        'state', a.state,
        'postalCode', a.postal_code,
        'country', a.country
      ) AS address,
      ${distanceSelect},
      (
        SELECT COUNT(*)::int
        FROM dropbox d
        WHERE d.branch_id = b.id AND d.is_active = TRUE
      ) AS active_dropboxes,
      (
        SELECT COUNT(*)::int
        FROM book_copy bc
        WHERE bc.branch_id = b.id AND bc.is_active = TRUE AND bc.status != 'DECOMMISSIONED'
      ) AS total_copies,
      (
        SELECT COUNT(*)::int
        FROM book_copy bc
        WHERE bc.branch_id = b.id
          AND bc.is_active = TRUE
          AND bc.status = 'AVAILABLE'
          AND NOT EXISTS (
            SELECT 1 FROM issue i
            WHERE i.copy_id = bc.id AND i.status IN ('ACTIVE', 'OVERDUE')
          )
      ) AS available_copies
    FROM library_branch b
    JOIN address a ON a.id = b.address_id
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

async function getBranchById(id, { lat, lng } = {}) {
  const branchSql = `
    SELECT
      b.id,
      b.name,
      b.phone,
      b.email,
      b.lat,
      b.lng,
      b.is_active,
      b.created_at,
      b.updated_at,
      json_build_object(
        'id', a.id,
        'street', a.street,
        'city', a.city,
        'state', a.state,
        'postalCode', a.postal_code,
        'country', a.country
      ) AS address
    FROM library_branch b
    JOIN address a ON a.id = b.address_id
    WHERE b.id = $1
  `;

  const res = await db.query(branchSql, [id]);
  if (res.rowCount === 0) return null;

  const branch = res.rows[0];

  if (isValidCoordinate(lat, lng) && isValidCoordinate(branch.lat, branch.lng)) {
    branch.distance_km = calculateHaversineDistance(lat, lng, branch.lat, branch.lng);
  } else {
    branch.distance_km = null;
  }

  const dropboxesRes = await db.query(
    `SELECT d.id, d.label, d.lat, d.lng, d.is_active
     FROM dropbox d
     WHERE d.branch_id = $1 AND d.is_active = TRUE
     ORDER BY d.label ASC`,
    [id]
  );
  branch.dropboxes = dropboxesRes.rows;

  return branch;
}

async function createBranch({
  name,
  phone,
  email,
  lat,
  lng,
  street,
  city,
  state,
  postalCode,
  country = 'India',
}) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const addrRes = await client.query(
      `INSERT INTO address (street, city, state, postal_code, country)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [street, city, state, postalCode, country || 'India']
    );
    const addressId = addrRes.rows[0].id;

    const branchRes = await client.query(
      `INSERT INTO library_branch (
        name, address_id, phone, email, lat, lng, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, TRUE)
      RETURNING id`,
      [
        name.trim(),
        addressId,
        phone ? phone.trim() : null,
        email ? email.trim() : null,
        lat !== undefined && lat !== null ? parseFloat(lat) : null,
        lng !== undefined && lng !== null ? parseFloat(lng) : null,
      ]
    );

    const branchId = branchRes.rows[0].id;
    await client.query('COMMIT');

    return getBranchById(branchId);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateBranch(id, fields) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const checkRes = await client.query('SELECT address_id FROM library_branch WHERE id = $1', [id]);
    if (checkRes.rowCount === 0) {
      const err = new Error('Branch not found.');
      err.status = 404;
      throw err;
    }
    const addressId = checkRes.rows[0].address_id;

    const branchUpdates = [];
    const branchParams = [];
    let bIdx = 1;

    if (fields.name !== undefined) {
      branchUpdates.push(`name = $${bIdx++}`);
      branchParams.push(fields.name.trim());
    }
    if (fields.phone !== undefined) {
      branchUpdates.push(`phone = $${bIdx++}`);
      branchParams.push(fields.phone ? fields.phone.trim() : null);
    }
    if (fields.email !== undefined) {
      branchUpdates.push(`email = $${bIdx++}`);
      branchParams.push(fields.email ? fields.email.trim() : null);
    }
    if (fields.lat !== undefined) {
      branchUpdates.push(`lat = $${bIdx++}`);
      branchParams.push(fields.lat !== null ? parseFloat(fields.lat) : null);
    }
    if (fields.lng !== undefined) {
      branchUpdates.push(`lng = $${bIdx++}`);
      branchParams.push(fields.lng !== null ? parseFloat(fields.lng) : null);
    }
    if (fields.isActive !== undefined) {
      branchUpdates.push(`is_active = $${bIdx++}`);
      branchParams.push(Boolean(fields.isActive));
    }

    if (branchUpdates.length > 0) {
      branchParams.push(id);
      await client.query(
        `UPDATE library_branch SET ${branchUpdates.join(', ')}, updated_at = NOW() WHERE id = $${bIdx}`,
        branchParams
      );
    }

    const addrUpdates = [];
    const addrParams = [];
    let aIdx = 1;

    if (fields.street !== undefined) {
      addrUpdates.push(`street = $${aIdx++}`);
      addrParams.push(fields.street.trim());
    }
    if (fields.city !== undefined) {
      addrUpdates.push(`city = $${aIdx++}`);
      addrParams.push(fields.city.trim());
    }
    if (fields.state !== undefined) {
      addrUpdates.push(`state = $${aIdx++}`);
      addrParams.push(fields.state.trim());
    }
    if (fields.postalCode !== undefined) {
      addrUpdates.push(`postal_code = $${aIdx++}`);
      addrParams.push(fields.postalCode.trim());
    }
    if (fields.country !== undefined) {
      addrUpdates.push(`country = $${aIdx++}`);
      addrParams.push(fields.country.trim());
    }

    if (addrUpdates.length > 0) {
      addrParams.push(addressId);
      await client.query(
        `UPDATE address SET ${addrUpdates.join(', ')} WHERE id = $${aIdx}`,
        addrParams
      );
    }

    await client.query('COMMIT');
    return getBranchById(id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function deactivateBranch(id) {
  const res = await db.query(
    `UPDATE library_branch SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, is_active, updated_at`,
    [id]
  );
  if (res.rowCount === 0) {
    const err = new Error('Branch not found.');
    err.status = 404;
    throw err;
  }
  return res.rows[0];
}

module.exports = {
  listBranches,
  getBranchById,
  createBranch,
  updateBranch,
  deactivateBranch,
};
