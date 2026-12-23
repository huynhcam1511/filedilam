import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';
import { parseItemDate } from '../services/quota';

export function formatPeriodLabel(period) {
  if (!period || period === '7d') return '7 ngày gần nhất';
  if (period === 'today') return 'Hôm nay';
  if (period === 'month') return 'Tháng này';
  if (period === 'all') return 'Tất cả (3 tháng)';
  const mm = String(period).match(/^(\d{4})-(\d{2})$/);
  if (mm) return `Tháng ${mm[2]}/${mm[1]}`;
  const cm = String(period).match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  if (cm) {
    const fmt = (iso) => iso.split('-').reverse().join('/');
    return `${fmt(cm[1])} – ${fmt(cm[2])}`;
  }
  return '7 ngày gần nhất';
}

export default function PeriodFilterBar({
  period,
  onChange,
  orders = [],
  cashbook = [],
  activeTheme,
}) {
  const [rangeOpen, setRangeOpen] = useState(false);
  const customMatch = String(period || '').match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  const [fromDate, setFromDate] = useState(() => customMatch?.[1] || '2026-02-01');
  const [toDate, setToDate] = useState(() => customMatch?.[2] || '2026-02-28');

  const availableMonths = useMemo(() => {
    const set = new Set(['2025-12', '2026-01', '2026-02']);
    const now = new Date();
    set.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    [...(orders || []), ...(cashbook || [])].forEach((it) => {
      const d = parseItemDate(it);
      if (d) {
        set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
    });
    return Array.from(set).sort().reverse();
  }, [orders, cashbook]);

  const isMonthSelected = /^\d{4}-\d{2}$/.test(String(period || ''));
  const isCustomSelected = Boolean(customMatch);

  const handleApplyRange = (e) => {
    e.preventDefault();
    if (!fromDate || !toDate) return;
    const start = fromDate <= toDate ? fromDate : toDate;
    const end = fromDate <= toDate ? toDate : fromDate;
    onChange(`custom:${start}..${end}`);
    setRangeOpen(false);
  };

  return (
    <div className="flex items-center gap-1.5 flex-wrap relative">
      {/* 3 nút nhanh: Hôm nay | 7 ngày | Tất cả */}
      <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/80 p-0.5">
        {[
          { id: 'today', label: 'Hôm nay' },
          { id: '7d', label: '7 ngày' },
          { id: 'all', label: 'Tất cả' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setRangeOpen(false);
              onChange(opt.id);
            }}
            style={
              period === opt.id
                ? {
                    backgroundColor: '#ffffff',
                    color: activeTheme?.text || '#047857',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                  }
                : undefined
            }
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition whitespace-nowrap ${
              period === opt.id ? '' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Chọn Tháng mấy */}
      <div className="relative inline-flex items-center">
        <select
          aria-label="Chọn tháng"
          value={isMonthSelected ? period : ''}
          onChange={(e) => {
            setRangeOpen(false);
            if (e.target.value) onChange(e.target.value);
          }}
          style={
            isMonthSelected
              ? {
                  borderColor: activeTheme?.primary || '#059669',
                  color: activeTheme?.text || '#047857',
                  backgroundColor: activeTheme?.light || '#ecfdf5',
                }
              : undefined
          }
          className="h-7 pl-2.5 pr-6 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 appearance-none cursor-pointer focus:outline-none"
        >
          <option value="">Tháng mấy...</option>
          {availableMonths.map((ym) => {
            const [y, m] = ym.split('-');
            return (
              <option key={ym} value={ym}>
                Tháng {m}/{y}
              </option>
            );
          })}
        </select>
        <ChevronDown className="w-3 h-3 text-slate-400 pointer-events-none absolute right-2" />
      </div>

      {/* Chọn Từ ngày – Đến ngày */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setRangeOpen((o) => !o)}
          style={
            isCustomSelected
              ? {
                  borderColor: activeTheme?.primary || '#059669',
                  color: activeTheme?.text || '#047857',
                  backgroundColor: activeTheme?.light || '#ecfdf5',
                }
              : undefined
          }
          className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap transition"
        >
          <Calendar className="w-3 h-3 shrink-0" />
          <span>{isCustomSelected ? formatPeriodLabel(period) : 'Từ ngày – Đến ngày'}</span>
        </button>

        {rangeOpen && (
          <form
            onSubmit={handleApplyRange}
            className="absolute right-0 top-9 z-50 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800">Chọn khoảng ngày</span>
              <button
                type="button"
                onClick={() => setRangeOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Từ ngày</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full h-8 px-1.5 rounded-lg border border-slate-200 text-[11px] text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Đến ngày</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full h-8 px-1.5 rounded-lg border border-slate-200 text-[11px] text-slate-800"
                />
              </div>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setRangeOpen(false);
                  onChange('7d');
                }}
                className="flex-1 h-7 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Mặc định
              </button>
              <button
                type="submit"
                style={{ backgroundColor: activeTheme?.primary || '#059669' }}
                className="flex-1 h-7 rounded-lg text-white text-[11px] font-semibold hover:brightness-105"
              >
                Áp dụng
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
