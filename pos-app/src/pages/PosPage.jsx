import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Search,
  X,
  PauseCircle,
  LayoutGrid,
  List,
  FileText,
  User,
  MessageSquare,
} from 'lucide-react';
import { db } from '../firebase';
import { buildVietQrUrl, calculateCartTotals, canCreateOrder, matchesInitials } from '../services/quota';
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
  const [localQuery, setLocalQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('amount');
  const [surcharge, setSurcharge] = useState(0);
  const [cashGiven, setCashGiven] = useState('');
  const [splitCash, setSplitCash] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [editingItemId, setEditingItemId] = useState('');
  const [heldOrders, setHeldOrders] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [inspectorTab, setInspectorTab] = useState('bill');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [lastOrder, setLastOrder] = useState(null);
  const [pendingQrOrders, setPendingQrOrders] = useState([]);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [qaName, setQaName] = useState('');
  const [qaCat, setQaCat] = useState('Đồ uống');
  const [qaPrice, setQaPrice] = useState('');
  const [qaStock, setQaStock] = useState('20');
  const [qaImg, setQaImg] = useState('');
  const searchInputRef = useRef(null);

  const categories = useMemo(() => {
    const set = new Set(['Tất cả']);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = (localQuery || searchQuery || '').trim();
    return products.filter((p) => {
      const matchCat = selectedCat === 'Tất cả' || p.category === selectedCat;
      const matchText =
        !q ||
        matchesInitials(p.displayName || p.name || '', q) ||
        (p.id || '').toLowerCase().includes(q.toLowerCase()) ||
        (p.category || '').toLowerCase().includes(q.toLowerCase());
      return matchCat && matchText;
    });
  }, [products, searchQuery, localQuery, selectedCat]);

  const totals = useMemo(
    () => calculateCartTotals(cart, discount, { discountType, surcharge }),
    [cart, discount, discountType, surcharge]
  );
  const cashGivenNum = Number(cashGiven) || 0;
  const cashChange = cashGivenNum > 0 ? Math.max(0, cashGivenNum - totals.total) : 0;
  const splitCashNum = Math.max(0, Math.min(totals.total, Number(splitCash) || 0));
  const splitQrAmount = Math.max(0, totals.total - splitCashNum);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (cart.length && !saving) handleCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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

  const updateItemField = (id, patch) => {
    setCart((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const activeQrAmount = paymentMethod === 'split' ? splitQrAmount : totals.total;
  const qrUrl =
    workspace?.bankBin && workspace?.accountNo && activeQrAmount > 0
      ? buildVietQrUrl({
          bankBin: workspace.bankBin,
          accountNo: workspace.accountNo,
          accountName: workspace.accountName,
          amount: activeQrAmount,
          addInfo: 'THANH TOAN POS',
        })
      : '';

  const handlePrintProvisional = () => {
    if (!cart.length) return;
    setLastOrder({
      id: `TAM-${Date.now().toString().slice(-5)}`,
      isProvisional: true,
      items: cart,
      subtotal: totals.subtotal,
      discount: totals.discount,
      surcharge: totals.surcharge,
      total: totals.total,
      paymentMethod,
      splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
      splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
      note: orderNote,
      customerName,
      customerPhone,
    });
  };

  const handleCheckout = async () => {
    if (!cart.length || saving) return;
    if (paymentMethod === 'debt' && !customerName.trim() && !customerPhone.trim()) {
      setToast('Vui lòng nhập Tên hoặc SĐT khách hàng để lưu sổ Ghi nợ.');
      return;
    }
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
        orderNote,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
        splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
      });
      setLastOrder({
        id: orderId,
        items: cart,
        subtotal: totals.subtotal,
        discount: totals.discount,
        surcharge: totals.surcharge,
        total: totals.total,
        paymentMethod,
        splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
        splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
        note: orderNote,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
      });
      setCart([]);
      setDiscount(0);
      setSurcharge(0);
      setCashGiven('');
      setSplitCash('');
      setOrderNote('');
      setCustomerName('');
      setCustomerPhone('');
      setEditingItemId('');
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

  const handleHoldCurrentOrder = () => {
    if (!cart.length) return;
    const label = orderNote.trim() || `Đơn chờ #${heldOrders.length + 1}`;
    setHeldOrders((prev) => [
      { id: `HOLD-${Date.now().toString().slice(-4)}`, label, items: cart, discount, note: orderNote },
      ...prev.slice(0, 4),
    ]);
    setCart([]);
    setDiscount(0);
    setCashGiven('');
    setOrderNote('');
  };

  const handleRestoreHeldOrder = (held) => {
    if (cart.length > 0) {
      handleHoldCurrentOrder();
    }
    setCart(held.items || []);
    setDiscount(held.discount || 0);
    setOrderNote(held.note || '');
    setHeldOrders((prev) => prev.filter((h) => h.id !== held.id));
    setInspectorTab('bill');
  };

  const handleQuickAddProduct = async (e) => {
    e.preventDefault();
    if (!qaName.trim() || !wsId) return;
    const id = `PRD-${Date.now().toString().slice(-6)}`;
    const newProd = {
      id,
      name: qaName.trim(),
      displayName: qaName.trim(),
      category: qaCat.trim() || 'Sản phẩm',
      price: Number(qaPrice) || 0,
      cost: 0,
      stock: Number(qaStock) || 20,
      imageUrl: qaImg || '',
    };
    await setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
      ...newProd,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    addToCart(newProd);
    setQaName('');
    setQaPrice('');
    setQaStock('20');
    setQaImg('');
    setShowQuickAdd(false);
    setToast(`Đã thêm nhanh "${newProd.name}" vào kho & giỏ hàng.`);
    setTimeout(() => setToast(''), 2500);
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
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <div className="relative w-44 sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder="Tìm món (phím /)"
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
              {localQuery && (
                <button
                  type="button"
                  onClick={() => setLocalQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border transition ${
                    selectedCat === cat
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Xem dạng lưới"
                className={`h-7 px-2 rounded-md flex items-center justify-center ${
                  viewMode === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="Xem danh sách gọn"
                className={`h-7 px-2 rounded-md flex items-center justify-center ${
                  viewMode === 'list' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAdd(true)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm món
            </button>
            <button
              type="button"
              onClick={onGoInventory}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Kho
            </button>
          </div>
        </div>

        <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5' : 'space-y-2'}>
          {filtered.map((p) => {
            const inCart = cart.find((it) => it.id === p.id);
            const visual = getProductVisual(p);
            const theme = getShopTheme(shopBrand?.themeId);
            const prodImg = p.imageUrl || p.image || '';
            if (viewMode === 'list') {
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  style={inCart ? { borderColor: theme.primary, backgroundColor: theme.light } : undefined}
                  className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-slate-300 px-3 py-2.5 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${visual.bg} flex items-center justify-center overflow-hidden shrink-0`}>
                      {prodImg ? <img src={prodImg} alt="" className="w-full h-full object-cover" /> : <span className="text-xl">{visual.emoji}</span>}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{p.displayName || p.name}</div>
                      <div className="text-[11px] text-slate-500">{p.category || 'Sản phẩm'} &bull; Tồn {p.stock ?? 0}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {inCart && (
                      <span style={{ backgroundColor: theme.primary }} className="px-2 py-0.5 rounded-full text-white text-[11px] font-bold">
                        x{inCart.qty}
                      </span>
                    )}
                    <span style={{ color: theme.text }} className="text-xs font-extrabold tabular-nums">
                      {formatVnd(p.price)}
                    </span>
                  </div>
                </button>
              );
            }
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => addToCart(p)}
                style={inCart ? { borderColor: theme.primary, backgroundColor: theme.light } : undefined}
                className={`group text-left rounded-2xl border overflow-hidden transition-all relative flex flex-col ${
                  inCart
                    ? 'shadow-sm ring-1 ring-black/5'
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
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">ĐƠN BÁN LẺ</span>
              <span className="text-[11px] font-medium text-emerald-600">&bull; Sẵn sàng</span>
            </div>
            <div className="flex items-center gap-1.5">
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleHoldCurrentOrder}
                  title="Giữ đơn này lại để bán cho khách khác trước"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
                >
                  <PauseCircle className="w-3.5 h-3.5 text-slate-400" /> Giữ đơn
                </button>
              )}
              <button
                type="button"
                disabled={!cart.length || saving}
                onClick={handleCheckout}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Chốt (F9)'}
              </button>
            </div>
          </div>

          {heldOrders.length > 0 && (
            <div className="px-4 py-2 bg-amber-50/70 border-b border-amber-200/70 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-bold text-amber-700 uppercase shrink-0">Đơn chờ:</span>
              {heldOrders.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => handleRestoreHeldOrder(h)}
                  className="px-2 py-1 rounded-md bg-white border border-amber-300 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 shrink-0"
                >
                  {h.label} ({h.items.reduce((s, i) => s + i.qty, 0)})
                </button>
              ))}
            </div>
          )}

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

              <div className="grid grid-cols-2 gap-1.5 mb-2.5">
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Tên khách quen..."
                    className="w-full h-8 pl-7 pr-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 placeholder:text-slate-400"
                  />
                </div>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="SĐT khách (nếu có)"
                  className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-800 placeholder:text-slate-400"
                />
              </div>

              <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
                {cart.map((it) => {
                  const isEditing = editingItemId === it.id;
                  const lineTotal = Math.max(0, it.price * it.qty - (Number(it.itemDiscount) || 0));
                  return (
                    <div key={it.id} className="py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{it.name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1.5 flex-wrap">
                            <span>{formatVnd(lineTotal)}</span>
                            {it.itemDiscount > 0 && <span className="text-rose-600">(-{formatVnd(it.itemDiscount)})</span>}
                            {it.note && <span className="text-emerald-700 italic">• {it.note}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingItemId(isEditing ? '' : it.id)}
                            title="Ghi chú / Giảm giá riêng món"
                            className={`w-6 h-6 rounded border flex items-center justify-center ${
                              isEditing || it.note || it.itemDiscount > 0
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            <MessageSquare className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateQty(it.id, -1)}
                            className="w-6 h-6 rounded border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-bold tabular-nums">{it.qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(it.id, 1)}
                            className="w-6 h-6 rounded border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-700"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {isEditing && (
                        <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                          <div className="flex flex-wrap gap-1">
                            {['Ít đá', 'Ít đường', 'Không hành', 'Mang về'].map((tg) => (
                              <button
                                key={tg}
                                type="button"
                                onClick={() => updateItemField(it.id, { note: it.note ? `${it.note}, ${tg}` : tg })}
                                className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-700 hover:bg-emerald-50"
                              >
                                + {tg}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={it.note || ''}
                              onChange={(e) => updateItemField(it.id, { note: e.target.value })}
                              placeholder="Ghi chú món..."
                              className="h-7 px-2 rounded border border-slate-200 bg-white text-[11px]"
                            />
                            <input
                              type="number"
                              min="0"
                              value={it.itemDiscount || ''}
                              onChange={(e) => updateItemField(it.id, { itemDiscount: Number(e.target.value) || 0 })}
                              placeholder="Giảm món (đ)"
                              className="h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-right tabular-nums"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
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

        <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder="Ghi chú / Bàn..."
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 placeholder:text-slate-400"
            />
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => setDiscountType((t) => (t === 'amount' ? 'percent' : 'amount'))}
                className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                title="Đổi giảm giá theo đ hoặc %"
              >
                {discountType === 'percent' ? '%' : 'đ'}
              </button>
              <input
                type="number"
                min="0"
                value={discount || ''}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                placeholder={discountType === 'percent' ? 'Giảm %' : 'Giảm đ'}
                className="w-20 h-8 px-2 text-right rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Phụ thu / Phí ship (đ)</span>
            <input
              type="number"
              min="0"
              value={surcharge || ''}
              onChange={(e) => setSurcharge(Number(e.target.value) || 0)}
              placeholder="0"
              className="w-24 h-7 px-2 text-right rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-y border-slate-200">
            <span className="text-xs font-bold text-slate-700 uppercase">Tổng thanh toán</span>
            <span className="text-base font-extrabold text-emerald-700 tabular-nums">
              {formatVnd(totals.total)}
            </span>
          </div>

          {paymentMethod === 'cash' && totals.total > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-medium">Khách đưa:</span>
                <input
                  type="number"
                  min="0"
                  value={cashGiven}
                  onChange={(e) => setCashGiven(e.target.value)}
                  placeholder={String(totals.total)}
                  className="w-32 h-8 px-2.5 text-right rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums"
                />
              </div>
              <div className="flex items-center justify-between gap-1">
                {[totals.total, 50000, 100000, 200000, 500000].map((amt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCashGiven(String(amt))}
                    className="flex-1 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 tabular-nums"
                  >
                    {idx === 0 ? 'Đủ' : `${amt / 1000}k`}
                  </button>
                ))}
              </div>
              {cashGivenNum > 0 && (
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className="text-slate-500">Tiền thừa trả khách:</span>
                  <span className="font-extrabold text-blue-700 tabular-nums">{formatVnd(cashChange)}</span>
                </div>
              )}
            </div>
          )}

          {paymentMethod === 'split' && totals.total > 0 && (
            <div className="p-2 rounded-lg bg-white border border-slate-200 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Trả Tiền mặt:</span>
                <input
                  type="number"
                  min="0"
                  max={totals.total}
                  value={splitCash}
                  onChange={(e) => setSplitCash(e.target.value)}
                  placeholder="0"
                  className="w-28 h-7 px-2 text-right rounded border border-slate-200 font-bold tabular-nums"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Còn lại (VietQR):</span>
                <span className="font-extrabold text-blue-700 tabular-nums">{formatVnd(splitQrAmount)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={`h-8 rounded-lg text-[11px] font-semibold border flex items-center justify-center gap-1 ${
                paymentMethod === 'cash'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <Banknote className="w-3 h-3" /> Tiền mặt
            </button>
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('vietqr');
                setInspectorTab('qr');
              }}
              className={`h-8 rounded-lg text-[11px] font-semibold border flex items-center justify-center gap-1 ${
                paymentMethod === 'vietqr'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <QrCode className="w-3 h-3" /> VietQR
            </button>
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('split');
                setInspectorTab('qr');
              }}
              className={`h-8 rounded-lg text-[11px] font-semibold border flex items-center justify-center ${
                paymentMethod === 'split'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Kết hợp
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('debt')}
              className={`h-8 rounded-lg text-[11px] font-semibold border flex items-center justify-center ${
                paymentMethod === 'debt'
                  ? 'bg-amber-50 border-amber-500 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Ghi nợ
            </button>
          </div>

          {toast && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              {toast}
            </div>
          )}

          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={!cart.length || saving}
              onClick={handlePrintProvisional}
              title="In phiếu tạm tính kèm mã VietQR cho khách kiểm tra trước"
              className="h-10 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-semibold text-xs whitespace-nowrap inline-flex items-center gap-1"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" /> Tạm tính
            </button>
            <button
              type="button"
              disabled={!cart.length || saving}
              onClick={handleCreatePendingQr}
              className="h-10 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-semibold text-xs whitespace-nowrap"
            >
              Tạm thu QR
            </button>
            <button
              type="button"
              disabled={!cart.length || saving}
              onClick={handleCheckout}
              className="flex-1 h-10 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Đang lưu...' : 'Chốt & In'}
            </button>
          </div>
        </div>
      </aside>

      {showQuickAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form
            onSubmit={handleQuickAddProduct}
            className="w-full max-w-sm bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between"
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Thêm món nhanh tại quầy</span>
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 flex-1 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên món / sản phẩm *</label>
                <input
                  type="text"
                  required
                  value={qaName}
                  onChange={(e) => setQaName(e.target.value)}
                  placeholder="VD: Trà tắc mật ong"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
                <input
                  type="text"
                  value={qaCat}
                  onChange={(e) => setQaCat(e.target.value)}
                  placeholder="Đồ uống"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giá bán (đ) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={qaPrice}
                    onChange={(e) => setQaPrice(e.target.value)}
                    placeholder="25000"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn kho</label>
                  <input
                    type="number"
                    value={qaStock}
                    onChange={(e) => setQaStock(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ảnh món (tùy chọn)</label>
                <div className="flex items-center gap-3">
                  {qaImg && <img src={qaImg} alt="" className="w-12 h-12 rounded-xl object-cover border border-slate-200" />}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        setQaImg(await resizeImageToDataUrl(f, 320));
                      } catch {}
                    }}
                    className="text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:bg-slate-50 file:text-xs file:font-semibold"
                  />
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Lưu &amp; Thêm vào đơn
              </button>
            </div>
          </form>
        </div>
      )}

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
