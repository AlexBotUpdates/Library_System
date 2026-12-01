BEGIN;

INSERT INTO address (street, city, state, postal_code, country) VALUES
  ('12 Nehru Nagar, MG Road',    'Bangalore',  'Karnataka',   '560001', 'India'),
  ('45 Rajiv Chowk, Connaught',  'New Delhi',  'Delhi',       '110001', 'India'),
  ('78 Marine Drive',            'Mumbai',      'Maharashtra', '400020', 'India'),
  ('22 Park Street',             'Kolkata',    'West Bengal',  '700016', 'India'),
  ('5 Anna Salai',               'Chennai',    'Tamil Nadu',   '600002', 'India')
ON CONFLICT DO NOTHING;

INSERT INTO library_branch (name, address_id, phone, email, lat, lng) VALUES
  ('Central Library — Bangalore', 1, '+91-80-12345678', 'central@libsys.dev',  12.9716,  77.5946),
  ('North Wing — Delhi',          2, '+91-11-87654321', 'north@libsys.dev',    28.6315,  77.2167)
ON CONFLICT DO NOTHING;

INSERT INTO dropbox (branch_id, label, lat, lng) VALUES
  (1, 'DB-BLR-01 — Main Entrance',  12.9717, 77.5947),
  (1, 'DB-BLR-02 — Parking Bay A',  12.9710, 77.5940),
  (2, 'DB-DEL-01 — Ground Floor',   28.6320, 77.2170)
ON CONFLICT DO NOTHING;

INSERT INTO app_user (email, password_hash, role) VALUES
  ('customer1@libsys.dev',  '$2b$12$WSfxYzvHZAgMONv7evp.F.jcnkAjHumAU0BgiPQ.geLpLu4YkYXDG', 'CUSTOMER'),
  ('customer2@libsys.dev',  '$2b$12$WSfxYzvHZAgMONv7evp.F.jcnkAjHumAU0BgiPQ.geLpLu4YkYXDG', 'CUSTOMER'),
  ('customer3@libsys.dev',  '$2b$12$WSfxYzvHZAgMONv7evp.F.jcnkAjHumAU0BgiPQ.geLpLu4YkYXDG', 'CUSTOMER'),
  ('librarian1@libsys.dev', '$2b$12$WSfxYzvHZAgMONv7evp.F.jcnkAjHumAU0BgiPQ.geLpLu4YkYXDG', 'LIBRARIAN'),
  ('librarian2@libsys.dev', '$2b$12$WSfxYzvHZAgMONv7evp.F.jcnkAjHumAU0BgiPQ.geLpLu4YkYXDG', 'LIBRARIAN')
ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash;

INSERT INTO customer (user_id, full_name, phone, address_id)
SELECT u.id, 'Priya Sharma',  '+91-9800000001', 3
  FROM app_user u WHERE u.email = 'customer1@libsys.dev'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO customer (user_id, full_name, phone, address_id)
SELECT u.id, 'Arjun Mehta',  '+91-9800000002', 4
  FROM app_user u WHERE u.email = 'customer2@libsys.dev'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO customer (user_id, full_name, phone, address_id)
SELECT u.id, 'Kavita Rao',   '+91-9800000003', 5
  FROM app_user u WHERE u.email = 'customer3@libsys.dev'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO librarian (user_id, full_name, employee_code, branch_id)
SELECT u.id, 'Meena Krishnan', 'LIB-001', 1
  FROM app_user u WHERE u.email = 'librarian1@libsys.dev'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO librarian (user_id, full_name, employee_code, branch_id)
SELECT u.id, 'Rajesh Kumar', 'LIB-002', 2
  FROM app_user u WHERE u.email = 'librarian2@libsys.dev'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO author (name) VALUES
  ('Vikram Seth'),
  ('Arundhati Roy'),
  ('R.K. Narayan'),
  ('Amitav Ghosh'),
  ('Salman Rushdie'),
  ('Ruskin Bond')
ON CONFLICT (name) DO NOTHING;

INSERT INTO category (name) VALUES
  ('Fiction'),
  ('Historical Fiction'),
  ('Contemporary Fiction'),
  ('Classic Literature'),
  ('Short Stories'),
  ('Magical Realism')
ON CONFLICT (name) DO NOTHING;

INSERT INTO book (isbn, title, language, publisher, publish_year, description) VALUES
  ('978-0-670-82460-4', 'A Suitable Boy',          'English', 'Viking Press',           1993, 'An epic novel of post-independence India following the search for a suitable husband.'),
  ('978-0-00-654839-0', 'The God of Small Things', 'English', 'IndiaInk',               1997, 'Booker Prize-winning novel set in Kerala exploring forbidden love and caste.'),
  ('978-81-7223-060-3', 'Malgudi Days',             'English', 'Indian Thought Pub.',   1943, 'Classic short stories set in the fictional South Indian town of Malgudi.'),
  ('978-0-670-91958-8', 'The Shadow Lines',         'English', 'Ravi Dayal Publisher',  1988, 'A novel exploring memory, identity, and the arbitrary nature of borders.'),
  ('978-0-224-02823-7', "Midnight's Children",      'English', 'Jonathan Cape',         1981, 'Booker Prize-winner connecting a child born at India independence to the nation itself.'),
  ('978-0-14-302988-5', 'The Room on the Roof',     'English', 'Penguin Books India',   1956, 'Coming-of-age story of an Anglo-Indian orphan in Dehradun.')
ON CONFLICT (isbn) DO NOTHING;

INSERT INTO book_author (book_id, author_id)
SELECT b.id, a.id FROM book b, author a
WHERE (b.isbn = '978-0-670-82460-4' AND a.name = 'Vikram Seth')
   OR (b.isbn = '978-0-00-654839-0' AND a.name = 'Arundhati Roy')
   OR (b.isbn = '978-81-7223-060-3' AND a.name = 'R.K. Narayan')
   OR (b.isbn = '978-0-670-91958-8' AND a.name = 'Amitav Ghosh')
   OR (b.isbn = '978-0-224-02823-7' AND a.name = 'Salman Rushdie')
   OR (b.isbn = '978-0-14-302988-5' AND a.name = 'Ruskin Bond')
ON CONFLICT DO NOTHING;

INSERT INTO book_category (book_id, category_id)
SELECT b.id, c.id FROM book b, category c
WHERE (b.isbn = '978-0-670-82460-4' AND c.name IN ('Fiction','Historical Fiction'))
   OR (b.isbn = '978-0-00-654839-0' AND c.name IN ('Fiction','Contemporary Fiction'))
   OR (b.isbn = '978-81-7223-060-3' AND c.name IN ('Classic Literature','Short Stories'))
   OR (b.isbn = '978-0-670-91958-8' AND c.name IN ('Fiction','Historical Fiction'))
   OR (b.isbn = '978-0-224-02823-7' AND c.name IN ('Fiction','Magical Realism'))
   OR (b.isbn = '978-0-14-302988-5' AND c.name IN ('Fiction','Classic Literature'))
ON CONFLICT DO NOTHING;

INSERT INTO book_copy (book_id, branch_id, barcode, condition, status)
SELECT b.id, 1, 'BC-BLR-' || LPAD(ROW_NUMBER() OVER (ORDER BY b.id)::TEXT, 4, '0') || 'A', 'GOOD', 'AVAILABLE'
  FROM book b
ON CONFLICT (barcode) DO NOTHING;

INSERT INTO book_copy (book_id, branch_id, barcode, condition, status)
SELECT b.id, 2, 'BC-DEL-' || LPAD(ROW_NUMBER() OVER (ORDER BY b.id)::TEXT, 4, '0') || 'A', 'GOOD', 'AVAILABLE'
  FROM book b
ON CONFLICT (barcode) DO NOTHING;

DO $seed$
DECLARE
  v_customer_id INT;
  v_copy_id     INT;
  v_issue_id    INT;
BEGIN
  SELECT c.id INTO v_customer_id FROM customer c
    JOIN app_user u ON u.id = c.user_id WHERE u.email = 'customer1@libsys.dev';

  SELECT bc.id INTO v_copy_id FROM book_copy bc
    JOIN book b ON b.id = bc.book_id
    WHERE b.isbn = '978-0-670-82460-4' AND bc.branch_id = 1
    LIMIT 1;

  IF v_copy_id IS NOT NULL AND v_customer_id IS NOT NULL THEN
    INSERT INTO issue (customer_id, copy_id, branch_id, issued_at, due_at, status)
    VALUES (
      v_customer_id, v_copy_id, 1,
      '2026-10-01 09:00:00+05:30',
      '2026-10-15 09:00:00+05:30',
      'OVERDUE'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_issue_id;

    IF v_issue_id IS NOT NULL THEN
      UPDATE book_copy SET status = 'ISSUED' WHERE id = v_copy_id;

      INSERT INTO fine (issue_id, customer_id, amount, currency, reason, status)
      VALUES (v_issue_id, v_customer_id, 180.00, 'INR', 'Overdue return — 18 days past due date', 'UNPAID');
    END IF;
  END IF;
END $seed$;

COMMIT;
