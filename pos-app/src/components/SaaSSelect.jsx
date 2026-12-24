import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export default function SaaSSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Chọn...',
  size = 'sm',
  align = 'left',
  className = '',
  menuClassName = '',
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );
  const current = normalized.find((o) => o.value === value);
  const hCls = size === 'xs' ? 'h-7 px-2 text-[11px]' : 'h-8 px-2.5 text-xs';

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={`w-full ${hCls} rounded-lg border bg-white text-left inline-flex items-center justify-between gap-1.5 transition ${
          open
            ? 'border-emerald-500 ring-2 ring-emerald-500/15'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
          {current?.dotColor && (
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: current.dotColor }}
            />
          )}
          <span className={`truncate font-medium ${current ? 'text-slate-800' : 'text-slate-400'}`}>
            {current?.shortLabel || current?.label || placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180 text-emerald-600' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1 z-50 min-w-full w-max max-w-[260px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1 max-h-60 overflow-y-auto no-scrollbar ${menuClassName}`}
        >
          {normalized.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-left transition ${
                  selected
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100/80 font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {opt.dotColor && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
