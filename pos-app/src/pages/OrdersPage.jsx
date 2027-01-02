import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { ArrowDown, ArrowUp, ArrowUpDown, Ban, Calendar, Camera, CheckCircle2, ChevronDown, ExternalLink, Eye, FileSpreadsheet, FileText, HelpCircle, MessageCircle, MoreVertical, Package, Plus, Printer, RefreshCw, RotateCcw, Search, Send, ShieldCheck, Star, Tag, Truck, Upload, Wallet, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import ReceiptModal from '../components/ReceiptModal';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import AddressPicker2Level, { composeFullAddress } from '../components/AddressPicker2Level';
import OrderExchangeModal from '../modules/OrderExchangeModal';
import { isDateLocked, loadSecurityConfig, normalizeDateToYmd } from '../services/auditLog';
import { ECOM_CHANNELS, SHIPPING_STATUSES, TICKET_STATUSES, getCodStatusInfo, resolveWorkspaceEnabledModules } from '../services/industryPresets';
import { extractAddressDetailFromFull, parseLegacyShippingAddress } from '../services/vnAddressData';
import { translateAppError } from '../services/errorMessages';
import { getDraftStorageKey, useFormDraft } from '../services/draftStorage';
import { computeFoodAppCommission } from '../services/fnbHelpers';

const INTERNAL_DEFAULT_CHANNELS = [
  'Tại quầy',
  'Tại quán (POS)',
  'Mang đi',
  'Giao tận nơi',
  'Đặt lịch',
  'Online',
  'Khách sỉ / Đại lý',
];

const FOOD_APP_CHANNELS = ['GrabFood', 'ShopeeFood'];

const CHANNEL_DISPLAY_META = {
  GrabFood: {
    dotClass: 'bg-[#00B14F]',
    textClass: 'font-semibold text-slate-900',
  },
  ShopeeFood: {
    dotClass: 'bg-[#EE4D2D]',
    textClass: 'font-semibold text-slate-900',
  },
  Shopee: {
    dotClass: 'bg-[#EE4D2D]',
    textClass: 'font-medium text-slate-900',
  },
  'TikTok Shop': {
    dotClass: 'bg-slate-900',
    textClass: 'font-medium text-slate-900',
  },
  'Zalo / FB': {
    dotClass: 'bg-[#0068FF]',
    textClass: 'font-medium text-slate-900',
  },
  Lazada: {
    dotClass: 'bg-indigo-600',
    textClass: 'font-medium text-slate-900',
  },
  Website: {
    dotClass: 'bg-violet-600',
    textClass: 'font-medium text-slate-900',
  },
};

function getChannelDisplayMeta(channel) {
  return (
    CHANNEL_DISPLAY_META[channel] || {
      dotClass: '',
      textClass: 'font-medium text-slate-900',
    }
  );
}

const EXTERNAL_DELIVERY_CARRIERS = [
  'Viettel Post',
  'GHN',
  'GHTK',
  'J&T Express',
];

const INTERNAL_DELIVERY_METHODS = [
  'Nội bộ (Tự giao)',
  'Giao tận nơi',
  'Khách tự nhận',
  'Chành xe / Ký gửi',
  'Khác',
];

const ALL_CARRIER_OPTIONS = [
  ...EXTERNAL_DELIVERY_CARRIERS,
  ...INTERNAL_DELIVERY_METHODS,
];

const CARRIER_META = {
  vtp: {
    key: 'vtp',
    shortLabel: 'VTP',
    fullName: 'Viettel Post',
    provider: 'viettelpost',
    connectedFlag: 'vtpConnected',
    pushLabel: 'Đẩy VTP',
    syncLabel: 'Đồng bộ VTP',
  },
  ghn: {
    key: 'ghn',
    shortLabel: 'GHN',
    fullName: 'GHN',
    provider: 'ghn',
    connectedFlag: 'ghnConnected',
    pushLabel: 'Đẩy GHN',
    syncLabel: 'Đồng bộ GHN',
  },
  ghtk: {
    key: 'ghtk',
    shortLabel: 'GHTK',
    fullName: 'GHTK',
    provider: 'ghtk',
    connectedFlag: 'ghtkConnected',
    pushLabel: 'Đẩy GHTK',
    syncLabel: 'Đồng bộ GHTK',
  },
};

function resolveOrderCarrierKey(order) {
  const prov = String(order?.carrierProvider || '').trim().toLowerCase();
  if (prov === 'ghn') return 'ghn';
  if (prov === 'ghtk') return 'ghtk';
  if (prov === 'viettelpost' || prov === 'vtp') return 'vtp';
  const raw = String(order?.carrier || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw === 'ghn' || raw.includes('giao hàng nhanh')) return 'ghn';
  if (raw === 'ghtk' || raw.includes('tiết kiệm')) return 'ghtk';
  if (raw.includes('viettel') || raw === 'vtp') return 'vtp';
  return '';
}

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
import {
  CONTRACT_PROGRESS_STAGES,
  MAX_SAMPLE_IMAGE_CHARS,
  batchConfirmOrdersCod,
  buildDefaultContractMilestones,
  cancelGhnOrder,
  cancelGhtkOrder,
  cancelVtpOrder,
  compressSampleImageToDataUrl,
  confirmOrderCodReceived,
  createTripManifestTransaction,
  deleteOrderTransaction,
  generateRecordId,
  getOrderDeadlineAlert,
  normalizeContractMilestones,
  pushOrderToGhn,
  pushOrderToGhtk,
  pushOrderToVtp,
  recordContractMilestonePayment,
  recordOrderDeliveryBatch,
  sanitizeSampleImageUrl,
  saveWorkspaceSubdoc,
  syncGhnOrders,
  syncGhtkOrders,
  syncVtpOrders,
  updateOrderContractProgress,
  updateOrderDetails,
  updateOrderShippingStatus,
  updateOrderTicketStatusTransaction,
  validateOrderPayloadSize,
} from '../services/posStore';
import {
  VTP_SERVICE_OPTIONS,
  buildCarrierTrackingUrl,
  buildGeneralCarrierWorkbook,
  buildGhnHeavyWorkbook,
  buildGhnLightWorkbook,
  buildGhtkWorkbook,
  buildJtExpressWorkbook,
  buildVietPostWorkbook,
  buildZaloOrderMessage,
  computeOrderDeliveryProgress,
  exportDeliveryBatchManifest,
  filterUnpushedCarrierOrders,
  formatZaloPhone,
  parseEcommerceOrdersExcel,
  resolveCarrierExportFormat,
  resolveOrderWeightGram,
  resolveOrdersDefaultCarrierLabel,
} from '../services/shippingExcel';
import { canUseProAction, computeStockDeductions, getTodayKey, isWithinHistoryWindow } from '../services/quota';
import {
  deductLotsFefo,
  deductVariantStock,
  formatExpiryDmy,
  hasTrackedVariantStocks,
  lookupWarrantyRecords,
  restoreSerials,
  restoreVariantStock,
  reverseLotAllocations,
  sumVariantStocks,
} from '../services/inventoryLots';

function computeOrderStockDeductionUpdates(orderItems = [], productsById = {}) {
  const workingLots = {};
  const workingVariants = {};
  const lotsTouched = new Set();
  const variantsTouched = new Set();

  const itemsWithLots = (Array.isArray(orderItems) ? orderItems : []).map((it) => {
    if (!it || it.isSessionRedeem) return it;
    const targetId = it.id;
    const pData = targetId ? productsById[targetId] : null;
    if (!pData) return it;
    const itemQty = Math.max(0, Number(it.qty) || 0);
    if (itemQty <= 0) return it;

    const useRecipeOnSale =
      Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';

    if (it.variantId || it.variantName) {
      const curVariants =
        workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
      if (hasTrackedVariantStocks(curVariants)) {
        workingVariants[targetId] = deductVariantStock(
          curVariants,
          it.variantId || it.variantName,
          itemQty
        );
        variantsTouched.add(targetId);
      }
    }

    let nextItemAllocs = Array.isArray(it.lotAllocations) ? it.lotAllocations : [];
    if (
      (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0)) &&
      (pData.trackExpiry || (Array.isArray(pData.lots) && pData.lots.length > 0))
    ) {
      const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
      if (curLots.length > 0) {
        const { nextLots, lotAllocations } = deductLotsFefo(curLots, itemQty);
        workingLots[targetId] = nextLots;
        lotsTouched.add(targetId);
        nextItemAllocs = lotAllocations;
      }
    }

    return {
      ...it,
      ...(nextItemAllocs.length > 0 ? { lotAllocations: nextItemAllocs } : {}),
    };
  });

  const deductions = computeStockDeductions(itemsWithLots, productsById);
  const productUpdates = [];
  Object.entries(deductions).forEach(([targetId, subQty]) => {
    const target = productsById[targetId];
    if (!target) return;
    if (
      !lotsTouched.has(targetId) &&
      (target.trackExpiry || (Array.isArray(target.lots) && target.lots.length > 0)) &&
      subQty > 0
    ) {
      const { nextLots } = deductLotsFefo(target.lots || [], subQty);
      workingLots[targetId] = nextLots;
      lotsTouched.add(targetId);
    }
    const nextVariants = variantsTouched.has(targetId)
      ? workingVariants[targetId]
      : target.variants;
    const nextStock =
      variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
        ? sumVariantStocks(nextVariants)
        : Math.max(0, Math.round((Number(target.stock || 0) - subQty) * 10000) / 10000);
    productUpdates.push({
      id: targetId,
      stock: nextStock,
      ...(variantsTouched.has(targetId) ? { variants: nextVariants } : {}),
      ...(lotsTouched.has(targetId) ? { lots: workingLots[targetId] } : {}),
    });
  });

  return { itemsWithLots, productUpdates };
}

function computeOrderStockRestoreUpdates(orderItems = [], productsById = {}, orderId = '') {
  const workingLots = {};
  const workingVariants = {};
  const workingSerials = {};
  const lotsTouched = new Set();
  const variantsTouched = new Set();
  const serialsTouched = new Set();

  (Array.isArray(orderItems) ? orderItems : []).forEach((item) => {
    if (!item || item.isSessionRedeem) return;
    const targetId = item.id;
    const pData = targetId ? productsById[targetId] : null;
    if (!pData) return;
    const itemQty = Math.max(0, Number(item.qty) || 0);
    const useRecipeOnSale =
      Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';
    if (
      Array.isArray(item.lotAllocations) &&
      item.lotAllocations.length > 0 &&
      (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0))
    ) {
      const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
      workingLots[targetId] = reverseLotAllocations(curLots, item.lotAllocations);
      lotsTouched.add(targetId);
    }
    if (itemQty > 0 && (item.variantId || item.variantName)) {
      const curVariants =
        workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
      if (hasTrackedVariantStocks(curVariants)) {
        workingVariants[targetId] = restoreVariantStock(
          curVariants,
          item.variantId || item.variantName,
          itemQty
        );
        variantsTouched.add(targetId);
      }
    }
    const itemCodes = Array.isArray(item.selectedSerials) ? item.selectedSerials : [];
    const curSerials = workingSerials[targetId] ?? (Array.isArray(pData.serials) ? pData.serials : []);
    if (curSerials.length > 0 && (itemCodes.length > 0 || (orderId && curSerials.some((s) => s && s.orderId === orderId)))) {
      const restored = restoreSerials(curSerials, { codes: itemCodes, orderId });
      if (restored.restoredCodes.length > 0) {
        workingSerials[targetId] = restored.nextSerials;
        serialsTouched.add(targetId);
      }
    }
  });

  const additions = computeStockDeductions(orderItems || [], productsById);
  const productUpdates = [];
  const updatedIds = new Set([...Object.keys(additions), ...serialsTouched]);
  updatedIds.forEach((targetId) => {
    const addQty = Number(additions[targetId] || 0);
    const target = productsById[targetId];
    if (!target) return;
    const nextVariants = variantsTouched.has(targetId)
      ? workingVariants[targetId]
      : target.variants;
    const nextStock =
      variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
        ? sumVariantStocks(nextVariants)
        : Math.round((Number(target.stock || 0) + addQty) * 10000) / 10000;
    productUpdates.push({
      id: targetId,
      stock: nextStock,
      ...(variantsTouched.has(targetId) ? { variants: nextVariants } : {}),
      ...(lotsTouched.has(targetId) ? { lots: workingLots[targetId] } : {}),
      ...(serialsTouched.has(targetId) ? { serials: workingSerials[targetId] } : {}),
    });
  });
  return productUpdates;
}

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
  roleMode = 'owner',
  preset = null,
  usage = null,
  limits = null,
  isLoading,
  initialFilterPreset = 'all',
  onNavigateTab,
  onOpenPricing,
  onIncrementProAction,
  onPrintOrder,
  onReprint,
  onPrintLabels,
  onSyncFoodApp,
  isSyncingFoodApp = false,
  onLocalOrderAdd,
  onLocalOrderPatch,
  onLocalCashbookAdd,
  onLocalCashbookDelete,
  onLocalProductPatch,
  onOpenTour,
  enabledModules = null,
  onOrderExchanged,
  onSaveSubdoc,
  onToast,
}) {
  const activeModulesList = useMemo(
    () =>
      Array.isArray(enabledModules)
        ? enabledModules
        : resolveWorkspaceEnabledModules(preset, workspace),
    [enabledModules, preset, workspace]
  );
  const hasFleetConsignment = activeModulesList.includes('fleet_consignment');
  const hasRentalDeposit = activeModulesList.includes('rental_deposit');
  const [exchangeOrder, setExchangeOrder] = useState(null);
  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );
  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [shippingFilter, setShippingFilter] = useState(() => (initialFilterPreset === 'returns' ? 'returned' : 'ACTIVE'));
  const [codFilter, setCodFilter] = useState(() => (initialFilterPreset === 'cod' ? 'pending' : 'ALL'));
  const [ticketFilter, setTicketFilter] = useState('ALL');
  const [specialFilter, setSpecialFilter] = useState(() =>
    ['debt', 'pending', 'deadline'].includes(initialFilterPreset) ? initialFilterPreset : 'ALL'
  );

  useEffect(() => {
    setTicketFilter('ALL');
    if (initialFilterPreset === 'cod') {
      setCodFilter('pending');
      setShippingFilter('ACTIVE');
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
      setShippingFilter('ACTIVE');
      setMethodFilter('ALL');
    } else if (initialFilterPreset === 'pending') {
      setSpecialFilter('pending');
      setCodFilter('ALL');
      setShippingFilter('ACTIVE');
      setMethodFilter('ALL');
    } else if (initialFilterPreset === 'deadline') {
      setSpecialFilter('deadline');
      setCodFilter('ALL');
      setShippingFilter('ACTIVE');
      setMethodFilter('ALL');
    } else {
      setCodFilter('ALL');
      setShippingFilter('ACTIVE');
      setSpecialFilter('ALL');
    }
  }, [initialFilterPreset]);
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef(null);

  useEffect(() => {
    if (!actionsOpen && !openMenuId) return undefined;
    const handleOutside = (e) => {
      if (actionsOpen && actionsRef.current && !actionsRef.current.contains(e.target)) {
        setActionsOpen(false);
      }
      if (openMenuId && !e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setActionsOpen(false);
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [actionsOpen, openMenuId]);
  const [busyOrderId, setBusyOrderId] = useState('');
  const [carrierPushingId, setCarrierPushingId] = useState('');
  const [carrierSyncing, setCarrierSyncing] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [toastTone, setToastTone] = useState('ok');
  const [printOrderModal, setPrintOrderModal] = useState(null);
  const [confirmReturnOrder, setConfirmReturnOrder] = useState(null);
  const [confirmCancelOrder, setConfirmCancelOrder] = useState(null);
  const [confirmCodOrder, setConfirmCodOrder] = useState(null);

  // Carrier Excel Export Drawer
  const [exportCarrierOpen, setExportCarrierOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState(() => resolveCarrierExportFormat(workspace?.defaultCarrier));
  const [exportService, setExportService] = useState(() => workspace?.vtpDefaultService || 'SCN');
  const [exportFeePayer, setExportFeePayer] = useState('sender'); // 'sender' | 'receiver' | 'monthly'
  const [ghnServicePackage, setGhnServicePackage] = useState('2');
  const [ghnRequiredNoteCode, setGhnRequiredNoteCode] = useState('1');
  const [ghnPickupShift, setGhnPickupShift] = useState('2');
  const [ghtkPickupAddress, setGhtkPickupAddress] = useState('');
  const [ghtkPickupSession, setGhtkPickupSession] = useState('');
  const [ghtkTransportLabel, setGhtkTransportLabel] = useState('');
  const [jtService, setJtService] = useState('EXPRESS');
  const [exportDropoffAtPostOffice, setExportDropoffAtPostOffice] = useState(false);

  // X.2 Shopee / TikTok Shop Excel Import & Reconciliation Drawer
  const excelImportInputRef = useRef(null);
  const [importDrawerOpen, setImportDrawerOpen] = useState(false);
  const [importRawRows, setImportRawRows] = useState([]);
  const [importFileName, setImportFileName] = useState('');
  const [importChannelOverride, setImportChannelOverride] = useState('');
  const [importDeductStock, setImportDeductStock] = useState(true);
  const [importReconcileCashbook, setImportReconcileCashbook] = useState(true);
  const [importingExcel, setImportingExcel] = useState(false);

  const productsById = useMemo(
    () => Object.fromEntries((products || []).map((p) => [p.id, p])),
    [products]
  );

  const computeCartWeightGram = (items = []) =>
    (items || []).reduce((sum, it) => {
      const unitW =
        Number(it?.weightGram) > 0
          ? Number(it.weightGram)
          : Number(productsById[it?.id || it?.productId]?.weightGram) > 0
          ? Number(productsById[it?.id || it?.productId]?.weightGram)
          : 250;
      return sum + unitW * Math.max(1, Number(it?.qty) || 1);
    }, 0);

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

  // VI.2 Warranty Lookup Drawer
  const [warrantyDrawerOpen, setWarrantyDrawerOpen] = useState(false);
  const [warrantyQuery, setWarrantyQuery] = useState('');

  // VI.3 Contract Milestone Collection
  const [milestonePayMethod, setMilestonePayMethod] = useState('cash');
  const [confirmMilestone, setConfirmMilestone] = useState(null);
  const [milestoneBusy, setMilestoneBusy] = useState(false);

  // VI.7 Delivery Batch Recording
  const [batchFormOpen, setBatchFormOpen] = useState(false);
  const [batchDate, setBatchDate] = useState(() => formatDateVN(getTodayKey()));
  const [batchDriver, setBatchDriver] = useState('');
  const [batchNote, setBatchNote] = useState('');
  const [batchQtyMap, setBatchQtyMap] = useState({});
  const [batchDeliveryBusy, setBatchDeliveryBusy] = useState(false);

  // VII.4 Trip Manifest (Bảng kê chuyến xe TRP-XXXXXX)
  const [tripDrawerOpen, setTripDrawerOpen] = useState(false);
  const [tripSelectedOrderIds, setTripSelectedOrderIds] = useState([]);
  const [tripDriverName, setTripDriverName] = useState('');
  const [tripVehiclePlate, setTripVehiclePlate] = useState('');
  const [tripRouteName, setTripRouteName] = useState('');
  const [tripDateStr, setTripDateStr] = useState(() => formatDateVN(getTodayKey()));
  const [tripFuelExpense, setTripFuelExpense] = useState('');
  const [tripTollExpense, setTripTollExpense] = useState('');
  const [tripOtherExpense, setTripOtherExpense] = useState('');
  const [tripNote, setTripNote] = useState('');
  const [confirmTripSubmit, setConfirmTripSubmit] = useState(false);
  const [tripBusy, setTripBusy] = useState(false);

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

  const sellableProducts = useMemo(
    () => (products || []).filter((p) => !p.isMaterial && !p.isSemiFinished && !String(p.id || '').startsWith('MAT-') && !String(p.id || '').startsWith('SEM-')),
    [products]
  );

  const defaultExpectedCod = useMemo(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }, []);

  const initialQuickOrderDraft = useMemo(() => {
    const first = sellableProducts[0];
    const defChannel =
      internalChannels.find((c) => /giao|online/i.test(c)) ||
      internalChannels[0] ||
      'Giao tận nơi';
    const firstPrice = Number(first?.price) || 0;
    const firstWeight = Number(first?.weightGram) > 0 ? Number(first.weightGram) : 250;
    const initCart = first
      ? [
          {
            id: first.id,
            name: first.displayName || first.name,
            price: firstPrice,
            qty: 1,
            weightGram: firstWeight,
          },
        ]
      : [];
    const initWeight = initCart.length ? String(computeCartWeightGram(initCart)) : '250';
    return {
      cChannel: defChannel,
      cCarrier: resolveOrdersDefaultCarrierLabel(workspace?.defaultCarrier),
      cTracking: '',
      cPlatformId: '',
      cCustName: '',
      cCustPhone: '',
      cProvince: '',
      cWard: '',
      cAddress: '',
      cProdId: first?.id || '',
      cQty: '1',
      cCart: initCart,
      cPayMethod: 'cod',
      cShippingStatus: 'new',
      cDiscount: '',
      cSurcharge: '',
      cPlatformFee: '',
      cExpectedCod: defaultExpectedCod,
      cNote: '',
      cWeightGram: initWeight,
      cWeightManual: false,
    };
  }, [sellableProducts, internalChannels, workspace?.defaultCarrier, defaultExpectedCod]);

  const {
    value: quickOrderDraft,
    setValue: setQuickOrderDraft,
    hasDraft: hasQuickOrderDraft,
    clearDraft: clearQuickOrderDraft,
  } = useFormDraft(
    getDraftStorageKey('order_create', wsId || 'demo'),
    initialQuickOrderDraft,
    { enabled: createDrawerOpen, debounceMs: 350 }
  );

  const cChannel = quickOrderDraft.cChannel || internalChannels[0] || 'Giao tận nơi';
  const cCarrier = quickOrderDraft.cCarrier || resolveOrdersDefaultCarrierLabel(workspace?.defaultCarrier);
  const cTracking = quickOrderDraft.cTracking || '';
  const cPlatformId = quickOrderDraft.cPlatformId || '';
  const cCustName = quickOrderDraft.cCustName || '';
  const cCustPhone = quickOrderDraft.cCustPhone || '';
  const cProvince = quickOrderDraft.cProvince || '';
  const cWard = quickOrderDraft.cWard || '';
  const cAddress = quickOrderDraft.cAddress || '';
  const cProdId = quickOrderDraft.cProdId || '';
  const cQty = quickOrderDraft.cQty ?? '1';
  const cCart = Array.isArray(quickOrderDraft.cCart) ? quickOrderDraft.cCart : [];
  const cPayMethod = quickOrderDraft.cPayMethod || 'cod';
  const cShippingStatus = quickOrderDraft.cShippingStatus || 'new';
  const cDiscount = quickOrderDraft.cDiscount ?? '';
  const cSurcharge = quickOrderDraft.cSurcharge ?? '';
  const cPlatformFee = quickOrderDraft.cPlatformFee ?? '';
  const cExpectedCod = quickOrderDraft.cExpectedCod ?? defaultExpectedCod;
  const cNote = quickOrderDraft.cNote || '';
  const cWeightGram = quickOrderDraft.cWeightGram ?? '';
  const cWeightManual = Boolean(quickOrderDraft.cWeightManual);

  const updateQuickOrderDraft = (patchOrFn) => {
    setQuickOrderDraft((prev) =>
      typeof patchOrFn === 'function' ? patchOrFn(prev) : { ...prev, ...patchOrFn }
    );
  };

  const hasConnectedCarrier = Boolean(
    workspace?.ghnConnected || workspace?.ghtkConnected
  );
  const hasDeliveryOrders = useMemo(
    () =>
      (orders || []).some(
        (o) =>
          o?.orderMode === 'delivery' ||
          Boolean(String(o?.trackingCode || '').trim()) ||
          Boolean(String(o?.carrier || '').trim())
      ),
    [orders]
  );
  const hasFoodAppConnected = Boolean(workspace?.foodAppSettings?.connected);
  const hasFoodAppOrders = useMemo(
    () => (orders || []).some((o) => o?.channel === 'GrabFood' || o?.channel === 'ShopeeFood'),
    [orders]
  );
  const showShipping = Boolean(preset?.enableShipping || hasConnectedCarrier || hasDeliveryOrders);
  const showChannel = Boolean(preset?.enableChannel || hasFoodAppConnected || hasFoodAppOrders);
  const showTicketFlow = useMemo(
    () =>
      Boolean(preset?.enableTicketFlow) ||
      (orders || []).some((o) => Boolean(o?.ticketStatus || o?.returnDate || o?.conditionNotes)),
    [preset?.enableTicketFlow, orders]
  );
  const todayKey = getTodayKey();

  const availableChannelOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    const add = (val) => {
      const clean = String(val || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      out.push(clean);
    };
    internalChannels.forEach(add);
    FOOD_APP_CHANNELS.forEach(add);
    if (showShipping || showChannel) {
      ECOM_CHANNELS.forEach(add);
    }
    (orders || []).forEach((o) => add(o?.channel));
    if (detailDraft?.channel) add(detailDraft.channel);
    return out;
  }, [internalChannels, showShipping, showChannel, orders, detailDraft?.channel]);

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const getTicketStatusMeta = (statusId) => {
    const found = TICKET_STATUSES.find((s) => s.id === statusId) || TICKET_STATUSES[0];
    if (found.id === 'returned') {
      return { ...found, dotClass: 'bg-[var(--fdl-primary)]', textClass: 'text-[var(--fdl-primary-text)]' };
    }
    if (found.id === 'ready') {
      return { ...found, dotClass: 'bg-amber-500', textClass: 'text-amber-700' };
    }
    if (found.id === 'processing') {
      return { ...found, dotClass: 'bg-sky-500', textClass: 'text-sky-700' };
    }
    return { ...found, dotClass: 'bg-slate-400', textClass: 'text-slate-700' };
  };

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

  const connectedSyncCarriers = useMemo(() => {
    const list = [];
    if (workspace?.ghnConnected) list.push(CARRIER_META.ghn);
    if (workspace?.ghtkConnected) list.push(CARRIER_META.ghtk);
    return list;
  }, [workspace?.ghnConnected, workspace?.ghtkConnected]);

  const getEligiblePushCarriers = (order) => {
    if (!order) return [];
    const connected = [];
    if (workspace?.ghnConnected) connected.push(CARRIER_META.ghn);
    if (workspace?.ghtkConnected) connected.push(CARRIER_META.ghtk);
    const explicitKey = resolveOrderCarrierKey(order);
    if (explicitKey === 'vtp') return [];
    if (explicitKey && CARRIER_META[explicitKey]) return [CARRIER_META[explicitKey]];
    if (connected.length > 0) return connected;
    return [];
  };

  const openExportCarrierDrawer = () => {
    const fmt = resolveCarrierExportFormat(workspace?.defaultCarrier);
    setExportFormat(fmt);
    setExportService(workspace?.vtpDefaultService || 'SCN');
    if (fmt !== 'jnt' && exportFeePayer === 'monthly') {
      setExportFeePayer('sender');
    }
    setExportCarrierOpen(true);
  };

  const handlePushOrderCarrier = async (order, carrierKey = 'vtp') => {
    const meta = CARRIER_META[carrierKey] || CARRIER_META.vtp;
    if (!order || carrierPushingId) return;
    setOpenMenuId(null);
    if (isDemoMode || !user?.uid || !wsId) {
      showToast(`Vui lòng đăng nhập tài khoản cửa hàng để đẩy đơn ${meta.fullName}.`, 'err');
      return;
    }
    if (!workspace?.[meta.connectedFlag]) {
      showToast(`Chưa kết nối ${meta.fullName}. Vào Thiết lập / Vận chuyển để nhập Token.`, 'err');
      return;
    }
    if (
      String(order.trackingCode || '').trim() ||
      order.carrierPushStatus === 'pushed' ||
      order.carrierPushStatus === 'pushing'
    ) {
      return;
    }
    const resolvedWeight = resolveOrderWeightGram(order, productsById);
    const addrPayload = {
      ...(order.shippingProvince ? { shippingProvince: order.shippingProvince } : {}),
      ...(order.shippingWard ? { shippingWard: order.shippingWard } : {}),
      ...(order.shippingAddressDetail ? { shippingAddressDetail: order.shippingAddressDetail } : {}),
      ...(order.shippingAddress ? { shippingAddress: order.shippingAddress } : {}),
    };
    setCarrierPushingId(order.id);
    onLocalOrderPatch?.(order.id, { carrierPushStatus: 'pushing', carrierPushError: '' });
    try {
      let res = null;
      if (meta.key === 'ghn') {
        res = await pushOrderToGhn(user, wsId, {
          orderId: order.id,
          weightGram: resolvedWeight,
          ...addrPayload,
          ...(workspace?.ghnServiceTypeId
            ? { serviceTypeId: Number(workspace.ghnServiceTypeId) }
            : {}),
        });
      } else if (meta.key === 'ghtk') {
        res = await pushOrderToGhtk(user, wsId, {
          orderId: order.id,
          weightGram: resolvedWeight,
          ...addrPayload,
        });
      } else {
        res = await pushOrderToVtp(user, wsId, {
          orderId: order.id,
          weightGram: resolvedWeight,
        });
      }
      const patch = {
        trackingCode: res.trackingCode || '',
        carrier: meta.fullName,
        carrierProvider: meta.provider,
        carrierPushStatus: 'pushed',
        carrierServiceCode:
          meta.key === 'ghn'
            ? String(res.serviceTypeId || workspace?.ghnServiceTypeId || 2)
            : meta.key === 'ghtk'
            ? String(res.transport || 'road')
            : res.serviceCode || workspace?.vtpDefaultService || 'LCOD',
        carrierFee: Number(res.carrierFee) || 0,
        carrierStatus: meta.key === 'ghtk' ? 'Đã tiếp nhận' : 'Chờ lấy hàng',
        carrierStatusCode: meta.key === 'ghn' ? 'ready_to_pick' : meta.key === 'ghtk' ? 1 : 100,
        shippingStatus: 'new',
        weightGram: resolvedWeight,
        carrierPushError: '',
      };
      onLocalOrderPatch?.(order.id, patch);
      setDetailOrder((prev) => (prev && prev.id === order.id ? { ...prev, ...patch } : prev));
      setDetailDraft((prev) => ({
        ...prev,
        trackingCode: res.trackingCode || prev.trackingCode,
        carrier: meta.fullName,
      }));
      showToast(`Đã đẩy đơn ${order.id} sang ${meta.fullName} (${res.trackingCode}).`);
    } catch (err) {
      const errMsg = translateAppError(
        err,
        'Đơn vị vận chuyển từ chối tạo vận đơn. Vui lòng kiểm tra thông tin người nhận/địa chỉ rồi thử lại.'
      );
      const errPatch = {
        carrierPushStatus: 'failed',
        carrierPushError: errMsg,
      };
      onLocalOrderPatch?.(order.id, errPatch);
      setDetailOrder((prev) => (prev && prev.id === order.id ? { ...prev, ...errPatch } : prev));
      showToast(`Không thể đẩy ${meta.fullName}: ${errMsg}`, 'err');
    } finally {
      setCarrierPushingId('');
    }
  };

  const handleSyncCarrierOrders = async (carrierKey = 'vtp', targetOrderIds = []) => {
    const meta = CARRIER_META[carrierKey] || CARRIER_META.vtp;
    if (carrierSyncing) return;
    if (isDemoMode || !user?.uid || !wsId) {
      showToast(`Vui lòng đăng nhập tài khoản cửa hàng để đồng bộ ${meta.fullName}.`, 'err');
      return;
    }
    if (!workspace?.[meta.connectedFlag]) {
      showToast(`Chưa kết nối ${meta.fullName}. Vào Thiết lập / Vận chuyển để nhập Token.`, 'err');
      return;
    }
    const ids = Array.isArray(targetOrderIds) ? targetOrderIds.filter(Boolean) : [];
    setCarrierSyncing(meta.key);
    try {
      const res =
        meta.key === 'ghn'
          ? await syncGhnOrders(user, wsId, ids)
          : meta.key === 'ghtk'
          ? await syncGhtkOrders(user, wsId, ids)
          : await syncVtpOrders(user, wsId, ids);
      const syncedList = Array.isArray(res?.results) ? res.results : [];
      syncedList.forEach((item) => {
        if (!item?.orderId) return;
        const syncPatch = {
          ...(item.shippingStatus ? { shippingStatus: item.shippingStatus } : {}),
          ...(item.carrierStatus ? { carrierStatus: item.carrierStatus } : {}),
          ...(item.carrierStatusCode !== undefined ? { carrierStatusCode: item.carrierStatusCode } : {}),
          ...(item.stockRestored ? { stockRestored: true } : {}),
          ...(item.codSettled ? { codStatus: 'received' } : {}),
          carrierSyncedAt: new Date().toISOString(),
        };
        onLocalOrderPatch?.(item.orderId, syncPatch);
        setDetailOrder((prev) =>
          prev && prev.id === item.orderId ? { ...prev, ...syncPatch } : prev
        );
      });
      const errCount = Array.isArray(res?.errors) ? res.errors.length : 0;
      showToast(
        `Đã đồng bộ ${res?.synced ?? syncedList.length} đơn ${meta.fullName}${errCount > 0 ? ` (${errCount} lỗi)` : ''}.`
      );
    } catch (err) {
      showToast(`Lỗi đồng bộ ${meta.fullName}: ${translateAppError(err)}`, 'err');
    } finally {
      setCarrierSyncing('');
    }
  };

  const openPrintReceipt = (order, explicitDocType = '', extraDocData = null) => {
    if (!order && !extraDocData) return;
    const docType = explicitDocType || resolveOrderDocType(order);
    setPrintOrderModal({ order, docType, docData: extraDocData });
  };

  const handlePrintLabels = (order) => {
    if (!order) return;
    if (typeof onPrintLabels === 'function') {
      onPrintLabels(order);
      return;
    }
    if (typeof onReprint === 'function') {
      onReprint(order, 'label');
      return;
    }
    openPrintReceipt(order, 'label');
  };

  const handleSendZaloOrder = async (order) => {
    if (!order) return;
    const phone = formatZaloPhone(order.customerPhone);
    if (!phone) {
      showToast('Đơn hàng chưa có số điện thoại khách hợp lệ.', 'err');
      return;
    }
    const shopName = shopBrand?.shopName || workspace?.shopName || '';
    const msg = buildZaloOrderMessage(order, shopName);
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(msg);
        copied = true;
      }
    } catch {}
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = msg;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = Boolean(document.execCommand('copy'));
        document.body.removeChild(ta);
      } catch {}
    }
    if (typeof window !== 'undefined') {
      window.open(`https://zalo.me/${phone}`, '_blank', 'noopener,noreferrer');
    }
    showToast(
      copied
        ? `Đã copy tin nhắn đơn ${order.id} & mở Zalo (${phone}).`
        : `Đã mở Zalo (${phone}) cho đơn ${order.id}.`
    );
  };

  const importPreview = useMemo(
    () =>
      parseEcommerceOrdersExcel(importRawRows, {
        products,
        existingOrders: orders,
        defaultChannel: importChannelOverride,
      }),
    [importRawRows, products, orders, importChannelOverride]
  );

  const handleExcelImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheetName = wb.SheetNames?.[0];
      const ws = firstSheetName ? wb.Sheets[firstSheetName] : null;
      const sheetRows = ws ? XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) : [];
      const preview = parseEcommerceOrdersExcel(sheetRows, {
        products,
        existingOrders: orders,
        defaultChannel: '',
      });
      if (!preview.orders || preview.orders.length === 0) {
        showToast('Không nhận diện được dữ liệu đơn hàng hợp lệ trong file Excel.', 'err');
        return;
      }
      setImportFileName(file.name || 'don-san-tmdt.xlsx');
      setImportRawRows(sheetRows);
      setImportChannelOverride('');
      setImportDeductStock(true);
      setImportReconcileCashbook(true);
      setImportDrawerOpen(true);
    } catch (err) {
      showToast(`Không thể đọc file Excel: ${translateAppError(err)}`, 'err');
    }
  };

  const handleConfirmExcelImport = async (e) => {
    e.preventDefault();
    if (importingExcel) return;
    const newOrders = Array.isArray(importPreview?.newOrders) ? importPreview.newOrders : [];
    if (newOrders.length === 0) {
      showToast('Không có đơn hàng mới nào để nhập.', 'err');
      return;
    }
    const lockedOrder = newOrders.find((o) =>
      isDateLocked(o.date || o.dateStr, resolvedSecurityConfig)
    );
    if (lockedOrder) {
      showToast(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      return;
    }

    setImportingExcel(true);
    try {
      const now = new Date();
      const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const ordersToCreate = [];
      const cashbookToCreate = [];
      const stateById = Object.fromEntries(
        Object.entries(productsById).map(([k, v]) => [k, { ...v }])
      );
      const productPatchesMap = new Map();

      newOrders.forEach((rawOrder) => {
        const { isDuplicate: _omitDup, ...cleanOrder } = rawOrder;
        const orderId = generateRecordId('DH');
        const status =
          cleanOrder.shippingStatus === 'cancelled'
            ? 'cancelled'
            : cleanOrder.shippingStatus === 'returned'
            ? 'refunded'
            : 'paid';
        const stockRestored =
          cleanOrder.shippingStatus === 'cancelled' || cleanOrder.shippingStatus === 'returned';

        let finalItems = Array.isArray(cleanOrder.items) ? cleanOrder.items : [];
        if (importDeductStock && !stockRestored && finalItems.length > 0) {
          const matchedForOrder = finalItems.filter((it) => it?.matched && it?.id);
          if (matchedForOrder.length > 0) {
            const { itemsWithLots, productUpdates } = computeOrderStockDeductionUpdates(
              matchedForOrder,
              stateById
            );
            let mIdx = 0;
            finalItems = finalItems.map((it) =>
              it?.matched && it?.id ? itemsWithLots[mIdx++] || it : it
            );
            productUpdates.forEach((pu) => {
              stateById[pu.id] = { ...stateById[pu.id], ...pu };
              productPatchesMap.set(pu.id, pu);
            });
          }
        }

        const finalOrder = {
          ...cleanOrder,
          items: finalItems,
          id: orderId,
          isDemo: false,
          active: cleanOrder.shippingStatus !== 'cancelled',
          timeStr: cleanOrder.timeStr || nowTimeStr,
          branchId: branchId || '',
          cashierId: user?.uid || '',
          cashierName: user?.displayName || '',
          status,
          stockRestored,
          source: 'excel_import',
        };
        ordersToCreate.push(finalOrder);

        if (
          importReconcileCashbook &&
          finalOrder.shippingStatus === 'completed' &&
          Number(finalOrder.netRevenue) > 0
        ) {
          cashbookToCreate.push({
            id: generateRecordId('TXN'),
            isDemo: false,
            active: true,
            type: 'in',
            category: 'T01 - Doanh thu sàn TMĐT',
            title: `Doanh thu sàn ${finalOrder.channel || 'TMĐT'} (${finalOrder.platformOrderId || orderId})`,
            partner: finalOrder.customerName || finalOrder.channel || 'Sàn TMĐT',
            refOrderId: orderId,
            orderId,
            branchId: branchId || '',
            amount: Number(finalOrder.netRevenue) || 0,
            includeInPnl: false,
            source: 'pos_order',
            date: finalOrder.date,
            dateStr: finalOrder.dateStr,
          });
        }
      });

      const productPatches = Array.from(productPatchesMap.values());

      if (!isDemoMode && wsId) {
        const ops = [];
        ordersToCreate.forEach((ord) => {
          ops.push({
            kind: 'set',
            ref: doc(db, 'webapp_workspaces', wsId, 'orders', ord.id),
            data: { ...ord, createdAt: serverTimestamp() },
          });
        });
        cashbookToCreate.forEach((txn) => {
          ops.push({
            kind: 'set',
            ref: doc(db, 'webapp_workspaces', wsId, 'cashbook', txn.id),
            data: { ...txn, createdAt: serverTimestamp() },
          });
        });
        productPatches.forEach((pp) => {
          ops.push({
            kind: 'update',
            ref: doc(db, 'webapp_workspaces', wsId, 'products', pp.id),
            data: {
              stock: pp.stock,
              ...(pp.variants ? { variants: pp.variants } : {}),
              ...(pp.lots ? { lots: pp.lots } : {}),
              updatedAt: serverTimestamp(),
            },
          });
        });

        const CHUNK_SIZE = 400;
        for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
          const chunk = ops.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          chunk.forEach((op) => {
            if (op.kind === 'set') {
              batch.set(op.ref, op.data);
            } else {
              batch.update(op.ref, op.data);
            }
          });
          await batch.commit();
        }
      }

      ordersToCreate.forEach((ord) => onLocalOrderAdd?.(ord));
      productPatches.forEach((pp) =>
        onLocalProductPatch?.(pp.id, {
          stock: pp.stock,
          ...(pp.variants ? { variants: pp.variants } : {}),
          ...(pp.lots ? { lots: pp.lots } : {}),
        })
      );
      cashbookToCreate.forEach((txn) => onLocalCashbookAdd?.(txn));

      const dupCount = importPreview?.duplicateOrders?.length || 0;
      setImportDrawerOpen(false);
      setImportRawRows([]);
      setImportFileName('');
      showToast(
        `Đã nhập ${ordersToCreate.length} đơn sàn TMĐT${dupCount > 0 ? ` (bỏ qua ${dupCount} đơn trùng)` : ''}.`
      );
    } catch (err) {
      showToast(`Lỗi nhập đơn từ Excel: ${translateAppError(err)}`, 'err');
    } finally {
      setImportingExcel(false);
    }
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
        const restoreUpdates = computeOrderStockRestoreUpdates(order.items || [], byId, order.id);
        restoreUpdates.forEach((ru) => {
          onLocalProductPatch(ru.id, {
            stock: ru.stock,
            ...(ru.variants ? { variants: ru.variants } : {}),
            ...(ru.lots ? { lots: ru.lots } : {}),
            ...(ru.serials ? { serials: ru.serials } : {}),
          });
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

      let carrierCancelNote = '';
      let carrierCancelFailed = false;
      if (
        nextStatus === 'cancelled' &&
        !isDemoMode &&
        wsId &&
        user?.uid &&
        String(order.trackingCode || '').trim()
      ) {
        const cKey = resolveOrderCarrierKey(order);
        const cMeta = cKey && cKey !== 'vtp' ? CARRIER_META[cKey] : null;
        if (cMeta && workspace?.[cMeta.connectedFlag]) {
          try {
            if (cMeta.key === 'ghtk') await cancelGhtkOrder(user, wsId, order.id, order.trackingCode);
            else if (cMeta.key === 'ghn') await cancelGhnOrder(user, wsId, order.id, order.trackingCode);
            else await cancelVtpOrder(user, wsId, order.id, order.trackingCode);
            patch.carrierStatus = 'Đã hủy';
            patch.carrierSyncedAt = new Date().toISOString();
            carrierCancelNote = ` & ${cMeta.shortLabel}`;
          } catch (cancelErr) {
            carrierCancelFailed = true;
            carrierCancelNote = ` (chưa hủy được bên ${cMeta.shortLabel}: ${translateAppError(cancelErr, 'Thử hủy trực tiếp trên ĐVVC')})`;
          }
        }
      }

      onLocalOrderPatch?.(order.id, patch);
      setDetailOrder((prev) => (prev && prev.id === order.id ? { ...prev, ...patch } : prev));
      showToast(
        shouldRestoreLocal
          ? `Đã hủy đơn ${order.id}${carrierCancelNote} và tự động hoàn tồn kho.`
          : `Đã cập nhật trạng thái đơn ${order.id}${carrierCancelNote}.`,
        carrierCancelFailed ? 'err' : 'ok'
      );
    } catch (err) {
      showToast(`Lỗi cập nhật đơn: ${translateAppError(err)}`, 'err');
    } finally {
      setBusyOrderId('');
    }
  };

  const handleTicketStatusChange = async (order, nextTicketStatus) => {
    if (!order || !nextTicketStatus || busyOrderId) return;
    setOpenMenuId(null);
    if (isDateLocked(order.date || order.dateStr || order.createdAt, resolvedSecurityConfig)) {
      showToast(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      return;
    }
    const prevTicketStatus = order.ticketStatus || '';
    const patch = { ticketStatus: nextTicketStatus };
    setBusyOrderId(order.id);
    onLocalOrderPatch?.(order.id, patch);
    setDetailOrder((prev) => (prev && prev.id === order.id ? { ...prev, ...patch } : prev));
    setDetailDraft((prev) => (detailOrder?.id === order.id ? { ...prev, ticketStatus: nextTicketStatus } : prev));
    try {
      const res = await updateOrderTicketStatusTransaction({
        wsId,
        order,
        nextTicketStatus,
        products,
        isDemoMode,
      });
      if (Array.isArray(res?.updatedProducts) && res.updatedProducts.length > 0) {
        res.updatedProducts.forEach((up) => {
          onLocalProductPatch?.(up.id, { serials: up.serials });
        });
      }
      const stObj = TICKET_STATUSES.find((s) => s.id === nextTicketStatus);
      showToast(`Đã chuyển phiếu ${order.id} sang "${stObj?.label || nextTicketStatus}".`);
    } catch (err) {
      const rollbackPatch = { ticketStatus: prevTicketStatus };
      onLocalOrderPatch?.(order.id, rollbackPatch);
      setDetailOrder((prev) => (prev && prev.id === order.id ? { ...prev, ...rollbackPatch } : prev));
      setDetailDraft((prev) => (detailOrder?.id === order.id ? { ...prev, ticketStatus: prevTicketStatus } : prev));
      showToast(`Lỗi cập nhật phiếu nhận: ${translateAppError(err)}`, 'err');
    } finally {
      setBusyOrderId('');
    }
  };

  const handleCancelAndArchiveOrder = async (order) => {
    if (!order || busyOrderId) return;
    if (isDateLocked(order.date || order.dateStr || order.createdAt, resolvedSecurityConfig)) {
      showToast(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      return;
    }
    setBusyOrderId(order.id);
    const shouldRestoreLocal = !order.stockRestored && Array.isArray(order.items) && order.items.length > 0;
    const linkedCashbookIds = (cashbook || [])
      .filter(
        (c) =>
          c &&
          (c.refOrderId === order.id ||
            c.orderId === order.id ||
            (order.cashbookEntryId && c.id === order.cashbookEntryId))
      )
      .map((c) => c.id);

    try {
      await deleteOrderTransaction({
        wsId,
        order,
        linkedCashbookIds,
        isDemoMode,
      });

      if (shouldRestoreLocal && typeof onLocalProductPatch === 'function') {
        const byId = Object.fromEntries((products || []).map((p) => [p.id, p]));
        const restoreUpdates = computeOrderStockRestoreUpdates(order.items || [], byId, order.id);
        restoreUpdates.forEach((ru) => {
          onLocalProductPatch(ru.id, {
            stock: ru.stock,
            ...(ru.variants ? { variants: ru.variants } : {}),
            ...(ru.lots ? { lots: ru.lots } : {}),
            ...(ru.serials ? { serials: ru.serials } : {}),
          });
        });
      }

      linkedCashbookIds.forEach((cid) => onLocalCashbookDelete?.(cid));
      const cancelPatch = {
        status: 'cancelled',
        shippingStatus: 'cancelled',
        active: false,
        deletedAtMs: Date.now(),
        stockRestored: Boolean(order.stockRestored) || shouldRestoreLocal,
        ...(order.paymentMethod === 'cod' ? { codStatus: 'failed' } : {}),
      };
      onLocalOrderPatch?.(order.id, cancelPatch);
      if (detailOrder?.id === order.id) setDetailOrder(null);
      showToast(
        shouldRestoreLocal
          ? `Đã hủy & ẩn đơn ${order.id}, tự động hoàn lại tồn kho.`
          : `Đã hủy & ẩn đơn ${order.id} (xem lại trong bộ lọc Đã hủy).`,
        'ok'
      );
    } catch (err) {
      showToast(`Lỗi hủy đơn: ${translateAppError(err)}`, 'err');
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
          isDemo: false,
          active: true,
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
      showToast(`Lỗi xác nhận COD: ${translateAppError(err)}`, 'err');
    } finally {
      setBusyOrderId('');
    }
  };

  const historyDaysLimit = Number(limits?.historyDaysLimit || 0);
  const shouldEnforceHistoryWindow =
    !isDemoMode && workspace?.demoCleared !== false && historyDaysLimit > 0;

  const isOpenOrderOutsideHistory = (o) => {
    if (!o || o.active === false || Boolean(o.deletedAt || o.deletedAtMs)) return false;
    if (
      o.status === 'cancelled' ||
      o.shippingStatus === 'cancelled' ||
      o.status === 'refunded' ||
      o.shippingStatus === 'returned'
    ) {
      return false;
    }
    return (
      o.status === 'unpaid' ||
      Number(o.debtAmount) > 0 ||
      (o.paymentMethod === 'debt' && o.status !== 'paid') ||
      o.shippingStatus === 'new' ||
      o.shippingStatus === 'shipping' ||
      o.codStatus === 'pending' ||
      o.codStatus === 'overdue'
    );
  };

  const { visibleOrdersPool, hiddenByHistoryCount } = useMemo(() => {
    const raw = Array.isArray(orders) ? orders : [];
    if (!shouldEnforceHistoryWindow) {
      return { visibleOrdersPool: raw, hiddenByHistoryCount: 0 };
    }
    const kept = [];
    let hidden = 0;
    for (const o of raw) {
      if (!o || o.isDemo === true || isWithinHistoryWindow(o, limits) || isOpenOrderOutsideHistory(o)) {
        kept.push(o);
      } else {
        hidden += 1;
      }
    }
    return { visibleOrdersPool: kept, hiddenByHistoryCount: hidden };
  }, [orders, shouldEnforceHistoryWindow, limits]);

  const ecomSummary = useMemo(() => {
    let shippingCount = 0;
    let pendingCodAmount = 0;
    let overdueCodCount = 0;
    (visibleOrdersPool || []).forEach((o) => {
      const isInactive =
        !o ||
        o.active === false ||
        Boolean(o.deletedAt || o.deletedAtMs) ||
        o.status === 'cancelled' ||
        o.shippingStatus === 'cancelled' ||
        o.status === 'refunded' ||
        o.shippingStatus === 'returned';
      if (isInactive) return;
      if (o.shippingStatus === 'shipping') shippingCount += 1;
      const codInfo = getCodStatusInfo(o, todayKey);
      if (codInfo.code === 'pending' || codInfo.code === 'overdue') {
        pendingCodAmount += Math.max(0, Number(o.total || 0) - Number(o.platformFee || 0));
      }
      if (codInfo.code === 'overdue') overdueCodCount += 1;
    });
    return { shippingCount, pendingCodAmount, overdueCodCount };
  }, [visibleOrdersPool, todayKey]);

  const pendingCodOrders = useMemo(() => {
    return (visibleOrdersPool || []).filter((o) => {
      if (
        !o ||
        o.active === false ||
        Boolean(o.deletedAt || o.deletedAtMs) ||
        o.status === 'cancelled' ||
        o.shippingStatus === 'cancelled' ||
        o.status === 'refunded' ||
        o.shippingStatus === 'returned'
      ) {
        return false;
      }
      const info = getCodStatusInfo(o, todayKey);
      return info.code === 'pending' || info.code === 'overdue';
    });
  }, [visibleOrdersPool, todayKey]);

  const paymentAccounts = useMemo(
    () =>
      Array.isArray(catalogs?.paymentAccounts) && catalogs.paymentAccounts.length
        ? catalogs.paymentAccounts
        : [{ id: 'bank', label: 'Tài khoản VietQR chính' }, { id: 'cash', label: 'Tiền mặt tại két' }],
    [catalogs]
  );

  const openDetailDrawer = (o) => {
    setOpenMenuId(null);
    const computedW = resolveOrderWeightGram(o, productsById);
    const initialW = Number(o.weightGram) > 0 ? Number(o.weightGram) : computedW;
    let initProv = String(o.shippingProvince || '').trim();
    let initWard = String(o.shippingWard || '').trim();
    let initDetail = '';
    if (initProv || initWard) {
      initDetail =
        o.shippingAddressDetail !== undefined &&
        o.shippingAddressDetail !== null &&
        String(o.shippingAddressDetail).trim() !== ''
          ? String(o.shippingAddressDetail).trim()
          : extractAddressDetailFromFull(o.shippingAddress || '', initWard, initProv);
    } else if (o.shippingAddress) {
      const parsed = parseLegacyShippingAddress(o.shippingAddress);
      initProv = parsed.shippingProvince;
      initWard = parsed.shippingWard;
      initDetail = parsed.shippingAddressDetail;
    }
    setDetailOrder(o);
    setBatchFormOpen(false);
    setBatchDate(formatDateVN(getTodayKey()));
    setBatchDriver('');
    setBatchNote('');
    const initProgress = computeOrderDeliveryProgress(o);
    const initQtyMap = {};
    initProgress.itemProgress.forEach((ip) => {
      initQtyMap[ip.key] = ip.remainingQty > 0 ? String(ip.remainingQty) : '0';
    });
    setBatchQtyMap(initQtyMap);
    setDetailDraft({
      customerName: o.customerName || '',
      customerPhone: o.customerPhone || '',
      shippingProvince: initProv,
      shippingWard: initWard,
      shippingAddressDetail: initDetail,
      shippingAddress: o.shippingAddress || '',
      channel: o.channel || (o.orderMode === 'delivery' ? 'Online' : 'Tại quầy'),
      platformOrderId: o.platformOrderId || '',
      platformCommissionPct:
        o.platformCommissionPct !== undefined && o.platformCommissionPct !== null && o.platformCommissionPct !== ''
          ? String(o.platformCommissionPct)
          : '',
      carrier: o.carrier || '',
      trackingCode: o.trackingCode || '',
      expectedCodDate: formatDateVN(o.expectedCodDate || ''),
      platformFee: String(Number(o.platformFee || 0) || ''),
      weightGram: String(initialW),
      note: o.note || '',
      ticketStatus: o.ticketStatus || '',
      returnDate: formatDateVN(o.returnDate || ''),
      returnTime: o.returnTime || '',
      conditionNotes: o.conditionNotes || '',
      giftCardNote: o.giftCardNote || '',
      sampleImageUrl: o.sampleImageUrl || '',
      progressStage: o.progressStage || 'deposit',
      contractMilestones: normalizeContractMilestones(o.contractMilestones || []),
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
    const cleanReturnDate = formatDateVN(String(detailDraft.returnDate || '').trim());
    const cleanReturnTime = String(detailDraft.returnTime || '').trim();
    const cleanConditionNotes = String(detailDraft.conditionNotes || '').trim().slice(0, 500);
    const hasTicketFields = Boolean(
      detailOrder.ticketStatus ||
        detailDraft.ticketStatus ||
        cleanReturnDate ||
        cleanReturnTime ||
        cleanConditionNotes
    );
    const cleanGiftNote = String(detailDraft.giftCardNote || '').trim().slice(0, 1000);
    const cleanSampleImg = sanitizeSampleImageUrl(detailDraft.sampleImageUrl || '', MAX_SAMPLE_IMAGE_CHARS);
    const cleanMilestones = normalizeContractMilestones(detailDraft.contractMilestones || []);
    const rawFee = Number(String(detailDraft.platformFee || '').replace(/[^\d]/g, '')) || 0;
    const rawCommPct = Math.max(0, Math.min(100, Number(detailDraft.platformCommissionPct) || 0));
    const commCalc =
      rawCommPct > 0
        ? computeFoodAppCommission(detailOrder.total || 0, rawCommPct)
        : null;
    const resolvedPlatformFee = commCalc && rawFee <= 0 ? commCalc.platformFee : rawFee;
    const resolvedNetRevenue = Math.max(0, Math.round((Number(detailOrder.total) || 0) - resolvedPlatformFee));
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
      ...(rawCommPct > 0 || detailOrder.platformCommissionPct !== undefined
        ? { platformCommissionPct: rawCommPct }
        : {}),
      ...(resolvedPlatformFee > 0 || detailOrder.netRevenue !== undefined || rawCommPct > 0
        ? { netRevenue: resolvedNetRevenue }
        : {}),
      carrier: detailDraft.carrier,
      trackingCode: detailDraft.trackingCode.trim(),
      expectedCodDate: toIsoDate(detailDraft.expectedCodDate),
      platformFee: resolvedPlatformFee,
      weightGram: Math.max(0, Number(detailDraft.weightGram) || resolveOrderWeightGram(detailOrder, productsById)),
      note: detailDraft.note.trim(),
      giftCardNote: cleanGiftNote,
      sampleImageUrl: cleanSampleImg,
      ...(cleanMilestones.length > 0 || detailOrder.contractMilestones?.length > 0
        ? {
            contractMilestones: cleanMilestones,
            progressStage: detailDraft.progressStage || 'deposit',
          }
        : detailDraft.progressStage && detailOrder.progressStage
        ? { progressStage: detailDraft.progressStage }
        : {}),
      ...(hasTicketFields
        ? {
            ticketStatus: detailDraft.ticketStatus || detailOrder.ticketStatus || 'received',
            returnDate: cleanReturnDate,
            returnTime: cleanReturnTime,
            conditionNotes: cleanConditionNotes,
          }
        : {}),
    };
    try {
      validateOrderPayloadSize({ ...detailOrder, ...patch });
      if (!isDemoMode && wsId) {
        await updateOrderDetails(wsId, detailOrder.id, patch);
      }
      onLocalOrderPatch?.(detailOrder.id, patch);
      setDetailOrder((prev) => (prev ? { ...prev, ...patch } : null));
      showToast(`Đã cập nhật chi tiết đơn ${detailOrder.id}.`);
      setDetailOrder(null);
    } catch (err) {
      showToast(`Lỗi cập nhật đơn: ${translateAppError(err)}`, 'err');
    } finally {
      setSavingDetail(false);
    }
  };

  const handleConfirmMilestonePayment = async () => {
    if (!detailOrder || !confirmMilestone || milestoneBusy) return;
    setMilestoneBusy(true);
    try {
      const linkedDebts = (cashbook || []).filter(
        (c) => c && c.type === 'debt' && (c.refOrderId === detailOrder.id || c.orderId === detailOrder.id)
      );
      const res = await recordContractMilestonePayment({
        user,
        wsId,
        order: {
          ...detailOrder,
          contractMilestones: normalizeContractMilestones(
            detailDraft.contractMilestones || detailOrder.contractMilestones || []
          ),
          progressStage: detailDraft.progressStage || detailOrder.progressStage || 'deposit',
        },
        milestoneId: confirmMilestone.id,
        paymentMethod: milestonePayMethod,
        accountLabel:
          milestonePayMethod === 'vietqr' || milestonePayMethod === 'card'
            ? 'Tài khoản VietQR chính'
            : 'Tiền mặt tại két',
        collectorName: user?.displayName || 'Thu ngân',
        linkedDebtIds: linkedDebts.map((d) => d.id),
        isDemoMode,
      });
      const orderPatch = {
        contractMilestones: res.order.contractMilestones,
        progressStage: res.order.progressStage,
        paidAmount: res.order.paidAmount,
        debtAmount: res.order.debtAmount,
        status: res.order.status,
      };
      onLocalOrderPatch?.(detailOrder.id, orderPatch);
      setDetailOrder((prev) => (prev ? { ...prev, ...orderPatch } : null));
      setDetailDraft((d) => ({
        ...d,
        contractMilestones: res.order.contractMilestones,
        progressStage: res.order.progressStage,
      }));
      if (res.txnEntry) {
        onLocalCashbookAdd?.(res.txnEntry);
      }
      (res.debtUpdates || []).forEach((du) => {
        const existingDebt = linkedDebts.find((d) => d.id === du.id);
        const remAmt = Number(du.remainingAmount ?? du.amount ?? 0);
        onLocalCashbookDelete?.(du.id);
        if (remAmt > 0 && existingDebt) {
          onLocalCashbookAdd?.({
            ...existingDebt,
            amount: remAmt,
            paidAmount: du.paidAmount ?? existingDebt.paidAmount ?? 0,
            status: 'partial',
          });
        }
      });
      setConfirmMilestone(null);
      showToast(
        `Đã thu đợt "${confirmMilestone.name}" (${formatVnd(confirmMilestone.amount)}) & ghi nhận Sổ Thu–Chi.`
      );
    } catch (err) {
      showToast(`Không thể ghi nhận thu đợt: ${translateAppError(err)}`, 'err');
    } finally {
      setMilestoneBusy(false);
    }
  };

  const handleRecordDeliveryBatch = async () => {
    if (!detailOrder || batchDeliveryBusy) return;
    const progress = computeOrderDeliveryProgress(detailOrder);
    const items = progress.itemProgress
      .map((ip) => {
        const wanted = Math.max(0, Math.min(ip.remainingQty, Number(batchQtyMap[ip.key]) || 0));
        return wanted > 0
          ? {
              productId: ip.productId,
              name: ip.name,
              variantName: ip.variantName || '',
              qty: wanted,
            }
          : null;
      })
      .filter(Boolean);
    if (items.length === 0) {
      showToast('Vui lòng nhập số lượng giao > 0 cho ít nhất 1 sản phẩm còn lại.', 'err');
      return;
    }
    setBatchDeliveryBusy(true);
    try {
      const res = await recordOrderDeliveryBatch({
        user,
        wsId,
        order: detailOrder,
        batch: {
          date: batchDate.trim() || formatDateVN(getTodayKey()),
          driverName: batchDriver.trim(),
          note: batchNote.trim(),
          items,
        },
        isDemoMode,
      });
      const patch = {
        deliveryBatches: res.deliveryBatches,
        shippingStatus: res.shippingStatus,
      };
      onLocalOrderPatch?.(detailOrder.id, patch);
      const nextOrder = { ...detailOrder, ...patch };
      setDetailOrder(nextOrder);
      const nextProg = computeOrderDeliveryProgress(nextOrder);
      const nextMap = {};
      nextProg.itemProgress.forEach((ip) => {
        nextMap[ip.key] = ip.remainingQty > 0 ? String(ip.remainingQty) : '0';
      });
      setBatchQtyMap(nextMap);
      setBatchDriver('');
      setBatchNote('');
      setBatchFormOpen(false);
      showToast(`Đã ghi nhận Đợt ${res.batch.batchNo} (${items.length} dòng sản phẩm).`);
    } catch (err) {
      showToast(`Không thể ghi nhận đợt giao: ${translateAppError(err)}`, 'err');
    } finally {
      setBatchDeliveryBusy(false);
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
          isDemo: false,
          active: true,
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
      showToast(`Lỗi đối soát COD: ${translateAppError(err)}`, 'err');
    } finally {
      setBatchBusy(false);
    }
  };

  const openQuickCreateDrawer = () => {
    setCreateDrawerOpen(true);
  };

  const recalcQuickCartFee = () => {};

  const handleAddQuickItem = () => {
    const prod = sellableProducts.find((p) => p.id === cProdId);
    if (!prod) return;
    const qtyNum = Math.max(1, Number(cQty) || 1);
    const activeVariants = Array.isArray(prod.variants)
      ? prod.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
      : [];
    const chosenVar = quickOrderDraft.cVariantId
      ? activeVariants.find((v) => (v.id || v.name) === quickOrderDraft.cVariantId)
      : null;
    const baseUnitPrice =
      cChannel === 'Khách sỉ / Đại lý' && Number(prod.wholesalePrice) > 0
        ? Number(prod.wholesalePrice)
        : Number(prod.price) || 0;
    const unitPrice = chosenVar
      ? chosenVar.price !== undefined && chosenVar.price !== null && chosenVar.price !== ''
        ? Number(chosenVar.price) || 0
        : baseUnitPrice + (Number(chosenVar.extraPrice) || 0)
      : baseUnitPrice;
    const unitWeight = Number(prod.weightGram) > 0 ? Number(prod.weightGram) : 250;
    const varKey = chosenVar ? chosenVar.id || chosenVar.name || '' : '';
    const varName = chosenVar
      ? chosenVar.name || [chosenVar.size, chosenVar.color].filter(Boolean).join(' / ')
      : '';
    updateQuickOrderDraft((prev) => {
      const prevCart = Array.isArray(prev.cCart) ? prev.cCart : [];
      const idx = prevCart.findIndex(
        (x) => x.id === prod.id && String(x.variantId || x.variantName || '') === String(varKey)
      );
      const next =
        idx >= 0
          ? prevCart.map((x, i) => (i === idx ? { ...x, qty: x.qty + qtyNum } : x))
          : [
              ...prevCart,
              {
                id: prod.id,
                name: prod.displayName || prod.name,
                price: unitPrice,
                qty: qtyNum,
                weightGram: unitWeight,
                ...(chosenVar
                  ? {
                      variantId: chosenVar.id || '',
                      variantName: varName,
                      size: chosenVar.size || '',
                      color: chosenVar.color || '',
                    }
                  : {}),
              },
            ];
      recalcQuickCartFee(next, prev.cChannel);
      return {
        ...prev,
        cCart: next,
        cQty: '1',
        ...(!prev.cWeightManual ? { cWeightGram: String(computeCartWeightGram(next)) } : {}),
      };
    });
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
      const activeVariants = Array.isArray(prod.variants)
        ? prod.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
        : [];
      const chosenVar = quickOrderDraft.cVariantId
        ? activeVariants.find((v) => (v.id || v.name) === quickOrderDraft.cVariantId)
        : null;
      const baseUnitPrice = cChannel === 'Khách sỉ / Đại lý' && Number(prod.wholesalePrice) > 0 ? Number(prod.wholesalePrice) : Number(prod.price) || 0;
      const unitPrice = chosenVar
        ? chosenVar.price !== undefined && chosenVar.price !== null && chosenVar.price !== ''
          ? Number(chosenVar.price) || 0
          : baseUnitPrice + (Number(chosenVar.extraPrice) || 0)
        : baseUnitPrice;
      const unitWeight = Number(prod.weightGram) > 0 ? Number(prod.weightGram) : 250;
      const varName = chosenVar
        ? chosenVar.name || [chosenVar.size, chosenVar.color].filter(Boolean).join(' / ')
        : '';
      orderItems = [
        {
          id: prod.id,
          name: prod.displayName || prod.name,
          price: unitPrice,
          qty: qtyNum,
          weightGram: unitWeight,
          ...(chosenVar
            ? {
                variantId: chosenVar.id || '',
                variantName: varName,
                size: chosenVar.size || '',
                color: chosenVar.color || '',
              }
            : {}),
        },
      ];
    }
    const baseOrderItems = orderItems.map((it) => ({
      ...it,
      ...(it.variantId ? { variantId: it.variantId } : {}),
      ...(it.variantName ? { variantName: it.variantName } : {}),
      ...(it.size ? { size: it.size } : {}),
      ...(it.color ? { color: it.color } : {}),
      ...(Array.isArray(it.lotAllocations) && it.lotAllocations.length > 0
        ? { lotAllocations: it.lotAllocations }
        : {}),
    }));
    const productsById = Object.fromEntries((products || []).map((p) => [p.id, p]));
    const { itemsWithLots: normalizedOrderItems, productUpdates } = computeOrderStockDeductionUpdates(
      baseOrderItems,
      productsById
    );
    const subtotal = normalizedOrderItems.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
    const discountNum = Math.min(subtotal, Number(String(cDiscount || '').replace(/[^\d]/g, '')) || 0);
    const surchargeNum = Number(String(cSurcharge || '').replace(/[^\d]/g, '')) || 0;
    const total = Math.max(0, subtotal - discountNum + surchargeNum);
    const feeNum = Number(String(cPlatformFee || '').replace(/[^\d]/g, '')) || 0;
    const resolvedWeight = Math.max(0, Number(cWeightGram) || computeCartWeightGram(normalizedOrderItems));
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
      isDemo: false,
      active: true,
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
      weightGram: resolvedWeight,
      customerId: matchedPartner?.id || '',
      customerName: cCustName.trim() || 'Khách online',
      customerPhone: cCustPhone.trim(),
      branchId: branchId || '',
      cashierId: user?.uid || '',
      cashierName: user?.displayName || '',
      note: cNote.trim(),
      items: normalizedOrderItems,
      subtotal,
      discount: discountNum,
      surcharge: surchargeNum,
      total,
    };
    if (!isDemoMode && wsId) {
      try {
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'orders', orderId), {
          ...newOrder,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        showToast(translateAppError(err, 'Không thể tạo đơn hàng. Vui lòng thử lại.'), 'err');
        return;
      }
      if (productUpdates.length > 0) {
        await Promise.all(
          productUpdates.map((pp) =>
            saveWorkspaceSubdoc(wsId, 'products', pp, { isDemoMode: false, isUpdate: true }).catch(
              () => {}
            )
          )
        );
      }
      if (resolvedDebt > 0) {
        const debtId = `DEB-${Date.now().toString().slice(-6)}`;
        const debtEntry = {
          id: debtId,
          isDemo: false,
          active: true,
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
        isDemo: false,
        active: true,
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
      productUpdates.forEach((pp) => {
        onLocalProductPatch(pp.id, {
          stock: pp.stock,
          ...(pp.variants ? { variants: pp.variants } : {}),
          ...(pp.lots ? { lots: pp.lots } : {}),
        });
      });
    }
    onLocalOrderAdd?.(newOrder);
    clearQuickOrderDraft();
    setCreateDrawerOpen(false);
    showToast(`Đã tạo đơn ${orderId} (${cChannel}).`);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nowMs = Date.now();
    const list = (visibleOrdersPool || []).filter((o) => {
      const matchMethod = methodFilter === 'ALL' || o.paymentMethod === methodFilter;
      const matchChannel = channelFilter === 'ALL' || (o.channel || 'Tại quầy') === channelFilter;
      const st = o.shippingStatus || 'completed';
      const isCancelledOrder = st === 'cancelled' || o.status === 'cancelled' || o.active === false || Boolean(o.deletedAt || o.deletedAtMs);
      const matchShipping =
        shippingFilter === 'ALL' ||
        (shippingFilter === 'ACTIVE' ? !isCancelledOrder : st === shippingFilter);
      const codInfo = getCodStatusInfo(o, todayKey);
      const matchCod = codFilter === 'ALL' || codInfo.code === codFilter;
      const isDebtOrder =
        o.status !== 'refunded' &&
        o.status !== 'paid' &&
        (Number(o.debtAmount) > 0 || o.status === 'unpaid' || o.paymentMethod === 'debt');
      const isPendingOrder =
        o.status !== 'refunded' &&
        (o.shippingStatus === 'new' || o.shippingStatus === 'shipping' || o.codStatus === 'pending');
      const deadlineAlert = getOrderDeadlineAlert(o, nowMs);
      const isDeadlineOrder = deadlineAlert.level === 'overdue' || deadlineAlert.level === 'due_soon';
      const matchSpecial =
        specialFilter === 'ALL' ||
        (specialFilter === 'debt' && isDebtOrder) ||
        (specialFilter === 'pending' && isPendingOrder) ||
        (specialFilter === 'deadline' && isDeadlineOrder);
      const orderTicketStatus = o.ticketStatus || ((o.returnDate || o.conditionNotes) ? 'received' : '');
      const matchTicket = !showTicketFlow || ticketFilter === 'ALL' || orderTicketStatus === ticketFilter;
      const matchQ =
        !q ||
        (o.id || '').toLowerCase().includes(q) ||
        (o.trackingCode || '').toLowerCase().includes(q) ||
        (o.tripManifestId || '').toLowerCase().includes(q) ||
        (o.contractId || '').toLowerCase().includes(q) ||
        (o.latestExchangeId || o.exchangeTicketId || '').toLowerCase().includes(q) ||
        (Array.isArray(o.deliveryBatches) && o.deliveryBatches.some((b) => (b?.id || '').toLowerCase().includes(q))) ||
        (o.vehiclePlate || '').toLowerCase().includes(q) ||
        (o.platformOrderId || '').toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q) ||
        (o.conditionNotes || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => (it.name || '').toLowerCase().includes(q));
      return matchMethod && matchChannel && matchShipping && matchCod && matchSpecial && matchTicket && matchQ;
    });

    if (!sortCol) return list;
    return [...list].sort((a, b) => {
      const numericCols = ['total', 'platformFee'];
      const va = numericCols.includes(sortCol) ? Number(a[sortCol] || 0) : String(a[sortCol] || '');
      const vb = numericCols.includes(sortCol) ? Number(b[sortCol] || 0) : String(b[sortCol] || '');
      const cmp = typeof va === 'number' ? va - vb : va.localeCompare(vb, 'vi');
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [visibleOrdersPool, query, methodFilter, channelFilter, shippingFilter, codFilter, specialFilter, ticketFilter, showTicketFlow, todayKey, sortCol, sortDir]);

  const tableColCount =
    (showShipping ? 1 : 0) +
    4 +
    (showChannel || showShipping ? 5 : 0) +
    (showTicketFlow ? 1 : 0) +
    3;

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
      <header data-tour="orders-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-52 shrink-0">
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
            stacked
            label="Xử lý"
            value={specialFilter}
            onChange={setSpecialFilter}
            widthClass="w-auto min-w-[96px] max-w-[155px] shrink-0"
            options={[
              { value: 'ALL', label: 'Tất cả đơn' },
              { value: 'debt', label: 'Công nợ cần thu' },
              { value: 'pending', label: 'Đơn chờ xử lý' },
              { value: 'deadline', label: 'Sắp đến hạn / Trễ hạn' },
            ]}
          />

          <FilterDropdown
            stacked
            label="Phương thức"
            value={methodFilter}
            onChange={setMethodFilter}
            widthClass="w-auto min-w-[104px] max-w-[165px] shrink-0"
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
              stacked
              label="Kênh bán"
              value={channelFilter}
              onChange={setChannelFilter}
              widthClass="w-auto min-w-[96px] max-w-[155px] shrink-0"
              options={[
                { value: 'ALL', label: 'Tất cả kênh' },
                ...availableChannelOptions.map((ch) => ({ value: ch, label: ch })),
              ]}
            />
          )}

          {showShipping ? (
            <>
              <FilterDropdown
                stacked
                label="Trạng thái"
                value={shippingFilter}
                onChange={setShippingFilter}
                widthClass="w-auto min-w-[108px] max-w-[165px] shrink-0"
                options={[
                  { value: 'ACTIVE', label: 'Đang hoạt động' },
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  ...SHIPPING_STATUSES.map((s) => ({ value: s.id, label: s.label })),
                ]}
              />
              <FilterDropdown
                stacked
                label="Đối soát COD"
                value={codFilter}
                onChange={setCodFilter}
                widthClass="w-auto min-w-[104px] max-w-[160px] shrink-0"
                options={[
                  { value: 'ALL', label: 'Tất cả COD' },
                  { value: 'pending', label: 'COD chờ về' },
                  { value: 'overdue', label: 'COD quá hạn' },
                  { value: 'received', label: 'Đã nhận COD' },
                  { value: 'failed', label: 'Giao thất bại' },
                ]}
              />
            </>
          ) : (
            <FilterDropdown
              stacked
              label="Trạng thái"
              value={shippingFilter}
              onChange={setShippingFilter}
              widthClass="w-auto min-w-[108px] max-w-[165px] shrink-0"
              options={[
                { value: 'ACTIVE', label: 'Đang hoạt động' },
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'completed', label: 'Hoàn thành' },
                { value: 'cancelled', label: 'Đã hủy' },
              ]}
            />
          )}

          {showTicketFlow && (
            <FilterDropdown
              stacked
              label="Phiếu nhận"
              value={ticketFilter}
              onChange={setTicketFilter}
              widthClass="w-auto min-w-[100px] max-w-[155px] shrink-0"
              options={[
                { value: 'ALL', label: 'Tất cả phiếu' },
                ...TICKET_STATUSES.map((s) => ({ value: s.id, label: s.label })),
              ]}
            />
          )}
        </div>

        <div data-tour="orders-actions" className="flex items-center gap-1.5 shrink-0">
          <span
            className={`text-xs font-light text-slate-900 tabular-nums whitespace-nowrap ${
              showShipping ? 'hidden 2xl:inline' : 'hidden sm:inline'
            }`}
          >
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
            <button
              type="button"
              onClick={openBatchCodDrawer}
              className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-slate-500" />
              <span>
                Đối soát COD{selectedCodIds.length > 0 ? ` (${selectedCodIds.length})` : pendingCodOrders.length > 0 ? ` (${pendingCodOrders.length})` : ''}
              </span>
            </button>
          )}

          <input
            ref={excelImportInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelImportFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setWarrantyDrawerOpen(true)}
            className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
            <span>Tra cứu BH</span>
          </button>

          {hasFleetConsignment && typeof onNavigateTab === 'function' && (
            <button
              type="button"
              onClick={() => onNavigateTab('fleet_consignment')}
              className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
              <span>Đối soát COD / Giao đợt</span>
            </button>
          )}

          {hasRentalDeposit && typeof onNavigateTab === 'function' && (
            <button
              type="button"
              onClick={() => onNavigateTab('rental_contracts')}
              className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
              <span>Hợp đồng</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTripDrawerOpen(true)}
            title="Bảng kê chuyến xe"
            aria-label="Bảng kê chuyến xe"
            className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
          >
            <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
            <span>Bảng kê</span>
          </button>

          <button
            type="button"
            onClick={() => excelImportInputRef.current?.click()}
            title="Nhập Excel sàn"
            aria-label="Nhập Excel sàn"
            className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>Nhập</span>
          </button>

          <button
            type="button"
            onClick={openExportCarrierDrawer}
            title="Xuất Excel ĐVVC"
            aria-label="Xuất Excel ĐVVC"
            className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
            <span>Xuất</span>
          </button>

          {connectedSyncCarriers.map((cm) => {
            const isSyncingThis = carrierSyncing === cm.key;
            return (
              <button
                key={cm.key}
                type="button"
                disabled={Boolean(carrierSyncing)}
                onClick={() => handleSyncCarrierOrders(cm.key)}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isSyncingThis ? 'animate-spin' : ''}`} />
                <span>{isSyncingThis ? `Đang đồng bộ ${cm.shortLabel}...` : cm.syncLabel}</span>
              </button>
            );
          })}

          {hasFoodAppConnected && typeof onSyncFoodApp === 'function' && (
            <button
              type="button"
              disabled={Boolean(isSyncingFoodApp)}
              onClick={() => onSyncFoodApp()}
              className="inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isSyncingFoodApp ? 'animate-spin' : ''}`} />
              <span>{isSyncingFoodApp ? 'Đang đồng bộ Food App...' : 'Đồng bộ Food App'}</span>
            </button>
          )}

          <div ref={actionsRef} className="relative 2xl:hidden">
            <button
              type="button"
              onClick={() => setActionsOpen((o) => !o)}
              className="group h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <span>Thao tác</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-all duration-150 ${
                  actionsOpen ? 'rotate-180 opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              />
            </button>
            {actionsOpen && (
              <div className="absolute right-0 top-10 z-50 w-52 rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14)] py-1 animate-popover-in">
                {showShipping && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsOpen(false);
                      openBatchCodDrawer();
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Wallet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      Đối soát COD{selectedCodIds.length > 0 ? ` (${selectedCodIds.length})` : pendingCodOrders.length > 0 ? ` (${pendingCodOrders.length})` : ''}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    setWarrantyDrawerOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                  <span>Tra cứu bảo hành</span>
                </button>
                {hasFleetConsignment && typeof onNavigateTab === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsOpen(false);
                      onNavigateTab('fleet_consignment');
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                    <span>Đối soát COD / Giao đợt</span>
                  </button>
                )}
                {hasRentalDeposit && typeof onNavigateTab === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsOpen(false);
                      onNavigateTab('rental_contracts');
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                    <span>Hợp đồng</span>
                  </button>
                )}
                <button
                  type="button"
                  title="Bảng kê chuyến xe"
                  onClick={() => {
                    setActionsOpen(false);
                    setTripDrawerOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Truck className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                  <span>Bảng kê</span>
                </button>
                <button
                  type="button"
                  title="Nhập Excel sàn"
                  onClick={() => {
                    setActionsOpen(false);
                    excelImportInputRef.current?.click();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Nhập</span>
                </button>
                <button
                  type="button"
                  title="Xuất Excel ĐVVC"
                  onClick={() => {
                    setActionsOpen(false);
                    openExportCarrierDrawer();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" />
                  <span>Xuất</span>
                </button>
                {connectedSyncCarriers.map((cm) => {
                  const isSyncingThis = carrierSyncing === cm.key;
                  return (
                    <button
                      key={cm.key}
                      type="button"
                      disabled={Boolean(carrierSyncing)}
                      onClick={() => {
                        setActionsOpen(false);
                        handleSyncCarrierOrders(cm.key);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 flex items-center gap-2"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-slate-500 shrink-0 ${isSyncingThis ? 'animate-spin' : ''}`} />
                      <span>{isSyncingThis ? `Đang đồng bộ ${cm.shortLabel}...` : cm.syncLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {showShipping && (
            <button
              type="button"
              onClick={openQuickCreateDrawer}
              title="Tạo đơn giao hàng"
              aria-label="Tạo đơn giao hàng"
              className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {shouldEnforceHistoryWindow && (
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 xl:px-5 py-2 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <span className="text-xs text-slate-700">
            Đang hiển thị dữ liệu <strong>{historyDaysLimit} ngày gần nhất</strong> theo gói hiện tại — Dữ liệu cũ vẫn được lưu trữ an toàn
            {hiddenByHistoryCount > 0 ? ` (đang giữ ${hiddenByHistoryCount} đơn cũ ở kho lưu trữ)` : ''}.
          </span>
          {roleMode === 'owner' && typeof onOpenPricing === 'function' && (
            <button
              type="button"
              onClick={() => onOpenPricing('plus')}
              className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap shrink-0"
            >
              Nâng cấp để xem toàn bộ
            </button>
          )}
        </div>
      )}

      {showShipping && (
        <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
          <div className="px-4 sm:px-5 py-3 flex flex-col justify-center gap-1 min-w-0">
            <p className="text-[11px] font-light text-slate-900 truncate">Tổng đơn hiển thị</p>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="text-base font-bold font-heading text-slate-900 tabular-nums truncate">{filtered.length} đơn</p>
              <div className="text-right text-[11px] leading-tight tabular-nums shrink-0 space-y-0.5">
                <div className="text-slate-700 font-medium">
                  {orders.length > 0 ? `So toàn bộ ${Math.round((filtered.length / orders.length) * 100)}%` : '—'}
                </div>
                <div className="font-light text-slate-500">Tổng {orders.length} đơn</div>
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-5 py-3 flex flex-col justify-center gap-1 min-w-0">
            <p className="text-[11px] font-light text-slate-900 truncate">Đang giao hàng</p>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="text-base font-bold font-heading text-sky-700 tabular-nums truncate">{ecomSummary.shippingCount} đơn</p>
              <div className="text-right text-[11px] leading-tight tabular-nums shrink-0 space-y-0.5">
                <div className="text-slate-700 font-medium">
                  {filtered.length > 0 ? `So đơn lọc ${Math.round((ecomSummary.shippingCount / filtered.length) * 100)}%` : '—'}
                </div>
                <div className="font-light text-slate-500">Đang vận chuyển</div>
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-5 py-3 flex flex-col justify-center gap-1 min-w-0">
            <p className="text-[11px] font-light text-slate-900 truncate">Tiền COD chờ về</p>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums truncate">{formatVnd(ecomSummary.pendingCodAmount)}</p>
              <div className="text-right text-[11px] leading-tight tabular-nums shrink-0 space-y-0.5">
                <div className="text-slate-700 font-medium">
                  {pendingCodOrders.length} đơn COD
                </div>
                <div className="font-light text-slate-500">Chờ ĐVVC đối soát</div>
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-5 py-3 flex flex-col justify-center gap-1 min-w-0">
            <p className="text-[11px] font-light text-slate-900 truncate">COD quá hạn đối soát</p>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <p className={`text-base font-bold font-heading tabular-nums truncate ${ecomSummary.overdueCodCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                {ecomSummary.overdueCodCount} đơn
              </p>
              <div className="text-right text-[11px] leading-tight tabular-nums shrink-0 space-y-0.5">
                <div className={ecomSummary.overdueCodCount > 0 ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium' // semantic-status
                }>
                  {ecomSummary.overdueCodCount > 0 ? 'Cần nhắc ĐVVC' : 'Đúng hạn'}
                </div>
                <div className="font-light text-slate-500">
                  {pendingCodOrders.length > 0 ? `So chờ thu ${Math.round((ecomSummary.overdueCodCount / pendingCodOrders.length) * 100)}%` : '0% quá hạn'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Bleed Table (Desktop) + Flat 3-tier Mobile List View (< md) */}
      <div data-tour="orders-list" className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={!isLoading && filtered.length === 0}
          emptyText="Không có đơn hàng nào phù hợp bộ lọc."
        >
          {filtered.map((o) => {
            const shipStatus = o.shippingStatus || 'completed';
            const statusObj = SHIPPING_STATUSES.find((s) => s.id === shipStatus) || SHIPPING_STATUSES[2];
            const customerLabel = o.customerName || o.customerPhone || 'Khách lẻ';
            const dateDisplay = o.date || (o.createdAt?.toDate ? o.createdAt.toDate().toLocaleDateString('vi-VN') : '');
            const itemsCount = Array.isArray(o.items) ? o.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) : 0;
            const hasTicket = Boolean(o.ticketStatus || o.returnDate || o.returnTime || o.conditionNotes);
            const ticketMeta = hasTicket ? getTicketStatusMeta(o.ticketStatus || 'received') : null;
            const deadlineAlert = getOrderDeadlineAlert(o);
            const returnSchedule = [o.returnTime, formatDateVN(o.returnDate)].filter(Boolean).join(' ');
            const laundryKg = Number(o.laundryWeightKg) || 0;
            return (
              <MobileListRow
                key={o.id}
                onClick={() => openDetailDrawer(o)}
                title={`${o.id} • ${customerLabel}`}
                rightTop={formatVnd(o.total)}
                subtitle={`${dateDisplay}${itemsCount ? ` • ${itemsCount} món` : ''}${laundryKg > 0 ? ` • ${laundryKg} kg` : ''}${Number(o.customerRating) > 0 ? ` • ★ ${o.customerRating}/5` : ''}${o.vehiclePlate ? ` • Xe: ${o.vehiclePlate}` : ''}${o.contractId ? ` • ${o.contractId}` : ''}${o.latestExchangeId || o.exchangeTicketId ? ` • ${o.latestExchangeId || o.exchangeTicketId}` : ''}${o.tripManifestId ? ` • Chuyến ${o.tripManifestId}` : ''}${Array.isArray(o.deliveryBatches) && o.deliveryBatches.length > 0 ? ` • ${o.deliveryBatches[o.deliveryBatches.length - 1]?.id || `DLV (${o.deliveryBatches.length})`}` : ''}${o.channel ? ` • ${o.channel}` : ''}${returnSchedule ? ` • Hẹn trả: ${returnSchedule}` : ''}`}
                rightBottom={
                  <span className="inline-flex items-center gap-2 flex-wrap justify-end">
                    {(deadlineAlert.level === 'overdue' || deadlineAlert.level === 'due_soon') && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          deadlineAlert.level === 'overdue' ? 'text-rose-600' : 'text-amber-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            deadlineAlert.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                          }`}
                        />
                        {deadlineAlert.label}
                      </span>
                    )}
                    {ticketMeta && (
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${ticketMeta.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${ticketMeta.dotClass}`} />
                        {ticketMeta.label}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        shipStatus === 'cancelled' ? 'text-rose-600' : 'text-slate-700'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          shipStatus === 'cancelled' ? 'bg-rose-500' : 'bg-[var(--fdl-primary)]'
                        }`}
                      />
                      {shipStatus === 'cancelled' ? 'Đã hủy' : statusObj?.label || 'Hoàn thành'}
                    </span>
                  </span>
                }
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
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
              {showTicketFlow && (
                <th className="sticky top-0 z-20 bg-white px-3 py-2.5 border-b border-slate-200">Phiếu nhận &amp; Hẹn trả</th>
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
                      <div>{o.id}</div>
                      {(o.latestExchangeId || o.exchangeTicketId) && (
                        <div className="font-mono text-xs font-semibold text-slate-700 mt-0.5">
                          {o.latestExchangeId || o.exchangeTicketId}
                        </div>
                      )}
                      {o.contractId && (
                        <div className="font-mono text-xs font-semibold text-slate-700 mt-0.5">
                          {o.contractId}
                        </div>
                      )}
                      {o.tripManifestId && (
                        <div className="font-mono text-xs font-semibold text-slate-700 mt-0.5">
                          {o.tripManifestId}
                        </div>
                      )}
                      {Array.isArray(o.deliveryBatches) && o.deliveryBatches.length > 0 && (
                        <div className="font-mono text-xs font-semibold text-slate-700 mt-0.5">
                          {o.deliveryBatches[o.deliveryBatches.length - 1]?.id || `DLV-${o.deliveryBatches.length}`}
                        </div>
                      )}
                      {shipStatus === 'cancelled' && (
                        <div className="font-sans text-[11px] font-semibold text-rose-600 mt-0.5">Đã hủy</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-900 whitespace-nowrap leading-tight">
                      <div className="font-normal text-slate-900">{o.dateStr || '22/12/2026'}</div>
                      <div className="text-[11px] font-light text-slate-900">{o.timeStr || '09:00'}</div>
                    </td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap">
                      <div className="font-normal text-slate-900">{o.customerName || 'Khách lẻ'}</div>
                      {o.customerPhone && <div className="text-[11px] font-light text-slate-900 tabular-nums">{o.customerPhone}</div>}
                      {Number(o.customerRating) > 0 && (
                        <div className="text-[11px] font-semibold text-amber-600 tabular-nums inline-flex items-center gap-1">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                          <span>★ {o.customerRating}/5</span>
                        </div>
                      )}
                      {o.vehiclePlate && (
                        <div className="text-[11px] font-mono font-medium text-[var(--fdl-primary-text)]">
                          Xe: {o.vehiclePlate}{Number(o.vehicleOdoKm) > 0 ? ` (${Number(o.vehicleOdoKm).toLocaleString('vi-VN')}km)` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs font-normal text-slate-900 min-w-[210px] max-w-[300px]">
                      <div
                        className="line-clamp-2"
                        title={(o.items || [])
                          .map((it) => {
                            const vLabel = it.variantName || [it.size, it.color].filter(Boolean).join(' / ');
                            return `${it.name}${vLabel ? ` (${vLabel})` : ''} (x${it.qty})`;
                          })
                          .join(', ')}
                      >
                        {(o.items || [])
                          .map((it) => {
                            const vLabel = it.variantName || [it.size, it.color].filter(Boolean).join(' / ');
                            const kgTag = Number(it.laundryWeightKg) > 0 ? ` (${it.laundryWeightKg}kg)` : '';
                            return `${it.name}${vLabel ? ` (${vLabel})` : ''} (x${it.qty})${kgTag}`;
                          })
                          .join(', ')}
                      </div>
                      {Number(o.laundryWeightKg) > 0 && (
                        <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] mt-0.5 tabular-nums">
                          Tổng cân giặt: {o.laundryWeightKg} kg
                        </div>
                      )}
                      {o.utilityMeterReading && (
                        <div className="text-[11px] font-light text-slate-900 mt-0.5 tabular-nums">
                          Điện {o.utilityMeterReading.electricStart}-{o.utilityMeterReading.electricEnd} • Nước {o.utilityMeterReading.waterStart}-{o.utilityMeterReading.waterEnd}
                        </div>
                      )}
                    </td>
                    {(showChannel || showShipping) && (
                      <>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          {(() => {
                            const chLabel = o.channel || 'Tại quầy';
                            const chMeta = getChannelDisplayMeta(chLabel);
                            const commPct = Number(o.platformCommissionPct) || 0;
                            const netRev =
                              o.netRevenue !== undefined && o.netRevenue !== null
                                ? Number(o.netRevenue) || 0
                                : commPct > 0 || Number(o.platformFee) > 0
                                ? Math.max(0, (Number(o.total) || 0) - (Number(o.platformFee) || Math.round(((Number(o.total) || 0) * commPct) / 100)))
                                : null;
                            return (
                              <div className="space-y-0.5">
                                <span className={`inline-flex items-center gap-1.5 ${chMeta.textClass}`}>
                                  {chMeta.dotClass && (
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${chMeta.dotClass}`} />
                                  )}
                                  <span>{chLabel}</span>
                                </span>
                                {o.platformOrderId && (
                                  <div
                                    className="text-[11px] font-light text-slate-900 font-mono truncate max-w-[140px]"
                                    title={o.platformOrderId}
                                  >
                                    {o.platformOrderId}
                                  </div>
                                )}
                                {(commPct > 0 || netRev !== null) && (
                                  <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] tabular-nums">
                                    {commPct > 0 ? `HH ${commPct}% • ` : ''}
                                    {netRev !== null ? `Thực nhận ${formatVnd(netRev)}` : ''}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap leading-tight">
                          <div className="text-slate-900 font-medium">{o.carrier || '—'}</div>
                          {o.trackingCode ? (
                            <div className="text-[11px] font-light text-slate-900 font-mono mt-0.5">{o.trackingCode}</div>
                          ) : (o.carrierPushStatus === 'failed' || o.carrierPushError) ? (
                            <div className="text-[11px] font-medium text-rose-600 mt-0.5 truncate max-w-[180px]" title={o.carrierPushError}>
                              Lỗi đẩy ĐVVC
                            </div>
                          ) : null}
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
                    {showTicketFlow && (
                      <td className="px-3 py-2 text-xs leading-tight max-w-[220px]">
                        {o.ticketStatus || o.returnDate || o.returnTime || o.conditionNotes ? (() => {
                          const ticketMeta = getTicketStatusMeta(o.ticketStatus || 'received');
                          const deadlineAlert = getOrderDeadlineAlert(o);
                          const returnSchedule = [o.returnTime, formatDateVN(o.returnDate)].filter(Boolean).join(' ');
                          return (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${ticketMeta.textClass}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ticketMeta.dotClass}`} />
                                  <span>{ticketMeta.label}</span>
                                </span>
                                {(deadlineAlert.level === 'overdue' || deadlineAlert.level === 'due_soon') && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${
                                      deadlineAlert.level === 'overdue' ? 'text-rose-600' : 'text-amber-700'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        deadlineAlert.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                                      }`}
                                    />
                                    <span>{deadlineAlert.label}</span>
                                  </span>
                                )}
                              </div>
                              {returnSchedule && (
                                <div className="text-[11px] font-light text-slate-900 tabular-nums whitespace-nowrap">
                                  Hẹn trả: {returnSchedule}
                                </div>
                              )}
                              {o.conditionNotes && (
                                <div className="text-[11px] font-light text-slate-900 truncate max-w-[180px]" title={o.conditionNotes}>
                                  {o.conditionNotes}
                                </div>
                              )}
                            </div>
                          );
                        })() : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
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
                    <td data-row-menu className="px-4 py-3 text-right relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={busyOrderId === o.id}
                        onClick={() => setOpenMenuId(openMenuId === o.id ? null : o.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-80 group-hover:opacity-100 disabled:opacity-40 transition"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {openMenuId === o.id && (
                        <div className="absolute right-4 top-10 z-40 w-max min-w-[200px] rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left space-y-0.5">
                          <button
                            type="button"
                            onClick={() => openDetailDrawer(o)}
                            className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80 whitespace-nowrap text-left"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>Xem chi tiết</span>
                          </button>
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
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              handlePrintLabels(o);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80 whitespace-nowrap text-left"
                          >
                            <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>In tem</span>
                          </button>
                          {(preset?.id === 'retail_fnb' ||
                            preset?.id === 'restaurant' ||
                            Boolean(o.tableName) ||
                            Boolean(o.pagerNumber) ||
                            (o.items || []).some((it) => Boolean(it?.fnbModifiers || it?.addedAtStr || it?.roundNumber))) && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openPrintReceipt(o, 'cup_sticker');
                              }}
                              className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] whitespace-nowrap text-left"
                            >
                              <Printer className="w-3.5 h-3.5 shrink-0" />
                              <span>In lại tem ly</span>
                            </button>
                          )}
                          {Boolean(formatZaloPhone(o.customerPhone)) && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                handleSendZaloOrder(o);
                              }}
                              className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50 whitespace-nowrap text-left"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                              <span>Gửi Zalo khách hàng</span>
                            </button>
                          )}
                          {(showShipping || o.orderMode === 'delivery' || Boolean(o.carrier) || Boolean(o.shippingAddress) || Boolean(workspace?.ghnConnected) || Boolean(workspace?.ghtkConnected)) && (() => {
                            const hasTracking = Boolean(String(o.trackingCode || '').trim());
                            const isApiPushed = o.carrierPushStatus === 'pushed';
                            const isPushed = hasTracking || isApiPushed;
                            const isPushing = o.carrierPushStatus === 'pushing' || carrierPushingId === o.id;
                            const pushedKey = resolveOrderCarrierKey(o) || 'vtp';
                            const pushedShort = (CARRIER_META[pushedKey] || CARRIER_META.vtp).shortLabel;
                            if (isPushed) {
                              return (
                                <div className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] whitespace-nowrap text-left opacity-80">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                                  <span>{isApiPushed ? `Đã đẩy ${pushedShort}` : 'Mã vận đơn'} • {o.trackingCode || 'Đã tạo'}</span>
                                </div>
                              );
                            }
                            return getEligiblePushCarriers(o).map((cm) => (
                              <button
                                key={cm.key}
                                type="button"
                                disabled={isPushing}
                                onClick={() => handlePushOrderCarrier(o, cm.key)}
                                className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 whitespace-nowrap text-left"
                              >
                                <Send className="w-3.5 h-3.5 shrink-0" />
                                <span>{isPushing ? `Đang đẩy ${cm.shortLabel}...` : cm.pushLabel}</span>
                              </button>
                            ));
                          })()}
                          {(showShipping || o.orderMode === 'delivery' || Boolean(o.carrier)) && (
                            <>
                              <div className="px-2.5 pt-1.5 pb-0.5 text-[11px] font-semibold text-slate-500 border-t border-slate-100 mt-1">
                                Trạng thái giao vận
                              </div>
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
                          {(showTicketFlow || Boolean(o.ticketStatus || o.returnDate || o.conditionNotes)) && (
                            <>
                              <div className="px-2.5 pt-1.5 pb-0.5 text-[11px] font-semibold text-slate-500 border-t border-slate-100 mt-1">
                                Trạng thái phiếu nhận
                              </div>
                              {TICKET_STATUSES.map((ts) => {
                                const tMeta = getTicketStatusMeta(ts.id);
                                const isCurrent = (o.ticketStatus || '') === ts.id;
                                return (
                                  <button
                                    key={ts.id}
                                    type="button"
                                    onClick={() => handleTicketStatusChange(o, ts.id)}
                                    className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-left ${
                                      isCurrent
                                        ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                                        : 'text-slate-700 hover:bg-slate-100/80'
                                    }`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tMeta.dotClass}`} />
                                    <span>{ts.label}</span>
                                  </button>
                                );
                              })}
                            </>
                          )}
                          {shipStatus !== 'returned' && shipStatus !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmCancelOrder(o);
                              }}
                              className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap text-left"
                            >
                              <Ban className="w-3.5 h-3.5 shrink-0" />
                              <span>Hủy đơn (Hoàn kho)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
            {isLoading && filtered.length === 0 &&
              [0, 1, 2, 3, 4].map((rowIdx) => (
                <tr key={`ord-skel-${rowIdx}`} className="border-b border-slate-100">
                  <td colSpan={tableColCount} className="px-4 py-3">
                    <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
                  </td>
                </tr>
              ))}
            {!isLoading && filtered.length === 0 && (
              <tr>
                <td colSpan={tableColCount} className="px-4 py-12 text-center text-xs font-light text-slate-900">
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
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => openPrintReceipt(detailOrder)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> In phiếu
                </button>
                {Boolean(formatZaloPhone(detailOrder.customerPhone)) && (
                  <button
                    type="button"
                    onClick={() => handleSendZaloOrder(detailOrder)}
                    className="h-9 px-3 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-sky-700 inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Gửi Zalo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePrintLabels(detailOrder)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Tag className="w-3.5 h-3.5" /> In tem
                </button>
                {detailOrder.shippingStatus !== 'cancelled' &&
                  detailOrder.shippingStatus !== 'returned' &&
                  detailOrder.status !== 'cancelled' &&
                  detailOrder.status !== 'refunded' && (
                    <button
                      type="button"
                      onClick={() => setExchangeOrder(detailOrder)}
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
                      <span>Đổi Size / Đổi Hàng</span>
                    </button>
                  )}
                {detailOrder.shippingStatus !== 'cancelled' && detailOrder.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={busyOrderId === detailOrder.id}
                    onClick={() => setConfirmCancelOrder(detailOrder)}
                    className="h-9 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5"
                  >
                    <Ban className="w-3.5 h-3.5" /> Hủy đơn
                  </button>
                )}
                {(showShipping || detailOrder.orderMode === 'delivery' || Boolean(detailOrder.carrier) || Boolean(detailOrder.shippingAddress) || Boolean(workspace?.ghnConnected) || Boolean(workspace?.ghtkConnected)) && (() => {
                  const hasTracking = Boolean(String(detailOrder.trackingCode || '').trim());
                  const isApiPushed = detailOrder.carrierPushStatus === 'pushed';
                  const isPushed = hasTracking || isApiPushed;
                  const isPushing = detailOrder.carrierPushStatus === 'pushing' || carrierPushingId === detailOrder.id;
                  const pushedKey = resolveOrderCarrierKey(detailOrder) || 'vtp';
                  const pushedShort = (CARRIER_META[pushedKey] || CARRIER_META.vtp).shortLabel;
                  if (isPushed) {
                    return (
                      <span className="h-9 px-3 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                        <span>{isApiPushed ? `Đã đẩy ${pushedShort}` : 'Mã vận đơn'} • {detailOrder.trackingCode || 'Đã tạo'}</span>
                      </span>
                    );
                  }
                  return getEligiblePushCarriers(detailOrder).map((cm) => (
                    <button
                      key={cm.key}
                      type="button"
                      disabled={isPushing}
                      onClick={() =>
                        handlePushOrderCarrier(
                          {
                            ...detailOrder,
                            customerName: detailDraft.customerName.trim() || detailOrder.customerName,
                            customerPhone: detailDraft.customerPhone.trim() || detailOrder.customerPhone,
                            shippingProvince: detailDraft.shippingProvince || '',
                            shippingWard: detailDraft.shippingWard || '',
                            shippingAddressDetail: (detailDraft.shippingAddressDetail || '').trim(),
                            shippingAddress:
                              composeFullAddress(
                                detailDraft.shippingAddressDetail,
                                detailDraft.shippingWard,
                                detailDraft.shippingProvince
                              ) || detailDraft.shippingAddress.trim(),
                            weightGram:
                              Math.max(0, Number(detailDraft.weightGram) || 0) ||
                              detailOrder.weightGram,
                          },
                          cm.key
                        )
                      }
                      className="h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPushing ? 'Đang đẩy...' : cm.pushLabel}</span>
                    </button>
                  ));
                })()}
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
            {(detailOrder.contractId ||
              detailOrder.latestExchangeId ||
              detailOrder.exchangeTicketId ||
              detailOrder.tripManifestId ||
              (Array.isArray(detailOrder.deliveryBatches) && detailOrder.deliveryBatches.length > 0) ||
              ((hasFleetConsignment || hasRentalDeposit) && typeof onNavigateTab === 'function')) && (
              <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {(detailOrder.latestExchangeId || detailOrder.exchangeTicketId) && (
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {detailOrder.latestExchangeId || detailOrder.exchangeTicketId}
                    </span>
                  )}
                  {detailOrder.contractId && (
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {detailOrder.contractId}
                    </span>
                  )}
                  {detailOrder.tripManifestId && (
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {detailOrder.tripManifestId}
                    </span>
                  )}
                  {Array.isArray(detailOrder.deliveryBatches) &&
                    detailOrder.deliveryBatches.map((b) => (
                      <span key={b.id || b.batchNo} className="font-mono text-xs font-semibold text-slate-700">
                        {b.id || `DLV-${b.batchNo}`}
                      </span>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {detailOrder.latestExchangeTicket && (
                    <button
                      type="button"
                      onClick={() =>
                        openPrintReceipt(detailOrder, 'exchange_receipt', detailOrder.latestExchangeTicket)
                      }
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3 text-slate-500" />
                      <span>In phiếu đổi {detailOrder.latestExchangeTicket.id}</span>
                    </button>
                  )}
                  {hasRentalDeposit && typeof onNavigateTab === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailOrder(null);
                        onNavigateTab('rental_contracts');
                      }}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <FileText className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                      <span>Mở Hợp đồng</span>
                    </button>
                  )}
                  {hasFleetConsignment && typeof onNavigateTab === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailOrder(null);
                        onNavigateTab('fleet_consignment');
                      }}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <Truck className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                      <span>Đối soát COD / Giao đợt</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {(Number(detailOrder.customerRating) > 0 || detailOrder.customerFeedback) && (
              <div className="border-l-2 border-amber-500 pl-3 py-1.5 space-y-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                    <span>
                      Đánh giá khách hàng:{' '}
                      {Number(detailOrder.customerRating) > 0
                        ? `★ ${detailOrder.customerRating}/5`
                        : 'Đã gửi góp ý'}
                    </span>
                  </span>
                  {Number(detailOrder.customerFeedbackAtMs) > 0 && (
                    <span className="text-[11px] font-light text-slate-700 tabular-nums">
                      {new Date(detailOrder.customerFeedbackAtMs).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                </div>
                {detailOrder.customerFeedback && (
                  <div className="text-xs text-slate-900 leading-relaxed">
                    “{detailOrder.customerFeedback}”
                  </div>
                )}
                {(detailOrder.customerFeedbackName || detailOrder.customerFeedbackPhone) && (
                  <div className="text-[11px] font-light text-slate-700">
                    {[detailOrder.customerFeedbackName, detailOrder.customerFeedbackPhone].filter(Boolean).join(' • ')}
                  </div>
                )}
              </div>
            )}

            {(!String(detailOrder.trackingCode || '').trim() && detailOrder.carrierPushStatus !== 'pushed') &&
              (detailOrder.carrierPushStatus === 'failed' || Boolean(String(detailOrder.carrierPushError || '').trim())) && (
                <div className="border-l-2 border-rose-600 pl-3 py-1.5 space-y-2">
                  <div className="text-xs font-semibold text-rose-700">
                    Đẩy đơn sang đơn vị vận chuyển thất bại
                  </div>
                  <div className="text-xs font-normal text-slate-900">
                    {translateAppError(
                      detailOrder.carrierPushError,
                      'Đơn vị vận chuyển từ chối tạo vận đơn. Vui lòng kiểm tra thông tin người nhận/địa chỉ rồi thử lại.'
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {getEligiblePushCarriers(detailOrder).map((cm) => {
                      const isPushing = detailOrder.carrierPushStatus === 'pushing' || carrierPushingId === detailOrder.id;
                      return (
                        <button
                          key={cm.key}
                          type="button"
                          disabled={isPushing}
                          onClick={() =>
                            handlePushOrderCarrier(
                              {
                                ...detailOrder,
                                customerName: detailDraft.customerName.trim() || detailOrder.customerName,
                                customerPhone: detailDraft.customerPhone.trim() || detailOrder.customerPhone,
                                shippingProvince: detailDraft.shippingProvince || '',
                                shippingWard: detailDraft.shippingWard || '',
                                shippingAddressDetail: (detailDraft.shippingAddressDetail || '').trim(),
                                shippingAddress:
                                  composeFullAddress(
                                    detailDraft.shippingAddressDetail,
                                    detailDraft.shippingWard,
                                    detailDraft.shippingProvince
                                  ) || detailDraft.shippingAddress.trim(),
                                weightGram:
                                  Math.max(0, Number(detailDraft.weightGram) || 0) ||
                                  detailOrder.weightGram,
                              },
                              cm.key
                            )
                          }
                          className="h-8 px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 transition"
                        >
                          <Send className="w-3 h-3 shrink-0" />
                          <span>{isPushing ? `Đang đẩy ${cm.shortLabel}...` : `Đẩy lại ${cm.shortLabel}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {(Boolean(String(detailOrder.trackingCode || '').trim()) || detailOrder.carrierPushStatus === 'pushed') && (() => {
              const isApiSynced = detailOrder.carrierPushStatus === 'pushed' || Boolean(detailOrder.carrierStatus);
              const syncedKey = resolveOrderCarrierKey(detailOrder) || 'ghtk';
              const syncedMeta = CARRIER_META[syncedKey] || CARRIER_META.ghtk;
              const isSyncingNow = carrierSyncing === syncedMeta.key;
              const canSync = syncedMeta.key !== 'vtp' && Boolean(workspace?.[syncedMeta.connectedFlag]);
              let syncedAtText = '';
              try {
                const rawTs = detailOrder.carrierSyncedAt;
                const d = rawTs?.toDate ? rawTs.toDate() : rawTs ? new Date(rawTs) : null;
                if (d && !Number.isNaN(d.getTime())) {
                  syncedAtText = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
                }
              } catch {}
              const trackingUrl = buildCarrierTrackingUrl(detailOrder.carrier, detailOrder.trackingCode);
              const hasValidZalo = Boolean(formatZaloPhone(detailOrder.customerPhone));
              if (!isApiSynced) {
                return (
                  <div className="border-l-2 border-slate-300 pl-3 py-1.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-slate-700">
                        {syncedMeta.key === 'vtp'
                          ? 'Mã vận đơn nhập tay (Viettel Post)'
                          : `Mã vận đơn nhập tay (chưa kết nối API ${syncedMeta.fullName})`}
                      </div>
                      <div className="text-[11px] font-mono font-light text-slate-600 truncate">
                        {detailOrder.trackingCode}
                      </div>
                    </div>
                    <div data-tour="orders-actions" className="flex items-center gap-1.5 shrink-0">
                      {trackingUrl && (
                        <a
                          href={trackingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0 transition"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>Tra cứu</span>
                        </a>
                      )}
                      {hasValidZalo && (
                        <button
                          type="button"
                          onClick={() => handleSendZaloOrder(detailOrder)}
                          className="h-8 px-2.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-sky-700 inline-flex items-center gap-1 shrink-0 transition"
                        >
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          <span>Gửi Zalo</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }
              return (
                <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                      <span>{syncedMeta.fullName}: {detailOrder.carrierStatus || 'Đã tiếp nhận'}</span>
                    </div>
                    <div className="text-[11px] font-mono font-light text-slate-600 truncate">
                      {detailOrder.trackingCode || 'Đã tạo vận đơn'}
                      {syncedAtText ? ` • Đồng bộ ${syncedAtText}` : ''}
                    </div>
                  </div>
                  <div data-tour="orders-actions" className="flex items-center gap-1.5 shrink-0">
                    {trackingUrl && (
                      <a
                        href={trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0 transition"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span>Tra cứu</span>
                      </a>
                    )}
                    {hasValidZalo && (
                      <button
                        type="button"
                        onClick={() => handleSendZaloOrder(detailOrder)}
                        className="h-8 px-2.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-sky-700 inline-flex items-center gap-1 shrink-0 transition"
                      >
                        <MessageCircle className="w-3 h-3 shrink-0" />
                        <span>Gửi Zalo</span>
                      </button>
                    )}
                    {detailOrder.shippingStatus === 'cancelled' &&
                      detailOrder.carrierStatus !== 'Đã hủy' &&
                      canSync && (
                        <button
                          type="button"
                          disabled={Boolean(carrierSyncing || busyOrderId)}
                          onClick={async () => {
                            setBusyOrderId(detailOrder.id);
                            try {
                              if (syncedMeta.key === 'ghtk') {
                                await cancelGhtkOrder(user, wsId, detailOrder.id, detailOrder.trackingCode);
                              } else if (syncedMeta.key === 'ghn') {
                                await cancelGhnOrder(user, wsId, detailOrder.id, detailOrder.trackingCode);
                              } else {
                                await cancelVtpOrder(user, wsId, detailOrder.id, detailOrder.trackingCode);
                              }
                              const cancelPatch = {
                                carrierStatus: 'Đã hủy',
                                carrierSyncedAt: new Date().toISOString(),
                              };
                              onLocalOrderPatch?.(detailOrder.id, cancelPatch);
                              setDetailOrder((prev) => (prev ? { ...prev, ...cancelPatch } : null));
                              showToast(`Đã hủy vận đơn bên ${syncedMeta.fullName}.`);
                            } catch (err) {
                              showToast(`Chưa hủy được bên ${syncedMeta.fullName}: ${translateAppError(err)}`, 'err');
                            } finally {
                              setBusyOrderId('');
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-700 inline-flex items-center gap-1 shrink-0 transition"
                        >
                          <span>Hủy {syncedMeta.shortLabel}</span>
                        </button>
                      )}
                    {canSync && (
                      <button
                        type="button"
                        disabled={Boolean(carrierSyncing)}
                        onClick={() => handleSyncCarrierOrders(syncedMeta.key, [detailOrder.id])}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition"
                      >
                        <RefreshCw className={`w-3 h-3 shrink-0 ${isSyncingNow ? 'animate-spin' : ''}`} />
                        <span>{isSyncingNow ? 'Đang đồng bộ...' : 'Đồng bộ'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {(showShipping || detailOrder.orderMode === 'delivery' || Boolean(detailOrder.carrier)) && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">Trạng thái giao vận</div>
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

            {(showTicketFlow || Boolean(detailOrder.ticketStatus || detailOrder.returnDate || detailOrder.returnTime || detailOrder.conditionNotes)) && (() => {
              const detailDeadline = getOrderDeadlineAlert(detailOrder);
              return (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                {(detailDeadline.level === 'overdue' || detailDeadline.level === 'due_soon') && (
                  <div
                    className={`border-l-2 pl-3 py-1 text-xs font-semibold flex items-center gap-1.5 ${
                      detailDeadline.level === 'overdue'
                        ? 'border-rose-500 text-rose-600'
                        : 'border-amber-500 text-amber-700'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        detailDeadline.level === 'overdue' ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    />
                    <span>
                      {detailDeadline.label} trả đồ / bàn giao
                      {detailOrder.returnDate ? ` (${[detailOrder.returnTime, formatDateVN(detailOrder.returnDate)].filter(Boolean).join(' ')})` : ''}
                    </span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">Trạng thái phiếu nhận</div>
                  <div className="flex flex-wrap gap-1.5">
                    {TICKET_STATUSES.map((ts) => {
                      const tMeta = getTicketStatusMeta(ts.id);
                      const active = (detailOrder.ticketStatus || '') === ts.id;
                      return (
                        <button
                          key={ts.id}
                          type="button"
                          disabled={busyOrderId === detailOrder.id}
                          onClick={() => handleTicketStatusChange(detailOrder, ts.id)}
                          className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50 ${
                            active
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tMeta.dotClass}`} />
                          <span>{ts.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày hẹn trả</label>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={detailDraft.returnDate || ''}
                        onChange={(e) => setDetailDraft((d) => ({ ...d, returnDate: e.target.value }))}
                        placeholder="dd/mm/yyyy"
                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <div className="relative w-8 h-8 flex items-center justify-center shrink-0 -ml-8">
                        <Calendar className="w-3.5 h-3.5 text-slate-500 pointer-events-none" />
                        <input
                          type="date"
                          aria-label="Chọn ngày hẹn trả"
                          value={/^\d{4}-\d{2}-\d{2}$/.test(toIsoDate(detailDraft.returnDate || '')) ? toIsoDate(detailDraft.returnDate || '') : ''}
                          onChange={(e) => {
                            const iso = e.target.value;
                            setDetailDraft((d) => ({ ...d, returnDate: iso ? formatDateVN(iso) : '' }));
                          }}
                          onClick={(e) => e.currentTarget.showPicker?.()}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ hẹn trả</label>
                    <input
                      type="text"
                      maxLength={5}
                      value={detailDraft.returnTime || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, returnTime: e.target.value }))}
                      placeholder="17:30"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tình trạng nhận / Ghi chú kỹ thuật</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={detailDraft.conditionNotes || ''}
                    onChange={(e) => setDetailDraft((d) => ({ ...d, conditionNotes: e.target.value.slice(0, 500) }))}
                    placeholder="VD: Tách đồ trắng & màu, có vết ố cổ áo..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                {detailOrder.customerPhone && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const zaloNum = formatZaloPhone(detailOrder.customerPhone);
                        const msgText = `Chào ${detailOrder.customerName || 'Anh/Chị'}, đơn ${detailOrder.id} đã có lịch hẹn trả ${[detailOrder.returnTime, formatDateVN(detailOrder.returnDate)].filter(Boolean).join(' ')}. Tiệm xin thông báo để Anh/Chị sắp xếp nhận đồ nhé!`;
                        navigator.clipboard?.writeText?.(msgText)?.catch?.(() => {});
                        if (zaloNum) window.open(`https://zalo.me/${zaloNum}`, '_blank', 'noopener,noreferrer');
                        showToast('Đã sao chép lời nhắc & mở Zalo khách.');
                      }}
                      className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)]"
                    >
                      Nhắn Zalo nhắc lấy đồ
                    </button>
                  </div>
                )}
              </div>
              );
            })()}

            {detailOrder.utilityMeterReading && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <div className="font-semibold text-slate-700">
                  Chốt chỉ số Điện – Nước {detailOrder.utilityMeterReading.monthKey ? `(${detailOrder.utilityMeterReading.monthKey})` : ''}
                </div>
                <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 space-y-0.5 tabular-nums text-[11px]">
                  <div>
                    Điện: {detailOrder.utilityMeterReading.electricStart ?? 0} - {detailOrder.utilityMeterReading.electricEnd ?? 0} ({detailOrder.utilityMeterReading.electricUsage ?? 0} kWh × {formatVnd(detailOrder.utilityMeterReading.electricRate)}) = <strong>{formatVnd(detailOrder.utilityMeterReading.electricAmount)}</strong>
                  </div>
                  <div>
                    Nước: {detailOrder.utilityMeterReading.waterStart ?? 0} - {detailOrder.utilityMeterReading.waterEnd ?? 0} ({detailOrder.utilityMeterReading.waterUsage ?? 0} m³ × {formatVnd(detailOrder.utilityMeterReading.waterRate)}) = <strong>{formatVnd(detailOrder.utilityMeterReading.waterAmount)}</strong>
                  </div>
                  <div className="font-bold text-[var(--fdl-primary-text)]">
                    Tổng Điện – Nước: {formatVnd(detailOrder.utilityMeterReading.totalAmount)}
                  </div>
                </div>
              </div>
            )}

            {(detailOrder.vehiclePlate || detailOrder.tripManifestId) && (
              <div className="pt-3 border-t border-slate-100 space-y-1 text-xs">
                {detailOrder.vehiclePlate && (
                  <div className="font-mono text-slate-900">
                    <span className="font-sans font-semibold text-slate-700">Biển số xe:</span> {detailOrder.vehiclePlate}
                    {detailOrder.vehicleModel ? ` (${detailOrder.vehicleModel})` : ''}
                    {Number(detailOrder.vehicleOdoKm) > 0 ? ` • ODO: ${Number(detailOrder.vehicleOdoKm).toLocaleString('vi-VN')} km` : ''}
                  </div>
                )}
                {detailOrder.tripManifestId && (
                  <div className="font-mono text-[var(--fdl-primary-text)] font-semibold">
                    <span className="font-sans text-slate-700">Bảng kê chuyến xe:</span> {detailOrder.tripManifestId}
                    {detailOrder.tripDriverName ? ` • Tài xế: ${detailOrder.tripDriverName}` : ''}
                    {detailOrder.tripVehiclePlate ? ` • Xe: ${detailOrder.tripVehiclePlate}` : ''}
                    {detailOrder.tripRouteName ? ` • Tuyến: ${detailOrder.tripRouteName}` : ''}
                  </div>
                )}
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

            {(showShipping || detailOrder.orderMode === 'delivery' || Boolean(detailOrder.carrier) || Boolean(detailOrder.shippingAddress) || /grabfood|shopeefood|xanh\s*sm|befood/i.test(String(detailDraft.channel || detailOrder.channel || '')) || Boolean(detailOrder.platformOrderId)) && (
              <>
                {(showShipping || detailOrder.orderMode === 'delivery' || Boolean(detailOrder.carrier) || Boolean(detailOrder.shippingAddress)) && (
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
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kênh bán</label>
                    <SaasSelect
                      size="md"
                      value={detailDraft.channel || availableChannelOptions[0] || 'Tại quầy'}
                      onChange={(val) => setDetailDraft((d) => ({ ...d, channel: val }))}
                      options={availableChannelOptions}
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
                        ...ALL_CARRIER_OPTIONS.map((c) => ({ value: c, label: c })),
                        ...(detailDraft.carrier && !ALL_CARRIER_OPTIONS.includes(detailDraft.carrier)
                          ? [{ value: detailDraft.carrier, label: detailDraft.carrier }]
                          : []),
                      ]}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mã đơn app / Tham chiếu</label>
                    <input
                      type="text"
                      value={detailDraft.platformOrderId || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, platformOrderId: e.target.value }))}
                      placeholder="GF-..., SPF-..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hoa hồng sàn (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={detailDraft.platformCommissionPct ?? ''}
                      onChange={(e) => {
                        const pctVal = e.target.value;
                        const pctNum = Math.max(0, Math.min(100, Number(pctVal) || 0));
                        const calc = computeFoodAppCommission(detailOrder.total || 0, pctNum);
                        setDetailDraft((d) => ({
                          ...d,
                          platformCommissionPct: pctVal,
                          platformFee: pctNum > 0 ? String(calc.platformFee) : d.platformFee,
                        }));
                      }}
                      placeholder="0"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-mono tabular-nums"
                    />
                  </div>
                </div>
                {(() => {
                  const gross = Math.max(0, Number(detailOrder.total) || 0);
                  const fee = Number(String(detailDraft.platformFee || '').replace(/[^\d]/g, '')) || 0;
                  const pct = Number(detailDraft.platformCommissionPct) || Number(detailOrder.platformCommissionPct) || 0;
                  const netRev =
                    detailOrder.netRevenue !== undefined &&
                    Number(detailDraft.platformFee || 0) === Number(detailOrder.platformFee || 0) &&
                    Number(detailDraft.platformCommissionPct || 0) === Number(detailOrder.platformCommissionPct || 0)
                      ? Number(detailOrder.netRevenue) || 0
                      : Math.max(0, gross - fee);
                  if (fee <= 0 && pct <= 0 && !detailOrder.platformOrderId && detailOrder.netRevenue === undefined) {
                    return null;
                  }
                  return (
                    <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1.5 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="block text-[11px] font-light text-slate-900">Mã đơn app</span>
                        <span className="font-mono font-semibold text-slate-900">{detailDraft.platformOrderId || '—'}</span>
                      </div>
                      <div>
                        <span className="block text-[11px] font-light text-slate-900">Hoa hồng sàn</span>
                        <span className="font-semibold text-rose-600 tabular-nums">
                          {pct > 0 ? `${pct}% (-${formatVnd(fee)})` : fee > 0 ? `-${formatVnd(fee)}` : '0%'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] font-light text-slate-900">Tiền thực nhận</span>
                        <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(netRev)}</span>
                      </div>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mã vận đơn</label>
                    <input
                      type="text"
                      value={detailDraft.trackingCode || ''}
                      onChange={(e) => setDetailDraft((d) => ({ ...d, trackingCode: e.target.value }))}
                      placeholder="VD: VD-001..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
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
                    <label className="block font-semibold text-slate-700 mb-1">Phí giao / Sàn (đ)</label>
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trọng lượng (gram)</label>
                <input
                  type="number"
                  min="0"
                  value={detailDraft.weightGram ?? ''}
                  onChange={(e) => setDetailDraft((d) => ({ ...d, weightGram: e.target.value }))}
                  placeholder={String(resolveOrderWeightGram(detailOrder, productsById))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú đóng gói</label>
                <input
                  type="text"
                  value={detailDraft.note || ''}
                  onChange={(e) => setDetailDraft((d) => ({ ...d, note: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold text-slate-700">Danh sách sản phẩm</div>
                <div className="flex items-center gap-1.5">
                  {(preset?.id === 'retail_fnb' ||
                    preset?.id === 'restaurant' ||
                    Boolean(detailOrder.tableName) ||
                    Boolean(detailOrder.pagerNumber) ||
                    (detailOrder.items || []).some((it) => Boolean(it?.fnbModifiers || it?.addedAtStr || it?.roundNumber))) && (
                    <button
                      type="button"
                      onClick={() => openPrintReceipt(detailOrder, 'cup_sticker')}
                      className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      <span>In lại tem ly</span>
                    </button>
                  )}
                  {(detailOrder.items || []).some(
                    (it) => (Array.isArray(it?.selectedSerials) && it.selectedSerials.length > 0) || Number(it?.warrantyMonths) > 0
                  ) && (
                    <button
                      type="button"
                      onClick={() => setPrintOrderModal({ docType: 'warranty', order: detailOrder })}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                      <span>In phiếu BH</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {(detailOrder.items || []).map((it, idx) => {
                  const variantLabel = it.variantName || [it.size, it.color].filter(Boolean).join(' / ');
                  const lotAllocs = Array.isArray(it.lotAllocations) ? it.lotAllocations : [];
                  const selSerials = Array.isArray(it.selectedSerials) ? it.selectedSerials : [];
                  const fnbMod = it.fnbModifiers && typeof it.fnbModifiers === 'object' ? it.fnbModifiers : null;
                  const fnbLine = fnbMod
                    ? [
                        fnbMod.size ? `Size ${fnbMod.size}` : '',
                        fnbMod.sugar ? `Đường ${fnbMod.sugar}` : '',
                        fnbMod.ice || '',
                        ...(Array.isArray(fnbMod.toppings)
                          ? fnbMod.toppings.map((t) => (Number(t.qty || 1) > 1 ? `${t.name} x${t.qty}` : t.name))
                          : []),
                      ]
                        .filter(Boolean)
                        .join(' • ')
                    : '';
                  return (
                    <div key={idx} className="py-2 flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-start gap-2.5">
                        {it.sampleImageUrl && (
                          <img src={it.sampleImageUrl} alt="" className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {it.name}
                            {variantLabel && (
                              <span className="ml-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
                                ({variantLabel})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-light text-slate-900">
                            SL: {it.qty} × {formatVnd(it.price)}
                            {Number(it.laundryWeightKg) > 0 ? ` • ${it.laundryWeightKg} kg` : ''}
                            {it.goldPurity ? ` • Vàng ${it.goldPurity}` : ''}
                            {Number(it.goldWeightChi) > 0 ? ` • ${it.goldWeightChi} chỉ` : ''}
                            {Number(it.craftFee) > 0 ? ` • Công ${formatVnd(it.craftFee)}` : ''}
                          </div>
                          {fnbLine && (
                            <div className="text-[11px] font-light text-slate-700 mt-0.5">
                              {fnbLine}
                            </div>
                          )}
                          {(it.addedAtStr || Number(it.roundNumber) >= 1) && (
                            <div className="text-[11px] font-mono font-light text-slate-700 mt-0.5">
                              {it.addedAtStr ? `Giờ gọi: ${it.addedAtStr}` : ''}
                              {it.addedAtStr && Number(it.roundNumber) >= 1 ? ' • ' : ''}
                              {Number(it.roundNumber) >= 1 ? `Lượt báo Bar #${it.roundNumber}` : ''}
                            </div>
                          )}
                          {selSerials.length > 0 && (
                            <div className="text-[11px] font-mono text-[var(--fdl-primary-text)] mt-0.5">
                              IMEI / Serial: {selSerials.join(', ')}
                            </div>
                          )}
                          {(Number(it.warrantyMonths) > 0 || it.warrantyExpiresAt) && (
                            <div className="text-[11px] font-light text-slate-700 mt-0.5">
                              Bảo hành {Number(it.warrantyMonths) || 0} tháng
                              {it.warrantyExpiresAt ? ` • Hết hạn ${formatExpiryDmy(it.warrantyExpiresAt) || it.warrantyExpiresAt}` : ''}
                            </div>
                          )}
                          {it.giftCardNote && (
                            <div className="text-[11px] italic text-slate-700 mt-0.5">
                              Thiệp: {it.giftCardNote}
                            </div>
                          )}
                          {lotAllocs.length > 0 && (
                            <div className="text-[11px] font-mono font-light text-slate-700 mt-0.5 space-y-0.5">
                              {lotAllocs.map((a, aIdx) => (
                                <div key={aIdx}>
                                  Lô: {a.lotCode || a.lotId}
                                  {a.expiryDate ? ` • HSD: ${formatExpiryDmy(a.expiryDate) || a.expiryDate}` : ''} × {a.qty}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="font-bold text-slate-900 tabular-nums shrink-0">{formatVnd((Number(it.price) || 0) * (Number(it.qty) || 0))}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* VI.5 Ảnh mẫu thành phẩm & Thiệp chúc */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700">Ảnh mẫu thành phẩm &amp; Thiệp chúc</div>
                {(detailOrder.giftCardNote || detailOrder.sampleImageUrl) && (
                  <button
                    type="button"
                    onClick={() => setPrintOrderModal({ docType: resolveOrderDocType(detailOrder), order: detailOrder })}
                    className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    <Printer className="w-3 h-3 text-slate-500" />
                    <span>In phiếu kèm thiệp</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                {detailDraft.sampleImageUrl && (
                  <img
                    src={detailDraft.sampleImageUrl}
                    alt=""
                    className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                )}
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-slate-500" />
                  <span>{detailDraft.sampleImageUrl ? 'Đổi ảnh mẫu' : 'Tải ảnh mẫu thành phẩm'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const inputEl = e.target;
                      const f = inputEl.files?.[0];
                      inputEl.value = '';
                      if (!f) return;
                      try {
                        const dataUrl = await compressSampleImageToDataUrl(f, MAX_SAMPLE_IMAGE_CHARS);
                        setDetailDraft((d) => ({ ...d, sampleImageUrl: dataUrl }));
                      } catch (err) {
                        showToast(translateAppError(err, 'Không thể tải ảnh mẫu.'), 'err');
                      }
                    }}
                  />
                </label>
                {detailDraft.sampleImageUrl && (
                  <button
                    type="button"
                    onClick={() => setDetailDraft((d) => ({ ...d, sampleImageUrl: '' }))}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                maxLength={1000}
                value={detailDraft.giftCardNote || ''}
                onChange={(e) => setDetailDraft((d) => ({ ...d, giftCardNote: e.target.value.slice(0, 1000) }))}
                placeholder="Lời chúc trên thiệp / yêu cầu hoàn thiện mẫu..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>

            {/* VI.3 Quản lý Hợp đồng & Tiến độ */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-semibold text-slate-700">Hợp đồng &amp; Tiến độ thanh toán</div>
                {(!Array.isArray(detailDraft.contractMilestones) || detailDraft.contractMilestones.length === 0) ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDetailDraft((d) => ({
                        ...d,
                        progressStage: d.progressStage || 'deposit',
                        contractMilestones: buildDefaultContractMilestones(detailOrder.total, detailOrder.paidAmount),
                      }))
                    }
                    className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold"
                  >
                    + Tạo tiến độ 3 đợt chuẩn
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="w-36">
                      <SaasSelect
                        value={detailDraft.progressStage || 'deposit'}
                        options={CONTRACT_PROGRESS_STAGES}
                        onChange={async (v) => {
                          setDetailDraft((d) => ({ ...d, progressStage: v }));
                          await updateOrderContractProgress({
                            wsId,
                            orderId: detailOrder.id,
                            progressStage: v,
                            contractMilestones: detailDraft.contractMilestones || [],
                            isDemoMode,
                          }).catch(() => {});
                          onLocalOrderPatch?.(detailOrder.id, { progressStage: v });
                          setDetailOrder((prev) => (prev ? { ...prev, progressStage: v } : null));
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {Array.isArray(detailDraft.contractMilestones) && detailDraft.contractMilestones.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-700">
                    <span>Đã thu: <strong className="text-slate-900 tabular-nums">{formatVnd(detailOrder.paidAmount || 0)}</strong> / {formatVnd(detailOrder.total || 0)}</span>
                    <div className="w-40">
                      <SaasSelect
                        value={milestonePayMethod}
                        onChange={setMilestonePayMethod}
                        options={[
                          { value: 'cash', label: 'Thu tiền mặt' },
                          { value: 'vietqr', label: 'Thu chuyển khoản' },
                          { value: 'card', label: 'Thu thẻ' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {detailDraft.contractMilestones.map((ms, idx) => {
                      const isPaid = ms.status === 'paid';
                      return (
                        <div key={ms.id || idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex-1 space-y-1">
                            {isPaid ? (
                              <>
                                <div className="font-semibold text-slate-900">{ms.name}</div>
                                <div className="text-[11px] text-slate-600 tabular-nums">
                                  Đã thu {formatVnd(ms.paidAmount || ms.amount)} {ms.paidAt ? `• ${ms.paidAt}` : ''} {ms.txnId ? `• ${ms.txnId}` : ''}
                                </div>
                              </>
                            ) : (
                              <div className="grid grid-cols-12 gap-1.5 items-center">
                                <input
                                  type="text"
                                  value={ms.name || ''}
                                  onChange={(e) =>
                                    setDetailDraft((d) => ({
                                      ...d,
                                      contractMilestones: d.contractMilestones.map((m, i) =>
                                        i === idx ? { ...m, name: e.target.value } : m
                                      ),
                                    }))
                                  }
                                  className="col-span-5 h-7 px-2 rounded border border-slate-200 text-xs"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  value={ms.amount ?? 0}
                                  onChange={(e) =>
                                    setDetailDraft((d) => ({
                                      ...d,
                                      contractMilestones: d.contractMilestones.map((m, i) =>
                                        i === idx ? { ...m, amount: Math.max(0, Number(e.target.value) || 0) } : m
                                      ),
                                    }))
                                  }
                                  className="col-span-4 h-7 px-2 rounded border border-slate-200 text-xs text-right tabular-nums"
                                />
                                <input
                                  type="text"
                                  value={ms.dueDate || ''}
                                  onChange={(e) =>
                                    setDetailDraft((d) => ({
                                      ...d,
                                      contractMilestones: d.contractMilestones.map((m, i) =>
                                        i === idx ? { ...m, dueDate: e.target.value } : m
                                      ),
                                    }))
                                  }
                                  placeholder="Hạn thu"
                                  className="col-span-3 h-7 px-2 rounded border border-slate-200 text-xs"
                                />
                              </div>
                            )}
                          </div>
                          {!isPaid && (
                            <button
                              type="button"
                              disabled={milestoneBusy || Number(ms.amount) <= 0}
                              onClick={() => setConfirmMilestone(ms)}
                              className="h-7 px-2.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-45 text-white text-[11px] font-semibold shrink-0"
                            >
                              Thu đợt này
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* VI.7 Giao hàng nhiều đợt & Bảng kê */}
            {(() => {
              const delProg = computeOrderDeliveryProgress(detailOrder);
              return (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-xs font-semibold text-slate-700">Giao hàng nhiều đợt &amp; Bảng kê</div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        Đã giao {delProg.totalDelivered}/{delProg.totalOrdered} SP • Còn lại {delProg.totalRemaining} SP
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {delProg.totalRemaining > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => exportDeliveryBatchManifest(detailOrder, 'remaining', { shopBrand })}
                            className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                          >
                            <FileSpreadsheet className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                            <span>Bảng kê phần còn lại</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBatchFormOpen((v) => !v)}
                            className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold"
                          >
                            + Tạo đợt giao
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {batchFormOpen && delProg.totalRemaining > 0 && (
                    <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={batchDate}
                          onChange={(e) => setBatchDate(e.target.value)}
                          placeholder="Ngày giao (dd/mm/yyyy)"
                          className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                        />
                        <input
                          type="text"
                          value={batchDriver}
                          onChange={(e) => setBatchDriver(e.target.value)}
                          placeholder="Tài xế / Chành xe"
                          className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                        />
                        <input
                          type="text"
                          value={batchNote}
                          onChange={(e) => setBatchNote(e.target.value)}
                          placeholder="Ghi chú đợt giao"
                          className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <div className="divide-y divide-slate-100">
                        {delProg.itemProgress
                          .filter((ip) => ip.remainingQty > 0)
                          .map((ip) => (
                            <div key={ip.key} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <span className="font-medium text-slate-900">{ip.name}</span>
                                <span className="ml-2 text-[11px] text-slate-500 tabular-nums">
                                  (Còn {ip.remainingQty}/{ip.orderedQty})
                                </span>
                              </div>
                              <input
                                type="number"
                                min="0"
                                max={ip.remainingQty}
                                step="any"
                                value={batchQtyMap[ip.key] ?? '0'}
                                onChange={(e) =>
                                  setBatchQtyMap((m) => ({ ...m, [ip.key]: e.target.value }))
                                }
                                className="w-20 h-7 px-2 rounded border border-slate-200 text-right text-xs tabular-nums"
                              />
                            </div>
                          ))}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setBatchFormOpen(false)}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                        >
                          Đóng
                        </button>
                        <button
                          type="button"
                          disabled={batchDeliveryBusy}
                          onClick={handleRecordDeliveryBatch}
                          className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
                        >
                          {batchDeliveryBusy ? 'Đang lưu...' : 'Xác nhận đợt giao'}
                        </button>
                      </div>
                    </div>
                  )}

                  {delProg.batches.length > 0 && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {delProg.batches.map((b) => (
                        <div key={b.id || b.batchNo} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">
                              Đợt {b.batchNo} • {b.date || ''}
                              {b.driverName ? ` • ${b.driverName}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {(b.items || []).map((it) => `${it.name} × ${it.qty}`).join(', ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            title="Xuất Excel"
                            onClick={() => exportDeliveryBatchManifest(detailOrder, b, { shopBrand })}
                            className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0"
                          >
                            <FileSpreadsheet className="w-3 h-3 text-[var(--fdl-primary-text)]" />
                            <span>Xuất</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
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
                  ...availableChannelOptions.map((ch) => ({ value: ch, label: ch })),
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
        {hasQuickOrderDraft && (
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
              <span>Đã lưu nháp</span>
            </span>
            <button
              type="button"
              onClick={() => clearQuickOrderDraft()}
              className="text-[11px] font-semibold text-rose-600 hover:underline"
            >
              Xóa nháp
            </button>
          </div>
        )}

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Chọn sản phẩm thêm vào đơn *</label>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              <SaasSelect
                value={cProdId}
                size="md"
                onChange={(v) => {
                  const found = sellableProducts.find((p) => p.id === v);
                  const firstVar = Array.isArray(found?.variants)
                    ? found.variants.find((vr) => vr && vr.active !== false && vr.status !== 'cancelled')
                    : null;
                  updateQuickOrderDraft({
                    cProdId: v,
                    cVariantId: firstVar ? firstVar.id || firstVar.name || '' : '',
                  });
                }}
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
              onChange={(e) => updateQuickOrderDraft({ cQty: e.target.value })}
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
          {(() => {
            const selectedProd = sellableProducts.find((p) => p.id === cProdId);
            const activeVars = Array.isArray(selectedProd?.variants)
              ? selectedProd.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
              : [];
            if (activeVars.length === 0) return null;
            return (
              <div className="mt-1.5">
                <SaasSelect
                  value={quickOrderDraft.cVariantId || ''}
                  size="sm"
                  placeholder="Chọn Size / Màu / Biến thể..."
                  onChange={(v) => updateQuickOrderDraft({ cVariantId: v })}
                  options={[
                    { value: '', label: 'Mặc định (không chọn biến thể)' },
                    ...activeVars.map((v) => {
                      const vLabel = v.name || [v.size, v.color].filter(Boolean).join(' / ');
                      return {
                        value: v.id || v.name,
                        label: `${vLabel}${v.stock !== undefined ? ` • Tồn ${v.stock}` : ''}`,
                      };
                    }),
                  ]}
                />
              </div>
            );
          })()}
        </div>

        {cCart.length > 0 && (
          <div className="pt-2 border-t border-slate-100 divide-y divide-slate-100">
            {cCart.map((it, idx) => {
              const itemKey = `${it.id}-${it.variantId || it.variantName || idx}`;
              const variantLabel = it.variantName || [it.size, it.color].filter(Boolean).join(' / ');
              return (
              <div key={itemKey} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {it.name}
                    {variantLabel ? ` (${variantLabel})` : ''}
                  </div>
                  <div className="text-[11px] font-light text-slate-900 tabular-nums">{formatVnd(it.price)}</div>
                </div>
                <div data-tour="orders-actions" className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      updateQuickOrderDraft((prev) => {
                        const next = (prev.cCart || [])
                          .map((x, i) => (i === idx ? { ...x, qty: x.qty - 1 } : x))
                          .filter((x) => x.qty > 0);
                        recalcQuickCartFee(next, prev.cChannel);
                        return {
                          ...prev,
                          cCart: next,
                          ...(!prev.cWeightManual ? { cWeightGram: String(computeCartWeightGram(next)) } : {}),
                        };
                      });
                    }}
                    className="w-6 h-6 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-bold"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-semibold tabular-nums">{it.qty}</span>
                  <button
                    type="button"
                    onClick={() => {
                      updateQuickOrderDraft((prev) => {
                        const next = (prev.cCart || []).map((x, i) =>
                          i === idx ? { ...x, qty: x.qty + 1 } : x
                        );
                        recalcQuickCartFee(next, prev.cChannel);
                        return {
                          ...prev,
                          cCart: next,
                          ...(!prev.cWeightManual ? { cWeightGram: String(computeCartWeightGram(next)) } : {}),
                        };
                      });
                    }}
                    className="w-6 h-6 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-bold"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateQuickOrderDraft((prev) => {
                        const next = (prev.cCart || []).filter((_, i) => i !== idx);
                        recalcQuickCartFee(next, prev.cChannel);
                        return {
                          ...prev,
                          cCart: next,
                          ...(!prev.cWeightManual ? { cWeightGram: String(computeCartWeightGram(next)) } : {}),
                        };
                      });
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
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
                updateQuickOrderDraft({ cChannel: ch });
              }}
              options={availableChannelOptions.map((ch) => ({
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
              onChange={(v) => updateQuickOrderDraft({ cCarrier: v })}
              options={ALL_CARRIER_OPTIONS.map((c) => ({ value: c, label: c }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Trạng thái giao</label>
            <SaasSelect
              value={cShippingStatus}
              size="md"
              onChange={(v) => updateQuickOrderDraft({ cShippingStatus: v })}
              options={[
                { value: 'new', label: 'Mới' },
                { value: 'shipping', label: 'Đang giao' },
                { value: 'completed', label: 'Hoàn thành' },
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Giảm giá (đ)</label>
            <input type="number" min="0" value={cDiscount} onChange={(e) => updateQuickOrderDraft({ cDiscount: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Phụ thu / Ship</label>
            <input type="number" min="0" value={cSurcharge} onChange={(e) => updateQuickOrderDraft({ cSurcharge: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mã tham chiếu</label>
            <input type="text" value={cPlatformId} onChange={(e) => updateQuickOrderDraft({ cPlatformId: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mã vận đơn</label>
            <input type="text" value={cTracking} onChange={(e) => updateQuickOrderDraft({ cTracking: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tên khách hàng</label>
            <input type="text" value={cCustName} onChange={(e) => updateQuickOrderDraft({ cCustName: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">SĐT</label>
            <input type="text" value={cCustPhone} onChange={(e) => updateQuickOrderDraft({ cCustPhone: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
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
              updateQuickOrderDraft({
                cProvince: next.province,
                cWard: next.ward,
                cAddress: next.detail,
              });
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
              onChange={(v) => updateQuickOrderDraft({ cPayMethod: v })}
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
            <input type="number" min="0" value={cPlatformFee} onChange={(e) => updateQuickOrderDraft({ cPlatformFee: e.target.value })} placeholder="0" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">COD dự kiến</label>
            <input type="text" value={cExpectedCod} onChange={(e) => updateQuickOrderDraft({ cExpectedCod: e.target.value })} placeholder="dd/mm/yyyy" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Trọng lượng (gram)</label>
            <input
              type="number"
              min="0"
              value={cWeightGram}
              onChange={(e) => {
                updateQuickOrderDraft({
                  cWeightManual: true,
                  cWeightGram: e.target.value,
                });
              }}
              placeholder={String(computeCartWeightGram(cCart) || 250)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Ghi chú đóng gói</label>
            <input type="text" value={cNote} onChange={(e) => updateQuickOrderDraft({ cNote: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
          </div>
        </div>
      </SideDrawer>

      {/* 4. Side Drawer Xuất Excel ĐVVC */}
      {(() => {
        const unpushedOrders = filterUnpushedCarrierOrders(filtered);
        const skippedCount = Math.max(0, filtered.length - unpushedOrders.length);
        const handleExportCarrierSubmit = (e) => {
          e.preventDefault();
          if (unpushedOrders.length === 0) return;
          const usedExports = Number(usage?.proActionsCount || 0);
          if (!canUseProAction(usedExports, limits)) {
            showToast(
              `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để tiếp tục.`,
              'err'
            );
            return;
          }
          const dateTag = new Date().toISOString().slice(0, 10);
          const effectivePayer = exportFormat === 'jnt' ? exportFeePayer : (exportFeePayer === 'receiver' ? 'receiver' : 'sender');
          if (exportFormat === 'vtp_22') {
            const wb = buildVietPostWorkbook(unpushedOrders, {
              products,
              productsMap: productsById,
              defaultService: exportService,
              feePayer: effectivePayer,
            });
            XLSX.writeFile(wb, `ViettelPost_DonHang_${dateTag}.xlsx`);
          } else if (exportFormat === 'ghn_light') {
            const wb = buildGhnLightWorkbook(unpushedOrders, {
              products,
              productsMap: productsById,
              servicePackage: Number(ghnServicePackage) || 2,
              requiredNoteCode: Number(ghnRequiredNoteCode) || 1,
              pickupShift: Number(ghnPickupShift) || 2,
              feePayer: effectivePayer,
              dropoffAtPostOffice: exportDropoffAtPostOffice,
            });
            XLSX.writeFile(wb, `GHN_HangNhe_${dateTag}.xlsx`);
          } else if (exportFormat === 'ghn_heavy') {
            const wb = buildGhnHeavyWorkbook(unpushedOrders, {
              products,
              productsMap: productsById,
              requiredNoteCode: Number(ghnRequiredNoteCode) || 1,
              pickupShift: Number(ghnPickupShift) || 2,
              feePayer: effectivePayer,
              dropoffAtPostOffice: exportDropoffAtPostOffice,
            });
            XLSX.writeFile(wb, `GHN_HangNang_${dateTag}.xlsx`);
          } else if (exportFormat === 'ghtk') {
            const wb = buildGhtkWorkbook(unpushedOrders, {
              products,
              productsMap: productsById,
              feePayer: effectivePayer,
              pickupAddress: ghtkPickupAddress.trim(),
              pickupSession: ghtkPickupSession,
              transportLabel: ghtkTransportLabel,
            });
            XLSX.writeFile(wb, `GHTK_DonHang_${dateTag}.xlsx`);
          } else if (exportFormat === 'jnt') {
            const wb = buildJtExpressWorkbook(unpushedOrders, {
              products,
              productsMap: productsById,
              jtService,
              feePayer: exportFeePayer,
              dropoffAtPostOffice: exportDropoffAtPostOffice,
              shopName: shopBrand?.shopName || workspace?.shopName || '',
            });
            XLSX.writeFile(wb, `JT_Express_DonHang_${dateTag}.xlsx`);
          } else {
            const wb = buildGeneralCarrierWorkbook(unpushedOrders, {
              products,
              productsMap: productsById,
            });
            XLSX.writeFile(wb, `DoiSoat_VanDon_${dateTag}.xlsx`);
          }
          setExportCarrierOpen(false);
          Promise.resolve(onIncrementProAction?.()).catch(() => {});
          showToast(`Đã xuất ${unpushedOrders.length} đơn hàng ra file Excel ĐVVC.`);
        };
        return (
          <SideDrawer
            open={exportCarrierOpen}
            onClose={() => setExportCarrierOpen(false)}
            title="Xuất Excel ĐVVC"
            subtitle="Tải danh sách đơn chưa đẩy lên đơn vị vận chuyển"
            widthClass="max-w-md"
            onSubmit={handleExportCarrierSubmit}
            footer={
              <>
                <button
                  type="button"
                  onClick={() => setExportCarrierOpen(false)}
                  className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={unpushedOrders.length === 0}
                  className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Tải file Excel ({unpushedOrders.length})</span>
                </button>
              </>
            }
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Định dạng mẫu Excel</label>
              <SaasSelect
                size="md"
                value={exportFormat}
                onChange={(nextFmt) => {
                  setExportFormat(nextFmt);
                  if (nextFmt !== 'jnt' && exportFeePayer === 'monthly') {
                    setExportFeePayer('sender');
                  }
                }}
                options={[
                  { value: 'vtp_22', label: 'Viettel Post — Chuẩn 22 cột' },
                  { value: 'ghn_light', label: 'GHN — Chuyển phát Hàng nhẹ' },
                  { value: 'ghn_heavy', label: 'GHN — Chuyển phát Hàng nặng' },
                  { value: 'ghtk', label: 'GHTK — File mẫu đăng đơn' },
                  { value: 'jnt', label: 'J&T Express — Nhập đơn hàng loạt' },
                  { value: 'general', label: 'Mẫu đối soát chung' },
                ]}
              />
            </div>

            {exportFormat === 'vtp_22' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dịch vụ Viettel Post mặc định</label>
                  <SaasSelect
                    size="md"
                    value={exportService}
                    onChange={setExportService}
                    options={VTP_SERVICE_OPTIONS}
                  />
                  <p className="mt-1 text-[11px] font-light text-slate-500">
                    Gói phổ thông (<strong className="font-medium text-slate-700">SCN, STK, SCOD, ECOD</strong>) dùng được ngay. Các gói <strong className="font-medium text-slate-700">thỏa thuận</strong> (LCOD, NCOD...) chỉ dùng khi shop đã ký hợp đồng với Viettel Post.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Người trả cước</label>
                  <SaasSelect
                    size="md"
                    value={exportFeePayer === 'receiver' ? 'receiver' : 'sender'}
                    onChange={setExportFeePayer}
                    options={[
                      { value: 'sender', label: 'Người gửi trả' },
                      { value: 'receiver', label: 'Người nhận trả' },
                    ]}
                  />
                </div>
              </>
            )}

            {(exportFormat === 'ghn_light' || exportFormat === 'ghn_heavy') && (
              <>
                {exportFormat === 'ghn_light' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Gói cước GHN</label>
                    <SaasSelect
                      size="md"
                      value={ghnServicePackage}
                      onChange={setGhnServicePackage}
                      options={[
                        { value: '2', label: '2 — Chuyển phát TMĐT' },
                      ]}
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Yêu cầu giao hàng</label>
                    <SaasSelect
                      size="md"
                      value={ghnRequiredNoteCode}
                      onChange={setGhnRequiredNoteCode}
                      options={[
                        { value: '1', label: '1 — Cho xem, không thử' },
                        { value: '2', label: '2 — Cho thử hàng' },
                        { value: '3', label: '3 — Không cho xem' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ca lấy hàng</label>
                    <SaasSelect
                      size="md"
                      value={ghnPickupShift}
                      onChange={setGhnPickupShift}
                      options={[
                        { value: '1', label: '1 — Ca Sáng' },
                        { value: '2', label: '2 — Ca Chiều' },
                      ]}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Người trả cước</label>
                  <SaasSelect
                    size="md"
                    value={exportFeePayer === 'receiver' ? 'receiver' : 'sender'}
                    onChange={setExportFeePayer}
                    options={[
                      { value: 'sender', label: 'Shop trả ship' },
                      { value: 'receiver', label: 'Khách trả ship' },
                    ]}
                  />
                </div>
                <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
                  <span className="text-xs font-medium text-slate-900">Gửi hàng tại bưu cục GHN</span>
                  <input
                    type="checkbox"
                    checked={exportDropoffAtPostOffice}
                    onChange={(e) => setExportDropoffAtPostOffice(e.target.checked)}
                    className="w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
                  />
                </label>
              </>
            )}

            {exportFormat === 'ghtk' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ / Hình thức lấy hàng</label>
                  <input
                    type="text"
                    value={ghtkPickupAddress}
                    onChange={(e) => setGhtkPickupAddress(e.target.value)}
                    placeholder="Để trống nếu dùng kho mặc định trên GHTK..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phiên lấy hàng</label>
                    <SaasSelect
                      size="md"
                      value={ghtkPickupSession}
                      onChange={setGhtkPickupSession}
                      options={[
                        { value: '', label: 'Mặc định GHTK' },
                        { value: 'Sáng', label: 'Sáng' },
                        { value: 'Chiều', label: 'Chiều' },
                        { value: 'Tối', label: 'Tối' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hình thức vận chuyển</label>
                    <SaasSelect
                      size="md"
                      value={ghtkTransportLabel}
                      onChange={setGhtkTransportLabel}
                      options={[
                        { value: '', label: 'Mặc định GHTK' },
                        { value: 'Đường bộ', label: 'Đường bộ' },
                        { value: 'Đường bay', label: 'Đường bay' },
                      ]}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Người trả ship</label>
                  <SaasSelect
                    size="md"
                    value={exportFeePayer === 'receiver' ? 'receiver' : 'sender'}
                    onChange={setExportFeePayer}
                    options={[
                      { value: 'sender', label: 'Shop trả' },
                      { value: 'receiver', label: 'Khách trả' },
                    ]}
                  />
                </div>
              </>
            )}

            {exportFormat === 'jnt' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Loại dịch vụ J&amp;T</label>
                    <SaasSelect
                      size="md"
                      value={jtService}
                      onChange={setJtService}
                      options={[
                        { value: 'EXPRESS', label: 'EXPRESS — Tiêu chuẩn' },
                        { value: 'SAME DAY', label: 'SAME DAY — Trong ngày' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Thanh toán cước ship</label>
                    <SaasSelect
                      size="md"
                      value={exportFeePayer}
                      onChange={setExportFeePayer}
                      options={[
                        { value: 'sender', label: 'PP_CASH — Shop trả ngay' },
                        { value: 'receiver', label: 'CC_CASH — Khách trả' },
                        { value: 'monthly', label: 'PP_PM — Shop trả cuối tháng' },
                      ]}
                    />
                  </div>
                </div>
                <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
                  <span className="text-xs font-medium text-slate-900">Gửi tại bưu cục J&amp;T</span>
                  <input
                    type="checkbox"
                    checked={exportDropoffAtPostOffice}
                    onChange={(e) => setExportDropoffAtPostOffice(e.target.checked)}
                    className="w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
                  />
                </label>
              </>
            )}

            <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="font-light text-slate-900">Đơn chưa đẩy vận đơn sẽ xuất</span>
                <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">{unpushedOrders.length} đơn</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="font-light text-slate-900">Đơn bỏ qua (đã có mã vận đơn / hoàn / hủy)</span>
                <span className="font-semibold text-slate-700 tabular-nums">{skippedCount} đơn</span>
              </div>
            </div>

            {unpushedOrders.length === 0 && (
              <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs font-light text-slate-900">
                Tất cả đơn đang hiển thị đều đã có mã vận đơn hoặc đã hoàn/hủy. Hãy nới bộ lọc nếu cần xuất thêm.
              </div>
            )}
          </SideDrawer>
        );
      })()}

      {/* 5. Side Drawer Nhập & Đối soát đơn sàn TMĐT */}
      <SideDrawer
        open={importDrawerOpen}
        onClose={() => {
          if (!importingExcel) setImportDrawerOpen(false);
        }}
        title="Nhập & Đối soát đơn sàn TMĐT"
        subtitle={importFileName ? `File: ${importFileName}` : 'Shopee / TikTok Shop / Lazada'}
        widthClass="max-w-3xl"
        onSubmit={handleConfirmExcelImport}
        footer={
          <>
            <button
              type="button"
              disabled={importingExcel}
              onClick={() => setImportDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={importingExcel || (importPreview?.newOrders?.length || 0) === 0}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {importingExcel
                  ? 'Đang nhập đơn...'
                  : `Xác nhận nhập ${importPreview?.newOrders?.length || 0} đơn`}
              </span>
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kênh bán áp dụng</label>
            <SaasSelect
              size="md"
              value={importChannelOverride}
              onChange={setImportChannelOverride}
              options={[
                { value: '', label: 'Tự nhận diện' },
                { value: 'Shopee', label: 'Shopee' },
                { value: 'TikTok Shop', label: 'TikTok Shop' },
                { value: 'Lazada', label: 'Lazada' },
              ]}
            />
          </div>
          <div className="text-xs font-light text-slate-900 sm:text-right pb-2">
            Mẫu nhận diện:{' '}
            <span className="font-semibold text-slate-900">
              {importPreview.detectedTemplate === 'tiktok_shop'
                ? 'TikTok Shop'
                : importPreview.detectedTemplate === 'shopee_sales'
                ? 'Shopee Bán hàng & Đối soát'
                : importPreview.detectedTemplate === 'shopee_seller'
                ? 'Shopee Seller Center'
                : 'Excel Sàn TMĐT'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 border-t border-b border-slate-100 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          <div className="py-2.5 sm:pr-3">
            <div className="text-[11px] font-light text-slate-900">Số đơn mới</div>
            <div className="text-sm font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
              {importPreview.newOrders.length} đơn
            </div>
          </div>
          <div className="py-2.5 sm:px-3">
            <div className="text-[11px] font-light text-slate-900">Đơn trùng bỏ qua</div>
            <div className="text-sm font-bold text-slate-700 tabular-nums mt-0.5">
              {importPreview.duplicateOrders.length} đơn
            </div>
          </div>
          <div className="py-2.5 sm:px-3">
            <div className="text-[11px] font-light text-slate-900">Tổng doanh thu</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {formatVnd(importPreview.totalGross)}
            </div>
          </div>
          <div className="py-2.5 sm:px-3">
            <div className="text-[11px] font-light text-slate-900">Tổng phí sàn</div>
            <div className="text-sm font-bold text-rose-600 tabular-nums mt-0.5">
              -{formatVnd(importPreview.totalPlatformFee)}
            </div>
          </div>
          <div className="py-2.5 sm:pl-3">
            <div className="text-[11px] font-light text-slate-900">Thực nhận</div>
            <div className="text-sm font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
              {formatVnd(importPreview.totalNetRevenue)}
            </div>
          </div>
        </div>

        {importPreview.unmatchedItemsCount > 0 && (
          <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs font-light text-slate-900">
            Có <strong className="font-semibold text-amber-800">{importPreview.unmatchedItemsCount}</strong> dòng sản phẩm chưa khớp SKU hoặc Tên trong kho. Đơn vẫn được nhập bình thường, hệ thống chỉ trừ tồn kho cho các sản phẩm đã khớp.
          </div>
        )}

        <div className="border-t border-b border-slate-100 overflow-x-auto max-h-[300px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap border-b border-slate-200">
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2">Mã sàn</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2">Ngày</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2">Khách / Vận đơn</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2">SP khớp kho</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2 text-right">Tổng đơn</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2 text-right">Phí sàn</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2 text-right">Thực nhận</th>
                <th className="sticky top-0 z-10 bg-white px-2.5 py-2">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {importPreview.orders.map((ord, idx) => {
                const items = Array.isArray(ord.items) ? ord.items : [];
                const matchedCount = items.filter((it) => it.matched).length;
                const statusMeta =
                  SHIPPING_STATUSES.find((s) => s.id === ord.shippingStatus) || SHIPPING_STATUSES[2];
                return (
                  <tr
                    key={`${ord.platformOrderId || ord.trackingCode || 'row'}-${idx}`}
                    className={ord.isDuplicate ? 'opacity-50' : ''}
                  >
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      <div className="font-mono font-medium text-slate-900">
                        {ord.platformOrderId || '—'}
                      </div>
                      <div className="text-[11px] font-light text-slate-900">{ord.channel}</div>
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap tabular-nums text-slate-900">
                      {ord.dateStr}
                    </td>
                    <td className="px-2.5 py-2 min-w-[140px] max-w-[200px]">
                      <div className="font-medium text-slate-900 truncate">{ord.customerName}</div>
                      <div className="text-[11px] font-mono font-light text-slate-900 truncate">
                        {ord.trackingCode || ord.customerPhone || '—'}
                      </div>
                    </td>
                    <td className="px-2.5 py-2 min-w-[130px] max-w-[190px]">
                      <div
                        className={`font-semibold ${
                          matchedCount < items.length ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        {matchedCount}/{items.length} SP
                      </div>
                      <div className="text-[11px] font-light text-slate-900 truncate">
                        {items[0]?.name || '—'}
                      </div>
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatVnd(ord.total)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-light text-rose-600 tabular-nums whitespace-nowrap">
                      {Number(ord.platformFee) > 0 ? `-${formatVnd(ord.platformFee)}` : '—'}
                    </td>
                    <td className="px-2.5 py-2 text-right font-bold text-[var(--fdl-primary-text)] tabular-nums whitespace-nowrap">
                      {formatVnd(ord.netRevenue)}
                    </td>
                    <td className="px-2.5 py-2 whitespace-nowrap">
                      {ord.isDuplicate ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                          <span>Trùng bỏ qua</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              ord.shippingStatus === 'cancelled'
                                ? 'bg-rose-500'
                                : ord.shippingStatus === 'returned'
                                ? 'bg-amber-500'
                                : ord.shippingStatus === 'shipping'
                                ? 'bg-sky-500'
                                : 'bg-[var(--fdl-primary)]'
                            }`}
                          />
                          <span>{statusMeta?.label || 'Hoàn thành'}</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-2.5 pt-1">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={importDeductStock}
              onChange={(e) => setImportDeductStock(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
            />
            <span className="text-xs font-medium text-slate-900">
              Tự động trừ tồn kho cho các sản phẩm khớp SKU/Tên
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={importReconcileCashbook}
              onChange={(e) => setImportReconcileCashbook(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
            />
            <span className="text-xs font-medium text-slate-900">
              Ghi nhận Doanh thu thực nhận vào Sổ Thu–Chi cho các đơn Đã hoàn tất
            </span>
          </label>
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmCancelOrder)}
        tone="danger"
        title="Xác nhận hủy & ẩn đơn hàng?"
        description={
          confirmCancelOrder
            ? `Đơn ${confirmCancelOrder.id} sẽ chuyển sang trạng thái Đã hủy, ẩn khỏi danh sách đang hoạt động (xem lại trong bộ lọc Đã hủy) và tự động hoàn lại tồn kho sản phẩm.`
            : ''
        }
        confirmLabel="Xác nhận hủy đơn"
        onClose={() => setConfirmCancelOrder(null)}
        onConfirm={() => {
          if (confirmCancelOrder) handleCancelAndArchiveOrder(confirmCancelOrder);
        }}
      />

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

      <ConfirmDialog
        open={Boolean(confirmMilestone)}
        tone="primary"
        title="Xác nhận thu tiền theo đợt hợp đồng?"
        description={
          confirmMilestone && detailOrder
            ? `Ghi nhận đã thu "${confirmMilestone.name}" (${formatVnd(confirmMilestone.amount)}) cho hợp đồng/đơn ${detailOrder.id} vào Sổ Thu–Chi và tự động trừ công nợ liên kết?`
            : ''
        }
        confirmLabel={milestoneBusy ? 'Đang xử lý...' : 'Xác nhận thu tiền'}
        onClose={() => {
          if (!milestoneBusy) setConfirmMilestone(null);
        }}
        onConfirm={handleConfirmMilestonePayment}
      />

      {/* VI.2 SideDrawer Tra cứu Bảo hành theo SĐT / IMEI */}
      <SideDrawer
        open={warrantyDrawerOpen}
        onClose={() => setWarrantyDrawerOpen(false)}
        title="Tra cứu IMEI / Serial & Bảo hành"
        subtitle="Tìm nhanh theo SĐT khách hàng, mã IMEI / Serial, tên SP hoặc mã đơn"
        widthClass="max-w-xl"
        footer={
          <button
            type="button"
            onClick={() => setWarrantyDrawerOpen(false)}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Đóng
          </button>
        }
      >
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={warrantyQuery}
            onChange={(e) => setWarrantyQuery(e.target.value)}
            placeholder="Nhập SĐT khách, IMEI / Serial, hoặc mã đơn..."
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        {(() => {
          const hits = lookupWarrantyRecords({
            products,
            orders,
            query: warrantyQuery,
            todayIso: todayKey,
          });
          if (hits.length === 0) {
            return (
              <div className="py-10 text-center text-xs font-light text-slate-600">
                Không tìm thấy bản ghi IMEI / Serial hoặc bảo hành phù hợp.
              </div>
            );
          }
          return (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {hits.slice(0, 50).map((rec, idx) => {
                const matchedOrder = (orders || []).find((o) => o && o.id === rec.orderId);
                return (
                  <div key={`${rec.productId}-${rec.code}-${idx}`} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-slate-900">
                        <span className="font-mono text-[var(--fdl-primary-text)]">{rec.code || 'Theo đơn'}</span>
                        <span className="mx-1.5 text-slate-300">•</span>
                        <span>{rec.productName}</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {rec.customerName || 'Khách lẻ'}{rec.customerPhone ? ` • ${rec.customerPhone}` : ''}
                        {rec.orderId ? ` • Đơn ${rec.orderId}` : ''}
                      </div>
                      <div className="text-[11px] tabular-nums">
                        {rec.warrantyMonths > 0 ? (
                          <span className={rec.isActiveWarranty ? 'text-[var(--fdl-primary-text)] font-medium' : 'text-rose-600 font-medium'}>
                            BH {rec.warrantyMonths} tháng{rec.warrantyExpiresAt ? ` (đến ${formatExpiryDmy(rec.warrantyExpiresAt) || rec.warrantyExpiresAt})` : ''}
                            {rec.warrantyExpiresAt ? (rec.isActiveWarranty ? ' • Còn hạn' : ' • Hết hạn') : ''}
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            {rec.status === 'in_stock' ? 'Sẵn bán trong kho' : rec.status === 'rented' ? 'Đang cho thuê' : 'Không ghi thời hạn BH'}
                          </span>
                        )}
                      </div>
                    </div>
                    {matchedOrder && (
                      <button
                        type="button"
                        onClick={() => setPrintOrderModal({ docType: 'warranty', order: matchedOrder })}
                        className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0"
                      >
                        <Printer className="w-3 h-3 text-slate-500" />
                        <span>In phiếu BH</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </SideDrawer>

      {/* VII.4 SideDrawer & ConfirmDialog Bảng kê chuyến xe (TRP-XXXXXX) */}
      {(() => {
        const fuelNum = Math.max(0, Number(String(tripFuelExpense || '').replace(/[^\d]/g, '')) || 0);
        const tollNum = Math.max(0, Number(String(tripTollExpense || '').replace(/[^\d]/g, '')) || 0);
        const otherNum = Math.max(0, Number(String(tripOtherExpense || '').replace(/[^\d]/g, '')) || 0);
        const totalTripExpense = fuelNum + tollNum + otherNum;
        const candidateOrders = (orders || []).filter(
          (o) => o && o.shippingStatus !== 'cancelled' && o.status !== 'cancelled' && o.active !== false
        );
        const existingTripsMap = new Map();
        (orders || []).forEach((o) => {
          if (!o?.tripManifestId) return;
          const cur = existingTripsMap.get(o.tripManifestId) || {
            id: o.tripManifestId,
            driverName: o.tripDriverName || '',
            vehiclePlate: o.tripVehiclePlate || '',
            routeName: o.tripRouteName || '',
            orders: [],
            totalAmount: 0,
          };
          cur.orders.push(o);
          cur.totalAmount += Number(o.total) || 0;
          existingTripsMap.set(o.tripManifestId, cur);
        });
        const existingTrips = Array.from(existingTripsMap.values());

        const executeCreateTripManifest = async () => {
          if (tripSelectedOrderIds.length === 0 || tripBusy) return;
          setTripBusy(true);
          try {
            const res = await createTripManifestTransaction({
              user,
              wsId,
              driverName: tripDriverName,
              vehiclePlate: tripVehiclePlate,
              routeName: tripRouteName,
              dateStr: tripDateStr,
              orderIds: tripSelectedOrderIds,
              tripExpenses: { fuel: fuelNum, toll: tollNum, other: otherNum },
              note: tripNote,
              branchId,
              isDemoMode,
            });
            res.orderIds.forEach((oid) => {
              onLocalOrderPatch?.(oid, res.orderPatch);
            });
            if (res.txnEntry) {
              onLocalCashbookAdd?.(res.txnEntry);
            }
            setConfirmTripSubmit(false);
            setTripSelectedOrderIds([]);
            setTripFuelExpense('');
            setTripTollExpense('');
            setTripOtherExpense('');
            setTripNote('');
            setTripDrawerOpen(false);
            showToast(
              `Đã lập bảng kê chuyến ${res.tripManifestId} (${res.orderIds.length} vận đơn${res.totalExpenses > 0 ? `, chi phí ${formatVnd(res.totalExpenses)}` : ''}).`
            );
          } catch (err) {
            showToast(translateAppError(err, 'Không thể lập bảng kê chuyến xe.'), 'err');
          } finally {
            setTripBusy(false);
          }
        };

        return (
          <>
            <SideDrawer
              open={tripDrawerOpen}
              onClose={() => !tripBusy && setTripDrawerOpen(false)}
              title="Bảng kê chuyến xe (TRP-)"
              subtitle="Gom nhiều vận đơn vào 1 chuyến xe và hạch toán chi phí dầu / cầu đường vào Sổ quỹ"
              widthClass="max-w-2xl"
              onSubmit={(e) => {
                e.preventDefault();
                if (tripSelectedOrderIds.length === 0) {
                  showToast('Vui lòng chọn ít nhất 1 vận đơn để gom chuyến.', 'err');
                  return;
                }
                if (totalTripExpense > 0) {
                  setConfirmTripSubmit(true);
                } else {
                  executeCreateTripManifest();
                }
              }}
              footer={
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-700 tabular-nums">
                    Đã chọn <strong>{tripSelectedOrderIds.length}</strong> vận đơn • Chi phí: <strong>{formatVnd(totalTripExpense)}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={tripBusy}
                      onClick={() => setTripDrawerOpen(false)}
                      className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={tripBusy || tripSelectedOrderIds.length === 0}
                      className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      {tripBusy ? 'Đang lưu...' : 'Lập bảng kê chuyến xe'}
                    </button>
                  </div>
                </div>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tài xế phụ trách</label>
                  <input
                    type="text"
                    value={tripDriverName}
                    onChange={(e) => setTripDriverName(e.target.value)}
                    placeholder="VD: Anh Hùng"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Biển số xe</label>
                  <input
                    type="text"
                    value={tripVehiclePlate}
                    onChange={(e) => setTripVehiclePlate(e.target.value.toUpperCase())}
                    placeholder="VD: 51C-889.12"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tuyến đường</label>
                  <input
                    type="text"
                    value={tripRouteName}
                    onChange={(e) => setTripRouteName(e.target.value)}
                    placeholder="VD: TP.HCM - Bình Dương"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày chạy</label>
                  <input
                    type="text"
                    value={tripDateStr}
                    onChange={(e) => setTripDateStr(e.target.value)}
                    placeholder="dd/mm/yyyy"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tiền dầu (đ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tripFuelExpense}
                    onChange={(e) => setTripFuelExpense(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cầu đường / Bến (đ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tripTollExpense}
                    onChange={(e) => setTripTollExpense(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Chi phí khác (đ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tripOtherExpense}
                    onChange={(e) => setTripOtherExpense(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú chuyến xe</label>
                <input
                  type="text"
                  value={tripNote}
                  onChange={(e) => setTripNote(e.target.value)}
                  placeholder="Ghi chú giao nhận hoặc phụ phí..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                  <span>Chọn vận đơn đưa vào chuyến ({candidateOrders.length} đơn)</span>
                  {tripSelectedOrderIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTripSelectedOrderIds([])}
                      className="text-[11px] font-medium text-rose-600 hover:underline"
                    >
                      Bỏ chọn tất cả
                    </button>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100">
                  {candidateOrders.slice(0, 40).map((o) => {
                    const checked = tripSelectedOrderIds.includes(o.id);
                    return (
                      <label
                        key={o.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50 px-1"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setTripSelectedOrderIds((prev) =>
                                e.target.checked ? [...prev, o.id] : prev.filter((x) => x !== o.id)
                              )
                            }
                            className="w-3.5 h-3.5 accent-[var(--fdl-primary)] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-slate-900">
                              {o.id}
                              {o.tripManifestId && (
                                <span className="ml-2 text-[11px] text-[var(--fdl-primary-text)]">
                                  ({o.tripManifestId})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-light text-slate-700 truncate">
                              {o.customerName || 'Khách lẻ'} • {o.shippingAddress || o.channel || o.dateStr || '-'}
                            </div>
                          </div>
                        </div>
                        <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                          {formatVnd(o.total)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {existingTrips.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    Các bảng kê chuyến xe đã lập ({existingTrips.length})
                  </div>
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {existingTrips.map((trp) => (
                      <div key={trp.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-[var(--fdl-primary-text)]">
                            {trp.id}
                            {trp.vehiclePlate ? <span className="ml-2 text-slate-900">{trp.vehiclePlate}</span> : null}
                          </div>
                          <div className="text-[11px] font-light text-slate-900 truncate">
                            {trp.orders.length} vận đơn
                            {trp.driverName ? ` • Tài xế: ${trp.driverName}` : ''}
                            {trp.routeName ? ` • ${trp.routeName}` : ''}
                          </div>
                        </div>
                        <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                          {formatVnd(trp.totalAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SideDrawer>

            <ConfirmDialog
              open={confirmTripSubmit}
              tone="primary"
              title="Xác nhận lập bảng kê & hạch toán chi phí chuyến xe?"
              description={`Gom ${tripSelectedOrderIds.length} vận đơn vào bảng kê chuyến xe và ghi phiếu chi ${formatVnd(totalTripExpense)} (Dầu ${formatVnd(fuelNum)} + Cầu đường ${formatVnd(tollNum)} + Khác ${formatVnd(otherNum)}) vào Sổ Thu–Chi?`}
              confirmLabel={tripBusy ? 'Đang lưu...' : 'Xác nhận hạch toán'}
              onClose={() => !tripBusy && setConfirmTripSubmit(false)}
              onConfirm={executeCreateTripManifest}
            />
          </>
        );
      })()}

      <OrderExchangeModal
        open={Boolean(exchangeOrder)}
        onClose={() => setExchangeOrder(null)}
        order={exchangeOrder}
        products={products}
        user={user}
        wsId={wsId}
        isDemoMode={isDemoMode}
        onToast={(msg, tone) => {
          showToast(msg, tone === 'error' ? 'err' : 'ok');
          onToast?.(msg, tone);
        }}
        onConfirmExchange={async (result) => {
          const ticket = result?.exchangeTicket || null;
          const txn = result?.txnEntry || null;
          if (ticket && exchangeOrder?.id) {
            const workingById = new Map(
              (products || []).map((p) => [p.id, { ...p, variants: Array.isArray(p.variants) ? p.variants.map((v) => ({ ...v })) : p.variants }])
            );
            const touchedIds = new Set();
            (ticket.returnedItems || []).forEach((it) => {
              const p = workingById.get(it.productId);
              if (!p) return;
              let nextVariants = p.variants;
              if ((it.variantId || it.variantName) && hasTrackedVariantStocks(nextVariants)) {
                nextVariants = restoreVariantStock(nextVariants, it.variantId || it.variantName, it.qty);
              }
              const nextStock =
                hasTrackedVariantStocks(nextVariants) && (it.variantId || it.variantName)
                  ? sumVariantStocks(nextVariants)
                  : Math.round(((Number(p.stock) || 0) + Number(it.qty || 0)) * 10000) / 10000;
              workingById.set(it.productId, { ...p, stock: nextStock, ...(nextVariants ? { variants: nextVariants } : {}) });
              touchedIds.add(it.productId);
            });
            (ticket.newItems || []).forEach((it) => {
              const p = workingById.get(it.productId);
              if (!p) return;
              let nextVariants = p.variants;
              if ((it.variantId || it.variantName) && hasTrackedVariantStocks(nextVariants)) {
                nextVariants = deductVariantStock(nextVariants, it.variantId || it.variantName, it.qty);
              }
              const nextStock =
                hasTrackedVariantStocks(nextVariants) && (it.variantId || it.variantName)
                  ? sumVariantStocks(nextVariants)
                  : Math.max(0, Math.round(((Number(p.stock) || 0) - Number(it.qty || 0)) * 10000) / 10000);
              workingById.set(it.productId, { ...p, stock: nextStock, ...(nextVariants ? { variants: nextVariants } : {}) });
              touchedIds.add(it.productId);
            });
            touchedIds.forEach((pid) => {
              const upd = workingById.get(pid);
              if (upd) {
                onLocalProductPatch?.(pid, {
                  stock: upd.stock,
                  ...(upd.variants ? { variants: upd.variants } : {}),
                });
              }
            });
            if (txn) {
              onLocalCashbookAdd?.(txn);
            }
            if (typeof onSaveSubdoc === 'function') {
              await onSaveSubdoc('exchange_tickets', ticket).catch(() => {});
            }
            const nextTickets = [
              ...(Array.isArray(exchangeOrder.exchangeTickets) ? exchangeOrder.exchangeTickets : []),
              ticket,
            ];
            const orderPatch = {
              latestExchangeId: ticket.id,
              latestExchangeTicket: ticket,
              exchangeTickets: nextTickets,
            };
            if (!isDemoMode && wsId) {
              updateOrderDetails(wsId, exchangeOrder.id, orderPatch).catch(() => {});
            }
            onLocalOrderPatch?.(exchangeOrder.id, orderPatch);
            setDetailOrder((prev) => (prev && prev.id === exchangeOrder.id ? { ...prev, ...orderPatch } : prev));
          }
          await onOrderExchanged?.(result);
        }}
      />

      {(printOrderModal?.order || printOrderModal?.docData) && (
        <ReceiptModal
          docType={printOrderModal.docType}
          order={printOrderModal.order}
          docData={printOrderModal.docData}
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          catalogs={catalogs}
          onClose={() => setPrintOrderModal(null)}
        />
      )}
    </div>
  );
}
