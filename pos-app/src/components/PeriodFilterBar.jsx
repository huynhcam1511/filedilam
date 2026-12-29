import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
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
  const [monthOpen, setMonthOpen] = useState(false);
  const customMatch = String(period || '').match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  const monthMatch = String(period || '').match(/^(\d{4})-(\d{2})$/);
  const [fromDate, setFromDate] = useState(() => customMatch?.[1] || '2026-02-01');
  const [toDate, setToDate] = useState(() => customMatch?.[2] || '2026-02-28');

  const monthsWithData = useMemo(() => {
    const set = new Set();
    [...(orders || []), ...(cashbook || [])].forEach((it) => {
      const d = parseItemDate(it);
      if (d) {
        set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
    });
    return set;
  }, [orders, cashbook]);

  const latestMonthWithData = useMemo(() => {
    const arr = Array.from(monthsWithData).sort();
    return arr.length ? arr[arr.length - 1] : '';
  }, [monthsWithData]);

  const [pickerYear, setPickerYear] = useState(() => {
    if (monthMatch) return Number(monthMatch[1]);
    if (latestMonthWithData) return Number(latestMonthWithData.slice(0, 4));
    return new Date().getFullYear();
  });

  const isMonthSelected = Boolean(monthMatch);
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
              setMonthOpen(false);
              onChange(opt.id);
            }}
            style={
              period === opt.id
                ? {
                    backgroundColor: '#ffffff',
                    color: activeTheme?.text || 'var(--fdl-primary-text, #0f172a)',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                  }
                : undefined
            }
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition whitespace-nowrap ${
              period === opt.id ? '' : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Chọn Tháng (Popover SaaS lưới 12 tháng, bỏ native select) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setRangeOpen(false);
            setMonthOpen((o) => !o);
          }}
          style={
            isMonthSelected
              ? {
                  borderColor: activeTheme?.primary || 'var(--fdl-primary, #334155)',
                  color: activeTheme?.text || 'var(--fdl-primary-text, #0f172a)',
                  backgroundColor: activeTheme?.light || 'var(--fdl-primary-soft)',
                }
              : undefined
          }
          className={`group h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center whitespace-nowrap transition ${
            monthOpen ? 'gap-1.5' : 'gap-0 group-hover:gap-1.5'
          }`}
        >
          <span>{isMonthSelected ? formatPeriodLabel(period) : 'Chọn tháng'}</span>
          <ChevronDown
            className={`h-3 text-slate-500 shrink-0 overflow-hidden transition-all duration-150 ${
              monthOpen
                ? 'w-3 rotate-180 opacity-100'
                : 'w-0 opacity-0 group-hover:w-3 group-hover:opacity-100'
            }`}
          />
        </button>

        {monthOpen && (
          <div className="absolute right-0 top-9 z-50 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-3 space-y-2.5 animate-popover-in">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPickerYear((y) => y - 1)}
                className="w-6 h-6 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-600"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-900 tabular-nums">Năm {pickerYear}</span>
              <button
                type="button"
                onClick={() => setPickerYear((y) => y + 1)}
                className="w-6 h-6 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-600"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: 12 }, (_, idx) => {
                const mm = String(idx + 1).padStart(2, '0');
                const ym = `${pickerYear}-${mm}`;
                const selected = period === ym;
                const hasData = monthsWithData.has(ym);
                return (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => {
                      onChange(ym);
                      setMonthOpen(false);
                    }}
                    style={
                      selected
                        ? { backgroundColor: activeTheme?.primary || 'var(--fdl-primary, #334155)', color: '#ffffff' }
                        : undefined
                    }
                    className={`h-8 rounded-lg text-[11px] font-semibold relative flex items-center justify-center transition ${
                      selected
                        ? ''
                        : hasData
                        ? 'bg-slate-50 text-slate-900 hover:bg-[var(--fdl-primary-soft)] hover:text-[var(--fdl-primary-text)] border border-slate-200'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    T{idx + 1}
                    {hasData && !selected && (
                      <span
                        className="w-1.5 h-1.5 rounded-full absolute bottom-1"
                        style={{ backgroundColor: activeTheme?.primary || 'var(--fdl-primary, #334155)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] font-light text-slate-900">
              <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <span
                  className="w-1.5 h-1.5 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: activeTheme?.primary || 'var(--fdl-primary, #334155)' }}
                />
                <span>Có dữ liệu</span>
              </span>
              {latestMonthWithData && (
                <button
                  type="button"
                  onClick={() => {
                    setPickerYear(Number(latestMonthWithData.slice(0, 4)));
                    onChange(latestMonthWithData);
                    setMonthOpen(false);
                  }}
                  style={{ color: activeTheme?.text || 'var(--fdl-primary-text, #0f172a)' }}
                  className="font-semibold hover:underline whitespace-nowrap shrink-0"
                >
                  Tháng mới nhất ({latestMonthWithData.slice(5, 7)}/{latestMonthWithData.slice(0, 4)})
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Chọn Từ ngày – Đến ngày */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setMonthOpen(false);
            setRangeOpen((o) => !o);
          }}
          style={
            isCustomSelected
              ? {
                  borderColor: activeTheme?.primary || 'var(--fdl-primary, #334155)',
                  color: activeTheme?.text || 'var(--fdl-primary-text, #0f172a)',
                  backgroundColor: activeTheme?.light || 'var(--fdl-primary-soft)',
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
            className="absolute right-0 top-9 z-50 w-80 rounded-xl border border-slate-200 bg-white shadow-xl p-3.5 space-y-3 animate-popover-in"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">Chọn khoảng ngày</span>
              <button
                type="button"
                onClick={() => setRangeOpen(false)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-900 mb-1">Từ ngày</label>
                <div className="relative w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs tabular-nums">
                  <span className={fromDate ? 'text-slate-900 font-medium' : 'text-slate-400'}>
                    {fromDate ? fromDate.split('-').reverse().join('/') : 'dd/mm/yyyy'}
                  </span>
                  <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-900 mb-1">Đến ngày</label>
                <div className="relative w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs tabular-nums">
                  <span className={toDate ? 'text-slate-900 font-medium' : 'text-slate-400'}>
                    {toDate ? toDate.split('-').reverse().join('/') : 'dd/mm/yyyy'}
                  </span>
                  <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setRangeOpen(false);
                  onChange('7d');
                }}
                className="flex-1 h-7 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Mặc định
              </button>
              <button
                type="submit"
                style={{ backgroundColor: activeTheme?.primary || 'var(--fdl-primary, #334155)' }}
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
