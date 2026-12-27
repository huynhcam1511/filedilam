import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';

function parseHighlightRadius(el, rectWidth, vw) {
  if (!el || rectWidth >= vw - 4) return '0px';
  try {
    const raw = window.getComputedStyle(el).borderRadius || '';
    const first = parseFloat(raw.split(/\s+/)[0]);
    if (!Number.isFinite(first) || first <= 0) return '8px';
    const clamped = Math.max(4, Math.min(10, Math.round(first)));
    return `${clamped}px`;
  } catch {
    return '8px';
  }
}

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
  const [popoverSize, setPopoverSize] = useState({ width: 320, height: 176 });
  const popoverRef = useRef(null);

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
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
        borderRadius: parseHighlightRadius(el, r.width, vw),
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

  useLayoutEffect(() => {
    if (!open || !popoverRef.current) return;
    const actualW = popoverRef.current.offsetWidth || 320;
    const actualH = popoverRef.current.offsetHeight || 176;
    setPopoverSize((prev) =>
      prev.width === actualW && prev.height === actualH
        ? prev
        : { width: actualW, height: actualH }
    );
  }, [open, stepIdx, rect, curStep?.title, curStep?.desc]);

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
  const actualW = popoverSize.width || cardW;
  const actualH = popoverSize.height || 176;
  const gap = 12;

  const isFullWidthTarget = rect ? rect.width >= vw - 8 : false;
  const pad = isFullWidthTarget ? 0 : 3;

  const hlTop = rect ? Math.max(isFullWidthTarget ? 0 : 4, rect.top - pad) : 0;
  const hlLeft = rect ? Math.max(isFullWidthTarget ? 0 : 4, rect.left - pad) : 0;
  const hlWidth = rect
    ? Math.min(isFullWidthTarget ? vw : vw - 8, rect.width + pad * 2)
    : 0;
  const hlHeight = rect
    ? Math.min(isFullWidthTarget ? vh : vh - 8, rect.height + pad * 2)
    : 0;
  const hlBottom = hlTop + hlHeight;
  const hlRight = hlLeft + hlWidth;

  // Tính vị trí popover bằng kích thước thật đo từ DOM, không bao giờ đè lên target hoặc tràn viewport
  let rawTop = (vh - actualH) / 2;
  let rawLeft = (vw - actualW) / 2;

  if (rect) {
    const prefer = curStep.placement || 'bottom';
    const order = [prefer, 'bottom', 'top', 'left', 'right'].filter(
      (dir, idx, arr) => arr.indexOf(dir) === idx
    );

    const spaces = {
      bottom: vh - hlBottom,
      top: hlTop,
      left: hlLeft,
      right: vw - hlRight,
    };

    const fits = (dir) => {
      if (dir === 'bottom' || dir === 'top') return spaces[dir] >= actualH + gap + 12;
      return spaces[dir] >= actualW + gap + 12;
    };

    const chosen =
      order.find(fits) ||
      order.reduce((best, dir) => (spaces[dir] > spaces[best] ? dir : best), order[0]);

    if (chosen === 'top') {
      rawTop = hlTop - actualH - gap;
      rawLeft = hlLeft;
    } else if (chosen === 'bottom') {
      rawTop = hlBottom + gap;
      rawLeft = hlLeft;
    } else if (chosen === 'left') {
      rawLeft = hlLeft - actualW - gap;
      rawTop = hlTop;
    } else {
      rawLeft = hlRight + gap;
      rawTop = hlTop;
    }
  }

  const popLeft = Math.min(Math.max(12, rawLeft), Math.max(12, vw - actualW - 12));
  const popTop = Math.min(Math.max(12, rawTop), Math.max(12, vh - actualH - 12));

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Hướng dẫn sử dụng nhanh Quầy POS">
      {/* Click ra ngoài để đóng/bỏ qua */}
      <div
        className="fixed inset-0"
        style={!rect ? { backgroundColor: 'rgba(15, 23, 42, 0.45)' } : undefined}
        onClick={() => onSkip?.()}
      />

      {/* Khung chiếu sáng spotlight sát phần tử mục tiêu */}
      {rect && (
        <div
          className="fixed pointer-events-none transition-all duration-200 ease-out"
          style={{
            top: hlTop,
            left: hlLeft,
            width: hlWidth,
            height: hlHeight,
            borderRadius: rect.borderRadius || '8px',
            boxShadow: '0 0 0 2px var(--fdl-primary, #059669), 0 0 0 9999px rgba(15, 23, 42, 0.48)',
          }}
        />
      )}

      {/* Thẻ Popover Clean Editorial SaaS */}
      <div
        ref={popoverRef}
        className="fixed z-[91] rounded-2xl border border-slate-200 bg-white shadow-2xl p-4 space-y-3 transition-all duration-200 ease-out animate-popover-in"
        style={{ top: popTop, left: popLeft, width: cardW }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-[var(--fdl-primary)]" />
            <span>Hướng dẫn nhanh • Bước {stepIdx + 1}/{total}</span>
          </div>
          <button
            type="button"
            onClick={() => onSkip?.()}
            aria-label="Bỏ qua hướng dẫn"
            className="w-6 h-6 -mt-1 -mr-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-bold font-heading text-slate-900 leading-snug">
            {curStep.title}
          </h3>
          <p className="text-xs font-light text-slate-900 leading-relaxed">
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
                  i === stepIdx ? 'w-5 bg-[var(--fdl-primary)]' : 'w-1.5 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center"
              >
                Lùi
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) onFinish?.();
                else setStepIdx((i) => Math.min(total - 1, i + 1));
              }}
              className="h-8 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <span>{isLast ? 'Bắt đầu bán' : 'Xem tiếp'}</span>
              {isLast && <Check className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
