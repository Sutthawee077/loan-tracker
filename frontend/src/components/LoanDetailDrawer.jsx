import { useState, useEffect } from 'react';
import { X, Check, Phone, Copy } from 'lucide-react';
import {
  formatCurrency,
  formatThaiDate,
  formatBangkokDateTime,
  formatTelHref,
} from '../utils/format';

const STATUS_BADGE_STYLES = {
  OVERDUE: 'bg-red-100/90 text-[#B91C1C]',
  DUE_TODAY: 'bg-amber-100/90 text-[#B45309]',
  PENDING: 'bg-teal-50 text-[#0F766E]',
  PAID: 'bg-stone-200/75 text-[#57534E]',
};

const INST_BADGE_STYLES = {
  PAID: 'bg-stone-200/75 text-[#57534E]',
  OVERDUE: 'bg-red-100/90 text-[#B91C1C]',
  DUE_TODAY: 'bg-amber-100/90 text-[#B45309]',
  PENDING: 'bg-teal-50 text-[#0F766E]',
};

function InstallmentSubnote({ inst }) {
  if (inst.status === 'PAID') {
    return inst.paid_at ? (
      <span className="text-xs text-[#78716C] font-figure">
        ชำระเมื่อ {formatBangkokDateTime(inst.paid_at)}
      </span>
    ) : null;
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

export default function LoanDetailDrawer({
  open,
  loan,
  togglingNo,
  disableEscape = false,
  onClose,
  onToggleInstallment,
  onEdit,
  onMarkPaid,
  onDelete,
}) {
  const [copiedPhone, setCopiedPhone] = useState(false);

  useEffect(() => {
    setCopiedPhone(false);
  }, [loan?.id, open]);

  useEffect(() => {
    if (!open || disableEscape) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, disableEscape, onClose]);

  if (!open || !loan) return null;

  const installments = loan.installments || [];
  const totalCount = Number(loan.installment_count || installments.length || 1);
  const paidCount = Number(loan.paid_installments_count || 0);
  const progressPct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;

  const principalNum = Number(loan.principal || 0);
  const interestNum = Number(loan.interest || 0);
  const interestPct = principalNum > 0 ? (interestNum / principalNum) * 100 : null;
  const firstDueDate = installments[0]?.due_date || loan.due_date;
  const lastDueDate = loan.last_due_date || installments[installments.length - 1]?.due_date || loan.due_date;
  const perRoundAmount = installments[0]?.amount ?? loan.total_amount;
  const headerBadge = STATUS_BADGE_STYLES[loan.display_status] || STATUS_BADGE_STYLES.PENDING;

  async function handleCopyPhone() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(loan.phone);
      }
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loan-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-[#E7E5E0] flex flex-col shadow-xl animate-enter">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="loan-detail-title" className="text-base font-semibold text-[#1C1917] truncate">
                {loan.borrower_name}
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${headerBadge}`}
              >
                {loan.status_label}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
              <a
                href={formatTelHref(loan.phone)}
                className="inline-flex items-center gap-1 font-figure text-[#0F766E] hover:underline"
              >
                <Phone className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
                <span>{loan.phone}</span>
              </a>

              <button
                type="button"
                onClick={handleCopyPhone}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-[#57534E] text-xs transition-colors cursor-pointer"
              >
                {copiedPhone ? (
                  <Check className="w-4 h-4 text-[#0F766E]" strokeWidth={1.5} />
                ) : (
                  <Copy className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
                )}
                <span>{copiedPhone ? 'คัดลอกแล้ว' : 'คัดลอกเบอร์'}</span>
              </button>

              <span>คนค้ำ: {loan.guarantor_name}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดรายละเอียดผู้กู้"
            className="p-2 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAFAF9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#F7F6F3]">
          {/* Contract Financial Summary */}
          <section className="bg-white border border-[#E7E5E0] rounded-xl p-4 space-y-4">
            <h3 className="text-xs font-medium text-[#57534E]">รายละเอียดสัญญา</h3>

            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#E7E5E0]">
              <div>
                <span className="block text-xs text-[#78716C]">เงินต้น</span>
                <span
                  className={`mt-1 block text-sm font-medium font-figure ${
                    loan.principal_paid && loan.status !== 'PAID'
                      ? 'line-through text-[#A8A29E]'
                      : 'text-[#1C1917]'
                  }`}
                >
                  {formatCurrency(loan.principal)}
                </span>
                {loan.principal_paid ? (
                  <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 text-[11px] font-medium text-[#0F766E]">
                    จ่ายต้นหมดแล้ว
                  </span>
                ) : (
                  loan.paid_amount > 0 &&
                  loan.status !== 'PAID' && (
                    <span className="mt-0.5 block text-[11px] font-figure text-[#78716C]">
                      เหลือ {formatCurrency(loan.remaining_principal)}
                    </span>
                  )
                )}
              </div>
              <div>
                <span className="block text-xs text-[#78716C]">
                  ดอกเบี้ย{interestPct !== null ? ` (${interestPct.toFixed(1)}%)` : ''}
                </span>
                <span
                  className={`mt-1 block text-sm font-medium font-figure ${
                    loan.interest_paid && loan.status !== 'PAID'
                      ? 'line-through text-[#A8A29E]'
                      : 'text-[#57534E]'
                  }`}
                >
                  {formatCurrency(loan.interest)}
                </span>
                {loan.interest_paid ? (
                  <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 text-[11px] font-medium text-[#0F766E]">
                    จ่ายดอกเบี้ยหมดแล้ว
                  </span>
                ) : (
                  loan.paid_amount > 0 &&
                  loan.status !== 'PAID' && (
                    <span className="mt-0.5 block text-[11px] font-figure text-[#78716C]">
                      เหลือ {formatCurrency(loan.remaining_interest)}
                    </span>
                  )
                )}
              </div>
              <div className="text-right">
                <span className="block text-xs text-[#78716C]">ยอดรวมทั้งสัญญา</span>
                <span className="mt-1 block text-sm font-semibold font-figure text-[#0F766E]">
                  {formatCurrency(loan.total_amount)}
                </span>
                {loan.status === 'PAID' && (
                  <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-md bg-stone-200/75 text-[11px] font-medium text-[#57534E]">
                    จ่ายทั้งคู่เรียบร้อย
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="block text-[#78716C]">วันที่กู้</span>
                <span className="mt-0.5 block font-medium text-[#1C1917]">
                  {formatThaiDate(loan.loan_date)}
                </span>
              </div>
              <div>
                <span className="block text-[#78716C]">
                  {totalCount > 1 ? 'งวดแรกครบกำหนด' : 'วันที่ต้องคืน'}
                </span>
                <span className="mt-0.5 block font-medium text-[#1C1917]">
                  {formatThaiDate(firstDueDate)}
                </span>
              </div>
              <div>
                <span className="block text-[#78716C]">แผนการผ่อน</span>
                <span className="mt-0.5 block font-medium font-figure text-[#1C1917]">
                  {totalCount > 1
                    ? `${totalCount} งวด (งวดละ ${formatCurrency(perRoundAmount)})`
                    : 'จ่ายครั้งเดียว (1 งวด)'}
                </span>
              </div>
              <div>
                <span className="block text-[#78716C]">ครบสัญญาทั้งหมด</span>
                <span className="mt-0.5 block font-medium text-[#1C1917]">
                  {formatThaiDate(lastDueDate)}
                </span>
              </div>
            </div>
          </section>

          {/* Note Card */}
          <section className="bg-white border border-[#E7E5E0] rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-[#57534E]">หมายเหตุ</h3>
              <button
                type="button"
                onClick={() => onEdit(loan)}
                className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
              >
                {loan.note ? 'แก้ไขหมายเหตุ' : 'เพิ่มหมายเหตุ'}
              </button>
            </div>
            {loan.note ? (
              <p className="text-sm text-[#1C1917] leading-relaxed whitespace-pre-wrap">
                {loan.note}
              </p>
            ) : (
              <p className="text-xs text-[#78716C]">ยังไม่มีหมายเหตุเพิ่มเติม</p>
            )}
          </section>

          {/* Installment Progress & Checklist */}
          <section className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
            <div className="p-4 bg-[#FAFAF9] border-b border-[#E7E5E0] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#57534E]">ตารางผ่อนชำระ</span>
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

              <div className="flex items-center justify-between text-xs pt-1">
                <div>
                  <span className="text-[#78716C]">รับชำระแล้ว </span>
                  <span className="font-figure font-medium text-[#0F766E]">
                    {formatCurrency(loan.paid_amount)}
                  </span>
                </div>
                <div>
                  <span className="text-[#78716C]">คงเหลือ </span>
                  <span className="font-figure font-medium text-[#1C1917]">
                    {formatCurrency(loan.remaining_amount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#E7E5E0]">
              {installments.map((inst) => {
                const isPaid = inst.status === 'PAID';
                const isBusy = togglingNo === inst.installment_no;
                const badgeStyle =
                  INST_BADGE_STYLES[inst.display_status] || INST_BADGE_STYLES.PENDING;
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
                    className={`px-4 py-3 flex items-center justify-between gap-3 ${rowBg}`}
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

                    <div className="text-right shrink-0 flex items-center gap-2">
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
          </section>

          {/* Audit Timestamps */}
          <div className="px-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78716C] font-figure">
            <span>สร้างรายการเมื่อ {formatBangkokDateTime(loan.created_at)}</span>
            <span>แก้ไขล่าสุด {formatBangkokDateTime(loan.updated_at)}</span>
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="px-6 py-4 border-t border-[#E7E5E0] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(loan)}
              className="h-9 px-3 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-xs font-medium text-[#1C1917] transition-colors cursor-pointer"
            >
              แก้ไขข้อมูล
            </button>
            {loan.status !== 'PAID' && (
              <button
                type="button"
                onClick={() => onMarkPaid(loan)}
                className="h-9 px-3 rounded-lg border border-[#0F766E]/35 bg-white hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] text-xs font-medium text-[#0F766E] transition-colors cursor-pointer"
              >
                ปิดยอด
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(loan)}
              className="h-9 px-3 rounded-lg border border-[#E7E5E0] bg-white hover:bg-red-50 hover:border-red-200 text-xs font-medium text-[#B91C1C] transition-colors cursor-pointer"
            >
              ลบ
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-xs font-medium text-[#1C1917] transition-colors cursor-pointer"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}
