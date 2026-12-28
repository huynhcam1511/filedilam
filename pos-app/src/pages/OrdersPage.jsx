import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, HelpCircle, MoreVertical, Package, Plus, Printer, RotateCcw, Search, Truck, Wallet, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import ReceiptModal from '../components/ReceiptModal';
import AddressPicker2Level, { composeFullAddress } from '../components/AddressPicker2Level';
import { isDateLocked, loadSecurityConfig, normalizeDateToYmd } from '../services/auditLog';
import { SHIPPING_STATUSES, getCodStatusInfo } from '../services/industryPresets';

const INTERNAL_DEFAULT_CHANNELS = [
  'Tại quán (POS)',
  'Mang đi',
  'Giao tận nơi',
  'Đặt lịch',
  'Online',
  'Khách sỉ / Đại lý',
];

const INTERNAL_DELIVERY_METHODS = [
  'Nội bộ (Tự giao)',
  'Giao tận nơi',
  'Khách tự nhận',
  'Chành xe / Ký gửi',
  'Khác',
];

function formatLockYmdToDmy(ymd) {
  const norm = normalizeDateToYmd(ymd);
  if (!norm) return '';
  return `${norm.slice(8, 10)}/${norm.slice(5, 7)}/${norm.slice(0, 4)}`;
}

function resolveOrderDocType(order) {
  if (!order) return 'sales_receipt';
  if (order.isProvisional) return 'provisional';
  if (
    order.status === 'refunded' ||
    order.shippingStatus === 'returned' ||
    order.shippingStatus === 'cancelled' ||
    order.isReturn
  ) {
    return 'return';
  }
  if (
    order.orderMode === 'delivery' ||
    order.channel ||
    order.carrier ||
    order.trackingCode ||
    order.shippingAddress
  ) {
    return 'delivery';
  }
  return 'sales_receipt';
}
import { batchConfirmOrdersCod, confirmOrderCodReceived, updateOrderDetails, updateOrderShippingStatus } from '../services/posStore';
import { computeStockDeductions, getTodayKey } from '../services/quota';

const STATUS_BADGE_MAP = {
  new: 'bg-slate-100 text-slate-700',
  shipping: 'bg-sky-50 text-sky-700',
  completed: 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]',
  returned: 'bg-amber-50 text-amber-800',
  cancelled: 'bg-rose-50 text-rose-700',
};

const COD_BADGE_MAP = {
  none: 'bg-slate-50 text-slate-400',
  pending: 'bg-sky-50 text-sky-700',
  overdue: 'bg-amber-100 text-amber-800',
  received: 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]',
  failed: 'bg-rose-50 text-rose-700',
};

export default function OrdersPage({
  user = null,
  orders,
  products = [],
  partners = [],
  catalogs = null,
  workspace = null,
  shopBrand = null,
  securityConfig = null,
  cashbook = [],
  wsId = '',
  branchId = '',
  isDemoMode = false,
  preset = null,
  isLoading,
  initialFilterPreset = 'all',
  onNavigateTab,
  onPrintOrder,
  onLocalOrderAdd,
  onLocalOrderPatch,
  onLocalCashbookAdd,
  onLocalProductPatch,
  onOpenTour,
}) {
  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );
  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [shippingFilter, setShippingFilter] = useState(() => (initialFilterPreset === 'returns' ? 'returned' : 'ALL'));
  const [codFilter, setCodFilter] = useState(() => (initialFilterPreset === 'cod' ? 'pending' : 'ALL'));
  const [specialFilter, setSpecialFilter] = useState(() =>
    initialFilterPreset === 'debt' || initialFilterPreset === 'pending' ? initialFilterPreset : 'ALL'
  );

  useEffect(() => {
    if (initialFilterPreset === 'cod') {
      setCodFilter('pending');
      setShippingFilter('ALL');
      setMethodFilter('ALL');
      setSpecialFilter('ALL');
    } else if (initialFilterPreset === 'returns') {
      setShippingFilter('returned');
      setCodFilter('ALL');
      setMethodFilter('ALL');
      setSpecialFilter('ALL');
    } else if (initialFilterPreset === 'debt') {
      setSpecialFilter('debt');
      setCodFilter('ALL');
      setShippingFilter('ALL');
      setMethodFilter('ALL');
    } else if (initialFilterPreset === 'pending') {
      setSpecialFilter('pending');
      setCodFilter('ALL');
      setShippingFilter('ALL');
      setMethodFilter('ALL');
    } else {
      setCodFilter('ALL');
      setShippingFilter('ALL');
      setSpecialFilter('ALL');
    }
  }, [initialFilterPreset]);
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [busyOrderId, setBusyOrderId] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [toastTone, setToastTone] = useState('ok');
  const [printOrderModal, setPrintOrderModal] = useState(null);
  const [confirmReturnOrder, setConfirmReturnOrder] = useState(null);
  const [confirmCodOrder, setConfirmCodOrder] = useState(null);

  const internalChannels = useMemo(
    () =>
      Array.isArray(catalogs?.salesChannels) && catalogs.salesChannels.length > 0
        ? catalogs.salesChannels
        : INTERNAL_DEFAULT_CHANNELS,
    [catalogs]
  );

  // Order Detail & Edit Drawer
  const [detailOrder, setDetailOrder] = useState(null);
  const [detailDraft, setDetailDraft] = useState({});
  const [savingDetail, setSavingDetail] = useState(false);

  // Batch COD Reconciliation Drawer
  const [codDrawerOpen, setCodDrawerOpen] = useState(false);
  const [selectedCodIds, setSelectedCodIds] = useState([]);
  const [codChannelFilter, setCodChannelFilter] = useState('ALL');
  const [codAccountLabel, setCodAccountLabel] = useState(() => {
    const defAcc = (catalogs?.paymentAccounts || []).find((a) => a.isDefault) || (catalogs?.paymentAccounts || [])[0];
    return defAcc?.label || 'Tài khoản VietQR chính';
  });
  const [batchBusy, setBatchBusy] = useState(false);

  // Quick-Create Online Order Drawer
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [cChannel, setCChannel] = useState(() => internalChannels[0] || 'Giao tận nơi');
  const [cCarrier, setCCarrier] = useState('Nội bộ (Tự giao)');
  const [cTracking, setCTracking] = useState('');
  const [cPlatformId, setCPlatformId] = useState('');
  const [cCustName, setCCustName] = useState('');
  const [cCustPhone, setCCustPhone] = useState('');
  const [cProvince, setCProvince] = useState('');
  const [cWard, setCWard] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cProdId, setCProdId] = useState('');
  const [cQty, setCQty] = useState('1');
  const [cCart, setCCart] = useState([]);
  const [cPayMethod, setCPayMethod] = useState('cod');
  const [cShippingStatus, setCShippingStatus] = useState('new');
  const [cDiscount, setCDiscount] = useState('');
  const [cSurcharge, setCSurcharge] = useState('');
  const [cPlatformFee, setCPlatformFee] = useState('');
  const [cExpectedCod, setCExpectedCod] = useState(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  });
  const [cNote, setCNote] = useState('');

  const showShipping = Boolean(preset?.enableShipping);
  const showChannel = Boolean(preset?.enableChannel);
  const todayKey = getTodayKey();

  const formatDateVN = (val) => {
    const s = String(val || '').trim();
    if (!s) return '';
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[3].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[1]}`;
    return s;
  };
  const toIsoDate = (val) => {
    const s = String(val || '').trim();
    const vn = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (vn) return `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`;
    return s;
  };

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
      <ArrowUp className="w-3 h-3 text-[var(--fdl-primary)]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[var(--fdl-primary)]" />
    );
  };

  const showToast = (msg, tone = 'ok') => {
    setToastTone(tone);
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const openPrintReceipt = (order, explicitDocType = '') => {
    if (!order) return;
    const docType = explicitDocType || resolveOrderDocType(order);
    setPrintOrderModal({ order, docType });
  };

  const handleStatusChange = async (order, nextStatus) => {
    if (!order || busyOrderId) return;
    setOpenMenuId(null);
    if (isDateLocked(order.date || order.dateStr || order.createdAt, resolvedSecurityConfig)) {
      showToast(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      return;
    }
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
          partner: order.customerName || order.customerPhone || 'Giao tận nơi / COD',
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

  const pendingCodOrders = useMemo(() => {
    return (orders || []).filter((o) => {
      const info = getCodStatusInfo(o, todayKey);
      return info.code === 'pending' || info.code === 'overdue';
    });
  }, [orders, todayKey]);

  const paymentAccounts = useMemo(
    () =>
      Array.isArray(catalogs?.paymentAccounts) && catalogs.paymentAccounts.length
        ? catalogs.paymentAccounts
        : [{ id: 'bank', label: 'Tài khoản VietQR chính' }, { id: 'cash', label: 'Tiền mặt tại két' }],
    [catalogs]
  );

  const openDetailDrawer = (o) => {
    setOpenMenuId(null);
    setDetailOrder(o);
    setDetailDraft({
      customerName: o.customerName || '',
      customerPhone: o.customerPhone || '',
      shippingProvince: o.shippingProvince || '',
      shippingWard: o.shippingWard || '',
      shippingAddressDetail: o.shippingAddressDetail ?? (o.shippingProvince || o.shippingWard ? '' : (o.shippingAddress || '')),
      shippingAddress: o.shippingAddress || '',
      channel: o.channel || internalChannels[0] || 'Tại quán (POS)',
      platformOrderId: o.platformOrderId || '',
      carrier: o.carrier || '',
      trackingCode: o.trackingCode || '',
      expectedCodDate: formatDateVN(o.expectedCodDate || ''),
      platformFee: String(Number(o.platformFee || 0) || ''),
      note: o.note || '',
    });
  };

  const handleSaveDetail = async (e) => {
    e.preventDefault();
    if (!detailOrder || savingDetail) return;
    if (isDateLocked(detailOrder.date || detailOrder.dateStr || detailOrder.createdAt, resolvedSecurityConfig)) {
      showToast(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      return;
    }
    setSavingDetail(true);
    const patch = {
      customerName: detailDraft.customerName.trim(),
      customerPhone: detailDraft.customerPhone.trim(),
      shippingProvince: detailDraft.shippingProvince || '',
      shippingWard: detailDraft.shippingWard || '',
      shippingAddressDetail: (detailDraft.shippingAddressDetail || '').trim(),
      shippingAddress: composeFullAddress(
        detailDraft.shippingAddressDetail,
        detailDraft.shippingWard,
        detailDraft.shippingProvince
      ) || detailDraft.shippingAddress.trim(),
      channel: detailDraft.channel,
      platformOrderId: detailDraft.platformOrderId.trim(),
      carrier: detailDraft.carrier,
      trackingCode: detailDraft.trackingCode.trim(),
      expectedCodDate: toIsoDate(detailDraft.expectedCodDate),
      platformFee: Number(String(detailDraft.platformFee || '').replace(/[^\d]/g, '')) || 0,
      note: detailDraft.note.trim(),
    };
    try {
      if (!isDemoMode && wsId) {
        await updateOrderDetails(wsId, detailOrder.id, patch);
      }
      onLocalOrderPatch?.(detailOrder.id, patch);
      setDetailOrder((prev) => (prev ? { ...prev, ...patch } : null));
      showToast(`Đã cập nhật chi tiết đơn ${detailOrder.id}.`);
      setDetailOrder(null);
    } catch (err) {
      showToast('Lỗi cập nhật đơn: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setSavingDetail(false);
    }
  };

  const openBatchCodDrawer = () => {
    const eligibleIds = selectedCodIds.length
      ? selectedCodIds
      : pendingCodOrders.map((o) => o.id);
    setSelectedCodIds(eligibleIds);
    setCodDrawerOpen(true);
  };

  const handleBatchConfirmCod = async () => {
    const targets = pendingCodOrders.filter((o) => selectedCodIds.includes(o.id));
    if (!targets.length || batchBusy) return;
    setBatchBusy(true);
    try {
      let grossTotal = 0;
      let totalFees = 0;
      const channels = new Set();
      targets.forEach((o) => {
        grossTotal += Number(o.total || 0);
        totalFees += Number(o.platformFee || 0);
        if (o.channel) channels.add(o.channel);
      });
      const netAmount = Math.max(0, grossTotal - totalFees);
      if (!isDemoMode && wsId) {
        await batchConfirmOrdersCod(wsId, targets, codAccountLabel);
      }
      targets.forEach((o) => {
        onLocalOrderPatch?.(o.id, {
          codStatus: 'received',
          shippingStatus:
            o.shippingStatus === 'returned' || o.shippingStatus === 'cancelled'
              ? o.shippingStatus
              : 'completed',
        });
      });
      if (netAmount > 0 && typeof onLocalCashbookAdd === 'function') {
        const todayIso = getTodayKey();
        onLocalCashbookAdd({
          id: `TXN-${Date.now().toString().slice(-6)}`,
          type: 'in',
          category: 'T01 - Nhận COD',
          accountLabel: codAccountLabel,
          title: `Đối soát COD ${targets.length} đơn (${Array.from(channels).join(', ') || 'Nội bộ'})`,
          partner: Array.from(channels).join(' / ') || 'Giao tận nơi / COD',
          amount: netAmount,
          date: todayIso,
          dateStr: formatDateVN(todayIso),
        });
      }
      setSelectedCodIds([]);
      setCodDrawerOpen(false);
      showToast(`Đã đối soát ${targets.length} đơn COD (+${formatVnd(netAmount)} vào Sổ Thu–Chi).`);
    } catch (err) {
      showToast('Lỗi đối soát COD: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setBatchBusy(false);
    }
  };

  const sellableProducts = useMemo(
    () => (products || []).filter((p) => !p.isMaterial && !p.isSemiFinished && !String(p.id || '').startsWith('MAT-') && !String(p.id || '').startsWith('SEM-')),
    [products]
  );

  const openQuickCreateDrawer = () => {
    const first = sellableProducts[0];
    setCProdId(first?.id || '');
    setCQty('1');
    const defChannel = internalChannels.find((c) => /giao|online/i.test(c)) || internalChannels[0] || 'Giao tận nơi';
    setCChannel(defChannel);
    setCCarrier('Nội bộ (Tự giao)');
    const firstPrice = Number(first?.price) || 0;
    setCCart(first ? [{ id: first.id, name: first.displayName || first.name, price: firstPrice, qty: 1 }] : []);
    setCPlatformFee('');
    setCShippingStatus('new');
    setCDiscount('');
    setCSurcharge('');
    setCTracking('');
    setCPlatformId('');
    setCCustName('');
    setCCustPhone('');
    setCProvince('');
    setCWard('');
    setCAddress('');
    setCNote('');
    setCreateDrawerOpen(true);
  };

  const recalcQuickCartFee = () => {};

  const handleAddQuickItem = () => {
    const prod = sellableProducts.find((p) => p.id === cProdId);
    if (!prod) return;
    const qtyNum = Math.max(1, Number(cQty) || 1);
    const unitPrice = cChannel === 'Khách sỉ / Đại lý' && Number(prod.wholesalePrice) > 0 ? Number(prod.wholesalePrice) : Number(prod.price) || 0;
    setCCart((prev) => {
      const idx = prev.findIndex((x) => x.id === prod.id);
      const next = idx >= 0
        ? prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + qtyNum } : x))
        : [...prev, { id: prod.id, name: prod.displayName || prod.name, price: unitPrice, qty: qtyNum }];
      recalcQuickCartFee(next, cChannel);
      return next;
    });
    setCQty('1');
  };

  const handleQuickCreateSubmit = async (e) => {
    e.preventDefault();
    const nowCheck = new Date();
    const checkDateIso = nowCheck.toISOString().slice(0, 10);
    if (isDateLocked(checkDateIso, resolvedSecurityConfig)) {
      showToast(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      return;
    }
    let orderItems = cCart;
    if (orderItems.length === 0) {
      const prod = sellableProducts.find((p) => p.id === cProdId) || sellableProducts[0];
      if (!prod) return;
      const qtyNum = Math.max(1, Number(cQty) || 1);
      const unitPrice = cChannel === 'Khách sỉ / Đại lý' && Number(prod.wholesalePrice) > 0 ? Number(prod.wholesalePrice) : Number(prod.price) || 0;
      orderItems = [{ id: prod.id, name: prod.displayName || prod.name, price: unitPrice, qty: qtyNum }];
    }
    const subtotal = orderItems.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
    const discountNum = Math.min(subtotal, Number(String(cDiscount || '').replace(/[^\d]/g, '')) || 0);
    const surchargeNum = Number(String(cSurcharge || '').replace(/[^\d]/g, '')) || 0;
    const total = Math.max(0, subtotal - discountNum + surchargeNum);
    const feeNum = Number(String(cPlatformFee || '').replace(/[^\d]/g, '')) || 0;
    const now = new Date();
    const dateIso = now.toISOString().slice(0, 10);
    const dateStr = formatDateVN(dateIso);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const orderId = `DH-${Date.now().toString().slice(-6)}`;
    const matchedPartner = (partners || []).find(
      (p) =>
        p.kind !== 'supplier' &&
        ((cCustPhone.trim() && p.phone === cCustPhone.trim()) ||
          (cCustName.trim() && String(p.name || '').toLowerCase() === cCustName.trim().toLowerCase()))
    );
    const resolvedDebt = cPayMethod === 'debt' ? total : 0;
    const newOrder = {
      id: orderId,
      orderMode: 'delivery',
      date: dateIso,
      dateStr,
      timeStr,
      channel: cChannel,
      carrier: cCarrier,
      trackingCode: cTracking.trim(),
      platformOrderId: cPlatformId.trim(),
      shippingProvince: cProvince,
      shippingWard: cWard,
      shippingAddressDetail: cAddress.trim(),
      shippingAddress: composeFullAddress(cAddress, cWard, cProvince),
      shippingStatus: cShippingStatus || 'new',
      paymentMethod: cPayMethod,
      status: resolvedDebt > 0 ? 'unpaid' : 'paid',
      debtAmount: resolvedDebt,
      codAmount: cPayMethod === 'cod' ? total : 0,
      codStatus: cPayMethod === 'cod' ? 'pending' : 'none',
      expectedCodDate: cPayMethod === 'cod' ? toIsoDate(cExpectedCod) : '',
      platformFee: feeNum,
      customerId: matchedPartner?.id || '',
      customerName: cCustName.trim() || 'Khách online',
      customerPhone: cCustPhone.trim(),
      branchId: branchId || '',
      cashierId: user?.uid || '',
      cashierName: user?.displayName || '',
      note: cNote.trim(),
      items: orderItems,
      subtotal,
      discount: discountNum,
      surcharge: surchargeNum,
      total,
    };
    if (!isDemoMode && wsId) {
      await setDoc(doc(db, 'webapp_workspaces', wsId, 'orders', orderId), {
        ...newOrder,
        createdAt: serverTimestamp(),
      });
      if (resolvedDebt > 0) {
        const debtId = `DEB-${Date.now().toString().slice(-6)}`;
        const debtEntry = {
          id: debtId,
          type: 'debt',
          debtType: 'customer',
          title: `Ghi nợ đơn ${orderId}`,
          partnerId: matchedPartner?.id || '',
          partner: newOrder.customerName,
          phone: newOrder.customerPhone,
          refOrderId: orderId,
          orderId,
          branchId: branchId || '',
          amount: resolvedDebt,
          date: dateIso,
          dateStr,
        };
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', debtId), {
          ...debtEntry,
          createdAt: serverTimestamp(),
        }).catch(() => {});
        onLocalCashbookAdd?.(debtEntry);
      }
    } else if (resolvedDebt > 0 && typeof onLocalCashbookAdd === 'function') {
      onLocalCashbookAdd({
        id: `DEB-${Date.now().toString().slice(-6)}`,
        type: 'debt',
        debtType: 'customer',
        title: `Ghi nợ đơn ${orderId}`,
        partnerId: matchedPartner?.id || '',
        partner: newOrder.customerName,
        phone: newOrder.customerPhone,
        refOrderId: orderId,
        orderId,
        branchId: branchId || '',
        amount: resolvedDebt,
        date: dateIso,
        dateStr,
      });
    }
    if (typeof onLocalProductPatch === 'function') {
      const byId = Object.fromEntries((products || []).map((p) => [p.id, p]));
      const deductions = computeStockDeductions(newOrder.items, byId);
      Object.entries(deductions).forEach(([targetId, subQty]) => {
        const target = byId[targetId];
        if (target) {
          onLocalProductPatch(targetId, {
            stock: Math.max(0, Math.round((Number(target.stock || 0) - subQty) * 10000) / 10000),
          });
        }
      });
    }
    onLocalOrderAdd?.(newOrder);
    setCreateDrawerOpen(false);
    showToast(`Đã tạo đơn ${orderId} (${cChannel}).`);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (orders || []).filter((o) => {
      const matchMethod = methodFilter === 'ALL' || o.paymentMethod === methodFilter;
      const matchChannel = channelFilter === 'ALL' || (o.channel || 'Tại quầy') === channelFilter;
      const st = o.shippingStatus || 'completed';
      const matchShipping = shippingFilter === 'ALL' || st === shippingFilter;
      const codInfo = getCodStatusInfo(o, todayKey);
      const matchCod = codFilter === 'ALL' || codInfo.code === codFilter;
      const isDebtOrder =
        o.status !== 'refunded' &&
        o.status !== 'paid' &&
        (Number(o.debtAmount) > 0 || o.status === 'unpaid' || o.paymentMethod === 'debt');
      const isPendingOrder =
        o.status !== 'refunded' &&
        (o.shippingStatus === 'new' || o.shippingStatus === 'shipping' || o.codStatus === 'pending');
      const matchSpecial =
        specialFilter === 'ALL' ||
        (specialFilter === 'debt' && isDebtOrder) ||
        (specialFilter === 'pending' && isPendingOrder);
      const matchQ =
        !q ||
        (o.id || '').toLowerCase().includes(q) ||
        (o.trackingCode || '').toLowerCase().includes(q) ||
        (o.platformOrderId || '').toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => (it.name || '').toLowerCase().includes(q));
      return matchMethod && matchChannel && matchShipping && matchCod && matchSpecial && matchQ;
    });

    if (!sortCol) return list;
    return [...list].sort((a, b) => {
      const numericCols = ['total', 'platformFee'];
      const va = numericCols.includes(sortCol) ? Number(a[sortCol] || 0) : String(a[sortCol] || '');
      const vb = numericCols.includes(sortCol) ? Number(b[sortCol] || 0) : String(b[sortCol] || '');
      const cmp = typeof va === 'number' ? va - vb : va.localeCompare(vb, 'vi');
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [orders, query, methodFilter, channelFilter, shippingFilter, codFilter, specialFilter, todayKey, sortCol, sortDir]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {toastMsg && (
        <div
          className={`text-white text-xs font-medium px-4 py-2 text-center shrink-0 ${
            toastTone === 'err' ? 'bg-rose-600' : 'bg-[var(--fdl-primary)]'
          }`}
        >
          {toastMsg}
        </div>
      )}

      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã đơn, khách, SĐT..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <FilterDropdown
            label="Xử lý"
            value={specialFilter}
            onChange={setSpecialFilter}
            options={[
              { value: 'ALL', label: 'Tất cả đơn' },
              { value: 'debt', label: 'Công nợ cần thu' },
              { value: 'pending', label: 'Đơn chờ xử lý' },
            ]}
          />

          <FilterDropdown
            label="Phương thức"
            value={methodFilter}
            onChange={setMethodFilter}
            options={[
              { value: 'ALL', label: 'Tất cả phương thức' },
              { value: 'cash', label: 'Tiền mặt' },
              { value: 'vietqr', label: 'VietQR' },
              { value: 'card', label: 'Thẻ' },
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
                ...internalChannels.map((ch) => ({ value: ch, label: ch })),
              ]}
            />
          )}

          {showShipping && (
            <>
              <FilterDropdown
                label="Trạng thái"
                value={shippingFilter}
                onChange={setShippingFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  ...SHIPPING_STATUSES.map((s) => ({ value: s.id, label: s.label })),
                ]}
              />
              <FilterDropdown
                label="Đối soát COD"
                value={codFilter}
                onChange={setCodFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả COD' },
                  { value: 'pending', label: 'COD chờ về' },
                  { value: 'overdue', label: 'COD quá hạn' },
                  { value: 'received', label: 'Đã nhận COD' },
                  { value: 'failed', label: 'Giao thất bại' },
                ]}
              />
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-light text-slate-900 tabular-nums hidden sm:inline">
            {filtered.length} đơn
          </span>
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour('orders')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {showShipping && (
            <>
              <button
                type="button"
                onClick={openBatchCodDrawer}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <Wallet className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  Đối soát COD{selectedCodIds.length > 0 ? ` (${selectedCodIds.length})` : pendingCodOrders.length > 0 ? ` (${pendingCodOrders.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={openQuickCreateDrawer}
                className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Tạo đơn nhanh
              </button>
            </>
          )}
        </div>
      </header>

      {showShipping && (
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0">
          <div className="px-5 py-3">
            <p className="text-[11px] font-light text-slate-900">Tổng đơn hiển thị</p>
            <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{filtered.length} đơn</p>
          </div>
          <div className="px-5 py-3">
            <p className="text-[11px] font-light text-slate-900">Đang giao hàng</p>
            <p className="text-base font-bold font-heading text-sky-700 tabular-nums mt-0.5">{ecomSummary.shippingCount} đơn</p>
          </div>
          <div className="px-5 py-3">
            <p className="text-[11px] font-light text-slate-900">Tiền COD chờ về</p>
            <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">{formatVnd(ecomSummary.pendingCodAmount)}</p>
          </div>
          <div className="px-5 py-3">
            <p className="text-[11px] font-light text-slate-900">COD quá hạn đối soát</p>
            <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${ecomSummary.overdueCodCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
              {ecomSummary.overdueCodCount} đơn
            </p>
          </div>
        </div>
      )}

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              {showShipping && (
                <th className="sticky top-0 z-20 bg-white pl-4 pr-1 py-2 border-b border-slate-200 w-8">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả COD"
                    checked={pendingCodOrders.length > 0 && pendingCodOrders.every((o) => selectedCodIds.includes(o.id))}
                    onChange={(e) => setSelectedCodIds(e.target.checked ? pendingCodOrders.map((o) => o.id) : [])}
                    className="w-3.5 h-3.5 accent-[var(--fdl-primary)] rounded"
                  />
                </th>
              )}
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">
                <button type="button" onClick={() => toggleSort('id')} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{preset?.id === 'ecom' ? 'Mã đơn' : 'Mã phiếu'}</span>
                  {renderSortIcon('id')}
                </button>
              </th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">
                <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{preset?.id === 'ecom' ? 'Ngày đơn' : 'Thời gian'}</span>
                  {renderSortIcon('date')}
                </button>
              </th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">Khách hàng</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">{preset?.id === 'ecom' ? 'Sản phẩm' : 'Mặt hàng'}</th>
              {(showChannel || showShipping) && (
                <>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">
                    <button type="button" onClick={() => toggleSort('channel')} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <span>Kênh bán</span>
                      {renderSortIcon('channel')}
                    </button>
                  </th>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">Hình thức giao</th>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">
                    <button type="button" onClick={() => toggleSort('shippingStatus')} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <span>Trạng thái giao</span>
                      {renderSortIcon('shippingStatus')}
                    </button>
                  </th>
                  <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">Đối soát COD</th>
                </>
              )}
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">{preset?.id === 'ecom' ? 'Thanh toán' : 'Phương thức'}</th>
              {(showChannel || showShipping) && (
                <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200 text-right">
                  <button type="button" onClick={() => toggleSort('platformFee')} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <span>Phí giao / Kênh</span>
                    {renderSortIcon('platformFee')}
                  </button>
                </th>
              )}
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200 text-right">
                <button type="button" onClick={() => toggleSort('total')} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <span>{preset?.id === 'ecom' ? 'Tổng đơn' : 'Tổng tiền'}</span>
                  {renderSortIcon('total')}
                </button>
              </th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200 w-10"></th>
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
                      : o.paymentMethod === 'card'
                      ? 'Thẻ'
                      : o.paymentMethod === 'cod'
                      ? 'COD'
                      : o.paymentMethod === 'split'
                      ? 'Kết hợp'
                      : o.paymentMethod === 'debt'
                      ? 'Ghi nợ'
                      : 'Tiền mặt';
                  const canSelectCod = showShipping && o.paymentMethod === 'cod' && codInfo.code !== 'received' && codInfo.code !== 'failed';
                  return (
                  <tr
                    key={o.id}
                    onClick={() => openDetailDrawer(o)}
                    className="group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    {showShipping && (
                      <td className="pl-4 pr-1 py-2" onClick={(e) => e.stopPropagation()}>
                        {canSelectCod ? (
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${o.id}`}
                            checked={selectedCodIds.includes(o.id)}
                            onChange={(e) => {
                              setSelectedCodIds((prev) =>
                                e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)
                              );
                            }}
                            className="w-3.5 h-3.5 accent-[var(--fdl-primary)] rounded"
                          />
                        ) : (
                          <span className="inline-block w-3.5" />
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2 text-xs font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {o.id}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-900 whitespace-nowrap leading-tight">
                      <div className="font-normal text-slate-900">{o.dateStr || '22/12/2026'}</div>
                      <div className="text-[11px] font-light text-slate-900">{o.timeStr || '09:00'}</div>
                    </td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap">
                      <div className="font-normal text-slate-900">{o.customerName || 'Khách lẻ'}</div>
                      {o.customerPhone && <div className="text-[11px] font-light text-slate-900 tabular-nums">{o.customerPhone}</div>}
                    </td>
                    <td className="px-3 py-2 text-xs font-normal text-slate-900 min-w-[210px] max-w-[300px]">
                      <div className="line-clamp-2" title={(o.items || []).map((it) => `${it.name} (x${it.qty})`).join(', ')}>
                        {(o.items || []).map((it) => `${it.name} (x${it.qty})`).join(', ')}
                      </div>
                    </td>
                    {(showChannel || showShipping) && (
                      <>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          <span className="font-medium text-slate-900">{o.channel || 'Tại quầy'}</span>
                        </td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap leading-tight">
                          <div className="text-slate-900 font-medium">{o.carrier || '—'}</div>
                          {o.trackingCode && (
                            <div className="text-[11px] font-light text-slate-900 font-mono mt-0.5">{o.trackingCode}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              shipStatus === 'completed'
                                ? 'text-[var(--fdl-primary-text)]'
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
                                  ? 'text-emerald-700' // semantic-status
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
                              ? 'bg-[var(--fdl-primary)]'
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
                      <td className="px-3.5 py-3 text-right text-xs font-light text-slate-900 tabular-nums whitespace-nowrap">
                        {Number(o.platformFee) > 0 ? `-${formatVnd(o.platformFee)}` : '—'}
                      </td>
                    )}
                    <td className="px-3.5 py-3 text-right text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatVnd(o.total)}
                    </td>
                    <td className="px-4 py-3 text-right relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={busyOrderId === o.id}
                        onClick={() => setOpenMenuId(openMenuId === o.id ? null : o.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {openMenuId === o.id && (
                        <div className="absolute right-4 top-10 z-40 w-max min-w-[200px] rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openPrintReceipt(o);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80 whitespace-nowrap text-left"
                          >
                            <Printer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>In lại phiếu</span>
                          </button>
                          {(showShipping || o.orderMode === 'delivery' || Boolean(o.carrier)) && (
                            <>
                              {shipStatus === 'new' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(o, 'shipping')}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50 whitespace-nowrap text-left"
                                >
                                  <Truck className="w-3.5 h-3.5 shrink-0" />
                                  <span>Đang giao hàng</span>
                                </button>
                              )}
                              {(shipStatus === 'new' || shipStatus === 'shipping') && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(o, 'completed')}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] whitespace-nowrap text-left"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Giao thành công</span>
                                </button>
                              )}
                              {o.paymentMethod === 'cod' && codInfo.code !== 'received' && codInfo.code !== 'failed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setConfirmCodOrder(o);
                                  }}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] whitespace-nowrap text-left"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Xác nhận đã nhận COD</span>
                                </button>
                              )}
                              {shipStatus !== 'returned' && shipStatus !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setConfirmReturnOrder(o);
                                  }}
                                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 whitespace-nowrap text-left"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                  <span>Hoàn hàng / Giao thất bại (Hoàn kho)</span>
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
                <td colSpan={showChannel || showShipping ? 13 : 7} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Không tìm thấy đơn hàng nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 1. Side Drawer Chi tiết & Chỉnh sửa Đơn hàng */}
      <SideDrawer
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `Chi tiết đơn ${detailOrder.id}` : ''}
        subtitle={
          detailOrder
            ? `${detailOrder.dateStr || formatDateVN(detailOrder.date)} • ${detailOrder.timeStr || ''} • ${formatVnd(detailOrder.total)}`
            : ''
        }
        widthClass="max-w-lg"
        onSubmit={handleSaveDetail}
        footer={
          detailOrder && (
            <div className="w-full flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openPrintReceipt(detailOrder)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> In phiếu
                </button>
                {detailOrder.paymentMethod === 'cod' && detailOrder.codStatus !== 'received' && detailOrder.codStatus !== 'failed' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleConfirmCod(detailOrder);
                      setDetailOrder(null);
                    }}
                    className="h-9 px-3 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] hover:opacity-90 text-xs font-semibold text-[var(--fdl-primary-text)]"
                  >
                    Nhận COD ({formatVnd(Math.max(0, Number(detailOrder.total || 0) - Number(detailOrder.platformFee || 0)))})
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setDetailOrder(null)} className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  Đóng
                </button>
                <button type="submit" disabled={savingDetail} className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-50">
                  {savingDetail ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </div>
          )
        }
      >
        {detailOrder && (
          <>
            {(showShipping || detailOrder.orderMode === 'delivery' || Boolean(detailOrder.carrier)) && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">Trạng thái xử lý</div>
                <div className="flex flex-wrap gap-1.5">
                  {SHIPPING_STATUSES.map((st) => {
                    const active = (detailOrder.shippingStatus || 'completed') === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          handleStatusChange(detailOrder, st.id);
                          setDetailOrder((prev) => (prev ? { ...prev, shippingStatus: st.id } : null));
                        }}
                        className={`h-8 px-3 rounded-lg border text-xs font-semibold transition ${
                          active
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Khách hàng</label>
                <input
                  type="text"
                  value={detailDraft.customerName || ''}
                  onChange={(e) => setDetailDraft((d) => ({ ...d, customerName: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="text"
                  value={detailDraft.customerPhone || ''}
                  onChange={(e) => setDetailDraft((d) => ({ ...d, customerPhone: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                />
              </div>
            </div>

            {(showShipping || detailOrder.orderMode === 'delivery' || Boolean(detailOrder.carrier) || Boolean(detailOrder.shippingAddress)) && (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Địa chỉ giao hàng</label>
                  <AddressPicker2Level
                    compact
                    province={detailDraft.shippingProvince || ''}
                    ward={detailDraft.shippingWard || ''}
                    detail={detailDraft.shippingAddressDetail ?? detailDraft.shippingAddress ?? ''}
                    onChangeAll={(next) =>
                      setDetailDraft((d) => ({
                        ...d,
                        shippingProvince: next.province,
                        shippingWard: next.ward,
                        shippingAddressDetail: next.detail,
                        shippingAddress: composeFullAddress(next.detail, next.ward, next.province),
                      }))
                    }
                    detailPlaceholder="Số nhà, tên đường..."
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kênh bán</label>
                    <SaasSelect
                      size="md"
                      value={detailDraft.channel || internalChannels[0] || 'Tại quán (POS)'}
                      onChange={(val) => setDetailDraft((d) => ({ ...d, channel: val }))}
                      options={internalChannels}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hình thức giao</label>
                    <SaasSelect
                      size="md"
                      value={detailDraft.carrier || ''}
                      placeholder="Chọn hình thức"
                      onChange={(val) => setDetailDraft((d) => ({ ...d, carrier: val }))}
                      options={[
                        { value: '', label: 'Chọn hình thức' },
                        ...INTERNAL_DELIVERY_METHODS.map((c) => ({ value: c, label: c })),
                      ]}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mã tham chiếu</label>
                    <input
                      type="text"
                      value={detailDraft.platformOrderId || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, platformOrderId: e.target.value }))}
                      placeholder="Mã ghi chú ngoài..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mã vận đơn (tự nhập)</label>
                    <input
                      type="text"
                      value={detailDraft.trackingCode || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, trackingCode: e.target.value }))}
                      placeholder="VD: VD-001..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Ngày COD dự kiến</label>
                    <input
                      type="text"
                      value={detailDraft.expectedCodDate || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, expectedCodDate: e.target.value }))}
                      placeholder="dd/mm/yyyy"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phí giao / Chiết khấu kênh</label>
                    <input
                      type="number"
                      min="0"
                      value={detailDraft.platformFee || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, platformFee: e.target.value }))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ghi chú đóng gói</label>
              <input
                type="text"
                value={detailDraft.note || ''}
                onChange={(e) => setDetailDraft((d) => ({ ...d, note: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
              />
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-2">Danh sách sản phẩm</div>
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {(detailOrder.items || []).map((it, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{it.name}</div>
                      <div className="text-[11px] font-light text-slate-900">SL: {it.qty} × {formatVnd(it.price)}</div>
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums shrink-0">{formatVnd((Number(it.price) || 0) * (Number(it.qty) || 0))}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </SideDrawer>

      {/* 2. Side Drawer Đối soát COD hàng loạt */}
      {(() => {
        const sel = pendingCodOrders.filter((o) => selectedCodIds.includes(o.id));
        const gross = sel.reduce((s, o) => s + (Number(o.total) || 0), 0);
        const fees = sel.reduce((s, o) => s + (Number(o.platformFee) || 0), 0);
        const net = Math.max(0, gross - fees);
        return (
          <SideDrawer
            open={codDrawerOpen}
            onClose={() => setCodDrawerOpen(false)}
            title="Đối soát COD hàng loạt"
            subtitle="Chọn các đơn đã thu hộ để ghi 1 lần vào Sổ Thu–Chi"
            widthClass="max-w-lg"
            footer={
              <div className="w-full space-y-3">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-900 font-light block text-[11px]">Tổng thu hộ ({sel.length} đơn)</span>
                    <span className="font-bold text-slate-900 tabular-nums">{formatVnd(gross)}</span>
                  </div>
                  <div>
                    <span className="text-slate-900 font-light block text-[11px]">Tổng phí giao / kênh</span>
                    <span className="font-bold text-rose-600 tabular-nums">-{formatVnd(fees)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-900 font-light block text-[11px]">Thực nhận vào quỹ</span>
                    <span className="font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums text-sm">{formatVnd(net)}</span>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setCodDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
                    Đóng
                  </button>
                  <button
                    type="button"
                    disabled={sel.length === 0 || batchBusy}
                    onClick={handleBatchConfirmCod}
                    className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {batchBusy ? 'Đang xử lý...' : `Xác nhận nhận ${sel.length} đơn COD`}
                  </button>
                </div>
              </div>
            }
          >
            <div className="-mx-5 -mt-5 px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
              <SaasSelect
                size="md"
                className="w-44"
                value={codChannelFilter}
                onChange={setCodChannelFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả kênh' },
                  ...internalChannels.map((ch) => ({ value: ch, label: ch })),
                ]}
              />
              <SaasSelect
                size="md"
                className="w-52 max-w-[220px]"
                value={codAccountLabel}
                onChange={setCodAccountLabel}
                options={paymentAccounts.map((a) => ({
                  value: a.label,
                  label: `Về: ${a.label}`,
                }))}
              />
            </div>

            <div className="divide-y divide-slate-100">
              {pendingCodOrders
                .filter((o) => codChannelFilter === 'ALL' || o.channel === codChannelFilter)
                .map((o) => {
                  const checked = selectedCodIds.includes(o.id);
                  const codInfo = getCodStatusInfo(o, todayKey);
                  const itemNet = Math.max(0, Number(o.total || 0) - Number(o.platformFee || 0));
                  return (
                    <label key={o.id} className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/60">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setSelectedCodIds((prev) => (e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)))}
                          className="w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                            <span className="font-mono">{o.id}</span>
                            <span className="text-slate-400">&bull;</span>
                            <span>{o.channel}</span>
                            {codInfo.code === 'overdue' && <span className="text-[11px] font-semibold text-amber-700">Quá hạn</span>}
                          </div>
                          <div className="text-[11px] font-light text-slate-900 truncate">
                            {o.customerName} • {o.carrier} {o.trackingCode ? `(${o.trackingCode})` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(itemNet)}</div>
                        {Number(o.platformFee) > 0 && (
                          <div className="text-[11px] font-light text-slate-900 tabular-nums">Phí: -{formatVnd(o.platformFee)}</div>
                        )}
                      </div>
                    </label>
                  );
                })}
              {pendingCodOrders.length === 0 && (
                <div className="py-12 text-center text-xs font-light text-slate-900">Không có đơn COD nào đang chờ đối soát.</div>
              )}
            </div>
          </SideDrawer>
        );
      })()}

      {/* 3. Side Drawer Tạo đơn Online nhanh */}
      <SideDrawer
        open={createDrawerOpen}
        onClose={() => setCreateDrawerOpen(false)}
        title="Tạo đơn Online nhanh"
        onSubmit={handleQuickCreateSubmit}
        footer={
          <>
            <button type="button" onClick={() => setCreateDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Hủy
            </button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">
              Tạo đơn hàng
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Chọn sản phẩm thêm vào đơn *</label>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              <SaasSelect
                value={cProdId}
                size="md"
                onChange={setCProdId}
                options={sellableProducts.map((p) => ({
                  value: p.id,
                  label: `${p.displayName || p.name} • ${formatVnd(p.price)}`,
                }))}
              />
            </div>
            <input
              type="number"
              min="1"
              value={cQty}
              onChange={(e) => setCQty(e.target.value)}
              aria-label="Số lượng"
              className="w-16 h-9 px-2 rounded-lg border border-slate-200 text-xs text-center tabular-nums"
            />
            <button
              type="button"
              onClick={handleAddQuickItem}
              className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
            >
              + Thêm
            </button>
          </div>
        </div>

        {cCart.length > 0 && (
          <div className="pt-2 border-t border-slate-100 divide-y divide-slate-100">
            {cCart.map((it) => (
              <div key={it.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 truncate">{it.name}</div>
                  <div className="text-[11px] font-light text-slate-900 tabular-nums">{formatVnd(it.price)}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = cCart
                        .map((x) => (x.id === it.id ? { ...x, qty: x.qty - 1 } : x))
                        .filter((x) => x.qty > 0);
                      setCCart(next);
                      recalcQuickCartFee(next, cChannel);
                    }}
                    className="w-6 h-6 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-bold"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-semibold tabular-nums">{it.qty}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = cCart.map((x) => (x.id === it.id ? { ...x, qty: x.qty + 1 } : x));
                      setCCart(next);
                      recalcQuickCartFee(next, cChannel);
                    }}
                    className="w-6 h-6 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-bold"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = cCart.filter((x) => x.id !== it.id);
                      setCCart(next);
                      recalcQuickCartFee(next, cChannel);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="py-2 flex items-center justify-between text-xs font-semibold text-slate-900">
              <span>Tạm tính ({cCart.reduce((s, x) => s + x.qty, 0)} SP)</span>
              <span className="tabular-nums text-[var(--fdl-primary-text)]">
                {formatVnd(cCart.reduce((s, x) => s + (Number(x.price) || 0) * (Number(x.qty) || 1), 0))}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kênh bán</label>
            <SaasSelect
              value={cChannel}
              size="md"
              onChange={(ch) => {
                setCChannel(ch);
              }}
              options={internalChannels.map((ch) => ({
                value: ch,
                label: ch,
              }))}
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Hình thức giao</label>
            <SaasSelect
              value={cCarrier}
              size="md"
              onChange={setCCarrier}
              options={INTERNAL_DELIVERY_METHODS.map((c) => ({ value: c, label: c }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Trạng thái giao</label>
            <SaasSelect
              value={cShippingStatus}
              size="md"
              onChange={setCShippingStatus}
              options={[
                { value: 'new', label: 'Mới' },
                { value: 'shipping', label: 'Đang giao' },
                { value: 'completed', label: 'Hoàn thành' },
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Giảm giá (đ)</label>
            <input type="number" min="0" value={cDiscount} onChange={(e) => setCDiscount(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Phụ thu / Ship</label>
            <input type="number" min="0" value={cSurcharge} onChange={(e) => setCSurcharge(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mã tham chiếu</label>
            <input type="text" value={cPlatformId} onChange={(e) => setCPlatformId(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mã vận đơn</label>
            <input type="text" value={cTracking} onChange={(e) => setCTracking(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tên khách hàng</label>
            <input type="text" value={cCustName} onChange={(e) => setCCustName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">SĐT</label>
            <input type="text" value={cCustPhone} onChange={(e) => setCCustPhone(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Địa chỉ giao hàng</label>
          <AddressPicker2Level
            compact
            province={cProvince}
            ward={cWard}
            detail={cAddress}
            onChangeAll={(next) => {
              setCProvince(next.province);
              setCWard(next.ward);
              setCAddress(next.detail);
            }}
            detailPlaceholder="Số nhà, tên đường..."
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Thanh toán</label>
            <SaasSelect
              value={cPayMethod}
              size="md"
              onChange={setCPayMethod}
              options={[
                { value: 'cod', label: 'COD' },
                { value: 'vietqr', label: 'VietQR' },
                { value: 'cash', label: 'Tiền mặt' },
                { value: 'split', label: 'Kết hợp' },
                { value: 'debt', label: 'Ghi nợ' },
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Phí giao / Kênh</label>
            <input type="number" min="0" value={cPlatformFee} onChange={(e) => setCPlatformFee(e.target.value)} placeholder="0" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">COD dự kiến</label>
            <input type="text" value={cExpectedCod} onChange={(e) => setCExpectedCod(e.target.value)} placeholder="dd/mm/yyyy" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Ghi chú đóng gói</label>
          <input type="text" value={cNote} onChange={(e) => setCNote(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmReturnOrder)}
        tone="danger"
        title="Xác nhận hoàn hàng & hoàn kho?"
        description={
          confirmReturnOrder
            ? `Chuyển đơn ${confirmReturnOrder.id} sang trạng thái Hoàn hàng / Giao thất bại và tự động hoàn lại tồn kho sản phẩm?`
            : ''
        }
        confirmLabel="Xác nhận hoàn hàng"
        onClose={() => setConfirmReturnOrder(null)}
        onConfirm={() => {
          if (confirmReturnOrder) handleStatusChange(confirmReturnOrder, 'returned');
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmCodOrder)}
        tone="primary"
        title="Xác nhận đã nhận tiền COD?"
        description={
          confirmCodOrder
            ? `Ghi nhận đã thu tiền COD đơn ${confirmCodOrder.id} (${formatVnd(
                Math.max(0, Number(confirmCodOrder.total || 0) - Number(confirmCodOrder.platformFee || 0))
              )}) vào Sổ Thu–Chi?`
            : ''
        }
        confirmLabel="Xác nhận nhận COD"
        onClose={() => setConfirmCodOrder(null)}
        onConfirm={() => {
          if (confirmCodOrder) handleConfirmCod(confirmCodOrder);
        }}
      />

      {printOrderModal?.order && (
        <ReceiptModal
          docType={printOrderModal.docType}
          order={printOrderModal.order}
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => setPrintOrderModal(null)}
        />
      )}
    </div>
  );
}
