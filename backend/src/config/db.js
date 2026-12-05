const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const dotenv = require('dotenv');
const { Pool, types } = require('pg');
const {
  getTodayBangkok,
  addDaysYmd,
  addMonthsYmd,
  generateInstallmentSchedule,
} = require('../utils/date');

// Load root .env first, then optional backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Prevent node-postgres from shifting DATE (OID 1082) into JS Date with host TZ
types.setTypeParser(1082, (val) => val);
// Parse NUMERIC/DECIMAL (OID 1700) as float
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

const DEMO_DATA_PATH = path.resolve(__dirname, '../../data/demo-loans.json');
const DEMO_PASSKEYS_PATH = path.resolve(__dirname, '../../data/demo-passkeys.json');
const DEMO_STORE_VERSION = 3;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

let pool = null;
let initDbPromise = null;
const demoClaimedExecutions = new Set();
const demoChallenges = new Map();

function getDatabaseUrl() {
  return (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
}

function isPostgresMode() {
  const dbUrl = getDatabaseUrl();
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
    const connectionString = getDatabaseUrl();
    pool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
      max: Number(process.env.PG_POOL_MAX || 5),
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
    });
  }
  return pool;
}

async function closePool() {
  if (pool) {
    const closing = pool;
    pool = null;
    initDbPromise = null;
    await closing.end().catch(() => {});
  }
}

function makeFixedSchedule({ totalAmount, installmentCount, dueDates, paidThrough = 0, nowIso }) {
  const totalSatang = Math.round(totalAmount * 100);
  const baseSatang = Math.floor(totalSatang / installmentCount);

  return dueDates.map((dueDate, idx) => {
    const installmentNo = idx + 1;
    const satang =
      installmentNo === installmentCount
        ? totalSatang - baseSatang * (installmentCount - 1)
        : baseSatang;
    const isPaid = installmentNo <= paidThrough;
    return {
      id: crypto.randomUUID(),
      installment_no: installmentNo,
      due_date: dueDate,
      amount: Number((satang / 100).toFixed(2)),
      status: isPaid ? 'PAID' : 'PENDING',
      paid_at: isPaid ? nowIso : null,
    };
  });
}

function buildDemoSeedLoans() {
  const today = getTodayBangkok();
  const nowIso = new Date().toISOString();

  // 1. สมชาย ใจดี (6 งวด: งวด 1 ชำระแล้ว, งวด 2 เกินกำหนด 5 วัน)
  const somchaiDue2 = addDaysYmd(today, -5);
  const somchaiDates = [
    addDaysYmd(today, -35),
    somchaiDue2,
    addMonthsYmd(somchaiDue2, 1),
    addMonthsYmd(somchaiDue2, 2),
    addMonthsYmd(somchaiDue2, 3),
    addMonthsYmd(somchaiDue2, 4),
  ];

  // 2. วิภาวี ศรีสุข (จ่ายครั้งเดียว 1 งวด: เกินกำหนด 2 วัน)
  const wipaweeDates = [addDaysYmd(today, -2)];

  // 3. กิตติพงษ์ แสงทอง (6 งวด: งวด 1 ครบกำหนดวันนี้)
  const kittipongDates = [0, 1, 2, 3, 4, 5].map((m) => addMonthsYmd(today, m));

  // 4. สุนิสา พรมมา (3 งวด: งวด 1 ชำระแล้ว, งวด 2 ครบกำหนดวันนี้)
  const sunisaDates = [addDaysYmd(today, -30), today, addMonthsYmd(today, 1)];

  // 5. ธนวัฒน์ มั่นคง (12 งวด: งวด 1-2 ชำระแล้ว, งวด 3 อีก 20 วัน)
  const thanawatDue3 = addDaysYmd(today, 20);
  const thanawatDates = [
    addDaysYmd(today, -40),
    addDaysYmd(today, -10),
    thanawatDue3,
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => addMonthsYmd(thanawatDue3, m)),
  ];

  // 6. ณัฐชา บุญมี (1 งวด: ครบกำหนดพรุ่งนี้ — แจ้งเตือนล่วงหน้า 1 วัน)
  const natchaDates = [addDaysYmd(today, 1)];

  // 7. ประยุทธ ชัยชนะ (3 งวด: ปิดครบทุกงวดแล้ว)
  const prayutDates = [addDaysYmd(today, -70), addDaysYmd(today, -40), addDaysYmd(today, -10)];

  const rawRecords = [
    {
      borrower_name: 'สมชาย ใจดี',
      phone: '0812345678',
      guarantor_name: 'สมหมาย ใจดี',
      principal: 24000,
      interest: 3600,
      loan_date: addDaysYmd(today, -65),
      installment_count: 6,
      note: 'โอนเข้าบัญชี กสิกรไทย xxx-x-x4521-x • สะดวกโอนช่วงเย็นหลัง 17:00 น.',
      dueDates: somchaiDates,
      paidThrough: 1,
    },
    {
      borrower_name: 'วิภาวี ศรีสุข',
      phone: '0898765432',
      guarantor_name: 'ประเสริฐ ศรีสุข',
      principal: 15000,
      interest: 2250,
      loan_date: addDaysYmd(today, -32),
      installment_count: 1,
      note: 'นัดเก็บเงินสดที่หน้าร้านซอย 4 (ติดต่อเบอร์สำรองผ่านผู้ค้ำได้)',
      dueDates: wipaweeDates,
      paidThrough: 0,
    },
    {
      borrower_name: 'กิตติพงษ์ แสงทอง',
      phone: '0623456789',
      guarantor_name: 'นฤมล แสงทอง',
      principal: 18000,
      interest: 2700,
      loan_date: addDaysYmd(today, -30),
      installment_count: 6,
      note: 'โอนพร้อมเพย์ 062-345-6789 ทุกสิ้นเดือน',
      dueDates: kittipongDates,
      paidThrough: 0,
    },
    {
      borrower_name: 'สุนิสา พรมมา',
      phone: '0945678901',
      guarantor_name: 'อภิชาติ พรมมา',
      principal: 9000,
      interest: 1350,
      loan_date: addDaysYmd(today, -60),
      installment_count: 3,
      note: 'แจ้งเตือนทาง LINE ก่อนครบกำหนด 1 วัน',
      dueDates: sunisaDates,
      paidThrough: 1,
    },
    {
      borrower_name: 'ธนวัฒน์ มั่นคง',
      phone: '0861112233',
      guarantor_name: 'สมศักดิ์ มั่นคง',
      principal: 36000,
      interest: 7200,
      loan_date: addDaysYmd(today, -70),
      installment_count: 12,
      note: 'ทำสัญญาเงินกู้พร้อมสำเนาบัตรประชาชนแล้ว เก็บแฟ้ม A2',
      dueDates: thanawatDates,
      paidThrough: 2,
    },
    {
      borrower_name: 'ณัฐชา บุญมี',
      phone: '0912223344',
      guarantor_name: 'วรรณา บุญมี',
      principal: 12000,
      interest: 1800,
      loan_date: addDaysYmd(today, -29),
      installment_count: 1,
      note: '',
      dueDates: natchaDates,
      paidThrough: 0,
    },
    {
      borrower_name: 'ประยุทธ ชัยชนะ',
      phone: '0859998877',
      guarantor_name: 'สุดา ชัยชนะ',
      principal: 15000,
      interest: 2250,
      loan_date: addDaysYmd(today, -100),
      installment_count: 3,
      note: 'ประวัติดี ชำระตรงเวลาทุกงวด',
      dueDates: prayutDates,
      paidThrough: 3,
    },
  ];

  return rawRecords.map((item) => {
    const totalAmount = Number((item.principal + item.interest).toFixed(2));
    const installments = makeFixedSchedule({
      totalAmount,
      installmentCount: item.installment_count,
      dueDates: item.dueDates,
      paidThrough: item.paidThrough,
      nowIso,
    });
    const nextUnpaid = installments.find((inst) => inst.status !== 'PAID');
    const allPaid = !nextUnpaid;

    return {
      id: crypto.randomUUID(),
      borrower_name: item.borrower_name,
      phone: item.phone,
      guarantor_name: item.guarantor_name,
      principal: item.principal,
      interest: item.interest,
      total_amount: totalAmount,
      loan_date: item.loan_date,
      due_date: nextUnpaid ? nextUnpaid.due_date : installments[installments.length - 1].due_date,
      installment_count: item.installment_count,
      note: item.note || '',
      principal_paid: allPaid,
      interest_paid: allPaid,
      principal_paid_at: allPaid ? nowIso : null,
      interest_paid_at: allPaid ? nowIso : null,
      status: allPaid ? 'PAID' : 'PENDING',
      installments,
      created_at: nowIso,
      updated_at: nowIso,
    };
  });
}

function readDemoStore() {
  if (!fs.existsSync(DEMO_DATA_PATH)) {
    const seed = buildDemoSeedLoans();
    writeDemoStore(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DEMO_DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      !Array.isArray(parsed) &&
      parsed.version === DEMO_STORE_VERSION &&
      Array.isArray(parsed.loans)
    ) {
      return parsed.loans;
    }
  } catch {
    // Re-seed if file is unreadable or from legacy schema v1
  }
  const seed = buildDemoSeedLoans();
  writeDemoStore(seed);
  return seed;
}

function writeDemoStore(loans) {
  const dir = path.dirname(DEMO_DATA_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(
    DEMO_DATA_PATH,
    JSON.stringify({ version: DEMO_STORE_VERSION, loans }, null, 2),
    'utf8'
  );
}

async function initDb() {
  if (isPostgresMode()) {
    const schemaPath = path.resolve(__dirname, '../../sql/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await getPool().query(schemaSql);
    await getPool().query(
      `UPDATE loans
       SET principal_paid = TRUE,
           interest_paid = TRUE,
           principal_paid_at = COALESCE(principal_paid_at, updated_at),
           interest_paid_at = COALESCE(interest_paid_at, updated_at)
       WHERE status = 'PAID' AND (principal_paid = FALSE OR interest_paid = FALSE)`
    );

    // Backfill legacy loans that do not yet have installment rows
    const { rows: legacyLoans } = await getPool().query(
      `SELECT l.id, l.total_amount, l.due_date, l.status
       FROM loans l
       WHERE NOT EXISTS (
         SELECT 1 FROM loan_installments li WHERE li.loan_id = l.id
       )`
    );
    for (const loan of legacyLoans) {
      const isPaid = loan.status === 'PAID';
      await getPool().query(
        `INSERT INTO loan_installments (id, loan_id, installment_no, due_date, amount, status, paid_at)
         VALUES ($1, $2, 1, $3, $4, $5, $6)`,
        [
          crypto.randomUUID(),
          loan.id,
          String(loan.due_date).slice(0, 10),
          Number(loan.total_amount),
          isPaid ? 'PAID' : 'PENDING',
          isPaid ? new Date().toISOString() : null,
        ]
      );
    }
    return;
  }
  readDemoStore();
}

async function ensureDbReady() {
  if (!initDbPromise) {
    initDbPromise = initDb().catch((err) => {
      initDbPromise = null;
      throw err;
    });
  }
  return initDbPromise;
}

async function claimScheduleExecution(executionId, scheduleName = 'daily-reminder') {
  if (!executionId) {
    return true;
  }
  if (isPostgresMode()) {
    await ensureDbReady();
    const { rows } = await getPool().query(
      `INSERT INTO schedule_executions (execution_id, schedule_name)
       VALUES ($1, $2)
       ON CONFLICT (execution_id) DO NOTHING
       RETURNING execution_id`,
      [String(executionId), String(scheduleName)]
    );
    return rows.length > 0;
  }
  const key = `${scheduleName}:${executionId}`;
  if (demoClaimedExecutions.has(key)) {
    return false;
  }
  demoClaimedExecutions.add(key);
  return true;
}

function normalizeInstallment(inst) {
  return {
    id: inst.id,
    loan_id: inst.loan_id,
    installment_no: Number(inst.installment_no),
    due_date: String(inst.due_date).slice(0, 10),
    amount: Number(inst.amount),
    status: inst.status === 'PAID' ? 'PAID' : 'PENDING',
    paid_at: inst.paid_at || null,
  };
}

function normalizeRow(row, installmentsInput) {
  const rawInstallments = Array.isArray(installmentsInput)
    ? installmentsInput
    : Array.isArray(row.installments)
      ? row.installments
      : null;

  let installments;
  if (rawInstallments && rawInstallments.length > 0) {
    installments = rawInstallments
      .map((item) => normalizeInstallment({ ...item, loan_id: item.loan_id || row.id }))
      .sort((a, b) => a.installment_no - b.installment_no);
  } else {
    const isPaid = row.status === 'PAID';
    installments = [
      {
        id: crypto.randomUUID(),
        loan_id: row.id,
        installment_no: 1,
        due_date: String(row.due_date).slice(0, 10),
        amount: Number(row.total_amount),
        status: isPaid ? 'PAID' : 'PENDING',
        paid_at: isPaid ? row.updated_at || null : null,
      },
    ];
  }

  const nextUnpaid = installments.find((inst) => inst.status !== 'PAID');
  const effectiveDueDate = nextUnpaid
    ? nextUnpaid.due_date
    : installments[installments.length - 1].due_date;
  const effectiveStatus = nextUnpaid ? 'PENDING' : 'PAID';
  const principalPaid = effectiveStatus === 'PAID' ? true : Boolean(row.principal_paid);
  const interestPaid = effectiveStatus === 'PAID' ? true : Boolean(row.interest_paid);
  const principalPaidAt = principalPaid
    ? row.principal_paid_at || (effectiveStatus === 'PAID' ? row.updated_at || null : null)
    : null;
  const interestPaidAt = interestPaid
    ? row.interest_paid_at || (effectiveStatus === 'PAID' ? row.updated_at || null : null)
    : null;

  return {
    id: row.id,
    borrower_name: row.borrower_name,
    phone: String(row.phone),
    guarantor_name: row.guarantor_name,
    principal: Number(row.principal),
    interest: Number(row.interest),
    total_amount: Number(row.total_amount),
    loan_date: String(row.loan_date).slice(0, 10),
    due_date: effectiveDueDate,
    installment_count: Number(row.installment_count || installments.length),
    note: typeof row.note === 'string' ? row.note : '',
    principal_paid: principalPaid,
    interest_paid: interestPaid,
    principal_paid_at: principalPaidAt,
    interest_paid_at: interestPaidAt,
    status: effectiveStatus,
    installments,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function computeRemainingSplit(loan) {
  const principal = Number(loan.principal || 0);
  const interest = Number(loan.interest || 0);
  const totalAmount = Number(loan.total_amount ?? principal + interest);
  const unpaidInstallments = (loan.installments || []).filter((inst) => inst.status !== 'PAID');
  const unpaidSum = Number(
    unpaidInstallments.reduce((sum, inst) => sum + Number(inst.amount || 0), 0).toFixed(2)
  );
  const remainingAmount =
    loan.status === 'PAID' || (loan.principal_paid && loan.interest_paid)
      ? 0
      : Number(Math.max(0, Math.min(totalAmount, unpaidSum)).toFixed(2));

  if (remainingAmount <= 0) {
    return {
      remainingAmount: 0,
      remainingPrincipal: 0,
      remainingInterest: 0,
    };
  }
  if (loan.principal_paid && !loan.interest_paid) {
    return {
      remainingAmount,
      remainingPrincipal: 0,
      remainingInterest: remainingAmount,
    };
  }
  if (!loan.principal_paid && loan.interest_paid) {
    return {
      remainingAmount,
      remainingPrincipal: remainingAmount,
      remainingInterest: 0,
    };
  }
  if (totalAmount <= 0) {
    return {
      remainingAmount: 0,
      remainingPrincipal: 0,
      remainingInterest: 0,
    };
  }
  const remainingPrincipal = Number(((remainingAmount * principal) / totalAmount).toFixed(2));
  const remainingInterest = Number(Math.max(0, remainingAmount - remainingPrincipal).toFixed(2));
  return {
    remainingAmount,
    remainingPrincipal,
    remainingInterest,
  };
}

function redistributeUnpaidInstallments(installments, targetRemainingAmount) {
  const unpaidIndices = [];
  installments.forEach((inst, idx) => {
    if (inst.status !== 'PAID') {
      unpaidIndices.push(idx);
    }
  });
  if (unpaidIndices.length === 0) {
    return installments.map((inst) => ({ ...inst }));
  }

  const totalSatang = Math.max(0, Math.round(Number(targetRemainingAmount || 0) * 100));
  const count = unpaidIndices.length;
  const baseSatang = Math.floor(totalSatang / count);
  const satangByIndex = new Map();

  unpaidIndices.forEach((origIdx, pos) => {
    const satang = pos === count - 1 ? totalSatang - baseSatang * (count - 1) : baseSatang;
    satangByIndex.set(origIdx, Number((satang / 100).toFixed(2)));
  });

  return installments.map((inst, idx) =>
    satangByIndex.has(idx) ? { ...inst, amount: satangByIndex.get(idx) } : { ...inst }
  );
}

function deriveReopenedFlags(existingLoan) {
  const pAt = existingLoan.principal_paid_at;
  const iAt = existingLoan.interest_paid_at;
  if (pAt && iAt && String(pAt) < String(iAt)) {
    return {
      principal_paid: true,
      interest_paid: false,
      principal_paid_at: pAt,
      interest_paid_at: null,
    };
  }
  if (pAt && iAt && String(iAt) < String(pAt)) {
    return {
      principal_paid: false,
      interest_paid: true,
      principal_paid_at: null,
      interest_paid_at: iAt,
    };
  }
  return {
    principal_paid: false,
    interest_paid: false,
    principal_paid_at: null,
    interest_paid_at: null,
  };
}

function computeSettlementPlan(existingLoan, paymentType = 'BOTH', nowIso = new Date().toISOString()) {
  const mode = String(paymentType || 'BOTH').trim().toUpperCase();
  const normalized = normalizeRow(existingLoan);

  if (normalized.status === 'PAID') {
    return {
      status: 'PAID',
      principal_paid: true,
      interest_paid: true,
      principal_paid_at: normalized.principal_paid_at || nowIso,
      interest_paid_at: normalized.interest_paid_at || nowIso,
      installments: normalized.installments,
      due_date: normalized.installments[normalized.installments.length - 1].due_date,
    };
  }

  const { remainingPrincipal, remainingInterest } = computeRemainingSplit(normalized);

  if (mode === 'BOTH') {
    const nextInstallments = normalized.installments.map((inst) => ({
      ...inst,
      status: 'PAID',
      paid_at: inst.paid_at || nowIso,
    }));
    return {
      status: 'PAID',
      principal_paid: true,
      interest_paid: true,
      principal_paid_at: normalized.principal_paid_at || nowIso,
      interest_paid_at: normalized.interest_paid_at || nowIso,
      installments: nextInstallments,
      due_date: nextInstallments[nextInstallments.length - 1].due_date,
    };
  }

  if (mode === 'PRINCIPAL') {
    const nextPrincipalPaidAt = normalized.principal_paid_at || nowIso;
    const nextInterestPaid = normalized.interest_paid || remainingInterest <= 0;
    const nextInterestPaidAt = nextInterestPaid
      ? normalized.interest_paid_at || nowIso
      : null;

    if (nextInterestPaid) {
      const nextInstallments = normalized.installments.map((inst) => ({
        ...inst,
        status: 'PAID',
        paid_at: inst.paid_at || nowIso,
      }));
      return {
        status: 'PAID',
        principal_paid: true,
        interest_paid: true,
        principal_paid_at: nextPrincipalPaidAt,
        interest_paid_at: nextInterestPaidAt,
        installments: nextInstallments,
        due_date: nextInstallments[nextInstallments.length - 1].due_date,
      };
    }

    const nextInstallments = normalized.principal_paid
      ? normalized.installments.map((inst) => ({ ...inst }))
      : redistributeUnpaidInstallments(normalized.installments, remainingInterest);
    const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');

    return {
      status: nextUnpaid ? 'PENDING' : 'PAID',
      principal_paid: true,
      interest_paid: false,
      principal_paid_at: nextPrincipalPaidAt,
      interest_paid_at: null,
      installments: nextInstallments,
      due_date: nextUnpaid
        ? nextUnpaid.due_date
        : nextInstallments[nextInstallments.length - 1].due_date,
    };
  }

  if (mode === 'INTEREST') {
    const nextInterestPaidAt = normalized.interest_paid_at || nowIso;
    const nextPrincipalPaid = normalized.principal_paid || remainingPrincipal <= 0;
    const nextPrincipalPaidAt = nextPrincipalPaid
      ? normalized.principal_paid_at || nowIso
      : null;

    if (nextPrincipalPaid) {
      const nextInstallments = normalized.installments.map((inst) => ({
        ...inst,
        status: 'PAID',
        paid_at: inst.paid_at || nowIso,
      }));
      return {
        status: 'PAID',
        principal_paid: true,
        interest_paid: true,
        principal_paid_at: nextPrincipalPaidAt,
        interest_paid_at: nextInterestPaidAt,
        installments: nextInstallments,
        due_date: nextInstallments[nextInstallments.length - 1].due_date,
      };
    }

    const nextInstallments = normalized.interest_paid
      ? normalized.installments.map((inst) => ({ ...inst }))
      : redistributeUnpaidInstallments(normalized.installments, remainingPrincipal);
    const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');

    return {
      status: nextUnpaid ? 'PENDING' : 'PAID',
      principal_paid: false,
      interest_paid: true,
      principal_paid_at: null,
      interest_paid_at: nextInterestPaidAt,
      installments: nextInstallments,
      due_date: nextUnpaid
        ? nextUnpaid.due_date
        : nextInstallments[nextInstallments.length - 1].due_date,
    };
  }

  const err = new Error('รูปแบบการปิดยอดไม่ถูกต้อง (ต้องเป็น PRINCIPAL, INTEREST หรือ BOTH)');
  err.status = 400;
  throw err;
}

async function fetchPgInstallmentsMap(client, loanIds) {
  if (!loanIds.length) return new Map();
  const { rows } = await client.query(
    `SELECT id, loan_id, installment_no, due_date, amount, status, paid_at
     FROM loan_installments
     WHERE loan_id = ANY($1::uuid[])
     ORDER BY installment_no ASC`,
    [loanIds]
  );
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.loan_id)) {
      map.set(row.loan_id, []);
    }
    map.get(row.loan_id).push(row);
  }
  return map;
}

async function findAllLoans() {
  if (isPostgresMode()) {
    const p = getPool();
    const { rows } = await p.query(
      `SELECT id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
              loan_date, due_date, installment_count, note,
              principal_paid, interest_paid, principal_paid_at, interest_paid_at,
              status, created_at, updated_at
       FROM loans
       ORDER BY due_date ASC, created_at DESC`
    );
    const instMap = await fetchPgInstallmentsMap(
      p,
      rows.map((r) => r.id)
    );
    return rows.map((row) => normalizeRow(row, instMap.get(row.id)));
  }
  return readDemoStore().map((row) => normalizeRow(row));
}

async function findLoanById(id) {
  if (isPostgresMode()) {
    const p = getPool();
    const { rows } = await p.query(
      `SELECT id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
              loan_date, due_date, installment_count, note,
              principal_paid, interest_paid, principal_paid_at, interest_paid_at,
              status, created_at, updated_at
       FROM loans
       WHERE id = $1`,
      [id]
    );
    if (!rows[0]) return null;
    const instMap = await fetchPgInstallmentsMap(p, [id]);
    return normalizeRow(rows[0], instMap.get(id));
  }
  const found = readDemoStore().find((item) => item.id === id);
  return found ? normalizeRow(found) : null;
}

async function insertLoan(payload) {
  const id = crypto.randomUUID();
  const installmentCount = Math.max(1, Math.min(60, Math.floor(Number(payload.installment_count) || 1)));
  const status = payload.status === 'PAID' ? 'PAID' : 'PENDING';
  const note = typeof payload.note === 'string' ? payload.note.trim() : '';
  const totalAmount = Number((payload.principal + payload.interest).toFixed(2));
  const schedule = generateInstallmentSchedule({
    totalAmount,
    installmentCount,
    firstDueDate: payload.due_date,
    markAllPaid: status === 'PAID',
  }).map((item) => ({
    id: crypto.randomUUID(),
    loan_id: id,
    ...item,
  }));

  const nowIso = new Date().toISOString();
  const isPaidOnCreate = status === 'PAID';

  if (isPostgresMode()) {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO loans (
           id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
           loan_date, due_date, installment_count, note,
           principal_paid, interest_paid, principal_paid_at, interest_paid_at, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                   loan_date, due_date, installment_count, note,
                   principal_paid, interest_paid, principal_paid_at, interest_paid_at,
                   status, created_at, updated_at`,
        [
          id,
          payload.borrower_name,
          payload.phone,
          payload.guarantor_name,
          payload.principal,
          payload.interest,
          totalAmount,
          payload.loan_date,
          schedule[0].due_date,
          installmentCount,
          note,
          isPaidOnCreate,
          isPaidOnCreate,
          isPaidOnCreate ? nowIso : null,
          isPaidOnCreate ? nowIso : null,
          status,
        ]
      );

      for (const inst of schedule) {
        await client.query(
          `INSERT INTO loan_installments (id, loan_id, installment_no, due_date, amount, status, paid_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [inst.id, id, inst.installment_no, inst.due_date, inst.amount, inst.status, inst.paid_at]
        );
      }

      await client.query('COMMIT');
      return normalizeRow(rows[0], schedule);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const newLoan = {
    id,
    borrower_name: payload.borrower_name,
    phone: payload.phone,
    guarantor_name: payload.guarantor_name,
    principal: Number(payload.principal),
    interest: Number(payload.interest),
    total_amount: totalAmount,
    loan_date: payload.loan_date,
    due_date: schedule[0].due_date,
    installment_count: installmentCount,
    note,
    principal_paid: isPaidOnCreate,
    interest_paid: isPaidOnCreate,
    principal_paid_at: isPaidOnCreate ? nowIso : null,
    interest_paid_at: isPaidOnCreate ? nowIso : null,
    status,
    installments: schedule,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const loans = readDemoStore();
  loans.unshift(newLoan);
  writeDemoStore(loans);
  return normalizeRow(newLoan);
}

function buildUpdatedSchedule(existingLoan, payload, totalAmount) {
  const installmentCount = Math.max(
    1,
    Math.min(60, Math.floor(Number(payload.installment_count || existingLoan.installment_count || 1)))
  );
  const existingFirstDue = existingLoan.installments[0]?.due_date || existingLoan.due_date;
  const termsChanged =
    Number(existingLoan.total_amount) !== totalAmount ||
    Number(existingLoan.installment_count) !== installmentCount ||
    existingFirstDue !== payload.due_date;

  let nextInstallments;
  if (!termsChanged) {
    nextInstallments = existingLoan.installments.map((inst) => ({ ...inst }));
  } else {
    nextInstallments = generateInstallmentSchedule({
      totalAmount,
      installmentCount,
      firstDueDate: payload.due_date,
      markAllPaid: payload.status === 'PAID',
    }).map((item) => ({
      id: crypto.randomUUID(),
      loan_id: existingLoan.id,
      ...item,
    }));
  }

  const nowIso = new Date().toISOString();
  let settlementFlags = termsChanged
    ? {
        principal_paid: false,
        interest_paid: false,
        principal_paid_at: null,
        interest_paid_at: null,
      }
    : {
        principal_paid: Boolean(existingLoan.principal_paid),
        interest_paid: Boolean(existingLoan.interest_paid),
        principal_paid_at: existingLoan.principal_paid_at || null,
        interest_paid_at: existingLoan.interest_paid_at || null,
      };

  if (payload.status === 'PAID') {
    nextInstallments = nextInstallments.map((inst) => ({
      ...inst,
      status: 'PAID',
      paid_at: inst.paid_at || nowIso,
    }));
    settlementFlags = {
      principal_paid: true,
      interest_paid: true,
      principal_paid_at: existingLoan.principal_paid_at || nowIso,
      interest_paid_at: existingLoan.interest_paid_at || nowIso,
    };
  } else if (!termsChanged && existingLoan.status === 'PAID' && payload.status === 'PENDING') {
    // Reopening a fully paid loan resets the final installment to PENDING
    const lastIdx = nextInstallments.length - 1;
    nextInstallments[lastIdx] = {
      ...nextInstallments[lastIdx],
      status: 'PENDING',
      paid_at: null,
    };
    settlementFlags = deriveReopenedFlags(existingLoan);
  }

  const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');
  const effectiveStatus = nextUnpaid ? 'PENDING' : 'PAID';
  if (effectiveStatus === 'PAID') {
    settlementFlags = {
      principal_paid: true,
      interest_paid: true,
      principal_paid_at: settlementFlags.principal_paid_at || nowIso,
      interest_paid_at: settlementFlags.interest_paid_at || nowIso,
    };
  }

  return {
    installmentCount,
    installments: nextInstallments,
    effectiveStatus,
    effectiveDueDate: nextUnpaid
      ? nextUnpaid.due_date
      : nextInstallments[nextInstallments.length - 1].due_date,
    ...settlementFlags,
  };
}

async function updateLoan(id, payload) {
  const existing = await findLoanById(id);
  if (!existing) return null;

  const totalAmount = Number((payload.principal + payload.interest).toFixed(2));
  const note =
    payload.note !== undefined
      ? String(payload.note || '').trim()
      : existing.note || '';
  const {
    installmentCount,
    installments,
    effectiveStatus,
    effectiveDueDate,
    principal_paid,
    interest_paid,
    principal_paid_at,
    interest_paid_at,
  } = buildUpdatedSchedule(existing, payload, totalAmount);

  if (isPostgresMode()) {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE loans
         SET borrower_name = $2,
             phone = $3,
             guarantor_name = $4,
             principal = $5,
             interest = $6,
             total_amount = $7,
             loan_date = $8,
             due_date = $9,
             installment_count = $10,
             note = $11,
             principal_paid = $12,
             interest_paid = $13,
             principal_paid_at = $14,
             interest_paid_at = $15,
             status = $16,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                   loan_date, due_date, installment_count, note,
                   principal_paid, interest_paid, principal_paid_at, interest_paid_at,
                   status, created_at, updated_at`,
        [
          id,
          payload.borrower_name,
          payload.phone,
          payload.guarantor_name,
          payload.principal,
          payload.interest,
          totalAmount,
          payload.loan_date,
          effectiveDueDate,
          installmentCount,
          note,
          principal_paid,
          interest_paid,
          principal_paid_at,
          interest_paid_at,
          effectiveStatus,
        ]
      );

      await client.query('DELETE FROM loan_installments WHERE loan_id = $1', [id]);
      for (const inst of installments) {
        await client.query(
          `INSERT INTO loan_installments (id, loan_id, installment_no, due_date, amount, status, paid_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            inst.id || crypto.randomUUID(),
            id,
            inst.installment_no,
            inst.due_date,
            inst.amount,
            inst.status,
            inst.paid_at,
          ]
        );
      }
      await client.query('COMMIT');
      return normalizeRow(rows[0], installments);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
    due_date: effectiveDueDate,
    installment_count: installmentCount,
    note,
    principal_paid,
    interest_paid,
    principal_paid_at,
    interest_paid_at,
    status: effectiveStatus,
    installments,
    updated_at: new Date().toISOString(),
  };

  loans[idx] = updated;
  writeDemoStore(loans);
  return normalizeRow(updated);
}

async function markLoanPaid(id, paymentType = 'BOTH') {
  const nowIso = new Date().toISOString();

  if (isPostgresMode()) {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const existing = await findLoanById(id);
      if (!existing) {
        await client.query('ROLLBACK');
        return null;
      }

      const plan = computeSettlementPlan(existing, paymentType, nowIso);
      const { rows } = await client.query(
        `UPDATE loans
         SET status = $2,
             due_date = $3,
             principal_paid = $4,
             interest_paid = $5,
             principal_paid_at = $6,
             interest_paid_at = $7,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                   loan_date, due_date, installment_count, note,
                   principal_paid, interest_paid, principal_paid_at, interest_paid_at,
                   status, created_at, updated_at`,
        [
          id,
          plan.status,
          plan.due_date,
          plan.principal_paid,
          plan.interest_paid,
          plan.principal_paid_at,
          plan.interest_paid_at,
        ]
      );

      for (const inst of plan.installments) {
        await client.query(
          `UPDATE loan_installments
           SET amount = $3, status = $4, paid_at = $5, updated_at = NOW()
           WHERE loan_id = $1 AND installment_no = $2`,
          [id, inst.installment_no, inst.amount, inst.status, inst.paid_at]
        );
      }

      const instMap = await fetchPgInstallmentsMap(client, [id]);
      await client.query('COMMIT');
      return normalizeRow(rows[0], instMap.get(id));
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const loans = readDemoStore();
  const idx = loans.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const normalized = normalizeRow(loans[idx]);
  const plan = computeSettlementPlan(normalized, paymentType, nowIso);

  loans[idx] = {
    ...normalized,
    status: plan.status,
    due_date: plan.due_date,
    principal_paid: plan.principal_paid,
    interest_paid: plan.interest_paid,
    principal_paid_at: plan.principal_paid_at,
    interest_paid_at: plan.interest_paid_at,
    installments: plan.installments,
    updated_at: nowIso,
  };
  writeDemoStore(loans);
  return normalizeRow(loans[idx]);
}

async function toggleInstallmentStatus(loanId, installmentNo) {
  const targetNo = Number(installmentNo);
  if (!Number.isInteger(targetNo) || targetNo < 1) {
    return { loan: null, toggled: null };
  }

  if (isPostgresMode()) {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const existing = await findLoanById(loanId);
      if (!existing) {
        await client.query('ROLLBACK');
        return { loan: null, toggled: null };
      }
      const target = existing.installments.find((inst) => inst.installment_no === targetNo);
      if (!target) {
        await client.query('ROLLBACK');
        return { loan: null, toggled: null };
      }

      const nextInstStatus = target.status === 'PAID' ? 'PENDING' : 'PAID';
      const nextPaidAt = nextInstStatus === 'PAID' ? new Date().toISOString() : null;

      await client.query(
        `UPDATE loan_installments
         SET status = $3, paid_at = $4, updated_at = NOW()
         WHERE loan_id = $1 AND installment_no = $2`,
        [loanId, targetNo, nextInstStatus, nextPaidAt]
      );

      const instMap = await fetchPgInstallmentsMap(client, [loanId]);
      const updatedInsts = (instMap.get(loanId) || []).map(normalizeInstallment);
      const nextUnpaid = updatedInsts.find((inst) => inst.status !== 'PAID');
      const nextLoanStatus = nextUnpaid ? 'PENDING' : 'PAID';
      const nextDueDate = nextUnpaid
        ? nextUnpaid.due_date
        : updatedInsts[updatedInsts.length - 1].due_date;
      const nowIso = new Date().toISOString();
      const flags =
        nextLoanStatus === 'PAID'
          ? {
              principal_paid: true,
              interest_paid: true,
              principal_paid_at: existing.principal_paid_at || nowIso,
              interest_paid_at: existing.interest_paid_at || nowIso,
            }
          : existing.status === 'PAID'
            ? deriveReopenedFlags(existing)
            : {
                principal_paid: Boolean(existing.principal_paid),
                interest_paid: Boolean(existing.interest_paid),
                principal_paid_at: existing.principal_paid_at || null,
                interest_paid_at: existing.interest_paid_at || null,
              };

      const { rows } = await client.query(
        `UPDATE loans
         SET status = $2,
             due_date = $3,
             principal_paid = $4,
             interest_paid = $5,
             principal_paid_at = $6,
             interest_paid_at = $7,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, borrower_name, phone, guarantor_name, principal, interest, total_amount,
                   loan_date, due_date, installment_count, note,
                   principal_paid, interest_paid, principal_paid_at, interest_paid_at,
                   status, created_at, updated_at`,
        [
          loanId,
          nextLoanStatus,
          nextDueDate,
          flags.principal_paid,
          flags.interest_paid,
          flags.principal_paid_at,
          flags.interest_paid_at,
        ]
      );

      await client.query('COMMIT');
      const updatedLoan = normalizeRow(rows[0], updatedInsts);
      const toggled = updatedLoan.installments.find((inst) => inst.installment_no === targetNo);
      return { loan: updatedLoan, toggled };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const loans = readDemoStore();
  const idx = loans.findIndex((item) => item.id === loanId);
  if (idx === -1) return { loan: null, toggled: null };

  const normalized = normalizeRow(loans[idx]);
  const targetIdx = normalized.installments.findIndex((inst) => inst.installment_no === targetNo);
  if (targetIdx === -1) return { loan: null, toggled: null };

  const nowIso = new Date().toISOString();
  const current = normalized.installments[targetIdx];
  const nextStatus = current.status === 'PAID' ? 'PENDING' : 'PAID';
  const nextInstallments = normalized.installments.map((inst, i) =>
    i === targetIdx
      ? {
          ...inst,
          status: nextStatus,
          paid_at: nextStatus === 'PAID' ? nowIso : null,
        }
      : inst
  );

  const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');
  const nextLoanStatus = nextUnpaid ? 'PENDING' : 'PAID';
  const flags =
    nextLoanStatus === 'PAID'
      ? {
          principal_paid: true,
          interest_paid: true,
          principal_paid_at: normalized.principal_paid_at || nowIso,
          interest_paid_at: normalized.interest_paid_at || nowIso,
        }
      : normalized.status === 'PAID'
        ? deriveReopenedFlags(normalized)
        : {
            principal_paid: Boolean(normalized.principal_paid),
            interest_paid: Boolean(normalized.interest_paid),
            principal_paid_at: normalized.principal_paid_at || null,
            interest_paid_at: normalized.interest_paid_at || null,
          };

  const updatedLoan = {
    ...normalized,
    status: nextLoanStatus,
    principal_paid: flags.principal_paid,
    interest_paid: flags.interest_paid,
    principal_paid_at: flags.principal_paid_at,
    interest_paid_at: flags.interest_paid_at,
    due_date: nextUnpaid
      ? nextUnpaid.due_date
      : nextInstallments[nextInstallments.length - 1].due_date,
    installments: nextInstallments,
    updated_at: nowIso,
  };

  loans[idx] = updatedLoan;
  writeDemoStore(loans);
  const resultLoan = normalizeRow(updatedLoan);
  const toggled = resultLoan.installments.find((inst) => inst.installment_no === targetNo);
  return { loan: resultLoan, toggled };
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

async function findInstallmentsForDailyReminder(
  todayYmd = getTodayBangkok(),
  { includeTomorrow = true } = {}
) {
  const cutoffYmd = includeTomorrow ? addDaysYmd(todayYmd, 1) : todayYmd;

  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `SELECT l.id AS loan_id, l.borrower_name, l.phone, l.guarantor_name,
              l.principal, l.interest, l.total_amount, l.installment_count,
              l.principal_paid, l.interest_paid,
              li.installment_no, li.due_date, li.amount
       FROM loan_installments li
       JOIN loans l ON l.id = li.loan_id
       WHERE l.status <> 'PAID' AND li.status <> 'PAID' AND li.due_date <= $1
       ORDER BY li.due_date ASC, li.amount DESC, li.installment_no ASC`,
      [cutoffYmd]
    );
    return rows.map((row) => ({
      loan_id: row.loan_id,
      borrower_name: row.borrower_name,
      phone: String(row.phone),
      guarantor_name: row.guarantor_name,
      principal: Number(row.principal),
      interest: Number(row.interest),
      total_amount: Number(row.total_amount),
      installment_count: Number(row.installment_count || 1),
      principal_paid: Boolean(row.principal_paid),
      interest_paid: Boolean(row.interest_paid),
      installment_no: Number(row.installment_no),
      due_date: String(row.due_date).slice(0, 10),
      amount: Number(row.amount),
    }));
  }

  const loans = readDemoStore().map((row) => normalizeRow(row));
  const items = [];
  for (const loan of loans) {
    if (loan.status === 'PAID') continue;
    for (const inst of loan.installments) {
      if (inst.status !== 'PAID' && inst.due_date <= cutoffYmd) {
        items.push({
          loan_id: loan.id,
          borrower_name: loan.borrower_name,
          phone: loan.phone,
          guarantor_name: loan.guarantor_name,
          principal: loan.principal,
          interest: loan.interest,
          total_amount: loan.total_amount,
          installment_count: loan.installment_count,
          principal_paid: Boolean(loan.principal_paid),
          interest_paid: Boolean(loan.interest_paid),
          installment_no: inst.installment_no,
          due_date: inst.due_date,
          amount: inst.amount,
        });
      }
    }
  }
  return items.sort((a, b) => a.due_date.localeCompare(b.due_date) || b.amount - a.amount);
}

function resetDemoLoans() {
  if (!isDemoMode()) {
    throw new Error('Demo reset is only allowed when DEMO_MODE is active.');
  }
  const seed = buildDemoSeedLoans();
  writeDemoStore(seed);
  return seed.map((row) => normalizeRow(row));
}

function parseTransports(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizePasskey(row) {
  return {
    credential_id: String(row.credential_id),
    public_key: String(row.public_key),
    counter: Number(row.counter || 0),
    transports: parseTransports(row.transports),
    device_name: typeof row.device_name === 'string' && row.device_name.trim()
      ? row.device_name.trim()
      : 'อุปกรณ์นี้',
    created_at: row.created_at || null,
    last_used_at: row.last_used_at || null,
  };
}

function readDemoPasskeys() {
  if (!fs.existsSync(DEMO_PASSKEYS_PATH)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(DEMO_PASSKEYS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizePasskey) : [];
  } catch {
    return [];
  }
}

function writeDemoPasskeys(items) {
  const dir = path.dirname(DEMO_PASSKEYS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(DEMO_PASSKEYS_PATH, JSON.stringify(items, null, 2), 'utf8');
}

async function listPasskeys() {
  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `SELECT credential_id, public_key, counter, transports, device_name, created_at, last_used_at
       FROM webauthn_credentials
       ORDER BY created_at DESC`
    );
    return rows.map(normalizePasskey);
  }
  return readDemoPasskeys().sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
}

async function findPasskeyById(credentialId) {
  if (!credentialId) return null;
  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `SELECT credential_id, public_key, counter, transports, device_name, created_at, last_used_at
       FROM webauthn_credentials
       WHERE credential_id = $1`,
      [String(credentialId)]
    );
    return rows[0] ? normalizePasskey(rows[0]) : null;
  }
  const found = readDemoPasskeys().find((item) => item.credential_id === String(credentialId));
  return found ? normalizePasskey(found) : null;
}

async function savePasskey({
  credential_id,
  public_key,
  counter = 0,
  transports = [],
  device_name = 'อุปกรณ์นี้',
}) {
  const safeDeviceName =
    typeof device_name === 'string' && device_name.trim()
      ? device_name.trim().slice(0, 150)
      : 'อุปกรณ์นี้';
  const safeTransports = Array.isArray(transports) ? transports : [];
  const safeCounter = Number(counter || 0);

  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `INSERT INTO webauthn_credentials (
         credential_id, public_key, counter, transports, device_name, created_at
       ) VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (credential_id) DO UPDATE
         SET public_key = EXCLUDED.public_key,
             counter = EXCLUDED.counter,
             transports = EXCLUDED.transports,
             device_name = EXCLUDED.device_name
       RETURNING credential_id, public_key, counter, transports, device_name, created_at, last_used_at`,
      [
        String(credential_id),
        String(public_key),
        safeCounter,
        JSON.stringify(safeTransports),
        safeDeviceName,
      ]
    );
    return normalizePasskey(rows[0]);
  }

  const nowIso = new Date().toISOString();
  const list = readDemoPasskeys();
  const idx = list.findIndex((item) => item.credential_id === String(credential_id));
  const record = normalizePasskey({
    credential_id: String(credential_id),
    public_key: String(public_key),
    counter: safeCounter,
    transports: safeTransports,
    device_name: safeDeviceName,
    created_at: idx >= 0 ? list[idx].created_at || nowIso : nowIso,
    last_used_at: idx >= 0 ? list[idx].last_used_at || null : null,
  });
  if (idx >= 0) {
    list[idx] = record;
  } else {
    list.unshift(record);
  }
  writeDemoPasskeys(list);
  return record;
}

async function updatePasskeyCounter(credentialId, newCounter) {
  const safeCounter = Number(newCounter || 0);
  if (isPostgresMode()) {
    await getPool().query(
      `UPDATE webauthn_credentials
       SET counter = $2, last_used_at = NOW()
       WHERE credential_id = $1`,
      [String(credentialId), safeCounter]
    );
    return;
  }
  const list = readDemoPasskeys();
  const idx = list.findIndex((item) => item.credential_id === String(credentialId));
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      counter: safeCounter,
      last_used_at: new Date().toISOString(),
    };
    writeDemoPasskeys(list);
  }
}

async function deletePasskey(credentialId) {
  if (!credentialId) return false;
  if (isPostgresMode()) {
    const { rowCount } = await getPool().query(
      'DELETE FROM webauthn_credentials WHERE credential_id = $1',
      [String(credentialId)]
    );
    return rowCount > 0;
  }
  const list = readDemoPasskeys();
  const next = list.filter((item) => item.credential_id !== String(credentialId));
  if (next.length === list.length) return false;
  writeDemoPasskeys(next);
  return true;
}

async function saveWebAuthnChallenge(challenge, kind) {
  const id = crypto.randomUUID();
  const expiresAtIso = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();

  if (isPostgresMode()) {
    const p = getPool();
    await p.query('DELETE FROM webauthn_challenges WHERE expires_at < NOW()');
    await p.query(
      `INSERT INTO webauthn_challenges (id, challenge, kind, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [id, String(challenge), String(kind), expiresAtIso]
    );
    return id;
  }

  const now = Date.now();
  for (const [k, v] of demoChallenges.entries()) {
    if (v.expiresAt <= now) {
      demoChallenges.delete(k);
    }
  }
  demoChallenges.set(id, {
    challenge: String(challenge),
    kind: String(kind),
    expiresAt: now + CHALLENGE_TTL_MS,
  });
  return id;
}

async function consumeWebAuthnChallenge(challengeId, kind) {
  if (!challengeId || typeof challengeId !== 'string') {
    return null;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(challengeId)) {
    return null;
  }

  if (isPostgresMode()) {
    const { rows } = await getPool().query(
      `DELETE FROM webauthn_challenges
       WHERE id = $1 AND kind = $2 AND expires_at > NOW()
       RETURNING challenge`,
      [challengeId, String(kind)]
    );
    return rows[0] ? rows[0].challenge : null;
  }

  const entry = demoChallenges.get(challengeId);
  demoChallenges.delete(challengeId);
  if (!entry || entry.kind !== String(kind) || entry.expiresAt <= Date.now()) {
    return null;
  }
  return entry.challenge;
}

module.exports = {
  initDb,
  ensureDbReady,
  closePool,
  claimScheduleExecution,
  isDemoMode,
  isPostgresMode,
  findAllLoans,
  findLoanById,
  insertLoan,
  updateLoan,
  markLoanPaid,
  toggleInstallmentStatus,
  deleteLoan,
  findInstallmentsForDailyReminder,
  resetDemoLoans,
  listPasskeys,
  findPasskeyById,
  savePasskey,
  updatePasskeyCounter,
  deletePasskey,
  saveWebAuthnChallenge,
  consumeWebAuthnChallenge,
};
