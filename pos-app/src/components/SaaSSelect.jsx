import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export default function SaasSelect({
  value,
  onChange,
  options = [],
  placeholder = '—',
  accentColor = 'var(--fdl-primary, #334155)',
  dropUp = false,
  size = 'xs',
  hoverChevron = true,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );
  const current = normalized.find((o) => String(o.value) === String(value));

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`group w-full ${size === 'md' ? 'h-9 px-3 rounded-lg' : 'h-7 px-2 rounded'} border bg-white text-xs text-left flex items-center justify-between gap-1.5 transition focus:outline-none ${
          open ? 'border-slate-400 ring-1 ring-slate-200' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <span className={`truncate ${current && current.value !== '' ? 'text-slate-800 font-medium' : 'text-slate-400'}`}>
          {current ? current.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-all duration-150 ${open ? 'rotate-180 opacity-100' : hoverChevron ? 'opacity-0 group-hover:opacity-100' : ''}`}
        />
      </button>

      {open && (
        <div
          className={`absolute left-0 z-50 min-w-full w-max max-w-[220px] max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.16)] py-1 animate-popover-in ${
            dropUp ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {normalized.map((opt) => {
            const selected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-xs text-left flex items-center justify-between gap-3 transition ${
                  selected
                    ? 'bg-slate-50 text-slate-900 font-medium'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
