import React, { useMemo } from 'react';
import {
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  ShoppingCart,
  Wallet,
} from 'lucide-react';

export default function DashboardPage({
  products,
  orders,
  cashbook,
  onGoPos,
  onGoInventory,
  onGoCashbook,
}) {
  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const kpis = useMemo(() => {
    const orderRevenue = (orders || []).reduce((s, o) => s + (Number(o.total) || 0), 0);
    const extraIn = (cashbook || [])
      .filter((c) => c.type === 'in')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const totalOut = (cashbook || [])
      .filter((c) => c.type === 'out')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const totalDebt = (cashbook || [])
      .filter((c) => c.type === 'debt')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const totalIn = orderRevenue + extraIn;
    const netCashflow = totalIn - totalOut;
    const lowStockItems = (products || []).filter((p) => Number(p.stock ?? 0) <= 5);

    return {
      totalIn,
      totalOut,
      netCashflow,
      totalDebt,
      orderCount: (orders || []).length,
      lowStockItems,
    };
  }, [products, orders, cashbook]);

  const maxChartVal = Math.max(kpis.totalIn, kpis.totalOut, 1);

  return (
    <div className="space-y-5">
      {/* 4 Thẻ KPI chuẩn phẳng 1px */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tổng Thu (Đơn + Thu khác)</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-600 tabular-nums">
            {formatVnd(kpis.totalIn)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{kpis.orderCount} phiếu tính tiền</div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tổng Chi (Nhập hàng / Chi phí)</span>
            <ArrowUpRight className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-rose-600 tabular-nums">
            {formatVnd(kpis.totalOut)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Từ sổ thu chi</div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Lãi / Lỗ Dòng Tiền</span>
            <TrendingUp className="w-4 h-4 text-slate-700" />
          </div>
          <div
            className={`mt-2 text-2xl font-extrabold tabular-nums ${
              kpis.netCashflow >= 0 ? 'text-slate-900' : 'text-rose-600'
            }`}
          >
            {formatVnd(kpis.netCashflow)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Thu trừ Chi thực tế</div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Công nợ khách đang ghi</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-600 tabular-nums">
            {formatVnd(kpis.totalDebt)}
          </div>
          <button
            type="button"
            onClick={onGoCashbook}
            className="mt-1 text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Xem sổ công nợ &rarr;
          </button>
        </div>
      </div>

      {/* Hàng 2: Cảnh báo tồn kho ít + Biểu đồ so sánh Thu/Chi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-amber-50/50">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 uppercase tracking-wide">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Cảnh báo hàng tồn ít ({kpis.lowStockItems.length})</span>
            </div>
            <button
              type="button"
              onClick={onGoInventory}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Nhập kho ngay
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {kpis.lowStockItems.slice(0, 6).map((p) => (
              <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{p.displayName || p.name}</div>
                  <div className="text-[11px] text-slate-400">{p.category || 'Sản phẩm'}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold tabular-nums">
                  Còn {p.stock ?? 0}
                </span>
              </div>
            ))}
            {kpis.lowStockItems.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                Tất cả sản phẩm đang ở mức tồn kho an toàn.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200 p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wide mb-4">
              Tỷ trọng Thu – Chi Kỳ Hiện Tại
            </div>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">Tổng Thu</span>
                  <span className="font-bold text-emerald-600 tabular-nums">
                    {formatVnd(kpis.totalIn)}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{ width: `${Math.round((kpis.totalIn / maxChartVal) * 100)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">Tổng Chi</span>
                  <span className="font-bold text-rose-600 tabular-nums">
                    {formatVnd(kpis.totalOut)}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 rounded-full"
                    style={{ width: `${Math.round((kpis.totalOut / maxChartVal) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 flex gap-2">
            <button
              type="button"
              onClick={onGoPos}
              className="flex-1 h-9 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" /> Mở quầy POS
            </button>
            <button
              type="button"
              onClick={onGoCashbook}
              className="flex-1 h-9 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              + Ghi Thu / Chi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
