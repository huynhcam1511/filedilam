import React from 'react';
import { Lock, Sparkles } from 'lucide-react';

export default function BiLockedOverlay({
  locked = false,
  tabTitle = '',
  onUpgrade = null,
  children,
}) {
  if (!locked) return children;

  return (
    <div className="relative min-h-[460px] overflow-hidden">
      <div
        aria-hidden="true"
        className="blur-sm pointer-events-none select-none opacity-65"
      >
        {children}
      </div>

      <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-white/55 backdrop-blur-[2px]">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-lg bg-[var(--fdl-primary-soft)] border border-[var(--fdl-primary-border)] flex items-center justify-center text-[var(--fdl-primary-text)]">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold font-heading text-slate-900">
              {tabTitle ? `Mở khóa ${tabTitle}` : 'Mở khóa Báo cáo Chuyên sâu'}
            </h3>
            <p className="text-xs font-light text-slate-900 leading-relaxed">
              Gói Miễn phí và Cơ bản đã mở sẵn Tổng quan kinh doanh & Dòng tiền hòa vốn. Nâng cấp để xem toàn bộ 7 trang phân tích chuyên sâu, dự báo và ma trận số liệu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpgrade?.('plus')}
            className="w-full h-10 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Mở khóa từ gói Nâng cao (49k/tháng)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
