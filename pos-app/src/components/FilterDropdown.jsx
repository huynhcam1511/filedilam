import React, { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';

export default function FilterDropdown({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const isActive = value !== 'ALL' && Boolean(value);

  useEffect(() => {
    function handleOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div ref={ref} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`h-9 px-3 rounded-lg border text-xs inline-flex items-center gap-2 transition ${
          isActive
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold'
            : 'border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50'
        }`}
      >
        <span>{label}</span>
        {isActive && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onChange('ALL');
              setOpen(false);
            }}
            className="p-0.5 rounded hover:bg-emerald-200/60 text-emerald-700"
            title="Xóa lọc"
          >
            <X className="w-3 h-3" />
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-10 z-50 min-w-[200px] rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 no-scrollbar max-h-60 overflow-y-auto">
          {options.map((opt) => {
            const selected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs text-left transition ${
                  selected
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100/80'
                }`}
              >
                <span>{opt.label}</span>
                {selected && <Check className="w-3.5 h-3.5 text-emerald-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
