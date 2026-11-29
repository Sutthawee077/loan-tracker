const db = require('../config/db');
const {
  STATUS_LABELS,
  getTodayBangkok,
  isValidYmd,
  diffDaysYmd,
  computeLoanStatus,
} = require('../utils/date');

const STATUS_SORT_PRIORITY = {
  OVERDUE: 0,
  DUE_TODAY: 1,
  PENDING: 2,
  PAID: 3,
};

function enrichLoan(loan, today = getTodayBangkok()) {
  const displayStatus = computeLoanStatus(loan.status, loan.due_date, today);
  const daysOverdue = displayStatus === 'OVERDUE' ? diffDaysYmd(loan.due_date, today) : 0;
  const daysUntilDue = displayStatus === 'PENDING' ? diffDaysYmd(today, loan.due_date) : 0;

  return {
    ...loan,
    display_status: displayStatus,
    status_label: STATUS_LABELS[displayStatus],
    days_overdue: daysOverdue,
    days_until_due: daysUntilDue,
  };
}

function computeSummary(enrichedLoans) {
  let totalActivePrincipal = 0;
  let totalPendingReceivable = 0;
  let totalPendingInterest = 0;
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
      totalActivePrincipal += Number(loan.principal);
      totalPendingInterest += Number(loan.interest);
      totalPendingReceivable += Number(loan.total_amount);
    }

    if (loan.display_status === 'DUE_TODAY') {
      dueTodayCount += 1;
      dueTodayAmount += Number(loan.total_amount);
    } else if (loan.display_status === 'OVERDUE') {
      overdueCount += 1;
      overdueAmount += Number(loan.total_amount);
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
    if (priA !== priB) {
      return priA - priB;
    }
    if (a.display_status === 'PAID') {
      return String(b.updated_at).localeCompare(String(a.updated_at));
    }
    if (a.due_date !== b.due_date) {
      return a.due_date.localeCompare(b.due_date);
    }
    return String(b.created_at).localeCompare(String(a.created_at));
  });
}

function validateLoanInput(body = {}) {
  const borrowerName = typeof body.borrower_name === 'string' ? body.borrower_name.trim() : '';
  const phoneRaw = body.phone !== undefined && body.phone !== null ? String(body.phone).trim() : '';
  const guarantorName = typeof body.guarantor_name === 'string' ? body.guarantor_name.trim() : '';
  const principal = Number(body.principal);
  const interest = Number(body.interest);
  const loanDate = typeof body.loan_date === 'string' ? body.loan_date.trim() : '';
  const dueDate = typeof body.due_date === 'string' ? body.due_date.trim() : '';
  const status = body.status === undefined ? 'PENDING' : String(body.status).trim().toUpperCase();

  if (!borrowerName || borrowerName.length > 150) {
    return { valid: false, error: 'กรุณาระบุชื่อคนกู้ (ไม่เกิน 150 ตัวอักษร)' };
  }
  if (!phoneRaw || phoneRaw.length > 20 || !/^[0-9+\-\s()]{6,20}$/.test(phoneRaw)) {
    return { valid: false, error: 'กรุณาระบุเบอร์โทรให้ถูกต้อง' };
  }
  if (!guarantorName || guarantorName.length > 150) {
    return { valid: false, error: 'กรุณาระบุชื่อคนค้ำประกัน (ไม่เกิน 150 ตัวอักษร)' };
  }
  if (!Number.isFinite(principal) || principal < 0 || principal > 9999999999.99) {
    return { valid: false, error: 'เงินต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป' };
  }
  if (!Number.isFinite(interest) || interest < 0 || interest > 9999999999.99) {
    return { valid: false, error: 'ดอกเบี้ยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป' };
  }
  if (!isValidYmd(loanDate)) {
    return { valid: false, error: 'รูปแบบวันที่กู้ไม่ถูกต้อง (YYYY-MM-DD)' };
  }
  if (!isValidYmd(dueDate)) {
    return { valid: false, error: 'รูปแบบวันที่ต้องคืนไม่ถูกต้อง (YYYY-MM-DD)' };
  }
  if (dueDate < loanDate) {
    return { valid: false, error: 'วันที่ต้องคืนต้องไม่น้อยกว่าวันที่กู้' };
  }
  if (status !== 'PENDING' && status !== 'PAID') {
    return { valid: false, error: 'สถานะต้องเป็น PENDING หรือ PAID เท่านั้น' };
  }

  return {
    valid: true,
    data: {
      borrower_name: borrowerName,
      phone: phoneRaw,
      guarantor_name: guarantorName,
      principal: Number(principal.toFixed(2)),
      interest: Number(interest.toFixed(2)),
      loan_date: loanDate,
      due_date: dueDate,
      status,
    },
  };
}

async function getPortfolio({ search = '', status = 'ALL' } = {}) {
  const today = getTodayBangkok();
  const rawLoans = await db.findAllLoans();
  const enriched = rawLoans.map((loan) => enrichLoan(loan, today));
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

async function createLoan(body) {
  const check = validateLoanInput(body);
  if (!check.valid) {
    const err = new Error(check.error);
    err.status = 400;
    throw err;
  }

  const inserted = await db.insertLoan(check.data);
  const portfolio = await getPortfolio();
  return {
    loan: enrichLoan(inserted, portfolio.today),
    summary: portfolio.summary,
    counts: portfolio.counts,
    today: portfolio.today,
  };
}

async function editLoan(id, body) {
  const check = validateLoanInput(body);
  if (!check.valid) {
    const err = new Error(check.error);
    err.status = 400;
    throw err;
  }

  const updated = await db.updateLoan(id, check.data);
  if (!updated) {
    const err = new Error('ไม่พบรายการเงินกู้ที่ต้องการแก้ไข');
    err.status = 404;
    throw err;
  }

  const portfolio = await getPortfolio();
  return {
    loan: enrichLoan(updated, portfolio.today),
    summary: portfolio.summary,
    counts: portfolio.counts,
    today: portfolio.today,
  };
}

async function closeLoan(id) {
  const updated = await db.markLoanPaid(id);
  if (!updated) {
    const err = new Error('ไม่พบรายการเงินกู้ที่ต้องการปิดยอด');
    err.status = 404;
    throw err;
  }

  const portfolio = await getPortfolio();
  return {
    loan: enrichLoan(updated, portfolio.today),
    summary: portfolio.summary,
    counts: portfolio.counts,
    today: portfolio.today,
  };
}

async function removeLoan(id) {
  const deleted = await db.deleteLoan(id);
  if (!deleted) {
    const err = new Error('ไม่พบรายการเงินกู้ที่ต้องการลบ');
    err.status = 404;
    throw err;
  }

  const portfolio = await getPortfolio();
  return {
    deletedId: id,
    summary: portfolio.summary,
    counts: portfolio.counts,
    today: portfolio.today,
  };
}

async function getDailyReminderCandidates() {
  const today = getTodayBangkok();
  const rows = await db.findLoansForDailyReminder(today);
  const enriched = rows.map((row) => enrichLoan(row, today));

  const overdue = enriched.filter((loan) => loan.display_status === 'OVERDUE');
  const dueToday = enriched.filter((loan) => loan.display_status === 'DUE_TODAY');

  return {
    date: today,
    overdue,
    dueToday,
  };
}

module.exports = {
  enrichLoan,
  computeSummary,
  validateLoanInput,
  getPortfolio,
  createLoan,
  editLoan,
  closeLoan,
  removeLoan,
  getDailyReminderCandidates,
};
