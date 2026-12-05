import { Phone, FileSpreadsheet } from 'lucide-react';
import { formatCurrency, formatThaiDate, formatTelHref } from '../utils/format';

const STATUS_BADGE_STYLES = {
  OVERDUE: 'bg-red-100/90 text-[#B91C1C] border-transparent',
  DUE_TODAY: 'bg-amber-100/90 text-[#B45309] border-transparent',
  PENDING: 'bg-teal-50 text-[#0F766E] border-transparent',
  PAID: 'bg-stone-200/75 text-[#57534E] border-transparent',
};

const ROW_BG_STYLES = {
  OVERDUE: 'bg-red-50/75 hover:bg-red-100/50',
  DUE_TODAY: 'bg-amber-50/75 hover:bg-amber-100/50',
  PENDING: 'bg-white hover:bg-[#FAFAF9]',
  PAID: 'bg-stone-50/60 hover:bg-stone-100/60',
};

const ROW_RAIL_STYLES = {
  OVERDUE: 'border-l-[3px] border-l-red-500',
  DUE_TODAY: 'border-l-[3px] border-l-amber-500',
  PENDING: 'border-l-[3px] border-l-transparent',
  PAID: 'border-l-[3px] border-l-stone-300',
};

function DueSubtext({ loan }) {
  const count = Number(loan.installment_count || 1);
  const nextInst = loan.next_installment;
  const roundPrefix = count > 1 && nextInst ? `งวด ${nextInst.installment_no}/${count} • ` : '';

  if (loan.status === 'PAID' && count > 1) {
    return (
      <span className="block text-[11px] text-[#78716C]">
        ครบ {count}/{count} งวด
      </span>
    );
  }
  if (loan.display_status === 'OVERDUE' && loan.days_overdue > 0) {
    return (
      <span className="block text-[11px] text-[#B91C1C] font-medium">
        {roundPrefix}เกิน {loan.days_overdue} วัน
      </span>
    );
  }
  if (loan.display_status === 'DUE_TODAY') {
    return (
      <span className="block text-[11px] text-[#B45309] font-medium">
        {count > 1 && nextInst ? `${roundPrefix}วันนี้` : 'ครบกำหนดวันนี้'}
      </span>
    );
  }
  if (loan.display_status === 'PENDING' && loan.days_until_due > 0) {
    return (
      <span className="block text-[11px] text-[#78716C]">
        {roundPrefix}อีก {loan.days_until_due} วัน
      </span>
    );
  }
  return null;
}

export default function LoanTable({
  loans,
  loading,
  onEdit,
  onDelete,
  onMarkPaid,
  onOpenDetail,
  onResetFilters,
  hasActiveFilters,
}) {
  const handleRowClick = (loan) => {
    if (typeof window !== 'undefined' && window.getSelection?.().toString()) {
      return;
    }
    onOpenDetail(loan);
  };
  if (loading && loans.length === 0) {
    return (
      <div className="p-12 text-center text-sm text-[#78716C]">
        กำลังโหลดรายการเงินกู้...
      </div>
    );
  }

  if (loans.length === 0) {
    return (
      <div className="p-12 text-center">
        <div className="w-11 h-11 rounded-xl bg-[#F7F6F3] border border-[#E7E5E0] flex items-center justify-center text-[#78716C] mx-auto mb-3">
          <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} />
        </div>
        <p className="text-sm font-medium text-[#1C1917]">
          {hasActiveFilters ? 'ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา' : 'ยังไม่มีรายการเงินกู้ในระบบ'}
        </p>
        <p className="text-xs text-[#78716C] mt-1">
          {hasActiveFilters
            ? 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาใหม่'
            : 'กดปุ่ม + เพิ่มคนกู้ เพื่อบันทึกรายการแรก'}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 h-9 px-4 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-xs font-medium text-[#1C1917] transition-colors cursor-pointer"
          >
            แสดงทั้งหมด
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#FAFAF9] border-b border-[#E7E5E0] text-xs font-medium text-[#57534E]">
              <th className="py-3 px-3 whitespace-nowrap">ชื่อคนกู้</th>
              <th className="py-3 px-2 whitespace-nowrap">เบอร์โทร</th>
              <th className="py-3 px-2 whitespace-nowrap">คนค้ำ</th>
              <th className="py-3 px-2 whitespace-nowrap text-right">เงินต้น</th>
              <th className="py-3 px-2 whitespace-nowrap text-right">ดอกเบี้ย</th>
              <th className="py-3 px-2 whitespace-nowrap text-right">ยอดรวมต้องคืน</th>
              <th className="py-3 px-2 whitespace-nowrap">วันที่กู้</th>
              <th className="py-3 px-2 whitespace-nowrap">วันที่ต้องคืน</th>
              <th className="py-3 px-2 whitespace-nowrap">สถานะ</th>
              <th className="py-3 px-3 whitespace-nowrap text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] text-sm">
            {loans.map((loan) => {
              const isPaid = loan.status === 'PAID';
              const count = Number(loan.installment_count || 1);
              const paidCount = Number(loan.paid_installments_count || 0);
              const rowBg = ROW_BG_STYLES[loan.display_status] || ROW_BG_STYLES.PENDING;
              const rail = ROW_RAIL_STYLES[loan.display_status] || ROW_RAIL_STYLES.PENDING;
              const badge = STATUS_BADGE_STYLES[loan.display_status] || STATUS_BADGE_STYLES.PENDING;

              return (
                <tr
                  key={loan.id}
                  onClick={() => handleRowClick(loan)}
                  className={`${rowBg} transition-colors cursor-pointer group`}
                >
                  <td
                    className={`py-3 px-3 whitespace-nowrap font-medium ${rail} ${
                      isPaid ? 'text-[#78716C]' : 'text-[#1C1917]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetail(loan);
                      }}
                      className="text-left hover:text-[#0F766E] group-hover:text-[#0F766E] hover:underline group-hover:underline transition-colors cursor-pointer"
                      title="คลิกเพื่อดูรายละเอียดคนกู้"
                    >
                      {loan.borrower_name}
                    </button>
                  </td>
                  <td className="py-3 px-2 whitespace-nowrap">
                    <a
                      href={formatTelHref(loan.phone)}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-figure text-xs text-[#0F766E] hover:underline"
                    >
                      <Phone className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
                      <span>{loan.phone}</span>
                    </a>
                  </td>
                  <td
                    className={`py-3 px-2 whitespace-nowrap ${
                      isPaid ? 'text-[#78716C]' : 'text-[#57534E]'
                    }`}
                  >
                    {loan.guarantor_name}
                  </td>
                  <td
                    className={`py-3 px-2 text-right font-figure whitespace-nowrap ${
                      isPaid ? 'text-[#78716C]' : 'text-[#57534E]'
                    }`}
                  >
                    <span
                      className={`block ${
                        loan.principal_paid && !isPaid ? 'line-through text-[#A8A29E]' : ''
                      }`}
                    >
                      {formatCurrency(loan.principal)}
                    </span>
                    {loan.principal_paid && !isPaid && (
                      <span className="block text-[11px] font-sans text-[#0F766E]">
                        จ่ายต้นหมด
                      </span>
                    )}
                  </td>
                  <td
                    className={`py-3 px-2 text-right font-figure whitespace-nowrap ${
                      isPaid ? 'text-[#78716C]' : 'text-[#57534E]'
                    }`}
                  >
                    <span
                      className={`block ${
                        loan.interest_paid && !isPaid ? 'line-through text-[#A8A29E]' : ''
                      }`}
                    >
                      {formatCurrency(loan.interest)}
                    </span>
                    {loan.interest_paid && !isPaid && (
                      <span className="block text-[11px] font-sans text-[#0F766E]">
                        จ่ายดอกหมด
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-2 text-right whitespace-nowrap">
                    <span
                      className={`font-figure font-medium block ${
                        isPaid ? 'text-[#78716C]' : 'text-[#1C1917]'
                      }`}
                    >
                      {formatCurrency(loan.total_amount)}
                    </span>
                    {!isPaid && count > 1 && loan.next_installment ? (
                      <span className="block text-[11px] font-figure text-[#0F766E]">
                        รอบนี้ {formatCurrency(loan.next_installment.amount)}
                      </span>
                    ) : !isPaid && (loan.principal_paid || loan.interest_paid) ? (
                      <span className="block text-[11px] font-figure text-[#0F766E]">
                        เหลือ {formatCurrency(loan.remaining_amount)}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 px-2 whitespace-nowrap text-xs text-[#57534E]">
                    {formatThaiDate(loan.loan_date)}
                  </td>
                  <td className="py-3 px-2 whitespace-nowrap text-xs text-[#1C1917]">
                    <span>{formatThaiDate(loan.next_due_date || loan.due_date)}</span>
                    <DueSubtext loan={loan} />
                  </td>
                  <td className="py-3 px-2 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${badge}`}
                    >
                      {loan.status_label}
                    </span>
                    {isPaid ? (
                      <span className="block mt-1 text-[11px] text-[#78716C]">
                        จ่ายทั้งคู่เรียบร้อย
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDetail(loan);
                        }}
                        className="block mt-1 text-[11px] font-figure text-[#0F766E] hover:underline cursor-pointer"
                      >
                        งวด {paidCount}/{count}
                      </button>
                    )}
                  </td>
                  <td
                    className="py-3 px-3 whitespace-nowrap text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      {!isPaid && (
                        <button
                          type="button"
                          onClick={() => onMarkPaid(loan)}
                          className="h-8 px-2 rounded-lg border border-[#0F766E]/35 bg-white text-[#0F766E] hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] text-xs font-medium transition-colors cursor-pointer"
                          title="ปิดยอดรายการนี้"
                        >
                          ปิดยอด
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(loan)}
                        className="h-8 px-2 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-[#57534E] hover:text-[#1C1917] text-xs font-medium transition-colors cursor-pointer"
                        title="แก้ไขรายการ"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(loan)}
                        className="h-8 px-2 rounded-lg border border-[#E7E5E0] bg-white hover:bg-red-50 hover:border-red-200 text-[#57534E] hover:text-[#B91C1C] text-xs font-medium transition-colors cursor-pointer"
                        title="ลบรายการ"
                      >
                        ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-[#E7E5E0]">
        {loans.map((loan) => {
          const isPaid = loan.status === 'PAID';
          const count = Number(loan.installment_count || 1);
          const paidCount = Number(loan.paid_installments_count || 0);
          const rowBg = ROW_BG_STYLES[loan.display_status] || ROW_BG_STYLES.PENDING;
          const rail = ROW_RAIL_STYLES[loan.display_status] || ROW_RAIL_STYLES.PENDING;
          const badge = STATUS_BADGE_STYLES[loan.display_status] || STATUS_BADGE_STYLES.PENDING;

          return (
            <div
              key={loan.id}
              onClick={() => handleRowClick(loan)}
              className={`p-4 space-y-3 ${rowBg} ${rail} cursor-pointer group`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDetail(loan);
                    }}
                    className={`text-left text-sm font-medium hover:text-[#0F766E] group-hover:text-[#0F766E] hover:underline group-hover:underline transition-colors cursor-pointer ${
                      isPaid ? 'text-[#78716C]' : 'text-[#1C1917]'
                    }`}
                  >
                    {loan.borrower_name}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#57534E]">
                    <a
                      href={formatTelHref(loan.phone)}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-2 font-figure text-[#0F766E] hover:underline"
                    >
                      <Phone className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
                      <span>{loan.phone}</span>
                    </a>
                    <span>คนค้ำ: {loan.guarantor_name}</span>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border shrink-0 ${badge}`}
                >
                  {loan.status_label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-white/80 border border-[#E7E5E0] rounded-lg p-3 text-xs">
                <div>
                  <span className="block text-[#78716C]">เงินต้น</span>
                  <span
                    className={`font-figure font-medium block ${
                      loan.principal_paid && !isPaid
                        ? 'line-through text-[#A8A29E]'
                        : 'text-[#57534E]'
                    }`}
                  >
                    {formatCurrency(loan.principal)}
                  </span>
                  {loan.principal_paid && !isPaid && (
                    <span className="block text-[11px] text-[#0F766E]">จ่ายต้นหมด</span>
                  )}
                </div>
                <div>
                  <span className="block text-[#78716C]">ดอกเบี้ย</span>
                  <span
                    className={`font-figure font-medium block ${
                      loan.interest_paid && !isPaid
                        ? 'line-through text-[#A8A29E]'
                        : 'text-[#57534E]'
                    }`}
                  >
                    {formatCurrency(loan.interest)}
                  </span>
                  {loan.interest_paid && !isPaid && (
                    <span className="block text-[11px] text-[#0F766E]">จ่ายดอกหมด</span>
                  )}
                </div>
                <div className="text-right">
                  <span className="block text-[#78716C]">
                    {!isPaid && count > 1 && loan.next_installment
                      ? 'รอบนี้เก็บ'
                      : !isPaid && (loan.principal_paid || loan.interest_paid)
                        ? 'คงเหลือ'
                        : 'ยอดรวม'}
                  </span>
                  <span className="font-figure font-medium text-[#1C1917]">
                    {!isPaid && count > 1 && loan.next_installment
                      ? formatCurrency(loan.next_installment.amount)
                      : !isPaid && (loan.principal_paid || loan.interest_paid)
                        ? formatCurrency(loan.remaining_amount)
                        : formatCurrency(loan.total_amount)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#57534E]">
                <span>กู้: {formatThaiDate(loan.loan_date)}</span>
                <div className="text-right">
                  <span>คืน: {formatThaiDate(loan.next_due_date || loan.due_date)}</span>
                  <DueSubtext loan={loan} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetail(loan);
                  }}
                  className="h-8 px-3 rounded-lg border border-[#E7E5E0] bg-white text-[#0F766E] text-xs font-medium font-figure cursor-pointer"
                >
                  ตารางงวด {paidCount}/{count}
                </button>

                <div
                  className="flex items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isPaid && (
                    <button
                      type="button"
                      onClick={() => onMarkPaid(loan)}
                      className="h-8 px-3 rounded-lg border border-[#0F766E]/35 bg-white text-[#0F766E] hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] text-xs font-medium transition-colors cursor-pointer"
                    >
                      ปิดยอด
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(loan)}
                    className="h-8 px-3 rounded-lg border border-[#E7E5E0] bg-white text-[#57534E] text-xs font-medium cursor-pointer"
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(loan)}
                    className="h-8 px-3 rounded-lg border border-[#E7E5E0] bg-white text-[#B91C1C] text-xs font-medium cursor-pointer"
                  >
                    ลบ
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
