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
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { db } from '../firebase';
import SideDrawer from '../components/SideDrawer';
import { buildVietQrUrl, calculateCartTotals, canCreateOrder, computeMaxAssemblableQty, getWeekKey, loadPromotions, matchesInitials } from '../services/quota';
import { checkoutOrderTransaction, trackQuotaHitTelemetry } from '../services/posStore';
import { ECOM_CHANNELS, SHIPPING_CARRIERS, getChannelDefaults } from '../services/industryPresets';
import { getProductVisual, getShopTheme, resizeImageToDataUrl } from '../services/shopTheme';
import ReceiptModal from '../components/ReceiptModal';
import FilterDropdown from '../components/FilterDropdown';
import SaasSelect from '../components/SaaSSelect';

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
  const [channel, setChannel] = useState(() => (preset?.id === 'ecom' ? 'Shopee' : 'Tại quầy'));
  const [carrier, setCarrier] = useState(() => (preset?.id === 'ecom' ? getChannelDefaults('Shopee').carrier : 'Nội bộ'));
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
  const [mobileStep, setMobileStep] = useState('catalog'); // 'catalog' | 'bill' | 'pay'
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

  const isSellableProduct = (p) => {
    if (!p) return false;
    if (p.allowDirectSale === false) return false;
    if (
      p.isMaterial ||
      p.isSemiFinished ||
      String(p.id || '').toUpperCase().startsWith('MAT-') ||
      String(p.id || '').toUpperCase().startsWith('SEM-') ||
      ['nguyên liệu', 'bán thành phẩm'].includes(String(p.category || '').toLowerCase())
    ) {
      return false;
    }
    return true;
  };

  const categories = useMemo(() => {
    const set = new Set(['Tất cả']);
    products.forEach((p) => {
      if (!isSellableProduct(p)) return;
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = (localQuery || searchQuery || '').trim();
    const qLow = q.toLowerCase();
    return products.filter((p) => {
      if (!isSellableProduct(p)) return false;
      const matchCat = selectedCat === 'Tất cả' || p.category === selectedCat;
      const matchText =
        !q ||
        matchesInitials(p.displayName || p.name || '', q) ||
        (p.id || '').toLowerCase().includes(qLow) ||
        (p.sku || '').toLowerCase().includes(qLow) ||
        (p.barcode || '').toLowerCase().includes(qLow) ||
        (p.category || '').toLowerCase().includes(qLow);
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
    const weeklyOrdersCount = usage?.weekKey === getWeekKey() ? (usage?.weeklyOrdersCount || 0) : 0;
    if (!canCreateOrder(ordersCount, limits, weeklyOrdersCount)) {
      if (user?.uid) await trackQuotaHitTelemetry(user.uid);
      const hitWeekly = limits?.weeklyOrders && limits.weeklyOrders !== -1 && weeklyOrdersCount >= limits.weeklyOrders;
      setToast(
        hitWeekly
          ? `Bạn đã đạt hạn mức ${limits.weeklyOrders} đơn/tuần của gói hiện tại. Vui lòng nâng cấp gói để tiếp tục bán hàng.`
          : 'Bạn đã dùng hết hạn mức đơn hàng tháng này. Vui lòng nâng cấp gói để tiếp tục bán hàng.'
      );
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
      setMobileStep('catalog');
    } catch (err) {
      if (err?.message === 'QUOTA_EXCEEDED_ORDERS') {
        if (user?.uid) await trackQuotaHitTelemetry(user.uid);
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
    setHeldOrders((prev) => [snapshot, ...prev.slice(0, 9)]);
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
      setHeldOrders((prev) => [currentSnapshot, ...prev.filter((h) => h.id !== held.id)].slice(0, 10));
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
    if (!qaName.trim()) return;
    const id = `PRD-${Date.now().toString().slice(-6)}`;
    const newProd = {
      id,
      name: qaName.trim(),
      displayName: qaName.trim(),
      category: qaCat.trim() || 'Sản phẩm',
      price: Number(qaPrice) || 0,
      cost: 0,
      stock: Number(qaStock) || 20,
      allowDirectSale: true,
      imageUrl: qaImg || '',
    };
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
        ...newProd,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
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
      {/* Thanh chuyển 3 màn hình trên Mobile (< lg) */}
      <div className="lg:hidden grid grid-cols-3 border-b border-slate-200 bg-slate-50/70 px-2 py-1.5 gap-1 shrink-0">
        {[
          { id: 'catalog', label: `1. Chọn ${preset?.itemUnit || 'sản phẩm'}` },
          { id: 'bill', label: `2. Đơn (${cart.reduce((s, i) => s + i.qty, 0)})` },
          { id: 'pay', label: '3. Thanh toán & QR' },
        ].map((st) => {
          const active = mobileStep === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setMobileStep(st.id);
                if (st.id === 'bill') setInspectorTab('bill');
                if (st.id === 'pay') setInspectorTab('qr');
              }}
              style={active ? { backgroundColor: '#ffffff', color: activeTheme.text, borderColor: activeTheme.primary } : undefined}
              className={`h-8 px-1.5 rounded-lg text-[11px] font-semibold border transition truncate ${
                active ? 'shadow-2xs' : 'border-transparent text-slate-500'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* Khu vực giữa: Lưới sản phẩm cuộn độc lập */}
      <div className={`${mobileStep === 'catalog' ? 'flex' : 'hidden lg:flex'} flex-1 min-h-0 flex-col overflow-hidden`}>
        <div className="border-b border-slate-200 bg-white px-4 py-2.5 flex items-center justify-between gap-2.5 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  const qTrim = localQuery.trim();
                  if (!qTrim) return;
                  const qLow = qTrim.toLowerCase();
                  const sellable = products.filter(isSellableProduct);
                  const matched =
                    sellable.find((p) => String(p.barcode || '').trim().toLowerCase() === qLow) ||
                    sellable.find((p) => String(p.id || '').trim().toLowerCase() === qLow) ||
                    sellable.find((p) => String(p.sku || '').trim().toLowerCase() === qLow);
                  if (!matched) return;
                  e.preventDefault();
                  if (matched.isOutOfStock) {
                    setToast(`Mặt hàng "${matched.displayName || matched.name}" đang tạm hết hàng.`);
                    setTimeout(() => setToast(''), 2500);
                  } else {
                    addToCart(matched);
                  }
                  setLocalQuery('');
                }}
                placeholder="Tìm tên, viết tắt, mã SP hoặc quét mã vạch (/)..."
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
              />
              {localQuery && (
                <button
                  type="button"
                  onClick={() => setLocalQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <FilterDropdown
              label="Danh mục"
              value={selectedCat}
              onChange={setSelectedCat}
              options={categories.map((c) => ({ value: c, label: c }))}
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Hiển thị dạng lưới"
                className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition ${
                  viewMode === 'grid' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="Hiển thị dạng danh sách"
                className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition ${
                  viewMode === 'list' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAdd(true)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap transition"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600" />
              <span>Thêm nhanh</span>
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto">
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
                      <span style={{ backgroundColor: theme.primary }} className="px-2 py-0.5 rounded-md text-white text-[11px] font-bold">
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
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-slate-900/80 text-white text-[11px] font-bold">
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
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    {!prodImg && (
                      <div className="flex items-center justify-between gap-1.5 min-h-[16px]">
                        <span className="text-[11px] font-medium text-slate-400 truncate">
                          {p.category || 'Sản phẩm'}
                        </span>
                        {p.isOutOfStock ? (
                          <span className="px-1.5 py-0.5 rounded-sm bg-slate-900 text-white text-[11px] font-semibold shrink-0">
                            Hết hàng
                          </span>
                        ) : inCart ? (
                          <span
                            style={{ backgroundColor: theme.primary }}
                            className="min-w-[18px] h-4 px-1 rounded-sm text-white text-[11px] font-semibold tabular-nums flex items-center justify-center shrink-0"
                          >
                            {inCart.qty}
                          </span>
                        ) : null}
                      </div>
                    )}
                    <div className="text-xs font-medium text-slate-800 line-clamp-2 leading-snug min-h-[32px]">
                      {label}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-1 pt-1.5 border-t border-slate-100/80">
                    <span style={{ color: theme.text }} className="text-xs font-semibold tabular-nums">
                      {formatVnd(p.price)}
                    </span>
                    <span
                      className={`text-[11px] font-normal tabular-nums ${(() => {
                        const isCombo = Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished';
                        const avail = isCombo ? computeMaxAssemblableQty(p.recipe, products) : Number(p.stock ?? 0);
                        return avail <= 5 ? 'text-amber-600 font-medium' : 'text-slate-400';
                      })()}`}
                    >
                      {Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished'
                        ? `Ghép ${computeMaxAssemblableQty(p.recipe, products)}`
                        : `Còn ${p.stock ?? 0}`}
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

        {/* Sticky Bottom CTA trên Mobile Bước 1 -> Sang Bước 2 (Xem đơn) */}
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500">{cart.reduce((s, i) => s + i.qty, 0)} sản phẩm</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(totals.total)}</div>
          </div>
          <button
            type="button"
            disabled={!cart.length}
            onClick={() => {
              setInspectorTab('bill');
              setMobileStep('bill');
            }}
            style={cart.length > 0 ? { backgroundColor: activeTheme.primary } : undefined}
            className={`h-9 px-4 rounded-lg text-xs font-semibold transition shrink-0 inline-flex items-center gap-1.5 ${
              cart.length > 0 ? 'text-white' : 'bg-slate-200 text-slate-400'
            }`}
          >
            <span>Xem đơn &amp; Thanh toán</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Inspector gắn liền bên phải chuẩn Alocal (border-l border-slate-200) */}
      <aside className={`${mobileStep === 'catalog' ? 'hidden lg:flex' : 'flex flex-1 lg:flex-none'} w-full lg:w-[360px] xl:w-[388px] max-w-full border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex-col min-h-0 overflow-hidden shrink-0`}>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* 1 hàng Header gọn: Tiêu đề + Tạm tính / Giữ / Xóa */}
          <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: activeTheme.primary }} />
              <span className="text-xs font-semibold text-slate-900 tracking-tight truncate">Đơn hiện tại</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-600 tabular-nums shrink-0">
                {cart.reduce((s, i) => s + i.qty, 0)}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={!cart.length || saving}
                onClick={handlePrintProvisional}
                title="In phiếu tạm tính kèm mã VietQR cho khách kiểm tra trước"
                className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-600 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition"
              >
                <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Tạm tính</span>
              </button>
              <button
                type="button"
                disabled={!cart.length}
                onClick={handleHoldCurrentOrder}
                title="Giữ đơn này lại để lên đơn khác trước (tối đa 10 đơn)"
                className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-600 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition"
              >
                <PauseCircle className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Giữ đơn</span>
              </button>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  title="Xóa toàn bộ giỏ hàng"
                  className="h-7 w-7 p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {heldOrders.length > 0 && (
            <div className="px-3.5 py-2 bg-slate-50/60 border-b border-slate-100 flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white text-[11px] font-semibold text-slate-900 shadow-2xs shrink-0">
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeTheme.primary }} />
                <span>Đang sửa</span>
              </span>
              {heldOrders.map((h) => (
                <div
                  key={h.id}
                  className="inline-flex items-center rounded-md bg-slate-100/90 hover:bg-slate-200/70 text-[11px] font-medium text-slate-700 overflow-hidden shrink-0 transition"
                >
                  <button
                    type="button"
                    onClick={() => handleRestoreHeldOrder(h)}
                    className="pl-2 pr-1 py-1 transition flex items-center gap-1"
                    title="Bấm để mở lại đơn này"
                  >
                    <span className="font-semibold text-slate-800">{h.label}</span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      ({h.items.reduce((s, i) => s + i.qty, 0)} • {Math.round((h.total || 0) / 1000)}k)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeldOrders((prev) => prev.filter((x) => x.id !== h.id))}
                    className="pr-1.5 pl-0.5 py-1 text-slate-400 hover:text-rose-600 transition"
                    title="Xóa đơn giữ này"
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

          {/* Tab gạch chân phẳng, luôn 1 dòng chuẩn SaaS (Desktop) */}
          <div className="hidden lg:flex px-3.5 border-b border-slate-200/80 items-center gap-5">
            <button
              type="button"
              onClick={() => setInspectorTab('bill')}
              style={inspectorTab === 'bill' ? { borderColor: activeTheme.primary, color: activeTheme.text } : undefined}
              className={`py-2 border-b-2 text-xs font-medium whitespace-nowrap transition ${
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
              className={`py-2 border-b-2 text-xs font-medium whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                inspectorTab === 'qr' ? '' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>{isEcom ? 'Thanh toán & COD' : 'Thu tiền & VietQR'}</span>
            </button>
          </div>

          {inspectorTab === 'bill' ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-2.5">
              <div className="space-y-2 pb-2.5 border-b border-slate-100">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Khách hàng</span>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-slate-400 transition"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Số điện thoại</span>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 tabular-nums focus:outline-none focus:border-slate-400 transition"
                    />
                  </label>
                </div>

                {(preset?.enableChannel || preset?.enableShipping) && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      {preset?.enableChannel && (
                        <div>
                          <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Kênh bán</span>
                          <SaasSelect
                            value={channel}
                            onChange={handleSelectChannel}
                            options={ECOM_CHANNELS}
                            accentColor={activeTheme.primary}
                          />
                        </div>
                      )}
                      {preset?.enableShipping && (
                        <div>
                          <span className="block text-[11px] font-medium text-slate-500 mb-0.5">ĐVVC</span>
                          <SaasSelect
                            value={carrier}
                            onChange={setCarrier}
                            options={[{ value: '', label: '—' }, ...SHIPPING_CARRIERS.map((c) => ({ value: c, label: c }))]}
                            accentColor={activeTheme.primary}
                          />
                        </div>
                      )}
                      {preset?.enableShipping && (
                        <div>
                          <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Trạng thái</span>
                          <SaasSelect
                            value={shippingStatusInit}
                            onChange={setShippingStatusInit}
                            options={[
                              { value: 'new', label: 'Mới' },
                              { value: 'shipping', label: 'Đang giao' },
                              { value: 'completed', label: 'Hoàn thành' },
                            ]}
                            accentColor={activeTheme.primary}
                          />
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Mã đơn sàn</span>
                        <input
                          type="text"
                          value={platformOrderId}
                          onChange={(e) => setPlatformOrderId(e.target.value)}
                          className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 tabular-nums focus:outline-none focus:border-slate-400 transition"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Mã vận đơn</span>
                        <input
                          type="text"
                          value={trackingCode}
                          onChange={(e) => setTrackingCode(e.target.value)}
                          className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 tabular-nums focus:outline-none focus:border-slate-400 transition"
                        />
                      </label>
                    </div>
                    <label className="block">
                      <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Địa chỉ giao hàng</span>
                      <input
                        type="text"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-slate-400 transition"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {cart.map((it) => {
                  const rowKey = it.cartKey || it.id;
                  const isEditing = editingItemId === rowKey;
                  const lineTotal = Math.max(0, it.price * it.qty - (Number(it.itemDiscount) || 0));
                  return (
                    <div key={rowKey} className="py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-slate-800 truncate">{it.name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-slate-700">{formatVnd(lineTotal)}</span>
                            {it.itemDiscount > 0 && <span className="text-rose-600">(-{formatVnd(it.itemDiscount)})</span>}
                            {it.note && <span className="text-emerald-700 italic">• {it.note}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingItemId(isEditing ? '' : rowKey)}
                            title="Ghi chú / Giảm giá riêng"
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
                                className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 text-[11px] font-semibold text-slate-600 hover:text-emerald-700 transition"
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
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                                it.isFreeGift
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                              }`}
                            >
                              {it.isFreeGift ? '✓ Đã tặng 0đ' : 'Tặng kèm 0đ'}
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={it.note || ''}
                              onChange={(e) => updateItemField(rowKey, { note: e.target.value })}
                              placeholder="Ghi chú..."
                              className="h-7 px-2 rounded-lg bg-slate-100/80 text-[11px] focus:outline-none focus:bg-white focus:ring-1 focus:ring-slate-300"
                            />
                            <input
                              type="number"
                              min="0"
                              value={it.itemDiscount || ''}
                              onChange={(e) => updateItemField(rowKey, { itemDiscount: Number(e.target.value) || 0 })}
                              placeholder="Giảm riêng (đ)"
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
              {/* Thanh chọn phương thức thanh toán chuẩn SaaS Segmented Control */}
              <div className={`grid gap-0.5 rounded-lg bg-slate-100 p-0.5 ${preset?.enableShipping ? 'grid-cols-5' : 'grid-cols-4'}`}>
                {(isEcom
                  ? [
                      { id: 'cod', label: 'COD' },
                      { id: 'vietqr', label: 'VietQR' },
                      { id: 'cash', label: 'Tiền mặt' },
                      { id: 'split', label: 'Kết hợp' },
                      { id: 'debt', label: 'Ghi nợ' },
                    ]
                  : [
                      { id: 'cash', label: 'Tiền mặt' },
                      { id: 'vietqr', label: 'VietQR' },
                      ...(preset?.enableShipping ? [{ id: 'cod', label: 'COD' }] : []),
                      { id: 'split', label: 'Kết hợp' },
                      { id: 'debt', label: 'Ghi nợ' },
                    ]
                ).map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      style={active ? { color: activeTheme.text } : undefined}
                      className={`h-8 px-1 rounded-md text-[11px] font-semibold truncate transition ${
                        active ? 'bg-white shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {pm.label}
                    </button>
                  );
                })}
              </div>

              {preset?.enableChannel && (
                <div className="py-2 border-y border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="font-medium text-slate-800">{channel || 'Tại quầy'}</span>
                    {carrier && <span className="text-slate-400">&bull; {carrier}</span>}
                    {trackingCode && <span className="text-[11px] text-slate-500 tabular-nums">&bull; {trackingCode}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('bill')}
                    style={{ color: activeTheme.text }}
                    className="text-[11px] font-medium hover:underline shrink-0"
                  >
                    Sửa vận đơn
                  </button>
                </div>
              )}

              {paymentMethod === 'cod' && preset?.enableShipping && (
                <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">Thu hộ COD &amp; Phí sàn</span>
                    {getChannelDefaults(channel).feeRate > 0 && (
                      <span className="text-[11px] font-medium text-slate-400">
                        Gợi ý {channel}: {Math.round(getChannelDefaults(channel).feeRate * 1000) / 10}%
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Ngày tiền về dự kiến</span>
                      <input
                        type="text"
                        value={expectedCodDate}
                        onChange={(e) => setExpectedCodDate(e.target.value)}
                        className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 tabular-nums focus:outline-none focus:border-slate-400"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Phí sàn / Ship chịu</span>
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
                        className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 text-right tabular-nums focus:outline-none focus:border-slate-400"
                      />
                    </label>
                  </div>
                </div>
              )}

              {paymentMethod === 'cash' && totals.total > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] font-medium text-slate-500">Khách đưa</span>
                    <div className="relative w-32">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatDigits(cashGiven)}
                        onChange={(e) => setCashGiven(parseDigits(e.target.value))}
                        className="w-full h-7 pl-2 pr-5 text-right rounded border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-slate-400"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400 pointer-events-none">đ</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {getSmartCashSuggestions(totals.total).map((amt, idx) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCashGiven(String(amt))}
                        className="h-7 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 tabular-nums transition"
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

        {/* Tùy chọn đơn: Khuyến mãi, Giảm giá, Lý do, Phụ thu & Ghi chú (Label chuẩn SaaS, không hint) */}
        <div className="shrink-0 px-3.5 py-2 border-t border-slate-100 bg-white space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Khuyến mãi</span>
              <SaasSelect
                value={promoId}
                onChange={handleSelectPromo}
                options={PROMO_PRESETS.map((pr) => ({ value: pr.id, label: pr.label }))}
                accentColor={activeTheme.primary}
                dropUp
              />
            </div>
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Lý do giảm</span>
              <input
                type="text"
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-slate-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="flex items-center justify-between text-[11px] font-medium text-slate-500 mb-0.5">
                <span>Giảm giá ({discountType === 'percent' ? '%' : 'đ'})</span>
                <button
                  type="button"
                  onClick={() => {
                    setPromoId('');
                    setDiscountType((t) => (t === 'amount' ? 'percent' : 'amount'));
                  }}
                  style={{ color: activeTheme.text }}
                  className="text-[11px] font-semibold hover:underline"
                >
                  Đổi {discountType === 'percent' ? 'đ' : '%'}
                </button>
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={discountType === 'percent' ? (discount || '') : formatDigits(discount)}
                onChange={(e) => {
                  setPromoId('');
                  const num = Number(parseDigits(e.target.value)) || 0;
                  setDiscount(discountType === 'percent' ? Math.min(100, num) : num);
                }}
                className="w-full h-7 px-2 text-right rounded border border-slate-200 bg-white text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:border-slate-400"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 mb-0.5">Phụ thu (đ)</span>
              <input
                type="text"
                inputMode="numeric"
                value={formatDigits(surcharge)}
                onChange={(e) => setSurcharge(Number(parseDigits(e.target.value)) || 0)}
                className="w-full h-7 px-2 text-right rounded border border-slate-200 bg-white text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:border-slate-400"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-[11px] font-medium text-slate-500 mb-0.5">{preset?.orderTargetLabel || 'Ghi chú đơn hàng'}</span>
            <input
              type="text"
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder={preset?.orderTargetPlaceholder || ''}
              className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-slate-400"
            />
          </label>
        </div>

        {/* Chân trang: Chỉ hiển thị Tiền (Tạm tính, Giảm, Phụ thu, Tổng) & Nút Chốt */}
        <div className="shrink-0 px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/50 space-y-2">
          <div className="space-y-1 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span>Tạm tính ({cart.reduce((s, i) => s + i.qty, 0)} {preset?.itemNoun || 'sản phẩm'})</span>
              <span className="font-medium text-slate-700 tabular-nums">{formatVnd(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex items-center justify-between text-rose-600">
                <span className="truncate pr-2">
                  Giảm giá{discountReason ? ` (${discountReason})` : ''}
                </span>
                <span className="font-medium tabular-nums shrink-0">-{formatVnd(totals.discount)}</span>
              </div>
            )}
            {totals.surcharge > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Phụ thu / Ship</span>
                <span className="font-medium tabular-nums">+{formatVnd(totals.surcharge)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-200/80">
              <span className="text-xs font-semibold text-slate-700">
                Tổng thanh toán
                <span className="ml-1 font-normal text-slate-400">
                  ({paymentMethod === 'cash' ? 'Tiền mặt' : paymentMethod === 'vietqr' ? 'VietQR' : paymentMethod === 'cod' ? 'COD' : paymentMethod === 'split' ? 'Kết hợp' : 'Ghi nợ'})
                </span>
              </span>
              <span className="text-[15px] font-bold text-slate-900 tracking-tight tabular-nums">
                {formatVnd(totals.total)}
              </span>
            </div>
          </div>

          {mobileStep === 'bill' ? (
            <div className="lg:hidden grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMobileStep('catalog')}
                className="h-9 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Chọn thêm {preset?.itemUnit || 'sản phẩm'}</span>
              </button>
              <button
                type="button"
                disabled={!cart.length}
                onClick={() => {
                  setInspectorTab('qr');
                  setMobileStep('pay');
                }}
                style={cart.length > 0 ? { backgroundColor: activeTheme.primary } : undefined}
                className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  cart.length > 0 ? 'text-white' : 'bg-slate-200 text-slate-400'
                }`}
              >
                <span>Thanh toán &amp; QR</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          ) : null}

          <button
            type="button"
            disabled={!cart.length || saving}
            onClick={handleCheckout}
            style={cart.length > 0 ? { backgroundColor: activeTheme.primary } : undefined}
            className={`${mobileStep === 'bill' ? 'hidden lg:inline-flex' : 'inline-flex'} w-full h-9 lg:h-8 rounded-lg lg:rounded text-xs font-semibold items-center justify-center gap-1.5 transition ${
              cart.length > 0
                ? 'text-white hover:brightness-105'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {cart.length > 0
                ? `${isEcom ? 'Tạo đơn & Lưu' : 'Hoàn tất & Thu tiền'} • ${formatVnd(totals.total)} (F9)`
                : `Chọn ${preset?.itemNoun || 'sản phẩm'} để tính tiền`}
            </span>
          </button>

          {toast && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              {toast}
            </div>
          )}
        </div>
      </aside>

      <SideDrawer
        open={showQuickAdd}
        onClose={() => setShowQuickAdd(false)}
        title={`Thêm nhanh ${preset?.itemUnit || 'sản phẩm'}`}
        widthClass="max-w-sm"
        onSubmit={handleQuickAddProduct}
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Lưu &amp; Thêm vào đơn
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên {preset?.itemUnit || 'sản phẩm'} *</label>
          <input
            type="text"
            required
            value={qaName}
            onChange={(e) => setQaName(e.target.value)}
            placeholder={preset?.itemPlaceholder || 'VD: Sản phẩm mẫu'}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
          <input
            type="text"
            value={qaCat}
            onChange={(e) => setQaCat(e.target.value)}
            placeholder={categories.filter((c) => c !== 'Tất cả')[0] || 'Danh mục'}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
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
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn kho</label>
            <input
              type="number"
              value={qaStock}
              onChange={(e) => setQaStock(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Hình ảnh (tùy chọn)</label>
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
      </SideDrawer>

      <SideDrawer
        open={Boolean(variantModalProd)}
        onClose={() => setVariantModalProd(null)}
        title={variantModalProd ? (variantModalProd.displayName || variantModalProd.name) : ''}
        subtitle="Chọn phân loại"
        widthClass="max-w-sm"
      >
        {variantModalProd && (
          <div className="space-y-2">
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
        )}
      </SideDrawer>

      {lastOrder && (
        <ReceiptModal
          order={lastOrder}
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => setLastOrder(null)}
        />
      )}
    </div>
  );
}
