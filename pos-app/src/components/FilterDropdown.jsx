import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';

export default function FilterDropdown({ label, options = [], value, onChange }) {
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
        className={`h-9 px-3 rounded-lg border text-xs inline-flex items-center gap-1.5 transition whitespace-nowrap focus:outline-none ${
          open
            ? 'border-slate-400 bg-white text-slate-900 ring-1 ring-slate-200'
            : isActive
            ? 'border-slate-300 bg-slate-50 text-slate-900 font-medium hover:bg-slate-100/80'
            : 'border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 hover:border-slate-300'
        }`}
      >
        {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />}
        {isActive ? (
          <span className="inline-flex items-center gap-1 max-w-[180px] truncate">
            <span className="text-slate-900 font-light">{label}:</span>
            <span className="text-slate-900 font-medium truncate">{selectedOpt?.label || value}</span>
          </span>
        ) : !hasReset && selectedOpt ? (
          <span className="inline-flex items-center gap-1 max-w-[180px] truncate">
            <span className="text-slate-900 font-light">{label}:</span>
            <span className="text-slate-900 font-medium truncate">{selectedOpt.label}</span>
          </span>
        ) : (
          <span>{label}</span>
        )}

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
            className="ml-0.5 p-0.5 rounded hover:bg-slate-200/80 text-slate-400 hover:text-slate-700 transition"
            title="Xóa lọc"
          >
            <X className="w-3 h-3" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-10 z-50 min-w-[180px] max-w-[240px] rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14)] py-1 no-scrollbar max-h-60 overflow-y-auto animate-popover-in">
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
