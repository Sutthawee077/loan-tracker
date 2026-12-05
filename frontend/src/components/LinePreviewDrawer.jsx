import { useState } from 'react';
import { X, BellRing, RotateCcw, Code2, MessageSquare } from 'lucide-react';

function renderFlexNode(node, idx) {
  if (!node) return null;

  if (node.type === 'separator') {
    return (
      <div
        key={idx}
        className="my-2 border-t"
        style={{ borderColor: node.color || '#E7E5E0' }}
      />
    );
  }

  if (node.type === 'text') {
    const sizeClass =
      node.size === 'lg'
        ? 'text-base'
        : node.size === 'md'
          ? 'text-sm'
          : node.size === 'xs' || node.size === 'xxs'
            ? 'text-[11px]'
            : 'text-xs';
    const alignClass =
      node.align === 'end'
        ? 'text-right'
        : node.align === 'center'
          ? 'text-center'
          : 'text-left';

    return (
      <span
        key={idx}
        className={`${sizeClass} ${alignClass} ${node.weight === 'bold' ? 'font-semibold' : 'font-normal'} leading-snug break-words`}
        style={{
          color: node.color || '#1C1917',
          flex: node.flex || undefined,
        }}
      >
        {node.text}
      </span>
    );
  }

  if (node.type === 'box') {
    const isRow = node.layout === 'horizontal';
    const hasCardBg = Boolean(node.backgroundColor);

    return (
      <div
        key={idx}
        className={`${isRow ? 'flex items-center justify-between gap-2' : 'flex flex-col'} ${
          node.margin === 'lg'
            ? 'mt-3'
            : node.margin === 'md'
              ? 'mt-2'
              : node.margin === 'sm'
                ? 'mt-2'
                : node.margin === 'xs'
                  ? 'mt-1'
                  : ''
        } ${hasCardBg ? 'rounded-lg border p-3' : ''}`}
        style={{
          backgroundColor: node.backgroundColor || undefined,
          borderColor: node.borderColor || undefined,
        }}
      >
        {(node.contents || []).map((child, childIdx) => renderFlexNode(child, childIdx))}
      </div>
    );
  }

  if (node.type === 'button') {
    const isPrimary = node.style === 'primary';
    const label = node.action?.label || 'เปิดดูเพิ่มเติม';
    const uri = node.action?.type === 'uri' ? node.action.uri : '#';
    return (
      <a
        key={idx}
        href={uri}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center transition-opacity hover:opacity-90"
        style={{
          backgroundColor: isPrimary ? node.color || '#0F766E' : '#FFFFFF',
          color: isPrimary ? '#FFFFFF' : node.color || '#0F766E',
          border: isPrimary ? 'none' : '1px solid #E7E5E0',
        }}
      >
        {label}
      </a>
    );
  }

  return null;
}

function FlexBubbleCard({ log }) {
  const [showJson, setShowJson] = useState(false);
  const bubble = log.message?.contents;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-white/95 px-1">
        <span className="font-medium">
          {log.kind === 'daily_reminder'
            ? log.meta?.round === 'evening'
              ? 'สรุปแจ้งเตือนรอบเย็น (18:00 น.)'
              : 'สรุปแจ้งเตือนรอบเช้า (08:00 น.)'
            : 'แจ้งเตือนรายการกู้ใหม่'}
        </span>
        <span className="opacity-90">{log.createdAtBangkok}</span>
      </div>

      {bubble && (
        <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-black/10 max-w-[330px]">
          {bubble.header && (
            <div
              className="px-4 py-3 flex flex-col gap-1"
              style={{ backgroundColor: bubble.header.backgroundColor || '#0F766E' }}
            >
              {(bubble.header.contents || []).map((node, idx) => renderFlexNode(node, idx))}
            </div>
          )}

          {bubble.body && (
            <div className="px-4 py-3 flex flex-col">
              {(bubble.body.contents || []).map((node, idx) => renderFlexNode(node, idx))}
            </div>
          )}

          {bubble.footer && (
            <div
              className="px-4 py-3 border-t border-[#E7E5E0] flex flex-col gap-2"
              style={{ backgroundColor: bubble.footer.backgroundColor || '#F7F6F3' }}
            >
              {(bubble.footer.contents || []).map((node, idx) => renderFlexNode(node, idx))}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] text-white/90">
          {log.simulated
            ? 'โหมดจำลอง (ยังไม่ได้ส่งออก LINE จริง)'
            : log.sent
              ? 'ส่งเข้า LINE OA สำเร็จ'
              : `ส่งไม่สำเร็จ: ${log.error || 'Unknown error'}`}
        </span>
        <button
          type="button"
          onClick={() => setShowJson((prev) => !prev)}
          className="inline-flex items-center gap-2 text-[11px] text-white/95 hover:underline cursor-pointer"
        >
          <Code2 className="w-4 h-4" strokeWidth={1.5} />
          <span>{showJson ? 'ซ่อน JSON' : 'ดู Flex JSON'}</span>
        </button>
      </div>

      {showJson && (
        <pre className="bg-[#1C1917] text-stone-200 text-[11px] font-figure p-3 rounded-xl overflow-x-auto max-h-60">
          {JSON.stringify(log.message, null, 2)}
        </pre>
      )}
    </div>
  );
}

export default function LinePreviewDrawer({
  open,
  demoMode,
  lineConfigured,
  logs,
  triggering,
  resetting,
  onClose,
  onTriggerReminder,
  onResetDemoData,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-white h-full border-l border-[#E7E5E0] flex flex-col shadow-xl animate-enter">
        <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">
              ตัวอย่างแจ้งเตือน LINE OA
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              {lineConfigured
                ? 'เชื่อมต่อ LINE Messaging API จริงแล้ว'
                : 'โหมดทดลอง • แสดง Flex Message ที่ระบบสร้างขึ้น'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง LINE Preview"
            className="p-2 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#FAFAF9] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {demoMode && (
          <div className="px-5 py-3 bg-[#FAFAF9] border-b border-[#E7E5E0] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onTriggerReminder('morning')}
              disabled={triggering}
              className="h-9 px-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <BellRing className="w-4 h-4" strokeWidth={1.5} />
              <span>{triggering ? 'กำลังจำลอง...' : 'รอบเช้า 08:00 น.'}</span>
            </button>

            <button
              type="button"
              onClick={() => onTriggerReminder('evening')}
              disabled={triggering}
              className="h-9 px-3 rounded-lg border border-[#0F766E]/35 bg-white hover:bg-[#0F766E] hover:text-white hover:border-[#0F766E] disabled:opacity-50 text-[#0F766E] text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <BellRing className="w-4 h-4" strokeWidth={1.5} />
              <span>รอบเย็น 18:00 น.</span>
            </button>

            <button
              type="button"
              onClick={onResetDemoData}
              disabled={resetting}
              className="h-9 px-3 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#F2F0EB] disabled:opacity-50 text-[#57534E] text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
              <span>{resetting ? 'กำลังรีเซ็ต...' : 'รีเซ็ตข้อมูลทดลอง'}</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-[#7292C1] p-4 space-y-5">
          {logs.length === 0 ? (
            <div className="bg-white/95 rounded-xl p-5 text-center space-y-2 mt-4">
              <div className="w-10 h-10 rounded-full bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center mx-auto">
                <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <p className="text-sm font-medium text-[#1C1917]">
                ยังไม่มีประวัติการสร้างข้อความแจ้งเตือน
              </p>
              <p className="text-xs text-[#57534E] leading-relaxed">
                ลองกดปุ่ม "รอบเช้า 08:00 น." หรือ "รอบเย็น 18:00 น." ด้านบน เพื่อดู Flex Message สรุปยอดเกินกำหนด ครบกำหนดวันนี้ และล่วงหน้า 1 วัน
              </p>
            </div>
          ) : (
            logs.map((log) => <FlexBubbleCard key={log.id} log={log} />)
          )}
        </div>
      </div>
    </div>
  );
}
