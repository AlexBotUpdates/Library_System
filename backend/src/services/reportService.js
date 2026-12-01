'use strict';

const db = require('../config/db');

const DAILY_FINE_RATE = parseFloat(process.env.DAILY_FINE_RATE_INR || '10.00');

async function getSummaryMetrics() {
  const sql = `
    SELECT
      (SELECT COUNT(*)::int FROM book WHERE is_active = TRUE) AS total_books,
      (SELECT COUNT(*)::int FROM book_copy WHERE is_active = TRUE) AS total_copies,
      (SELECT COUNT(*)::int FROM book_copy WHERE is_active = TRUE AND status = 'AVAILABLE') AS available_copies,
      (SELECT COUNT(*)::int FROM book_copy WHERE is_active = TRUE AND status = 'ISSUED') AS issued_copies,
      (SELECT COUNT(*)::int FROM book_copy WHERE is_active = TRUE AND status IN ('MAINTENANCE', 'LOST', 'DAMAGED')) AS maintenance_copies,
      (SELECT COUNT(*)::int FROM issue WHERE status = 'ACTIVE') AS active_issues,
      (SELECT COUNT(*)::int FROM issue WHERE status = 'ACTIVE' AND due_at < NOW()) AS overdue_issues,
      (SELECT COUNT(*)::int FROM customer c JOIN app_user u ON u.id = c.user_id WHERE u.is_active = TRUE) AS total_active_customers,
      (SELECT COUNT(*)::int FROM return_transaction WHERE status NOT IN ('RETURN_COMPLETED', 'CANCELLED')) AS pending_returns,
      (SELECT COUNT(*)::int FROM dropbox WHERE is_active = TRUE) AS active_dropboxes,
      (SELECT COUNT(*)::int FROM library_branch WHERE is_active = TRUE) AS active_branches,
      (SELECT COALESCE(SUM(amount), 0)::numeric(12, 2) FROM fine WHERE status = 'UNPAID') AS total_unpaid_fines,
      (SELECT COALESCE(SUM(amount), 0)::numeric(12, 2) FROM payment WHERE status = 'COMPLETED') AS total_revenue_collected
  `;

  const res = await db.query(sql);
  const row = res.rows[0] || {};

  return {
    inventory: {
      totalBooks: row.total_books || 0,
      totalCopies: row.total_copies || 0,
      availableCopies: row.available_copies || 0,
      issuedCopies: row.issued_copies || 0,
      maintenanceCopies: row.maintenance_copies || 0,
    },
    operations: {
      activeIssues: row.active_issues || 0,
      overdueIssues: row.overdue_issues || 0,
      pendingReturns: row.pending_returns || 0,
      totalActiveCustomers: row.total_active_customers || 0,
      activeDropboxes: row.active_dropboxes || 0,
      activeBranches: row.active_branches || 0,
    },
    financials: {
      totalUnpaidFines: row.total_unpaid_fines || '0.00',
      totalRevenueCollected: row.total_revenue_collected || '0.00',
      dailyFineRateInr: DAILY_FINE_RATE.toFixed(2),
    },
    generatedAt: new Date().toISOString(),
  };
}

async function getInventoryReport({ branchId, limit = 50, offset = 0 } = {}) {
  const conditions = ['b.is_active = TRUE'];
  const params = [];
  let pIdx = 1;

  if (branchId) {
    conditions.push(`bc.branch_id = $${pIdx++}`);
    params.push(parseInt(branchId, 10));
  }

  const whereClause = conditions.join(' AND ');

  const sql = `
    SELECT
      b.id AS book_id,
      b.title,
      b.isbn,
      b.language,
      COUNT(bc.id)::int AS total_copies,
      COUNT(CASE WHEN bc.status = 'AVAILABLE' AND bc.is_active = TRUE THEN 1 END)::int AS available_copies,
      COUNT(CASE WHEN bc.status = 'ISSUED' AND bc.is_active = TRUE THEN 1 END)::int AS issued_copies,
      COUNT(CASE WHEN bc.status IN ('MAINTENANCE', 'DAMAGED', 'LOST') THEN 1 END)::int AS unavailable_copies
    FROM book b
    LEFT JOIN book_copy bc ON bc.book_id = b.id
    WHERE ${whereClause}
    GROUP BY b.id, b.title, b.isbn, b.language
    ORDER BY b.title ASC
    LIMIT $${pIdx++} OFFSET $${pIdx++}
  `;

  const parsedLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
  const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
  params.push(parsedLimit, parsedOffset);

  const res = await db.query(sql, params);

  return {
    items: res.rows,
    limit: parsedLimit,
    offset: parsedOffset,
  };
}

async function getOverdueReport() {
  const sql = `
    SELECT
      i.id AS issue_id,
      i.customer_id,
      c.full_name AS customer_name,
      u.email AS customer_email,
      c.phone AS customer_phone,
      b.title AS book_title,
      bc.barcode AS copy_barcode,
      lb.name AS branch_name,
      i.issued_at,
      i.due_at,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (NOW() - i.due_at)) / 86400))::int AS overdue_days,
      (GREATEST(1, CEIL(EXTRACT(EPOCH FROM (NOW() - i.due_at)) / 86400)) * $1)::numeric(10,2) AS estimated_fine
    FROM issue i
    JOIN customer c ON c.id = i.customer_id
    JOIN app_user u ON u.id = c.user_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    JOIN library_branch lb ON lb.id = bc.branch_id
    WHERE i.status = 'ACTIVE' AND i.due_at < NOW()
    ORDER BY i.due_at ASC
  `;

  const res = await db.query(sql, [DAILY_FINE_RATE]);
  return {
    overdueCount: res.rowCount,
    items: res.rows,
    generatedAt: new Date().toISOString(),
  };
}

async function getReturnsReport() {
  const statusSql = `
    SELECT
      status,
      COUNT(*)::int AS count
    FROM return_transaction
    GROUP BY status
    ORDER BY count DESC
  `;

  const recentSql = `
    SELECT
      rt.id,
      rt.status,
      b.title AS book_title,
      c.full_name AS customer_name,
      d.label AS dropbox_label,
      rt.initiated_at,
      rt.deposited_at,
      rt.collected_at,
      rt.received_at,
      rt.completed_at
    FROM return_transaction rt
    JOIN issue i ON i.id = rt.issue_id
    JOIN customer c ON c.id = i.customer_id
    JOIN book_copy bc ON bc.id = i.copy_id
    JOIN book b ON b.id = bc.book_id
    LEFT JOIN dropbox d ON d.id = rt.dropbox_id
    ORDER BY rt.created_at DESC
    LIMIT 20
  `;

  const [statusRes, recentRes] = await Promise.all([
    db.query(statusSql),
    db.query(recentSql),
  ]);

  return {
    byStatus: statusRes.rows,
    recentTransitions: recentRes.rows,
  };
}

async function getFinancialReport() {
  const summarySql = `
    SELECT
      COALESCE(SUM(amount), 0)::numeric(12,2) AS total_assessed,
      COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount ELSE 0 END), 0)::numeric(12,2) AS total_collected,
      COALESCE(SUM(CASE WHEN status = 'WAIVED' THEN amount ELSE 0 END), 0)::numeric(12,2) AS total_waived,
      COALESCE(SUM(CASE WHEN status = 'UNPAID' THEN amount ELSE 0 END), 0)::numeric(12,2) AS total_outstanding
    FROM fine
  `;

  const methodsSql = `
    SELECT
      method,
      COUNT(*)::int AS count,
      COALESCE(SUM(amount), 0)::numeric(12,2) AS total_amount
    FROM payment
    WHERE status = 'COMPLETED'
    GROUP BY method
    ORDER BY total_amount DESC
  `;

  const [summaryRes, methodsRes] = await Promise.all([
    db.query(summarySql),
    db.query(methodsSql),
  ]);

  return {
    summary: summaryRes.rows[0] || {},
    paymentMethodsBreakdown: methodsRes.rows,
    generatedAt: new Date().toISOString(),
  };
}

async function getBranchCounts() {
  const sql = `
    SELECT
      lb.id AS branch_id,
      lb.name AS branch_name,
      a.city,
      COUNT(DISTINCT bc.id)::int AS total_copies,
      COUNT(DISTINCT CASE WHEN bc.status = 'AVAILABLE' THEN bc.id END)::int AS available_copies,
      COUNT(DISTINCT d.id)::int AS total_dropboxes,
      COUNT(DISTINCT CASE WHEN i.status = 'ACTIVE' THEN i.id END)::int AS active_issues
    FROM library_branch lb
    LEFT JOIN address a ON a.id = lb.address_id
    LEFT JOIN book_copy bc ON bc.branch_id = lb.id AND bc.is_active = TRUE
    LEFT JOIN dropbox d ON d.branch_id = lb.id AND d.is_active = TRUE
    LEFT JOIN issue i ON i.copy_id = bc.id AND i.status = 'ACTIVE'
    WHERE lb.is_active = TRUE
    GROUP BY lb.id, lb.name, a.city
    ORDER BY lb.name ASC
  `;

  const res = await db.query(sql);
  return {
    branches: res.rows,
    generatedAt: new Date().toISOString(),
  };
}

module.exports = {
  getSummaryMetrics,
  getInventoryReport,
  getOverdueReport,
  getReturnsReport,
  getFinancialReport,
  getBranchCounts,
};
