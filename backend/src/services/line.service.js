const crypto = require('crypto');
const { formatThaiDate, getNowBangkokFormatted } = require('../utils/date');

const LINE_PUSH_ENDPOINT = 'https://api.line.me/v2/bot/message/push';
const LINE_REPLY_ENDPOINT = 'https://api.line.me/v2/bot/message/reply';
const MAX_LOGS = 25;
const lineLogs = [];

function isLineConfigured() {
  const token = (process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();
  const targetId = (process.env.LINE_TARGET_ID || '').trim();
  return Boolean(token && targetId);
}

function formatBaht(value) {
  const num = Number(value || 0);
  return `฿${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function recordLog(entry) {
  lineLogs.unshift(entry);
  if (lineLogs.length > MAX_LOGS) {
    lineLogs.length = MAX_LOGS;
  }
}

function getLineLogs() {
  return [...lineLogs];
}

function clearLineLogs() {
  lineLogs.length = 0;
}

function buildKeyValueRow(label, value, valueColor = '#1C1917', bold = false) {
  return {
    type: 'box',
    layout: 'horizontal',
    margin: 'sm',
    contents: [
      {
        type: 'text',
        text: label,
        size: 'sm',
        color: '#57534E',
        flex: 4,
      },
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

function resolveAppWebUrl() {
  const raw = (
    process.env.APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ''
  ).trim();
  if (!raw) return '';
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:') return '';
    parsed.searchParams.set('openExternalBrowser', '1');
    return parsed.toString();
  } catch {
    return '';
  }
}

function buildOpenWebButton(label = 'ดูรายละเอียดเพิ่มเติม') {
  const uri = resolveAppWebUrl();
  if (!uri) return null;
  return {
    type: 'button',
    style: 'primary',
    color: '#0F766E',
    height: 'sm',
    action: {
      type: 'uri',
      label,
      uri,
    },
  };
}

function buildLoanCreatedFlexMessage(loan) {
  const count = Number(loan.installment_count || 1);
  const openWebBtn = buildOpenWebButton('ดูรายละเอียดเพิ่มเติม');
  const firstInst = loan.installments && loan.installments[0];
  const lastInst =
    loan.installments && loan.installments[loan.installments.length - 1];
  const firstDue = firstInst ? firstInst.due_date : loan.due_date;
  const firstAmount = firstInst ? firstInst.amount : loan.total_amount;
  const lastDue = lastInst ? lastInst.due_date : loan.due_date;

  const scheduleRows =
    count > 1
      ? [
          buildKeyValueRow('วันที่กู้', formatThaiDate(loan.loan_date)),
          buildKeyValueRow(
            'แผนการผ่อน',
            `${count} งวด • งวดละ ${formatBaht(firstAmount)}`,
            '#1C1917',
            true
          ),
          buildKeyValueRow(
            `งวดที่ 1/${count}`,
            `${formatThaiDate(firstDue)} (${formatBaht(firstAmount)})`,
            '#B45309',
            true
          ),
          buildKeyValueRow('ครบสัญญาทั้งหมด', formatThaiDate(lastDue)),
        ]
      : [
          buildKeyValueRow('วันที่กู้', formatThaiDate(loan.loan_date)),
          buildKeyValueRow('วันที่ต้องคืน', formatThaiDate(firstDue), '#B45309', true),
        ];

  const bubble = {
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
        {
          type: 'text',
          text: loan.borrower_name,
          color: '#FFFFFF',
          size: 'lg',
          weight: 'bold',
          margin: 'xs',
          wrap: true,
        },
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
        buildKeyValueRow('เงินต้น', formatBaht(loan.principal)),
        buildKeyValueRow('ดอกเบี้ย', formatBaht(loan.interest)),
        buildKeyValueRow('ยอดรวมทั้งสัญญา', formatBaht(loan.total_amount), '#0F766E', true),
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
        ...(openWebBtn ? [openWebBtn] : []),
        {
          type: 'text',
          text: `แจ้งเตือนอัตโนมัติ • ${getNowBangkokFormatted()}`,
          size: 'xxs',
          color: '#78716C',
          align: 'center',
        },
      ],
    },
  };

  const altText =
    count > 1
      ? `บันทึกเงินกู้ใหม่: ${loan.borrower_name} ผ่อน ${count} งวด งวดที่ 1/${count} เก็บ ${formatBaht(firstAmount)} (${formatThaiDate(firstDue)})`
      : `บันทึกเงินกู้ใหม่: ${loan.borrower_name} ยอดรวม ${formatBaht(loan.total_amount)} ครบกำหนด ${formatThaiDate(firstDue)}`;

  return {
    type: 'flex',
    altText,
    contents: bubble,
  };
}

function buildReminderItemBox(item, accentColor, mode = 'today') {
  const count = Number(item.installment_count || 1);
  const roundBadge =
    count > 1
      ? `งวดที่ ${item.installment_no}/${count}`
      : 'จ่ายครั้งเดียว';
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
        : `${roundBadge} รอบนี้เก็บ ${formatBaht(item.amount)}${settlementNote}`;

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
          {
            type: 'text',
            text: item.borrower_name,
            size: 'sm',
            weight: 'bold',
            color: '#1C1917',
            flex: 6,
            wrap: true,
          },
          {
            type: 'text',
            text: formatBaht(item.amount),
            size: 'sm',
            weight: 'bold',
            color: accentColor,
            align: 'end',
            flex: 4,
          },
        ],
      },
      {
        type: 'box',
        layout: 'horizontal',
        margin: 'xs',
        contents: [
          {
            type: 'text',
            text: roundActionText,
            size: 'xs',
            weight: 'bold',
            color: accentColor,
            flex: 1,
            wrap: true,
          },
        ],
      },
      {
        type: 'box',
        layout: 'horizontal',
        margin: 'xs',
        contents: [
          {
            type: 'text',
            text: `โทร ${item.phone} • ค้ำ: ${item.guarantor_name}`,
            size: 'xs',
            color: '#57534E',
            flex: 1,
            wrap: true,
          },
        ],
      },
    ],
  };
}

function buildDailyReminderFlexMessage({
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
  const openWebBtn = buildOpenWebButton('ดูรายละเอียดเพิ่มเติม');

  const bodyContents = [];
  let hasSection = false;

  if (overdueItems.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: 'none',
      contents: [
        {
          type: 'text',
          text: `เกินกำหนด (${overdueItems.length} งวด)`,
          size: 'sm',
          weight: 'bold',
          color: '#DC2626',
          flex: 6,
        },
        {
          type: 'text',
          text: formatBaht(overdueTotal),
          size: 'sm',
          weight: 'bold',
          color: '#DC2626',
          align: 'end',
          flex: 4,
        },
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
        {
          type: 'text',
          text: `ครบกำหนดวันนี้ (${dueTodayItems.length} งวด)`,
          size: 'sm',
          weight: 'bold',
          color: '#B45309',
          flex: 6,
        },
        {
          type: 'text',
          text: formatBaht(dueTodayTotal),
          size: 'sm',
          weight: 'bold',
          color: '#B45309',
          align: 'end',
          flex: 4,
        },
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
        {
          type: 'text',
          text: `ครบกำหนดพรุ่งนี้ • ล่วงหน้า 1 วัน (${dueTomorrowItems.length} งวด)`,
          size: 'sm',
          weight: 'bold',
          color: '#0F766E',
          flex: 7,
          wrap: true,
        },
        {
          type: 'text',
          text: formatBaht(dueTomorrowTotal),
          size: 'sm',
          weight: 'bold',
          color: '#0F766E',
          align: 'end',
          flex: 3,
        },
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
      {
        type: 'text',
        text: 'รวมยอดต้องเก็บวันนี้และค้าง',
        size: 'sm',
        weight: 'bold',
        color: '#1C1917',
        flex: 6,
      },
      {
        type: 'text',
        text: formatBaht(collectNowTotal),
        size: 'md',
        weight: 'bold',
        color: '#0F766E',
        align: 'end',
        flex: 4,
      },
    ],
  });

  if (dueTomorrowItems.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: 'sm',
      contents: [
        {
          type: 'text',
          text: 'ยอดเตรียมเก็บพรุ่งนี้ (ล่วงหน้า 1 วัน)',
          size: 'xs',
          color: '#57534E',
          flex: 6,
          wrap: true,
        },
        {
          type: 'text',
          text: formatBaht(dueTomorrowTotal),
          size: 'xs',
          weight: 'bold',
          color: '#0F766E',
          align: 'end',
          flex: 4,
        },
      ],
    });
  }

  const bubble = {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#1C1917',
      paddingAll: '16px',
      contents: [
        {
          type: 'text',
          text: roundHeader,
          color: '#D6D3D1',
          size: 'xs',
          weight: 'bold',
        },
        {
          type: 'text',
          text: `ประจำวันที่ ${formatThaiDate(date)}`,
          color: '#FFFFFF',
          size: 'lg',
          weight: 'bold',
          margin: 'xs',
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '16px',
      contents: bodyContents,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '12px',
      backgroundColor: '#F7F6F3',
      contents: [
        ...(openWebBtn ? [openWebBtn] : []),
        {
          type: 'text',
          text: `รวมทั้งหมด ${totalCount} งวด • Asia/Bangkok`,
          size: 'xxs',
          color: '#78716C',
          align: 'center',
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: `สรุปเก็บรอบ${roundShort} ${formatThaiDate(date)}: เกินกำหนด ${overdueItems.length}, วันนี้ ${dueTodayItems.length}, พรุ่งนี้ ${dueTomorrowItems.length} (เก็บวันนี้/ค้าง ${formatBaht(collectNowTotal)})`,
    contents: bubble,
  };
}

async function pushLineMessage(messages, meta = {}) {
  const primary = messages[0];
  const baseEntry = {
    id: crypto.randomUUID(),
    kind: meta.kind || 'push',
    altText: primary?.altText || '',
    message: primary,
    meta,
    createdAtBangkok: getNowBangkokFormatted(),
    createdAtIso: new Date().toISOString(),
  };

  if (!isLineConfigured()) {
    const previewEntry = {
      ...baseEntry,
      mode: 'demo_preview',
      sent: false,
      simulated: true,
    };
    recordLog(previewEntry);
    console.log(`[LINE Demo Preview] ${previewEntry.kind}: ${previewEntry.altText}`);
    return {
      sent: false,
      simulated: true,
      preview: previewEntry,
    };
  }

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN.trim();
  const targetId = process.env.LINE_TARGET_ID.trim();

  try {
    const response = await fetch(LINE_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: targetId,
        messages,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[LINE API Error] HTTP ${response.status}: ${errorBody}`);
      const failedEntry = {
        ...baseEntry,
        mode: 'live',
        sent: false,
        simulated: false,
        error: `LINE API HTTP ${response.status}`,
      };
      recordLog(failedEntry);
      return {
        sent: false,
        simulated: false,
        error: failedEntry.error,
        preview: failedEntry,
      };
    }

    const liveEntry = {
      ...baseEntry,
      mode: 'live',
      sent: true,
      simulated: false,
    };
    recordLog(liveEntry);
    return {
      sent: true,
      simulated: false,
      preview: liveEntry,
    };
  } catch (err) {
    console.error('[LINE API Exception]', err);
    const failedEntry = {
      ...baseEntry,
      mode: 'live',
      sent: false,
      simulated: false,
      error: err.message || 'LINE request failed',
    };
    recordLog(failedEntry);
    return {
      sent: false,
      simulated: false,
      error: failedEntry.error,
      preview: failedEntry,
    };
  }
}

async function sendLoanCreatedNotification(loan) {
  const flexMessage = buildLoanCreatedFlexMessage(loan);
  return pushLineMessage([flexMessage], {
    kind: 'loan_created',
    loanId: loan.id,
    borrowerName: loan.borrower_name,
    installmentCount: loan.installment_count,
    totalAmount: loan.total_amount,
    dueDate: loan.due_date,
  });
}

async function sendDailyReminderNotification({
  date,
  round = 'morning',
  overdueItems = [],
  dueTodayItems = [],
  dueTomorrowItems = [],
}) {
  if (
    overdueItems.length === 0 &&
    dueTodayItems.length === 0 &&
    dueTomorrowItems.length === 0
  ) {
    return {
      skipped: true,
      sent: false,
      round,
      reason: 'ไม่มีงวดที่เกินกำหนด ครบกำหนดวันนี้ หรือครบกำหนดพรุ่งนี้',
      overdueCount: 0,
      dueTodayCount: 0,
      dueTomorrowCount: 0,
    };
  }

  const flexMessage = buildDailyReminderFlexMessage({
    date,
    round,
    overdueItems,
    dueTodayItems,
    dueTomorrowItems,
  });
  const pushResult = await pushLineMessage([flexMessage], {
    kind: 'daily_reminder',
    round,
    date,
    overdueCount: overdueItems.length,
    dueTodayCount: dueTodayItems.length,
    dueTomorrowCount: dueTomorrowItems.length,
  });

  return {
    skipped: false,
    round,
    overdueCount: overdueItems.length,
    dueTodayCount: dueTodayItems.length,
    dueTomorrowCount: dueTomorrowItems.length,
    ...pushResult,
  };
}

function verifyLineSignature(rawBody, signatureHeader, channelSecret) {
  if (!channelSecret || !signatureHeader || !rawBody) {
    return false;
  }
  const bodyBuffer = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody), 'utf8');
  const expected = crypto
    .createHmac('sha256', String(channelSecret).trim())
    .update(bodyBuffer)
    .digest('base64');
  const bufA = Buffer.from(expected, 'utf8');
  const bufB = Buffer.from(String(signatureHeader).trim(), 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function replyLineText(replyToken, text) {
  const token = (process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();
  if (!token || !replyToken) {
    return { sent: false, skipped: true };
  }
  try {
    const response = await fetch(LINE_REPLY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        replyToken,
        messages: [{ type: 'text', text: String(text) }],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[LINE Reply Error] HTTP ${response.status}: ${errorBody}`);
      return { sent: false, status: response.status };
    }
    return { sent: true };
  } catch (err) {
    console.error('[LINE Reply Exception]', err);
    return { sent: false, error: err.message };
  }
}

module.exports = {
  isLineConfigured,
  resolveAppWebUrl,
  getLineLogs,
  clearLineLogs,
  buildLoanCreatedFlexMessage,
  buildDailyReminderFlexMessage,
  sendLoanCreatedNotification,
  sendDailyReminderNotification,
  verifyLineSignature,
  replyLineText,
};
