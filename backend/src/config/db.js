const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dotenv = require('dotenv');
const { Pool, types } = require('pg');
const { getTodayBangkok, addDaysYmd } = require('../utils/date');

// Load root .env first, then optional backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Prevent node-postgres from shifting DATE (OID 1082) into JS Date with host TZ
types.setTypeParser(1082, (val) => val);
// Parse NUMERIC/DECIMAL (OID 1700) as float
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

const DEMO_DATA_PATH = path.resolve(__dirname, '../../data/demo-loans.json');

let pool = null;

function isPostgresMode() {
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  return Boolean(dbUrl) && process.env.DEMO_MODE !== 'true';
}

function isDemoMode() {
  return !isPostgresMode();
}

function shouldUseSsl(connectionString) {
  return (
    process.env.PGSSLMODE === 'require' ||
    /sslmode=require/i.test(connectionString) ||
    /neon\.tech/i.test(connectionString) ||
    /railway/i.test(connectionString)
  );
}

function getPool() {
  if (!pool) {
    const connectionString = (process.env.DATABASE_URL || '').trim();
    pool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
    });
  }
  return pool;
}

function buildDemoSeedLoans() {
  const today = getTodayBangkok();
  const nowIso = new Date().toISOString();

  const records = [
    {
      borrower_name: 'สมชาย ใจดี',
      phone: '0812345678',
      guarantor_name: 'สมหมาย ใจดี',
      principal: 20000,
      interest: 3000,
      loan_date: addDaysYmd(today, -35),
      due_date: addDaysYmd(today, -5),
      status: 'PENDING',
    },
    {
      borrower_name: 'วิภาวี ศรีสุข',
      phone: '0898765432',
      guarantor_name: 'ประเสริฐ ศรีสุข',
      principal: 15000,
      interest: 2250,
      loan_date: addDaysYmd(today, -32),
      due_date: addDaysYmd(today, -2),
      status: 'PENDING',
    },
    {
      borrower_name: 'กิตติพงษ์ แสงทอง',
      phone: '0623456789',
      guarantor_name: 'นฤมล แสงทอง',
      principal: 10000,
      interest: 1500,
      loan_date: addDaysYmd(today, -30),
      due_date: today,
      status: 'PENDING',
    },
    {
      borrower_name: 'สุนิสา พรมมา',
      phone: '0945678901',
      guarantor_name: 'อภิชาติ พรมมา',
      principal: 8000,
      interest: 1200,
      loan_date: addDaysYmd(today, -15),
      due_date: today,
      status: 'PENDING',
    },
    {
      borrower_name: 'ธนวัฒน์ มั่นคง',
      phone: '0861112233',
      guarantor_name: 'สมศักดิ์ มั่นคง',
      principal: 30000,
      interest: 4500,
      loan_date: addDaysYmd(today, -10),
      due_date: addDaysYmd(today, 20),
      status: 'PENDING',
    },
    {
      borrower_name: 'ณัฐชา บุญมี',
      phone: '0912223344',
      guarantor_name: 'วรรณา บุญมี',
      principal: 12000,
      interest: 1800,
      loan_date: addDaysYmd(today, -5),
      due_date: addDaysYmd(today, 25),
      status: 'PENDING',
    },
    {
      borrower_name: 'ประยุทธ ชัยชนะ',
      phone: '0859998877',
      guarantor_name: 'สุดา ชัยชนะ',
      principal: 25000,
      interest: 3750,
      loan_date: addDaysYmd(today, -40),
      due_date: addDaysYmd(today, -10),
      status: 'PAID',
    },
  ];

  return records.map((item) => ({
    id: crypto.randomUUID(),
    ...item,
    total_amount: Number((item.principal + item.interest).toFixed(2)),
    created_at: nowIso,
    updated_at: nowIso,
  }));
}

function readDemoStore() {
  if (!fs.existsSync(DEMO_DATA_PATH)) {
    const seed = buildDemoSeedLoans();
    writeDemoStore(seed);
    return seed;
  }
  const raw = fs.readFileSync(DEMO_DATA_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function writeDemoStore(loans) {
  const dir = path.dirname(DEMO_DATA_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(DEMO_DATA_PATH, JSON.stringify(loans, null, 2), 'utf8');
}

async function initDb() {
  if (isPostgresMode()) {
    const schemaPath = path.resolve(__dirname, '../../sql/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await getPool().query(schemaSql);
    return;
  }
  readDemoStore();
}

function normalizeRow(row) {
  return {
    id: row.id,
    borrower_name: row.borrower_name,
    phone: String(row.phone),
    guarantor_name: row.guarantor_name,
    principal: Number(row.principal),
    interest: Number(row.interest),
    total_amount: Number(row.total_amount),
    loan_date: String(row.loan_date).slice(0, 10),
    due_date: String(row.due_date).slice(0, 10),
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function findAllLoans() {
  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `SELECT id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
              loan_date, due_date, status, created_at, updated_at
       FROM loans
       ORDER BY due_date ASC, created_at DESC`
    );
    return rows.map(normalizeRow);
  }
  return readDemoStore().map(normalizeRow);
}

async function findLoanById(id) {
  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `SELECT id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
              loan_date, due_date, status, created_at, updated_at
       FROM loans
       WHERE id = $1`,
      [id]
    );
    return rows[0] ? normalizeRow(rows[0]) : null;
  }
  const found = readDemoStore().find((item) => item.id === id);
  return found ? normalizeRow(found) : null;
}

async function insertLoan(payload) {
  const id = crypto.randomUUID();
  const status = payload.status === 'PAID' ? 'PAID' : 'PENDING';
  const totalAmount = Number((payload.principal + payload.interest).toFixed(2));

  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `INSERT INTO loans (
         id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
         loan_date, due_date, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                 loan_date, due_date, status, created_at, updated_at`,
      [
        id,
        payload.borrower_name,
        payload.phone,
        payload.guarantor_name,
        payload.principal,
        payload.interest,
        totalAmount,
        payload.loan_date,
        payload.due_date,
        status,
      ]
    );
    return normalizeRow(rows[0]);
  }

  const nowIso = new Date().toISOString();
  const newLoan = {
    id,
    borrower_name: payload.borrower_name,
    phone: payload.phone,
    guarantor_name: payload.guarantor_name,
    principal: Number(payload.principal),
    interest: Number(payload.interest),
    total_amount: totalAmount,
    loan_date: payload.loan_date,
    due_date: payload.due_date,
    status,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const loans = readDemoStore();
  loans.unshift(newLoan);
  writeDemoStore(loans);
  return normalizeRow(newLoan);
}

async function updateLoan(id, payload) {
  const totalAmount = Number((payload.principal + payload.interest).toFixed(2));
  const status = payload.status === 'PAID' ? 'PAID' : 'PENDING';

  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `UPDATE loans
       SET borrower_name = $2,
           phone = $3,
           guarantor_name = $4,
           principal = $5,
           interest = $6,
           total_amount = $7,
           loan_date = $8,
           due_date = $9,
           status = $10,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                 loan_date, due_date, status, created_at, updated_at`,
      [
        id,
        payload.borrower_name,
        payload.phone,
        payload.guarantor_name,
        payload.principal,
        payload.interest,
        totalAmount,
        payload.loan_date,
        payload.due_date,
        status,
      ]
    );
    return rows[0] ? normalizeRow(rows[0]) : null;
  }

  const loans = readDemoStore();
  const idx = loans.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const updated = {
    ...loans[idx],
    borrower_name: payload.borrower_name,
    phone: payload.phone,
    guarantor_name: payload.guarantor_name,
    principal: Number(payload.principal),
    interest: Number(payload.interest),
    total_amount: totalAmount,
    loan_date: payload.loan_date,
    due_date: payload.due_date,
    status,
    updated_at: new Date().toISOString(),
  };

  loans[idx] = updated;
  writeDemoStore(loans);
  return normalizeRow(updated);
}

async function markLoanPaid(id) {
  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `UPDATE loans
       SET status = 'PAID', updated_at = NOW()
       WHERE id = $1
       RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                 loan_date, due_date, status, created_at, updated_at`,
      [id]
    );
    return rows[0] ? normalizeRow(rows[0]) : null;
  }

  const loans = readDemoStore();
  const idx = loans.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  loans[idx] = {
    ...loans[idx],
    status: 'PAID',
    updated_at: new Date().toISOString(),
  };
  writeDemoStore(loans);
  return normalizeRow(loans[idx]);
}

async function deleteLoan(id) {
  if (isPostgresMode()) {
    const { rowCount } = await getPool().query('DELETE FROM loans WHERE id = $1', [id]);
    return rowCount > 0;
  }

  const loans = readDemoStore();
  const next = loans.filter((item) => item.id !== id);
  if (next.length === loans.length) return false;
  writeDemoStore(next);
  return true;
}

async function findLoansForDailyReminder(todayYmd = getTodayBangkok()) {
  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `SELECT id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
              loan_date, due_date, status, created_at, updated_at
       FROM loans
       WHERE status <> 'PAID' AND due_date <= $1
       ORDER BY due_date ASC, total_amount DESC`,
      [todayYmd]
    );
    return rows.map(normalizeRow);
  }

  return readDemoStore()
    .map(normalizeRow)
    .filter((loan) => loan.status !== 'PAID' && loan.due_date <= todayYmd)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

function resetDemoLoans() {
  if (!isDemoMode()) {
    throw new Error('Demo reset is only allowed when DEMO_MODE is active.');
  }
  const seed = buildDemoSeedLoans();
  writeDemoStore(seed);
  return seed.map(normalizeRow);
}

module.exports = {
  initDb,
  isDemoMode,
  isPostgresMode,
  findAllLoans,
  findLoanById,
  insertLoan,
  updateLoan,
  markLoanPaid,
  deleteLoan,
  findLoansForDailyReminder,
  resetDemoLoans,
};
