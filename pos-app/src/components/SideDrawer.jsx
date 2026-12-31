import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * SideDrawer chuẩn SaaS (Linear/Stripe-style) dùng chung cho toàn bộ pos-app.
 * Đảm bảo animation trượt mượt, font-size đồng bộ và không tạo card/footer xám kiểu cũ.
 */
export default function SideDrawer({
  open,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-md',
  onSubmit,
  footer,
  children,
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const WrapperTag = onSubmit ? 'form' : 'div';
  const wrapperProps = onSubmit ? { onSubmit } : {};

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex justify-end animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <WrapperTag
        {...wrapperProps}
        className={`w-full ${widthClass} bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between animate-slide-in-right`}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-[11px] font-light text-slate-900 truncate mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto fdl-thin-scroll bg-white text-xs text-slate-700">
          {children}
        </div>

        {footer && (
          <div className="px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 border-t border-slate-200 bg-white flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </WrapperTag>
    </div>
  );
}
