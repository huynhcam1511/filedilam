import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Filter, X } from 'lucide-react';

export default function FilterDropdown({
  label,
  options = [],
  value,
  onChange,
  widthClass = 'w-44 min-w-[176px] max-w-[200px]',
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const resetOpt = options.find((opt) => String(opt.value).toLowerCase() === 'all');
  const hasReset = Boolean(resetOpt);
  const selectedOpt = options.find((opt) => String(opt.value) === String(value));
  const isActive = hasReset
    ? Boolean(value) && String(value).toLowerCase() !== 'all'
    : false;

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`group h-9 px-3 rounded-lg border text-xs inline-flex items-center justify-between gap-1.5 transition whitespace-nowrap focus:outline-none ${widthClass} ${
          open
            ? 'border-[var(--fdl-primary)] bg-white text-slate-900 ring-1 ring-[var(--fdl-primary-border)]'
            : isActive
            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold hover:brightness-98'
            : 'border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 hover:border-slate-300'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 flex-1 text-left">
          <Filter
            className={`w-3.5 h-3.5 shrink-0 ${
              isActive ? 'text-[var(--fdl-primary)]' : 'text-slate-400'
            }`}
          />
          {isActive ? (
            <span className="truncate min-w-0 text-left flex-1 text-[var(--fdl-primary-text)] font-semibold">
              {selectedOpt?.label || value}
            </span>
          ) : hasReset ? (
            <span className="truncate min-w-0 text-left flex-1 text-slate-700 font-medium">
              {label}
            </span>
          ) : (
            <span className="truncate min-w-0 text-left flex-1 text-slate-900 font-medium">
              {selectedOpt?.label || label}
            </span>
          )}
        </span>

        <span className="inline-flex items-center shrink-0">
          {isActive && resetOpt ? (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange(resetOpt.value);
                setOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange(resetOpt.value);
                  setOpen(false);
                }
              }}
              className="p-0.5 rounded hover:bg-slate-200/80 text-slate-400 hover:text-slate-700 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
              title="Xóa lọc"
              aria-label="Xóa lọc"
            >
              <X className="w-3 h-3" />
            </span>
          ) : (
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-all duration-150 ${
                open ? 'rotate-180 opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            />
          )}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-10 z-50 min-w-full w-max max-w-xs rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14)] py-1 no-scrollbar max-h-60 overflow-y-auto animate-popover-in">
          {options.map((opt) => {
            const selected = String(value) === String(opt.value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-xs text-left transition ${
                  selected
                    ? 'bg-slate-50 text-slate-900 font-medium'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
