import {
  formatCurrency,
  formatThaiDate,
  getTodayBangkokClient,
  getNowBangkokFormatted,
  addDaysYmd,
  diffDaysYmd,
} from '../utils/format';

const LOANS_STORAGE_KEY = 'loan_tracker_static_loans_v1';
const LINE_LOGS_STORAGE_KEY = 'loan_tracker_static_line_logs_v1';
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

function buildSeedLoans() {
  const today = getTodayBangkokClient();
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
    id: createId(),
    ...item,
    total_amount: Number((item.principal + item.interest).toFixed(2)),
    created_at: nowIso,
    updated_at: nowIso,
  }));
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

function enrichLoan(loan, today = getTodayBangkokClient()) {
  const displayStatus = computeDisplayStatus(loan.status, loan.due_date, today);
  return {
    ...loan,
    display_status: displayStatus,
    status_label: STATUS_LABELS[displayStatus],
    days_overdue: displayStatus === 'OVERDUE' ? diffDaysYmd(loan.due_date, today) : 0,
    days_until_due: displayStatus === 'PENDING' ? diffDaysYmd(today, loan.due_date) : 0,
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
  if (!isValidYmd(loanDate) || !isValidYmd(dueDate)) {
    throw createHttpError(400, 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)');
  }
  if (dueDate < loanDate) {
    throw createHttpError(400, 'วันที่ต้องคืนต้องไม่น้อยกว่าวันที่กู้');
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
    loan_date: loanDate,
    due_date: dueDate,
    status,
  };
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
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

function buildLoanCreatedFlex(loan) {
  return {
    type: 'flex',
    altText: `บันทึกเงินกู้ใหม่: ${loan.borrower_name} ยอดรวม ${formatCurrency(loan.total_amount)} ครบกำหนด ${formatThaiDate(loan.due_date)}`,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#0F766E',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: 'บันทึกเงินกู้ใหม่', color: '#CCFBF1', size: 'xs', weight: 'bold' },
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
          buildKeyValueRow('ยอดรวมต้องคืน', formatCurrency(loan.total_amount), '#0F766E', true),
          { type: 'separator', margin: 'md', color: '#E7E5E0' },
          buildKeyValueRow('วันที่กู้', formatThaiDate(loan.loan_date)),
          buildKeyValueRow('วันที่ต้องคืน', formatThaiDate(loan.due_date), '#B45309', true),
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        backgroundColor: '#F7F6F3',
        contents: [
          { type: 'text', text: `แจ้งเตือนอัตโนมัติ • ${getNowBangkokFormatted()}`, size: 'xxs', color: '#78716C', align: 'center' },
        ],
      },
    },
  };
}

function buildReminderItemBox(loan, accentColor, noteText) {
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
          { type: 'text', text: loan.borrower_name, size: 'sm', weight: 'bold', color: '#1C1917', flex: 6, wrap: true },
          { type: 'text', text: formatCurrency(loan.total_amount), size: 'sm', weight: 'bold', color: accentColor, align: 'end', flex: 4 },
        ],
      },
      {
        type: 'box',
        layout: 'horizontal',
        margin: 'xs',
        contents: [
          { type: 'text', text: `โทร ${loan.phone} • ค้ำ: ${loan.guarantor_name}`, size: 'xs', color: '#57534E', flex: 7, wrap: true },
          { type: 'text', text: noteText, size: 'xs', color: accentColor, align: 'end', flex: 3 },
        ],
      },
    ],
  };
}

function buildDailyReminderFlex({ date, overdue, dueToday }) {
  const overdueTotal = overdue.reduce((sum, item) => sum + Number(item.total_amount), 0);
  const dueTodayTotal = dueToday.reduce((sum, item) => sum + Number(item.total_amount), 0);
  const grandTotal = overdueTotal + dueTodayTotal;
  const bodyContents = [];

  if (overdue.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: 'none',
      contents: [
        { type: 'text', text: `เกินกำหนด (${overdue.length} รายการ)`, size: 'sm', weight: 'bold', color: '#DC2626', flex: 6 },
        { type: 'text', text: formatCurrency(overdueTotal), size: 'sm', weight: 'bold', color: '#DC2626', align: 'end', flex: 4 },
      ],
    });
    for (const loan of overdue) {
      const daysOver = Math.max(1, diffDaysYmd(loan.due_date, date));
      bodyContents.push(buildReminderItemBox(loan, '#DC2626', `เกิน ${daysOver} วัน`));
    }
  }

  if (overdue.length > 0 && dueToday.length > 0) {
    bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
  }

  if (dueToday.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: overdue.length > 0 ? 'lg' : 'none',
      contents: [
        { type: 'text', text: `ครบกำหนดวันนี้ (${dueToday.length} รายการ)`, size: 'sm', weight: 'bold', color: '#B45309', flex: 6 },
        { type: 'text', text: formatCurrency(dueTodayTotal), size: 'sm', weight: 'bold', color: '#B45309', align: 'end', flex: 4 },
      ],
    });
    for (const loan of dueToday) {
      bodyContents.push(buildReminderItemBox(loan, '#B45309', 'ครบกำหนดวันนี้'));
    }
  }

  bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
  bodyContents.push({
    type: 'box',
    layout: 'horizontal',
    margin: 'md',
    contents: [
      { type: 'text', text: 'รวมยอดต้องติดตามทั้งหมด', size: 'sm', weight: 'bold', color: '#1C1917', flex: 6 },
      { type: 'text', text: formatCurrency(grandTotal), size: 'md', weight: 'bold', color: '#0F766E', align: 'end', flex: 4 },
    ],
  });

  return {
    type: 'flex',
    altText: `สรุปยอดค้างชำระ ${formatThaiDate(date)}: เกินกำหนด ${overdue.length} ราย, ครบกำหนดวันนี้ ${dueToday.length} ราย (รวม ${formatCurrency(grandTotal)})`,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#1C1917',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: 'สรุปแจ้งเตือนประจำวัน (08:00 น.)', color: '#D6D3D1', size: 'xs', weight: 'bold' },
          { type: 'text', text: `ประจำวันที่ ${formatThaiDate(date)}`, color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'xs' },
        ],
      },
      body: { type: 'box', layout: 'vertical', paddingAll: '16px', contents: bodyContents },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        backgroundColor: '#F7F6F3',
        contents: [
          { type: 'text', text: `รวมทั้งหมด ${overdue.length + dueToday.length} รายการ • Asia/Bangkok`, size: 'xxs', color: '#78716C', align: 'center' },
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
    const newLoan = {
      id: createId(),
      ...valid,
      total_amount: Number((valid.principal + valid.interest).toFixed(2)),
      created_at: nowIso,
      updated_at: nowIso,
    };

    const loans = readLoansStore();
    loans.unshift(newLoan);
    writeLoansStore(loans);

    const preview = appendLog('loan_created', buildLoanCreatedFlex(newLoan), {
      kind: 'loan_created',
      loanId: newLoan.id,
      borrowerName: newLoan.borrower_name,
    });
    const portfolio = buildPortfolio();

    return {
      loan: enrichLoan(newLoan, portfolio.today),
      summary: portfolio.summary,
      counts: portfolio.counts,
      today: portfolio.today,
      lineNotification: { sent: false, simulated: true, preview },
    };
  },

  async updateLoan(id, body) {
    const valid = validatePayload(body);
    const loans = readLoansStore();
    const idx = loans.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw createHttpError(404, 'ไม่พบรายการเงินกู้ที่ต้องการแก้ไข');
    }

    const updated = {
      ...loans[idx],
      ...valid,
      total_amount: Number((valid.principal + valid.interest).toFixed(2)),
      updated_at: new Date().toISOString(),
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

  async markLoanPaid(id) {
    const loans = readLoansStore();
    const idx = loans.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw createHttpError(404, 'ไม่พบรายการเงินกู้ที่ต้องการปิดยอด');
    }

    const updated = {
      ...loans[idx],
      status: 'PAID',
      updated_at: new Date().toISOString(),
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

  async triggerDemoDailyReminder() {
    const today = getTodayBangkokClient();
    const enriched = readLoansStore().map((item) => enrichLoan(item, today));
    const overdue = enriched.filter((loan) => loan.display_status === 'OVERDUE');
    const dueToday = enriched.filter((loan) => loan.display_status === 'DUE_TODAY');

    if (overdue.length === 0 && dueToday.length === 0) {
      return {
        timezone: 'Asia/Bangkok',
        date: today,
        skipped: true,
        sent: false,
        reason: 'ไม่มีรายการครบกำหนดวันนี้หรือเกินกำหนด',
        overdueCount: 0,
        dueTodayCount: 0,
      };
    }

    const preview = appendLog(
      'daily_reminder',
      buildDailyReminderFlex({ date: today, overdue, dueToday }),
      { kind: 'daily_reminder', date: today, overdueCount: overdue.length, dueTodayCount: dueToday.length }
    );

    return {
      timezone: 'Asia/Bangkok',
      date: today,
      skipped: false,
      sent: false,
      simulated: true,
      overdueCount: overdue.length,
      dueTodayCount: dueToday.length,
      preview,
    };
  },

  async getDemoLineLogs() {
    return {
      lineConfigured: false,
      logs: readLogsStore(),
    };
  },
};
