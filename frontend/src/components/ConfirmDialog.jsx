import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  const isDanger = tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md bg-white border border-[#E7E5E0] rounded-2xl p-6 shadow-lg animate-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-red-50 text-[#B91C1C] border border-red-200'
                  : 'bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/20'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
              )}
            </div>
            <div>
              <h3 id="confirm-dialog-title" className="text-base font-semibold text-[#1C1917]">
                {title}
              </h3>
              <p className="mt-1 text-sm text-[#57534E] leading-relaxed">{message}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="ปิดหน้าต่าง"
            className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-9 px-4 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-sm font-medium text-[#57534E] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`h-9 px-4 rounded-lg text-sm font-medium text-white transition-colors cursor-pointer disabled:opacity-50 ${
              isDanger
                ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                : 'bg-[#0F766E] hover:bg-[#115E59]'
            }`}
          >
            {loading ? 'กำลังดำเนินการ...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
