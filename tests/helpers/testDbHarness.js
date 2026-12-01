'use strict';

const jwt = require('jsonwebtoken');
const { calculateHaversineDistance } = require('../../backend/src/utils/geoUtils');

function setupTestEnv() {
  process.env.NODE_ENV = 'test';
  process.env.PORT = process.env.PORT || '5000';
  process.env.DB_HOST = process.env.DB_HOST || 'localhost';
  process.env.DB_PORT = process.env.DB_PORT || '5432';
  process.env.DB_NAME = process.env.DB_NAME || 'libsys_test';
  process.env.DB_USER = process.env.DB_USER || 'postgres';
  process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'postgres';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase12_integration_test_jwt_secret_key_32chars';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.BCRYPT_ROUNDS = '4';
  process.env.DAILY_FINE_RATE_INR = process.env.DAILY_FINE_RATE_INR || '10.00';
  process.env.FINE_BLOCK_THRESHOLD_INR = '500.00';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
}

function signTestToken(payload) {
  const secret = process.env.JWT_SECRET || 'phase12_integration_test_jwt_secret_key_32chars';
  return jwt.sign(payload, secret, { expiresIn: '1h' });
}

function extractCookieHeader(res) {
  const header = res.headers['set-cookie'];
  if (!header) return null;
  return Array.isArray(header) ? header[0].split(';')[0] : header.split(';')[0];
}

function createStatefulMockDb(initialState = {}) {
  const state = {
    users: (initialState.users || []).map((r) => ({ ...r })),
    customers: (initialState.customers || []).map((r) => ({ ...r })),
    librarians: (initialState.librarians || []).map((r) => ({ ...r })),
    addresses: (initialState.addresses || []).map((r) => ({ ...r })),
    branches: (initialState.branches || []).map((r) => ({ ...r })),
    dropboxes: (initialState.dropboxes || []).map((r) => ({ ...r })),
    books: (initialState.books || []).map((r) => ({ ...r })),
    copies: (initialState.copies || []).map((r) => ({ ...r })),
    issues: (initialState.issues || []).map((r) => ({ ...r })),
    returns: (initialState.returns || []).map((r) => ({ ...r })),
    fines: (initialState.fines || []).map((r) => ({ ...r })),
    payments: (initialState.payments || []).map((r) => ({ ...r })),
  };

  let seq = {
    users: state.users.length + 100,
    customers: state.customers.length + 100,
    addresses: state.addresses.length + 100,
    issues: state.issues.length + 100,
    returns: state.returns.length + 100,
    fines: state.fines.length + 100,
    payments: state.payments.length + 100,
  };

  const queryLog = [];
  const activeLocks = new Map();
  const lockWaiters = new Map();

  function isLockedByOther(lockKey, ownerId) {
    const current = activeLocks.get(lockKey);
    return current !== undefined && current !== ownerId;
  }

  async function acquireRowLock(lockKey, ownerId, skipLocked = false) {
    if (isLockedByOther(lockKey, ownerId)) {
      if (skipLocked) {
        return false;
      }
      await new Promise((resolve) => {
        if (!lockWaiters.has(lockKey)) {
          lockWaiters.set(lockKey, []);
        }
        lockWaiters.get(lockKey).push(resolve);
      });
      return acquireRowLock(lockKey, ownerId, false);
    }
    activeLocks.set(lockKey, ownerId);
    return true;
  }

  function releaseOwnerLocks(ownerId) {
    for (const [key, holder] of activeLocks.entries()) {
      if (holder === ownerId) {
        activeLocks.delete(key);
        const queue = lockWaiters.get(key);
        if (queue && queue.length > 0) {
          const nextResolve = queue.shift();
          nextResolve();
        }
      }
    }
  }

  function cloneState(source) {
    return {
      users: source.users.map((r) => ({ ...r })),
      customers: source.customers.map((r) => ({ ...r })),
      librarians: source.librarians.map((r) => ({ ...r })),
      addresses: source.addresses.map((r) => ({ ...r })),
      branches: source.branches.map((r) => ({ ...r })),
      dropboxes: source.dropboxes.map((r) => ({ ...r })),
      books: source.books.map((r) => ({ ...r })),
      copies: source.copies.map((r) => ({ ...r })),
      issues: source.issues.map((r) => ({ ...r })),
      returns: source.returns.map((r) => ({ ...r })),
      fines: source.fines.map((r) => ({ ...r })),
      payments: source.payments.map((r) => ({ ...r })),
    };
  }

  function formatNumericString(value) {
    const paise = Math.round(parseFloat(value) * 100);
    return (paise / 100).toFixed(2);
  }

  async function executeSql(store, sql, params = [], ownerId = null) {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    queryLog.push({ sql: normalized, params: [...params], ownerId });

    if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') {
      return { rowCount: 0, rows: [] };
    }

    if (normalized.includes('FROM app_user u WHERE u.email = $1')) {
      const email = String(params[0]).toLowerCase();
      const rows = store.users.filter((u) => u.email.toLowerCase() === email);
      return { rowCount: rows.length, rows };
    }

    if (normalized.includes('SELECT id FROM app_user WHERE email = $1')) {
      const email = String(params[0]).toLowerCase();
      const rows = store.users.filter((u) => u.email.toLowerCase() === email).map((u) => ({ id: u.id }));
      return { rowCount: rows.length, rows };
    }

    if (normalized.startsWith('INSERT INTO app_user')) {
      const newUser = {
        id: ++seq.users,
        email: params[0],
        password_hash: params[1],
        role: 'CUSTOMER',
        is_active: true,
        created_at: new Date().toISOString(),
      };
      store.users.push(newUser);
      return { rowCount: 1, rows: [newUser] };
    }

    if (normalized.startsWith('INSERT INTO address')) {
      const newAddr = {
        id: ++seq.addresses,
        street: params[0],
        city: params[1],
        state: params[2],
        postal_code: params[3],
        country: params[4],
      };
      store.addresses.push(newAddr);
      return { rowCount: 1, rows: [{ id: newAddr.id }] };
    }

    if (normalized.startsWith('INSERT INTO customer')) {
      const newCust = {
        id: ++seq.customers,
        user_id: params[0],
        full_name: params[1],
        phone: params[2],
        address_id: params[3],
      };
      store.customers.push(newCust);
      return { rowCount: 1, rows: [newCust] };
    }

    if (normalized === 'SELECT id FROM customer WHERE user_id = $1') {
      const rows = store.customers.filter((c) => c.user_id === params[0]).map((c) => ({ id: c.id }));
      return { rowCount: rows.length, rows };
    }

    if (normalized.includes('FROM app_user u JOIN customer c ON c.user_id = u.id')) {
      const user = store.users.find((u) => u.id === params[0]);
      const cust = user ? store.customers.find((c) => c.user_id === user.id) : null;
      if (!user || !cust) return { rowCount: 0, rows: [] };
      const addr = cust.address_id ? store.addresses.find((a) => a.id === cust.address_id) : null;
      return {
        rowCount: 1,
        rows: [{
          user_id: user.id,
          email: user.email,
          role: user.role,
          is_active: user.is_active,
          created_at: user.created_at,
          customer_id: cust.id,
          full_name: cust.full_name,
          phone: cust.phone,
          street: addr ? addr.street : null,
          city: addr ? addr.city : null,
          state: addr ? addr.state : null,
          postal_code: addr ? addr.postal_code : null,
          country: addr ? addr.country : null,
        }],
      };
    }

    if (normalized.includes('FROM app_user u JOIN librarian l ON l.user_id = u.id')) {
      const user = store.users.find((u) => u.id === params[0]);
      const lib = user ? store.librarians.find((l) => l.user_id === user.id) : null;
      if (!user || !lib) return { rowCount: 0, rows: [] };
      const br = lib.branch_id ? store.branches.find((b) => b.id === lib.branch_id) : null;
      return {
        rowCount: 1,
        rows: [{
          user_id: user.id,
          email: user.email,
          role: user.role,
          is_active: user.is_active,
          created_at: user.created_at,
          librarian_id: lib.id,
          full_name: lib.full_name,
          employee_code: lib.employee_code,
          branch_id: br ? br.id : null,
          branch_name: br ? br.name : null,
        }],
      };
    }

    if (normalized.includes('FROM customer c JOIN app_user u ON u.id = c.user_id WHERE c.id = $1')) {
      const cust = store.customers.find((c) => c.id === params[0]);
      if (!cust) return { rowCount: 0, rows: [] };
      const user = store.users.find((u) => u.id === cust.user_id);
      return {
        rowCount: 1,
        rows: [{ id: cust.id, is_active: user ? user.is_active : false }],
      };
    }

    if (normalized.includes('AS unpaid_fines,') && normalized.includes('FROM fine WHERE customer_id = $1')) {
      const unpaid = store.fines.filter((f) => f.customer_id === params[0] && f.status === 'UNPAID');
      const totalPaise = unpaid.reduce((sum, f) => sum + Math.round(parseFloat(f.amount) * 100), 0);
      return {
        rowCount: 1,
        rows: [{ unpaid_fines: unpaid.length, total_due: (totalPaise / 100).toFixed(2) }],
      };
    }

    if (normalized.includes('FROM book_copy bc WHERE bc.id = $1 FOR UPDATE')) {
      const copyId = Number(params[0]);
      if (ownerId) {
        await acquireRowLock(`book_copy:${copyId}`, ownerId, false);
        await new Promise((r) => setTimeout(r, 15));
      }
      const copy = store.copies.find((c) => c.id === copyId);
      return copy ? { rowCount: 1, rows: [{ ...copy }] } : { rowCount: 0, rows: [] };
    }

    if (normalized.includes("FROM issue WHERE copy_id = $1 AND status IN ('ACTIVE', 'OVERDUE') FOR UPDATE")) {
      const copyId = Number(params[0]);
      const active = store.issues.filter(
        (i) => i.copy_id === copyId && (i.status === 'ACTIVE' || i.status === 'OVERDUE')
      );
      return { rowCount: active.length, rows: active.map((i) => ({ id: i.id })) };
    }

    if (normalized.includes('FROM book_copy bc WHERE bc.book_id = $1') && normalized.includes('FOR UPDATE SKIP LOCKED')) {
      const bookId = Number(params[0]);
      const branchId = params.length > 1 ? Number(params[1]) : null;
      const candidates = store.copies
        .filter((c) => {
          if (c.book_id !== bookId || !c.is_active || c.status !== 'AVAILABLE') return false;
          if (branchId && c.branch_id !== branchId) return false;
          const hasActive = store.issues.some(
            (i) => i.copy_id === c.id && (i.status === 'ACTIVE' || i.status === 'OVERDUE')
          );
          return !hasActive;
        })
        .sort((a, b) => a.id - b.id);

      for (const candidate of candidates) {
        if (ownerId) {
          const locked = await acquireRowLock(`book_copy:${candidate.id}`, ownerId, true);
          if (!locked) {
            continue;
          }
          await new Promise((r) => setTimeout(r, 15));
        }
        return { rowCount: 1, rows: [{ id: candidate.id, branch_id: candidate.branch_id }] };
      }
      return { rowCount: 0, rows: [] };
    }

    if (normalized.startsWith("UPDATE book_copy SET status = 'ISSUED'")) {
      const copyId = Number(params[0]);
      const target = store.copies.find((c) => c.id === copyId);
      if (target) target.status = 'ISSUED';
      return { rowCount: target ? 1 : 0, rows: [] };
    }

    if (normalized.startsWith('INSERT INTO issue')) {
      const days = parseInt(params[3], 10) || 14;
      const now = new Date();
      const due = new Date(now.getTime() + days * 86400000);
      const newIssue = {
        id: ++seq.issues,
        customer_id: Number(params[0]),
        copy_id: Number(params[1]),
        branch_id: Number(params[2]),
        issued_at: now.toISOString(),
        due_at: due.toISOString(),
        returned_at: null,
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      };
      store.issues.push(newIssue);
      return { rowCount: 1, rows: [{ ...newIssue }] };
    }

    if (normalized.includes('FROM issue i JOIN customer c') && normalized.includes('WHERE i.id = $1')) {
      const issue = store.issues.find((i) => i.id === Number(params[0]));
      if (!issue) return { rowCount: 0, rows: [] };
      const cust = store.customers.find((c) => c.id === issue.customer_id) || {};
      const user = store.users.find((u) => u.id === cust.user_id) || {};
      const copy = store.copies.find((c) => c.id === issue.copy_id) || {};
      const book = store.books.find((b) => b.id === copy.book_id) || {};
      const branch = store.branches.find((b) => b.id === issue.branch_id) || {};
      const isOverdue = issue.status === 'ACTIVE' && new Date(issue.due_at) < new Date();
      return {
        rowCount: 1,
        rows: [{
          ...issue,
          customer_name: cust.full_name || 'Patron',
          customer_email: user.email || '',
          customer_phone: cust.phone || null,
          copy_barcode: copy.barcode || '',
          copy_condition: copy.condition || 'GOOD',
          book_id: book.id || copy.book_id,
          book_title: book.title || 'Book',
          book_isbn: book.isbn || '',
          book_language: book.language || 'English',
          book_cover_url: book.cover_url || null,
          branch_name: branch.name || 'Branch',
          is_overdue: isOverdue,
          return_transactions: [],
          fines: store.fines.filter((f) => f.issue_id === issue.id),
        }],
      };
    }

    if (normalized.includes('SELECT i.*, bc.book_id FROM issue i JOIN book_copy bc')) {
      const issueId = Number(params[0]);
      if (ownerId) {
        await acquireRowLock(`issue:${issueId}`, ownerId, false);
      }
      const issue = store.issues.find((i) => i.id === issueId);
      if (!issue) return { rowCount: 0, rows: [] };
      const copy = store.copies.find((c) => c.id === issue.copy_id) || {};
      return { rowCount: 1, rows: [{ ...issue, book_id: copy.book_id }] };
    }

    if (normalized.includes('FROM return_transaction WHERE issue_id = $1')) {
      const rows = store.returns.filter(
        (r) => r.issue_id === Number(params[0]) && r.status !== 'RETURN_COMPLETED' && r.status !== 'CANCELLED'
      );
      return { rowCount: rows.length, rows };
    }

    if (normalized.includes('SELECT id, is_active FROM dropbox WHERE id = $1')) {
      const box = store.dropboxes.find((d) => d.id === Number(params[0]));
      return box ? { rowCount: 1, rows: [{ id: box.id, is_active: box.is_active }] } : { rowCount: 0, rows: [] };
    }

    if (normalized.startsWith('INSERT INTO return_transaction')) {
      const newRt = {
        id: ++seq.returns,
        issue_id: Number(params[0]),
        dropbox_id: params[1] ? Number(params[1]) : null,
        return_code_hash: params[2],
        code_expires_at: params[3],
        status: params[4],
        initiated_at: new Date().toISOString(),
        deposited_at: null,
        collected_at: null,
        received_at: null,
        completed_at: null,
      };
      store.returns.push(newRt);
      return { rowCount: 1, rows: [{ ...newRt }] };
    }

    if (normalized.includes('FROM return_transaction rt JOIN issue i ON i.id = rt.issue_id WHERE rt.return_code_hash = $1')) {
      const codeHash = params[0];
      const allowed = ['RETURN_REQUESTED', 'DROPBOX_SELECTED', 'AWAITING_DEPOSIT'];
      const rt = store.returns.find((r) => r.return_code_hash === codeHash && allowed.includes(r.status));
      if (!rt) return { rowCount: 0, rows: [] };
      if (ownerId) {
        await acquireRowLock(`return_transaction:${rt.id}`, ownerId, false);
      }
      const issue = store.issues.find((i) => i.id === rt.issue_id);
      return {
        rowCount: 1,
        rows: [{
          ...rt,
          customer_id: issue.customer_id,
          due_at: issue.due_at,
          copy_id: issue.copy_id,
        }],
      };
    }

    if (normalized.startsWith("UPDATE return_transaction SET status = 'IN_DROPBOX'")) {
      const rt = store.returns.find((r) => r.id === Number(params[2]));
      if (!rt) return { rowCount: 0, rows: [] };
      rt.status = 'IN_DROPBOX';
      rt.deposited_at = params[0];
      rt.dropbox_id = params[1] || rt.dropbox_id;
      return { rowCount: 1, rows: [{ ...rt }] };
    }

    if (normalized.includes('SELECT id, amount, status FROM fine WHERE issue_id = $1 FOR UPDATE')) {
      const existing = store.fines.find((f) => f.issue_id === Number(params[0]));
      return existing ? { rowCount: 1, rows: [{ ...existing }] } : { rowCount: 0, rows: [] };
    }

    if (normalized.startsWith('INSERT INTO fine')) {
      const newFine = {
        id: ++seq.fines,
        issue_id: Number(params[0]),
        customer_id: Number(params[1]),
        amount: formatNumericString(params[2]),
        reason: params[3],
        status: 'UNPAID',
        currency: params[4],
        assessed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      store.fines.push(newFine);
      return { rowCount: 1, rows: [{ ...newFine }] };
    }

    if (normalized.startsWith('UPDATE fine SET amount = $1')) {
      const target = store.fines.find((f) => f.id === Number(params[2]));
      if (!target) return { rowCount: 0, rows: [] };
      target.amount = formatNumericString(params[0]);
      target.reason = params[1];
      target.updated_at = new Date().toISOString();
      return { rowCount: 1, rows: [{ ...target }] };
    }

    if (normalized.includes('SELECT * FROM fine WHERE id = $1 FOR UPDATE')) {
      const fineId = Number(params[0]);
      if (ownerId) {
        await acquireRowLock(`fine:${fineId}`, ownerId, false);
        await new Promise((r) => setTimeout(r, 15));
      }
      const fine = store.fines.find((f) => f.id === fineId);
      return fine ? { rowCount: 1, rows: [{ ...fine }] } : { rowCount: 0, rows: [] };
    }

    if (normalized.includes("SELECT * FROM fine WHERE customer_id = $1 AND status = 'UNPAID'")) {
      const rows = store.fines
        .filter((f) => f.customer_id === Number(params[0]) && f.status === 'UNPAID')
        .sort((a, b) => a.id - b.id);
      return { rowCount: rows.length, rows: rows.map((r) => ({ ...r })) };
    }

    if (normalized.startsWith('INSERT INTO payment')) {
      const newPayment = {
        id: ++seq.payments,
        fine_id: Number(params[0]),
        customer_id: Number(params[1]),
        amount: formatNumericString(params[2]),
        currency: params[3],
        method: params[4],
        reference: params[5],
        status: 'COMPLETED',
        paid_at: new Date().toISOString(),
      };
      store.payments.push(newPayment);
      return { rowCount: 1, rows: [{ ...newPayment }] };
    }

    if (normalized.startsWith("UPDATE fine SET status = 'PAID'")) {
      const fine = store.fines.find((f) => f.id === Number(params[0]));
      if (!fine) return { rowCount: 0, rows: [] };
      fine.status = 'PAID';
      fine.updated_at = new Date().toISOString();
      return { rowCount: 1, rows: [{ ...fine }] };
    }

    if (normalized.includes('AS total_assessed') && normalized.includes('FROM fine WHERE customer_id = $1')) {
      const custFines = store.fines.filter((f) => f.customer_id === Number(params[0]));
      const sumPaise = (statusFilter) =>
        custFines
          .filter((f) => !statusFilter || f.status === statusFilter)
          .reduce((acc, f) => acc + Math.round(parseFloat(f.amount) * 100), 0);
      return {
        rowCount: 1,
        rows: [{
          total_assessed: (sumPaise(null) / 100).toFixed(2),
          total_unpaid: (sumPaise('UNPAID') / 100).toFixed(2),
          total_paid: (sumPaise('PAID') / 100).toFixed(2),
          total_waived: (sumPaise('WAIVED') / 100).toFixed(2),
          unpaid_fines_count: custFines.filter((f) => f.status === 'UNPAID').length,
        }],
      };
    }

    if (normalized.includes('FROM fine f JOIN customer c')) {
      const isCount = normalized.startsWith('SELECT COUNT(*)::int AS total');
      let rows = store.fines.map((f) => {
        const cust = store.customers.find((c) => c.id === f.customer_id) || {};
        const issue = store.issues.find((i) => i.id === f.issue_id) || {};
        const copy = store.copies.find((c) => c.id === issue.copy_id) || {};
        const book = store.books.find((b) => b.id === copy.book_id) || {};
        const payment = store.payments.find((p) => p.fine_id === f.id && p.status === 'COMPLETED');
        return {
          ...f,
          amount: formatNumericString(f.amount),
          customer_name: cust.full_name || 'Patron',
          book_title: book.title || 'Book',
          copy_barcode: copy.barcode || '',
          payment_id: payment ? payment.id : null,
          payment_method: payment ? payment.method : null,
          payment_date: payment ? payment.paid_at : null,
          payment_reference: payment ? payment.reference : null,
        };
      });

      if (normalized.includes('f.customer_id = $1')) {
        rows = rows.filter((r) => r.customer_id === Number(params[0]));
      }
      if (isCount) {
        return { rowCount: 1, rows: [{ total: rows.length }] };
      }
      return { rowCount: rows.length, rows };
    }

    if (normalized.includes('FROM dropbox d') && !normalized.includes('FROM library_branch')) {
      const isCount = normalized.startsWith('SELECT COUNT(*)::int AS total');
      const hasGeo = normalized.includes('acos(');
      let rows = store.dropboxes.map((d) => {
        const br = store.branches.find((b) => b.id === d.branch_id) || {};
        return {
          ...d,
          branch_name: br.name || 'Branch',
          distance_km: null,
        };
      });

      if (normalized.includes('d.is_active = $')) {
        rows = rows.filter((d) => d.is_active === true);
      }

      if (hasGeo) {
        const pStart = normalized.includes('d.is_active = $') ? 1 : 0;
        const branchOffset = normalized.includes('d.branch_id = $') ? 1 : 0;
        const userLat = parseFloat(params[pStart + branchOffset]);
        const userLng = parseFloat(params[pStart + branchOffset + 1]);
        const hasRadius = normalized.includes('<= $');
        const radiusKm = hasRadius ? parseFloat(params[pStart + branchOffset + 2]) : null;

        rows = rows
          .map((d) => {
            const dist = d.lat !== null && d.lng !== null
              ? calculateHaversineDistance(userLat, userLng, d.lat, d.lng)
              : null;
            return {
              ...d,
              distance_km: dist !== null ? dist.toFixed(2) : null,
            };
          })
          .filter((d) => !hasRadius || (d.distance_km !== null && parseFloat(d.distance_km) <= radiusKm))
          .sort((a, b) => {
            if (a.distance_km === null) return 1;
            if (b.distance_km === null) return -1;
            return parseFloat(a.distance_km) - parseFloat(b.distance_km);
          });
      }

      if (isCount) {
        return { rowCount: 1, rows: [{ total: rows.length }] };
      }
      return { rowCount: rows.length, rows };
    }

    if (normalized.includes('FROM library_branch b JOIN address a')) {
      const isCount = normalized.startsWith('SELECT COUNT(*)::int AS total');
      const hasGeo = normalized.includes('acos(');
      let rows = store.branches.map((b) => {
        const addr = store.addresses.find((a) => a.id === b.address_id) || {};
        return {
          ...b,
          address: {
            id: addr.id,
            street: addr.street || '',
            city: addr.city || '',
            state: addr.state || '',
            postalCode: addr.postal_code || '',
            country: addr.country || 'India',
          },
          distance_km: null,
          active_dropboxes: store.dropboxes.filter((d) => d.branch_id === b.id && d.is_active).length,
          total_copies: store.copies.filter((c) => c.branch_id === b.id && c.is_active).length,
          available_copies: store.copies.filter((c) => c.branch_id === b.id && c.is_active && c.status === 'AVAILABLE').length,
        };
      });

      if (normalized.includes('b.is_active = $')) {
        rows = rows.filter((b) => b.is_active === true);
      }

      if (hasGeo) {
        const pStart = normalized.includes('b.is_active = $') ? 1 : 0;
        const userLat = parseFloat(params[pStart]);
        const userLng = parseFloat(params[pStart + 1]);
        const hasRadius = normalized.includes('<= $');
        const radiusKm = hasRadius ? parseFloat(params[pStart + 2]) : null;

        rows = rows
          .map((b) => {
            const dist = b.lat !== null && b.lng !== null
              ? calculateHaversineDistance(userLat, userLng, b.lat, b.lng)
              : null;
            return {
              ...b,
              distance_km: dist !== null ? dist.toFixed(2) : null,
            };
          })
          .filter((b) => !hasRadius || (b.distance_km !== null && parseFloat(b.distance_km) <= radiusKm))
          .sort((a, b) => {
            if (a.distance_km === null) return 1;
            if (b.distance_km === null) return -1;
            return parseFloat(a.distance_km) - parseFloat(b.distance_km);
          });
      }

      if (isCount) {
        return { rowCount: 1, rows: [{ total: rows.length }] };
      }
      return { rowCount: rows.length, rows };
    }

    if (normalized.includes('FROM book WHERE is_active = TRUE')) {
      return {
        rowCount: 1,
        rows: [{
          total_books: store.books.length,
          total_copies: store.copies.length,
          available_copies: store.copies.filter((c) => c.status === 'AVAILABLE').length,
          issued_copies: store.copies.filter((c) => c.status === 'ISSUED').length,
          maintenance_copies: store.copies.filter((c) => c.status === 'MAINTENANCE').length,
          active_issues: store.issues.filter((i) => i.status === 'ACTIVE').length,
          overdue_issues: 0,
          total_active_customers: store.customers.length,
          pending_returns: store.returns.filter((r) => r.status !== 'RETURN_COMPLETED').length,
          active_dropboxes: store.dropboxes.filter((d) => d.is_active).length,
          active_branches: store.branches.filter((b) => b.is_active).length,
          total_unpaid_fines: '0.00',
          total_revenue_collected: '0.00',
        }],
      };
    }

    return { rowCount: 0, rows: [] };
  }

  let clientCounter = 0;

  return {
    state,
    queryLog,
    async query(sql, params = []) {
      return executeSql(state, sql, params, null);
    },
    async getClient() {
      const ownerId = `tx-${++clientCounter}`;
      let txStore = null;
      let inTx = false;
      const snapshotVersions = new Map();

      function mergeTxChanges(targetState, txData) {
        const tables = ['users', 'customers', 'librarians', 'addresses', 'branches', 'dropboxes', 'books', 'copies', 'issues', 'returns', 'fines', 'payments'];
        for (const table of tables) {
          const baseList = snapshotVersions.get(table) || [];
          const baseById = new Map(baseList.map((r) => [r.id, JSON.stringify(r)]));
          for (const row of txData[table]) {
            const serialized = JSON.stringify(row);
            const prev = baseById.get(row.id);
            if (!prev) {
              if (!targetState[table].some((r) => r.id === row.id)) {
                targetState[table].push(row);
              }
            } else if (prev !== serialized) {
              const idx = targetState[table].findIndex((r) => r.id === row.id);
              if (idx >= 0) {
                targetState[table][idx] = row;
              }
            }
          }
        }
      }

      return {
        async query(sql, params = []) {
          const cmd = sql.replace(/\s+/g, ' ').trim();
          if (cmd === 'BEGIN') {
            inTx = true;
            txStore = cloneState(state);
            Object.keys(txStore).forEach((t) => snapshotVersions.set(t, txStore[t].map((r) => ({ ...r }))));
            queryLog.push({ sql: 'BEGIN', params: [], ownerId });
            return { rowCount: 0, rows: [] };
          }
          if (cmd === 'COMMIT') {
            queryLog.push({ sql: 'COMMIT', params: [], ownerId });
            if (inTx && txStore) {
              mergeTxChanges(state, txStore);
            }
            inTx = false;
            txStore = null;
            snapshotVersions.clear();
            releaseOwnerLocks(ownerId);
            return { rowCount: 0, rows: [] };
          }
          if (cmd === 'ROLLBACK') {
            queryLog.push({ sql: 'ROLLBACK', params: [], ownerId });
            inTx = false;
            txStore = null;
            snapshotVersions.clear();
            releaseOwnerLocks(ownerId);
            return { rowCount: 0, rows: [] };
          }

          if (inTx && txStore) {
            if (cmd.includes('FOR UPDATE')) {
              const lockedRes = await executeSql(state, sql, params, ownerId);
              txStore = cloneState(state);
              Object.keys(txStore).forEach((t) => snapshotVersions.set(t, txStore[t].map((r) => ({ ...r }))));
              return lockedRes;
            }
            return executeSql(txStore, sql, params, ownerId);
          }

          return executeSql(state, sql, params, ownerId);
        },
        release() {
          releaseOwnerLocks(ownerId);
        },
      };
    },
    pool: {
      end: async () => true,
    },
  };
}

module.exports = {
  setupTestEnv,
  signTestToken,
  extractCookieHeader,
  createStatefulMockDb,
};
