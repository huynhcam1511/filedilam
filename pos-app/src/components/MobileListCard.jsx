import React from 'react';

/**
 * MobileListRow — Chuẩn dòng danh sách phẳng 3 tầng cho < md (375px–767px).
 * Tầng 1: Tiêu đề chính (trái) + Giá trị/Trạng thái nổi bật (phải).
 * Tầng 2: Mã định danh / thông tin phụ (trái) + Nhóm/Trạng thái phụ (phải).
 * Tầng 3 (tuỳ chọn): Ghi chú / nút thao tác nhanh vừa ngón cái.
 */
export function MobileListRow({
  title,
  rightTop = null,
  subtitle = null,
  rightBottom = null,
  footer = null,
  onClick,
  dimmed = false,
}) {
  const Tag = typeof onClick === 'function' ? 'button' : 'div';
  return (
    <Tag
      type={typeof onClick === 'function' ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left px-4 py-3 bg-white transition-colors ${
        typeof onClick === 'function'
          ? 'hover:bg-slate-50 active:bg-slate-100 cursor-pointer'
          : ''
      } ${dimmed ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 text-xs font-semibold text-slate-900 leading-snug truncate">
          {title}
        </div>
        {rightTop !== null && rightTop !== undefined && (
          <div className="shrink-0 text-xs font-bold text-slate-900 tabular-nums text-right">
            {rightTop}
          </div>
        )}
      </div>
      {(subtitle || rightBottom) && (
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-light text-slate-600">
          <div className="min-w-0 flex-1 truncate">{subtitle}</div>
          {rightBottom && <div className="shrink-0 text-right">{rightBottom}</div>}
        </div>
      )}
      {footer && <div className="mt-2 flex items-center justify-between gap-2">{footer}</div>}
    </Tag>
  );
}

export default function MobileListView({
  children,
  emptyText = 'Không có dữ liệu phù hợp.',
  isEmpty = false,
}) {
  return (
    <div className="md:hidden divide-y divide-slate-100 bg-white">
      {isEmpty ? (
        <div className="px-4 py-10 text-center text-xs font-light text-slate-900">
          {emptyText}
        </div>
      ) : (
        children
      )}
    </div>
  );
}
