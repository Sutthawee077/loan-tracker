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
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loans_status_due_date ON loans (status, due_date);
