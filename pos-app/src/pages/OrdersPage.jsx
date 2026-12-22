import React, { useMemo } from 'react';
import { Printer, Receipt, TrendingUp, ShoppingBag } from 'lucide-react';

export default function OrdersPage({ orders, onPrintOrder }) {
  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const stats = useMemo(() => {
    const totalRevenue = (orders || []).reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const totalCount = (orders || []).length;
    const avgOrder = totalCount > 0 ? Math.round(totalRevenue / totalCount) : 0;
    return { totalRevenue, totalCount, avgOrder };
  }, [orders]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tổng doanh thu</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-600 tabular-nums">
            {formatVnd(stats.totalRevenue)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tổng số đơn hàng</span>
            <ShoppingBag className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalCount} đơn
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Trung bình / đơn</span>
            <Receipt className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatVnd(stats.avgOrder)}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">Lịch sử Phiếu tính tiền</h3>
          <span className="text-xs text-slate-500">{stats.totalCount} phiếu</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-5 py-3">Mã phiếu</th>
                <th className="px-5 py-3">Mặt hàng</th>
                <th className="px-5 py-3">Thanh toán</th>
                <th className="px-5 py-3 text-right">Tổng tiền</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(orders || []).map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-bold text-slate-900 whitespace-nowrap">{o.id}</td>
                  <td className="px-5 py-3 text-slate-600">
                    {(o.items || []).map((it) => `${it.name} (x${it.qty})`).join(', ')}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        o.paymentMethod === 'vietqr'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {o.paymentMethod === 'vietqr' ? 'VietQR' : 'Tiền mặt'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-extrabold text-emerald-600 tabular-nums whitespace-nowrap">
                    {formatVnd(o.total)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onPrintOrder(o)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5" /> In lại
                    </button>
                  </td>
                </tr>
              ))}
              {(!orders || orders.length === 0) && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                    Chưa có phiếu tính tiền nào. Hãy tạo đơn đầu tiên ở màn hình Bán hàng!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
