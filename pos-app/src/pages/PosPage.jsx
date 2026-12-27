import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Plus,
  Minus,
  Trash2,
  QrCode,
  CheckCircle2,
  Search,
  X,
  LayoutGrid,
  List,
  FileText,
  Truck,
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  Maximize2,
  Minimize2,
  Printer,
  Zap,
  Receipt,
  LayoutDashboard,
  ShoppingCart,
} from 'lucide-react';
import { db } from '../firebase';
import SideDrawer from '../components/SideDrawer';
import SpotlightTour from '../components/SpotlightTour';
import {
  buildVietQrUrl,
  calculateCartTotals,
  canCreateOrder,
  computeMaxAssemblableQty,
  computeStockDeductions,
  getTodayKey,
  getWeekKey,
  loadPromotions,
  matchesInitials,
  normalizeVietQrName,
} from '../services/quota';
import { checkoutOrderTransaction, trackQuotaHitTelemetry } from '../services/posStore';
import { ECOM_CHANNELS, getChannelDefaults } from '../services/industryPresets';
import { getProductVisual, getShopTheme, resizeImageToDataUrl } from '../services/shopTheme';
import ReceiptModal from '../components/ReceiptModal';
import FilterDropdown from '../components/FilterDropdown';
import SaasSelect from '../components/SaaSSelect';

const MANUAL_DELIVERY_CARRIERS = [
  'Tự giao',
  'GHN',
  'GHTK',
  'Viettel Post',
  'J&T Express',
  'SPX',
];

const PAYMENT_OPTIONS = [
  { id: 'cash', label: 'Tiền mặt' },
  { id: 'vietqr', label: 'Chuyển khoản' },
  { id: 'card', label: 'Thẻ' },
  { id: 'debt', label: 'Ghi nợ' },
];

function ProductThumb({ item, sizeClass = 'w-9 h-9' }) {
  const src = item?.imageUrl || item?.image || '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={item?.displayName || item?.name || ''}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-md object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  const visual = getProductVisual(item);
  if (visual.colorHex) {
    return (
      <div
        className={`${sizeClass} rounded-md border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0`}
        style={{ backgroundColor: `${visual.colorHex}18`, color: visual.colorHex }}
      >
        {visual.initials}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0`}
    >
      {visual.initials}
    </div>
  );
}

function createEmptyInvoice(seq, preset) {
  const isEcom = preset?.id === 'ecom';
  return {
    id: `INV-${Date.now().toString(36)}-${seq}`,
    label: `Hóa đơn ${seq}`,
    draftOrderCode: `${isEcom ? 'DH' : 'POS'}-${Date.now().toString().slice(-6)}`,
    cart: [],
    discount: 0,
    discountType: 'amount',
    promoId: '',
    discountReason: '',
    surcharge: 0,
    cashGiven: '',
    splitCash: '',
    orderNote: '',
    customerId: '',
    customerName: '',
    customerPhone: '',
    shippingAddress: '',
    channel: isEcom ? 'Shopee' : 'Tại quầy',
    carrier: isEcom ? 'SPX' : 'Tự giao',
    trackingCode: '',
    platformOrderId: '',
    expectedCodDate: (() => {
      const d = new Date(Date.now() + 3 * 86400000);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    })(),
    platformFee: '',
    feeManual: false,
    isCod: true,
    codAmountInput: '',
    paymentMethod: 'cash',
    qrBankRef: '',
  };
}

export default function PosPage({
  user,
  wsId,
  workspace,
  products = [],
  shifts = [],
  partners = [],
  branchId = '',
  isDemoMode = false,
  searchQuery = '',
  usage,
  limits,
  shopBrand,
  preset,
  onGoInventory,
  onGoSettings,
  onGoOrders,
  onExitPos,
  onLocalOrderAdd,
  onLocalProductPatch,
  onLocalCashbookAdd,
}) {
  const [posMode, setPosMode] = useState(() => {
    try {
      const saved = localStorage.getItem('fdl_pos_mode');
      if (saved === 'quick' || saved === 'standard' || saved === 'delivery') return saved;
    } catch {}
    return 'standard';
  });
  const [selectedCat, setSelectedCat] = useState('Tất cả');
  const [localQuery, setLocalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [viewMode, setViewMode] = useState('grid');
  const [tourOpen, setTourOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [printerOpen, setPrinterOpen] = useState(false);
  const [paperSize, setPaperSize] = useState(() => {
    try {
      return localStorage.getItem('fdl_pos_paper_size') || 'K80';
    } catch {
      return 'K80';
    }
  });

  const invoiceSeqRef = useRef(2);
  const [invoices, setInvoices] = useState(() => [createEmptyInvoice(1, preset)]);
  const [activeInvoiceId, setActiveInvoiceId] = useState(() => invoices[0]?.id || '');

  const activeInvoice = useMemo(
    () => invoices.find((inv) => inv.id === activeInvoiceId) || invoices[0],
    [invoices, activeInvoiceId]
  );

  const updateActiveInvoice = (updater) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== activeInvoice.id) return inv;
        const patch = typeof updater === 'function' ? updater(inv) : updater;
        return { ...inv, ...patch };
      })
    );
  };

  const [editingItemId, setEditingItemId] = useState('');
  const [variantModalProd, setVariantModalProd] = useState(null);
  const [mobileStep, setMobileStep] = useState('main'); // 'main' | 'cart' | 'pay'
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [lastOrder, setLastOrder] = useState(null);
  const [pendingQrOrders, setPendingQrOrders] = useState([]);
  const [pendingQrRefs, setPendingQrRefs] = useState({});
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [qaName, setQaName] = useState('');
  const [qaCat, setQaCat] = useState(() => (preset?.id === 'ecom' ? 'Combo Set' : 'Đồ uống'));
  const [qaPrice, setQaPrice] = useState('');
  const [qaStock, setQaStock] = useState('20');
  const [qaImg, setQaImg] = useState('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const searchInputRef = useRef(null);
  const printerRef = useRef(null);

  const activeShift = useMemo(
    () => (shifts || []).find((s) => s.status === 'open') || null,
    [shifts]
  );

  const customerPartners = useMemo(
    () => (partners || []).filter((p) => p && p.kind !== 'supplier'),
    [partners]
  );

  const POS_TOUR_STORAGE_KEY = 'fdl_pos_tour_done_v1';
  const posTourSteps = useMemo(
    () => [
      {
        selector: '[data-tour="pos-search"]',
        placement: 'bottom',
        title: 'Tìm hàng 0 giây & Quét mã vạch (F3)',
        desc: 'Bấm F3 hoặc / để tìm theo chữ cái đầu (VD: "cfsd"), mã SP hoặc quét mã vạch rồi bấm Enter để thêm vào đơn.',
      },
      {
        selector: '[data-tour="pos-hold"]',
        placement: 'bottom',
        title: 'Treo nhiều hóa đơn song song',
        desc: 'Bấm "+ Thêm đơn" để mở nhiều hóa đơn cùng lúc (Hóa đơn 1, Hóa đơn 2...) và chuyển qua lại trong 1 chạm.',
      },
      {
        selector: '[data-tour="pos-modes"]',
        placement: 'top',
        title: '3 chế độ bán hàng chuyên biệt',
        desc: 'Chuyển nhanh giữa Bán nhanh (quét mã), Bán thường (lưới sản phẩm), và Bán giao hàng (ghi nhận người nhận & ĐVVC).',
      },
    ],
    []
  );

  useEffect(() => {
    const onReplay = () => setTourOpen(true);
    window.addEventListener('fdl:replay-pos-tour', onReplay);
    try {
      const done = localStorage.getItem(POS_TOUR_STORAGE_KEY) === '1';
      if (!done && typeof window !== 'undefined' && window.innerWidth >= 1024) {
        const t = setTimeout(() => setTourOpen(true), 450);
        return () => {
          clearTimeout(t);
          window.removeEventListener('fdl:replay-pos-tour', onReplay);
        };
      }
    } catch {}
    return () => window.removeEventListener('fdl:replay-pos-tour', onReplay);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('fdl_pos_mode', posMode);
    } catch {}
    setMobileStep('main');
  }, [posMode]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onDocDown = (e) => {
      if (printerRef.current && !printerRef.current.contains(e.target)) {
        setPrinterOpen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('mousedown', onDocDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('mousedown', onDocDown);
    };
  }, []);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch {}
  };

  const closePosTour = () => {
    setTourOpen(false);
    try {
      localStorage.setItem(POS_TOUR_STORAGE_KEY, '1');
    } catch {}
  };

  const cart = activeInvoice.cart || [];
  const discount = activeInvoice.discount || 0;
  const discountType = activeInvoice.discountType || 'amount';
  const promoId = activeInvoice.promoId || '';
  const discountReason = activeInvoice.discountReason || '';
  const surcharge = activeInvoice.surcharge || 0;
  const cashGiven = activeInvoice.cashGiven || '';
  const splitCash = activeInvoice.splitCash || '';
  const orderNote = activeInvoice.orderNote || '';
  const customerId = activeInvoice.customerId || '';
  const customerName = activeInvoice.customerName || '';
  const customerPhone = activeInvoice.customerPhone || '';
  const shippingAddress = activeInvoice.shippingAddress || '';
  const channel = activeInvoice.channel || 'Tại quầy';
  const carrier = activeInvoice.carrier || 'Tự giao';
  const trackingCode = activeInvoice.trackingCode || '';
  const platformOrderId = activeInvoice.platformOrderId || '';
  const expectedCodDate = activeInvoice.expectedCodDate || '';
  const platformFee = activeInvoice.platformFee || '';
  const feeManual = Boolean(activeInvoice.feeManual);
  const isCod = activeInvoice.isCod !== false;
  const codAmountInput = activeInvoice.codAmountInput ?? '';
  const paymentMethod = activeInvoice.paymentMethod || 'cash';
  const qrBankRef = activeInvoice.qrBankRef || '';
  const draftOrderCode = activeInvoice.draftOrderCode || `POS-${Date.now().toString().slice(-6)}`;

  const PROMO_PRESETS = useMemo(() => {
    const activePromos = loadPromotions(wsId, workspace).filter((p) => p.active !== false);
    return [{ id: '', label: 'Không KM', type: 'amount', val: 0, reason: '' }, ...activePromos];
  }, [wsId, workspace]);

  const handleSelectPromo = (id) => {
    const p = PROMO_PRESETS.find((x) => x.id === id);
    if (!p) return;
    updateActiveInvoice({
      promoId: id,
      discountType: p.type,
      discount: p.val,
      discountReason: p.reason,
    });
  };

  const formatDigits = (v) => {
    const num = Number(String(v || '').replace(/[^\d]/g, '')) || 0;
    return num > 0 ? new Intl.NumberFormat('vi-VN').format(num) : '';
  };
  const parseDigits = (s) => String(s || '').replace(/[^\d]/g, '');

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
    (products || []).forEach((p) => {
      if (!isSellableProduct(p)) return;
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = (localQuery || searchQuery || '').trim();
    const qLow = q.toLowerCase();
    return (products || []).filter((p) => {
      if (!isSellableProduct(p)) return false;
      const matchCat = posMode !== 'standard' || selectedCat === 'Tất cả' || p.category === selectedCat;
      const matchText =
        !q ||
        matchesInitials(p.displayName || p.name || '', q) ||
        (p.id || '').toLowerCase().includes(qLow) ||
        (p.sku || '').toLowerCase().includes(qLow) ||
        (p.barcode || '').toLowerCase().includes(qLow) ||
        (p.category || '').toLowerCase().includes(qLow);
      return matchCat && matchText;
    });
  }, [products, searchQuery, localQuery, selectedCat, posMode]);

  const totals = useMemo(
    () => calculateCartTotals(cart, discount, { discountType, surcharge }),
    [cart, discount, discountType, surcharge]
  );
  const cashGivenNum = Number(cashGiven) || 0;
  const cashChange = cashGivenNum > 0 ? Math.max(0, cashGivenNum - totals.total) : 0;
  const splitCashNum = Math.max(0, Math.min(totals.total, Number(splitCash) || 0));
  const splitQrAmount = Math.max(0, totals.total - splitCashNum);
  const effectiveCodAmount =
    posMode === 'delivery' && isCod
      ? Math.max(0, codAmountInput !== '' ? Number(parseDigits(codAmountInput)) || 0 : totals.total)
      : 0;
  const effectiveDeliveryPayMethod =
    posMode === 'delivery'
      ? isCod && effectiveCodAmount > 0
        ? 'cod'
        : paymentMethod === 'cod'
        ? 'cash'
        : paymentMethod
      : paymentMethod;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F3') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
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
    const unitPrice = (Number(prod.price) || 0) + extra;
    const variantNote = chosenVariant ? chosenVariant.name : '';
    const cartKey = chosenVariant ? `${prod.id}__${chosenVariant.name}` : prod.id;
    updateActiveInvoice((inv) => {
      const prevCart = inv.cart || [];
      const existing = prevCart.find((it) => (it.cartKey || it.id) === cartKey);
      const nextCart = existing
        ? prevCart.map((it) => ((it.cartKey || it.id) === cartKey ? { ...it, qty: it.qty + 1 } : it))
        : [
            ...prevCart,
            {
              id: prod.id,
              cartKey,
              name: variantNote ? `${label} (${variantNote})` : label,
              basePrice: unitPrice,
              price: unitPrice,
              qty: 1,
              note: '',
            },
          ];
      return { cart: nextCart };
    });
  };

  const updateQty = (key, delta) => {
    updateActiveInvoice((inv) => ({
      cart: (inv.cart || [])
        .map((it) => ((it.cartKey || it.id) === key ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0),
    }));
  };

  const updateItemField = (key, patch) => {
    updateActiveInvoice((inv) => ({
      cart: (inv.cart || []).map((it) => ((it.cartKey || it.id) === key ? { ...it, ...patch } : it)),
    }));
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

  const handleAddInvoiceTab = () => {
    if (invoices.length >= 10) {
      setToast('Tối đa 10 hóa đơn giữ song song.');
      setTimeout(() => setToast(''), 2500);
      return;
    }
    const seq = invoiceSeqRef.current++;
    const nextInv = createEmptyInvoice(seq, preset);
    setInvoices((prev) => [...prev, nextInv]);
    setActiveInvoiceId(nextInv.id);
    setEditingItemId('');
  };

  const handleCloseInvoiceTab = (invId) => {
    if (invoices.length <= 1) {
      updateActiveInvoice(createEmptyInvoice(1, preset));
      return;
    }
    setInvoices((prev) => {
      const remaining = prev.filter((x) => x.id !== invId);
      if (activeInvoiceId === invId && remaining.length > 0) {
        setActiveInvoiceId(remaining[0].id);
      }
      return remaining;
    });
  };

  const resetActiveInvoiceAfterCheckout = () => {
    setEditingItemId('');
    setMobileStep('main');
    if (invoices.length > 1) {
      setInvoices((prev) => {
        const remaining = prev.filter((x) => x.id !== activeInvoice.id);
        if (remaining.length > 0) {
          setActiveInvoiceId(remaining[0].id);
          return remaining;
        }
        return [createEmptyInvoice(1, preset)];
      });
    } else {
      const seqNum = Number(activeInvoice.label.replace(/[^\d]/g, '')) || 1;
      const fresh = createEmptyInvoice(seqNum, preset);
      fresh.id = activeInvoice.id;
      setInvoices([fresh]);
    }
  };

  const applyLocalCheckoutFallback = (payload) => {
    const now = new Date();
    const todayIso = getTodayKey(now);
    const todayVn = todayIso.split('-').reverse().join('/');
    const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const orderId = `${payload.isDeliveryMode || payload.channel ? 'POS' : 'POS'}-${Date.now().toString().slice(-6)}`;
    const resolvedDebt = payload.paymentMethod === 'debt' ? Number(payload.totals.total) || 0 : 0;
    const resolvedCod = payload.paymentMethod === 'cod' ? Number(payload.codAmount || payload.totals.total) || 0 : 0;
    const paidPortion =
      payload.paymentMethod === 'debt'
        ? 0
        : payload.paymentMethod === 'cod'
        ? Math.max(0, (Number(payload.totals.total) || 0) - resolvedCod)
        : Number(payload.totals.total) || 0;

    const localOrder = {
      id: orderId,
      orderMode: payload.orderMode,
      items: payload.cartItems.map((it) => ({
        id: it.id,
        productId: it.id,
        name: it.name,
        price: it.price,
        qty: it.qty,
        note: it.note || '',
        itemDiscount: Number(it.itemDiscount) || 0,
      })),
      subtotal: payload.totals.subtotal,
      discount: payload.totals.discount,
      surcharge: Number(payload.totals.surcharge) || 0,
      platformFee: Number(payload.platformFee) || 0,
      total: payload.totals.total,
      paymentMethod: payload.paymentMethod,
      status: resolvedDebt > 0 ? 'unpaid' : 'paid',
      debtAmount: resolvedDebt,
      codAmount: resolvedCod,
      paidAmount: paidPortion,
      splitCashAmount: payload.splitCashAmount || 0,
      splitQrAmount: payload.splitQrAmount || 0,
      channel: payload.channel || '',
      carrier: payload.carrier || '',
      trackingCode: payload.trackingCode || '',
      platformOrderId: payload.platformOrderId || '',
      shippingAddress: payload.shippingAddress || '',
      shippingStatus: payload.shippingStatus,
      expectedCodDate: payload.expectedCodDate || '',
      codStatus: resolvedCod > 0 ? 'pending' : 'none',
      stockRestored: false,
      note: payload.orderNote || '',
      customerId: payload.customerId || '',
      customerName: payload.customerName || '',
      customerPhone: payload.customerPhone || '',
      shiftId: payload.shiftId || '',
      branchId: payload.branchId || '',
      cashierId: payload.cashierId || '',
      cashierName: payload.cashierName || '',
      date: todayIso,
      dateStr: todayVn,
      timeStr: timeHm,
      createdAt: now.toISOString(),
    };

    const byId = Object.fromEntries((products || []).map((p) => [p.id, p]));
    const deductions = computeStockDeductions(payload.cartItems, byId);
    Object.entries(deductions).forEach(([targetId, deductQty]) => {
      const target = byId[targetId];
      if (target && typeof onLocalProductPatch === 'function') {
        onLocalProductPatch(targetId, {
          stock: Math.max(0, Math.round((Number(target.stock || 0) - deductQty) * 10000) / 10000),
        });
      }
    });

    if (resolvedDebt > 0 && typeof onLocalCashbookAdd === 'function') {
      onLocalCashbookAdd({
        id: `DEB-${Date.now().toString().slice(-6)}`,
        type: 'debt',
        debtType: 'customer',
        title: `Ghi nợ đơn ${orderId}`,
        partnerId: payload.customerId || '',
        partner: payload.customerName || payload.customerPhone || 'Khách lẻ ghi nợ',
        phone: payload.customerPhone || '',
        refOrderId: orderId,
        orderId,
        amount: resolvedDebt,
        note: payload.orderNote || '',
        date: todayIso,
        dateStr: todayVn,
        time: timeHm,
      });
    } else if (paidPortion > 0 && typeof onLocalCashbookAdd === 'function') {
      onLocalCashbookAdd({
        id: `TXN-${Date.now().toString().slice(-6)}`,
        type: 'in',
        source: 'pos_order',
        includeInPnl: false,
        category: 'Bán hàng',
        categoryId: 'CAT-BAN-HANG',
        accountId:
          payload.paymentMethod === 'vietqr' || payload.paymentMethod === 'card' ? 'bank' : 'cash',
        accountLabel:
          payload.paymentMethod === 'vietqr' || payload.paymentMethod === 'card'
            ? 'Tài khoản VietQR chính'
            : 'Tiền mặt tại két',
        title: `Thu tiền đơn ${orderId}`,
        partnerType: 'customer',
        partnerId: payload.customerId || '',
        partner: payload.customerName || payload.customerPhone || 'Khách lẻ',
        refOrderId: orderId,
        orderId,
        paymentMethod: payload.paymentMethod,
        amount: paidPortion,
        date: todayIso,
        dateStr: todayVn,
        time: timeHm,
      });
    }

    onLocalOrderAdd?.(localOrder);
    return orderId;
  };

  const handleCheckout = async () => {
    if (!cart.length || saving) return;
    const isDelivery = posMode === 'delivery';
    const finalPaymentMethod = isDelivery ? effectiveDeliveryPayMethod : paymentMethod;

    if (finalPaymentMethod === 'debt' && !customerName.trim() && !customerPhone.trim()) {
      setToast('Vui lòng nhập Tên hoặc SĐT khách hàng để lưu sổ Ghi nợ.');
      return;
    }
    if (isDelivery && !customerName.trim() && !customerPhone.trim() && !shippingAddress.trim()) {
      setToast('Vui lòng nhập tên / SĐT hoặc địa chỉ người nhận cho đơn giao hàng.');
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
      (finalPaymentMethod === 'vietqr' || finalPaymentMethod === 'split') && qrBankRef.trim()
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

      const resolvedShippingStatus = isDelivery ? 'new' : 'completed';
      const resolvedCarrier = isDelivery ? carrier || 'Tự giao' : '';
      const resolvedTracking = isDelivery ? trackingCode.trim() : '';
      const resolvedAddress = isDelivery ? shippingAddress.trim() : '';
      const resolvedChannel = isDelivery ? channel : preset?.enableChannel ? channel : '';
      const resolvedCodAmount = isDelivery ? effectiveCodAmount : 0;

      const matchedPartner =
        (customerId && customerPartners.find((p) => p.id === customerId)) ||
        customerPartners.find(
          (p) =>
            (customerPhone.trim() && p.phone === customerPhone.trim()) ||
            (customerName.trim() && String(p.name || '').toLowerCase() === customerName.trim().toLowerCase())
        );

      const txPayload = {
        user,
        wsId,
        cartItems: cart,
        totals,
        paymentMethod: finalPaymentMethod,
        limits,
        orderNote: combinedNote,
        customerId: matchedPartner?.id || customerId || '',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shiftId: activeShift?.id || '',
        branchId: branchId || '',
        cashierId: user?.uid || '',
        cashierName: user?.displayName || activeShift?.staffName || 'Thu ngân',
        orderMode: posMode,
        isDeliveryMode: isDelivery,
        codAmount: resolvedCodAmount,
        debtAmount: finalPaymentMethod === 'debt' ? totals.total : 0,
        splitCashAmount: finalPaymentMethod === 'split' ? splitCashNum : 0,
        splitQrAmount: finalPaymentMethod === 'split' ? splitQrAmount : 0,
        channel: resolvedChannel,
        carrier: resolvedCarrier,
        trackingCode: resolvedTracking,
        platformOrderId: isDelivery ? platformOrderId.trim() : '',
        shippingAddress: resolvedAddress,
        shippingStatus: resolvedShippingStatus,
        expectedCodDate: finalPaymentMethod === 'cod' ? codIso : '',
        platformFee: Number(parseDigits(platformFee)) || 0,
      };

      const orderId =
        user?.uid && !isDemoMode && wsId
          ? await checkoutOrderTransaction(txPayload)
          : applyLocalCheckoutFallback(txPayload);

      setLastOrder({
        id: orderId,
        orderMode: posMode,
        items: cart,
        subtotal: totals.subtotal,
        discount: totals.discount,
        surcharge: totals.surcharge,
        platformFee: txPayload.platformFee,
        total: totals.total,
        paymentMethod: finalPaymentMethod,
        codAmount: resolvedCodAmount,
        codStatus: resolvedCodAmount > 0 ? 'pending' : 'none',
        channel: resolvedChannel,
        carrier: resolvedCarrier,
        trackingCode: resolvedTracking,
        platformOrderId: txPayload.platformOrderId,
        shippingAddress: resolvedAddress,
        shippingStatus: resolvedShippingStatus,
        expectedCodDate: txPayload.expectedCodDate,
        splitCashAmount: txPayload.splitCashAmount,
        splitQrAmount: txPayload.splitQrAmount,
        cashGiven: finalPaymentMethod === 'cash' ? cashGivenNum : 0,
        cashChange: finalPaymentMethod === 'cash' ? cashChange : 0,
        createdAt: new Date().toISOString(),
        note: combinedNote,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
      });

      resetActiveInvoiceAfterCheckout();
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
    if (user?.uid && wsId && !isDemoMode) {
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

  const handleConfirmPendingQr = async (pq) => {
    setSaving(true);
    const refCode = (pendingQrRefs[pq.id] || '').trim();
    const noteText = refCode ? `Mã đối soát CK: ${refCode}` : '';
    try {
      const txPayload = {
        user,
        wsId,
        cartItems: pq.items,
        totals: { subtotal: pq.subtotal, discount: pq.discount, total: pq.total },
        paymentMethod: 'vietqr',
        orderNote: noteText,
        limits,
        orderMode: posMode,
        shiftId: activeShift?.id || '',
        branchId: branchId || '',
      };
      const orderId =
        user?.uid && !isDemoMode && wsId
          ? await checkoutOrderTransaction(txPayload)
          : applyLocalCheckoutFallback(txPayload);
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
  const totalCartQty = cart.reduce((s, i) => s + i.qty, 0);

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const qTrim = localQuery.trim();
    if (!qTrim) return;
    const qLow = qTrim.toLowerCase();
    const sellable = (products || []).filter(isSellableProduct);
    const matched =
      sellable.find((p) => String(p.barcode || '').trim().toLowerCase() === qLow) ||
      sellable.find((p) => String(p.id || '').trim().toLowerCase() === qLow) ||
      sellable.find((p) => String(p.sku || '').trim().toLowerCase() === qLow) ||
      (filtered.length === 1 ? filtered[0] : null);
    if (!matched) return;
    e.preventDefault();
    if (matched.isOutOfStock) {
      setToast(`Mặt hàng "${matched.displayName || matched.name}" đang tạm hết hàng.`);
      setTimeout(() => setToast(''), 2500);
    } else {
      addToCart(matched);
    }
    setLocalQuery('');
    setSearchOpen(false);
  };

  const renderCartLines = (wide = false) => (
    <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2">
      {cart.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-2">
          <ShoppingCart className="w-6 h-6 mx-auto text-slate-300" />
          <div className="text-xs font-medium text-slate-900">Chưa có sản phẩm trong đơn</div>
          <div className="text-[11px] font-light text-slate-900">
            {posMode === 'standard'
              ? 'Chạm vào sản phẩm bên trái hoặc gõ F3 để tìm nhanh.'
              : 'Gõ tên / mã SP / quét mã vạch ở thanh Tìm hàng hóa (F3) phía trên.'}
          </div>
          {posMode !== 'standard' && (
            <button
              type="button"
              onClick={() => searchInputRef.current?.focus()}
              className="mt-1 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
              <span>Tìm &amp; thêm hàng (F3)</span>
            </button>
          )}
        </div>
      ) : wide ? (
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-10 bg-white py-2 px-2 border-b border-slate-200 w-10">#</th>
              <th className="sticky top-0 z-10 bg-white py-2 px-2 border-b border-slate-200">Hàng hóa</th>
              <th className="sticky top-0 z-10 bg-white py-2 px-2 border-b border-slate-200 text-right w-28">Đơn giá</th>
              <th className="sticky top-0 z-10 bg-white py-2 px-2 border-b border-slate-200 text-center w-28">Số lượng</th>
              <th className="sticky top-0 z-10 bg-white py-2 px-2 border-b border-slate-200 text-right w-32">Thành tiền</th>
              <th className="sticky top-0 z-10 bg-white py-2 px-1 border-b border-slate-200 w-16" />
            </tr>
          </thead>
          <tbody>
            {cart.map((it, idx) => {
              const rowKey = it.cartKey || it.id;
              const isEditing = editingItemId === rowKey;
              const lineTotal = Math.max(0, it.price * it.qty - (Number(it.itemDiscount) || 0));
              return (
                <React.Fragment key={rowKey}>
                  <tr className="align-middle hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                    <td className="py-2.5 px-2 text-xs font-light text-slate-900 tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-2">
                      <div className="text-xs font-medium text-slate-900">{it.name}</div>
                      <div className="text-[11px] font-mono font-light text-slate-900">
                        {it.id}
                        {it.note ? <span className="font-sans text-[var(--fdl-primary-text)] ml-2">• {it.note}</span> : null}
                        {it.itemDiscount > 0 ? (
                          <span className="font-sans text-rose-600 ml-2">(-{formatVnd(it.itemDiscount)})</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-xs text-slate-900 tabular-nums">
                      {formatVnd(it.price)}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => updateQty(rowKey, -1)}
                          className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-slate-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-bold text-slate-900 tabular-nums">
                          {it.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(rowKey, 1)}
                          className="w-6 h-6 rounded-md bg-white shadow-2xs flex items-center justify-center text-slate-900 hover:text-[var(--fdl-primary-text)]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-xs font-semibold text-slate-900 tabular-nums">
                      {formatVnd(lineTotal)}
                    </td>
                    <td className="py-2.5 px-1 text-right">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setEditingItemId(isEditing ? '' : rowKey)}
                          title="Ghi chú / Giảm riêng"
                          className="p-1.5 rounded-md text-slate-500 hover:text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(rowKey, -it.qty)}
                          title="Xóa dòng"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isEditing && (
                    <tr className="[&>td]:border-b [&>td]:border-slate-100 bg-slate-50/70">
                      <td colSpan={6} className="px-3 py-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={it.note || ''}
                            onChange={(e) => updateItemField(rowKey, { note: e.target.value })}
                            placeholder="Ghi chú món (VD: Ít đá, gói quà)..."
                            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                          <input
                            type="number"
                            min="0"
                            value={it.itemDiscount || ''}
                            onChange={(e) => updateItemField(rowKey, { itemDiscount: Number(e.target.value) || 0 })}
                            placeholder="Giảm giá riêng dòng này (đ)"
                            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="divide-y divide-slate-100">
          {cart.map((it) => {
            const rowKey = it.cartKey || it.id;
            const isEditing = editingItemId === rowKey;
            const lineTotal = Math.max(0, it.price * it.qty - (Number(it.itemDiscount) || 0));
            return (
              <div key={rowKey} className="py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{it.name}</div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-slate-900">{formatVnd(lineTotal)}</span>
                      {it.itemDiscount > 0 && <span className="text-rose-600">(-{formatVnd(it.itemDiscount)})</span>}
                      {it.note && <span className="text-[var(--fdl-primary-text)] italic">• {it.note}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingItemId(isEditing ? '' : rowKey)}
                      title="Ghi chú / Giảm giá riêng"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                        isEditing || it.note || it.itemDiscount > 0
                          ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </button>
                    <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => updateQty(rowKey, -1)}
                        className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-slate-700"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-slate-900 tabular-nums">{it.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(rowKey, 1)}
                        className="w-6 h-6 rounded-md bg-white shadow-2xs flex items-center justify-center text-slate-900 hover:text-[var(--fdl-primary-text)]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
                {isEditing && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <input
                      type="text"
                      value={it.note || ''}
                      onChange={(e) => updateItemField(rowKey, { note: e.target.value })}
                      placeholder="Ghi chú..."
                      className="h-7 px-2 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[var(--fdl-primary)]"
                    />
                    <input
                      type="number"
                      min="0"
                      value={it.itemDiscount || ''}
                      onChange={(e) => updateItemField(rowKey, { itemDiscount: Number(e.target.value) || 0 })}
                      placeholder="Giảm riêng (đ)"
                      className="h-7 px-2 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-900 placeholder:text-slate-400 text-right tabular-nums focus:outline-none focus:bg-white focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderCustomerInputs = () => (
    <div className="space-y-2 relative">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Khách hàng</label>
          <input
            type="text"
            value={customerName}
            onFocus={() => customerPartners.length > 0 && setCustomerDropdownOpen(true)}
            onBlur={() => setTimeout(() => setCustomerDropdownOpen(false), 150)}
            onChange={(e) => updateActiveInvoice({ customerName: e.target.value, customerId: '' })}
            placeholder="Khách lẻ"
            className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Số điện thoại</label>
          <input
            type="text"
            value={customerPhone}
            onChange={(e) => updateActiveInvoice({ customerPhone: e.target.value })}
            placeholder="09..."
            className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
      </div>
      {customerDropdownOpen && customerPartners.length > 0 && (
        <div className="absolute left-0 right-0 top-14 z-30 max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg p-1">
          {customerPartners
            .filter((p) => {
              const q = customerName.trim().toLowerCase();
              return !q || String(p.name || '').toLowerCase().includes(q) || String(p.phone || '').includes(q);
            })
            .slice(0, 6)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={() => {
                  updateActiveInvoice({
                    customerId: p.id,
                    customerName: p.name || '',
                    customerPhone: p.phone || '',
                    shippingAddress: p.address || activeInvoice.shippingAddress || '',
                  });
                  setCustomerDropdownOpen(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-md hover:bg-[var(--fdl-primary-soft)] flex items-center justify-between text-xs text-left"
              >
                <span className="font-medium text-slate-900 truncate">{p.name}</span>
                <span className="font-mono text-[11px] font-light text-slate-900">{p.phone || p.id}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  );

  const renderPaymentPanelBody = () => (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-slate-100 p-0.5">
        {PAYMENT_OPTIONS.map((pm) => {
          const active = paymentMethod === pm.id;
          return (
            <button
              key={pm.id}
              type="button"
              onClick={() => updateActiveInvoice({ paymentMethod: pm.id })}
              className={`h-8 px-1 rounded-md text-[11px] font-semibold truncate transition ${
                active ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {pm.label}
            </button>
          );
        })}
      </div>

      {paymentMethod === 'cash' && totals.total > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[11px] font-medium text-slate-900">Khách đưa</span>
            <div className="relative w-36">
              <input
                type="text"
                inputMode="numeric"
                value={formatDigits(cashGiven)}
                onChange={(e) => updateActiveInvoice({ cashGiven: parseDigits(e.target.value) })}
                className="w-full h-8 pl-2.5 pr-6 text-right rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-light text-slate-900">đ</span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {getSmartCashSuggestions(totals.total).map((amt, idx) => (
              <button
                key={amt}
                type="button"
                onClick={() => updateActiveInvoice({ cashGiven: String(amt) })}
                className="h-7 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 tabular-nums transition"
              >
                {idx === 0 ? 'Đủ' : `${new Intl.NumberFormat('vi-VN').format(amt / 1000)}k`}
              </button>
            ))}
          </div>
          {cashGivenNum > 0 && (
            <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-100">
              <span className="text-slate-900 font-light">Tiền thừa trả khách</span>
              <span className="text-sm font-bold text-emerald-700 tabular-nums">{formatVnd(cashChange)}</span>
            </div>
          )}
        </div>
      )}

      {paymentMethod === 'vietqr' &&
        (totals.total <= 0 ? (
          <div className="py-6 text-center text-xs font-light text-slate-900 border border-dashed border-slate-200 rounded-lg">
            Thêm sản phẩm vào đơn để hiện mã VietQR
          </div>
        ) : qrUrl ? (
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 text-center space-y-2">
            <div className="mx-auto w-fit p-1.5 rounded-md bg-white border border-slate-200">
              <img
                src={qrUrl.replace('-compact2.png', '-qr_only.png')}
                alt="VietQR"
                className="w-32 h-32 object-contain"
              />
            </div>
            <div className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(totals.total)}</div>
            <div className="text-[11px] font-light text-slate-900">
              {normalizeVietQrName(workspace?.accountName || '', { trim: true }) || 'Chủ tài khoản'}
              {workspace?.accountNo ? <span className="font-mono font-semibold"> • {workspace.accountNo}</span> : null}
            </div>
            <input
              type="text"
              value={qrBankRef}
              onChange={(e) => updateActiveInvoice({ qrBankRef: e.target.value })}
              placeholder="Mã giao dịch CK (tùy chọn)"
              className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        ) : (
          <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
            Chưa cài số tài khoản VietQR.{' '}
            <button
              type="button"
              onClick={() => onGoSettings?.('payment')}
              className="underline font-semibold text-[var(--fdl-primary-text)]"
            >
              Cài đặt ngay
            </button>
          </div>
        ))}

      {paymentMethod === 'card' && (
        <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs text-slate-900">
          Thu qua máy quẹt thẻ / POS ngân hàng số tiền <strong className="tabular-nums">{formatVnd(totals.total)}</strong>.
        </div>
      )}

      {paymentMethod === 'debt' && (
        <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
          Khách mua chịu sẽ tự động ghi vào <strong>Công nợ KH &amp; NCC</strong>. Vui lòng nhập Tên hoặc SĐT khách.
        </div>
      )}
    </div>
  );

  const renderDiscountAndTotals = (compact = false) => (
    <div className={`space-y-2 ${compact ? '' : 'pt-2 border-t border-slate-100'}`}>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <span className="block text-[11px] font-light text-slate-900 mb-0.5">Khuyến mãi</span>
          <SaasSelect
            value={promoId}
            onChange={handleSelectPromo}
            options={PROMO_PRESETS.map((pr) => ({ value: pr.id, label: pr.label }))}
            accentColor="var(--fdl-primary, #059669)"
            dropUp
          />
        </div>
        <label className="block">
          <span className="flex items-center justify-between text-[11px] font-light text-slate-900 mb-0.5">
            <span>Giảm ({discountType === 'percent' ? '%' : 'đ'})</span>
            <button
              type="button"
              onClick={() =>
                updateActiveInvoice({
                  promoId: '',
                  discountType: discountType === 'amount' ? 'percent' : 'amount',
                })
              }
              className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              Đổi
            </button>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={discountType === 'percent' ? discount || '' : formatDigits(discount)}
            onChange={(e) => {
              const num = Number(parseDigits(e.target.value)) || 0;
              updateActiveInvoice({
                promoId: '',
                discount: discountType === 'percent' ? Math.min(100, num) : num,
              });
            }}
            className="w-full h-7 px-2 text-right rounded border border-slate-200 bg-white text-xs text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-light text-slate-900 mb-0.5">Phụ thu (đ)</span>
          <input
            type="text"
            inputMode="numeric"
            value={formatDigits(surcharge)}
            onChange={(e) => updateActiveInvoice({ surcharge: Number(parseDigits(e.target.value)) || 0 })}
            className="w-full h-7 px-2 text-right rounded border border-slate-200 bg-white text-xs text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </label>
      </div>

      <input
        type="text"
        value={orderNote}
        onChange={(e) => updateActiveInvoice({ orderNote: e.target.value })}
        placeholder={preset?.orderTargetPlaceholder || 'Ghi chú đơn hàng...'}
        className="w-full h-7 px-2.5 rounded border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
      />

      <div className="space-y-1 text-xs pt-1">
        <div className="flex items-center justify-between text-slate-900 font-light">
          <span>
            Tạm tính ({totalCartQty} {preset?.itemNoun || 'sản phẩm'})
          </span>
          <span className="font-medium text-slate-900 tabular-nums">{formatVnd(totals.subtotal)}</span>
        </div>
        {totals.discount > 0 && (
          <div className="flex items-center justify-between text-rose-600">
            <span>Giảm giá</span>
            <span className="font-medium tabular-nums">-{formatVnd(totals.discount)}</span>
          </div>
        )}
        {totals.surcharge > 0 && (
          <div className="flex items-center justify-between text-slate-900 font-light">
            <span>{posMode === 'delivery' ? 'Phí ship thu khách' : 'Phụ thu'}</span>
            <span className="font-medium text-slate-900 tabular-nums">+{formatVnd(totals.surcharge)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-200">
          <span className="text-xs font-semibold text-slate-900">Tổng thanh toán</span>
          <span className="text-base font-bold text-slate-900 tabular-nums">{formatVnd(totals.total)}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* SINGLE POS HEADER (h-11) */}
      <header className="h-11 border-b border-slate-200 bg-white px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0">
        {/* Left: Tìm hàng hóa (F3) + Multi-order Hold Tabs */}
        <div className="flex items-center gap-2 min-w-0 flex-1 sm:overflow-x-auto no-scrollbar">
          <div className="relative flex-1 min-w-0 max-w-xs sm:flex-none sm:w-68 sm:shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={localQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => {
                setLocalQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              data-tour="pos-search"
              placeholder="Tìm hàng hóa (F3)"
              className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] transition"
            />
            {localQuery && (
              <button
                type="button"
                onClick={() => setLocalQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Quick search dropdown when in Bán nhanh / Bán giao hàng */}
            {searchOpen && localQuery.trim() && posMode !== 'standard' && (
              <div className="fixed left-3 sm:left-4 top-11 z-50 w-80 max-w-[calc(100vw-24px)] max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-0.5">
                {filtered.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!!p.isOutOfStock}
                    onMouseDown={() => {
                      addToCart(p);
                      setLocalQuery('');
                      setSearchOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-[var(--fdl-primary-soft)] disabled:opacity-45 flex items-center justify-between gap-2 text-left transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProductThumb item={p} sizeClass="w-7 h-7" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 truncate">{p.displayName || p.name}</div>
                        <div className="text-[11px] font-mono font-light text-slate-900">
                          {p.id} • Tồn {p.stock ?? 0}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                      {formatVnd(p.price)}
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <div className="py-4 text-center text-xs font-light text-slate-900">Không tìm thấy hàng hóa.</div>
                )}
              </div>
            )}
          </div>

          {/* Multi-order Hold Tabs (Desktop/Tablet inline in header) */}
          <div className="hidden sm:flex items-center gap-1 shrink-0" data-tour="pos-hold">
            {invoices.map((inv) => {
              const active = inv.id === activeInvoice.id;
              const qtySum = (inv.cart || []).reduce((s, it) => s + it.qty, 0);
              return (
                <div
                  key={inv.id}
                  className={`h-8 rounded-lg border inline-flex items-center text-xs font-medium transition shrink-0 ${
                    active
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveInvoiceId(inv.id)}
                    className="h-full px-2.5 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{inv.label}</span>
                    {qtySum > 0 && (
                      <span className="px-1 py-0.5 rounded bg-[var(--fdl-primary)] text-white text-[11px] leading-none tabular-nums">
                        {qtySum}
                      </span>
                    )}
                  </button>
                  {invoices.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleCloseInvoiceTab(inv.id)}
                      aria-label={`Đóng ${inv.label}`}
                      className="pr-1.5 text-slate-500 hover:text-rose-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={handleAddInvoiceTab}
              className="h-8 px-2.5 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
              <span className="hidden sm:inline">Thêm đơn</span>
            </button>
          </div>
        </div>

        {/* Right: Fullscreen, Printer, Hóa đơn cũ, Quản lý */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            aria-label="Toàn màn hình"
            className="hidden sm:inline-flex h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 items-center justify-center"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <div ref={printerRef} className="relative">
            <button
              type="button"
              onClick={() => setPrinterOpen((v) => !v)}
              title="Trạng thái máy in"
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
              <span className="hidden md:inline font-mono">{paperSize}</span>
            </button>
            {printerOpen && (
              <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-2 text-xs">
                <div className="text-[11px] font-medium text-slate-900 px-1">Khổ giấy in bill</div>
                <div className="grid grid-cols-4 gap-1">
                  {['K58', 'K80', 'A5', 'A4'].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setPaperSize(sz);
                        try {
                          localStorage.setItem('fdl_pos_paper_size', sz);
                        } catch {}
                      }}
                      className={`h-7 rounded-md border text-[11px] font-semibold ${
                        paperSize === sz
                          ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!cart.length}
                  onClick={() => {
                    setPrinterOpen(false);
                    handlePrintProvisional();
                  }}
                  className="w-full h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-left font-medium text-slate-700 inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span>In phiếu tạm tính</span>
                </button>
                {onGoSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrinterOpen(false);
                      onGoSettings('payment');
                    }}
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-left font-medium text-slate-700"
                  >
                    Cài đặt VietQR &amp; Máy in
                  </button>
                )}
              </div>
            )}
          </div>

          {onGoOrders && (
            <button
              type="button"
              onClick={onGoOrders}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Hóa đơn cũ</span>
            </button>
          )}

          {onExitPos && (
            <button
              type="button"
              onClick={onExitPos}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Quản lý</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTourOpen(true)}
            title="Hướng dẫn nhanh POS"
            aria-label="Hướng dẫn nhanh POS"
            className="hidden lg:inline-flex h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[var(--fdl-primary-text)] items-center justify-center"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* MOBILE HOLD INVOICE TABS (< sm) */}
      <div className="sm:hidden border-b border-slate-200 bg-white px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {invoices.map((inv) => {
          const active = inv.id === activeInvoice.id;
          const qtySum = (inv.cart || []).reduce((s, it) => s + it.qty, 0);
          return (
            <div
              key={inv.id}
              className={`h-7 rounded-md border inline-flex items-center text-[11px] font-medium transition shrink-0 ${
                active
                  ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveInvoiceId(inv.id)}
                className="h-full px-2.5 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>{inv.label}</span>
                {qtySum > 0 && (
                  <span className="px-1 py-0.5 rounded bg-[var(--fdl-primary)] text-white text-[11px] leading-none tabular-nums">
                    {qtySum}
                  </span>
                )}
              </button>
              {invoices.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleCloseInvoiceTab(inv.id)}
                  aria-label={`Đóng ${inv.label}`}
                  className="pr-1.5 text-slate-500 hover:text-rose-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleAddInvoiceTab}
          className="h-7 px-2.5 rounded-md border border-dashed border-slate-300 bg-white text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3 h-3 text-[var(--fdl-primary)]" />
          <span>Thêm đơn</span>
        </button>
      </div>

      {/* MOBILE STEP SWITCHER (< lg) */}
      <div className="lg:hidden grid grid-cols-2 border-b border-slate-200 bg-slate-50/70 px-2 py-1.5 gap-1.5 shrink-0">
        {posMode === 'standard' ? (
          <>
            <button
              type="button"
              onClick={() => setMobileStep('main')}
              className={`h-8 rounded-lg text-xs font-semibold border transition ${
                mobileStep === 'main'
                  ? 'bg-white border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-700'
              }`}
            >
              1. Chọn {preset?.itemUnit || 'sản phẩm'}
            </button>
            <button
              type="button"
              onClick={() => setMobileStep('pay')}
              className={`h-8 rounded-lg text-xs font-semibold border transition ${
                mobileStep === 'pay'
                  ? 'bg-white border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-700'
              }`}
            >
              2. Đơn ({totalCartQty}) &amp; Thanh toán
            </button>
          </>
        ) : posMode === 'quick' ? (
          <>
            <button
              type="button"
              onClick={() => setMobileStep('main')}
              className={`h-8 rounded-lg text-xs font-semibold border transition ${
                mobileStep === 'main'
                  ? 'bg-white border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-700'
              }`}
            >
              1. Giỏ hàng ({totalCartQty})
            </button>
            <button
              type="button"
              onClick={() => setMobileStep('pay')}
              className={`h-8 rounded-lg text-xs font-semibold border transition ${
                mobileStep === 'pay'
                  ? 'bg-white border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-700'
              }`}
            >
              2. Thanh toán &amp; QR
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setMobileStep('main')}
              className={`h-8 rounded-lg text-xs font-semibold border transition ${
                mobileStep === 'main'
                  ? 'bg-white border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-700'
              }`}
            >
              1. Đơn ({totalCartQty}) &amp; Người nhận
            </button>
            <button
              type="button"
              onClick={() => setMobileStep('pay')}
              className={`h-8 rounded-lg text-xs font-semibold border transition ${
                mobileStep === 'pay'
                  ? 'bg-white border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                  : 'border-transparent text-slate-700'
              }`}
            >
              2. ĐVVC &amp; Tạo đơn
            </button>
          </>
        )}
      </div>

      {/* BODY BY MODE */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* MODE 1: BÁN NHANH */}
        {posMode === 'quick' && (
          <>
            <section
              className={`${
                mobileStep === 'main' ? 'flex' : 'hidden lg:flex'
              } flex-1 min-w-0 min-h-0 flex-col bg-white overflow-hidden`}
            >
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                  <span className="text-xs font-semibold text-slate-900">
                    {activeInvoice.label} — Quét &amp; Bán nhanh
                  </span>
                  <span className="text-[11px] font-light text-slate-900 font-mono">{draftOrderCode}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!cart.length}
                    onClick={handlePrintProvisional}
                    className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Tạm tính</span>
                  </button>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateActiveInvoice({ cart: [] })}
                      className="h-7 px-2 rounded-md text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Xóa giỏ
                    </button>
                  )}
                </div>
              </div>

              {renderCartLines(true)}

              <div className="lg:hidden border-t border-slate-200 p-3 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
                <div>
                  <div className="text-[11px] font-light text-slate-900">{totalCartQty} sản phẩm</div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(totals.total)}</div>
                </div>
                <button
                  type="button"
                  disabled={!cart.length}
                  onClick={() => setMobileStep('pay')}
                  className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Thanh toán</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            <aside
              className={`${
                mobileStep === 'pay' ? 'flex flex-1 lg:flex-none' : 'hidden lg:flex'
              } w-full lg:w-[400px] min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-hidden shrink-0`}
            >
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
                {renderCustomerInputs()}
                {renderPaymentPanelBody()}
                {renderDiscountAndTotals()}
              </div>
              <div className="p-3.5 border-t border-slate-200 bg-slate-50/60 space-y-2 shrink-0">
                {toast && (
                  <div className="border-l-2 border-amber-500 pl-3 py-1 text-[11px] text-slate-900">
                    {toast}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!cart.length || saving}
                  onClick={handleCheckout}
                  className="w-full h-10 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {cart.length > 0 ? `THANH TOÁN (F9) • ${formatVnd(totals.total)}` : 'Chọn hàng để thanh toán'}
                  </span>
                </button>
              </div>
            </aside>
          </>
        )}

        {/* MODE 2: BÁN THƯỜNG (Left: Product Grid, Right: Invoice Cart + Checkout) */}
        {posMode === 'standard' && (
          <>
            {/* Left: Category Strip + Product Grid */}
            <section
              className={`${
                mobileStep === 'main' ? 'flex' : 'hidden lg:flex'
              } flex-1 min-w-0 min-h-0 flex-col bg-white overflow-hidden`}
            >
              <div className="border-b border-slate-200 bg-white px-4 py-2 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
                  <FilterDropdown
                    label="Danh mục"
                    value={selectedCat}
                    onChange={setSelectedCat}
                    options={categories.map((c) => ({ value: c, label: c }))}
                  />
                  <div className="hidden xl:flex items-center gap-1">
                    {categories.slice(0, 6).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedCat(c)}
                        className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition border ${
                          selectedCat === c
                            ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] border-[var(--fdl-primary-border)] font-semibold'
                            : 'border-transparent text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      title="Hiển thị dạng lưới"
                      className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition ${
                        viewMode === 'grid' ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      title="Hiển thị dạng danh sách"
                      className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition ${
                        viewMode === 'list' ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-500 hover:text-slate-900'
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
                    <Plus className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
                    <span>Thêm nhanh</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 p-3.5 sm:p-4 overflow-y-auto" data-tour="pos-grid">
                <div
                  className={
                    viewMode === 'grid'
                      ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5'
                      : 'space-y-1.5'
                  }
                >
                  {filtered.map((p) => {
                    const inCart = cart.find((it) => it.id === p.id);
                    const label = p.displayName || p.name || 'SP';
                    const isCombo = Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished';
                    const avail = isCombo ? computeMaxAssemblableQty(p.recipe, products) : Number(p.stock ?? 0);

                    if (viewMode === 'list') {
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={!!p.isOutOfStock}
                          onClick={() => addToCart(p)}
                          className={`w-full text-left rounded-lg border bg-white px-3 py-2 flex items-center justify-between gap-3 transition ${
                            p.isOutOfStock
                              ? 'border-slate-200 opacity-50 cursor-not-allowed'
                              : inCart
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ProductThumb item={p} sizeClass="w-9 h-9" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">{label}</div>
                              <div className="text-[11px] font-light text-slate-900">
                                <span className="font-mono">{p.id}</span> • {isCombo ? `Ghép ${avail}` : `Còn ${avail}`}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {inCart && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--fdl-primary)] text-white text-[11px] font-semibold tabular-nums">
                                x{inCart.qty}
                              </span>
                            )}
                            <span className="text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums">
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
                        className={`text-left rounded-xl border p-2.5 flex flex-col justify-between gap-2 transition ${
                          p.isOutOfStock
                            ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                            : inCart
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] ring-1 ring-[var(--fdl-primary)]'
                            : 'border-slate-200 bg-white hover:border-[var(--fdl-primary-border)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <ProductThumb item={p} sizeClass="w-9 h-9" />
                          {p.isOutOfStock ? (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[11px] font-medium">
                              Hết
                            </span>
                          ) : inCart ? (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--fdl-primary)] text-white text-[11px] font-semibold tabular-nums">
                              x{inCart.qty}
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono font-light text-slate-900 truncate">{p.id}</span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-slate-900 line-clamp-2 leading-snug min-h-[32px]">
                          {label}
                        </div>
                        <div className="flex items-baseline justify-between gap-1 pt-1 border-t border-slate-100">
                          <span className="text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                            {formatVnd(p.price)}
                          </span>
                          <span
                            className={`text-[11px] tabular-nums ${
                              avail <= 5 ? 'text-amber-700 font-medium' : 'font-light text-slate-900'
                            }`}
                          >
                            {isCombo ? `Ghép ${avail}` : `Còn ${avail}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {filtered.length === 0 && (
                    <div className="col-span-full py-12 px-6 text-center rounded-xl border border-dashed border-slate-200 space-y-2">
                      <div className="text-xs font-semibold text-slate-900">Không tìm thấy sản phẩm phù hợp</div>
                      <button
                        type="button"
                        onClick={onGoInventory}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" /> Mở Kho hàng
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
                <div>
                  <div className="text-[11px] font-light text-slate-900">{totalCartQty} sản phẩm</div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(totals.total)}</div>
                </div>
                <button
                  type="button"
                  disabled={!cart.length}
                  onClick={() => setMobileStep('pay')}
                  className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Xem đơn &amp; Thanh toán</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            {/* Right: Invoice Cart + Checkout */}
            <aside
              className={`${
                mobileStep === 'pay' ? 'flex flex-1 lg:flex-none' : 'hidden lg:flex'
              } w-full lg:w-[430px] min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-hidden shrink-0`}
            >
              <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                  <span className="text-xs font-semibold text-slate-900 truncate">{activeInvoice.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700 tabular-nums">
                    {totalCartQty}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={!cart.length}
                    onClick={handlePrintProvisional}
                    className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Tạm tính</span>
                  </button>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateActiveInvoice({ cart: [] })}
                      className="h-7 w-7 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                      title="Xóa giỏ hàng"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {renderCartLines(false)}

              <div className="border-t border-slate-200 p-3 space-y-2.5 bg-slate-50/40 shrink-0 max-h-[54%] overflow-y-auto">
                {renderCustomerInputs()}
                {renderPaymentPanelBody()}
                {renderDiscountAndTotals(true)}
                {toast && (
                  <div className="border-l-2 border-amber-500 pl-3 py-1 text-[11px] text-slate-900">
                    {toast}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!cart.length || saving}
                  onClick={handleCheckout}
                  className="w-full h-9 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {cart.length > 0 ? `THANH TOÁN (F9) • ${formatVnd(totals.total)}` : 'Chọn hàng để thanh toán'}
                  </span>
                </button>
              </div>
            </aside>
          </>
        )}

        {/* MODE 3: BÁN GIAO HÀNG (Manual local delivery ONLY — ZERO carrier APIs) */}
        {posMode === 'delivery' && (
          <>
            {/* Left: Cart lines */}
            <section
              className={`${
                mobileStep === 'main' ? 'flex' : 'hidden lg:flex'
              } flex-1 min-w-0 min-h-0 flex-col bg-white overflow-hidden`}
            >
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                  <span className="text-xs font-semibold text-slate-900">
                    {activeInvoice.label} — Giao hàng nội địa
                  </span>
                  <span className="text-[11px] font-mono font-light text-slate-900">{draftOrderCode}</span>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateActiveInvoice({ cart: [] })}
                    className="h-7 px-2 rounded-md text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Xóa giỏ
                  </button>
                )}
              </div>

              {renderCartLines(true)}

              <div className="p-3 border-t border-slate-100 bg-slate-50/40 shrink-0">
                {renderDiscountAndTotals(true)}
              </div>
            </section>

            {/* Middle: Recipient & COD Details */}
            <section
              className={`${
                mobileStep === 'main' ? 'flex' : 'hidden lg:flex'
              } w-full lg:w-72 min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-y-auto p-3.5 space-y-3 shrink-0`}
            >
              <div className="text-xs font-semibold text-slate-900">Thông tin người nhận</div>

              <div className="space-y-2.5">
                {renderCustomerInputs()}
                <div>
                  <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Địa chỉ giao hàng *</label>
                  <textarea
                    rows={2}
                    value={shippingAddress}
                    onChange={(e) => updateActiveInvoice({ shippingAddress: e.target.value })}
                    placeholder="Số nhà, đường, phường/xã, quận/huyện..."
                    className="w-full p-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Phí ship thu khách (đ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatDigits(surcharge)}
                    onChange={(e) => updateActiveInvoice({ surcharge: Number(parseDigits(e.target.value)) || 0 })}
                    placeholder="0"
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 text-right font-semibold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                    <span className="text-xs font-medium text-slate-900">Thu hộ tiền (COD)</span>
                    <input
                      type="checkbox"
                      checked={isCod}
                      onChange={(e) => updateActiveInvoice({ isCod: e.target.checked })}
                      className="w-4 h-4 accent-[var(--fdl-primary)] rounded"
                    />
                  </label>
                  {isCod ? (
                    <div>
                      <label className="block text-[11px] font-light text-slate-900 mb-0.5">Số tiền thu hộ (COD)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={codAmountInput !== '' ? formatDigits(codAmountInput) : formatDigits(totals.total)}
                        onChange={(e) => updateActiveInvoice({ codAmountInput: parseDigits(e.target.value) })}
                        className="w-full h-8 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-xs text-right font-bold text-[var(--fdl-primary-text)] tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-light text-slate-900">Thanh toán trước qua</span>
                      <SaasSelect
                        value={paymentMethod === 'cod' ? 'cash' : paymentMethod}
                        onChange={(val) => updateActiveInvoice({ paymentMethod: val })}
                        accentColor="var(--fdl-primary, #059669)"
                        options={PAYMENT_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:hidden pt-2">
                <button
                  type="button"
                  disabled={!cart.length}
                  onClick={() => setMobileStep('pay')}
                  className="w-full h-9 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <span>Chọn ĐVVC &amp; Tạo đơn</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            {/* Right: Manual Carrier & Create Order */}
            <aside
              className={`${
                mobileStep === 'pay' ? 'flex flex-1 lg:flex-none' : 'hidden lg:flex'
              } w-full lg:w-72 min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-hidden shrink-0`}
            >
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5">
                <div className="text-xs font-semibold text-slate-900">Đơn vị giao hàng (Thủ công)</div>

                <div className="grid grid-cols-2 gap-1.5">
                  {MANUAL_DELIVERY_CARRIERS.map((c) => {
                    const active = carrier === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateActiveInvoice({ carrier: c })}
                        className={`h-8 px-2 rounded-lg border text-xs font-medium truncate transition ${
                          active
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-900 mb-0.5">
                    Mã vận đơn (nếu có)
                  </label>
                  <input
                    type="text"
                    value={trackingCode}
                    onChange={(e) => updateActiveInvoice({ trackingCode: e.target.value })}
                    placeholder="Nhập tay mã vận đơn..."
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Kênh bán</label>
                  <SaasSelect
                    value={channel}
                    onChange={(val) => updateActiveInvoice({ channel: val })}
                    accentColor="var(--fdl-primary, #059669)"
                    options={ECOM_CHANNELS.map((ch) => ({ value: ch, label: ch }))}
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-900 font-light">
                    <span>Trạng thái giao</span>
                    <span className="font-medium text-slate-900">Chờ giao (Mới)</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-light">
                    <span>Tổng đơn hàng</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(totals.total)}</span>
                  </div>
                  <div className="flex justify-between text-slate-900">
                    <span>Thu hộ (COD)</span>
                    <span className="font-bold text-emerald-700 tabular-nums">{formatVnd(effectiveCodAmount)}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 border-t border-slate-200 bg-slate-50/60 space-y-2 shrink-0">
                {toast && (
                  <div className="border-l-2 border-amber-500 pl-3 py-1 text-[11px] text-slate-900">
                    {toast}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!cart.length || saving}
                  onClick={handleCheckout}
                  className="w-full h-10 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Truck className="w-4 h-4 shrink-0" />
                  <span>{saving ? 'Đang tạo đơn...' : 'TẠO ĐƠN & THANH TOÁN (F9)'}</span>
                </button>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* BOTTOM MODE SWITCHER BAR (h-11) */}
      <footer
        data-tour="pos-modes"
        className="h-11 border-t border-slate-200 bg-white px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0"
      >
        <div className="flex items-center gap-1.5">
          {[
            { id: 'quick', label: 'Bán nhanh', icon: Zap },
            { id: 'standard', label: 'Bán thường', icon: LayoutGrid },
            { id: 'delivery', label: 'Bán giao hàng', icon: Truck },
          ].map((m) => {
            const Icon = m.icon;
            const active = posMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setPosMode(m.id)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                  active
                    ? 'bg-[var(--fdl-primary)] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-3 text-[11px] font-light text-slate-900">
          {activeShift ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Ca mở: {activeShift.id}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-slate-900 font-light">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
              <span>Chưa mở ca</span>
            </span>
          )}
          <span className="text-slate-300">|</span>
          <span>F3 Tìm hàng • F9 Thanh toán</span>
        </div>
      </footer>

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
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu &amp; Thêm vào đơn
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-medium text-slate-900 mb-1">Tên {preset?.itemUnit || 'sản phẩm'} *</label>
          <input
            type="text"
            required
            value={qaName}
            onChange={(e) => setQaName(e.target.value)}
            placeholder={preset?.itemPlaceholder || 'Nhập tên sản phẩm'}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-900 mb-1">Danh mục</label>
          <input
            type="text"
            value={qaCat}
            onChange={(e) => setQaCat(e.target.value)}
            placeholder={categories.filter((c) => c !== 'Tất cả')[0] || 'Danh mục'}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-900 mb-1">Giá bán (đ) *</label>
            <input
              type="number"
              required
              min="0"
              value={qaPrice}
              onChange={(e) => setQaPrice(e.target.value)}
              placeholder="25000"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-900 mb-1">Tồn kho</label>
            <input
              type="number"
              value={qaStock}
              onChange={(e) => setQaStock(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-900 mb-1">Hình ảnh (tùy chọn)</label>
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
        title={variantModalProd ? variantModalProd.displayName || variantModalProd.name : ''}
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
              className="w-full p-3 rounded-xl border border-slate-200 hover:border-[var(--fdl-primary-border)] hover:bg-[var(--fdl-primary-soft)] flex items-center justify-between text-xs font-semibold text-slate-900"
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
                className="w-full p-3 rounded-xl border border-slate-200 hover:border-[var(--fdl-primary-border)] hover:bg-[var(--fdl-primary-soft)] flex items-center justify-between text-xs font-semibold text-slate-900"
              >
                <span>{v.name}</span>
                <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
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

      <SpotlightTour open={tourOpen} steps={posTourSteps} onFinish={closePosTour} onSkip={closePosTour} />
    </div>
  );
}
