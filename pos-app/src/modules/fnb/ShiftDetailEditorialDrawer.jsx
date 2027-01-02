import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Printer,
  Receipt,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import SideDrawer from '../../components/SideDrawer';
import { buildShiftEditorialBreakdown } from '../../services/fnbHelpers';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const TABS = [
  { id: 'orders', label: 'Đơn trong ca' },
  { id: 'cashbook', label: 'Thu – Chi' },
  { id: 'debts', label: 'Công nợ' },
  { id: 'alerts', label: 'Cần kiểm tra' },
];

export function ShiftDetailEditorialDrawer({
  open = false,
  onClose,
  shift = null,
  orders = [],
  cashbook = [],
  products = [],
  auditLogs = [],
  shiftStats = null,
  onPrintShiftSlip,
  onOpenCloseShift,
}) {
  const [activeTab, setActiveTab] = useState('orders');

  const breakdown = useMemo(() => {
    if (!shift) return null;
    return buildShiftEditorialBreakdown(shift, {
      orders,
      cashbook,
      products,
      auditLogs,
    });
  }, [shift, orders, cashbook, products, auditLogs]);

  const kpis = breakdown?.kpis || {
    totalRevenue: Number(shiftStats?.totalRevenue) || 0,
    cashCollected: Number(shiftStats?.cashCollected) || 0,
    bankAndAppCollected: Number(shiftStats?.bankAndAppCollected) || 0,
    cashOut: Number(shiftStats?.cashOut) || 0,
    cashDiff: Number(shift?.diff) || 0,
    orderCount: 0,
    alertCount: 0,
  };

  const diffValue = Number(kpis.cashDiff) || 0;

  return (
    <SideDrawer
      open={open && Boolean(shift)}
      onClose={onClose}
      title={shift ? `Chi tiết ca ${shift.id || ''}` : 'Chi tiết ca làm việc'}
      subtitle={
        shift
          ? `${shift.staffName || 'Thu ngân'} • Mở lúc ${shift.openedAtStr || '—'}${
              shift.closedAtStr ? ` • Đóng lúc ${shift.closedAtStr}` : ' • Đang mở ca'
            }`
          : ''
      }
      widthClass="max-w-3xl"
      footer={
        shift && (
          <div className="w-full flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500 tabular-nums">
              Tiền đầu ca: <span className="font-semibold text-slate-800">{formatVnd(shift.openingCash || 0)}</span>
              {' • '}
              Két dự kiến: <span className="font-semibold text-slate-800">{formatVnd(kpis.expectedCash || 0)}</span>
            </div>
            <div className="flex items-center gap-2">
              {typeof onPrintShiftSlip === 'function' && (
                <button
                  type="button"
                  onClick={() => onPrintShiftSlip(shift, breakdown)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In phiếu bàn giao</span>
                </button>
              )}
              {shift.status !== 'closed' && typeof onOpenCloseShift === 'function' && (
                <button
                  type="button"
                  onClick={() => onOpenCloseShift(shift)}
                  className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
                >
                  Chốt ca ngay
                </button>
              )}
            </div>
          </div>
        )
      }
    >
      {shift && breakdown && (
        <div className="space-y-5">
          {/* 5-KPI Flat Divider Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-white">
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">Doanh thu ca</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatVnd(kpis.totalRevenue)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">Thực thu tiền mặt</p>
              <p className="text-sm font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
                {formatVnd(kpis.cashCollected)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">Chuyển khoản / App</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatVnd(kpis.bankAndAppCollected)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">Chi trong ca</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatVnd(kpis.cashOut)}
              </p>
            </div>
            <div className="px-3 py-2.5">
              <p className="text-[11px] text-slate-500">Chênh lệch két</p>
              <p
                className={`text-sm font-bold tabular-nums mt-0.5 ${
                  diffValue === 0
                    ? 'text-slate-900'
                    : diffValue < 0
                    ? 'text-rose-600'
                    : 'text-amber-700'
                }`}
              >
                {diffValue > 0 ? `+${formatVnd(diffValue)}` : formatVnd(diffValue)}
              </p>
            </div>
          </div>

          {/* 4 Tabs */}
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
              {TABS.map((tab) => {
                const count =
                  tab.id === 'orders'
                    ? breakdown.ordersInShift.length
                    : tab.id === 'cashbook'
                    ? breakdown.cashbookInShift.length
                    : tab.id === 'debts'
                    ? breakdown.debtsInShift.length
                    : breakdown.auditAlertsInShift.length;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition whitespace-nowrap inline-flex items-center gap-1.5 ${
                      active
                        ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[11px] tabular-nums ${
                        tab.id === 'alerts' && count > 0 ? 'text-rose-600 font-bold' : 'text-slate-400'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            {activeTab === 'orders' && (
              <div className="divide-y divide-slate-100">
                {breakdown.ordersInShift.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">Chưa có hóa đơn nào trong ca này.</p>
                ) : (
                  breakdown.ordersInShift.map((ord) => (
                    <div key={ord.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {ord.id} • {ord.customerName || ord.tableName || 'Khách lẻ'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {ord.timeStr || '—'} • {ord.channel || 'Tại quầy'} • {ord.paymentMethod || 'cash'}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0">
                        {formatVnd(ord.total || 0)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'cashbook' && (
              <div className="divide-y divide-slate-100">
                {breakdown.cashbookInShift.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">Chưa có phiếu thu – chi nào trong ca.</p>
                ) : (
                  breakdown.cashbookInShift.map((txn) => (
                    <div key={txn.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {txn.title || txn.category || txn.id}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {txn.id} • {txn.timeStr || txn.dateStr || '—'} • {txn.accountLabel || txn.paymentMethod || 'Tiền mặt'}
                        </p>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          txn.type === 'out'
                            ? 'text-rose-600'
                            : 'text-emerald-700' // semantic-status
                        }`}
                      >
                        {txn.type === 'out' ? '-' : '+'}
                        {formatVnd(txn.amount || 0)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'debts' && (
              <div className="divide-y divide-slate-100">
                {breakdown.debtsInShift.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">Không phát sinh đơn ghi nợ trong ca.</p>
                ) : (
                  breakdown.debtsInShift.map((d) => (
                    <div key={d.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{d.partner || d.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {d.refOrderId || d.id} • {d.phone || 'Chưa có SĐT'} • {d.time || d.date || '—'}
                        </p>
                      </div>
                      <span className="font-bold text-rose-600 tabular-nums shrink-0">
                        {formatVnd(d.amount || 0)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'alerts' && (
              <div className="divide-y divide-slate-100">
                {breakdown.auditAlertsInShift.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Ca sạch, không ghi nhận cảnh báo xóa món sau khi báo Bar hay mở két bất thường.
                  </p>
                ) : (
                  breakdown.auditAlertsInShift.map((al) => {
                    const borderTone =
                      al.type === 'DELETE_AFTER_BAR' || al.severity === 'high'
                        ? 'border-l-rose-500'
                        : al.type === 'OPEN_CASH_DRAWER' || al.severity === 'medium'
                        ? 'border-l-amber-500'
                        : 'border-l-slate-300';
                    return (
                      <div
                        key={al.id}
                        className={`py-2.5 pl-3 border-l-2 ${borderTone} flex items-start justify-between gap-2 text-xs`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                            {al.type === 'DELETE_AFTER_BAR' ? (
                              <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                            <span>{al.title}</span>
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">{al.detail}</p>
                        </div>
                        <div className="text-right text-[11px] text-slate-500 shrink-0">
                          <p>{al.actorName || 'Nhân viên'}</p>
                          <p className="tabular-nums">{al.timeStr || '—'}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* 3 Breakdown Tables */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
            {/* 1. Nhóm món */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 mb-2 inline-flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-slate-500" />
                Nhóm món
              </h4>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                    <th className="py-1.5 pr-2">Nhóm</th>
                    <th className="py-1.5 px-1 text-right">SL</th>
                    <th className="py-1.5 pl-2 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {breakdown.byCategory.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-center text-slate-400">
                        Chưa có dữ liệu
                      </td>
                    </tr>
                  ) : (
                    breakdown.byCategory.map((row) => (
                      <tr key={row.category}>
                        <td className="py-1.5 pr-2 text-slate-800 truncate max-w-[110px]">{row.category}</td>
                        <td className="py-1.5 px-1 text-right tabular-nums text-slate-600">{row.qty}</td>
                        <td className="py-1.5 pl-2 text-right tabular-nums font-semibold text-slate-900">
                          {formatVnd(row.revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* 2. Phương thức */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 mb-2 inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-slate-500" />
                Phương thức
              </h4>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                    <th className="py-1.5 pr-2">Kênh / Hình thức</th>
                    <th className="py-1.5 px-1 text-right">Đơn</th>
                    <th className="py-1.5 pl-2 text-right">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {breakdown.byPaymentMethod.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-center text-slate-400">
                        Chưa có dữ liệu
                      </td>
                    </tr>
                  ) : (
                    breakdown.byPaymentMethod.map((row) => (
                      <tr key={row.method}>
                        <td className="py-1.5 pr-2 text-slate-800 truncate max-w-[110px]">{row.label}</td>
                        <td className="py-1.5 px-1 text-right tabular-nums text-slate-600">{row.count}</td>
                        <td className="py-1.5 pl-2 text-right tabular-nums font-semibold text-slate-900">
                          {formatVnd(row.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* 3. Top món */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 mb-2 inline-flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-slate-500" />
                Top món
              </h4>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                    <th className="py-1.5 pr-2">Tên món</th>
                    <th className="py-1.5 px-1 text-right">SL</th>
                    <th className="py-1.5 pl-2 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {breakdown.topProducts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 text-center text-slate-400">
                        Chưa có dữ liệu
                      </td>
                    </tr>
                  ) : (
                    breakdown.topProducts.slice(0, 6).map((row, idx) => (
                      <tr key={`${row.id || row.name}_${idx}`}>
                        <td className="py-1.5 pr-2 text-slate-800 truncate max-w-[110px]">{row.name}</td>
                        <td className="py-1.5 px-1 text-right tabular-nums text-slate-600">{row.qty}</td>
                        <td className="py-1.5 pl-2 text-right tabular-nums font-semibold text-slate-900">
                          {formatVnd(row.revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </SideDrawer>
  );
}

export default ShiftDetailEditorialDrawer;
