import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, MoreVertical, Printer, RotateCcw, Search, Truck, X } from 'lucide-react';
import FilterDropdown from '../components/FilterDropdown';
import { ECOM_CHANNELS, SHIPPING_STATUSES, getChannelBrandStyle, getCodStatusInfo } from '../services/industryPresets';
import { confirmOrderCodReceived, updateOrderShippingStatus } from '../services/posStore';
import { computeStockDeductions, getTodayKey } from '../services/quota';

const STATUS_BADGE_MAP = {
  new: 'bg-slate-100 text-slate-700',
  shipping: 'bg-sky-50 text-sky-700',
  completed: 'bg-emerald-50 text-emerald-700',
  returned: 'bg-amber-50 text-amber-800',
  cancelled: 'bg-rose-50 text-rose-700',
};

const COD_BADGE_MAP = {
  none: 'bg-slate-50 text-slate-400',
  pending: 'bg-sky-50 text-sky-700',
  overdue: 'bg-amber-100 text-amber-800',
  received: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-rose-50 text-rose-700',
};

export default function OrdersPage({
  orders,
  products = [],
  wsId = '',
  isDemoMode = false,
  preset = null,
  isLoading,
  onPrintOrder,
  onLocalOrderPatch,
  onLocalCashbookAdd,
  onLocalProductPatch,
}) {
  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [shippingFilter, setShippingFilter] = useState('ALL');
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [busyOrderId, setBusyOrderId] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const showShipping = Boolean(preset?.enableShipping);
  const showChannel = Boolean(preset?.enableChannel);
  const todayKey = getTodayKey();

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const toggleSort = (col) => {
    if (sortCol !== col) {
      setSortCol(col);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
    }
  };

  const renderSortIcon = (col) => {
    if (sortCol !== col) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-emerald-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-emerald-600" />
    );
  };

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  const handleStatusChange = async (order, nextStatus) => {
    if (!order || busyOrderId) return;
    setOpenMenuId(null);
    setBusyOrderId(order.id);
    const isCancelOrReturn = nextStatus === 'returned' || nextStatus === 'cancelled';
    const shouldRestoreLocal = isCancelOrReturn && !order.stockRestored;

    try {
      if (!isDemoMode && wsId) {
        await updateOrderShippingStatus(wsId, order, nextStatus);
      }
      if (shouldRestoreLocal && typeof onLocalProductPatch === 'function') {
        const byId = Object.fromEntries((products || []).map((p) => [p.id, p]));
        const additions = computeStockDeductions(order.items || [], byId);
        Object.entries(additions).forEach(([targetId, addQty]) => {
          const target = byId[targetId];
          if (target) {
            onLocalProductPatch(targetId, {
              stock: Math.round((Number(target.stock || 0) + addQty) * 10000) / 10000,
            });
          }
        });
      }
      const patch = {
        shippingStatus: nextStatus,
        stockRestored: order.stockRestored || isCancelOrReturn,
      };
      if (order.paymentMethod === 'cod') {
        if (isCancelOrReturn) patch.codStatus = 'failed';
        else if (order.codStatus === 'failed') patch.codStatus = 'pending';
      }
      onLocalOrderPatch?.(order.id, patch);
      showToast(
        shouldRestoreLocal
          ? `Đã chuyển đơn ${order.id} và tự động hoàn tồn kho.`
          : `Đã cập nhật trạng thái đơn ${order.id}.`
      );
    } catch (err) {
      showToast('Lỗi cập nhật đơn: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setBusyOrderId('');
    }
  };

  const handleConfirmCod = async (order) => {
    if (!order || busyOrderId || order.codStatus === 'received') return;
    setOpenMenuId(null);
    setBusyOrderId(order.id);
    try {
      if (!isDemoMode && wsId) {
        await confirmOrderCodReceived(wsId, order);
      }
      const netAmount = Math.max(0, Number(order.total || 0) - Number(order.platformFee || 0));
      onLocalOrderPatch?.(order.id, {
        codStatus: 'received',
        shippingStatus:
          order.shippingStatus === 'returned' || order.shippingStatus === 'cancelled'
            ? order.shippingStatus
            : 'completed',
      });
      if (netAmount > 0 && typeof onLocalCashbookAdd === 'function') {
        onLocalCashbookAdd({
          id: `TXN-${Date.now().toString().slice(-6)}`,
          type: 'in',
          category: 'T01 - Nhận COD',
          title: `Nhận COD đơn ${order.id}${order.carrier ? ` (${order.carrier})` : ''}`,
          partner: order.customerName || order.customerPhone || 'ĐVVC / Sàn TMĐT',
          orderId: order.id,
          amount: netAmount,
          note: order.trackingCode ? `Mã vận đơn: ${order.trackingCode}` : '',
          date: todayKey,
        });
      }
      showToast(`Đã xác nhận nhận COD đơn ${order.id} và ghi Sổ Thu–Chi.`);
    } catch (err) {
      showToast('Lỗi xác nhận COD: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setBusyOrderId('');
    }
  };

  const ecomSummary = useMemo(() => {
    let shippingCount = 0;
    let pendingCodAmount = 0;
    let overdueCodCount = 0;
    (orders || []).forEach((o) => {
      if (o.shippingStatus === 'shipping') shippingCount += 1;
      const codInfo = getCodStatusInfo(o, todayKey);
      if (codInfo.code === 'pending' || codInfo.code === 'overdue') {
        pendingCodAmount += Math.max(0, Number(o.total || 0) - Number(o.platformFee || 0));
      }
      if (codInfo.code === 'overdue') overdueCodCount += 1;
    });
    return { shippingCount, pendingCodAmount, overdueCodCount };
  }, [orders, todayKey]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (orders || []).filter((o) => {
      const matchMethod = methodFilter === 'ALL' || o.paymentMethod === methodFilter;
      const matchChannel = channelFilter === 'ALL' || (o.channel || 'Tại quầy') === channelFilter;
      const st = o.shippingStatus || 'completed';
      const matchShipping = shippingFilter === 'ALL' || st === shippingFilter;
      const matchQ =
        !q ||
        (o.id || '').toLowerCase().includes(q) ||
        (o.trackingCode || '').toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => (it.name || '').toLowerCase().includes(q));
      return matchMethod && matchChannel && matchShipping && matchQ;
    });

    if (!sortCol) return list;
    return [...list].sort((a, b) => {
      const numericCols = ['total', 'platformFee'];
      const va = numericCols.includes(sortCol) ? Number(a[sortCol] || 0) : String(a[sortCol] || '');
      const vb = numericCols.includes(sortCol) ? Number(b[sortCol] || 0) : String(b[sortCol] || '');
      const cmp = typeof va === 'number' ? va - vb : va.localeCompare(vb, 'vi');
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [orders, query, methodFilter, channelFilter, shippingFilter, sortCol, sortDir]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {toastMsg && (
        <div className="bg-emerald-600 text-white text-xs font-medium px-4 py-2 text-center shrink-0">
          {toastMsg}
        </div>
      )}

      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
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
              placeholder={showShipping ? 'Tìm mã đơn, mã vận đơn, khách...' : 'Tìm mã phiếu, tên món...'}
              className="h-9 w-60 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-500 transition"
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

          <FilterDropdown
            label="Phương thức"
            value={methodFilter}
            onChange={setMethodFilter}
            options={[
              { value: 'ALL', label: 'Tất cả phương thức' },
              { value: 'cash', label: 'Tiền mặt' },
              { value: 'vietqr', label: 'VietQR' },
              ...(showShipping ? [{ value: 'cod', label: 'COD (Thu hộ)' }] : []),
              { value: 'split', label: 'Kết hợp' },
              { value: 'debt', label: 'Ghi nợ' },
            ]}
          />

          {showChannel && (
            <FilterDropdown
              label="Kênh bán"
              value={channelFilter}
              onChange={setChannelFilter}
              options={[
                { value: 'ALL', label: 'Tất cả kênh' },
                ...ECOM_CHANNELS.map((ch) => ({ value: ch, label: ch })),
              ]}
            />
          )}

          {showShipping && (
            <FilterDropdown
              label="Trạng thái"
              value={shippingFilter}
              onChange={setShippingFilter}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                ...SHIPPING_STATUSES.map((s) => ({ value: s.id, label: s.label })),
              ]}
            />
          )}
        </div>

        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {filtered.length} đơn hàng
        </span>
      </header>

      {showShipping && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
          <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Tổng đơn hiển thị</p>
            <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{filtered.length} đơn</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Đang giao ĐVVC</p>
            <p className="text-base font-bold text-sky-700 tabular-nums mt-0.5">{ecomSummary.shippingCount} đơn</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Tiền COD chờ về</p>
            <p className="text-base font-bold text-emerald-700 tabular-nums mt-0.5">{formatVnd(ecomSummary.pendingCodAmount)}</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">COD quá hạn đối soát</p>
            <p className={`text-base font-bold tabular-nums mt-0.5 ${ecomSummary.overdueCodCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
              {ecomSummary.overdueCodCount} đơn
            </p>
          </div>
        </div>
      )}

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">
                <button type="button" onClick={() => toggleSort('id')} className="inline-flex items-center gap-1 uppercase">
                  <span>{preset?.id === 'ecom' ? 'Mã đơn' : 'Mã phiếu'}</span>
                  {renderSortIcon('id')}
                </button>
              </th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">
                <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1 uppercase">
                  <span>{preset?.id === 'ecom' ? 'Ngày đơn' : 'Thời gian'}</span>
                  {renderSortIcon('date')}
                </button>
              </th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Khách hàng</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">{preset?.id === 'ecom' ? 'Sản phẩm' : 'Mặt hàng'}</th>
              {(showChannel || showShipping) && (
                <>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">
                    <button type="button" onClick={() => toggleSort('channel')} className="inline-flex items-center gap-1 uppercase">
                      <span>Kênh bán</span>
                      {renderSortIcon('channel')}
                    </button>
                  </th>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">ĐVVC &amp; Vận đơn</th>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">
                    <button type="button" onClick={() => toggleSort('shippingStatus')} className="inline-flex items-center gap-1 uppercase">
                      <span>Trạng thái giao</span>
                      {renderSortIcon('shippingStatus')}
                    </button>
                  </th>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Đối soát COD</th>
                </>
              )}
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">{preset?.id === 'ecom' ? 'Thanh toán' : 'Phương thức'}</th>
              {(showChannel || showShipping) && (
                <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 text-right">
                  <button type="button" onClick={() => toggleSort('platformFee')} className="inline-flex items-center gap-1 uppercase">
                    <span>Phí sàn</span>
                    {renderSortIcon('platformFee')}
                  </button>
                </th>
              )}
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 text-right">
                <button type="button" onClick={() => toggleSort('total')} className="inline-flex items-center gap-1 uppercase">
                  <span>{preset?.id === 'ecom' ? 'Tổng đơn' : 'Tổng tiền'}</span>
                  {renderSortIcon('total')}
                </button>
              </th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="[&>td]:border-b [&>td]:border-slate-100">
                    <td className="px-4 py-3"><div className="h-4 w-24 rounded bg-slate-100/80 animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 rounded bg-slate-100/80 animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-48 rounded bg-slate-100/80 animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-16 rounded bg-slate-100/80 animate-pulse" /></td>
                    <td className="px-4 py-3"><div className="h-4 w-20 ml-auto rounded bg-slate-100/80 animate-pulse" /></td>
                    <td className="px-4 py-3" />
                  </tr>
                ))
              : filtered.map((o) => {
                  const shipStatus = o.shippingStatus || 'completed';
                  const statusObj = SHIPPING_STATUSES.find((s) => s.id === shipStatus) || SHIPPING_STATUSES[2];
                  const codInfo = getCodStatusInfo(o, todayKey);
                  const methodLabel =
                    o.paymentMethod === 'vietqr'
                      ? 'VietQR'
                      : o.paymentMethod === 'cod'
                      ? 'COD'
                      : o.paymentMethod === 'split'
                      ? 'Kết hợp'
                      : o.paymentMethod === 'debt'
                      ? 'Ghi nợ'
                      : 'Tiền mặt';
                  return (
                  <tr
                    key={o.id}
                    className="group align-middle hover:bg-slate-50/70 [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    <td className="px-3 py-2 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                      {o.id}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap leading-tight">
                      <div className="font-normal text-slate-700">{o.dateStr || '22/12/2026'}</div>
                      <div className="text-[11px] text-slate-400">{o.timeStr || '09:00'}</div>
                    </td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap">
                      <div className="font-normal text-slate-800">{o.customerName || 'Khách lẻ'}</div>
                      {o.customerPhone && <div className="text-[11px] text-slate-400 tabular-nums">{o.customerPhone}</div>}
                    </td>
                    <td className="px-3 py-2 text-xs font-normal text-slate-700 min-w-[210px] max-w-[300px]">
                      <div className="line-clamp-2" title={(o.items || []).map((it) => `${it.name} (x${it.qty})`).join(', ')}>
                        {(o.items || []).map((it) => `${it.name} (x${it.qty})`).join(', ')}
                      </div>
                    </td>
                    {(showChannel || showShipping) && (
                      <>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          <span className="font-medium text-slate-700">{o.channel || 'Tại quầy'}</span>
                        </td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap leading-tight">
                          <div className="text-slate-700 font-medium">{o.carrier || '—'}</div>
                          {o.trackingCode && (
                            <div className="text-[11px] text-slate-400 font-mono mt-0.5">{o.trackingCode}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              shipStatus === 'completed'
                                ? 'text-emerald-600'
                                : shipStatus === 'shipping'
                                ? 'text-sky-600'
                                : shipStatus === 'returned'
                                ? 'text-amber-600'
                                : shipStatus === 'cancelled'
                                ? 'text-rose-500'
                                : 'text-slate-500'
                            }`}
                          >
                            {statusObj.label}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          {o.paymentMethod === 'cod' ? (
                            <span
                              className={`font-semibold ${
                                codInfo.code === 'overdue'
                                  ? 'text-amber-600'
                                  : codInfo.code === 'received'
                                  ? 'text-emerald-600'
                                  : codInfo.code === 'failed'
                                  ? 'text-rose-500'
                                  : 'text-sky-600'
                              }`}
                            >
                              {codInfo.label}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </>
                    )}
                    <td className="px-3.5 py-3 text-xs font-medium text-slate-600 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            o.paymentMethod === 'vietqr'
                              ? 'bg-emerald-500'
                              : o.paymentMethod === 'cod'
                              ? 'bg-sky-500'
                              : o.paymentMethod === 'debt'
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                          }`}
                        />
                        {methodLabel}
                      </span>
                    </td>
                    {(showChannel || showShipping) && (
                      <td className="px-3.5 py-3 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {Number(o.platformFee) > 0 ? `-${formatVnd(o.platformFee)}` : '—'}
                      </td>
                    )}
                    <td className="px-3.5 py-3 text-right text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatVnd(o.total)}
                    </td>
                    <td className="px-4 py-3 text-right relative">
                      <button
                        type="button"
                        disabled={busyOrderId === o.id}
                        onClick={() => setOpenMenuId(openMenuId === o.id ? null : o.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {openMenuId === o.id && (
                        <div className="absolute right-4 top-10 z-40 w-48 rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left space-y-0.5">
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
                          {showShipping && (
                            <>
                              {shipStatus === 'new' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(o, 'shipping')}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>Đã gửi ĐVVC (Đang giao)</span>
                                </button>
                              )}
                              {(shipStatus === 'new' || shipStatus === 'shipping') && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(o, 'completed')}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Giao thành công</span>
                                </button>
                              )}
                              {o.paymentMethod === 'cod' && codInfo.code !== 'received' && codInfo.code !== 'failed' && (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmCod(o)}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Xác nhận đã nhận COD</span>
                                </button>
                              )}
                              {shipStatus !== 'returned' && shipStatus !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(o, 'returned')}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Hoàn / Bom hàng (Hoàn kho)</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
            {!isLoading && filtered.length === 0 && (
              <tr>
                <td colSpan={showChannel || showShipping ? 12 : 7} className="px-4 py-12 text-center text-xs text-slate-400">
                  Không tìm thấy đơn hàng nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
