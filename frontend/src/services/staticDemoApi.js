import {
  formatCurrency,
  formatThaiDate,
  getTodayBangkokClient,
  getNowBangkokFormatted,
  addDaysYmd,
  addMonthsYmd,
  generateInstallmentSchedule,
  diffDaysYmd,
} from '../utils/format';

const LOANS_STORAGE_KEY = 'loan_tracker_static_loans_v3';
const LINE_LOGS_STORAGE_KEY = 'loan_tracker_static_line_logs_v3';
const MAX_LOGS = 25;

const STATUS_LABELS = {
  PENDING: 'รอชำระ',
  DUE_TODAY: 'ครบกำหนดวันนี้',
  OVERDUE: 'เกินกำหนด',
  PAID: 'ปิดยอดแล้ว',
};

const STATUS_SORT_PRIORITY = {
  OVERDUE: 0,
  DUE_TODAY: 1,
  PENDING: 2,
  PAID: 3,
};

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isValidYmd(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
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
      id: createId(),
      installment_no: installmentNo,
      due_date: dueDate,
      amount: Number((satang / 100).toFixed(2)),
      status: isPaid ? 'PAID' : 'PENDING',
      paid_at: isPaid ? nowIso : null,
    };
  });
}

function buildSeedLoans() {
  const today = getTodayBangkokClient();
  const nowIso = new Date().toISOString();

  const somchaiDue2 = addDaysYmd(today, -5);
  const somchaiDates = [
    addDaysYmd(today, -35),
    somchaiDue2,
    addMonthsYmd(somchaiDue2, 1),
    addMonthsYmd(somchaiDue2, 2),
    addMonthsYmd(somchaiDue2, 3),
    addMonthsYmd(somchaiDue2, 4),
  ];
  const wipaweeDates = [addDaysYmd(today, -2)];
  const kittipongDates = [0, 1, 2, 3, 4, 5].map((m) => addMonthsYmd(today, m));
  const sunisaDates = [addDaysYmd(today, -30), today, addMonthsYmd(today, 1)];
  const thanawatDue3 = addDaysYmd(today, 20);
  const thanawatDates = [
    addDaysYmd(today, -40),
    addDaysYmd(today, -10),
    thanawatDue3,
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => addMonthsYmd(thanawatDue3, m)),
  ];
  const natchaDates = [addDaysYmd(today, 1)];
  const prayutDates = [addDaysYmd(today, -70), addDaysYmd(today, -40), addDaysYmd(today, -10)];

  const records = [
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

  return records.map((item) => {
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
      id: createId(),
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

function readLoansStore() {
  try {
    const raw = localStorage.getItem(LOANS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed on storage parse error
  }
  const seed = buildSeedLoans();
  writeLoansStore(seed);
  return seed;
}

function writeLoansStore(loans) {
  localStorage.setItem(LOANS_STORAGE_KEY, JSON.stringify(loans));
}

function readLogsStore() {
  try {
    const raw = localStorage.getItem(LINE_LOGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse error
  }
  return [];
}

function writeLogsStore(logs) {
  localStorage.setItem(LINE_LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, MAX_LOGS)));
}

function computeDisplayStatus(storedStatus, dueDate, today) {
  if (storedStatus === 'PAID') return 'PAID';
  if (dueDate < today) return 'OVERDUE';
  if (dueDate === today) return 'DUE_TODAY';
  return 'PENDING';
}

function enrichInstallment(inst, today = getTodayBangkokClient()) {
  const displayStatus = computeDisplayStatus(inst.status, inst.due_date, today);
  return {
    ...inst,
    display_status: displayStatus,
    status_label: inst.status === 'PAID' ? 'ชำระแล้ว' : STATUS_LABELS[displayStatus],
    days_overdue: displayStatus === 'OVERDUE' ? diffDaysYmd(inst.due_date, today) : 0,
    days_until_due: displayStatus === 'PENDING' ? diffDaysYmd(today, inst.due_date) : 0,
  };
}

const VALID_PAYMENT_TYPES = new Set(['PRINCIPAL', 'INTEREST', 'BOTH']);

function computeRemainingSplit(loan) {
  const principal = Number(loan.principal || 0);
  const interest = Number(loan.interest || 0);
  const totalAmount = Number(loan.total_amount ?? principal + interest);
  const principalPaid = loan.status === 'PAID' ? true : Boolean(loan.principal_paid);
  const interestPaid = loan.status === 'PAID' ? true : Boolean(loan.interest_paid);
  const unpaidSum = Number(
    (loan.installments || [])
      .filter((inst) => inst.status !== 'PAID')
      .reduce((sum, inst) => sum + Number(inst.amount || 0), 0)
      .toFixed(2)
  );
  const remainingAmount =
    loan.status === 'PAID' || (principalPaid && interestPaid)
      ? 0
      : Number(Math.max(0, Math.min(totalAmount, unpaidSum)).toFixed(2));

  if (remainingAmount <= 0) {
    return { remainingAmount: 0, remainingPrincipal: 0, remainingInterest: 0 };
  }
  if (principalPaid && !interestPaid) {
    return { remainingAmount, remainingPrincipal: 0, remainingInterest: remainingAmount };
  }
  if (!principalPaid && interestPaid) {
    return { remainingAmount, remainingPrincipal: remainingAmount, remainingInterest: 0 };
  }
  if (totalAmount <= 0) {
    return { remainingAmount: 0, remainingPrincipal: 0, remainingInterest: 0 };
  }
  const remainingPrincipal = Number(((remainingAmount * principal) / totalAmount).toFixed(2));
  const remainingInterest = Number(Math.max(0, remainingAmount - remainingPrincipal).toFixed(2));
  return { remainingAmount, remainingPrincipal, remainingInterest };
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

function enrichLoan(loan, today = getTodayBangkokClient()) {
  const installments = (loan.installments || []).map((inst) => enrichInstallment(inst, today));
  const installmentCount = Number(loan.installment_count || installments.length || 1);
  const paidInstallmentsCount = installments.filter((inst) => inst.status === 'PAID').length;
  const principalPaid = loan.status === 'PAID' ? true : Boolean(loan.principal_paid);
  const interestPaid = loan.status === 'PAID' ? true : Boolean(loan.interest_paid);
  const principalPaidAt = principalPaid
    ? loan.principal_paid_at || (loan.status === 'PAID' ? loan.updated_at || null : null)
    : null;
  const interestPaidAt = interestPaid
    ? loan.interest_paid_at || (loan.status === 'PAID' ? loan.updated_at || null : null)
    : null;

  const { remainingAmount, remainingPrincipal, remainingInterest } = computeRemainingSplit({
    ...loan,
    principal_paid: principalPaid,
    interest_paid: interestPaid,
    installments,
  });
  const totalAmount = Number(loan.total_amount || 0);
  const paidAmount = Number(Math.max(0, totalAmount - remainingAmount).toFixed(2));

  let settlementStatus = 'NONE';
  let settlementLabel = null;
  if (loan.status === 'PAID' || (principalPaid && interestPaid)) {
    settlementStatus = 'BOTH_PAID';
    settlementLabel = 'จ่ายทั้งคู่เรียบร้อย';
  } else if (principalPaid) {
    settlementStatus = 'PRINCIPAL_PAID';
    settlementLabel = 'จ่ายต้นหมดแล้ว';
  } else if (interestPaid) {
    settlementStatus = 'INTEREST_PAID';
    settlementLabel = 'จ่ายดอกเบี้ยหมดแล้ว';
  }

  const nextInstallment = installments.find((inst) => inst.status !== 'PAID') || null;
  const lastInstallment = installments[installments.length - 1] || null;
  const nextDueDate = nextInstallment
    ? nextInstallment.due_date
    : lastInstallment
      ? lastInstallment.due_date
      : loan.due_date;
  const nextDueAmount = nextInstallment ? Number(nextInstallment.amount) : 0;

  const displayStatus = computeDisplayStatus(loan.status, nextDueDate, today);

  return {
    ...loan,
    note: typeof loan.note === 'string' ? loan.note : '',
    principal_paid: principalPaid,
    interest_paid: interestPaid,
    principal_paid_at: principalPaidAt,
    interest_paid_at: interestPaidAt,
    remaining_principal: remainingPrincipal,
    remaining_interest: remainingInterest,
    settlement_status: settlementStatus,
    settlement_label: settlementLabel,
    due_date: nextDueDate,
    installment_count: installmentCount,
    installments,
    paid_installments_count: paidInstallmentsCount,
    paid_amount: paidAmount,
    remaining_amount: remainingAmount,
    next_installment: nextInstallment,
    next_due_date: nextDueDate,
    next_due_amount: nextDueAmount,
    last_due_date: lastInstallment ? lastInstallment.due_date : nextDueDate,
    display_status: displayStatus,
    status_label: STATUS_LABELS[displayStatus],
    days_overdue: displayStatus === 'OVERDUE' ? diffDaysYmd(nextDueDate, today) : 0,
    days_until_due: displayStatus === 'PENDING' ? diffDaysYmd(today, nextDueDate) : 0,
  };
}

function computeSummary(enrichedLoans) {
  let totalActivePrincipal = 0;
  let totalPendingReceivable = 0;
  let totalPendingInterest = 0;
  let totalCollectedActive = 0;
  let activeCount = 0;
  let dueTodayCount = 0;
  let dueTodayAmount = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  let pendingCount = 0;
  let paidCount = 0;

  for (const loan of enrichedLoans) {
    if (loan.status !== 'PAID') {
      activeCount += 1;
      totalActivePrincipal += loan.principal_paid ? 0 : Number(loan.principal);
      totalPendingInterest += loan.interest_paid ? 0 : Number(loan.remaining_interest);
      totalPendingReceivable += Number(loan.remaining_amount);
      totalCollectedActive += Number(loan.paid_amount);

      for (const inst of loan.installments || []) {
        if (inst.status === 'PAID') continue;
        if (inst.display_status === 'DUE_TODAY') {
          dueTodayAmount += Number(inst.amount);
        } else if (inst.display_status === 'OVERDUE') {
          overdueAmount += Number(inst.amount);
        }
      }
    }

    if (loan.display_status === 'DUE_TODAY') {
      dueTodayCount += 1;
    } else if (loan.display_status === 'OVERDUE') {
      overdueCount += 1;
    } else if (loan.display_status === 'PENDING') {
      pendingCount += 1;
    } else if (loan.display_status === 'PAID') {
      paidCount += 1;
    }
  }

  return {
    summary: {
      total_active_principal: Number(totalActivePrincipal.toFixed(2)),
      total_pending_receivable: Number(totalPendingReceivable.toFixed(2)),
      total_pending_interest: Number(totalPendingInterest.toFixed(2)),
      total_collected_active: Number(totalCollectedActive.toFixed(2)),
      active_count: activeCount,
      due_today_count: dueTodayCount,
      due_today_amount: Number(dueTodayAmount.toFixed(2)),
      overdue_count: overdueCount,
      overdue_amount: Number(overdueAmount.toFixed(2)),
    },
    counts: {
      ALL: enrichedLoans.length,
      PENDING: pendingCount,
      DUE_TODAY: dueTodayCount,
      OVERDUE: overdueCount,
      PAID: paidCount,
    },
  };
}

function sortLoans(enrichedLoans) {
  return [...enrichedLoans].sort((a, b) => {
    const priA = STATUS_SORT_PRIORITY[a.display_status] ?? 9;
    const priB = STATUS_SORT_PRIORITY[b.display_status] ?? 9;
    if (priA !== priB) return priA - priB;
    if (a.display_status === 'PAID') {
      return String(b.updated_at).localeCompare(String(a.updated_at));
    }
    if (a.due_date !== b.due_date) {
      return a.due_date.localeCompare(b.due_date);
    }
    return String(b.created_at).localeCompare(String(a.created_at));
  });
}

function buildPortfolio({ search = '', status = 'ALL' } = {}) {
  const today = getTodayBangkokClient();
  const enriched = readLoansStore().map((loan) => enrichLoan(loan, today));
  const { summary, counts } = computeSummary(enriched);

  const normalizedSearch = String(search).trim().toLowerCase();
  const searchDigits = normalizedSearch.replace(/[^0-9]/g, '');
  const normalizedStatus = String(status || 'ALL').trim().toUpperCase();

  let filtered = enriched;
  if (normalizedStatus && normalizedStatus !== 'ALL') {
    filtered = filtered.filter((loan) => loan.display_status === normalizedStatus);
  }
  if (normalizedSearch) {
    filtered = filtered.filter((loan) => {
      const nameMatch = loan.borrower_name.toLowerCase().includes(normalizedSearch);
      const phoneMatch = loan.phone.toLowerCase().includes(normalizedSearch);
      const digitMatch =
        searchDigits.length > 0 && loan.phone.replace(/[^0-9]/g, '').includes(searchDigits);
      return nameMatch || phoneMatch || digitMatch;
    });
  }

  return {
    today,
    timezone: 'Asia/Bangkok',
    summary,
    counts,
    loans: sortLoans(filtered),
  };
}

function validatePayload(body = {}) {
  const borrowerName = typeof body.borrower_name === 'string' ? body.borrower_name.trim() : '';
  const phoneRaw = body.phone !== undefined && body.phone !== null ? String(body.phone).trim() : '';
  const guarantorName = typeof body.guarantor_name === 'string' ? body.guarantor_name.trim() : '';
  const principal = Number(body.principal);
  const interest = Number(body.interest);
  const installmentCount =
    body.installment_count === undefined ? 1 : Number(body.installment_count);
  const noteRaw =
    body.note === undefined || body.note === null ? '' : String(body.note).trim();
  const loanDate = typeof body.loan_date === 'string' ? body.loan_date.trim() : '';
  const dueDate = typeof body.due_date === 'string' ? body.due_date.trim() : '';
  const status = body.status === undefined ? 'PENDING' : String(body.status).trim().toUpperCase();

  if (!borrowerName || borrowerName.length > 150) {
    throw createHttpError(400, 'กรุณาระบุชื่อคนกู้ (ไม่เกิน 150 ตัวอักษร)');
  }
  if (!phoneRaw || phoneRaw.length > 20 || !/^[0-9+\-\s()]{6,20}$/.test(phoneRaw)) {
    throw createHttpError(400, 'กรุณาระบุเบอร์โทรให้ถูกต้อง');
  }
  if (!guarantorName || guarantorName.length > 150) {
    throw createHttpError(400, 'กรุณาระบุชื่อคนค้ำประกัน (ไม่เกิน 150 ตัวอักษร)');
  }
  if (!Number.isFinite(principal) || principal < 0) {
    throw createHttpError(400, 'เงินต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
  }
  if (!Number.isFinite(interest) || interest < 0) {
    throw createHttpError(400, 'ดอกเบี้ยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
  }
  if (!Number.isInteger(installmentCount) || installmentCount < 1 || installmentCount > 60) {
    throw createHttpError(400, 'จำนวนงวดต้องเป็นเลขจำนวนเต็มระหว่าง 1 ถึง 60 งวด');
  }
  if (noteRaw.length > 1000) {
    throw createHttpError(400, 'หมายเหตุต้องไม่เกิน 1,000 ตัวอักษร');
  }
  if (!isValidYmd(loanDate) || !isValidYmd(dueDate)) {
    throw createHttpError(400, 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)');
  }
  if (dueDate < loanDate) {
    throw createHttpError(400, 'วันที่ครบกำหนดต้องไม่น้อยกว่าวันที่กู้');
  }
  if (status !== 'PENDING' && status !== 'PAID') {
    throw createHttpError(400, 'สถานะต้องเป็น PENDING หรือ PAID เท่านั้น');
  }

  return {
    borrower_name: borrowerName,
    phone: phoneRaw,
    guarantor_name: guarantorName,
    principal: Number(principal.toFixed(2)),
    interest: Number(interest.toFixed(2)),
    installment_count: installmentCount,
    loan_date: loanDate,
    due_date: dueDate,
    note: noteRaw,
    status,
  };
}

function buildKeyValueRow(label, value, valueColor = '#1C1917', bold = false) {
  return {
    type: 'box',
    layout: 'horizontal',
    margin: 'sm',
    contents: [
      { type: 'text', text: label, size: 'sm', color: '#57534E', flex: 4 },
      {
        type: 'text',
        text: String(value),
        size: 'sm',
        color: valueColor,
        weight: bold ? 'bold' : 'regular',
        align: 'end',
        wrap: true,
        flex: 6,
      },
    ],
  };
}

function buildStaticOpenWebButton() {
  return {
    type: 'button',
    style: 'primary',
    color: '#0F766E',
    height: 'sm',
    action: {
      type: 'uri',
      label: 'ดูรายละเอียดเพิ่มเติม',
      uri:
        typeof window !== 'undefined'
          ? window.location.href
          : 'https://loan-tracker-gilt.vercel.app/?openExternalBrowser=1',
    },
  };
}

function buildLoanCreatedFlex(loan) {
  const count = Number(loan.installment_count || 1);
  const firstInst = loan.installments && loan.installments[0];
  const lastInst = loan.installments && loan.installments[loan.installments.length - 1];
  const firstDue = firstInst ? firstInst.due_date : loan.due_date;
  const firstAmount = firstInst ? firstInst.amount : loan.total_amount;
  const lastDue = lastInst ? lastInst.due_date : loan.due_date;

  const scheduleRows =
    count > 1
      ? [
          buildKeyValueRow('วันที่กู้', formatThaiDate(loan.loan_date)),
          buildKeyValueRow('แผนการผ่อน', `${count} งวด • งวดละ ${formatCurrency(firstAmount)}`, '#1C1917', true),
          buildKeyValueRow(`งวดที่ 1/${count}`, `${formatThaiDate(firstDue)} (${formatCurrency(firstAmount)})`, '#B45309', true),
          buildKeyValueRow('ครบสัญญาทั้งหมด', formatThaiDate(lastDue)),
        ]
      : [
          buildKeyValueRow('วันที่กู้', formatThaiDate(loan.loan_date)),
          buildKeyValueRow('วันที่ต้องคืน', formatThaiDate(firstDue), '#B45309', true),
        ];

  return {
    type: 'flex',
    altText:
      count > 1
        ? `บันทึกเงินกู้ใหม่: ${loan.borrower_name} ผ่อน ${count} งวด งวดที่ 1/${count} เก็บ ${formatCurrency(firstAmount)} (${formatThaiDate(firstDue)})`
        : `บันทึกเงินกู้ใหม่: ${loan.borrower_name} ยอดรวม ${formatCurrency(loan.total_amount)} ครบกำหนด ${formatThaiDate(firstDue)}`,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#0F766E',
        paddingAll: '16px',
        contents: [
          {
            type: 'text',
            text: count > 1 ? `บันทึกเงินกู้ใหม่ (ผ่อน ${count} งวด)` : 'บันทึกเงินกู้ใหม่',
            color: '#CCFBF1',
            size: 'xs',
            weight: 'bold',
          },
          { type: 'text', text: loan.borrower_name, color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'xs', wrap: true },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        spacing: 'xs',
        contents: [
          buildKeyValueRow('เบอร์โทร', loan.phone),
          buildKeyValueRow('คนค้ำประกัน', loan.guarantor_name),
          { type: 'separator', margin: 'md', color: '#E7E5E0' },
          buildKeyValueRow('เงินต้น', formatCurrency(loan.principal)),
          buildKeyValueRow('ดอกเบี้ย', formatCurrency(loan.interest)),
          buildKeyValueRow('ยอดรวมทั้งสัญญา', formatCurrency(loan.total_amount), '#0F766E', true),
          { type: 'separator', margin: 'md', color: '#E7E5E0' },
          ...scheduleRows,
          ...(loan.note
            ? [
                { type: 'separator', margin: 'md', color: '#E7E5E0' },
                buildKeyValueRow('หมายเหตุ', loan.note, '#57534E'),
              ]
            : []),
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '12px',
        backgroundColor: '#F7F6F3',
        contents: [
          buildStaticOpenWebButton(),
          { type: 'text', text: `แจ้งเตือนอัตโนมัติ • ${getNowBangkokFormatted()}`, size: 'xxs', color: '#78716C', align: 'center' },
        ],
      },
    },
  };
}

function buildReminderItemBox(item, accentColor, mode = 'today') {
  const count = Number(item.installment_count || 1);
  const roundBadge = count > 1 ? `งวดที่ ${item.installment_no}/${count}` : 'จ่ายครั้งเดียว';
  const settlementNote =
    item.principal_paid && !item.interest_paid
      ? ' • จ่ายต้นหมด (ค้างดอก)'
      : item.interest_paid && !item.principal_paid
        ? ' • จ่ายดอกหมด (ค้างต้น)'
        : '';
  const roundActionText =
    mode === 'overdue'
      ? `${roundBadge} • เกิน ${item.days_overdue} วัน${settlementNote}`
      : mode === 'tomorrow'
        ? `${roundBadge} • ครบกำหนดพรุ่งนี้ (${formatThaiDate(item.due_date)})${settlementNote}`
        : `${roundBadge} รอบนี้เก็บ ${formatCurrency(item.amount)}${settlementNote}`;

  return {
    type: 'box',
    layout: 'vertical',
    margin: 'sm',
    paddingAll: '10px',
    backgroundColor: '#FAFAF9',
    cornerRadius: '8px',
    borderWidth: '1px',
    borderColor: '#E7E5E0',
    contents: [
      {
        type: 'box',
        layout: 'horizontal',
        contents: [
          { type: 'text', text: item.borrower_name, size: 'sm', weight: 'bold', color: '#1C1917', flex: 6, wrap: true },
          { type: 'text', text: formatCurrency(item.amount), size: 'sm', weight: 'bold', color: accentColor, align: 'end', flex: 4 },
        ],
      },
      {
        type: 'box',
        layout: 'horizontal',
        margin: 'xs',
        contents: [
          { type: 'text', text: roundActionText, size: 'xs', weight: 'bold', color: accentColor, flex: 1, wrap: true },
        ],
      },
      {
        type: 'box',
        layout: 'horizontal',
        margin: 'xs',
        contents: [
          { type: 'text', text: `โทร ${item.phone} • ค้ำ: ${item.guarantor_name}`, size: 'xs', color: '#57534E', flex: 1, wrap: true },
        ],
      },
    ],
  };
}

function buildDailyReminderFlex({
  date,
  round = 'morning',
  overdueItems = [],
  dueTodayItems = [],
  dueTomorrowItems = [],
}) {
  const overdueTotal = overdueItems.reduce((sum, item) => sum + Number(item.amount), 0);
  const dueTodayTotal = dueTodayItems.reduce((sum, item) => sum + Number(item.amount), 0);
  const dueTomorrowTotal = dueTomorrowItems.reduce((sum, item) => sum + Number(item.amount), 0);
  const collectNowTotal = overdueTotal + dueTodayTotal;
  const totalCount = overdueItems.length + dueTodayItems.length + dueTomorrowItems.length;
  const roundHeader =
    round === 'evening'
      ? 'สรุปแจ้งเตือนเก็บรอบเย็น (18:00 น.)'
      : 'สรุปแจ้งเตือนเก็บรอบเช้า (08:00 น.)';
  const roundShort = round === 'evening' ? 'เย็น' : 'เช้า';

  const bodyContents = [];
  let hasSection = false;

  if (overdueItems.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: 'none',
      contents: [
        { type: 'text', text: `เกินกำหนด (${overdueItems.length} งวด)`, size: 'sm', weight: 'bold', color: '#DC2626', flex: 6 },
        { type: 'text', text: formatCurrency(overdueTotal), size: 'sm', weight: 'bold', color: '#DC2626', align: 'end', flex: 4 },
      ],
    });
    for (const item of overdueItems) {
      bodyContents.push(buildReminderItemBox(item, '#DC2626', 'overdue'));
    }
    hasSection = true;
  }

  if (dueTodayItems.length > 0) {
    if (hasSection) {
      bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
    }
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: hasSection ? 'lg' : 'none',
      contents: [
        { type: 'text', text: `ครบกำหนดวันนี้ (${dueTodayItems.length} งวด)`, size: 'sm', weight: 'bold', color: '#B45309', flex: 6 },
        { type: 'text', text: formatCurrency(dueTodayTotal), size: 'sm', weight: 'bold', color: '#B45309', align: 'end', flex: 4 },
      ],
    });
    for (const item of dueTodayItems) {
      bodyContents.push(buildReminderItemBox(item, '#B45309', 'today'));
    }
    hasSection = true;
  }

  if (dueTomorrowItems.length > 0) {
    if (hasSection) {
      bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
    }
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: hasSection ? 'lg' : 'none',
      contents: [
        { type: 'text', text: `ครบกำหนดพรุ่งนี้ • ล่วงหน้า 1 วัน (${dueTomorrowItems.length} งวด)`, size: 'sm', weight: 'bold', color: '#0F766E', flex: 7, wrap: true },
        { type: 'text', text: formatCurrency(dueTomorrowTotal), size: 'sm', weight: 'bold', color: '#0F766E', align: 'end', flex: 3 },
      ],
    });
    for (const item of dueTomorrowItems) {
      bodyContents.push(buildReminderItemBox(item, '#0F766E', 'tomorrow'));
    }
    hasSection = true;
  }

  bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
  bodyContents.push({
    type: 'box',
    layout: 'horizontal',
    margin: 'md',
    contents: [
      { type: 'text', text: 'รวมยอดต้องเก็บวันนี้และค้าง', size: 'sm', weight: 'bold', color: '#1C1917', flex: 6 },
      { type: 'text', text: formatCurrency(collectNowTotal), size: 'md', weight: 'bold', color: '#0F766E', align: 'end', flex: 4 },
    ],
  });

  if (dueTomorrowItems.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: 'sm',
      contents: [
        { type: 'text', text: 'ยอดเตรียมเก็บพรุ่งนี้ (ล่วงหน้า 1 วัน)', size: 'xs', color: '#57534E', flex: 6, wrap: true },
        { type: 'text', text: formatCurrency(dueTomorrowTotal), size: 'xs', weight: 'bold', color: '#0F766E', align: 'end', flex: 4 },
      ],
    });
  }

  return {
    type: 'flex',
    altText: `สรุปเก็บรอบ${roundShort} ${formatThaiDate(date)}: เกินกำหนด ${overdueItems.length}, วันนี้ ${dueTodayItems.length}, พรุ่งนี้ ${dueTomorrowItems.length} (เก็บวันนี้/ค้าง ${formatCurrency(collectNowTotal)})`,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#1C1917',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: roundHeader, color: '#D6D3D1', size: 'xs', weight: 'bold' },
          { type: 'text', text: `ประจำวันที่ ${formatThaiDate(date)}`, color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'xs' },
        ],
      },
      body: { type: 'box', layout: 'vertical', paddingAll: '16px', contents: bodyContents },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '12px',
        backgroundColor: '#F7F6F3',
        contents: [
          buildStaticOpenWebButton(),
          { type: 'text', text: `รวมทั้งหมด ${totalCount} งวด • Asia/Bangkok`, size: 'xxs', color: '#78716C', align: 'center' },
        ],
      },
    },
  };
}

function appendLog(kind, message, meta) {
  const entry = {
    id: createId(),
    kind,
    mode: 'demo_preview',
    sent: false,
    simulated: true,
    altText: message.altText,
    message,
    meta,
    createdAtBangkok: getNowBangkokFormatted(),
    createdAtIso: new Date().toISOString(),
  };
  const next = [entry, ...readLogsStore()];
  writeLogsStore(next);
  return entry;
}

export const staticDemoApi = {
  async getAuthConfig() {
    return {
      demoMode: true,
      staticDemo: true,
      lineConfigured: false,
      timezone: 'Asia/Bangkok',
      passkeyCount: 0,
      hasPasskey: false,
    };
  },

  async verifyPin(pin) {
    const expectedPin = String(import.meta.env.VITE_DEMO_PIN || '123456').trim();
    const provided = String(pin || '').trim();
    if (!provided) {
      throw createHttpError(400, 'กรุณากรอกรหัส PIN');
    }
    if (provided !== expectedPin) {
      throw createHttpError(401, 'รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }
    return {
      token: 'static-demo-session',
      expiresIn: '12h',
      demoMode: true,
      staticDemo: true,
      lineConfigured: false,
    };
  },

  async getSession() {
    const token = sessionStorage.getItem('loan_tracker_jwt');
    if (!token) {
      throw createHttpError(401, 'กรุณายืนยันรหัส PIN ก่อนเข้าใช้งาน');
    }
    return {
      authenticated: true,
      demoMode: true,
      staticDemo: true,
      lineConfigured: false,
      timezone: 'Asia/Bangkok',
    };
  },

  async getLoans(filters = {}) {
    return buildPortfolio(filters);
  },

  async createLoan(body) {
    const valid = validatePayload(body);
    const nowIso = new Date().toISOString();
    const totalAmount = Number((valid.principal + valid.interest).toFixed(2));
    const installments = generateInstallmentSchedule({
      totalAmount,
      installmentCount: valid.installment_count,
      firstDueDate: valid.due_date,
    }).map((item) => ({
      id: createId(),
      ...item,
      status: valid.status === 'PAID' ? 'PAID' : 'PENDING',
      paid_at: valid.status === 'PAID' ? nowIso : null,
    }));

    const isPaidOnCreate = valid.status === 'PAID';
    const newLoan = {
      id: createId(),
      ...valid,
      total_amount: totalAmount,
      due_date: installments[0].due_date,
      principal_paid: isPaidOnCreate,
      interest_paid: isPaidOnCreate,
      principal_paid_at: isPaidOnCreate ? nowIso : null,
      interest_paid_at: isPaidOnCreate ? nowIso : null,
      installments,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const loans = readLoansStore();
    loans.unshift(newLoan);
    writeLoansStore(loans);

    const portfolio = buildPortfolio();

    return {
      loan: enrichLoan(newLoan, portfolio.today),
      summary: portfolio.summary,
      counts: portfolio.counts,
      today: portfolio.today,
      lineNotification: { sent: false, skipped: true, reason: 'disabled' },
    };
  },

  async updateLoan(id, body) {
    const valid = validatePayload(body);
    const loans = readLoansStore();
    const idx = loans.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw createHttpError(404, 'ไม่พบรายการเงินกู้ที่ต้องการแก้ไข');
    }

    const existing = loans[idx];
    const totalAmount = Number((valid.principal + valid.interest).toFixed(2));
    const existingFirstDue = existing.installments?.[0]?.due_date || existing.due_date;
    const termsChanged =
      Number(existing.total_amount) !== totalAmount ||
      Number(existing.installment_count || 1) !== valid.installment_count ||
      existingFirstDue !== valid.due_date;

    const nowIso = new Date().toISOString();
    let nextInstallments;
    if (!termsChanged && Array.isArray(existing.installments)) {
      nextInstallments = existing.installments.map((inst) => ({ ...inst }));
    } else {
      nextInstallments = generateInstallmentSchedule({
        totalAmount,
        installmentCount: valid.installment_count,
        firstDueDate: valid.due_date,
      }).map((item) => ({
        id: createId(),
        ...item,
        status: valid.status === 'PAID' ? 'PAID' : 'PENDING',
        paid_at: valid.status === 'PAID' ? nowIso : null,
      }));
    }

    let settlementFlags = termsChanged
      ? {
          principal_paid: false,
          interest_paid: false,
          principal_paid_at: null,
          interest_paid_at: null,
        }
      : {
          principal_paid: Boolean(existing.principal_paid),
          interest_paid: Boolean(existing.interest_paid),
          principal_paid_at: existing.principal_paid_at || null,
          interest_paid_at: existing.interest_paid_at || null,
        };

    if (valid.status === 'PAID') {
      nextInstallments = nextInstallments.map((inst) => ({
        ...inst,
        status: 'PAID',
        paid_at: inst.paid_at || nowIso,
      }));
      settlementFlags = {
        principal_paid: true,
        interest_paid: true,
        principal_paid_at: existing.principal_paid_at || nowIso,
        interest_paid_at: existing.interest_paid_at || nowIso,
      };
    } else if (!termsChanged && existing.status === 'PAID' && valid.status === 'PENDING') {
      const lastIdx = nextInstallments.length - 1;
      nextInstallments[lastIdx] = {
        ...nextInstallments[lastIdx],
        status: 'PENDING',
        paid_at: null,
      };
      settlementFlags = deriveReopenedFlags(existing);
    }

    const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');
    const nextStatus = nextUnpaid ? 'PENDING' : 'PAID';
    if (nextStatus === 'PAID') {
      settlementFlags = {
        principal_paid: true,
        interest_paid: true,
        principal_paid_at: settlementFlags.principal_paid_at || nowIso,
        interest_paid_at: settlementFlags.interest_paid_at || nowIso,
      };
    }

    const updated = {
      ...existing,
      ...valid,
      ...settlementFlags,
      total_amount: totalAmount,
      status: nextStatus,
      due_date: nextUnpaid
        ? nextUnpaid.due_date
        : nextInstallments[nextInstallments.length - 1].due_date,
      installments: nextInstallments,
      updated_at: nowIso,
    };

    loans[idx] = updated;
    writeLoansStore(loans);

    const portfolio = buildPortfolio();
    return {
      loan: enrichLoan(updated, portfolio.today),
      summary: portfolio.summary,
      counts: portfolio.counts,
      today: portfolio.today,
    };
  },

  async markLoanPaid(id, paymentType = 'BOTH') {
    const mode =
      paymentType === undefined || paymentType === null || paymentType === ''
        ? 'BOTH'
        : String(paymentType).trim().toUpperCase();

    if (!VALID_PAYMENT_TYPES.has(mode)) {
      throw createHttpError(400, 'รูปแบบการปิดยอดไม่ถูกต้อง (ต้องเป็น PRINCIPAL, INTEREST หรือ BOTH)');
    }

    const loans = readLoansStore();
    const idx = loans.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw createHttpError(404, 'ไม่พบรายการเงินกู้ที่ต้องการปิดยอด');
    }

    const nowIso = new Date().toISOString();
    const existing = loans[idx];
    const existingInstallments = existing.installments || [];
    const { remainingPrincipal, remainingInterest } = computeRemainingSplit(existing);

    let nextInstallments = existingInstallments.map((inst) => ({ ...inst }));
    let nextStatus = existing.status === 'PAID' ? 'PAID' : 'PENDING';
    let nextPrincipalPaid = existing.status === 'PAID' ? true : Boolean(existing.principal_paid);
    let nextInterestPaid = existing.status === 'PAID' ? true : Boolean(existing.interest_paid);
    let nextPrincipalPaidAt = existing.principal_paid_at || null;
    let nextInterestPaidAt = existing.interest_paid_at || null;

    if (existing.status !== 'PAID') {
      if (mode === 'BOTH') {
        nextPrincipalPaid = true;
        nextInterestPaid = true;
        nextPrincipalPaidAt = nextPrincipalPaidAt || nowIso;
        nextInterestPaidAt = nextInterestPaidAt || nowIso;
        nextInstallments = existingInstallments.map((inst) => ({
          ...inst,
          status: 'PAID',
          paid_at: inst.paid_at || nowIso,
        }));
        nextStatus = 'PAID';
      } else if (mode === 'PRINCIPAL') {
        nextPrincipalPaid = true;
        nextPrincipalPaidAt = nextPrincipalPaidAt || nowIso;
        if (nextInterestPaid || remainingInterest <= 0) {
          nextInterestPaid = true;
          nextInterestPaidAt = nextInterestPaidAt || nowIso;
          nextInstallments = existingInstallments.map((inst) => ({
            ...inst,
            status: 'PAID',
            paid_at: inst.paid_at || nowIso,
          }));
          nextStatus = 'PAID';
        } else {
          if (!existing.principal_paid) {
            nextInstallments = redistributeUnpaidInstallments(existingInstallments, remainingInterest);
          }
          nextStatus = nextInstallments.some((inst) => inst.status !== 'PAID') ? 'PENDING' : 'PAID';
        }
      } else if (mode === 'INTEREST') {
        nextInterestPaid = true;
        nextInterestPaidAt = nextInterestPaidAt || nowIso;
        if (nextPrincipalPaid || remainingPrincipal <= 0) {
          nextPrincipalPaid = true;
          nextPrincipalPaidAt = nextPrincipalPaidAt || nowIso;
          nextInstallments = existingInstallments.map((inst) => ({
            ...inst,
            status: 'PAID',
            paid_at: inst.paid_at || nowIso,
          }));
          nextStatus = 'PAID';
        } else {
          if (!existing.interest_paid) {
            nextInstallments = redistributeUnpaidInstallments(existingInstallments, remainingPrincipal);
          }
          nextStatus = nextInstallments.some((inst) => inst.status !== 'PAID') ? 'PENDING' : 'PAID';
        }
      }
    }

    const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');
    const updated = {
      ...existing,
      status: nextStatus,
      principal_paid: nextPrincipalPaid,
      interest_paid: nextInterestPaid,
      principal_paid_at: nextPrincipalPaidAt,
      interest_paid_at: nextInterestPaidAt,
      due_date: nextUnpaid
        ? nextUnpaid.due_date
        : nextInstallments[nextInstallments.length - 1]?.due_date || existing.due_date,
      installments: nextInstallments,
      updated_at: nowIso,
    };
    loans[idx] = updated;
    writeLoansStore(loans);

    const portfolio = buildPortfolio();
    return {
      loan: enrichLoan(updated, portfolio.today),
      payment_type: mode,
      summary: portfolio.summary,
      counts: portfolio.counts,
      today: portfolio.today,
    };
  },

  async toggleInstallment(loanId, installmentNo) {
    const targetNo = Number(installmentNo);
    const loans = readLoansStore();
    const idx = loans.findIndex((item) => item.id === loanId);
    if (idx === -1) {
      throw createHttpError(404, 'ไม่พบรายการเงินกู้');
    }

    const existing = loans[idx];
    const targetIdx = (existing.installments || []).findIndex(
      (inst) => Number(inst.installment_no) === targetNo
    );
    if (targetIdx === -1) {
      throw createHttpError(404, 'ไม่พบงวดชำระที่ต้องการอัปเดต');
    }

    const nowIso = new Date().toISOString();
    const nextInstallments = existing.installments.map((inst, i) => {
      if (i !== targetIdx) return inst;
      const nextStatus = inst.status === 'PAID' ? 'PENDING' : 'PAID';
      return {
        ...inst,
        status: nextStatus,
        paid_at: nextStatus === 'PAID' ? nowIso : null,
      };
    });

    const nextUnpaid = nextInstallments.find((inst) => inst.status !== 'PAID');
    const nextLoanStatus = nextUnpaid ? 'PENDING' : 'PAID';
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

    const updated = {
      ...existing,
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
    loans[idx] = updated;
    writeLoansStore(loans);

    const portfolio = buildPortfolio();
    const enrichedLoan = enrichLoan(updated, portfolio.today);
    const toggled = enrichedLoan.installments.find((inst) => inst.installment_no === targetNo);
    return {
      loan: enrichedLoan,
      toggled,
      summary: portfolio.summary,
      counts: portfolio.counts,
      today: portfolio.today,
    };
  },

  async deleteLoan(id) {
    const loans = readLoansStore();
    const next = loans.filter((item) => item.id !== id);
    if (next.length === loans.length) {
      throw createHttpError(404, 'ไม่พบรายการเงินกู้ที่ต้องการลบ');
    }
    writeLoansStore(next);

    const portfolio = buildPortfolio();
    return {
      deletedId: id,
      summary: portfolio.summary,
      counts: portfolio.counts,
      today: portfolio.today,
    };
  },

  async resetDemoData() {
    const seed = buildSeedLoans();
    writeLoansStore(seed);
    writeLogsStore([]);
    return buildPortfolio();
  },

  async triggerDemoDailyReminder(round = 'morning') {
    const normalizedRound = round === 'evening' ? 'evening' : 'morning';
    const today = getTodayBangkokClient();
    const tomorrow = addDaysYmd(today, 1);
    const loans = readLoansStore();
    const overdueItems = [];
    const dueTodayItems = [];
    const dueTomorrowItems = [];

    for (const loan of loans) {
      if (loan.status === 'PAID') continue;
      for (const inst of loan.installments || []) {
        if (inst.status === 'PAID') continue;
        const item = {
          loan_id: loan.id,
          borrower_name: loan.borrower_name,
          phone: loan.phone,
          guarantor_name: loan.guarantor_name,
          principal: loan.principal,
          interest: loan.interest,
          total_amount: loan.total_amount,
          installment_count: loan.installment_count || 1,
          principal_paid: Boolean(loan.principal_paid),
          interest_paid: Boolean(loan.interest_paid),
          installment_no: inst.installment_no,
          due_date: inst.due_date,
          amount: inst.amount,
        };
        if (inst.due_date < today) {
          overdueItems.push({ ...item, days_overdue: Math.max(1, diffDaysYmd(inst.due_date, today)) });
        } else if (inst.due_date === today) {
          dueTodayItems.push({ ...item, days_overdue: 0 });
        } else if (inst.due_date === tomorrow) {
          dueTomorrowItems.push({ ...item, days_overdue: 0 });
        }
      }
    }

    overdueItems.sort((a, b) => a.due_date.localeCompare(b.due_date) || b.amount - a.amount);
    dueTodayItems.sort((a, b) => b.amount - a.amount);
    dueTomorrowItems.sort((a, b) => b.amount - a.amount);

    if (
      overdueItems.length === 0 &&
      dueTodayItems.length === 0 &&
      dueTomorrowItems.length === 0
    ) {
      return {
        timezone: 'Asia/Bangkok',
        date: today,
        tomorrow,
        round: normalizedRound,
        skipped: true,
        sent: false,
        reason: 'ไม่มีงวดที่เกินกำหนด ครบกำหนดวันนี้ หรือครบกำหนดพรุ่งนี้',
        overdueCount: 0,
        dueTodayCount: 0,
        dueTomorrowCount: 0,
      };
    }

    const preview = appendLog(
      'daily_reminder',
      buildDailyReminderFlex({
        date: today,
        round: normalizedRound,
        overdueItems,
        dueTodayItems,
        dueTomorrowItems,
      }),
      {
        kind: 'daily_reminder',
        round: normalizedRound,
        date: today,
        overdueCount: overdueItems.length,
        dueTodayCount: dueTodayItems.length,
        dueTomorrowCount: dueTomorrowItems.length,
      }
    );

    return {
      timezone: 'Asia/Bangkok',
      date: today,
      tomorrow,
      round: normalizedRound,
      skipped: false,
      sent: false,
      simulated: true,
      overdueCount: overdueItems.length,
      dueTodayCount: dueTodayItems.length,
      dueTomorrowCount: dueTomorrowItems.length,
      preview,
    };
  },

  async getDemoLineLogs() {
    return {
      lineConfigured: false,
      logs: readLogsStore(),
    };
  },
  async listPasskeys() {
    return { passkeys: [] };
  },
  async getPasskeyRegisterOptions() {
    throw createHttpError(400, 'โหมดทดลองบนเบราว์เซอร์ไม่รองรับการผูกสแกนหน้า');
  },
  async verifyPasskeyRegister() {
    throw createHttpError(400, 'โหมดทดลองบนเบราว์เซอร์ไม่รองรับการผูกสแกนหน้า');
  },
  async deletePasskey() {
    throw createHttpError(400, 'โหมดทดลองบนเบราว์เซอร์ไม่รองรับการผูกสแกนหน้า');
  },
  async getPasskeyLoginOptions() {
    throw createHttpError(400, 'โหมดทดลองบนเบราว์เซอร์ไม่รองรับการผูกสแกนหน้า');
  },
  async verifyPasskeyLogin() {
    throw createHttpError(400, 'โหมดทดลองบนเบราว์เซอร์ไม่รองรับการผูกสแกนหน้า');
  },
};
