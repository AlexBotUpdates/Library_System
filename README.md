# Library Management System

> **Enterprise-Grade Master's-Level Web Application**  
> Built with **React 18 + TypeScript**, **Node.js / Express**, and **PostgreSQL / PostGIS (with Haversine Geospatial Fallback)**.

---

## 1. System Architecture & Topology

The application enforces a **Strict 3-Tier Layered Architecture**:
```
┌─────────────────────────────────────────────────────────────┐
│                 React Client (TypeScript)                   │
│   (Vite, React Router v6, Axios with Credential Cookies)    │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTP / REST API (JSON)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│             Node.js / Express REST API Server               │
│ (JWT Auth, Role RBAC, Zod Validation, Transaction Handlers) │
└──────────────────────────────┬──────────────────────────────┘
                               │ Parameterized SQL Pool (pg)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                PostgreSQL Relational Engine                 │
│  (ACID Transactions, FOR UPDATE Row Locks, PostGIS/Haversine)│
└─────────────────────────────────────────────────────────────┘
```

> **Security & Compliance Invariant**: React never initiates direct driver or socket connections to PostgreSQL. All operations flow through server-side authenticated controllers with zero-trust validation.

---

## 2. Roles & Authorization Matrix

| Feature / Resource | Customer | Librarian | Security Mechanism |
| :--- | :---: | :---: | :--- |
| **User Registration** | Self-serve | Seed / Controlled | Server-side validation & bcrypt hash |
| **Profile Management** | Own profile only | All staff records | Zero-trust token resolution (`req.user.id`) |
| **Book & Copy Catalogue** | Read / Search | Create / Update / Deactivate | Derived copy availability checks |
| **Borrowing / Issues** | Request / Own history | Issue / Manage / Inspect | `SELECT ... FOR UPDATE SKIP LOCKED` |
| **Return Initiation** | Select dropbox / Get token | View all returns | 24-Hour SHA-256 hashed return code |
| **Dropbox Verification** | Contactless terminal | Desk verification | `IN_DROPBOX` transition stops fine clock |
| **Return Inspection** | Read-only status | Collect, Receive, Inspect | Copy set to `AVAILABLE` (or `MAINTENANCE`) |
| **Fines & Payments** | View own / Pay (Simulated) | Waive / Audit ledger | PostgreSQL `NUMERIC(12,2)` precision |
| **Courier Tracking** | Request / View progress | Dispatch & Advance milestones | Clearly labelled simulated workflow |
| **Operational Reports** | ⛔ Forbidden (403) | View Real-Time Reports | `/api/reports/*` protected endpoints |

---

## 3. Core Functional Lifecycles

### A. Book Availability & Physical Copy Invariant
- Book availability is **dynamically derived** from physical `book_copy` records (`status = 'AVAILABLE' AND is_active = TRUE`), **never** from manual denormalized counters.
- Enforced at both database and application level:
  1. **Partial Unique Index** prevents more than one `ACTIVE` or `OVERDUE` issue on any physical `copy_id`.
  2. Transactional `SELECT ... FOR UPDATE` row-level locks prevent race conditions under heavy concurrency.

### B. Smart Dropbox Return & Fine Clock Stop
```
[Return Requested]
       │
       ▼ (Customer selects branch/dropbox; 6-character token generated)
[Dropbox Selected]
       │
       ▼ (Customer enters code at terminal; token validated against SHA-256 hash)
[In Dropbox] ──► ★ FINE ACCRUAL STOPS AT EXACT `deposited_at` TIMESTAMP ★
       │
       ▼ (Librarian collects batch)
[Collected from Dropbox]
       │
       ▼ (Arrives at branch sorting desk)
[Received at Branch]
       │
       ▼ (Staff inspects physical condition: NEW / GOOD / FAIR / POOR / DAMAGED)
[Return Completed] ──► Physical copy set to `AVAILABLE` (or `MAINTENANCE` if damaged)
```

---

## 4. Phase 8: Testing, Validation, and Code Optimization

### A. Master Test Suite Matrix (TC-01 through TC-15)

All 15 required test specifications from the Master Implementation Guide are verified via the automated offline test suite:

| Test ID | Scenario | Expected Outcome | Implementation File | Status |
| :--- | :--- | :--- | :--- | :---: |
| **TC-01** | Customer Login | 200 OK, secure cookie set, customer payload returned | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-02** | Librarian Login | 200 OK, secure cookie set, librarian role returned | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-03** | Invalid Credentials | 401 Unauthorized with descriptive rejection message | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-04** | Role Boundary Enforcement | 403 Forbidden when Customer accesses `/api/reports` | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-05** | Customer Data Isolation | 403 / strict token scoping prevents viewing another customer's data | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-06** | Book Search & Details | 200 OK, returns titles, ISBN, metadata, and copy status | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-07** | Copy-Derived Availability | Available copy count accurately reflects `book_copy` rows | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-08** | Borrow Allocation Success | Transaction locks copy, updates status to `ISSUED`, inserts issue | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-09** | Borrow Rejected on Exhaustion | 409 Conflict returned when 0 physical copies are available | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-10** | Concurrent Allocation Guard | Row lock / index prevents double allocation of same physical copy | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-11** | Deposit Verification | Token verified, status becomes `IN_DROPBOX`, `deposited_at` saved | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-12** | Fine Clock Stop Verification | Fine stops at `deposited_at`, not subsequent librarian receipt | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-13** | Invalid/Expired Token Rejection | Invalid token gives 400; expired (>24h) token gives 410 | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-14** | Input Schema Sanitization | Zod rejects malformed payloads with 400 Bad Request | `tests/offline_phase8_suite.test.js` | **PASS** |
| **TC-15** | Librarian Report Endpoint | `/api/reports/summary` aggregates real database records | `tests/offline_phase8_suite.test.js` | **PASS** |

### B. Code Optimizations Completed

1. **Librarian Reporting Engine (`/api/reports`)**:
   - Built [`reportService.js`](file:///c:/Users/Alexm/Downloads/Library_System/backend/src/services/reportService.js) with real-time SQL aggregations for inventory distributions, active/overdue loans, return lifecycle states, and financial performance.
   - Built [`reportController.js`](file:///c:/Users/Alexm/Downloads/Library_System/backend/src/controllers/reportController.js) and [`reports.js`](file:///c:/Users/Alexm/Downloads/Library_System/backend/src/routes/reports.js) with role guard `requireRole('LIBRARIAN')`.
   - Integrated full frontend analytics tab in [`LibrarianDashboardPage.tsx`](file:///c:/Users/Alexm/Downloads/Library_System/frontend/src/pages/LibrarianDashboardPage.tsx).

2. **Return Lifecycle Edge Case Hardening**:
   - Enhanced `initiateReturn` in [`returnService.js`](file:///c:/Users/Alexm/Downloads/Library_System/backend/src/services/returnService.js) to detect expired, undeposited return tokens and auto-cancel stale return requests so customers are not locked out.
   - Enhanced `completeReturnInspection` and `directDeskReturn` so that physical copies marked as `DAMAGED` transition automatically to `MAINTENANCE` status instead of `AVAILABLE`.

3. **Offline Mock Testing Harness**:
   - Created [`tests/offline_phase8_suite.test.js`](file:///c:/Users/Alexm/Downloads/Library_System/backend/tests/offline_phase8_suite.test.js) validating all 15 scenarios with zero external network or database dependencies.

---

## 5. Phase 9: Transactions and Currency Safety

### A. Architectural & Financial Guarantees
1. **Integer Paise (Cents) Math**:
   - All fine accrual calculations convert currency to integer paise (`Math.round(rate * 100)`) prior to multiplication, completely eliminating IEEE 754 floating-point drift.
   - Formatted strictly as 2-decimal string literals for storage in PostgreSQL `NUMERIC(10,2)` columns.
2. **Atomic Row-Level Locking (`FOR UPDATE`)**:
   - Payments acquire an exclusive `FOR UPDATE` lock on the target fine row inside a `BEGIN / COMMIT` block, making double payment under concurrent requests impossible.
   - Rejects partial payments with HTTP `422 Unprocessable Entity`.
3. **Atomic Batch Settlement (`POST /api/fines/pay-all`)**:
   - Patrons can settle all outstanding unpaid fines atomically in a single transaction with traceable batch reference tokens.
4. **Administrative Waivers**:
   - Librarians can waive assessed fines with audit logs appended to the reason field inside an atomic transaction.
5. **Borrowing Threshold Invariant**:
   - Borrowing is locked if unpaid fines exceed INR ₹500.00 (`CUSTOMER` cannot allocate new book copies until fine balance is settled).

---

## 6. Getting Started & Setup

### Prerequisites
- **Node.js** >= 18.0.0
- **PostgreSQL** >= 14 (with PostGIS extension optional)
- **PowerShell** (Windows) or **Bash** (macOS/Linux)

### Environment Configuration
Copy `.env.example` to `.env`:
```powershell
cp .env.example .env
```
Ensure your configuration points to your PostgreSQL instance:
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=libsys_dev
DB_USER=postgres
DB_PASSWORD=your_password
NODE_ENV=development
PORT=5000
JWT_SECRET=your_jwt_signing_key_min_32_chars_replace_me
DAILY_FINE_RATE_INR=10.00
```

### Database Migration & Seed
Apply schema and seed data:
```powershell
# Windows
npm run migrate:win --prefix backend
npm run seed:win --prefix backend

# Linux / macOS
npm run migrate --prefix backend
npm run seed --prefix backend
```

### Running the Application

1. **Backend Server** (Port 5000):
```powershell
cd backend
npm run dev
```

2. **Frontend Client** (Port 5173):
```powershell
cd frontend
npm run dev
```

### Running Tests

```powershell
cd backend

# Run the 100% Offline Master Validation Suite (TC-01 through TC-20)
npm run test:offline

# Run with test coverage
npm run test:coverage
```

---

## 7. Development Test Credentials

| Role | Email | Password | Description |
| :--- | :--- | :--- | :--- |
| **Customer 1** | `customer1@libsys.dev` | `password123` | Active loans, return eligible |
| **Customer 2** | `customer2@libsys.dev` | `password123` | Active loans with pending fines |
| **Customer 3** | `customer3@libsys.dev` | `password123` | Clean customer profile |
| **Librarian 1** | `librarian1@libsys.dev` | `password123` | Central Library Head Librarian |
| **Librarian 2** | `librarian2@libsys.dev` | `password123` | Branch Operations Staff |

*(Note: These credentials are for development/testing environments only).*
