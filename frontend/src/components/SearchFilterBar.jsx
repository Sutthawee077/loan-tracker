import { Search, X, Plus } from 'lucide-react';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'ทั้งหมด' },
  { key: 'PENDING', label: 'รอชำระ' },
  { key: 'DUE_TODAY', label: 'ครบกำหนดวันนี้' },
  { key: 'OVERDUE', label: 'เกินกำหนด' },
  { key: 'PAID', label: 'ปิดยอดแล้ว' },
];

export default function SearchFilterBar({
  search,
  onSearchChange,
  statusFilter,
  onStatusChange,
  counts,
  onAddClick,
}) {
  return (
    <div className="p-4 border-b border-[#E7E5E0] space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาชื่อคนกู้หรือเบอร์โทร"
            aria-label="ค้นหาชื่อคนกู้หรือเบอร์โทร"
            className="w-full h-10 pl-9 pr-8 text-sm bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#0F766E] focus:bg-white transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onAddClick}
          className="h-10 px-4 rounded-lg bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>เพิ่มคนกู้</span>
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto">
        {STATUS_FILTERS.map((item) => {
          const isSelected = statusFilter === item.key;
          const count = counts?.[item.key] ?? 0;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onStatusChange(item.key)}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#1C1917] text-white border-[#1C1917]'
                  : 'bg-[#FAFAF9] text-[#57534E] border-[#E7E5E0] hover:bg-[#F2F0EB] hover:text-[#1C1917]'
              }`}
            >
              <span>{item.label}</span>
              <span
                className={`font-figure text-xs ${
                  isSelected ? 'text-stone-300' : 'text-[#78716C]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
