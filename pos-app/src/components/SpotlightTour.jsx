import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';

/**
 * Interactive Product Tour (Spotlight Onboarding) — Clean Editorial SaaS
 * Chiếu sáng đúng phần tử mục tiêu bằng box-shadow cutout và đặt popover tự cân vị trí trong khung nhìn.
 */
export default function SpotlightTour({
  open = false,
  steps = [],
  onFinish,
  onSkip,
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState(null);

  const curStep = steps[stepIdx] || null;
  const total = steps.length;
  const isLast = stepIdx >= total - 1;

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open || !curStep) return undefined;

    const measure = () => {
      const el = curStep.selector ? document.querySelector(curStep.selector) : null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setRect(null);
        return;
      }
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
      });
    };

    measure();
    const timer = setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, curStep, stepIdx]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onSkip?.();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (isLast) onFinish?.();
        else setStepIdx((i) => Math.min(total - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isLast, stepIdx, total, onFinish, onSkip]);

  if (!open || !curStep) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardW = Math.min(320, vw - 24);
  const cardH = 195;
  const pad = 6;

  // Tính vị trí popover thông minh để không bao giờ bị tràn mép màn hình
  let popTop = Math.max(24, (vh - cardH) / 2);
  let popLeft = Math.max(12, (vw - cardW) / 2);

  if (rect) {
    const prefer = curStep.placement || 'bottom';
    const spaceBelow = vh - rect.bottom;
    const spaceAbove = rect.top;
    const spaceLeft = rect.left;
    const spaceRight = vw - rect.right;

    if (prefer === 'left' && spaceLeft >= cardW + 24) {
      popLeft = rect.left - cardW - 16;
      popTop = Math.min(Math.max(16, rect.top), vh - cardH - 16);
    } else if (prefer === 'right' && spaceRight >= cardW + 24) {
      popLeft = rect.right + 16;
      popTop = Math.min(Math.max(16, rect.top), vh - cardH - 16);
    } else if (prefer === 'top' && spaceAbove >= cardH + 24) {
      popTop = rect.top - cardH - 16;
      popLeft = Math.min(Math.max(12, rect.left), vw - cardW - 12);
    } else if (spaceBelow >= cardH + 24) {
      popTop = rect.bottom + 14;
      popLeft = Math.min(Math.max(12, rect.left), vw - cardW - 12);
    } else if (spaceAbove >= cardH + 24) {
      popTop = rect.top - cardH - 14;
      popLeft = Math.min(Math.max(12, rect.left), vw - cardW - 12);
    } else if (spaceLeft >= cardW + 24) {
      popLeft = rect.left - cardW - 16;
      popTop = Math.min(Math.max(16, rect.top), vh - cardH - 16);
    }
  }

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Hướng dẫn sử dụng nhanh Quầy POS">
      {/* Click ra ngoài để đóng/bỏ qua */}
      <div
        className="fixed inset-0"
        style={!rect ? { backgroundColor: 'rgba(15, 23, 42, 0.45)' } : undefined}
        onClick={() => onSkip?.()}
      />

      {/* Khung chiếu sáng spotlight đúng phần tử mục tiêu */}
      {rect && (
        <div
          className="fixed pointer-events-none rounded-xl ring-2 ring-[#059669] transition-all duration-200 ease-out"
          style={{
            top: Math.max(4, rect.top - pad),
            left: Math.max(4, rect.left - pad),
            width: Math.min(vw - 8, rect.width + pad * 2),
            height: Math.min(vh - 8, rect.height + pad * 2),
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.48)',
          }}
        />
      )}

      {/* Thẻ Popover Clean Editorial SaaS */}
      <div
        className="fixed z-[91] rounded-2xl border border-slate-200 bg-white shadow-2xl p-4 space-y-3 transition-all duration-200 ease-out"
        style={{ top: popTop, left: popLeft, width: cardW }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#059669]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Hướng dẫn nhanh • Bước {stepIdx + 1}/{total}</span>
          </div>
          <button
            type="button"
            onClick={() => onSkip?.()}
            aria-label="Bỏ qua hướng dẫn"
            className="w-6 h-6 -mt-1 -mr-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-bold font-heading text-slate-900 leading-snug">
            {curStep.title}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {curStep.desc}
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          {/* Chấm tiến độ */}
          <div className="flex items-center gap-1.5">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-sm transition-all ${
                  i === stepIdx ? 'w-5 bg-[#059669]' : 'w-1.5 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Lùi</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) onFinish?.();
                else setStepIdx((i) => Math.min(total - 1, i + 1));
              }}
              className="h-8 px-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <span>{isLast ? 'Bắt đầu bán' : 'Xem tiếp'}</span>
              {isLast ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
