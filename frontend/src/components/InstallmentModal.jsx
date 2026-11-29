import { X, Check, Phone } from 'lucide-react';
import { formatCurrency, formatThaiDate, formatTelHref } from '../utils/format';

const INST_BADGE_STYLES = {
  PAID: 'bg-stone-200/75 text-[#57534E]',
  OVERDUE: 'bg-red-100/90 text-[#B91C1C]',
  DUE_TODAY: 'bg-amber-100/90 text-[#B45309]',
  PENDING: 'bg-teal-50 text-[#0F766E]',
};

function InstallmentSubnote({ inst }) {
  if (inst.status === 'PAID') {
    return null;
  }
  if (inst.display_status === 'OVERDUE' && inst.days_overdue > 0) {
    return (
      <span className="text-xs text-[#B91C1C] font-medium">
        เกิน {inst.days_overdue} วัน
      </span>
    );
  }
  if (inst.display_status === 'DUE_TODAY') {
    return (
      <span className="text-xs text-[#B45309] font-medium">
        ครบกำหนดวันนี้
      </span>
    );
  }
  if (inst.display_status === 'PENDING' && inst.days_until_due > 0) {
    return (
      <span className="text-xs text-[#78716C]">
        อีก {inst.days_until_due} วัน
      </span>
    );
  }
  return null;
}

export default function InstallmentModal({
  open,
  loan,
  togglingNo,
  onClose,
  onToggleInstallment,
  onCloseRemaining,
}) {
  if (!open || !loan) return null;

  const installments = loan.installments || [];
  const totalCount = Number(loan.installment_count || installments.length || 1);
  const paidCount = Number(loan.paid_installments_count || 0);
  const progressPct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="installment-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#E7E5E0] rounded-2xl shadow-lg overflow-hidden animate-enter my-auto">
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="installment-modal-title" className="text-base font-semibold text-[#1C1917] truncate">
              ตารางผ่อนชำระ • {loan.borrower_name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#57534E]">
              <a
                href={formatTelHref(loan.phone)}
                className="inline-flex items-center gap-1 font-figure text-[#0F766E] hover:underline"
              >
                <Phone className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
                <span>{loan.phone}</span>
              </a>
              <span>คนค้ำ: {loan.guarantor_name}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างตารางงวด"
            className="p-2 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAFAF9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-6 py-4 bg-[#FAFAF9] border-b border-[#E7E5E0] space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#57534E]">ความคืบหน้าการชำระ</span>
            <span className="font-figure font-medium text-[#1C1917]">
              {paidCount}/{totalCount} งวด ({progressPct}%)
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-[#E7E5E0] overflow-hidden">
            <div
              className="h-full w-full bg-[#0F766E] origin-left transition-transform duration-200"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <span className="block text-xs text-[#78716C]">ยอดรวมสัญญา</span>
              <span className="text-sm font-medium font-figure text-[#1C1917]">
                {formatCurrency(loan.total_amount)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#78716C]">รับชำระแล้ว</span>
              <span className="text-sm font-medium font-figure text-[#0F766E]">
                {formatCurrency(loan.paid_amount)}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-xs text-[#78716C]">คงเหลือ</span>
              <span className="text-sm font-medium font-figure text-[#1C1917]">
                {formatCurrency(loan.remaining_amount)}
              </span>
            </div>
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#E7E5E0]">
          {installments.map((inst) => {
            const isPaid = inst.status === 'PAID';
            const isBusy = togglingNo === inst.installment_no;
            const badgeStyle = INST_BADGE_STYLES[inst.display_status] || INST_BADGE_STYLES.PENDING;
            const rowBg = isPaid
              ? 'bg-stone-50/60'
              : inst.display_status === 'OVERDUE'
                ? 'bg-red-50/50'
                : inst.display_status === 'DUE_TODAY'
                  ? 'bg-amber-50/60'
                  : 'bg-white';

            return (
              <div
                key={inst.installment_no}
                className={`px-6 py-3 flex items-center justify-between gap-3 ${rowBg}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onToggleInstallment(loan.id, inst.installment_no)}
                    aria-label={
                      isPaid
                        ? `ยกเลิกการชำระงวดที่ ${inst.installment_no}`
                        : `ติ๊กรับชำระงวดที่ ${inst.installment_no}`
                    }
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                      isPaid
                        ? 'bg-[#0F766E] border-[#0F766E] text-white'
                        : 'bg-white border-[#D6D3CD] hover:border-[#0F766E] text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-medium ${
                          isPaid ? 'text-[#78716C] line-through' : 'text-[#1C1917]'
                        }`}
                      >
                        งวดที่ {inst.installment_no}/{totalCount}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${badgeStyle}`}
                      >
                        {inst.status_label}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                      <span>ครบกำหนด {formatThaiDate(inst.due_date)}</span>
                      <InstallmentSubnote inst={inst} />
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 flex items-center gap-3">
                  <span
                    className={`text-sm font-medium font-figure ${
                      isPaid ? 'text-[#78716C]' : 'text-[#1C1917]'
                    }`}
                  >
                    {formatCurrency(inst.amount)}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onToggleInstallment(loan.id, inst.installment_no)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                      isPaid
                        ? 'border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-[#57534E]'
                        : 'border-[#0F766E]/35 bg-white hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] text-[#0F766E]'
                    }`}
                  >
                    {isBusy ? 'กำลังบันทึก...' : isPaid ? 'ยกเลิก' : 'รับชำระ'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-[#E7E5E0] bg-[#FAFAF9] flex items-center justify-between gap-3">
          {loan.status !== 'PAID' ? (
            <button
              type="button"
              onClick={() => onCloseRemaining(loan)}
              className="h-9 px-4 rounded-lg border border-[#0F766E]/35 bg-white hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] text-xs font-medium text-[#0F766E] transition-colors cursor-pointer"
            >
              ปิดยอดทั้งหมดที่เหลือ
            </button>
          ) : (
            <span className="text-xs text-[#57534E]">ชำระครบทุกงวดแล้ว</span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#F2F0EB] text-xs font-medium text-[#1C1917] transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
