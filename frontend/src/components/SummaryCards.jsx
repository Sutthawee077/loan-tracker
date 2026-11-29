import { formatCurrency } from '../utils/format';

export default function SummaryCards({ summary, activeStatus, onSelectStatus }) {
  const dueTodayCount = summary?.due_today_count ?? 0;
  const overdueCount = summary?.overdue_count ?? 0;
  const collectedActive = Number(summary?.total_collected_active ?? 0);

  const cards = [
    {
      key: 'principal',
      label: 'ยอดเงินต้นที่ปล่อยอยู่',
      figure: formatCurrency(summary?.total_active_principal ?? 0),
      unit: null,
      subtext: `${summary?.active_count ?? 0} สัญญาที่ยังไม่ปิดยอด`,
      valueColor: 'text-[#1C1917]',
      dotColor: null,
      filterStatus: null,
    },
    {
      key: 'receivable',
      label: 'ยอดค้างรับรวม',
      figure: formatCurrency(summary?.total_pending_receivable ?? 0),
      unit: null,
      subtext:
        collectedActive > 0
          ? `เก็บงวดแล้ว ${formatCurrency(collectedActive)}`
          : `รวมดอกเบี้ย ${formatCurrency(summary?.total_pending_interest ?? 0)}`,
      valueColor: 'text-[#0F766E]',
      dotColor: null,
      filterStatus: null,
    },
    {
      key: 'dueToday',
      label: 'ครบกำหนดวันนี้',
      figure: String(dueTodayCount),
      unit: 'รายการ',
      subtext: `เก็บรอบนี้ ${formatCurrency(summary?.due_today_amount ?? 0)}`,
      valueColor: dueTodayCount > 0 ? 'text-[#B45309]' : 'text-[#1C1917]',
      dotColor: dueTodayCount > 0 ? 'bg-amber-500' : 'bg-stone-300',
      filterStatus: 'DUE_TODAY',
    },
    {
      key: 'overdue',
      label: 'เกินกำหนด',
      figure: String(overdueCount),
      unit: 'รายการ',
      subtext: `ค้างรอบนี้ ${formatCurrency(summary?.overdue_amount ?? 0)}`,
      valueColor: overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#1C1917]',
      dotColor: overdueCount > 0 ? 'bg-red-500' : 'bg-stone-300',
      filterStatus: 'OVERDUE',
    },
  ];

  return (
    <section aria-label="สรุปภาพรวมสินเชื่อ" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const isActive = card.filterStatus && activeStatus === card.filterStatus;
        const clickable = Boolean(card.filterStatus);

        return (
          <div
            key={card.key}
            role={clickable ? 'button' : undefined}
            tabIndex={clickable ? 0 : undefined}
            onClick={() => {
              if (!clickable) return;
              onSelectStatus(isActive ? 'ALL' : card.filterStatus);
            }}
            onKeyDown={(e) => {
              if (!clickable) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectStatus(isActive ? 'ALL' : card.filterStatus);
              }
            }}
            className={`bg-white border rounded-xl p-5 transition-colors ${
              isActive
                ? 'border-[#0F766E] ring-2 ring-[#0F766E]/15'
                : 'border-[#E7E5E0]'
            } ${clickable ? 'cursor-pointer hover:border-[#D6D3CD]' : ''}`}
          >
            <div className="flex items-center gap-2">
              {card.dotColor && (
                <span className={`w-2 h-2 rounded-full shrink-0 ${card.dotColor}`} />
              )}
              <span className="text-xs font-medium text-[#57534E]">{card.label}</span>
            </div>

            <div className="mt-3 flex items-baseline">
              <span className={`text-[28px] leading-none font-medium font-figure ${card.valueColor}`}>
                {card.figure}
              </span>
              {card.unit && (
                <span className="text-sm font-normal text-[#57534E] ml-1.5">
                  {card.unit}
                </span>
              )}
            </div>

            <p className="mt-2 text-xs text-[#78716C] font-figure">{card.subtext}</p>
          </div>
        );
      })}
    </section>
  );
}
