import { useState, useEffect } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { formatCurrency } from '../utils/format';

function getDefaultOption(loan) {
  if (!loan) return 'BOTH';
  if (loan.principal_paid && !loan.interest_paid) return 'INTEREST';
  if (!loan.principal_paid && loan.interest_paid) return 'PRINCIPAL';
  return 'BOTH';
}

const CONFIRM_LABELS = {
  PRINCIPAL: 'ยืนยันจ่ายต้นหมด',
  INTEREST: 'ยืนยันจ่ายดอกเบี้ยหมด',
  BOTH: 'ยืนยันจ่ายทั้งคู่เรียบร้อย',
};

export default function SettleLoanModal({
  open,
  loan,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const [selectedType, setSelectedType] = useState('BOTH');

  useEffect(() => {
    if (!open || !loan) return;
    setSelectedType(getDefaultOption(loan));
  }, [open, loan]);

  useEffect(() => {
    if (!open || loading) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open || !loan) return null;

  const principalPaid = Boolean(loan.principal_paid);
  const interestPaid = Boolean(loan.interest_paid);
  const remPrincipal = Number(loan.remaining_principal ?? (principalPaid ? 0 : loan.principal));
  const remInterest = Number(loan.remaining_interest ?? (interestPaid ? 0 : loan.interest));
  const remTotal = Number(loan.remaining_amount ?? remPrincipal + remInterest);

  const options = [
    {
      value: 'PRINCIPAL',
      label: 'จ่ายต้นหมด',
      disabled: principalPaid,
      amountText: principalPaid ? 'ชำระแล้ว' : formatCurrency(remPrincipal),
      description: principalPaid
        ? 'รายการนี้ชำระเงินต้นครบแล้ว'
        : interestPaid || remInterest <= 0
          ? 'ชำระเงินต้นครบแล้วและปิดสัญญาเป็น "ปิดยอดแล้ว" ทันที'
          : `ตัดยอดเงินต้นออก คงค้างเฉพาะดอกเบี้ย ${formatCurrency(remInterest)} ไว้ติดตามต่อ`,
    },
    {
      value: 'INTEREST',
      label: 'จ่ายดอกเบี้ยหมด',
      disabled: interestPaid,
      amountText: interestPaid ? 'ชำระแล้ว' : formatCurrency(remInterest),
      description: interestPaid
        ? 'รายการนี้ชำระดอกเบี้ยครบแล้ว'
        : principalPaid || remPrincipal <= 0
          ? 'ชำระดอกเบี้ยครบแล้วและปิดสัญญาเป็น "ปิดยอดแล้ว" ทันที'
          : `ตัดยอดดอกเบี้ยออก คงค้างเฉพาะเงินต้น ${formatCurrency(remPrincipal)} ไว้ติดตามต่อ`,
    },
    {
      value: 'BOTH',
      label: 'จ่ายทั้งคู่เรียบร้อย',
      disabled: false,
      amountText: formatCurrency(remTotal),
      description: 'ชำระครบทั้งเงินต้นและดอกเบี้ย เปลี่ยนสถานะเป็น "ปิดยอดแล้ว" ทันที',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-loan-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#E7E5E0] rounded-2xl p-6 shadow-lg animate-enter my-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <h3 id="settle-loan-title" className="text-base font-semibold text-[#1C1917]">
                เลือกประเภทการปิดยอด
              </h3>
              <p className="mt-0.5 text-xs text-[#57534E] truncate">
                {loan.borrower_name} • คงเหลือรวม{' '}
                <span className="font-figure font-medium text-[#1C1917]">
                  {formatCurrency(remTotal)}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="ปิดหน้าต่าง"
            className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Remaining breakdown strip */}
        <div className="mt-4 grid grid-cols-2 gap-2 bg-[#F7F6F3] border border-[#E7E5E0] rounded-lg p-3 text-xs">
          <div>
            <span className="block text-[#78716C]">เงินต้นคงเหลือ</span>
            <span
              className={`mt-0.5 block font-figure font-medium ${
                principalPaid ? 'text-[#0F766E]' : 'text-[#1C1917]'
              }`}
            >
              {principalPaid ? 'จ่ายต้นหมดแล้ว' : formatCurrency(remPrincipal)}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[#78716C]">ดอกเบี้ยคงเหลือ</span>
            <span
              className={`mt-0.5 block font-figure font-medium ${
                interestPaid ? 'text-[#0F766E]' : 'text-[#1C1917]'
              }`}
            >
              {interestPaid ? 'จ่ายดอกเบี้ยหมดแล้ว' : formatCurrency(remInterest)}
            </span>
          </div>
        </div>

        {/* 3 settlement options */}
        <div className="mt-4 space-y-2" role="radiogroup" aria-label="ประเภทการปิดยอด">
          {options.map((option) => {
            const isSelected = selectedType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={option.disabled || loading}
                onClick={() => setSelectedType(option.value)}
                className={`w-full text-left rounded-lg border p-3 transition-colors flex items-start gap-3 ${
                  option.disabled
                    ? 'bg-[#FAFAF9] border-[#E7E5E0] opacity-60 cursor-not-allowed'
                    : isSelected
                      ? 'bg-teal-50/60 border-[#0F766E] ring-1 ring-[#0F766E]/20 cursor-pointer'
                      : 'bg-white border-[#E7E5E0] hover:bg-[#FAFAF9] hover:border-[#D6D3CD] cursor-pointer'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    option.disabled
                      ? 'bg-[#F2F0EB] border-[#D6D3CD]'
                      : isSelected
                        ? 'bg-[#0F766E] border-[#0F766E]'
                        : 'bg-white border-[#D6D3CD]'
                  }`}
                >
                  {isSelected && !option.disabled && (
                    <span className="w-2 h-2 rounded-full bg-white" />
                  )}
                  {option.disabled && (
                    <span className="w-2 h-2 rounded-full bg-[#A8A29E]" />
                  )}
                </span>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#1C1917]">
                      {option.label}
                    </span>
                    <span
                      className={`text-xs font-figure font-medium shrink-0 ${
                        option.disabled
                          ? 'text-[#0F766E]'
                          : isSelected
                            ? 'text-[#0F766E]'
                            : 'text-[#57534E]'
                      }`}
                    >
                      {option.amountText}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-9 px-4 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-sm font-medium text-[#57534E] transition-colors cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selectedType)}
            disabled={loading}
            className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-sm font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? 'กำลังบันทึก...' : CONFIRM_LABELS[selectedType] || 'ยืนยันปิดยอด'}
          </button>
        </div>
      </div>
    </div>
  );
}
