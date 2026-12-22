import React, { useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  QrCode,
  Banknote,
  CheckCircle2,
  SlidersHorizontal,
  Camera,
} from 'lucide-react';
import { db } from '../firebase';
import { buildVietQrUrl, calculateCartTotals, canCreateOrder } from '../services/quota';
import { checkoutOrderTransaction, trackQuotaHitTelemetry } from '../services/posStore';
import { getProductVisual, getShopTheme, resizeImageToDataUrl } from '../services/shopTheme';
import ReceiptModal from '../components/ReceiptModal';

export default function PosPage({
  user,
  wsId,
  workspace,
  products,
  searchQuery,
  usage,
  limits,
  shopBrand,
  onGoInventory,
}) {
  const [selectedCat, setSelectedCat] = useState('Tất cả');
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [inspectorTab, setInspectorTab] = useState('bill');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [lastOrder, setLastOrder] = useState(null);
  const [pendingQrOrders, setPendingQrOrders] = useState([]);
  const [photoEditMode, setPhotoEditMode] = useState(false);
  const [uploadingProdId, setUploadingProdId] = useState('');
  const photoTargetRef = useRef(null);
  const photoInputRef = useRef(null);

  const triggerPhotoUpload = (e, prod) => {
    e.stopPropagation();
    photoTargetRef.current = prod;
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
      photoInputRef.current.click();
    }
  };

  const handlePhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    const target = photoTargetRef.current;
    if (!file || !target || !wsId) return;
    setUploadingProdId(target.id);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 320);
      await setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', target.id),
        {
          id: target.id,
          name: target.name || target.displayName || 'Sản phẩm',
          category: target.category || 'Sản phẩm',
          price: Number(target.price) || 0,
          cost: Number(target.cost) || 0,
          stock: Number(target.stock ?? 20),
          imageUrl: dataUrl,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setToast(`Đã cập nhật ảnh cho "${target.displayName || target.name}"`);
      setTimeout(() => setToast(''), 2500);
    } catch (err) {
      setToast(err?.message || 'Không thể tải ảnh lên. Vui lòng thử lại.');
      setTimeout(() => setToast(''), 3000);
    } finally {
      setUploadingProdId('');
    }
  };

  const categories = useMemo(() => {
    const set = new Set(['Tất cả']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCat === 'Tất cả' || p.category === selectedCat;
      const matchText =
        !q ||
        (p.displayName || p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);
      return matchCat && matchText;
    });
  }, [products, searchQuery, selectedCat]);

  const totals = useMemo(() => calculateCartTotals(cart, discount), [cart, discount]);

  const addToCart = (prod) => {
    const label = prod.displayName || prod.name;
    setCart((prev) => {
      const existing = prev.find((it) => it.id === prod.id);
      if (existing) {
        return prev.map((it) => (it.id === prod.id ? { ...it, qty: it.qty + 1 } : it));
      }
      return [...prev, { id: prod.id, name: label, price: Number(prod.price) || 0, qty: 1 }];
    });
  };

  const updateQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const qrUrl =
    workspace?.bankBin && workspace?.accountNo && totals.total > 0
      ? buildVietQrUrl({
          bankBin: workspace.bankBin,
          accountNo: workspace.accountNo,
          accountName: workspace.accountName,
          amount: totals.total,
          addInfo: 'THANH TOAN POS',
        })
      : '';

  const handleCheckout = async () => {
    if (!cart.length || saving) return;
    const ordersCount = usage?.ordersCount || 0;
    if (!canCreateOrder(ordersCount, limits)) {
      await trackQuotaHitTelemetry(user.uid);
      setToast('Bạn đã chạm hạn mức đơn tháng này. Vui lòng nâng cấp gói hoặc bật Free Beta!');
      return;
    }

    setSaving(true);
    setToast('');
    try {
      const orderId = await checkoutOrderTransaction({
        user,
        wsId,
        cartItems: cart,
        totals,
        paymentMethod,
        limits,
      });
      setLastOrder({
        id: orderId,
        items: cart,
        subtotal: totals.subtotal,
        discount: totals.discount,
        total: totals.total,
        paymentMethod,
      });
      setCart([]);
      setDiscount(0);
      setInspectorTab('bill');
    } catch (err) {
      if (err?.message === 'QUOTA_EXCEEDED_ORDERS') {
        await trackQuotaHitTelemetry(user.uid);
        setToast('Đã đạt giới hạn đơn hàng của gói hiện tại.');
      } else {
        setToast('Lỗi lưu đơn: ' + (err?.message || 'Thử lại sau'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePendingQr = () => {
    if (!cart.length) return;
    const tempId = `QR-${Date.now().toString().slice(-5)}`;
    setPendingQrOrders((prev) => [
      { id: tempId, items: cart, subtotal: totals.subtotal, discount: totals.discount, total: totals.total },
      ...prev,
    ]);
    setCart([]);
    setDiscount(0);
    setInspectorTab('qr');
    setToast(`Đã tạo phiếu Tạm Thu ${tempId}. Xác nhận nhận tiền để chốt đơn.`);
  };

  const handleConfirmPendingQr = async (pq) => {
    setSaving(true);
    try {
      const orderId = await checkoutOrderTransaction({
        user,
        wsId,
        cartItems: pq.items,
        totals: { subtotal: pq.subtotal, discount: pq.discount, total: pq.total },
        paymentMethod: 'vietqr',
        limits,
      });
      setPendingQrOrders((prev) => prev.filter((item) => item.id !== pq.id));
      setLastOrder({ ...pq, id: orderId, paymentMethod: 'vietqr' });
    } catch (err) {
      setToast('Lỗi xác nhận Tạm Thu QR: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setSaving(false);
    }
  };

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  return (
    <div className="flex flex-col lg:flex-row -m-4 sm:-m-6 min-h-[calc(100vh-3.5rem)] bg-white">
      {/* Khu vực giữa: Thanh lọc + Bảng/Lưới sản phẩm phẳng */}
      <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-slate-200">
          <div className="flex items-center gap-1.5 flex-wrap">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  selectedCat === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPhotoEditMode((m) => !m)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                photoEditMode
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title="Bật để chạm vào bất kỳ món nào đổi ảnh nhanh"
            >
              <Camera className="w-3.5 h-3.5" /> {photoEditMode ? 'Đang sửa ảnh' : 'Đổi ảnh món'}
            </button>
            <button
              type="button"
              onClick={onGoInventory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Quản lý kho
            </button>
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoFileChange}
            className="hidden"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filtered.map((p) => {
            const inCart = cart.find((it) => it.id === p.id);
            const visual = getProductVisual(p);
            const theme = getShopTheme(shopBrand?.themeId);
            const prodImg = p.imageUrl || p.image || '';
            return (
              <button
                key={p.id}
                type="button"
                onClick={(e) => (photoEditMode ? triggerPhotoUpload(e, p) : addToCart(p))}
                style={inCart ? { borderColor: theme.primary, backgroundColor: theme.light } : undefined}
                className={`group text-left rounded-2xl border overflow-hidden transition-all relative flex flex-col ${
                  inCart
                    ? 'shadow-sm ring-1 ring-black/5'
                    : photoEditMode
                    ? 'border-emerald-300 bg-white hover:shadow-md'
                    : 'border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-md hover:-translate-y-0.5'
                }`}
              >
                <div className={`relative w-full h-24 bg-gradient-to-br ${visual.bg} flex items-center justify-center overflow-hidden`}>
                  {prodImg ? (
                    <img src={prodImg} alt={p.displayName || p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <span className="text-4xl drop-shadow-sm select-none group-hover:scale-110 transition-transform duration-200">{visual.emoji}</span>
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/90 backdrop-blur text-[10px] font-semibold text-slate-600 shadow-sm">
                    {p.category || 'Sản phẩm'}
                  </span>
                  {inCart && (
                    <span
                      style={{ backgroundColor: theme.primary }}
                      className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-white text-[11px] font-extrabold tabular-nums shadow-sm"
                    >
                      x{inCart.qty}
                    </span>
                  )}
                  <span
                    role="button"
                    tabIndex={-1}
                    title="Tải ảnh sản phẩm lên"
                    onClick={(e) => triggerPhotoUpload(e, p)}
                    className={`absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full bg-white/90 backdrop-blur border border-slate-200/80 shadow-sm flex items-center justify-center text-slate-600 hover:text-emerald-700 hover:bg-white transition ${
                      photoEditMode || uploadingProdId === p.id
                        ? 'opacity-100'
                        : 'opacity-80 sm:opacity-0 sm:group-hover:opacity-100'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <div className="text-[13px] font-bold text-slate-900 line-clamp-2 min-h-[2.25rem] leading-snug">
                    {p.displayName || p.name}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span style={{ color: theme.text }} className="text-[14px] font-extrabold tabular-nums">
                      {formatVnd(p.price)}
                    </span>
                    <span
                      className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                        Number(p.stock) <= 5 ? 'bg-amber-50 text-amber-700' : 'text-slate-400'
                      }`}
                    >
                      Còn {p.stock ?? 0}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full py-16 px-6 text-center rounded-lg border border-dashed border-slate-200 space-y-2">
              <div className="text-sm font-semibold text-slate-700">Chưa có sản phẩm nào</div>
              <div className="text-xs text-slate-500">
                Thêm sản phẩm đầu tiên vào kho hoặc kiểm tra kết nối Firestore Rules.
              </div>
              <button
                type="button"
                onClick={onGoInventory}
                className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm sản phẩm
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inspector gắn liền bên phải chuẩn Alocal (border-l border-slate-200) */}
      <aside className="w-full lg:w-[370px] xl:w-[400px] border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex flex-col justify-between shrink-0">
        <div>
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">ĐƠN BÁN LẺ</span>
              <span className="text-[11px] font-medium text-emerald-600">&bull; Sẵn sàng</span>
            </div>
            <button
              type="button"
              disabled={!cart.length || saving}
              onClick={handleCheckout}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Chốt đơn'}
            </button>
          </div>

          {/* Segmented Tabs kiểu Alocal */}
          <div className="px-4 pt-3 border-b border-slate-200 flex gap-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setInspectorTab('bill')}
              className={`pb-2.5 border-b-2 transition ${
                inspectorTab === 'bill'
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Phiếu tính tiền ({cart.reduce((s, i) => s + i.qty, 0)})
            </button>
            <button
              type="button"
              onClick={() => {
                setInspectorTab('qr');
                setPaymentMethod('vietqr');
              }}
              className={`pb-2.5 border-b-2 transition ${
                inspectorTab === 'qr'
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Thu tiền &amp; VietQR
            </button>
          </div>

          {inspectorTab === 'bill' ? (
            <div className="p-4">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                <span>1. DANH SÁCH MÓN</span>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-red-500 hover:underline normal-case font-semibold flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Xóa hết
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                {cart.map((it) => (
                  <div key={it.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{it.name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatVnd(it.price)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(it.id, -1)}
                        className="w-6 h-6 rounded border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold tabular-nums">{it.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(it.id, 1)}
                        className="w-6 h-6 rounded border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-700"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
                {cart.length === 0 && (
                  <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                    <ShoppingBag className="w-5 h-5 mx-auto mb-1.5 text-slate-300" />
                    Chạm vào sản phẩm bên trái để thêm vào đơn
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                2. MÃ VIETQR THU TIỀN
              </div>
              {totals.total <= 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  Thêm sản phẩm vào đơn để tự động tạo mã VietQR
                </div>
              ) : qrUrl ? (
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/50 text-center">
                  <img
                    src={qrUrl}
                    alt="VietQR"
                    className="w-48 h-48 mx-auto object-contain bg-white p-1.5 rounded border border-slate-200"
                  />
                  <div className="mt-2 text-xs font-bold text-slate-800 tabular-nums">
                    {formatVnd(totals.total)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {workspace?.accountName || ''} &bull; {workspace?.accountNo || ''}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800 text-center">
                  Chưa cài số tài khoản ngân hàng.{' '}
                  <button
                    type="button"
                    onClick={onGoInventory}
                    className="underline font-bold text-emerald-700"
                  >
                    Cài đặt ngay
                  </button>
                </div>
              )}

              {pendingQrOrders.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Chờ xác nhận QR ({pendingQrOrders.length})
                  </div>
                  {pendingQrOrders.map((pq) => (
                    <div
                      key={pq.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-slate-800">{pq.id}</div>
                        <div className="text-[11px] font-bold text-emerald-700 tabular-nums">
                          {formatVnd(pq.total)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleConfirmPendingQr(pq)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                      >
                        Đã nhận tiền
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Giảm giá (đ)</span>
            <input
              type="number"
              min="0"
              value={discount || ''}
              onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              placeholder="0"
              className="w-28 h-8 px-2.5 text-right rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-y border-slate-200">
            <span className="text-xs font-bold text-slate-700 uppercase">Tổng thanh toán</span>
            <span className="text-base font-extrabold text-emerald-700 tabular-nums">
              {formatVnd(totals.total)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={`h-9 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                paymentMethod === 'cash'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Banknote className="w-3.5 h-3.5" /> Tiền mặt
            </button>
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('vietqr');
                setInspectorTab('qr');
              }}
              className={`h-9 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                paymentMethod === 'vietqr'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" /> VietQR
            </button>
          </div>

          {toast && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              {toast}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={!cart.length || saving}
              onClick={handleCreatePendingQr}
              className="h-10 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-semibold text-xs whitespace-nowrap"
            >
              Tạm thu QR
            </button>
            <button
              type="button"
              disabled={!cart.length || saving}
              onClick={handleCheckout}
              className="flex-1 h-10 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-center gap-2 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Đang lưu phiếu...' : 'Chốt Đơn & In Phiếu'}
            </button>
          </div>
        </div>
      </aside>

      {lastOrder && (
        <ReceiptModal
          order={lastOrder}
          workspace={workspace}
          onClose={() => setLastOrder(null)}
        />
      )}
    </div>
  );
}
