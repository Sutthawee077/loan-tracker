CREATE TABLE IF NOT EXISTS loans (
  id UUID PRIMARY KEY,
  borrower_name VARCHAR(150) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  guarantor_name VARCHAR(150) NOT NULL,
  principal DECIMAL(12, 2) NOT NULL CHECK (principal >= 0),
  interest DECIMAL(12, 2) NOT NULL CHECK (interest >= 0),
  total_amount DECIMAL(12, 2) NOT NULL CHECK (total_amount >= 0),
  loan_date DATE NOT NULL,
  due_date DATE NOT NULL,
  installment_count INTEGER NOT NULL DEFAULT 1 CHECK (installment_count >= 1 AND installment_count <= 60),
  note TEXT NOT NULL DEFAULT '',
  principal_paid BOOLEAN NOT NULL DEFAULT FALSE,
  interest_paid BOOLEAN NOT NULL DEFAULT FALSE,
  principal_paid_at TIMESTAMPTZ,
  interest_paid_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS installment_count INTEGER NOT NULL DEFAULT 1;

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT '';

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS principal_paid BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS interest_paid BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS principal_paid_at TIMESTAMPTZ;

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS interest_paid_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS loan_installments (
  id UUID PRIMARY KEY,
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  installment_no INTEGER NOT NULL CHECK (installment_no >= 1),
  due_date DATE NOT NULL,
  amount DECIMAL(12, 2) NOT NULL CHECK (amount >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (loan_id, installment_no)
);

CREATE INDEX IF NOT EXISTS idx_loans_status_due_date ON loans (status, due_date);
CREATE INDEX IF NOT EXISTS idx_loan_installments_loan_id ON loan_installments (loan_id, installment_no);
CREATE INDEX IF NOT EXISTS idx_loan_installments_status_due_date ON loan_installments (status, due_date);

CREATE TABLE IF NOT EXISTS schedule_executions (
  execution_id VARCHAR(120) PRIMARY KEY,
  schedule_name VARCHAR(120) NOT NULL,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webauthn_credentials (
  credential_id TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  counter BIGINT NOT NULL DEFAULT 0,
  transports TEXT NOT NULL DEFAULT '[]',
  device_name VARCHAR(150) NOT NULL DEFAULT 'อุปกรณ์นี้',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS webauthn_challenges (
  id UUID PRIMARY KEY,
  challenge TEXT NOT NULL,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('register', 'authenticate')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
