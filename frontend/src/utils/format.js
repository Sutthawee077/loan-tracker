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

export function formatCurrency(value) {
  const num = Number(value || 0);
  return `฿${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatThaiDate(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return ymd || '-';
  }
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${THAI_SHORT_MONTHS[m - 1]} ${y + 543}`;
}

export function getTodayBangkokClient() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getNowBangkokFormatted() {
  return formatBangkokDateTime(new Date().toISOString());
}

export function formatBangkokDateTime(isoString) {
  if (!isoString) return '-';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);

  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const ymd = `${map.year}-${map.month}-${map.day}`;
  return `${formatThaiDate(ymd)} ${map.hour}:${map.minute} น.`;
}

export function addDaysYmd(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function addMonthsYmd(ymd, monthsToAdd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return ymd;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const lastDayOfMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(d, lastDayOfMonth);

  const yy = String(targetYear).padStart(4, '0');
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(targetDay).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function generateInstallmentSchedule({
  totalAmount,
  installmentCount = 1,
  firstDueDate,
}) {
  const count = Math.max(1, Math.min(60, Math.floor(Number(installmentCount) || 1)));
  const totalSatang = Math.round(Number(totalAmount || 0) * 100);
  const baseSatang = Math.floor(totalSatang / count);

  const items = [];
  for (let i = 1; i <= count; i += 1) {
    const amountSatang =
      i === count ? totalSatang - baseSatang * (count - 1) : baseSatang;
    items.push({
      installment_no: i,
      due_date: addMonthsYmd(firstDueDate, i - 1),
      amount: Number((amountSatang / 100).toFixed(2)),
    });
  }
  return items;
}

export function diffDaysYmd(fromYmd, toYmd) {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

export function formatTelHref(phone) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}
