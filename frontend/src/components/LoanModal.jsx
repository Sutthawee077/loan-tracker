import { useState, useEffect } from 'react';
import { X, Calculator } from 'lucide-react';
import {
  formatCurrency,
  formatThaiDate,
  getTodayBangkokClient,
  addDaysYmd,
  generateInstallmentSchedule,
} from '../utils/format';

const INSTALLMENT_PRESETS = [
  { value: 1, label: '1 งวด (ครั้งเดียว)' },
  { value: 3, label: '3 เดือน' },
  { value: 6, label: '6 เดือน' },
  { value: 12, label: '12 เดือน' },
];

export default function LoanModal({ open, editingLoan, saving, onClose, onSubmit }) {
  const isEditing = Boolean(editingLoan);
  const [form, setForm] = useState({
    borrower_name: '',
    phone: '',
    guarantor_name: '',
    principal: '',
    interest: '',
    installment_count: '1',
    loan_date: '',
    due_date: '',
    note: '',
    status: 'PENDING',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingLoan) {
      const firstDueDate = editingLoan.installments?.[0]?.due_date || editingLoan.due_date;
      setForm({
        borrower_name: editingLoan.borrower_name || '',
        phone: editingLoan.phone || '',
        guarantor_name: editingLoan.guarantor_name || '',
        principal: String(editingLoan.principal ?? ''),
        interest: String(editingLoan.interest ?? ''),
        installment_count: String(editingLoan.installment_count || 1),
        loan_date: editingLoan.loan_date || getTodayBangkokClient(),
        due_date: firstDueDate || getTodayBangkokClient(),
        note: editingLoan.note || '',
        status: editingLoan.status === 'PAID' ? 'PAID' : 'PENDING',
      });
    } else {
      const today = getTodayBangkokClient();
      setForm({
        borrower_name: '',
        phone: '',
        guarantor_name: '',
        principal: '',
        interest: '',
        installment_count: '1',
        loan_date: today,
        due_date: addDaysYmd(today, 30),
        note: '',
        status: 'PENDING',
      });
    }
  }, [open, editingLoan]);

  if (!open) return null;

  const principalNum = Number(form.principal);
  const interestNum = Number(form.interest);
  const installmentCountNum = Math.floor(Number(form.installment_count));
  const safePrincipal = Number.isFinite(principalNum) && principalNum >= 0 ? principalNum : 0;
  const safeInterest = Number.isFinite(interestNum) && interestNum >= 0 ? interestNum : 0;
  const safeCount =
    Number.isInteger(installmentCountNum) && installmentCountNum >= 1 && installmentCountNum <= 60
      ? installmentCountNum
      : 1;
  const liveTotal = Number((safePrincipal + safeInterest).toFixed(2));
  const previewSchedule =
    form.due_date && safeCount >= 1
      ? generateInstallmentSchedule({
          totalAmount: liveTotal,
          installmentCount: safeCount,
          firstDueDate: form.due_date,
        })
      : [];
  const perInstallment = previewSchedule[0]?.amount ?? liveTotal;

  const editingFirstDue = editingLoan?.installments?.[0]?.due_date || editingLoan?.due_date;
  const termsWillResetInstallments =
    isEditing &&
    (editingLoan?.paid_installments_count ?? 0) > 0 &&
    (Number(editingLoan.total_amount) !== liveTotal ||
      Number(editingLoan.installment_count || 1) !== safeCount ||
      editingFirstDue !== form.due_date);

  function updateField(key, value) {
    setError('');
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!form.borrower_name.trim()) {
      setError('กรุณาระบุชื่อคนกู้');
      return;
    }
    if (!form.phone.trim()) {
      setError('กรุณาระบุเบอร์โทร');
      return;
    }
    if (!form.guarantor_name.trim()) {
      setError('กรุณาระบุชื่อคนค้ำประกัน');
      return;
    }
    if (form.principal === '' || !Number.isFinite(principalNum) || principalNum < 0) {
      setError('เงินต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    if (form.interest === '' || !Number.isFinite(interestNum) || interestNum < 0) {
      setError('ดอกเบี้ยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    if (!Number.isInteger(installmentCountNum) || installmentCountNum < 1 || installmentCountNum > 60) {
      setError('จำนวนงวดต้องอยู่ระหว่าง 1 ถึง 60 งวด');
      return;
    }
    if (!form.loan_date || !form.due_date) {
      setError('กรุณาเลือกวันที่กู้และวันครบกำหนด');
      return;
    }
    if (form.due_date < form.loan_date) {
      setError('วันครบกำหนดต้องไม่น้อยกว่าวันที่กู้');
      return;
    }

    try {
      await onSubmit({
        borrower_name: form.borrower_name.trim(),
        phone: form.phone.trim(),
        guarantor_name: form.guarantor_name.trim(),
        principal: Number(principalNum.toFixed(2)),
        interest: Number(interestNum.toFixed(2)),
        installment_count: installmentCountNum,
        loan_date: form.loan_date,
        due_date: form.due_date,
        note: form.note.trim(),
        status: form.status,
      });
    } catch (err) {
      setError(err.message || 'ไม่สามารถบันทึกข้อมูลได้');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loan-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-[#E7E5E0] rounded-2xl shadow-lg overflow-hidden animate-enter my-auto">
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div>
            <h2 id="loan-modal-title" className="text-base font-semibold text-[#1C1917]">
              {isEditing ? 'แก้ไขรายการเงินกู้' : 'เพิ่มรายการเงินกู้ใหม่'}
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              {isEditing
                ? 'ปรับปรุงข้อมูลและคำนวณตารางงวดใหม่อัตโนมัติ'
                : 'ระบบจะแบ่งตารางงวดและรวมเข้าแจ้งเตือน LINE รอบ 08:00 / 18:00 น. อัตโนมัติ'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="ปิดหน้าต่าง"
            className="p-2 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAFAF9] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="borrower_name" className="block text-xs font-medium text-[#57534E] mb-1">
                ชื่อคนกู้ <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="borrower_name"
                type="text"
                maxLength={150}
                value={form.borrower_name}
                onChange={(e) => updateField('borrower_name', e.target.value)}
                placeholder="เช่น สมชาย ใจดี"
                className="w-full h-10 px-3 text-sm bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="phone" className="block text-xs font-medium text-[#57534E] mb-1">
                เบอร์โทร <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="phone"
                type="tel"
                maxLength={20}
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="0812345678"
                className="w-full h-10 px-3 text-sm font-figure bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="guarantor_name" className="block text-xs font-medium text-[#57534E] mb-1">
                ชื่อคนค้ำ <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="guarantor_name"
                type="text"
                maxLength={150}
                value={form.guarantor_name}
                onChange={(e) => updateField('guarantor_name', e.target.value)}
                placeholder="เช่น สมหมาย ใจดี"
                className="w-full h-10 px-3 text-sm bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="principal" className="block text-xs font-medium text-[#57534E] mb-1">
                เงินต้น (บาท) <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="principal"
                type="number"
                min="0"
                step="0.01"
                value={form.principal}
                onChange={(e) => updateField('principal', e.target.value)}
                placeholder="10000"
                className="w-full h-10 px-3 text-sm font-figure bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="interest" className="block text-xs font-medium text-[#57534E] mb-1">
                ดอกเบี้ย (บาท) <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="interest"
                type="number"
                min="0"
                step="0.01"
                value={form.interest}
                onChange={(e) => updateField('interest', e.target.value)}
                placeholder="1500"
                className="w-full h-10 px-3 text-sm font-figure bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#57534E]">
                  จำนวนงวดผ่อนชำระ
                </span>
                <div className="flex items-center gap-2">
                  <label htmlFor="installment_count" className="text-xs text-[#78716C]">
                    กำหนดเอง
                  </label>
                  <input
                    id="installment_count"
                    type="number"
                    min="1"
                    max="60"
                    step="1"
                    value={form.installment_count}
                    onChange={(e) => updateField('installment_count', e.target.value)}
                    className="w-16 h-8 px-2 text-center text-xs font-figure bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white"
                  />
                  <span className="text-xs text-[#78716C]">งวด</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {INSTALLMENT_PRESETS.map((preset) => {
                  const selected = Number(form.installment_count) === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => updateField('installment_count', String(preset.value))}
                      className={`h-8 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#1C1917] text-white border-[#1C1917]'
                          : 'bg-[#FAFAF9] text-[#57534E] border-[#E7E5E0] hover:bg-[#F2F0EB]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-2 bg-[#F7F6F3] border border-[#E7E5E0] rounded-lg px-4 py-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-[#57534E]">
                  <Calculator className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
                  <span>ยอดรวมทั้งสัญญา</span>
                </div>
                <span className="text-lg font-semibold font-figure text-[#0F766E]">
                  {formatCurrency(liveTotal)}
                </span>
              </div>

              {safeCount > 1 && (
                <div className="pt-2 border-t border-[#E7E5E0] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#57534E]">ยอดเก็บต่อรอบ ({safeCount} งวด)</span>
                    <span className="font-medium font-figure text-[#1C1917]">
                      {formatCurrency(perInstallment)} / งวด
                    </span>
                  </div>
                  {previewSchedule.length > 0 && (
                    <div className="max-h-28 overflow-y-auto bg-white border border-[#E7E5E0] rounded-lg divide-y divide-[#E7E5E0]">
                      {previewSchedule.map((item) => (
                        <div
                          key={item.installment_no}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <span className="text-[#57534E]">
                            งวดที่ {item.installment_no}/{safeCount} • {formatThaiDate(item.due_date)}
                          </span>
                          <span className="font-figure font-medium text-[#1C1917]">
                            {formatCurrency(item.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {termsWillResetInstallments && (
              <div className="sm:col-span-2 text-xs text-[#B45309] bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                หมายเหตุ: หากเปลี่ยนยอดเงิน วันเริ่มงวดแรก หรือจำนวนงวด ระบบจะสร้างตารางงวดใหม่ทั้งหมด
              </div>
            )}

            <div>
              <label htmlFor="loan_date" className="block text-xs font-medium text-[#57534E] mb-1">
                วันที่กู้ <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="loan_date"
                type="date"
                value={form.loan_date}
                onChange={(e) => updateField('loan_date', e.target.value)}
                className="w-full h-10 px-3 text-sm font-figure bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div>
              <label htmlFor="due_date" className="block text-xs font-medium text-[#57534E] mb-1">
                {safeCount > 1 ? 'วันครบกำหนดงวดแรก (งวดที่ 1)' : 'วันที่ต้องคืน'}{' '}
                <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="due_date"
                type="date"
                value={form.due_date}
                onChange={(e) => updateField('due_date', e.target.value)}
                className="w-full h-10 px-3 text-sm font-figure bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="loan_note" className="block text-xs font-medium text-[#57534E] mb-1">
                หมายเหตุเพิ่มเติม
              </label>
              <textarea
                id="loan_note"
                rows={2}
                maxLength={1000}
                value={form.note}
                onChange={(e) => updateField('note', e.target.value)}
                placeholder="เช่น บัญชีรับโอน, ที่อยู่, หรือเงื่อนไขเพิ่มเติม"
                className="w-full px-3 py-2 text-sm bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors resize-y"
              />
            </div>

            {isEditing && (
              <div className="sm:col-span-2">
                <label htmlFor="loan_status" className="block text-xs font-medium text-[#57534E] mb-1">
                  สถานะสัญญา
                </label>
                <select
                  id="loan_status"
                  value={form.status}
                  onChange={(e) => updateField('status', e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
                >
                  <option value="PENDING">ยังไม่ปิดยอด (คำนวณสถานะตามวันที่งวดถัดไปอัตโนมัติ)</option>
                  <option value="PAID">ปิดยอดแล้ว (ชำระครบทุกงวด)</option>
                </select>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E7E5E0]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-10 px-4 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-sm font-medium text-[#57534E] transition-colors cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {saving ? 'กำลังบันทึก...' : isEditing ? 'บันทึกการแก้ไข' : 'บันทึกเงินกู้'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
