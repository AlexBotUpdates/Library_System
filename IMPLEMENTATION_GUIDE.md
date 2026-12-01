MASTER IMPLEMENTATION PROMPT
Library Management System — React + Node.js/Express + PostgreSQL/PostGIS

ROLE AND OBJECTIVE
Act as a senior full-stack engineer. Build or complete a Master's-level Library Management System as a web-based application. Implement a consistent frontend, backend REST API, and PostgreSQL database. Work in the existing project if one exists; inspect it first and preserve working functionality.

IMPORTANT PROJECT RULES
1. Inspect the repository, dependencies, environment, schema, and existing features first.
2. If this is an existing project, report what exists and make a phased plan before changing files.
3. Implement in small phases and test each phase.
4. Do not claim tests passed unless actually run. Do not invent deployment URLs, data, measurements, or credentials.
5. Keep secrets in environment variables. Provide .env.example with placeholders.
6. React must never connect directly to PostgreSQL. Architecture: React → REST API → Node.js/Express → PostgreSQL/PostGIS.
7. Use parameterized SQL and server-side validation.
8. Keep naming, migrations, API responses, UI, README, and tests consistent.
9. This is the complete Library Management System, not an unrelated Enterprise RBAC activity.
10. For features requiring real hardware/services (smart dropbox, courier, payment gateway), provide a clearly labelled simulated/manual workflow unless real integration credentials/hardware exist.

TECH STACK
- Frontend: React, JavaScript or TypeScript consistent with the existing repository, React Router, responsive UI.
- Backend: Node.js + Express.
- Database: PostgreSQL.
- Geospatial: PostGIS where configured.
- Authentication: preserve existing secure implementation; otherwise use hashed passwords and secure session/JWT handling.
- Testing: use existing framework where possible; add relevant API/database/frontend tests.
- Provide migrations or repeatable SQL setup, seed script, .env.example, README, and npm scripts.

ROLES
1. CUSTOMER
2. LIBRARIAN

Customers may only access their own profile, issues, returns, fines, and payment history. Librarians can perform authorized operational management. Do not add ADMIN unless the project specification requires it. Enforce permissions in the backend, not just by hiding UI buttons.

FUNCTIONAL REQUIREMENTS

A. Authentication and profiles
- Customer registration with name, email/login ID, phone, password, and address as appropriate.
- Validate inputs and enforce unique login/email.
- Hash passwords; login/logout and secure session/token handling.
- Role-appropriate dashboards and profile view/update.
- Prevent customers from viewing or editing other customers' private records.
- Librarian accounts should be created through a controlled seed or approved librarian-creation flow, not open public self-registration.

B. Books, languages/editions, and copies
- Search and browse books; filter by title, author, language, category/genre, and supported fields.
- Book details page with metadata available in the schema.
- Separate logical book/edition data from individual physical BOOK_COPY records.
- Track each copy independently, including branch and operational status.
- Derive availability from copy-level records and active issues/holds, not a single authoritative BOOK status.
- Do not use manually maintained available/total copy counters as the source of truth.
- Librarian can add/update/deactivate books and manage copies. Preserve historical references rather than deleting referenced records.
- Handle multiple copies and languages/editions correctly.

C. Branches and location
- Maintain library branches with name, address, contact information, and coordinates where available.
- Customer may enter an address during registration.
- Offer browser geolocation after login to find nearby branches/dropboxes; the app must still work if permission is denied.
- Handle unavailable location, invalid coordinates, and no nearby results.
- Use PostGIS distance queries when configured; otherwise document any fallback.
- Provide map/list results and do not expose a customer's precise location to other customers.

D. Borrowing/issues
- Customer can request/borrow a book subject to the project's workflow.
- Check copy availability on the server during allocation.
- Allocate a suitable copy and record customer, copy, issue timestamp, due date, status, and relevant branch.
- Customer can see only their own current and historical issues.
- Librarian can view and perform authorized issue operations.
- Reject requests safely when no copy is available.
- Use database transactions and row-level locking when allocating copies.
- Enforce the invariant that one physical BOOK_COPY cannot have more than one active issue at a time, including a suitable database constraint/index where possible.
- Never rely only on frontend availability checks.

E. Delivery tracking
- If delivery is in scope, create delivery records related to issue/request and branch.
- Track relevant statuses such as pending, preparing, dispatched, in transit, delivered, cancelled.
- Show customer progress and librarian operational details.
- Store estimated/actual timestamps only when available; do not fabricate tracking.
- If there is no courier integration, make status updates a clearly labelled manual/simulated workflow.

F. Returns and dropboxes
- Customer can initiate return for an eligible issue.
- Show nearby dropboxes and available location information.
- Customer selects a dropbox and receives a temporary return code/token.
- Without physical hardware, implement a clearly labelled simulated verification or librarian-confirmed deposit.
- On verified deposit, immediately set status to IN_DROPBOX and persist deposited_at.
- The customer's fine clock stops at verified deposited_at, not when staff later collect the book.
- Track milestones separately as appropriate: initiated_at, deposited_at, collected_at, received_at, completed_at.
- Suggested states: RETURN_REQUESTED, DROPBOX_SELECTED, AWAITING_DEPOSIT, IN_DROPBOX, COLLECTED, RECEIVED_AT_BRANCH, RETURN_COMPLETED, CANCELLED.
- Do not mark the physical copy available until the defined inspection/processing step is complete.
- Prevent unauthorized/repeated return-code use; expire tokens and hash stored secrets where appropriate.

G. Fines and payments
- Calculate late fines using due date, configured daily rate, and policy-defined fine-stop timestamp.
- For verified dropbox deposits, stop accrual at deposited_at.
- Keep fines separate from payment transactions.
- Track amount, currency, reason, assessment time, status, and related issue/return.
- Track payment amount, timestamp, method, reference, and status where applicable.
- Use PostgreSQL NUMERIC/DECIMAL for money, never floating point.
- Without a real payment gateway, label payment as simulated/manual; do not claim real payments occurred.
- Customers see only their own records; librarians access authorized operational records.

H. Librarian management
- Dashboard summaries based on real database records.
- Manage customers, books, physical copies, branches, dropboxes, issues, returns, delivery status, fines, and payment records according to permissions.
- Basic reports: inventory/availability, active and overdue issues, return status, fines/payments, and branch counts where supported.
- Do not hardcode report numbers.

I. Frontend pages and UX
Responsive, accessible UI with loading, empty, validation, and error states; confirm destructive actions.
Customer pages: login, registration, dashboard, profile, catalogue/search, book details/availability, my issues/due dates, delivery tracking, return/dropbox workflow, fines/payment history, branches/nearby locations.
Librarian pages: dashboard, customers, books, copies, issues, return processing, deliveries, branches, dropboxes, fines/payments, reports.
Use route guards for navigation but always enforce authorization on the backend. Label simulated or unavailable integrations honestly.

DATABASE DESIGN
Inspect existing schema before changing it. Adapt existing authentication tables rather than duplicating them. Use a normalized design appropriate to the project. Candidate entities:
- APP_USER (identity/authentication)
- CUSTOMER
- LIBRARIAN (if separate profile is useful)
- ADDRESS
- LIBRARY_BRANCH
- BOOK
- AUTHOR and BOOK_AUTHOR (if multiple authors are supported)
- CATEGORY and BOOK_CATEGORY (if multiple categories are supported)
- LANGUAGE or edition/language fields
- BOOK_COPY
- ISSUE
- DELIVERY
- DROPBOX
- RETURN_TRANSACTION
- FINE
- PAYMENT

Not every optional table is mandatory. Avoid unnecessary duplication and document schema decisions.

Schema expectations:
- Primary/foreign keys and appropriate NOT NULL, UNIQUE, CHECK constraints.
- Index foreign keys and commonly searched fields where appropriate.
- Use NUMERIC/DECIMAL for money and TIMESTAMPTZ for timestamps where appropriate.
- Use a consistent timezone strategy and created_at/updated_at where useful.
- Preserve transaction history; prefer deactivation over deleting referenced records.
- Provide repeatable migrations/setup and deterministic development seed data.
- Use fictional seed records only.
- If seed users are created, document development-only credentials in README and never use them in production.

SECURITY
- Hash passwords and never log passwords/tokens.
- Keep secrets in environment variables.
- Validate inputs on the server and use parameterized SQL.
- Protect every restricted API route with authentication and role/activity authorization.
- Deny access by default and return appropriate status codes (400, 401, 403, 404, 409, 422, 500).
- Configure CORS for the expected frontend origin.
- Add basic login rate limiting where compatible.
- Do not leak stack traces, password hashes, tokens, or unnecessary private data.
- Derive customer identity from the authenticated user rather than trusting client-supplied customer IDs.
- Make allocation, return processing, and financial operations transactionally safe.
- Do not claim compliance certifications without evidence.

POSSIBLE REST API GROUPS
Adapt to existing route names rather than creating duplicates:
- /api/auth: register, login, logout, current user
- /api/profile: view/update own profile
- /api/books: list/search/detail
- /api/book-copies: availability and librarian management
- /api/issues: request/issue, own history, librarian management
- /api/branches: list/nearby
- /api/dropboxes: list/nearby
- /api/deliveries: customer tracking and librarian updates
- /api/returns: initiate, select dropbox, verify deposit, collect/receive/complete
- /api/fines: own fines and authorized librarian operations
- /api/payments: own history and authorized operations
- /api/reports: librarian-only reports
Use pagination/filtering for lists. Document implemented endpoints and role access.

TESTING
Use the existing test framework where possible. Include tests for:
1. Customer login success.
2. Librarian login success.
3. Invalid credentials.
4. Customer blocked from librarian-only API.
5. Customer blocked from another customer's records.
6. Book search/details.
7. Availability reflects physical copies.
8. Borrow succeeds when a copy is available.
9. Borrow rejected when none is available.
10. Concurrent requests cannot allocate the same copy twice.
11. Verified deposit records deposited_at and changes status.
12. Fine accrual stops at verified deposit time.
13. Invalid/expired return code is rejected if implemented.
14. Invalid input is rejected.
15. Librarian management/report endpoint works.
Use a safe test database/fixtures. Do not run destructive tests against real data. Report actual test commands and pass/fail results. For concurrency, report actual request count, available copies, successful/rejected allocations, duplicate active allocations, response times, and environment. Never fabricate measurements.

DOCUMENTATION AND SUBMISSION
Create/update:
- README.md: overview, features, architecture, requirements, environment, DB setup/migrations, seed steps, run commands, tests, development-only test credentials, limitations, and use-case walkthrough.
- .env.example with placeholders only.
- migrations/schema and seed scripts.
- API endpoint/role documentation.
- Test cases with expected outcomes and actual results.
- Complete source ZIP excluding node_modules, real .env files, secrets, logs, and unnecessary build artifacts; include source, migrations, seed files, README, tests, and lockfiles.
- If deployment is requested and hosting credentials are available, deploy and provide a verified URL. Never invent a live link.
- Include Windows/PowerShell setup instructions where useful.

IMPLEMENTATION PHASES
Phase 0: Inspect repository and report state; no edits yet.
Phase 1: Plan changes and verify schema/API/UI compatibility.
Phase 2: Database schema, migrations, seed data.
Phase 3: Authentication, roles, profiles, authorization.
Phase 4: Books, editions/languages, copies, search, availability.
Phase 5: Borrowing transactions and concurrency.
Phase 6: Branches, addresses, geolocation, nearby lookup.
Phase 7: Delivery tracking.
Phase 8: Returns, dropboxes, deposit verification, lifecycle.
Phase 9: Fines and payments.
Phase 10: Customer frontend.
Phase 11: Librarian frontend.
Phase 12: Integration and automated tests.
Phase 13: Security/performance review.
Phase 14: README, test results, use-case walkthrough, source ZIP.

Do not blindly implement all phases in one pass. Inspect first and proceed phase by phase. If the assignment specifically asks for only the two selected Project Deliverable 4 use cases, implement only those use cases and their necessary UI/API/database dependencies; do not add every optional feature.

FIRST ACTION
Inspect the existing project and report:
- folder structure
- frontend/backend technologies
- database/schema status
- current implemented features
- missing features
- how to run it
- risks to existing work
- recommended next phase

Do not modify files until the inspection report and concise implementation plan are ready.
