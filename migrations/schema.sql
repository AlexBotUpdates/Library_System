BEGIN;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('CUSTOMER','LIBRARIAN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE copy_status AS ENUM (
    'AVAILABLE','ISSUED','RESERVED','MAINTENANCE','DECOMMISSIONED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE issue_status AS ENUM (
    'ACTIVE','RETURNED','OVERDUE','CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE delivery_status AS ENUM (
    'PENDING','PREPARING','DISPATCHED','IN_TRANSIT','DELIVERED','CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE return_status AS ENUM (
    'RETURN_REQUESTED','DROPBOX_SELECTED','AWAITING_DEPOSIT',
    'IN_DROPBOX','COLLECTED','RECEIVED_AT_BRANCH','RETURN_COMPLETED','CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE fine_status AS ENUM ('UNPAID','PAID','WAIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('PENDING','COMPLETED','FAILED','REFUNDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('CASH','UPI','CARD','SIMULATED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS address (
  id          SERIAL        PRIMARY KEY,
  street      TEXT          NOT NULL,
  city        VARCHAR(100)  NOT NULL,
  state       VARCHAR(100)  NOT NULL,
  postal_code VARCHAR(20)   NOT NULL,
  country     VARCHAR(100)  NOT NULL DEFAULT 'India',
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_user (
  id            SERIAL        PRIMARY KEY,
  email         VARCHAR(255)  NOT NULL,
  password_hash TEXT          NOT NULL,
  role          user_role     NOT NULL,
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_app_user_email UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS idx_app_user_email ON app_user (email);
CREATE INDEX IF NOT EXISTS idx_app_user_role  ON app_user (role);

CREATE TABLE IF NOT EXISTS customer (
  id          SERIAL        PRIMARY KEY,
  user_id     INT           NOT NULL,
  full_name   VARCHAR(200)  NOT NULL,
  phone       VARCHAR(20),
  address_id  INT,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_customer_user    FOREIGN KEY (user_id)    REFERENCES app_user (id),
  CONSTRAINT fk_customer_address FOREIGN KEY (address_id) REFERENCES address (id),
  CONSTRAINT uq_customer_user    UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_user_id ON customer (user_id);

CREATE TABLE IF NOT EXISTS library_branch (
  id          SERIAL          PRIMARY KEY,
  name        VARCHAR(200)    NOT NULL,
  address_id  INT             NOT NULL,
  phone       VARCHAR(20),
  email       VARCHAR(255),
  lat         DECIMAL(10, 8),
  lng         DECIMAL(11, 8),
  is_active   BOOLEAN         NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_branch_address FOREIGN KEY (address_id) REFERENCES address (id),
  CONSTRAINT chk_branch_lat    CHECK (lat IS NULL OR (lat BETWEEN -90  AND 90)),
  CONSTRAINT chk_branch_lng    CHECK (lng IS NULL OR (lng BETWEEN -180 AND 180))
);

CREATE TABLE IF NOT EXISTS librarian (
  id            SERIAL        PRIMARY KEY,
  user_id       INT           NOT NULL,
  full_name     VARCHAR(200)  NOT NULL,
  employee_code VARCHAR(50)   NOT NULL,
  branch_id     INT,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_librarian_user   FOREIGN KEY (user_id)   REFERENCES app_user (id),
  CONSTRAINT fk_librarian_branch FOREIGN KEY (branch_id) REFERENCES library_branch (id),
  CONSTRAINT uq_librarian_user   UNIQUE (user_id),
  CONSTRAINT uq_librarian_code   UNIQUE (employee_code)
);

CREATE INDEX IF NOT EXISTS idx_librarian_user_id ON librarian (user_id);

CREATE TABLE IF NOT EXISTS dropbox (
  id          SERIAL          PRIMARY KEY,
  branch_id   INT             NOT NULL,
  label       VARCHAR(100)    NOT NULL,
  lat         DECIMAL(10, 8),
  lng         DECIMAL(11, 8),
  is_active   BOOLEAN         NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_dropbox_branch FOREIGN KEY (branch_id) REFERENCES library_branch (id),
  CONSTRAINT chk_dropbox_lat   CHECK (lat IS NULL OR (lat BETWEEN -90  AND 90)),
  CONSTRAINT chk_dropbox_lng   CHECK (lng IS NULL OR (lng BETWEEN -180 AND 180))
);

CREATE INDEX IF NOT EXISTS idx_dropbox_branch_id ON dropbox (branch_id);

CREATE TABLE IF NOT EXISTS book (
  id           SERIAL        PRIMARY KEY,
  isbn         VARCHAR(20),
  title        VARCHAR(500)  NOT NULL,
  language     VARCHAR(60)   NOT NULL DEFAULT 'English',
  publisher    VARCHAR(200),
  publish_year SMALLINT,
  description  TEXT,
  cover_url    TEXT,
  is_active    BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_book_isbn  UNIQUE (isbn),
  CONSTRAINT chk_book_year CHECK (publish_year IS NULL OR publish_year BETWEEN 1000 AND 2100)
);

CREATE INDEX IF NOT EXISTS idx_book_title    ON book USING gin(to_tsvector('english', title));
CREATE INDEX IF NOT EXISTS idx_book_language ON book (language);
CREATE INDEX IF NOT EXISTS idx_book_active   ON book (is_active);

CREATE TABLE IF NOT EXISTS author (
  id         SERIAL        PRIMARY KEY,
  name       VARCHAR(300)  NOT NULL,
  created_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_author_name UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS book_author (
  book_id   INT NOT NULL,
  author_id INT NOT NULL,
  PRIMARY KEY (book_id, author_id),
  CONSTRAINT fk_ba_book   FOREIGN KEY (book_id)   REFERENCES book   (id),
  CONSTRAINT fk_ba_author FOREIGN KEY (author_id) REFERENCES author (id)
);

CREATE INDEX IF NOT EXISTS idx_book_author_author_id ON book_author (author_id);

CREATE TABLE IF NOT EXISTS category (
  id         SERIAL        PRIMARY KEY,
  name       VARCHAR(100)  NOT NULL,
  CONSTRAINT uq_category_name UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS book_category (
  book_id     INT NOT NULL,
  category_id INT NOT NULL,
  PRIMARY KEY (book_id, category_id),
  CONSTRAINT fk_bc_book     FOREIGN KEY (book_id)     REFERENCES book     (id),
  CONSTRAINT fk_bc_category FOREIGN KEY (category_id) REFERENCES category (id)
);

CREATE INDEX IF NOT EXISTS idx_book_category_category_id ON book_category (category_id);

CREATE TABLE IF NOT EXISTS book_copy (
  id          SERIAL        PRIMARY KEY,
  book_id     INT           NOT NULL,
  branch_id   INT           NOT NULL,
  barcode     VARCHAR(100)  NOT NULL,
  condition   VARCHAR(50)   NOT NULL DEFAULT 'GOOD',
  status      copy_status   NOT NULL DEFAULT 'AVAILABLE',
  is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_copy_book   FOREIGN KEY (book_id)   REFERENCES book           (id),
  CONSTRAINT fk_copy_branch FOREIGN KEY (branch_id) REFERENCES library_branch (id),
  CONSTRAINT uq_copy_barcode UNIQUE (barcode),
  CONSTRAINT chk_copy_condition CHECK (condition IN ('NEW','GOOD','FAIR','POOR','DAMAGED'))
);

CREATE INDEX IF NOT EXISTS idx_book_copy_book_id   ON book_copy (book_id);
CREATE INDEX IF NOT EXISTS idx_book_copy_branch_id ON book_copy (branch_id);
CREATE INDEX IF NOT EXISTS idx_book_copy_status    ON book_copy (status);

CREATE TABLE IF NOT EXISTS issue (
  id          SERIAL        PRIMARY KEY,
  customer_id INT           NOT NULL,
  copy_id     INT           NOT NULL,
  branch_id   INT           NOT NULL,
  issued_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  due_at      TIMESTAMPTZ   NOT NULL,
  returned_at TIMESTAMPTZ,
  status      issue_status  NOT NULL DEFAULT 'ACTIVE',
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_issue_customer FOREIGN KEY (customer_id) REFERENCES customer      (id),
  CONSTRAINT fk_issue_copy     FOREIGN KEY (copy_id)     REFERENCES book_copy      (id),
  CONSTRAINT fk_issue_branch   FOREIGN KEY (branch_id)   REFERENCES library_branch (id),
  CONSTRAINT chk_issue_due     CHECK (due_at > issued_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS uix_issue_copy_active
  ON issue (copy_id)
  WHERE status IN ('ACTIVE','OVERDUE');

CREATE INDEX IF NOT EXISTS idx_issue_customer_id ON issue (customer_id);
CREATE INDEX IF NOT EXISTS idx_issue_copy_id     ON issue (copy_id);
CREATE INDEX IF NOT EXISTS idx_issue_status      ON issue (status);
CREATE INDEX IF NOT EXISTS idx_issue_due_at      ON issue (due_at);

CREATE TABLE IF NOT EXISTS delivery (
  id            SERIAL          PRIMARY KEY,
  issue_id      INT             NOT NULL,
  branch_id     INT             NOT NULL,
  status        delivery_status NOT NULL DEFAULT 'PENDING',
  notes         TEXT,
  estimated_at  TIMESTAMPTZ,
  dispatched_at TIMESTAMPTZ,
  delivered_at  TIMESTAMPTZ,
  cancelled_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_delivery_issue  FOREIGN KEY (issue_id)  REFERENCES issue          (id),
  CONSTRAINT fk_delivery_branch FOREIGN KEY (branch_id) REFERENCES library_branch (id)
);

CREATE INDEX IF NOT EXISTS idx_delivery_issue_id ON delivery (issue_id);
CREATE INDEX IF NOT EXISTS idx_delivery_status   ON delivery (status);

CREATE TABLE IF NOT EXISTS return_transaction (
  id               SERIAL        PRIMARY KEY,
  issue_id         INT           NOT NULL,
  dropbox_id       INT,
  return_code_hash TEXT,
  code_expires_at  TIMESTAMPTZ,
  status           return_status NOT NULL DEFAULT 'RETURN_REQUESTED',
  initiated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  deposited_at     TIMESTAMPTZ,
  collected_at     TIMESTAMPTZ,
  received_at      TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  cancelled_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_return_issue   FOREIGN KEY (issue_id)   REFERENCES issue   (id),
  CONSTRAINT fk_return_dropbox FOREIGN KEY (dropbox_id) REFERENCES dropbox (id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uix_return_issue_active
  ON return_transaction (issue_id)
  WHERE status NOT IN ('RETURN_COMPLETED','CANCELLED');

CREATE INDEX IF NOT EXISTS idx_return_issue_id ON return_transaction (issue_id);
CREATE INDEX IF NOT EXISTS idx_return_status   ON return_transaction (status);

CREATE TABLE IF NOT EXISTS fine (
  id          SERIAL        PRIMARY KEY,
  issue_id    INT           NOT NULL,
  customer_id INT           NOT NULL,
  amount      NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  currency    VARCHAR(10)   NOT NULL DEFAULT 'INR',
  reason      TEXT          NOT NULL,
  status      fine_status   NOT NULL DEFAULT 'UNPAID',
  assessed_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_fine_issue    FOREIGN KEY (issue_id)    REFERENCES issue    (id),
  CONSTRAINT fk_fine_customer FOREIGN KEY (customer_id) REFERENCES customer (id)
);

CREATE INDEX IF NOT EXISTS idx_fine_issue_id    ON fine (issue_id);
CREATE INDEX IF NOT EXISTS idx_fine_customer_id ON fine (customer_id);
CREATE INDEX IF NOT EXISTS idx_fine_status      ON fine (status);

CREATE TABLE IF NOT EXISTS payment (
  id          SERIAL          PRIMARY KEY,
  fine_id     INT             NOT NULL,
  customer_id INT             NOT NULL,
  amount      NUMERIC(10,2)   NOT NULL CHECK (amount > 0),
  currency    VARCHAR(10)     NOT NULL DEFAULT 'INR',
  method      payment_method  NOT NULL DEFAULT 'SIMULATED',
  reference   VARCHAR(200),
  status      payment_status  NOT NULL DEFAULT 'PENDING',
  paid_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_payment_fine     FOREIGN KEY (fine_id)     REFERENCES fine     (id),
  CONSTRAINT fk_payment_customer FOREIGN KEY (customer_id) REFERENCES customer (id)
);

CREATE INDEX IF NOT EXISTS idx_payment_fine_id     ON payment (fine_id);
CREATE INDEX IF NOT EXISTS idx_payment_customer_id ON payment (customer_id);
CREATE INDEX IF NOT EXISTS idx_payment_status      ON payment (status);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $body$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'app_user','customer','library_branch','librarian',
    'book','book_copy','issue','delivery','return_transaction','fine','payment'
  ]
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;
       CREATE TRIGGER trg_%I_updated_at
         BEFORE UPDATE ON %I
         FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
      t, t, t, t
    );
  END LOOP;
END;
$body$;

COMMIT;
