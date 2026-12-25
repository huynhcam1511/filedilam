import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Box,
  Clock,
  FileText,
  PackageCheck,
  Search,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { matchesInitials } from '../services/quota';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

const TYPE_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'order', label: 'Đơn hàng' },
  { id: 'product', label: 'Sản phẩm' },
  { id: 'cashbook', label: 'Thu–Chi & Nợ' },
  { id: 'stockin', label: 'Nhập kho' },
  { id: 'customer', label: 'Khách hàng' },
];

export function buildMasterSearchResults({
  query = '',
  typeFilter = 'all',
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  auditLogs = [],
  navItems = [],
}) {
  const q = String(query || '').trim();
  if (!q) return [];

  const matches = (fields) => fields.some((f) => f && matchesInitials(String(f), q));
  const results = [];

  if (typeFilter === 'all') {
    (navItems || []).forEach((nav) => {
      if (matches([nav.label, nav.group])) {
        results.push({
          key: `nav:${nav.id}`,
          type: 'nav',
          badge: 'Phân hệ',
          title: nav.label,
          subtitle: nav.group || 'Điều hướng nhanh',
          tab: nav.id,
        });
      }
    });
  }

  if (typeFilter === 'all' || typeFilter === 'order') {
    (orders || []).forEach((o) => {
      const itemNames = (o.items || []).map((i) => i.name).join(', ');
      if (matches([o.id, o.trackingCode, o.platformOrderId, o.customerName, o.customerPhone, o.channel, o.carrier, itemNames])) {
        results.push({
          key: `ord:${o.id}`,
          type: 'order',
          badge: o.channel || 'Đơn hàng',
          title: `${o.id}${o.customerName ? ` • ${o.customerName}` : ''}`,
          subtitle: [o.dateStr || o.date, o.trackingCode, itemNames].filter(Boolean).join(' • '),
          amount: formatVnd(o.total),
          tab: 'orders',
          payload: o,
        });
      }
    });
  }

  if (typeFilter === 'all' || typeFilter === 'product') {
    (products || []).forEach((p) => {
      if (matches([p.id, p.displayName || p.name, p.category])) {
        results.push({
          key: `prd:${p.id}`,
          type: 'product',
          badge: p.category || 'Sản phẩm',
          title: p.displayName || p.name,
          subtitle: `${p.id} • Tồn: ${p.stock ?? 0}`,
          amount: Number(p.price) > 0 ? formatVnd(p.price) : `Vốn ${formatVnd(p.cost)}`,
          tab: 'inventory',
          payload: p,
        });
      }
    });
  }

  if (typeFilter === 'all' || typeFilter === 'cashbook') {
    (cashbook || []).forEach((c) => {
      if (matches([c.id, c.title, c.partner, c.phone, c.expenseGroup, c.category])) {
        const isDebt = c.type === 'debt';
        results.push({
          key: `cb:${c.id}`,
          type: 'cashbook',
          badge: isDebt ? 'Công nợ' : c.type === 'in' ? 'Thu tiền' : 'Chi tiền',
          title: c.title || c.id,
          subtitle: [c.id, c.dateStr || c.date, c.partner].filter(Boolean).join(' • '),
          amount: formatVnd(c.amount),
          tab: isDebt ? 'customers' : 'cashbook',
          payload: c,
        });
      }
    });
  }

  if (typeFilter === 'all' || typeFilter === 'stockin') {
    (stockIns || []).forEach((s) => {
      if (matches([s.id, s.productName, s.productId, s.supplier, s.invoiceCode])) {
        results.push({
          key: `stk:${s.id}`,
          type: 'stockin',
          badge: 'Nhập kho',
          title: `${s.id} • ${s.productName || s.productId}`,
          subtitle: [s.dateStr || s.date, s.supplier, `SL: ${s.qty}`].filter(Boolean).join(' • '),
          amount: formatVnd(s.totalAmount ?? s.totalCost),
          tab: 'stockin',
          payload: s,
        });
      }
    });
  }

  if (typeFilter === 'all' || typeFilter === 'customer') {
    const custMap = new Map();
    (orders || []).forEach((o) => {
      const name = String(o.customerName || '').trim();
      const phone = String(o.customerPhone || '').trim();
      if (!name && !phone) return;
      const k = phone || name.toLowerCase();
      if (!custMap.has(k)) {
        custMap.set(k, { name: name || phone, phone, count: 0, total: 0 });
      }
      const cur = custMap.get(k);
      cur.count += 1;
      cur.total += Number(o.total) || 0;
    });
    custMap.forEach((c, k) => {
      if (matches([c.name, c.phone])) {
        results.push({
          key: `cust:${k}`,
          type: 'customer',
          badge: 'Khách hàng',
          title: c.name,
          subtitle: [c.phone, `${c.count} đơn`].filter(Boolean).join(' • '),
          amount: formatVnd(c.total),
          tab: 'customers',
        });
      }
    });
  }

  if (typeFilter === 'all') {
    (shifts || []).forEach((sh) => {
      if (matches([sh.id, sh.staffName, sh.note])) {
        results.push({
          key: `shf:${sh.id}`,
          type: 'shift',
          badge: 'Ca làm việc',
          title: `${sh.id} • ${sh.staffName || ''}`,
          subtitle: sh.openedAtStr || sh.date || '',
          tab: 'shifts',
        });
      }
    });
    (auditLogs || []).forEach((l) => {
      if (matches([l.id, l.actorEmail, l.summary, l.module])) {
        results.push({
          key: `log:${l.id}`,
          type: 'log',
          badge: 'Nhật ký',
          title: l.summary || l.id,
          subtitle: `${l.id} • ${l.actorEmail || ''}`,
          tab: 'settings',
        });
      }
    });
  }

  return results.slice(0, 30);
}

const ICON_BY_TYPE = {
  nav: ArrowRight,
  order: ShoppingBag,
  product: Box,
  cashbook: Banknote,
  stockin: PackageCheck,
  customer: Users,
  shift: Clock,
  log: FileText,
};

export default function MasterSearch({
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  auditLogs = [],
  navItems = [],
  preset = null,
  onSelectTab,
  onInspectOrder,
}) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const mobileInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 640) {
          setMobileOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 30);
        } else {
          inputRef.current?.focus();
          setOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const results = useMemo(
    () =>
      buildMasterSearchResults({
        query,
        typeFilter,
        products,
        orders,
        cashbook,
        stockIns,
        shifts,
        auditLogs,
        navItems,
      }),
    [query, typeFilter, products, orders, cashbook, stockIns, shifts, auditLogs, navItems]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, typeFilter]);

  const handleSelect = (item) => {
    if (!item) return;
    if (item.tab) onSelectTab?.(item.tab);
    setOpen(false);
    setMobileOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setOpen(false);
      setMobileOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSelect(results[activeIndex] || results[0]);
    }
  };

  const renderResultsList = () => (
    <>
      <div className="px-2.5 py-2 border-b border-slate-100 flex items-center gap-1 overflow-x-auto no-scrollbar bg-slate-50/60">
        {TYPE_FILTERS.map((tf) => (
          <button
            key={tf.id}
            type="button"
            onClick={() => setTypeFilter(tf.id)}
            className={`h-6 px-2 rounded-md text-[11px] font-medium whitespace-nowrap transition ${
              typeFilter === tf.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {tf.label}
          </button>
        ))}
      </div>

      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
        {results.map((item, idx) => {
          const Icon = ICON_BY_TYPE[item.type] || Search;
          const active = idx === activeIndex;
          return (
            <div
              key={item.key}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => handleSelect(item)}
              className={`px-3 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition ${
                active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">{item.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.amount && (
                  <span className="text-xs font-bold text-slate-800 tabular-nums">{item.amount}</span>
                )}
                <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                  {item.badge}
                </span>
                {item.type === 'order' && onInspectOrder && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectOrder(item.payload);
                      setOpen(false);
                      setMobileOpen(false);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    In
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {results.length === 0 && (
          <div className="py-8 text-center text-xs text-slate-400">
            Không tìm thấy dữ liệu khớp "{query}"
          </div>
        )}
      </div>
    </>
  );

  return (
    <div ref={wrapRef} className="relative flex items-center justify-end sm:justify-center sm:flex-1 sm:max-w-md sm:mx-2">
      {/* Mobile trigger button (< sm) */}
      <button
        type="button"
        aria-label="Tìm kiếm toàn hệ thống"
        onClick={() => {
          setMobileOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 30);
        }}
        className="sm:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0"
      >
        <Search className="w-4 h-4" />
      </button>

      {/* Desktop search bar (>= sm) */}
      <div className="hidden sm:flex relative items-center w-full">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={preset?.enableShipping ? 'Tìm đơn hàng, vận đơn, sản phẩm...' : 'Tìm đơn hàng, sản phẩm, khách hàng...'}
          className="w-full h-9 pl-8 pr-14 rounded-lg border border-slate-200/90 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-mono font-medium text-slate-400 absolute right-2 pointer-events-none">
            Ctrl K
          </kbd>
        )}
      </div>

      {/* Desktop dropdown */}
      {open && query.trim() && (
        <div className="hidden sm:block absolute left-0 right-0 top-11 z-50 rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          {renderResultsList()}
        </div>
      )}

      {/* Mobile full-width search overlay */}
      {mobileOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 bg-slate-900/40 p-3 pt-4 flex flex-col"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-full rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-2.5 border-b border-slate-200 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={mobileInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tìm đơn hàng, vận đơn, SP, khách..."
                className="flex-1 h-8 text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="px-2 py-1 rounded-md text-xs font-medium text-slate-500 hover:bg-slate-100"
              >
                Đóng
              </button>
            </div>
            {query.trim() ? (
              renderResultsList()
            ) : (
              <div className="px-4 py-6 text-center text-xs text-slate-400">
                Nhập mã đơn, vận đơn, tên sản phẩm, khách hàng hoặc nội dung thu chi...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
