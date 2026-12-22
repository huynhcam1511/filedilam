import React, { useMemo, useState } from 'react';
import { MoreVertical, Printer, Search, X } from 'lucide-react';

export default function OrdersPage({ orders, onPrintOrder }) {
  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [openMenuId, setOpenMenuId] = useState(null);

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (orders || []).filter((o) => {
      const matchMethod = methodFilter === 'ALL' || o.paymentMethod === methodFilter;
      const matchQ =
        !q ||
        (o.id || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => (it.name || '').toLowerCase().includes(q));
      return matchMethod && matchQ;
    });
  }, [orders, query, methodFilter]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn ALOCAL */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              name="orders-search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã phiếu, tên món..."
              className="h-9 w-64 pl-8 pr-7 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'cash', label: 'Tiền mặt' },
              { id: 'vietqr', label: 'VietQR' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMethodFilter(f.id)}
                className={`h-8 px-3 rounded-lg text-xs font-medium border transition ${
                  methodFilter === f.id
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {filtered.length} phiếu tính tiền
        </span>
      </header>

      {/* Full-Bleed Table với Freeze Panes & Hover viền trái emerald */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mã phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mặt hàng</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Phương thức</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Tổng tiền</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 w-12"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((o) => (
              <tr
                key={o.id}
                className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {o.id}
                </td>
                <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                  {(o.items || []).map((it) => `${it.name} (x${it.qty})`).join(', ')}
                </td>
                <td className="px-4 py-3.5 text-xs font-medium text-slate-600 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        o.paymentMethod === 'vietqr' ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    {o.paymentMethod === 'vietqr' ? 'VietQR' : 'Tiền mặt'}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-right text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatVnd(o.total)}
                </td>
                <td className="px-4 py-3.5 text-right relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === o.id ? null : o.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === o.id && (
                    <div className="absolute right-4 top-10 z-40 w-40 rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          onPrintOrder(o);
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-400" />
                        <span>In lại phiếu</span>
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">
                  Không tìm thấy phiếu tính tiền nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
