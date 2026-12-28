import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { getProvincesLevel2, getWardsByProvince, searchProvincesLevel2 } from '../services/vnAddressData';

function normalizeVn(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function composeFullAddress(detail = '', ward = '', province = '') {
  return [String(detail || '').trim(), String(ward || '').trim(), String(province || '').trim()]
    .filter(Boolean)
    .join(', ');
}

export function SearchSelect({
  value = '',
  options = [],
  placeholder = 'Chọn...',
  searchPlaceholder = 'Tìm nhanh...',
  emptyLabel = 'Không tìm thấy kết quả.',
  allowClear = false,
  clearLabel = 'Bỏ chọn',
  disabled = false,
  compact = false,
  filterFn = null,
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);

  const filtered = useMemo(() => {
    if (typeof filterFn === 'function') {
      return filterFn(query, options);
    }
    const q = normalizeVn(query);
    if (!q) return options;
    return (options || []).filter((opt) => normalizeVn(opt).includes(q));
  }, [options, query, filterFn]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative group">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`w-full ${
          compact ? 'h-8 px-2.5' : 'h-9 px-3'
        } rounded-lg border border-slate-200 bg-white hover:border-slate-300 disabled:bg-slate-50 disabled:text-slate-400 text-xs text-left flex items-center justify-between gap-1.5 focus:outline-none focus:border-[var(--fdl-primary)] transition`}
      >
        <span className={`truncate ${value ? 'text-slate-900' : 'text-slate-400'}`}>
          {value || placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-all duration-150 ${
            open ? 'opacity-100 rotate-180' : 'opacity-0 group-hover:opacity-100'
          }`}
        />
      </button>
      {open && (
        <div className="absolute left-0 right-0 mt-1 z-50 rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden animate-popover-in">
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full h-8 pl-8 pr-2 rounded-md border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
            {allowClear && value && (
              <button
                type="button"
                onClick={() => {
                  onChange?.('');
                  setOpen(false);
                  setQuery('');
                }}
                className="w-full px-3 py-1.5 text-left text-xs text-slate-500 hover:bg-slate-50"
              >
                {clearLabel}
              </button>
            )}
            {filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-xs font-light text-slate-900">{emptyLabel}</div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    onChange?.(item);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full px-3 py-1.5 text-left text-xs transition flex items-center justify-between gap-2 ${
                    value === item
                      ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{item}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Bộ chọn địa chỉ 2 cấp chuẩn (Tỉnh/TP -> Phường/Xã -> Số nhà, tên đường).
 */
export default function AddressPicker2Level({
  province = '',
  ward = '',
  detail = '',
  onChangeProvince,
  onChangeWard,
  onChangeDetail,
  onChangeAll,
  detailPlaceholder = 'Số nhà, tên đường...',
  compact = false,
  stacked = false,
}) {
  const provinceOptions = useMemo(() => getProvincesLevel2(), []);
  const wardOptions = useMemo(() => getWardsByProvince(province), [province]);

  const handleProvince = (nextProv) => {
    const wards = getWardsByProvince(nextProv);
    const nextWard = wards.includes(ward) ? ward : '';
    onChangeProvince?.(nextProv);
    if (nextWard !== ward) onChangeWard?.(nextWard);
    onChangeAll?.({ province: nextProv, ward: nextWard, detail });
  };

  const handleWard = (nextWard) => {
    onChangeWard?.(nextWard);
    onChangeAll?.({ province, ward: nextWard, detail });
  };

  const handleDetail = (nextDetail) => {
    onChangeDetail?.(nextDetail);
    onChangeAll?.({ province, ward, detail: nextDetail });
  };

  return (
    <div className="space-y-2">
      <div className={stacked ? 'space-y-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2'}>
        <SearchSelect
          value={province}
          options={provinceOptions}
          placeholder="Chọn Tỉnh / Thành phố..."
          searchPlaceholder="Tìm Tỉnh / Thành phố (VD: Sài Gòn, Đà Lạt)..."
          allowClear
          clearLabel="Bỏ chọn Tỉnh / TP"
          compact={compact}
          filterFn={(q) => searchProvincesLevel2(q)}
          onChange={handleProvince}
        />
        <SearchSelect
          value={ward}
          options={wardOptions}
          placeholder={province ? 'Chọn Phường / Xã...' : 'Chọn Tỉnh/TP trước...'}
          searchPlaceholder="Tìm nhanh Phường / Xã..."
          emptyLabel={province ? 'Không tìm thấy Phường / Xã.' : 'Vui lòng chọn Tỉnh / TP trước.'}
          allowClear
          clearLabel="Bỏ chọn Phường / Xã"
          compact={compact}
          onChange={handleWard}
        />
      </div>
      <input
        type="text"
        value={detail}
        onChange={(e) => handleDetail(e.target.value)}
        placeholder={detailPlaceholder}
        className={`w-full ${
          compact ? 'h-8 px-2.5' : 'h-9 px-3'
        } rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]`}
      />
    </div>
  );
}
