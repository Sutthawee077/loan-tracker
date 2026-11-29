const BANGKOK_TZ = 'Asia/Bangkok';

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const STATUS_LABELS = {
  PENDING: 'รอชำระ',
  DUE_TODAY: 'ครบกำหนดวันนี้',
  OVERDUE: 'เกินกำหนด',
  PAID: 'ปิดยอดแล้ว',
};

/**
 * Returns today's calendar date in Asia/Bangkok as 'YYYY-MM-DD'.
 */
function getTodayBangkok() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Returns current date & time formatted in Thai for Asia/Bangkok.
 */
function getNowBangkokFormatted() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const ymd = `${map.year}-${map.month}-${map.day}`;
  return `${formatThaiDate(ymd)} ${map.hour}:${map.minute} น.`;
}

/**
 * Validates 'YYYY-MM-DD' format and ensures the calendar date actually exists.
 */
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

/**
 * Formats 'YYYY-MM-DD' into Thai short date (e.g. '29 พ.ย. 2569') without local timezone drift.
 */
function formatThaiDate(ymd) {
  if (!isValidYmd(ymd)) {
    return String(ymd || '');
  }
  const [y, m, d] = ymd.split('-').map(Number);
  const thaiYear = y + 543;
  return `${d} ${THAI_SHORT_MONTHS[m - 1]} ${thaiYear}`;
}

/**
 * Adds deltaDays to a 'YYYY-MM-DD' string using pure UTC arithmetic.
 */
function addDaysYmd(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns whole-day difference (toYmd - fromYmd).
 */
function diffDaysYmd(fromYmd, toYmd) {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const msPerDay = 86400000;
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / msPerDay);
}

/**
 * Derives display status dynamically from stored status ('PENDING' | 'PAID') and due_date in Asia/Bangkok.
 */
function computeLoanStatus(storedStatus, dueDate, today = getTodayBangkok()) {
  if (storedStatus === 'PAID') {
    return 'PAID';
  }
  if (dueDate < today) {
    return 'OVERDUE';
  }
  if (dueDate === today) {
    return 'DUE_TODAY';
  }
  return 'PENDING';
}

module.exports = {
  BANGKOK_TZ,
  STATUS_LABELS,
  getTodayBangkok,
  getNowBangkokFormatted,
  isValidYmd,
  formatThaiDate,
  addDaysYmd,
  diffDaysYmd,
  computeLoanStatus,
};
