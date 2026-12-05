const crypto = require('crypto');
const { formatThaiDate, getNowBangkokFormatted } = require('../utils/date');

const LINE_PUSH_ENDPOINT = 'https://api.line.me/v2/bot/message/push';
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

function buildLoanCreatedFlexMessage(loan) {
  const count = Number(loan.installment_count || 1);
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
      paddingAll: '12px',
      backgroundColor: '#F7F6F3',
      contents: [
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

function buildReminderItemBox(item, accentColor, isOverdue) {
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
  const roundActionText = isOverdue
    ? `${roundBadge} • เกิน ${item.days_overdue} วัน${settlementNote}`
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

function buildDailyReminderFlexMessage({ date, overdueItems = [], dueTodayItems = [] }) {
  const overdueTotal = overdueItems.reduce((sum, item) => sum + Number(item.amount), 0);
  const dueTodayTotal = dueTodayItems.reduce((sum, item) => sum + Number(item.amount), 0);
  const grandTotal = overdueTotal + dueTodayTotal;

  const bodyContents = [];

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
      bodyContents.push(buildReminderItemBox(item, '#DC2626', true));
    }
  }

  if (overdueItems.length > 0 && dueTodayItems.length > 0) {
    bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
  }

  if (dueTodayItems.length > 0) {
    bodyContents.push({
      type: 'box',
      layout: 'horizontal',
      margin: overdueItems.length > 0 ? 'lg' : 'none',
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
      bodyContents.push(buildReminderItemBox(item, '#B45309', false));
    }
  }

  bodyContents.push({ type: 'separator', margin: 'lg', color: '#E7E5E0' });
  bodyContents.push({
    type: 'box',
    layout: 'horizontal',
    margin: 'md',
    contents: [
      {
        type: 'text',
        text: 'รวมยอดต้องเก็บรอบนี้ทั้งหมด',
        size: 'sm',
        weight: 'bold',
        color: '#1C1917',
        flex: 6,
      },
      {
        type: 'text',
        text: formatBaht(grandTotal),
        size: 'md',
        weight: 'bold',
        color: '#0F766E',
        align: 'end',
        flex: 4,
      },
    ],
  });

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
          text: 'สรุปแจ้งเตือนเก็บรอบประจำวัน (08:00 น.)',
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
      paddingAll: '12px',
      backgroundColor: '#F7F6F3',
      contents: [
        {
          type: 'text',
          text: `รวมทั้งหมด ${overdueItems.length + dueTodayItems.length} งวด • Asia/Bangkok`,
          size: 'xxs',
          color: '#78716C',
          align: 'center',
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: `สรุปเก็บรอบ ${formatThaiDate(date)}: เกินกำหนด ${overdueItems.length} งวด, ครบกำหนดวันนี้ ${dueTodayItems.length} งวด (รวม ${formatBaht(grandTotal)})`,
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
  overdueItems = [],
  dueTodayItems = [],
}) {
  if (overdueItems.length === 0 && dueTodayItems.length === 0) {
    return {
      skipped: true,
      sent: false,
      reason: 'ไม่มีงวดที่ครบกำหนดวันนี้หรือเกินกำหนด',
      overdueCount: 0,
      dueTodayCount: 0,
    };
  }

  const flexMessage = buildDailyReminderFlexMessage({
    date,
    overdueItems,
    dueTodayItems,
  });
  const pushResult = await pushLineMessage([flexMessage], {
    kind: 'daily_reminder',
    date,
    overdueCount: overdueItems.length,
    dueTodayCount: dueTodayItems.length,
  });

  return {
    skipped: false,
    overdueCount: overdueItems.length,
    dueTodayCount: dueTodayItems.length,
    ...pushResult,
  };
}

module.exports = {
  isLineConfigured,
  getLineLogs,
  clearLineLogs,
  buildLoanCreatedFlexMessage,
  buildDailyReminderFlexMessage,
  sendLoanCreatedNotification,
  sendDailyReminderNotification,
};
