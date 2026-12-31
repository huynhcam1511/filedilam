import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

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
  const [menuStyle, setMenuStyle] = useState(null);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );
  const current = normalized.find((o) => String(o.value) === String(value));

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined' || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const shouldDropUp = Boolean(dropUp) || (spaceBelow < 220 && spaceAbove > spaceBelow);
    const measuredWidth = menuRef.current?.offsetWidth || 0;
    const maxWidth = Math.max(rect.width, Math.min(280, window.innerWidth - 16));
    const effectiveWidth = Math.min(Math.max(rect.width, measuredWidth), maxWidth);
    const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - effectiveWidth - 8));

    setMenuStyle({
      position: 'fixed',
      left: clampedLeft,
      minWidth: rect.width,
      maxWidth: Math.min(280, window.innerWidth - 16),
      zIndex: 120,
      ...(shouldDropUp
        ? { bottom: Math.max(8, window.innerHeight - rect.top + 4) }
        : { top: Math.max(8, rect.bottom + 4) }),
    });
  }, [dropUp]);

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    updatePosition();
    const raf = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => updatePosition())
      : null;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      if (raf !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(raf);
      }
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition, normalized.length]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e) => {
      const inWrap = wrapRef.current && wrapRef.current.contains(e.target);
      const inMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!inWrap && !inMenu) {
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

  const menuNode =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            style={
              menuStyle || {
                position: 'fixed',
                left: 8,
                top: 8,
                zIndex: 120,
                visibility: 'hidden',
              }
            }
            className="w-max max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.16)] py-1 animate-popover-in"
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
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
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

      {menuNode}
    </div>
  );
}
