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
  Wallet,
  Truck,
  Calendar,
} from 'lucide-react';
import { db } from '../firebase';
import { buildVietQrUrl, calculateCartTotals, canCreateOrder, loadPromotions, matchesInitials } from '../services/quota';
import { checkoutOrderTransaction, trackQuotaHitTelemetry } from '../services/posStore';
import { ECOM_CHANNELS, SHIPPING_CARRIERS, getChannelDefaults } from '../services/industryPresets';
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
  preset,
  onGoInventory,
  onGoSettings,
}) {
  const [selectedCat, setSelectedCat] = useState('Tất cả');
  const [localQuery, setLocalQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('amount');
  const [promoId, setPromoId] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [surcharge, setSurcharge] = useState(0);
  const [cashGiven, setCashGiven] = useState('');
  const [splitCash, setSplitCash] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [draftOrderCode, setDraftOrderCode] = useState(() => `${preset?.id === 'ecom' ? 'DH' : 'POS'}-${Date.now().toString().slice(-6)}`);

  useEffect(() => {
    if (cart.length === 0) {
      setDraftOrderCode(`${preset?.id === 'ecom' ? 'DH' : 'POS'}-${Date.now().toString().slice(-6)}`);
    }
  }, [cart.length, preset?.id]);

  const PROMO_PRESETS = useMemo(() => {
    const activePromos = loadPromotions(wsId, workspace).filter((p) => p.active !== false);
    return [{ id: '', label: 'Không KM', type: 'amount', val: 0, reason: '' }, ...activePromos];
  }, [wsId, workspace]);

  const handleSelectPromo = (id) => {
    setPromoId(id);
    const p = PROMO_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setDiscountType(p.type);
    setDiscount(p.val);
    setDiscountReason(p.reason);
  };

  const formatDigits = (v) => {
    const num = Number(String(v || '').replace(/[^\d]/g, '')) || 0;
    return num > 0 ? new Intl.NumberFormat('vi-VN').format(num) : '';
  };
  const parseDigits = (s) => String(s || '').replace(/[^\d]/g, '');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [channel, setChannel] = useState(() => (preset?.enableChannel ? 'Shopee' : ''));
  const [carrier, setCarrier] = useState(() => (preset?.enableShipping ? getChannelDefaults('Shopee').carrier : ''));
  const [trackingCode, setTrackingCode] = useState('');
  const [platformOrderId, setPlatformOrderId] = useState('');
  const [shippingStatusInit, setShippingStatusInit] = useState(() => (preset?.enableShipping ? 'new' : 'completed'));
  const [expectedCodDate, setExpectedCodDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  });
  const [platformFee, setPlatformFee] = useState('');
  const [feeManual, setFeeManual] = useState(false);
  const [editingItemId, setEditingItemId] = useState('');
  const [variantModalProd, setVariantModalProd] = useState(null);
  const [heldOrders, setHeldOrders] = useState([]);
  const holdSeqRef = useRef(1);
  const isEcom = preset?.id === 'ecom';
  const [paymentMethod, setPaymentMethod] = useState(() => (preset?.id === 'ecom' ? 'cod' : 'cash'));
  const [priceTier, setPriceTier] = useState('retail');
  const [qrBankRef, setQrBankRef] = useState('');
  const [pendingQrRefs, setPendingQrRefs] = useState({});
  const [inspectorTab, setInspectorTab] = useState('bill');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [lastOrder, setLastOrder] = useState(null);
  const [pendingQrOrders, setPendingQrOrders] = useState([]);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [qaName, setQaName] = useState('');
  const [qaCat, setQaCat] = useState(() => (preset?.id === 'ecom' ? 'Combo Set' : 'Đồ uống'));
  const [qaPrice, setQaPrice] = useState('');
  const [qaStock, setQaStock] = useState('20');
  const [qaImg, setQaImg] = useState('');
  const searchInputRef = useRef(null);

  const categories = useMemo(() => {
    const set = new Set(['Tất cả']);
    products.forEach((p) => {
      if (
        p.isMaterial ||
        p.isSemiFinished ||
        String(p.id || '').startsWith('MAT-') ||
        String(p.id || '').startsWith('SEM-') ||
        ['nguyên liệu', 'bán thành phẩm'].includes(String(p.category || '').toLowerCase())
      ) {
        return;
      }
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = (localQuery || searchQuery || '').trim();
    return products.filter((p) => {
      if (
        p.isMaterial ||
        p.isSemiFinished ||
        String(p.id || '').startsWith('MAT-') ||
        String(p.id || '').startsWith('SEM-') ||
        ['nguyên liệu', 'bán thành phẩm'].includes(String(p.category || '').toLowerCase())
      ) {
        return false;
      }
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

  const getTierUnitPrice = (basePrice, tier = priceTier) => {
    const p = Number(basePrice) || 0;
    if (tier === 'wholesale') return Math.round((p * 0.9) / 1000) * 1000;
    if (tier === 'app') return Math.round((p * 1.15) / 1000) * 1000;
    return p;
  };

  const handleSelectPriceTier = (nextTier) => {
    setPriceTier(nextTier);
    setCart((prev) =>
      prev.map((it) => {
        if (it.isFreeGift) return it;
        const base = Number(it.basePrice ?? it.price) || 0;
        return { ...it, basePrice: base, price: getTierUnitPrice(base, nextTier) };
      })
    );
  };

  const getSmartCashSuggestions = (total) => {
    const t = Math.max(0, Number(total) || 0);
    if (t === 0) return [0];
    const set = new Set([t]);
    const candidates = [
      Math.ceil(t / 10000) * 10000,
      Math.ceil(t / 10000) * 10000 + 10000,
      Math.ceil(t / 50000) * 50000,
      Math.ceil(t / 100000) * 100000,
      200000,
      500000,
      1000000,
      2000000,
    ];
    candidates.forEach((c) => {
      if (c > t && set.size < 5) set.add(c);
    });
    return Array.from(set).sort((a, b) => a - b).slice(0, 5);
  };

  const addToCart = (prod, chosenVariant = null) => {
    if (prod.isOutOfStock) return;
    if (!chosenVariant && Array.isArray(prod.variants) && prod.variants.length > 0) {
      setVariantModalProd(prod);
      return;
    }
    const label = prod.displayName || prod.name;
    const extra = Number(chosenVariant?.extraPrice) || 0;
    const basePrice = (Number(prod.price) || 0) + extra;
    const unitPrice = getTierUnitPrice(basePrice);
    const variantNote = chosenVariant ? chosenVariant.name : '';
    const cartKey = chosenVariant ? `${prod.id}__${chosenVariant.name}` : prod.id;
    setCart((prev) => {
      const existing = prev.find((it) => (it.cartKey || it.id) === cartKey);
      if (existing) {
        return prev.map((it) => ((it.cartKey || it.id) === cartKey ? { ...it, qty: it.qty + 1 } : it));
      }
      return [
        ...prev,
        {
          id: prod.id,
          cartKey,
          name: variantNote ? `${label} (${variantNote})` : label,
          basePrice,
          price: unitPrice,
          qty: 1,
          note: '',
        },
      ];
    });
  };

  const updateQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((it) => ((it.cartKey || it.id) === key ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const updateItemField = (key, patch) => {
    setCart((prev) => prev.map((it) => ((it.cartKey || it.id) === key ? { ...it, ...patch } : it)));
  };

  const activeQrAmount = paymentMethod === 'split' ? splitQrAmount : totals.total;
  const qrUrl =
    workspace?.bankBin && workspace?.accountNo && activeQrAmount > 0
      ? buildVietQrUrl({
          bankBin: workspace.bankBin,
          accountNo: workspace.accountNo,
          accountName: workspace.accountName,
          amount: activeQrAmount,
          addInfo: draftOrderCode,
        })
      : '';

  const handlePrintProvisional = () => {
    if (!cart.length) return;
    setLastOrder({
      id: draftOrderCode || `POS-${Date.now().toString().slice(-6)}`,
      isProvisional: true,
      items: cart,
      subtotal: totals.subtotal,
      discount: totals.discount,
      surcharge: totals.surcharge,
      total: totals.total,
      paymentMethod,
      splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
      splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
      cashGiven: paymentMethod === 'cash' ? cashGivenNum : 0,
      cashChange: paymentMethod === 'cash' ? cashChange : 0,
      createdAt: new Date().toISOString(),
      note: orderNote,
      customerName,
      customerPhone,
    });
  };

  const handleSelectChannel = (nextChannel) => {
    setChannel(nextChannel);
    const def = getChannelDefaults(nextChannel);
    if (preset?.enableShipping && def.carrier) {
      setCarrier(def.carrier);
    }
    if (!feeManual && preset?.enableShipping) {
      const suggested = def.feeRate > 0 ? Math.round((totals.total * def.feeRate) / 500) * 500 : 0;
      setPlatformFee(suggested > 0 ? String(suggested) : '');
    }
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

    const combinedNote = [
      orderNote.trim(),
      discountReason.trim() ? `Lý do giảm: ${discountReason.trim()}` : '',
      (paymentMethod === 'vietqr' || paymentMethod === 'split') && qrBankRef.trim()
        ? `Mã CK: ${qrBankRef.trim()}`
        : '',
    ]
      .filter(Boolean)
      .join(' • ');
    setSaving(true);
    setToast('');
    try {
      const codIso = (() => {
        const s = String(expectedCodDate || '').trim();
        const vn = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (vn) return `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`;
        return s;
      })();
      const computedFee = preset?.enableShipping
        ? (feeManual
            ? Number(parseDigits(platformFee)) || 0
            : Number(parseDigits(platformFee)) || Math.round((totals.total * (getChannelDefaults(channel).feeRate || 0)) / 500) * 500)
        : 0;
      const orderId = await checkoutOrderTransaction({
        user,
        wsId,
        cartItems: cart,
        totals,
        paymentMethod,
        limits,
        orderNote: combinedNote,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
        splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
        channel: preset?.enableChannel ? channel : '',
        carrier: preset?.enableShipping ? carrier : '',
        trackingCode: preset?.enableShipping ? trackingCode.trim() : '',
        platformOrderId: preset?.enableChannel ? platformOrderId.trim() : '',
        shippingAddress: preset?.enableShipping ? shippingAddress.trim() : '',
        shippingStatus: preset?.enableShipping ? shippingStatusInit : 'completed',
        expectedCodDate: paymentMethod === 'cod' ? codIso : '',
        platformFee: computedFee,
      });
      setLastOrder({
        id: orderId,
        items: cart,
        subtotal: totals.subtotal,
        discount: totals.discount,
        surcharge: totals.surcharge,
        platformFee: computedFee,
        total: totals.total,
        paymentMethod,
        channel: preset?.enableChannel ? channel : '',
        carrier: preset?.enableShipping ? carrier : '',
        trackingCode: preset?.enableShipping ? trackingCode.trim() : '',
        platformOrderId: preset?.enableChannel ? platformOrderId.trim() : '',
        shippingAddress: preset?.enableShipping ? shippingAddress.trim() : '',
        shippingStatus: preset?.enableShipping ? shippingStatusInit : 'completed',
        expectedCodDate: paymentMethod === 'cod' ? codIso : '',
        splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
        splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
        cashGiven: paymentMethod === 'cash' ? cashGivenNum : 0,
        cashChange: paymentMethod === 'cash' ? cashChange : 0,
        createdAt: new Date().toISOString(),
        note: combinedNote,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
      });
      setCart([]);
      setDiscount(0);
      setSurcharge(0);
      setCashGiven('');
      setSplitCash('');
      setOrderNote('');
      setQrBankRef('');
      setPromoId('');
      setDiscountReason('');
      setCustomerName('');
      setCustomerPhone('');
      setShippingAddress('');
      setTrackingCode('');
      setPlatformOrderId('');
      setPlatformFee('');
      setFeeManual(false);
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
    const seq = holdSeqRef.current++;
    const firstItem = (cart[0]?.name || '').split(' ').slice(0, 2).join(' ');
    const smartLabel =
      orderNote.trim() ||
      customerName.trim() ||
      (firstItem ? `#${seq} ${firstItem}` : `Đơn #${seq}`);
    const snapshot = {
      id: `HOLD-${Date.now().toString().slice(-4)}-${seq}`,
      label: smartLabel,
      items: cart,
      discount,
      discountType,
      discountReason,
      promoId,
      surcharge,
      note: orderNote,
      customerName,
      customerPhone,
      paymentMethod,
      total: totals.total,
    };
    setHeldOrders((prev) => [snapshot, ...prev.slice(0, 5)]);
    setCart([]);
    setDiscount(0);
    setDiscountType('amount');
    setDiscountReason('');
    setPromoId('');
    setSurcharge(0);
    setCashGiven('');
    setSplitCash('');
    setOrderNote('');
    setCustomerName('');
    setCustomerPhone('');
    setEditingItemId('');
  };

  const handleRestoreHeldOrder = (held) => {
    if (cart.length > 0) {
      const seq = holdSeqRef.current++;
      const firstItem = (cart[0]?.name || '').split(' ').slice(0, 2).join(' ');
      const smartLabel =
        orderNote.trim() ||
        customerName.trim() ||
        (firstItem ? `#${seq} ${firstItem}` : `Đơn #${seq}`);
      const currentSnapshot = {
        id: `HOLD-${Date.now().toString().slice(-4)}-${seq}`,
        label: smartLabel,
        items: cart,
        discount,
        discountType,
        discountReason,
        promoId,
        surcharge,
        note: orderNote,
        customerName,
        customerPhone,
        paymentMethod,
        total: totals.total,
      };
      setHeldOrders((prev) => [currentSnapshot, ...prev.filter((h) => h.id !== held.id)].slice(0, 6));
    } else {
      setHeldOrders((prev) => prev.filter((h) => h.id !== held.id));
    }
    setCart(held.items || []);
    setDiscount(held.discount || 0);
    setDiscountType(held.discountType || 'amount');
    setDiscountReason(held.discountReason || '');
    setPromoId(held.promoId || '');
    setSurcharge(held.surcharge || 0);
    setOrderNote(held.note || '');
    setCustomerName(held.customerName || '');
    setCustomerPhone(held.customerPhone || '');
    setPaymentMethod(held.paymentMethod || 'cash');
    setCashGiven('');
    setSplitCash('');
    setEditingItemId('');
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
    const tempId = `QRC-${Date.now().toString().slice(-6)}`;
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
    const refCode = (pendingQrRefs[pq.id] || '').trim();
    const noteText = refCode ? `Mã đối soát CK: ${refCode}` : '';
    try {
      const orderId = await checkoutOrderTransaction({
        user,
        wsId,
        cartItems: pq.items,
        totals: { subtotal: pq.subtotal, discount: pq.discount, total: pq.total },
        paymentMethod: 'vietqr',
        note: noteText,
        limits,
      });
      setPendingQrOrders((prev) => prev.filter((item) => item.id !== pq.id));
      setPendingQrRefs((prev) => {
        const next = { ...prev };
        delete next[pq.id];
        return next;
      });
      setLastOrder({ ...pq, id: orderId, paymentMethod: 'vietqr', note: noteText });
    } catch (err) {
      setToast('Lỗi xác nhận Tạm Thu QR: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setSaving(false);
    }
  };

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
  const activeTheme = getShopTheme(shopBrand?.themeId);

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-0 overflow-hidden bg-white">
      {/* Khu vực giữa: Thanh lọc + Bảng/Lưới sản phẩm cuộn độc lập */}
      <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-3.5 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <div className="relative w-44 sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && localQuery.trim()) {
                    e.preventDefault();
                    const qLower = localQuery.trim().toLowerCase();
                    const exact = products.find((p) => !p.isMaterial && (p.id || '').toLowerCase() === qLower);
                    const target = exact || (filtered.length === 1 ? filtered[0] : null);
                    if (target) {
                      addToCart(target);
                      setLocalQuery('');
                    }
                  }
                }}
                placeholder={isEcom ? 'Tìm SP / SKU (/)' : 'Tìm món / quét mã (/)'}
                className="w-full h-9 pl-8 pr-7 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-emerald-500 transition"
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
            <div className="flex items-center gap-1 flex-wrap">
              {categories.map((cat) => {
                const isCat = selectedCat === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCat(cat)}
                    style={isCat ? { backgroundColor: activeTheme.primary } : undefined}
                    className={`h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                      isCat
                        ? 'text-white shadow-2xs'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[11px] font-semibold">
              {[
                { id: 'retail', label: 'Giá lẻ' },
                { id: 'wholesale', label: 'Sỉ -10%' },
                { id: 'app', label: isEcom ? 'Sàn +15%' : 'App +15%' },
              ].map((tier) => {
                const active = priceTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => handleSelectPriceTier(tier.id)}
                    style={active ? { color: activeTheme.text } : undefined}
                    className={`h-7 px-2.5 rounded-sm transition whitespace-nowrap ${
                      active ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>
            <div className="inline-flex h-9 rounded-xl bg-slate-100 p-0.5 items-center">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Xem dạng lưới"
                style={viewMode === 'grid' ? { backgroundColor: activeTheme.primary } : undefined}
                className={`h-8 px-2.5 rounded-lg flex items-center justify-center transition ${
                  viewMode === 'grid' ? 'text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="Xem danh sách gọn"
                style={viewMode === 'list' ? { backgroundColor: activeTheme.primary } : undefined}
                className={`h-8 px-2.5 rounded-lg flex items-center justify-center transition ${
                  viewMode === 'list' ? 'text-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3' : 'space-y-1.5'}>
          {filtered.map((p) => {
            const inCart = cart.find((it) => it.id === p.id);
            const theme = getShopTheme(shopBrand?.themeId);
            const showProdImages = shopBrand?.posShowImages !== false;
            const prodImg = showProdImages ? (p.imageUrl || p.image || '') : '';
            const label = p.displayName || p.name || 'SP';
            const words = label.trim().split(/\s+/).filter(Boolean);
            const monogram = words.length >= 2
              ? (words[0][0] + words[1][0]).toUpperCase()
              : label.slice(0, 2).toUpperCase();
            if (viewMode === 'list') {
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!!p.isOutOfStock}
                  onClick={() => addToCart(p)}
                  style={inCart ? { borderColor: theme.primary } : undefined}
                  className={`w-full text-left rounded-md border bg-white px-3 py-2 flex items-center justify-between gap-3 transition ${
                    p.isOutOfStock
                      ? 'border-slate-200 opacity-50 cursor-not-allowed'
                      : inCart
                      ? 'ring-1 ring-inset hover:border-slate-300'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {showProdImages && (
                      <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200/70 flex items-center justify-center overflow-hidden shrink-0">
                        {prodImg ? (
                          <img src={prodImg} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold tracking-tight text-slate-500">{monogram}</span>
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{label}</div>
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
                disabled={!!p.isOutOfStock}
                onClick={() => addToCart(p)}
                style={inCart ? { borderColor: theme.primary, backgroundColor: theme.light } : undefined}
                className={`group text-left rounded-2xl border overflow-hidden transition-all relative flex flex-col justify-between shadow-2xs ${
                  p.isOutOfStock
                    ? 'border-slate-200 bg-slate-50/50 opacity-55 cursor-not-allowed'
                    : inCart
                    ? 'shadow-xs'
                    : 'border-slate-200/80 bg-white hover:border-emerald-300 hover:shadow-xs'
                }`}
              >
                {prodImg ? (
                  <div className="relative w-full aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img src={prodImg} alt={label} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200" />
                    {p.isOutOfStock && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-slate-900/80 text-white text-[10px] font-bold">
                        Tạm hết
                      </span>
                    )}
                    {inCart && (
                      <span
                        style={{ backgroundColor: theme.primary }}
                        className="absolute top-1.5 right-1.5 min-w-[22px] h-5 px-1.5 rounded-sm text-white text-[11px] font-bold tabular-nums flex items-center justify-center shadow-xs"
                      >
                        {inCart.qty}
                      </span>
                    )}
                  </div>
                ) : (
                  <div
                    className="h-1 w-full transition-colors"
                    style={{ backgroundColor: inCart ? theme.primary : '#f1f5f9' }}
                  />
                )}
                <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    {!prodImg && (
                      <div className="flex items-center justify-between gap-1.5 min-h-[20px]">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
                          {p.category || 'Sản phẩm'}
                        </span>
                        {p.isOutOfStock ? (
                          <span className="px-1.5 py-0.5 rounded-sm bg-slate-900 text-white text-[9px] font-bold shrink-0">
                            Hết hàng
                          </span>
                        ) : inCart ? (
                          <span
                            style={{ backgroundColor: theme.primary }}
                            className="min-w-[20px] h-5 px-1.5 rounded-sm text-white text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0"
                          >
                            {inCart.qty}
                          </span>
                        ) : null}
                      </div>
                    )}
                    <div className="text-[13px] font-semibold text-slate-900 line-clamp-2 leading-snug min-h-[36px]">
                      {label}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-1 pt-1.5 border-t border-slate-100/80">
                    <span style={{ color: theme.text }} className="text-[13px] font-extrabold tabular-nums">
                      {formatVnd(p.price)}
                    </span>
                    <span
                      className={`text-[10px] font-medium tabular-nums ${
                        Number(p.stock) <= 5 ? 'text-amber-600 font-semibold' : 'text-slate-400'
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
      <aside className="w-full lg:w-[360px] xl:w-[388px] max-w-full border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex flex-col min-h-0 overflow-hidden shrink-0">
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* 1 hàng Header gọn: Tiêu đề + Tạm tính / Chờ QR / Giữ / Xóa */}
          <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: activeTheme.primary }} />
              <span className="text-[13px] font-bold text-slate-900 tracking-tight truncate">Đơn hiện tại</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 tabular-nums shrink-0">
                {cart.reduce((s, i) => s + i.qty, 0)}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={!cart.length || saving}
                onClick={handlePrintProvisional}
                title="In phiếu tạm tính kèm mã VietQR cho khách kiểm tra trước"
                className="h-7 px-2 rounded-md border border-slate-200/90 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition"
              >
                <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Tạm tính</span>
              </button>
              <button
                type="button"
                disabled={!cart.length || saving}
                onClick={handleCreatePendingQr}
                title="Tạo phiếu tạm thu QR chờ khách chuyển khoản"
                className="h-7 px-2 rounded-md border border-slate-200/90 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition"
              >
                <QrCode className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Chờ QR</span>
                {pendingQrOrders.length > 0 && (
                  <span
                    className="min-w-[14px] h-[14px] px-1 rounded-full text-white text-[9px] font-bold inline-flex items-center justify-center shrink-0"
                    style={{ backgroundColor: activeTheme.primary }}
                  >
                    {pendingQrOrders.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={!cart.length}
                onClick={handleHoldCurrentOrder}
                title="Giữ đơn này lại để bán cho khách khác trước"
                className="h-7 px-2 rounded-md border border-slate-200/90 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition"
              >
                <PauseCircle className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Giữ</span>
              </button>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  title="Xóa hết món trong đơn"
                  className="h-7 w-7 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {heldOrders.length > 0 && (
            <div className="px-3 pt-1.5 bg-slate-50 border-b border-slate-200 flex items-end gap-1 overflow-x-auto no-scrollbar">
              <div
                className="px-2.5 py-1.5 rounded-t-lg bg-white border border-b-0 border-slate-200 text-[11px] font-bold text-slate-900 inline-flex items-center gap-1 shrink-0"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeTheme.primary }} />
                <span>Đơn đang bán</span>
              </div>
              {heldOrders.map((h) => (
                <div
                  key={h.id}
                  className="inline-flex items-center rounded-t-lg bg-slate-100/90 hover:bg-amber-50 border border-b-0 border-slate-200 text-[11px] font-semibold text-slate-700 overflow-hidden shrink-0 transition"
                >
                  <button
                    type="button"
                    onClick={() => handleRestoreHeldOrder(h)}
                    className="px-2.5 py-1.5 transition flex items-center gap-1"
                    title="Bấm để chuyển sang đơn này"
                  >
                    <span>{h.label}</span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      ({h.items.reduce((s, i) => s + i.qty, 0)} • {Math.round((h.total || 0) / 1000)}k)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeldOrders((prev) => prev.filter((x) => x.id !== h.id))}
                    className="pr-1.5 pl-0.5 py-1.5 text-slate-400 hover:text-rose-600 transition"
                    title="Đóng tab đơn chờ này"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleHoldCurrentOrder}
                  title="Mở tab hóa đơn mới"
                  className="mb-1 ml-0.5 w-6 h-6 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Tab gạch chân phẳng, luôn 1 dòng chuẩn SaaS */}
          <div className="px-4 border-b border-slate-200/80 flex items-center gap-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setInspectorTab('bill')}
              style={inspectorTab === 'bill' ? { borderColor: activeTheme.primary, color: activeTheme.text } : undefined}
              className={`py-2.5 border-b-2 whitespace-nowrap transition ${
                inspectorTab === 'bill' ? '' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {isEcom ? 'Thông tin đơn hàng' : 'Phiếu tính tiền'}
            </button>
            <button
              type="button"
              onClick={() => {
                setInspectorTab('qr');
                if (paymentMethod !== 'cod') setPaymentMethod('vietqr');
              }}
              style={inspectorTab === 'qr' ? { borderColor: activeTheme.primary, color: activeTheme.text } : undefined}
              className={`py-2.5 border-b-2 whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                inspectorTab === 'qr' ? '' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>{isEcom ? 'Thanh toán & COD' : 'Thu tiền & VietQR'}</span>
            </button>
          </div>

          {inspectorTab === 'bill' ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5">
              <div className="space-y-1.5 pb-2.5 border-b border-slate-100">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="relative">
                    <User className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Tên khách..."
                      className="w-full h-7 pl-6 pr-2 rounded-md border border-transparent bg-slate-50 text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                    />
                  </div>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="SĐT khách..."
                    className="w-full h-7 px-2 rounded-md border border-transparent bg-slate-50 text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                  />
                </div>

                {(preset?.enableChannel || preset?.enableShipping) && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {preset?.enableChannel && (
                        <select
                          value={channel}
                          onChange={(e) => handleSelectChannel(e.target.value)}
                          aria-label="Kênh bán"
                          className="w-full h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                        >
                          {ECOM_CHANNELS.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      )}
                      {preset?.enableShipping && (
                        <select
                          value={carrier}
                          onChange={(e) => setCarrier(e.target.value)}
                          aria-label="Đơn vị vận chuyển"
                          className="w-full h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                        >
                          <option value="">ĐVVC...</option>
                          {SHIPPING_CARRIERS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      )}
                      {preset?.enableShipping && (
                        <select
                          value={shippingStatusInit}
                          onChange={(e) => setShippingStatusInit(e.target.value)}
                          aria-label="Trạng thái đơn"
                          className="w-full h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                        >
                          <option value="new">Mới</option>
                          <option value="shipping">Đang giao</option>
                          <option value="completed">Hoàn thành</option>
                        </select>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={platformOrderId}
                        onChange={(e) => setPlatformOrderId(e.target.value)}
                        placeholder="Mã đơn sàn..."
                        className="w-full h-8 px-2.5 rounded-md border border-transparent bg-slate-50 text-xs font-mono text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                      />
                      <input
                        type="text"
                        value={trackingCode}
                        onChange={(e) => setTrackingCode(e.target.value)}
                        placeholder="Mã vận đơn..."
                        className="w-full h-8 px-2.5 rounded-md border border-transparent bg-slate-50 text-xs font-mono text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                      />
                    </div>
                    <input
                      type="text"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Địa chỉ giao hàng..."
                      className="w-full h-8 px-2.5 rounded-md border border-transparent bg-slate-50 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300 transition"
                    />
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {cart.map((it) => {
                  const rowKey = it.cartKey || it.id;
                  const isEditing = editingItemId === rowKey;
                  const lineTotal = Math.max(0, it.price * it.qty - (Number(it.itemDiscount) || 0));
                  return (
                    <div key={rowKey} className="py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-semibold text-slate-900 truncate">{it.name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-700">{formatVnd(lineTotal)}</span>
                            {it.itemDiscount > 0 && <span className="text-rose-600">(-{formatVnd(it.itemDiscount)})</span>}
                            {it.note && <span className="text-emerald-700 italic">• {it.note}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingItemId(isEditing ? '' : rowKey)}
                            title="Ghi chú / Giảm giá riêng món"
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                              isEditing || it.note || it.itemDiscount > 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5">
                            <button
                              type="button"
                              onClick={() => updateQty(rowKey, -1)}
                              className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-slate-600 transition"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center text-xs font-bold text-slate-900 tabular-nums">{it.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(rowKey, 1)}
                              className="w-6 h-6 rounded-md bg-white shadow-2xs flex items-center justify-center text-slate-900 hover:text-emerald-700 transition"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                      {isEditing && (
                        <div className="pl-2.5 border-l-2 border-slate-200 space-y-1.5 pt-1">
                          <div className="flex flex-wrap gap-1">
                            {(isEcom
                              ? ['Gói quà', 'Bọc chống sốc', 'Kèm thiệp', 'Hàng dễ vỡ']
                              : ['Ít đá', 'Ít đường', 'Không hành', 'Mang về']
                            ).map((tg) => (
                              <button
                                key={tg}
                                type="button"
                                onClick={() => updateItemField(rowKey, { note: it.note ? `${it.note}, ${tg}` : tg })}
                                className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-emerald-50 text-[10px] font-semibold text-slate-600 hover:text-emerald-700 transition"
                              >
                                + {tg}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                updateItemField(rowKey, {
                                  isFreeGift: !it.isFreeGift,
                                  price: !it.isFreeGift ? 0 : getTierUnitPrice(it.basePrice ?? it.price),
                                  note: !it.isFreeGift ? (it.note || 'Tặng kèm 0đ') : '',
                                })
                              }
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                                it.isFreeGift
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                              }`}
                            >
                              {it.isFreeGift ? '✓ Món 0đ' : 'Tặng kèm 0đ'}
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={it.note || ''}
                              onChange={(e) => updateItemField(rowKey, { note: e.target.value })}
                              placeholder="Ghi chú món..."
                              className="h-7 px-2 rounded-lg bg-slate-100/80 text-[11px] focus:outline-none focus:bg-white focus:ring-1 focus:ring-slate-300"
                            />
                            <input
                              type="number"
                              min="0"
                              value={it.itemDiscount || ''}
                              onChange={(e) => updateItemField(rowKey, { itemDiscount: Number(e.target.value) || 0 })}
                              placeholder="Giảm món (đ)"
                              className="h-7 px-2 rounded-lg bg-slate-100/80 text-[11px] text-right tabular-nums focus:outline-none focus:bg-white focus:ring-1 focus:ring-slate-300 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {cart.length === 0 && (
                  <div className="py-10 text-center text-xs text-slate-400">
                    <ShoppingBag className="w-5 h-5 mx-auto mb-1.5 text-slate-300" />
                    Chạm vào sản phẩm bên trái để thêm vào đơn
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
              {/* 4 phương thức thanh toán gom gọn bên tab Thu tiền */}
              <div className={`grid gap-1.5 ${preset?.enableShipping ? 'grid-cols-5' : 'grid-cols-4'}`}>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  style={
                    paymentMethod === 'cash'
                      ? { borderColor: activeTheme.primary, backgroundColor: activeTheme.light, color: activeTheme.text }
                      : undefined
                  }
                  className={`min-w-0 h-10 px-1 rounded-md border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                    paymentMethod === 'cash' ? 'shadow-2xs' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Tiền mặt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('vietqr')}
                  style={
                    paymentMethod === 'vietqr'
                      ? { borderColor: activeTheme.primary, backgroundColor: activeTheme.light, color: activeTheme.text }
                      : undefined
                  }
                  className={`min-w-0 h-10 px-1 rounded-md border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                    paymentMethod === 'vietqr' ? 'shadow-2xs' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">VietQR</span>
                </button>
                {preset?.enableShipping && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`min-w-0 h-10 px-1 rounded-md border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                      paymentMethod === 'cod'
                        ? 'bg-sky-50 border-sky-500 text-sky-800 shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">COD</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPaymentMethod('split')}
                  style={
                    paymentMethod === 'split'
                      ? { borderColor: activeTheme.primary, backgroundColor: activeTheme.light, color: activeTheme.text }
                      : undefined
                  }
                  className={`min-w-0 h-10 px-1 rounded-md border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                    paymentMethod === 'split' ? 'shadow-2xs' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Kết hợp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('debt')}
                  className={`min-w-0 h-10 px-1 rounded-md border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition ${
                    paymentMethod === 'debt'
                      ? 'bg-amber-50 border-amber-500 text-amber-800 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ghi nợ</span>
                </button>
              </div>

              {preset?.enableChannel && (
                <div className="px-2.5 py-2 rounded-md bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="font-semibold text-slate-800">{channel || 'Tại quầy'}</span>
                    {carrier && <span className="text-slate-400">&bull; {carrier}</span>}
                    {trackingCode && <span className="font-mono text-[11px] text-slate-500">&bull; {trackingCode}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('bill')}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline shrink-0"
                  >
                    Sửa vận đơn
                  </button>
                </div>
              )}

              {paymentMethod === 'cod' && preset?.enableShipping && (
                <div className="p-3 rounded-md bg-sky-50/70 border border-sky-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sky-900">Thu hộ COD &amp; Phí sàn</span>
                    {getChannelDefaults(channel).feeRate > 0 && (
                      <span className="text-[10px] font-medium text-sky-700">
                        Gợi ý {channel}: {Math.round(getChannelDefaults(channel).feeRate * 1000) / 10}%
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] text-slate-600">Ngày tiền về dự kiến</span>
                      <input
                        type="text"
                        value={expectedCodDate}
                        onChange={(e) => setExpectedCodDate(e.target.value)}
                        placeholder="dd/mm/yyyy"
                        className="mt-0.5 w-full h-8 px-2.5 rounded-md border border-sky-200 bg-white text-xs font-mono text-slate-800 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-600">Phí sàn / Ship chịu</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatDigits(
                          feeManual
                            ? platformFee
                            : platformFee || (getChannelDefaults(channel).feeRate > 0 ? String(Math.round((totals.total * getChannelDefaults(channel).feeRate) / 500) * 500) : '')
                        )}
                        onChange={(e) => {
                          setFeeManual(true);
                          setPlatformFee(parseDigits(e.target.value));
                        }}
                        placeholder="0"
                        className="mt-0.5 w-full h-8 px-2.5 rounded-md border border-sky-200 bg-white text-xs text-slate-800 text-right tabular-nums focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              )}

              {paymentMethod === 'cash' && totals.total > 0 && (
                <div className="p-3 rounded-md bg-slate-50/70 border border-slate-200/90 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 font-semibold">Khách đưa (tùy chọn tính thối)</span>
                    <div className="relative w-36">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatDigits(cashGiven)}
                        onChange={(e) => setCashGiven(parseDigits(e.target.value))}
                        placeholder={formatDigits(totals.total)}
                        className="w-full h-8 pl-2 pr-6 text-right rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums focus:outline-none focus:border-slate-400"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-400 pointer-events-none">đ</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {getSmartCashSuggestions(totals.total).map((amt, idx) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCashGiven(String(amt))}
                        className="h-7 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-semibold text-slate-700 tabular-nums transition"
                      >
                        {idx === 0 ? 'Đủ' : `${new Intl.NumberFormat('vi-VN').format(amt / 1000)}k`}
                      </button>
                    ))}
                  </div>
                  {cashGivenNum > 0 && (
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70">
                      <span className="text-slate-600 font-medium">Tiền thừa trả khách</span>
                      <span className="text-sm font-extrabold text-emerald-700 tabular-nums">{formatVnd(cashChange)}</span>
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'split' && totals.total > 0 && (
                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/90 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Trả Tiền mặt</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatDigits(splitCash)}
                      onChange={(e) => {
                        const num = Math.min(totals.total, Number(parseDigits(e.target.value)) || 0);
                        setSplitCash(num > 0 ? String(num) : '');
                      }}
                      placeholder="0"
                      className="w-32 h-8 px-2.5 text-right rounded-lg border border-slate-200 bg-white font-bold tabular-nums focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Còn lại (VietQR)</span>
                    <span className="font-extrabold text-emerald-700 tabular-nums">{formatVnd(splitQrAmount)}</span>
                  </div>
                </div>
              )}

              {paymentMethod === 'debt' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Khách mua chịu sẽ được lưu vào <strong>Sổ Khách quen &amp; Nợ</strong>. Hãy điền Tên hoặc SĐT khách ở tab Phiếu tính tiền.
                </div>
              )}

              {(paymentMethod === 'vietqr' || paymentMethod === 'split') && (totals.total <= 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-md">
                  Thêm sản phẩm vào đơn để tự động tạo mã VietQR
                </div>
              ) : qrUrl ? (
                <div className="p-3.5 rounded-md border border-slate-200/90 bg-slate-50/70 text-center space-y-2">
                  <div className="mx-auto w-fit p-2 rounded-md bg-white border border-slate-200 shadow-xs">
                    <img
                      src={qrUrl.replace('-compact2.png', '-qr_only.png')}
                      alt="VietQR"
                      className="w-36 h-36 object-contain"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-base font-extrabold text-slate-900 tabular-nums">
                      {formatVnd(paymentMethod === 'split' ? splitQrAmount : totals.total)}
                    </div>
                    <div className="text-[11px] font-medium text-slate-600">
                      {workspace?.accountName || 'Chủ tài khoản'}
                      {workspace?.accountNo ? (
                        <span className="font-mono font-bold text-slate-800"> • {workspace.accountNo}</span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Nội dung CK:{' '}
                      <span className="font-mono font-bold text-emerald-700">{draftOrderCode}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-800 text-center">
                  Chưa cài số tài khoản ngân hàng.{' '}
                  <button
                    type="button"
                    onClick={onGoSettings || onGoInventory}
                    className="underline font-bold text-emerald-700"
                  >
                    Cài đặt ngay
                  </button>
                </div>
              ))}

              {pendingQrOrders.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Chờ xác nhận QR ({pendingQrOrders.length})
                  </div>
                  {pendingQrOrders.map((pq) => (
                    <div
                      key={pq.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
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
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition"
                        >
                          Đã nhận tiền
                        </button>
                      </div>
                      <input
                        type="text"
                        value={pendingQrRefs[pq.id] || ''}
                        onChange={(e) => setPendingQrRefs((prev) => ({ ...prev, [pq.id]: e.target.value }))}
                        placeholder="Nhập mã giao dịch CK để đối soát (tùy chọn)"
                        className="w-full h-7 px-2 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-mono focus:outline-none focus:bg-white focus:border-emerald-600"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tùy chọn đơn: Khuyến mãi, Giảm giá, Lý do, Phụ thu & Ghi chú */}
        <div className="shrink-0 px-3.5 py-2 border-t border-slate-100 bg-white space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={promoId}
              onChange={(e) => handleSelectPromo(e.target.value)}
              className="h-7 px-2 rounded-md border border-transparent bg-slate-50 text-[11px] font-medium text-slate-700 focus:outline-none focus:bg-white focus:border-slate-300"
              title="Chọn chương trình khuyến mãi nhanh"
            >
              {PROMO_PRESETS.map((pr) => (
                <option key={pr.id} value={pr.id}>{pr.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              placeholder="Lý do giảm..."
              className="h-7 px-2 rounded-md border border-transparent bg-slate-50 text-[11px] text-slate-700 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex items-center rounded-md bg-slate-50 border border-transparent focus-within:bg-white focus-within:border-slate-300 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setPromoId('');
                  setDiscountType((t) => (t === 'amount' ? 'percent' : 'amount'));
                }}
                className="h-7 px-2 border-r border-slate-200/70 text-[11px] font-medium text-slate-500 hover:text-slate-800 shrink-0"
                title="Đổi giảm giá theo đ hoặc %"
              >
                Giảm ({discountType === 'percent' ? '%' : 'đ'})
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={discountType === 'percent' ? (discount || '') : formatDigits(discount)}
                onChange={(e) => {
                  setPromoId('');
                  const num = Number(parseDigits(e.target.value)) || 0;
                  setDiscount(discountType === 'percent' ? Math.min(100, num) : num);
                }}
                placeholder="0"
                className="w-full min-w-0 h-7 px-2 text-right bg-transparent text-[11px] font-semibold tabular-nums focus:outline-none"
              />
            </div>

            <div className="flex items-center rounded-md bg-slate-50 border border-transparent focus-within:bg-white focus-within:border-slate-300 overflow-hidden">
              <span className="h-7 px-2 border-r border-slate-200/70 text-[11px] font-medium text-slate-500 inline-flex items-center shrink-0">
                Phụ thu
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={formatDigits(surcharge)}
                onChange={(e) => setSurcharge(Number(parseDigits(e.target.value)) || 0)}
                placeholder="0"
                className="w-full min-w-0 h-7 px-2 text-right bg-transparent text-[11px] font-semibold tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <input
            type="text"
            value={orderNote}
            onChange={(e) => setOrderNote(e.target.value)}
            placeholder={isEcom ? 'Ghi chú đơn / đóng gói...' : 'Ghi chú đơn / Số bàn...'}
            className="w-full h-7 px-2 rounded-md border border-transparent bg-slate-50 text-[11px] text-slate-700 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-300"
          />
        </div>

        {/* Chân trang: Chỉ hiển thị Tiền (Tạm tính, Giảm, Phụ thu, Tổng) & Nút Chốt */}
        <div className="shrink-0 p-3.5 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="space-y-1 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span>Tạm tính ({cart.reduce((s, i) => s + i.qty, 0)} {isEcom ? 'sản phẩm' : 'món'})</span>
              <span className="font-semibold text-slate-700 tabular-nums">{formatVnd(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex items-center justify-between text-rose-600">
                <span className="truncate pr-2">
                  Giảm giá{discountReason ? ` (${discountReason})` : ''}
                </span>
                <span className="font-semibold tabular-nums shrink-0">-{formatVnd(totals.discount)}</span>
              </div>
            )}
            {totals.surcharge > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Phụ thu / Ship</span>
                <span className="font-semibold tabular-nums">+{formatVnd(totals.surcharge)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-200/80">
              <span className="text-xs font-bold text-slate-800">
                Tổng thanh toán
                <span className="ml-1.5 font-semibold text-slate-400">
                  ({paymentMethod === 'cash' ? 'Tiền mặt' : paymentMethod === 'vietqr' ? 'VietQR' : paymentMethod === 'cod' ? 'COD' : paymentMethod === 'split' ? 'Kết hợp' : 'Ghi nợ'})
                </span>
              </span>
              <span className="text-xl font-extrabold text-slate-900 tracking-tight tabular-nums">
                {formatVnd(totals.total)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!cart.length || saving}
            onClick={handleCheckout}
            style={cart.length > 0 ? { backgroundColor: activeTheme.primary } : undefined}
            className={`w-full h-9 rounded-md text-xs font-bold inline-flex items-center justify-center gap-2 transition ${
              cart.length > 0
                ? 'text-white hover:brightness-105 shadow-sm'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {cart.length > 0
                ? `${isEcom ? 'Tạo đơn & Lưu' : 'Hoàn tất & Thu tiền'} • ${formatVnd(totals.total)} (F9)`
                : isEcom ? 'Chọn sản phẩm để lên đơn' : 'Chọn món để tính tiền'}
            </span>
          </button>

          {toast && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              {toast}
            </div>
          )}
        </div>
      </aside>

      {showQuickAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form
            onSubmit={handleQuickAddProduct}
            className="w-full max-w-sm bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between"
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">{isEcom ? 'Thêm nhanh sản phẩm' : 'Thêm món nhanh tại quầy'}</span>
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

      {variantModalProd && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
          <div className="w-full max-w-sm bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">{variantModalProd.displayName || variantModalProd.name}</div>
                <div className="text-xs text-slate-500">Chọn Size / Topping</div>
              </div>
              <button type="button" onClick={() => setVariantModalProd(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 overflow-y-auto flex-1">
              <button
                type="button"
                onClick={() => {
                  const prod = variantModalProd;
                  setVariantModalProd(null);
                  addToCart(prod, { name: 'Mặc định', extraPrice: 0 });
                }}
                className="w-full p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 flex items-center justify-between text-xs font-semibold text-slate-800"
              >
                <span>Mặc định (Tiêu chuẩn)</span>
                <span className="font-bold tabular-nums">{formatVnd(variantModalProd.price)}</span>
              </button>
              {(variantModalProd.variants || []).map((v, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    const prod = variantModalProd;
                    setVariantModalProd(null);
                    addToCart(prod, v);
                  }}
                  className="w-full p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 flex items-center justify-between text-xs font-semibold text-slate-800"
                >
                  <span>{v.name}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatVnd((Number(variantModalProd.price) || 0) + (Number(v.extraPrice) || 0))}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {lastOrder && (
        <ReceiptModal
          order={lastOrder}
          workspace={workspace}
          shopBrand={shopBrand}
          onClose={() => setLastOrder(null)}
        />
      )}
    </div>
  );
}
