const db = require('../config/db');
const {
  STATUS_LABELS,
  getTodayBangkok,
  addDaysYmd,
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

function enrichInstallment(inst, today = getTodayBangkok()) {
  const displayStatus = computeLoanStatus(inst.status, inst.due_date, today);
  const daysOverdue = displayStatus === 'OVERDUE' ? diffDaysYmd(inst.due_date, today) : 0;
  const daysUntilDue = displayStatus === 'PENDING' ? diffDaysYmd(today, inst.due_date) : 0;

  return {
    ...inst,
    display_status: displayStatus,
    status_label: inst.status === 'PAID' ? 'ชำระแล้ว' : STATUS_LABELS[displayStatus],
    days_overdue: daysOverdue,
    days_until_due: daysUntilDue,
  };
}

const VALID_PAYMENT_TYPES = new Set(['PRINCIPAL', 'INTEREST', 'BOTH']);

function enrichLoan(loan, today = getTodayBangkok()) {
  const installments = (loan.installments || []).map((inst) => enrichInstallment(inst, today));
  const installmentCount = Number(loan.installment_count || installments.length || 1);
  const paidInstallmentsCount = installments.filter((inst) => inst.status === 'PAID').length;
  const principalPaid = loan.status === 'PAID' ? true : Boolean(loan.principal_paid);
  const interestPaid = loan.status === 'PAID' ? true : Boolean(loan.interest_paid);

  const unpaidSum = Number(
    installments
      .filter((inst) => inst.status !== 'PAID')
      .reduce((sum, inst) => sum + Number(inst.amount), 0)
      .toFixed(2)
  );
  const totalAmount = Number(loan.total_amount || 0);
  const principal = Number(loan.principal || 0);
  const remainingAmount =
    loan.status === 'PAID' || (principalPaid && interestPaid)
      ? 0
      : Number(Math.max(0, Math.min(totalAmount, unpaidSum)).toFixed(2));
  const paidAmount = Number(Math.max(0, totalAmount - remainingAmount).toFixed(2));

  let remainingPrincipal = 0;
  let remainingInterest = 0;
  if (remainingAmount > 0) {
    if (principalPaid && !interestPaid) {
      remainingPrincipal = 0;
      remainingInterest = remainingAmount;
    } else if (!principalPaid && interestPaid) {
      remainingPrincipal = remainingAmount;
      remainingInterest = 0;
    } else if (totalAmount > 0) {
      remainingPrincipal = Number(((remainingAmount * principal) / totalAmount).toFixed(2));
      remainingInterest = Number(Math.max(0, remainingAmount - remainingPrincipal).toFixed(2));
    }
  }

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

  const displayStatus = computeLoanStatus(loan.status, nextDueDate, today);
  const daysOverdue = displayStatus === 'OVERDUE' ? diffDaysYmd(nextDueDate, today) : 0;
  const daysUntilDue = displayStatus === 'PENDING' ? diffDaysYmd(today, nextDueDate) : 0;

  return {
    ...loan,
    principal_paid: principalPaid,
    interest_paid: interestPaid,
    principal_paid_at: loan.principal_paid_at || null,
    interest_paid_at: loan.interest_paid_at || null,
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
    days_overdue: daysOverdue,
    days_until_due: daysUntilDue,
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
  const installmentCount =
    body.installment_count === undefined ? 1 : Number(body.installment_count);
  const noteRaw =
    body.note === undefined || body.note === null ? '' : String(body.note).trim();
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
  if (!Number.isInteger(installmentCount) || installmentCount < 1 || installmentCount > 60) {
    return { valid: false, error: 'จำนวนงวดต้องเป็นเลขจำนวนเต็มระหว่าง 1 ถึง 60 งวด' };
  }
  if (noteRaw.length > 1000) {
    return { valid: false, error: 'หมายเหตุต้องไม่เกิน 1,000 ตัวอักษร' };
  }
  if (!isValidYmd(loanDate)) {
    return { valid: false, error: 'รูปแบบวันที่กู้ไม่ถูกต้อง (YYYY-MM-DD)' };
  }
  if (!isValidYmd(dueDate)) {
    return { valid: false, error: 'รูปแบบวันที่ต้องคืนไม่ถูกต้อง (YYYY-MM-DD)' };
  }
  if (dueDate < loanDate) {
    return { valid: false, error: 'วันที่ครบกำหนดต้องไม่น้อยกว่าวันที่กู้' };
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
      installment_count: installmentCount,
      loan_date: loanDate,
      due_date: dueDate,
      note: noteRaw,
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

async function closeLoan(id, paymentType = 'BOTH') {
  const normalizedType =
    paymentType === undefined || paymentType === null || paymentType === ''
      ? 'BOTH'
      : String(paymentType).trim().toUpperCase();

  if (!VALID_PAYMENT_TYPES.has(normalizedType)) {
    const err = new Error('รูปแบบการปิดยอดไม่ถูกต้อง (ต้องเป็น PRINCIPAL, INTEREST หรือ BOTH)');
    err.status = 400;
    throw err;
  }

  const updated = await db.markLoanPaid(id, normalizedType);
  if (!updated) {
    const err = new Error('ไม่พบรายการเงินกู้ที่ต้องการปิดยอด');
    err.status = 404;
    throw err;
  }

  const portfolio = await getPortfolio();
  return {
    loan: enrichLoan(updated, portfolio.today),
    payment_type: normalizedType,
    summary: portfolio.summary,
    counts: portfolio.counts,
    today: portfolio.today,
  };
}

async function toggleInstallment(loanId, installmentNo) {
  const result = await db.toggleInstallmentStatus(loanId, installmentNo);
  if (!result.loan || !result.toggled) {
    const err = new Error('ไม่พบงวดชำระที่ต้องการอัปเดต');
    err.status = 404;
    throw err;
  }

  const portfolio = await getPortfolio();
  return {
    loan: enrichLoan(result.loan, portfolio.today),
    toggled: enrichInstallment(result.toggled, portfolio.today),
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
  const tomorrow = addDaysYmd(today, 1);
  const rows = await db.findInstallmentsForDailyReminder(today, { includeTomorrow: true });

  const overdueItems = [];
  const dueTodayItems = [];
  const dueTomorrowItems = [];

  for (const item of rows) {
    if (item.due_date < today) {
      overdueItems.push({
        ...item,
        days_overdue: Math.max(1, diffDaysYmd(item.due_date, today)),
      });
    } else if (item.due_date === today) {
      dueTodayItems.push({
        ...item,
        days_overdue: 0,
      });
    } else if (item.due_date === tomorrow) {
      dueTomorrowItems.push({
        ...item,
        days_overdue: 0,
      });
    }
  }

  return {
    date: today,
    tomorrow,
    overdueItems,
    dueTodayItems,
    dueTomorrowItems,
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
  toggleInstallment,
  removeLoan,
  getDailyReminderCandidates,
};
