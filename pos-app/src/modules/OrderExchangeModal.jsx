import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import { createOrderExchangeTransaction, generateRecordId } from '../services/posStore';
import { isSoftDeletedRecord } from '../services/setupProgress';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const PAYMENT_OPTIONS = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'vietqr', label: 'Chuyển khoản / VietQR' },
  { value: 'card', label: 'Quẹt thẻ' },
];

export function OrderExchangeModal({
  open = false,
  onClose,
  order = null,
  products = [],
  user = null,
  wsId = '',
  isDemoMode = false,
  onConfirmExchange,
  onToast,
}) {
  const [returnedSelection, setReturnedSelection] = useState({});
  const [newItems, setNewItems] = useState([]);
  const [productQuery, setProductQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [reason, setReason] = useState('Đổi size / Đổi mẫu cho khách');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const originalItems = useMemo(
    () => (Array.isArray(order?.items) ? order.items.filter((it) => it && Number(it.qty) > 0) : []),
    [order]
  );

  const sellableProducts = useMemo(
    () =>
      (Array.isArray(products) ? products : []).filter(
        (p) => p && !isSoftDeletedRecord(p) && !p.isMaterial && !p.isSemiFinished
      ),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = String(productQuery || '').trim().toLowerCase();
    const list = q
      ? sellableProducts.filter((p) => {
          const hay = `${p.name || ''} ${p.displayName || ''} ${p.sku || ''} ${p.barcode || ''} ${p.id || ''}`.toLowerCase();
          return hay.includes(q);
        })
      : sellableProducts;
    return list.slice(0, 12);
  }, [sellableProducts, productQuery]);

  useEffect(() => {
    if (!open || !order) return;
    const init = {};
    originalItems.forEach((it, idx) => {
      const key = `${it.productId || it.id || 'item'}::${it.variantId || it.variantName || ''}::${idx}`;
      init[key] = {
        key,
        checked: idx === 0,
        qty: idx === 0 ? 1 : 0,
        maxQty: Math.max(1, Number(it.qty) || 1),
        productId: String(it.productId || it.id || '').trim(),
        name: String(it.name || 'Sản phẩm').trim(),
        variantId: String(it.variantId || '').trim(),
        variantName: String(it.variantName || '').trim(),
        price: Math.max(0, Number(it.price) || 0),
      };
    });
    setReturnedSelection(init);
    setNewItems([]);
    setProductQuery('');
    setPaymentMethod(order.paymentMethod === 'vietqr' ? 'vietqr' : 'cash');
    setReason('Đổi size / Đổi mẫu cho khách');
    setFormError('');
    setConfirmOpen(false);
  }, [open, order, originalItems]);

  const returnedList = useMemo(
    () => Object.values(returnedSelection).filter((r) => r.checked && Number(r.qty) > 0),
    [returnedSelection]
  );

  const returnedTotal = useMemo(
    () => returnedList.reduce((s, r) => s + Number(r.qty) * Number(r.price), 0),
    [returnedList]
  );

  const newTotal = useMemo(
    () => newItems.reduce((s, it) => s + Math.max(0, Number(it.qty) || 0) * Math.max(0, Number(it.price) || 0), 0),
    [newItems]
  );

  const priceDifference = Math.round(newTotal - returnedTotal);

  const toggleReturnItem = (key) => {
    setReturnedSelection((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      const nextChecked = !cur.checked;
      return {
        ...prev,
        [key]: {
          ...cur,
          checked: nextChecked,
          qty: nextChecked ? Math.max(1, cur.qty || 1) : 0,
        },
      };
    });
  };

  const updateReturnQty = (key, delta) => {
    setReturnedSelection((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      const nextQty = Math.min(cur.maxQty, Math.max(0, (Number(cur.qty) || 0) + delta));
      return {
        ...prev,
        [key]: {
          ...cur,
          checked: nextQty > 0,
          qty: nextQty,
        },
      };
    });
  };

  const handleAddReplacementProduct = (prod) => {
    if (!prod) return;
    const variants = Array.isArray(prod.variants)
      ? prod.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
      : [];
    const firstVar = variants[0] || null;
    const rowId = generateRecordId('ROW');
    setNewItems((prev) => [
      ...prev,
      {
        rowId,
        productId: prod.id,
        name: prod.displayName || prod.name || 'Sản phẩm',
        variantId: firstVar?.id || '',
        variantName: firstVar?.name || '',
        variants,
        qty: 1,
        price: Number(firstVar?.price ?? prod.price) || 0,
      },
    ]);
  };

  const handleSelectReplacementVariant = (rowId, variantIdOrName) => {
    setNewItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const found = (row.variants || []).find(
          (v) => String(v.id || v.name) === String(variantIdOrName)
        );
        if (!found) return row;
        return {
          ...row,
          variantId: found.id || '',
          variantName: found.name || '',
          price: found.price !== undefined && found.price !== '' ? Number(found.price) || 0 : row.price,
        };
      })
    );
  };

  const handleSubmitCheck = (e) => {
    e?.preventDefault?.();
    setFormError('');
    if (!order?.id) {
      setFormError('Không tìm thấy thông tin đơn hàng gốc.');
      return;
    }
    if (returnedList.length === 0 && newItems.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 sản phẩm trả lại hoặc 1 sản phẩm đổi mới.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleExecuteExchange = async () => {
    if (!order?.id || saving) return;
    setSaving(true);
    setFormError('');
    try {
      const result = await createOrderExchangeTransaction({
        user,
        wsId,
        order,
        returnedItems: returnedList.map((r) => ({
          productId: r.productId,
          name: r.name,
          variantId: r.variantId,
          variantName: r.variantName,
          qty: Number(r.qty) || 1,
          price: Number(r.price) || 0,
        })),
        newItems: newItems
          .filter((it) => Number(it.qty) > 0)
          .map((it) => ({
            productId: it.productId,
            name: it.name,
            variantId: it.variantId,
            variantName: it.variantName,
            qty: Number(it.qty) || 1,
            price: Number(it.price) || 0,
          })),
        paymentMethod,
        reason,
        isDemoMode,
      });
      await onConfirmExchange?.(result);
      onToast?.(
        `Đã lập phiếu đổi ${result?.exchangeTicket?.id || 'EXG'} cho đơn ${order.id}`,
        'success'
      );
      onClose?.();
    } catch (err) {
      const msg = translateAppError(err, 'Không thể tạo phiếu đổi hàng.');
      setFormError(msg);
      onToast?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SideDrawer
        open={open}
        onClose={onClose}
        title={`Đổi Size / Đổi Mẫu — ${order?.id || ''}`}
        subtitle="Bảo toàn doanh thu đơn gốc, tự động cộng trừ tồn kho và ghi nhận chênh lệch vào sổ quỹ."
        widthClass="max-w-2xl"
        onSubmit={handleSubmitCheck}
        footer={
          <>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {saving ? 'Đang xử lý...' : 'Xác nhận đổi hàng (EXG)'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
            {formError}
          </div>
        )}

        <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 space-y-0.5">
          <div className="text-xs font-semibold text-slate-900">
            Khách hàng: {order?.customerName || 'Khách lẻ'}{' '}
            {order?.customerPhone ? `• ${order.customerPhone}` : ''}
          </div>
          <div className="text-[11px] font-light text-slate-900">
            Đơn gốc {order?.id || ''} ({order?.dateStr || order?.date || ''}) • Giá trị gốc:{' '}
            <span className="font-semibold tabular-nums">{formatVnd(order?.total || 0)}</span>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">
              1. Chọn món khách trả lại (+Tồn kho)
            </h4>
            <span className="text-xs font-semibold text-slate-900 tabular-nums">
              {formatVnd(returnedTotal)}
            </span>
          </div>

          {originalItems.length === 0 ? (
            <p className="text-xs font-light text-slate-900">Đơn hàng không có chi tiết sản phẩm.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
              {Object.values(returnedSelection).map((row) => (
                <div
                  key={row.key}
                  className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.checked}
                      onChange={() => toggleReturnItem(row.key)}
                      className="w-4 h-4 accent-[var(--fdl-primary)] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 truncate">
                        {row.name}
                        {row.variantName ? ` (${row.variantName})` : ''}
                      </div>
                      <div className="text-[11px] font-light text-slate-900 tabular-nums">
                        Đơn giá: {formatVnd(row.price)} • Đã mua: {row.maxQty}
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateReturnQty(row.key, -1)}
                      className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-700"
                      aria-label="Giảm số lượng trả"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-8 text-center text-xs font-semibold tabular-nums text-slate-900">
                      {row.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateReturnQty(row.key, 1)}
                      className="w-7 h-7 rounded border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-700"
                      aria-label="Tăng số lượng trả"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-900">
              2. Chọn sản phẩm đổi / lấy thay thế (-Tồn kho)
            </h4>
            <span className="text-xs font-semibold text-slate-900 tabular-nums">
              {formatVnd(newTotal)}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              placeholder="Tìm tên sản phẩm, mã SKU, barcode để đổi..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>

          {filteredProducts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto fdl-thin-scroll border border-slate-200 rounded-lg p-2 bg-white">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleAddReplacementProduct(p)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)] text-left flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {p.displayName || p.name}
                    </div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums">
                      Tồn: {Number(p.stock) || 0} • {formatVnd(p.price || 0)}
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                </button>
              ))}
            </div>
          )}

          {newItems.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
              {newItems.map((it) => (
                <div key={it.rowId} className="p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">{it.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewItems((prev) => prev.filter((x) => x.rowId !== it.rowId))
                      }
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      aria-label="Xóa dòng đổi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    {it.variants && it.variants.length > 0 ? (
                      <SaasSelect
                        size="md"
                        value={it.variantId || it.variantName || ''}
                        onChange={(val) => handleSelectReplacementVariant(it.rowId, val)}
                        options={it.variants.map((v) => ({
                          value: v.id || v.name,
                          label: `${v.name} (Tồn ${Number(v.stock) || 0})`,
                        }))}
                        placeholder="Chọn Size / Màu"
                      />
                    ) : (
                      <div className="text-[11px] font-light text-slate-900">Mặc định</div>
                    )}
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={it.qty}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setNewItems((prev) =>
                          prev.map((x) => (x.rowId === it.rowId ? { ...x, qty: val } : x))
                        );
                      }}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={it.price}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setNewItems((prev) =>
                          prev.map((x) => (x.rowId === it.rowId ? { ...x, price: val } : x))
                        );
                      }}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Phương thức thanh toán chênh lệch
              </label>
              <SaasSelect
                size="md"
                value={paymentMethod}
                onChange={setPaymentMethod}
                options={PAYMENT_OPTIONS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Lý do đổi / trả
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">
              {priceDifference > 0
                ? 'Khách cần bù thêm'
                : priceDifference < 0
                ? 'Cần hoàn lại cho khách'
                : 'Đổi ngang giá (0 đ)'}
            </span>
            <span
              className={`text-sm font-bold tabular-nums ${
                priceDifference > 0
                  ? 'text-emerald-700' // semantic-status
                  : priceDifference < 0
                  ? 'text-rose-600'
                  : 'text-slate-900'
              }`}
            >
              {priceDifference > 0
                ? `+${formatVnd(priceDifference)}`
                : priceDifference < 0
                ? `-${formatVnd(Math.abs(priceDifference))}`
                : '0 đ'}
            </span>
          </div>
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={confirmOpen}
        tone="primary"
        title="Xác nhận lập phiếu đổi hàng (EXG)"
        description={`Đơn ${order?.id || ''}: Trả lại ${returnedList.length} dòng (${formatVnd(returnedTotal)}), lấy mới ${newItems.length} dòng (${formatVnd(newTotal)}). Chênh lệch ghi sổ quỹ: ${
          priceDifference > 0
            ? `Thu bù +${formatVnd(priceDifference)}`
            : priceDifference < 0
            ? `Hoàn tiền -${formatVnd(Math.abs(priceDifference))}`
            : '0 đ (Đổi ngang)'
        }.`}
        confirmLabel="Chốt phiếu đổi hàng"
        onConfirm={handleExecuteExchange}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}

export default OrderExchangeModal;
