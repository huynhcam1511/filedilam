import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';

function readCollapsedState(storageKey) {
  if (!storageKey || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

export default function GuidedSetupChecklist({
  title = 'Hướng dẫn thiết lập nhanh',
  subtitle = '',
  progress = { completed: 0, total: 0, steps: [] },
  storageKey = '',
  onStepAction,
  hideWhenComplete = false,
  compact = false,
}) {
  const [collapsed, setCollapsed] = useState(() => readCollapsedState(storageKey));

  useEffect(() => {
    setCollapsed(readCollapsedState(storageKey));
  }, [storageKey]);

  const total = Number(progress?.total) || (progress?.steps?.length || 0);
  const completed = Number(progress?.completed) || 0;
  const steps = Array.isArray(progress?.steps) ? progress.steps : [];

  if (hideWhenComplete && total > 0 && completed >= total) {
    return null;
  }

  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const firstPendingIdx = steps.findIndex((s) => !s?.done);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (storageKey && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(storageKey, next ? '1' : '0');
      } catch {
        // Ignore storage errors in private/restricted mode
      }
    }
  };

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white overflow-hidden ${
        compact ? 'shadow-none' : 'shadow-xs'
      }`}
    >
      <div
        className={`${
          compact ? 'px-4 py-3' : 'px-5 py-3.5'
        } flex items-center justify-between gap-3 bg-white`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3
              className={`${
                compact ? 'text-[13px]' : 'text-sm'
              } font-semibold font-heading text-slate-900 truncate`}
            >
              {title}
            </h3>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
              <span>{completed}/{total}</span>
            </span>
          </div>
          {subtitle && (
            <p className="text-xs font-light text-slate-900 mt-0.5 truncate">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mở rộng hướng dẫn' : 'Thu gọn hướng dẫn'}
          className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center gap-1 transition shrink-0"
        >
          <span>{collapsed ? 'Mở rộng' : 'Thu gọn'}</span>
          {collapsed ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
          )}
        </button>
      </div>

      <div className={`${compact ? 'px-4 pb-3' : 'px-5 pb-3.5'}`}>
        <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-sm bg-[var(--fdl-primary)] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {!collapsed && steps.length > 0 && (
        <div className="border-t border-slate-100 divide-y divide-slate-100">
          {steps.map((step, idx) => {
            const isDone = Boolean(step?.done);
            const isActive = !isDone && idx === firstPendingIdx;
            const num = step?.number ?? idx + 1;

            return (
              <div
                key={step?.id || idx}
                className={`${
                  compact ? 'px-4 py-2.5' : 'px-5 py-3'
                } flex items-center justify-between gap-3 ${
                  isActive ? 'bg-[var(--fdl-primary-soft)]' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-semibold shrink-0 transition ${
                      isDone
                        ? 'bg-[var(--fdl-primary-soft)] border border-[var(--fdl-primary-border)] text-[var(--fdl-primary-text)]'
                        : isActive
                        ? 'bg-[var(--fdl-primary)] border border-[var(--fdl-primary)] text-white'
                        : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : num}
                  </span>
                  <span
                    className={`text-xs truncate ${
                      isDone
                        ? 'line-through text-slate-500 font-normal'
                        : isActive
                        ? 'text-slate-900 font-semibold'
                        : 'text-slate-900 font-normal'
                    }`}
                  >
                    {step?.title}
                  </span>
                </div>

                {onStepAction && step?.actionLabel && !isDone && (
                  <button
                    type="button"
                    onClick={() => onStepAction(step)}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center transition shrink-0 ${
                      isActive
                        ? 'bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white'
                        : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span>{step.actionLabel}</span>
                  </button>
                )}

                {isDone && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--fdl-primary-text)] shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                    <span>Hoàn tất</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
