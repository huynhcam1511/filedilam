import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Search,
  X,
  LayoutGrid,
  FileText,
  Truck,
  HelpCircle,
  Printer,
  Zap,
  Receipt,
  LayoutDashboard,
  ShoppingCart,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  LogOut,
  User,
  PhoneCall,
  MessageSquarePlus,
  Monitor,
  Clock,
  Sparkles,
  Tag,
  Calendar,
  ChefHat,
  ArrowLeftRight,
  Camera,
  Keyboard,
  Bell,
  Scale,
  Settings,
  Users,
} from 'lucide-react';
import { auth, db } from '../firebase';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import SpotlightTour, { getTourStepsForContext } from '../components/SpotlightTour';
import PasswordConfirmDialog from '../components/PasswordConfirmDialog';
import AddressPicker2Level, { composeFullAddress } from '../components/AddressPicker2Level';
import { isDateLocked } from '../services/auditLog';
import {
  buildKitchenTicketPayload,
  mergeOrderTables,
  sanitizeKitchenTicketPayload,
  splitOrderTableItems,
} from '../services/kitchenTickets';
import {
  FNB_DELIVERY_APP_COMMISSIONS,
  computeChannelAdjustedPrice,
  computeEffectiveProductAvailability,
  computeFoodAppCommission,
  getNextDailyPagerNumber,
  sanitizeFnbModifiersForStorage,
} from '../services/fnbHelpers';
import * as quotaModule from '../services/quota';
import {
  buildVietQrUrl,
  calculateCartTotals,
  canCreateOrder,
  computeMaxAssemblableQty,
  computeStockDeductions,
  filterByPeriod,
  formatUserIdentity,
  getTodayKey,
  getWeekKey,
  hasPermission,
  loadPromotions,
  matchesInitials,
  normalizeVietQrName,
  resolveCartItemEffectiveQty,
} from '../services/quota';
import * as posStoreModule from '../services/posStore';
import {
  CONTRACT_PROGRESS_STAGES,
  GOLD_PURITY_OPTIONS,
  MAX_SAMPLE_IMAGE_CHARS,
  buildDefaultContractMilestones,
  checkInCustomerPackageTransaction,
  checkoutOrderTransaction,
  compressSampleImageToDataUrl,
  computeLaundryLineTotal,
  computeRentalAvailability,
  computeUtilityMeterReading,
  createSupportErrorTicket,
  formatGoldWeightLabel,
  isRentalStudioIndustry,
  normalizeContractMilestones,
  normalizeCustomerVehicles,
  normalizeShiftTemplates,
  playPosSuccessChime,
  pushOrderToGhn,
  pushOrderToGhtk,
  pushOrderToVtp,
  sanitizeSampleImageUrl,
  trackQuotaHitTelemetry,
  updateOrderDetails,
  validateOrderPayloadSize,
} from '../services/posStore';
import { resolvePosDefaultCarrierLabel } from '../services/shippingExcel';
import {
  ECOM_CHANNELS,
  getServiceSpotLabels,
  isMedicalPharmacyIndustry,
  isSpaBeautyIndustry,
  resolveIndustryPosFeatures,
  resolveWorkspaceEnabledModules,
} from '../services/industryPresets';
import {
  getProductVisual,
  getShopTheme,
  isGenericOrOtherPresetShopName,
} from '../services/shopTheme';
import { translateAppError } from '../services/errorMessages';
import {
  captureCompressedScreenshot,
  captureSessionError,
  getLatestSessionError,
} from '../services/errorTelemetry';
import {
  clearPosInvoicesDraft,
  readPosInvoicesDraft,
  writePosInvoicesDraft,
} from '../services/draftStorage';
import {
  applySessionCheckoutToPackages,
  formatSessionProgressLabel,
  isSessionPackageUsable,
  resolveProductSessionCount,
} from '../services/sessionPackages';
import {
  allocateSerials,
  computeWarrantyExpiresIso,
  deductLotsFefo,
  deductVariantStock,
  formatExpiryDmy,
  getExpiryAlertMeta,
  getNearestExpiryLot,
  sumVariantStocks,
} from '../services/inventoryLots';
import ReceiptModal from '../components/ReceiptModal';
import AccountPopover from '../components/AccountPopover';
import { findBankByBin } from '../components/BankPicker';
import SaasSelect from '../components/SaaSSelect';
import SupportTicketFields from '../components/SupportTicketFields';
import { PosSafetyBanner, WeightPricingPopover } from '../modules/WeightPricingModule';
import TableMapPage, { FnbModifierDrawer } from '../modules/TableKdsQrModule';
import { SerialTradeInHelper } from '../modules/SerialWarrantyPage';
import FnbPosBarPanel, { BookingPickerButton } from '../modules/fnb/FnbPosBarPanel';

const DEFAULT_SPA_BED_AREAS = [
  {
    id: 'default-spa-area',
    name: 'Khu vực phòng / giường',
    tables: [
      'Giường 01',
      'Giường 02',
      'Giường 03',
      'Giường 04',
      'Giường 05',
      'Giường 06',
      'Giường 07',
      'Giường 08',
    ],
  },
];

const POS_TICKET_CATEGORY_OPTIONS = [
  { value: 'bug_save_load', label: 'Lỗi không lưu / treo tải' },
  { value: 'bug_data_sync', label: 'Lệch số / lệch kho' },
  { value: 'bug_shipping', label: 'Lỗi kết nối ĐVVC' },
  { value: 'feature_feedback', label: 'Đánh giá tuần & Góp ý cải tiến' },
];

const MANUAL_DELIVERY_CARRIERS = [
  'Tự giao',
  'GHN',
  'GHTK',
  'Viettel Post',
  'J&T Express',
  'SPX',
];

const normalizePhoneKey = (phone) => String(phone || '').replace(/[\s.\-()]/g, '').trim();

const PAYMENT_OPTIONS = [
  { id: 'cash', label: 'Tiền mặt' },
  { id: 'vietqr', label: 'Chuyển khoản (VietQR)' },
  { id: 'card', label: 'Thẻ' },
  { id: 'debt', label: 'Ghi nợ' },
];

const PAYMENT_OPTIONS_SHORT = [
  { id: 'cash', label: 'Tiền mặt' },
  { id: 'vietqr', label: 'VietQR' },
  { id: 'card', label: 'Thẻ' },
  { id: 'debt', label: 'Ghi nợ' },
];

function ProductThumb({ item, sizeClass = 'w-9 h-9' }) {
  const src = item?.imageUrl || item?.image || '';
  const [imgError, setImgError] = useState(false);
  const resolvedClass = sizeClass.includes('rounded-') ? sizeClass : `${sizeClass} rounded-md`;

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={item?.displayName || item?.name || ''}
        onError={() => setImgError(true)}
        className={`${resolvedClass} object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  const visual = getProductVisual(item);
  if (visual.colorHex) {
    return (
      <div
        className={`${resolvedClass} border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0`}
        style={{ backgroundColor: `${visual.colorHex}18`, color: visual.colorHex }}
      >
        {visual.initials}
      </div>
    );
  }

  return (
    <div
      className={`${resolvedClass} bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0`}
    >
      {visual.initials}
    </div>
  );
}

function vnDateToIso(vnStr) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(vnStr || '').trim());
  if (!m) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

function isoToVnDate(isoStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoStr || '').trim());
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function offsetVnDate(daysOffset = 0) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function hasInvoiceDraftContent(inv) {
  if (!inv || typeof inv !== 'object') return false;
  if (Array.isArray(inv.cart) && inv.cart.length > 0) return true;
  if (
    Number(inv.discount) > 0 ||
    Number(inv.surcharge) > 0 ||
    Number(inv.depositApplied) > 0
  ) {
    return true;
  }
  if (
    String(inv.customerName || '').trim() ||
    String(inv.customerPhone || '').trim() ||
    inv.customerId
  ) {
    return true;
  }
  if (
    String(inv.orderNote || '').trim() ||
    String(inv.pagerNumber || '').trim() ||
    String(inv.shippingAddressDetail || '').trim() ||
    String(inv.shippingAddress || '').trim() ||
    String(inv.trackingCode || '').trim() ||
    Boolean(inv.ticketEnabled) ||
    Boolean(String(inv.returnDate || '').trim()) ||
    Boolean(String(inv.returnTime || '').trim()) ||
    Boolean(String(inv.conditionNotes || '').trim()) ||
    Boolean(inv.contractEnabled) ||
    Boolean(String(inv.giftCardNote || '').trim()) ||
    Boolean(inv.sampleImageUrl) ||
    Boolean(inv.utilityMeterEnabled) ||
    Boolean(String(inv.vehiclePlate || '').trim()) ||
    Boolean(inv.tradeInCredit) ||
    Boolean(
      inv.restaurantExtras &&
        (Number(inv.restaurantExtras.buffetAdults) > 0 ||
          Number(inv.restaurantExtras.serviceChargePct) > 0 ||
          Number(inv.restaurantExtras.vatPct) > 0 ||
          Number(inv.restaurantExtras.vipSurcharge) > 0 ||
          String(inv.restaurantExtras.taxCode || '').trim())
    )
  ) {
    return true;
  }
  if (
    String(inv.tableName || '').trim() ||
    inv.ktvId ||
    inv.ktvName ||
    String(inv.lengthCm || '').trim() ||
    String(inv.widthCm || '').trim() ||
    String(inv.heightCm || '').trim() ||
    inv.kitchenTicketId ||
    inv.bookingId ||
    inv.bookingCode ||
    inv.redeemFreeDrink ||
    inv.promoId ||
    inv.priceBookId ||
    inv.qrBankRef
  ) {
    return true;
  }
  return false;
}

function getNextInvoiceSeq(invoiceList = []) {
  const maxSeq = (Array.isArray(invoiceList) ? invoiceList : []).reduce((maxVal, inv, idx) => {
    const idMatch = /-(\d+)$/.exec(String(inv?.id || ''));
    const labelMatch = /(\d+)\s*$/.exec(String(inv?.label || ''));
    const idSeq = idMatch ? Number(idMatch[1]) : 0;
    const labelSeq = labelMatch ? Number(labelMatch[1]) : 0;
    return Math.max(maxVal, idSeq, labelSeq, idx + 1);
  }, 0);
  return Math.max(2, maxSeq + 1);
}

function resolveDailyOrderCode(ordersList = [], date = new Date(), prefix = 'POS') {
  if (typeof posStoreModule?.getNextDailyOrderCode === 'function') {
    return posStoreModule.getNextDailyOrderCode(ordersList, date, prefix);
  }
  const d = date instanceof Date ? date : new Date(date);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const datePart = `${yy}${mm}${dd}`;
  const cleanPrefix = String(prefix || 'POS').trim().toUpperCase() || 'POS';
  const re = new RegExp(`^${cleanPrefix}-${datePart}(\\d+)$`, 'i');
  let maxSeq = 0;
  (Array.isArray(ordersList) ? ordersList : []).forEach((o) => {
    const m = re.exec(String(o?.id || '').trim());
    if (m) {
      const n = Number(m[1]) || 0;
      if (n > maxSeq) maxSeq = n;
    }
  });
  return `${cleanPrefix}-${datePart}${String(maxSeq + 1).padStart(3, '0')}`;
}

function createEmptyInvoice(seq, preset, workspace, ordersList = []) {
  const isEcom = preset?.id === 'ecom';
  return {
    id: `INV-${Date.now().toString(36)}-${seq}`,
    label: `Hóa đơn ${seq}`,
    tableName: '',
    pagerNumber: '',
    ktvId: '',
    ktvName: '',
    kitchenTicketId: '',
    sentToKitchen: false,
    draftOrderCode: resolveDailyOrderCode(ordersList, new Date(), 'POS'),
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
    shippingProvince: '',
    shippingWard: '',
    shippingAddressDetail: '',
    channel: isEcom ? 'Online' : 'Tại quầy',
    carrier: resolvePosDefaultCarrierLabel(workspace?.defaultCarrier, isEcom ? 'GHN' : 'Tự giao'),
    carrierTouched: false,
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
    packageWeightGram: '',
    lengthCm: '',
    widthCm: '',
    heightCm: '',
    pushCarrierOnCheckout: false,
    paymentMethod: 'cash',
    qrBankRef: '',
    bookingId: '',
    bookingCode: '',
    depositApplied: 0,
    priceBookId: '',
    customerGroupId: '',
    customerGroupDiscount: 0,
    redeemPoints: false,
    redeemFreeDrink: false,
    barRoundCount: 0,
    enteredAtMs: 0,
    ticketEnabled: false,
    returnDate: '',
    returnTime: '',
    conditionNotes: '',
    giftCardEnabled: false,
    giftCardNote: '',
    sampleImageUrl: '',
    contractEnabled: false,
    progressStage: 'deposit',
    contractMilestones: [],
    utilityMeterEnabled: false,
    utilityMeterReading: {
      monthKey: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
      electricStart: 0,
      electricEnd: 0,
      electricRate: 3500,
      waterStart: 0,
      waterEnd: 0,
      waterRate: 15000,
    },
    vehiclePlate: '',
    vehicleModel: '',
    vehicleOdoKm: '',
    vatEnabled: false,
    restaurantExtras: null,
    tradeInCredit: null,
  };
}

function QtyStepperInput({ qty, onDecrease, onIncrease, onSetQty, compact = false, isDecimal = false }) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(qty));

  return (
    <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5">
      <button
        type="button"
        onClick={onDecrease}
        aria-label="Giảm số lượng"
        className="w-6 h-6 rounded-md hover:bg-white flex items-center justify-center text-slate-700 shrink-0"
      >
        <Minus className="w-3 h-3" />
      </button>
      <input
        type="number"
        min={isDecimal ? '0.1' : '0.01'}
        step={isDecimal ? '0.1' : 'any'}
        inputMode="decimal"
        aria-label="Số lượng"
        value={focused ? draft : String(qty)}
        onFocus={(e) => {
          setFocused(true);
          setDraft(String(qty));
          const input = e.currentTarget;
          setTimeout(() => input.select(), 0);
        }}
        onChange={(e) => {
          const val = e.target.value;
          setDraft(val);
          const parsed = parseFloat(val);
          if (Number.isFinite(parsed) && parsed > 0) {
            onSetQty(parsed);
          }
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseFloat(draft);
          if (Number.isFinite(parsed) && parsed > 0) {
            onSetQty(parsed);
          } else {
            setDraft(String(qty));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        className={`${
          compact ? 'w-11' : 'w-12'
        } h-6 px-0.5 text-center text-[16px] sm:text-xs font-bold text-slate-900 tabular-nums bg-transparent focus:bg-white rounded border border-transparent focus:border-[var(--fdl-primary)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
      />
      <button
        type="button"
        onClick={onIncrease}
        aria-label="Tăng số lượng"
        className="w-6 h-6 rounded-md bg-white shadow-2xs flex items-center justify-center text-slate-900 hover:text-[var(--fdl-primary-text)] shrink-0"
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

function ProductCardQtyStepper({
  qty,
  disabled = false,
  productLabel = 'sản phẩm',
  onAdd,
  onDecrease,
  onIncrease,
  onSetOrRemoveQty,
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => String(qty));

  if (qty <= 0) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onAdd?.();
        }}
        aria-label={`Thêm ${productLabel}`}
        className="w-7 h-7 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white inline-flex items-center justify-center shrink-0 transition"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center bg-white border border-[var(--fdl-primary-border)] rounded-lg p-0.5 shadow-2xs animate-popover-in shrink-0"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDecrease?.();
        }}
        aria-label={`Giảm ${productLabel}`}
        className="w-6 h-6 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-700 shrink-0 transition"
      >
        <Minus className="w-3 h-3" />
      </button>
      <input
        type="number"
        min="0"
        step="any"
        inputMode="numeric"
        aria-label={`Số lượng ${productLabel}`}
        value={focused ? draft : String(qty)}
        onFocus={(e) => {
          setFocused(true);
          setDraft(String(qty));
          const input = e.currentTarget;
          setTimeout(() => input.select(), 0);
        }}
        onChange={(e) => {
          const val = e.target.value;
          setDraft(val);
          const parsed = parseFloat(val);
          if (Number.isFinite(parsed) && parsed > 0) {
            onSetOrRemoveQty?.(parsed);
          }
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseFloat(draft);
          if (Number.isFinite(parsed) && parsed <= 0) {
            onSetOrRemoveQty?.(0);
          } else if (Number.isFinite(parsed) && parsed > 0) {
            onSetOrRemoveQty?.(parsed);
          } else {
            setDraft(String(qty));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const parsed = parseFloat(draft);
            if (Number.isFinite(parsed) && parsed <= 0) {
              setFocused(false);
              onSetOrRemoveQty?.(0);
            } else {
              e.currentTarget.blur();
            }
          }
        }}
        className="w-9 h-6 px-0.5 text-center text-[16px] sm:text-xs font-bold text-slate-900 tabular-nums bg-transparent focus:bg-slate-50 rounded border border-transparent focus:border-[var(--fdl-primary)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onIncrease?.();
        }}
        aria-label={`Tăng ${productLabel}`}
        className="w-6 h-6 rounded-md bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white flex items-center justify-center shrink-0 transition"
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

export default function PosPage({
  user = null,
  wsId,
  workspace,
  resolvedShopName = '',
  products = [],
  orders = [],
  shifts = [],
  cashbook = [],
  partners = [],
  staffList = [],
  staffRecord = null,
  attendance = [],
  catalogs = null,
  productCategories = [],
  optionGroups = [],
  combos = [],
  priceBooks = [],
  customerGroups = [],
  loyaltyConfig = null,
  pendingBookingOrder = null,
  prefillBookingOrder = null,
  prefillTableOrder = null,
  onClearPendingBookingOrder,
  onSaveSubdoc,
  onOpenTableMap = null,
  initialPosMode = '',
  onConsumeInitialPosMode = null,
  onCheckout = null,
  enableKitchenFlow = false,
  enabledModules = null,
  kitchenTickets = [],
  bookings = [],
  auditLogs = [],
  onLogAudit,
  onUpdateBookingStatus,
  onGoKitchen,
  onSwitchTab,
  canEnterManagement: canEnterManagementProp,
  entitlement = null,
  branchId = '',
  isDemoMode = false,
  searchQuery = '',
  usage,
  limits,
  planSummary = null,
  quotaSummary = null,
  shopBrand,
  preset,
  versionInfo = null,
  roleMode = 'owner',
  rolePermissions = null,
  securityConfig = null,
  linkedEmailStatus = null,
  staffSession = null,
  onGoInventory,
  onGoSettings,
  onGoOrders,
  onExitPos,
  onOpenAccount,
  onOpenPricing,
  onOpenThemeSettings,
  onOpenWhatsNew,
  onInstallPwa,
  onProfileUpdated,
  onRefreshEmailStatus,
  onToast,
  onOpenGuide,
  onOpenAssistant,
  onOpenFeedback,
  onBackToPortal,
  onOpenTrial,
  onSignInGoogle,
  onSignOut,
  onReprintOrder,
  onReprint,
  onLocalOrderAdd,
  onLocalOrderPatch,
  onLocalProductPatch,
  onLocalPartnerSync,
  onLocalCashbookAdd,
  onLocalShiftAdd,
  onLocalShiftUpdate,
  onLocalAttendanceAdd,
  onLocalAttendanceUpdate,
}) {
  const [posMode, setPosMode] = useState(() => {
    try {
      const saved = localStorage.getItem('fdl_pos_mode');
      if (saved === 'standard' || saved === 'delivery' || saved === 'table') return saved;
    } catch {}
    return 'standard';
  });
  const [selectedCat, setSelectedCat] = useState('Tất cả');
  const [localQuery, setLocalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const [posTerminalId, setPosTerminalId] = useState(() => {
    try {
      const saved = localStorage.getItem('fdl_pos_terminal_id');
      if (saved && saved.trim()) return saved.trim().toUpperCase().slice(0, 16);
    } catch {}
    return String(workspace?.defaultTerminalId || 'POS01').trim().toUpperCase().slice(0, 16) || 'POS01';
  });
  const [kitchenBellBanner, setKitchenBellBanner] = useState(null);
  const mountTsRef = useRef(Date.now());
  const seenBellKeysRef = useRef(new Set());
  const prevTicketStatusRef = useRef(null);
  const prevOutOfStockRef = useRef(null);
  const viewMode = 'grid';
  const isRentalStudio = useMemo(() => isRentalStudioIndustry(preset), [preset]);
  const rentalAvailability = useMemo(
    () => computeRentalAvailability(products, orders),
    [products, orders]
  );
  const [tourOpen, setTourOpen] = useState(false);
  const [oldOrdersOpen, setOldOrdersOpen] = useState(false);
  const [oldOrderQuery, setOldOrderQuery] = useState('');
  const [oldOrderPeriod, setOldOrderPeriod] = useState('7d');
  const [expandedOldOrderId, setExpandedOldOrderId] = useState('');
  const [supportOpen, setSupportOpen] = useState(false);
  const [pwdPromptOpen, setPwdPromptOpen] = useState(false);
  const pendingPosExitRef = useRef(null);
  const requestPosExit = (fn) => {
    if (typeof fn !== 'function') return;
    if (securityConfig?.requirePwdOnPosToAdmin && !securityConfig?.managerPasscodeHash) {
      pendingPosExitRef.current = fn;
      setPwdPromptOpen(true);
      return;
    }
    fn();
  };
  const [checkoutStep, setCheckoutStep] = useState('cart'); // 'cart' | 'customer' | 'payment'
  const [splitBillOpen, setSplitBillOpen] = useState(false);
  const [splitBillPeople, setSplitBillPeople] = useState(2);
  const [shiftDrawerOpen, setShiftDrawerOpen] = useState(false);
  const [shiftPromptDismissed, setShiftPromptDismissed] = useState(false);
  const [confirmCloseShiftOpen, setConfirmCloseShiftOpen] = useState(false);
  const [shiftOpeningCash, setShiftOpeningCash] = useState('500000');
  const shiftTemplateOptions = useMemo(() => {
    const list = normalizeShiftTemplates(workspace?.shiftTemplates);
    return list.map((t) => ({
      value: t.label || t.name,
      label: t.label || t.name,
    }));
  }, [workspace?.shiftTemplates]);
  const [shiftSlot, setShiftSlot] = useState(
    () => shiftTemplateOptions[0]?.value || 'Ca Sáng (08:00–14:00)'
  );
  useEffect(() => {
    if (!shiftTemplateOptions.length) return;
    setShiftSlot((prev) =>
      shiftTemplateOptions.some((o) => o.value === prev)
        ? prev
        : shiftTemplateOptions[0].value
    );
  }, [shiftTemplateOptions]);
  const [shiftLeadId, setShiftLeadId] = useState('');
  const [cashierStaffId, setCashierStaffId] = useState('');
  const [shiftOpenNote, setShiftOpenNote] = useState('');
  const [shiftClosingCash, setShiftClosingCash] = useState('');
  const [shiftCloseNote, setShiftCloseNote] = useState('');
  const [shiftBusy, setShiftBusy] = useState(false);

  const posFeatures = useMemo(
    () => resolveIndustryPosFeatures(preset, workspace),
    [preset, workspace]
  );
  const effectiveEnabledModules = useMemo(
    () =>
      Array.isArray(enabledModules)
        ? enabledModules
        : resolveWorkspaceEnabledModules(preset, workspace),
    [enabledModules, preset, workspace]
  );
  const isWeightPricingActive = effectiveEnabledModules.includes('weight_pricing');
  const isLotExpiryActive = effectiveEnabledModules.includes('lot_expiry');
  const isSerialWarrantyActive =
    effectiveEnabledModules.includes('serial_warranty') ||
    ['electronics', 'garage', 'jewelry_watch'].includes(String(preset?.id || '').toLowerCase());
  const blockExpiredLotsFlag = Boolean(
    workspace?.blockExpiredLots === true ||
      ['pharmacy', 'medical_clinic', 'central_kitchen', 'pet_agri'].includes(
        String(preset?.id || workspace?.industryId || workspace?.industry || '').toLowerCase()
      )
  );
  const isSpa = useMemo(
    () => isSpaBeautyIndustry(preset || workspace?.industryId || workspace?.industry),
    [preset, workspace?.industryId, workspace?.industry]
  );
  const isTableKdsActive = effectiveEnabledModules.includes('table_kds_qr') && !isSpa;
  const canUseTableMode = Boolean(
    effectiveEnabledModules.includes('table_kds_qr') || posFeatures.tableServiceMode === true
  );
  const spotLabels = useMemo(() => getServiceSpotLabels(preset), [preset]);
  const tableModeLabel =
    posFeatures.tableModeLabel || preset?.tableModeLabel || spotLabels?.tableModeLabel || 'Theo bàn';
  const canShowCupStickers = Boolean(
    preset?.l1Id === 'retail_fnb' ||
      preset?.indCode === 'IND-482910' ||
      preset?.id === 'retail_fnb' ||
      workspace?.industryId === 'retail_fnb' ||
      workspace?.industry === 'retail_fnb' ||
      workspace?.printConfig?.cupStickerEnabled === true
  );
  const showKitchenBarUi = Boolean(enableKitchenFlow && !isSpa);
  const showSpotMapStrip =
    showKitchenBarUi ||
    Boolean(
      isSpa &&
        (posFeatures.enableSpotMap ||
          (Array.isArray(workspace?.tableAreas) && workspace.tableAreas.length > 0))
    );

  useEffect(() => {
    if (!canUseTableMode && posMode === 'table') {
      setPosMode('standard');
    }
  }, [canUseTableMode, posMode]);

  useEffect(() => {
    if (!initialPosMode) return;
    if (initialPosMode === 'table' && canUseTableMode) {
      setPosMode('table');
    } else if (initialPosMode === 'delivery' || initialPosMode === 'standard') {
      setPosMode(initialPosMode);
    }
    onConsumeInitialPosMode?.();
  }, [initialPosMode, canUseTableMode]);

  const tableAreasList = useMemo(() => {
    const raw = Array.isArray(workspace?.tableAreas) ? workspace.tableAreas : [];
    if (raw.length > 0) {
      return raw
        .map((a, idx) => ({
          id: String(a?.id || `area-${idx + 1}`),
          name: String(a?.name || '').trim() || `Khu vực ${idx + 1}`,
          tables: Array.isArray(a?.tables)
            ? a.tables.map((t) => String(t || '').trim()).filter(Boolean)
            : [],
        }))
        .filter((a) => a.tables.length > 0);
    }
    if (isSpa) {
      return DEFAULT_SPA_BED_AREAS;
    }
    return [
      {
        id: 'default-area',
        name: 'Khu vực chính',
        tables: [
          'Bàn 01',
          'Bàn 02',
          'Bàn 03',
          'Bàn 04',
          'Bàn 05',
          'Bàn 06',
          'Bàn 07',
          'Bàn 08',
          'Bàn 09',
          'Bàn 10',
          'Bàn 11',
          'Bàn 12',
        ],
      },
    ];
  }, [workspace?.tableAreas, isSpa]);

  const TABLE_PRESETS = useMemo(() => {
    const set = new Set([spotLabels.takeawayLabel]);
    tableAreasList.forEach((a) => {
      a.tables.forEach((t) => set.add(t));
    });
    return Array.from(set);
  }, [tableAreasList, spotLabels.takeawayLabel]);
  const [customTableEditing, setCustomTableEditing] = useState(false);
  const [tableMapDrawerOpen, setTableMapDrawerOpen] = useState(false);
  const [tableDrawerOpen, setTableDrawerOpen] = useState(false);
  const [tableDrawerTab, setTableDrawerTab] = useState('split'); // 'split' | 'merge'
  const [splitSourceId, setSplitSourceId] = useState('');
  const [splitQuantities, setSplitQuantities] = useState({});
  const [splitTargetTable, setSplitTargetTable] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeSourceIds, setMergeSourceIds] = useState([]);
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);

  const activePendingKitchenCount = useMemo(
    () =>
      (kitchenTickets || []).filter(
        (t) =>
          t &&
          t.active !== false &&
          t.status !== 'cancelled' &&
          !t.deletedAt &&
          !t.deletedAtMs &&
          ['pending', 'preparing'].includes(String(t.status || 'pending'))
      ).length,
    [kitchenTickets]
  );

  const draftWsKey = wsId || 'demo';
  const hydratedDraftWsRef = useRef('');
  const [hydratedDraftWsKey, setHydratedDraftWsKey] = useState('');
  const invoiceSeqRef = useRef(2);
  const [invoices, setInvoices] = useState(() => [createEmptyInvoice(1, preset, workspace, orders)]);
  const [activeInvoiceId, setActiveInvoiceId] = useState(() => invoices[0]?.id || '');
  const latestDraftFlushRef = useRef({
    invoices: [],
    activeInvoiceId: '',
    draftWsKey: 'demo',
    hydrated: false,
  });

  const flushPosDraftNow = () => {
    const cur = latestDraftFlushRef.current;
    if (!cur || !cur.hydrated || !cur.draftWsKey) return;
    if (cur.invoices.length > 1 || cur.invoices.some(hasInvoiceDraftContent)) {
      writePosInvoicesDraft(cur.draftWsKey, {
        invoices: cur.invoices,
        activeInvoiceId: cur.activeInvoiceId,
      });
    } else {
      clearPosInvoicesDraft(cur.draftWsKey);
    }
  };

  useEffect(() => {
    const restored = readPosInvoicesDraft(draftWsKey);
    if (restored && Array.isArray(restored.invoices) && restored.invoices.length > 0) {
      invoiceSeqRef.current = getNextInvoiceSeq(restored.invoices);
      setInvoices(restored.invoices);
      setActiveInvoiceId(restored.activeInvoiceId || restored.invoices[0]?.id || '');
    } else {
      const fresh = createEmptyInvoice(1, preset, workspace, orders);
      invoiceSeqRef.current = 2;
      setInvoices([fresh]);
      setActiveInvoiceId(fresh.id);
    }
    hydratedDraftWsRef.current = draftWsKey;
    setHydratedDraftWsKey(draftWsKey);
  }, [draftWsKey]);

  useEffect(() => {
    latestDraftFlushRef.current = {
      invoices,
      activeInvoiceId,
      draftWsKey,
      hydrated: hydratedDraftWsRef.current === draftWsKey && hydratedDraftWsKey === draftWsKey,
    };
  }, [invoices, activeInvoiceId, draftWsKey, hydratedDraftWsKey]);

  useEffect(() => {
    return () => {
      flushPosDraftNow();
    };
  }, []);

  useEffect(() => {
    if (hydratedDraftWsRef.current !== draftWsKey || hydratedDraftWsKey !== draftWsKey) {
      return undefined;
    }
    const timer = setTimeout(() => {
      if (invoices.length > 1 || invoices.some(hasInvoiceDraftContent)) {
        writePosInvoicesDraft(draftWsKey, { invoices, activeInvoiceId });
      } else {
        clearPosInvoicesDraft(draftWsKey);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [invoices, activeInvoiceId, draftWsKey, hydratedDraftWsKey]);

  useEffect(() => {
    const defaultCarrierLabel = resolvePosDefaultCarrierLabel(
      workspace?.defaultCarrier,
      preset?.id === 'ecom' ? 'GHN' : 'Tự giao'
    );
    setInvoices((prev) =>
      prev.map((inv) => {
        const isUntouchedEmpty =
          !inv.carrierTouched &&
          (!inv.cart || inv.cart.length === 0) &&
          !String(inv.customerName || '').trim() &&
          !String(inv.customerPhone || '').trim() &&
          !inv.customerId;
        if (!isUntouchedEmpty || inv.carrier === defaultCarrierLabel) return inv;
        return { ...inv, carrier: defaultCarrierLabel };
      })
    );
  }, [workspace?.defaultCarrier, preset?.id]);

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
  const [weightPopoverState, setWeightPopoverState] = useState({
    open: false,
    item: null,
    product: null,
    initialMode: 'weight',
  });
  const [fnbModifierState, setFnbModifierState] = useState({
    open: false,
    product: null,
    cartRowKey: '',
    initialModifier: null,
  });
  const lastPrefillTableRef = useRef(null);
  const [checkInBusyPkgId, setCheckInBusyPkgId] = useState('');
  const [variantModalProd, setVariantModalProd] = useState(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [selectedVariantSize, setSelectedVariantSize] = useState('');
  const [selectedVariantColor, setSelectedVariantColor] = useState('');
  const [selectedOptionMap, setSelectedOptionMap] = useState({});
  const [mobileStep, setMobileStep] = useState('main'); // 'main' | 'cart' | 'customer' | 'pay'
  const setCheckoutStepSynced = (nextStep) => {
    setCheckoutStep(nextStep);
    setMobileStep((prev) => {
      if (prev === 'main') return prev;
      if (nextStep === 'customer') return 'customer';
      if (nextStep === 'payment') return 'pay';
      return 'cart';
    });
  };
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const autoPaidSignalHandledRef = useRef(new Set());
  const initializedSignalKeyRef = useRef('');
  const latestExecuteCheckoutRef = useRef(null);
  const deferredAutoPrintOrderCodeRef = useRef('');
  const lastOrderAutoPrintedIdsRef = useRef(new Set());
  const scannerBufRef = useRef({ chars: '', lastTs: 0 });
  const latestScannerContextRef = useRef({});
  const [vietqrPaidNotice, setVietqrPaidNotice] = useState(null);
  const [toast, setToast] = useState('');
  const [posToastErrorRecord, setPosToastErrorRecord] = useState(null);
  const [posToastTicketState, setPosToastTicketState] = useState({
    sending: false,
    sentTicketId: '',
    errorMsg: '',
  });
  const posToastSendingRef = useRef(false);
  const toastTimerRef = useRef(null);

  const showPosToast = (message, durationMs = 4000, errorRecord = null) => {
    setToast(message);
    setPosToastErrorRecord(errorRecord || null);
    posToastSendingRef.current = false;
    setPosToastTicketState({ sending: false, sentTicketId: '', errorMsg: '' });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (message && durationMs > 0) {
      toastTimerRef.current = setTimeout(() => {
        if (posToastSendingRef.current) return;
        setToast('');
        setPosToastErrorRecord(null);
        setPosToastTicketState({ sending: false, sentTicketId: '', errorMsg: '' });
      }, durationMs);
    }
  };
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Internal SideDrawer for POS "Báo lỗi & Góp ý" (no Manager Passcode, zero centered modal)
  const [feedbackDrawerOpen, setFeedbackDrawerOpen] = useState(false);
  const [posTicketCategory, setPosTicketCategory] = useState(POS_TICKET_CATEGORY_OPTIONS[0].value);
  const [posTicketSubject, setPosTicketSubject] = useState('');
  const [posTicketDetail, setPosTicketDetail] = useState('');
  const [posTicketAttachError, setPosTicketAttachError] = useState(() => Boolean(getLatestSessionError()));
  const [posTicketAttachScreenshot, setPosTicketAttachScreenshot] = useState(false);
  const [posTicketScreenshot, setPosTicketScreenshot] = useState('');
  const [posTicketCapturing, setPosTicketCapturing] = useState(false);
  const [posTicketSubmitting, setPosTicketSubmitting] = useState(false);
  const [posTicketError, setPosTicketError] = useState('');
  const [posTicketSuccess, setPosTicketSuccess] = useState('');

  const handleOpenPosFeedbackDrawer = async () => {
    setSupportOpen(false);
    setPosTicketError('');
    setPosTicketSuccess('');
    setPosTicketCapturing(true);
    let capturedShot = '';
    try {
      if (typeof window !== 'undefined') {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      capturedShot = await captureCompressedScreenshot();
    } catch {
      capturedShot = '';
    } finally {
      setPosTicketCapturing(false);
    }
    const latestErr = getLatestSessionError();
    const resolvedShot = capturedShot || latestErr?.screenshotDataUrl || '';
    setPosTicketScreenshot(resolvedShot);
    setPosTicketAttachScreenshot(Boolean(resolvedShot));
    setPosTicketAttachError(Boolean(latestErr));
    setFeedbackDrawerOpen(true);
  };

  const handleSubmitPosFeedback = async (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (posTicketSubmitting) return;
    const cleanSubject = String(posTicketSubject || '').trim();
    const cleanDetail = String(posTicketDetail || '').trim();
    const latestErr = posTicketAttachError ? getLatestSessionError() : null;

    if (!cleanSubject && !cleanDetail && !latestErr) {
      setPosTicketError('Vui lòng nhập tiêu đề hoặc mô tả chi tiết vấn đề cần gửi.');
      return;
    }
    if (!user?.uid) {
      setPosTicketError(
        'Bạn đang dùng chế độ Dùng thử chưa đăng nhập. Vui lòng đăng nhập để gửi báo lỗi hoặc nhắn Zalo 0938.134.576.'
      );
      return;
    }

    setPosTicketSubmitting(true);
    setPosTicketError('');
    setPosTicketSuccess('');
    try {
      const result = await createSupportErrorTicket({
        user,
        wsId: wsId || '',
        workspace,
        shopBrand,
        preset,
        roleMode,
        ticketCategory: posTicketCategory,
        subject: cleanSubject,
        description: cleanDetail,
        errorRecord: latestErr,
        screenshotDataUrl: posTicketAttachScreenshot ? posTicketScreenshot : '',
        source: 'pos_drawer',
        attachLatestError: Boolean(latestErr),
      });
      if (!result?.ok || !result?.ticketId) {
        throw new Error('TICKET_CREATE_FAILED');
      }
      setPosTicketSubject('');
      setPosTicketDetail('');
      setPosTicketScreenshot('');
      setPosTicketAttachScreenshot(false);
      setPosTicketSuccess(`Đã gửi báo lỗi (${result.ticketId})`);
      showPosToast(`Đã gửi báo lỗi (${result.ticketId})`, 4500);
    } catch (err) {
      setPosTicketError(
        `${translateAppError(err, 'Không thể gửi báo lỗi.')} Liên hệ Zalo 0938.134.576.`
      );
    } finally {
      setPosTicketSubmitting(false);
    }
  };

  const handleSendPosToastErrorTicket = async () => {
    if (posToastSendingRef.current || !posToastErrorRecord) return;
    if (!user?.uid) {
      setPosToastTicketState({
        sending: false,
        sentTicketId: '',
        errorMsg:
          'Vui lòng đăng nhập tài khoản để gửi báo lỗi tự động, hoặc nhắn Zalo 0938.134.576.',
      });
      return;
    }
    posToastSendingRef.current = true;
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setPosToastTicketState({ sending: true, sentTicketId: '', errorMsg: '' });
    try {
      const shot =
        posToastErrorRecord.screenshotDataUrl || (await captureCompressedScreenshot());
      const res = await createSupportErrorTicket({
        user,
        wsId: wsId || '',
        workspace,
        shopBrand,
        preset,
        roleMode,
        ticketCategory: 'bug_save_load',
        errorRecord: posToastErrorRecord,
        screenshotDataUrl: shot,
        source: 'one_tap_error',
        attachLatestError: true,
      });
      posToastSendingRef.current = false;
      if (res?.ok && res?.ticketId) {
        setPosToastTicketState({
          sending: false,
          sentTicketId: res.ticketId,
          errorMsg: '',
        });
      } else {
        setPosToastTicketState({
          sending: false,
          sentTicketId: '',
          errorMsg: 'Chưa gửi được báo lỗi. Liên hệ Zalo 0938.134.576.',
        });
      }
    } catch (err) {
      posToastSendingRef.current = false;
      setPosToastTicketState({
        sending: false,
        sentTicketId: '',
        errorMsg: `${translateAppError(err, 'Chưa gửi được báo lỗi.')} Liên hệ Zalo 0938.134.576.`,
      });
    }
  };

  const renderPosToastBanner = () => {
    if (!toast) return null;
    const isErr = Boolean(posToastErrorRecord);
    return (
      <div
        role={isErr ? 'alert' : 'status'}
        className={`border-l-2 pl-3 py-1 text-[11px] space-y-1.5 ${
          isErr ? 'border-rose-500 text-rose-700' : 'border-amber-500 text-slate-900'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="font-medium leading-snug">{toast}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => showPosToast('', 0)}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
        {isErr && (
          <div className="flex items-center gap-2 flex-wrap">
            {posToastTicketState.sentTicketId ? (
              <span className="text-[11px] font-semibold text-slate-900">
                Đã gửi báo lỗi ({posToastTicketState.sentTicketId})
              </span>
            ) : (
              <button
                type="button"
                disabled={posToastTicketState.sending}
                onClick={handleSendPosToastErrorTicket}
                className="h-7 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold disabled:opacity-50 transition"
              >
                {posToastTicketState.sending ? 'Đang gửi báo lỗi...' : 'Gửi báo lỗi cho kỹ thuật'}
              </button>
            )}
            {posToastTicketState.errorMsg && (
              <span className="text-[11px] font-normal text-rose-600">
                {posToastTicketState.errorMsg}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };
  const [lastOrder, setLastOrder] = useState(null);
  const [lastOrderDocType, setLastOrderDocType] = useState('');
  const [lastOrderAutoPrint, setLastOrderAutoPrint] = useState(false);
  const [queuedKitchenPrint, setQueuedKitchenPrint] = useState(null);
  const handleReprint = (order, docType) => {
    if (!order) return;
    setOldOrdersOpen(false);
    setQueuedKitchenPrint(null);
    const reprintHandler =
      typeof onReprintOrder === 'function'
        ? onReprintOrder
        : typeof onReprint === 'function'
        ? onReprint
        : null;
    if (reprintHandler) {
      if (docType) reprintHandler(order, docType);
      else reprintHandler(order);
      return;
    }
    setLastOrderAutoPrint(false);
    setLastOrderDocType(docType || '');
    setLastOrder(order);
  };
  const [pendingQrOrders, setPendingQrOrders] = useState([]);
  const [pendingQrRefs, setPendingQrRefs] = useState({});
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const searchInputRef = useRef(null);
  const supportRef = useRef(null);

  const activeShift = useMemo(
    () => (shifts || []).find((s) => s.status === 'open') || null,
    [shifts]
  );

  const customerPartners = useMemo(
    () =>
      (partners || []).filter(
        (p) => p && p.kind !== 'supplier' && p.status !== 'cancelled' && p.active !== false
      ),
    [partners]
  );

  const POS_TOUR_STORAGE_KEY = 'fdl_pos_tour_done_v1';
  const posTourSteps = useMemo(
    () => getTourStepsForContext('pos', roleMode),
    [roleMode]
  );

  useEffect(() => {
    const onReplay = () => setTourOpen(true);
    window.addEventListener('fdl:replay-pos-tour', onReplay);
    return () => window.removeEventListener('fdl:replay-pos-tour', onReplay);
  }, []);

  const preserveStepOnPosModeSwitchRef = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem('fdl_pos_mode', posMode);
    } catch {}
    if (preserveStepOnPosModeSwitchRef.current) {
      preserveStepOnPosModeSwitchRef.current = false;
      return;
    }
    setMobileStep('main');
    setCheckoutStep('cart');
  }, [posMode]);

  useEffect(() => {
    setCheckoutStep('cart');
  }, [activeInvoiceId]);

  const [logoError, setLogoError] = useState(false);
  const activeInd = preset?.id || 'retail_fnb';
  const rawShopBrandName = String(shopBrand?.shopName || '').trim();
  const rawWorkspaceShopName = String(workspace?.shopName || workspace?.name || '').trim();
  const customShopBrandName =
    rawShopBrandName && !isGenericOrOtherPresetShopName(rawShopBrandName, activeInd)
      ? rawShopBrandName
      : '';
  const customWorkspaceShopName =
    rawWorkspaceShopName && !isGenericOrOtherPresetShopName(rawWorkspaceShopName, activeInd)
      ? rawWorkspaceShopName
      : '';
  const displayShopName =
    String(resolvedShopName || '').trim() ||
    customShopBrandName ||
    customWorkspaceShopName ||
    preset?.defaultShopName ||
    'Cửa hàng của tôi';
  const defaultLogoUrl = `${String(import.meta?.env?.BASE_URL || '/').replace(/\/+$/, '')}/assets/logo.jpg`;
  const shopLogoUrl = shopBrand?.logoUrl || workspace?.logoUrl || defaultLogoUrl;
  useEffect(() => {
    setLogoError(false);
  }, [shopLogoUrl]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (supportRef.current && !supportRef.current.contains(e.target)) {
        setSupportOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSupportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const canEnterManagement = useMemo(() => {
    if (typeof canEnterManagementProp === 'boolean') return canEnterManagementProp;
    if (roleMode === 'owner') return true;
    if (roleMode === 'kitchen') return false;
    const mgmtPerms =
      Array.isArray(quotaModule?.MANAGEMENT_PORTAL_PERMS) &&
      quotaModule.MANAGEMENT_PORTAL_PERMS.length > 0
        ? quotaModule.MANAGEMENT_PORTAL_PERMS
        : [
            'view_dashboard',
            'edit_orders',
            'manage_promotions',
            'manage_inventory',
            'view_cost',
            'view_cashbook',
            'view_reports',
            'view_finance_reports',
            'manage_hr',
            'manage_payroll',
            'manage_roles',
          ];
    return mgmtPerms.some((k) => hasPermission(roleMode, k, rolePermissions));
  }, [canEnterManagementProp, roleMode, rolePermissions]);

  const roleLabel =
    roleMode === 'owner'
      ? preset?.ownerTitle || 'Chủ cửa hàng'
      : roleMode === 'manager'
      ? 'Quản lý'
      : 'Thu ngân';

  const cleanIdentity = formatUserIdentity(user?.email);
  const displayName = user?.displayName || cleanIdentity || roleLabel;
  const avatarInitials = useMemo(() => {
    const parts = String(displayName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
    }
    return String(displayName || 'U').trim().slice(0, 2).toUpperCase() || 'U';
  }, [displayName]);

  const isActiveSubdoc = (item) =>
    Boolean(
      item &&
        item.active !== false &&
        item.status !== 'cancelled' &&
        !item.deletedAt &&
        !item.deletedAtMs
    );

  const resolvedCustomerGroups = useMemo(() => {
    const src =
      Array.isArray(customerGroups) && customerGroups.length
        ? customerGroups
        : catalogs?.customerGroups || [];
    return src.filter(isActiveSubdoc);
  }, [customerGroups, catalogs]);

  const resolvedLoyaltyConfig = useMemo(
    () => loyaltyConfig || catalogs?.loyaltyConfig || null,
    [loyaltyConfig, catalogs]
  );

  const resolvedOptionGroups = useMemo(
    () => (Array.isArray(optionGroups) ? optionGroups.filter(isActiveSubdoc) : []),
    [optionGroups]
  );

  const resolvedCombos = useMemo(
    () => (Array.isArray(combos) ? combos.filter(isActiveSubdoc) : []),
    [combos]
  );

  const resolvedPriceBooks = useMemo(
    () => (Array.isArray(priceBooks) ? priceBooks.filter(isActiveSubdoc) : []),
    [priceBooks]
  );

  const archivedCategoryNames = useMemo(() => {
    const set = new Set();
    (Array.isArray(productCategories) ? productCategories : []).forEach((cat) => {
      if (cat && !isActiveSubdoc(cat) && cat.name) {
        set.add(String(cat.name).trim().toLowerCase());
      }
    });
    return set;
  }, [productCategories]);

  const filteredOldOrders = useMemo(() => {
    const base = filterByPeriod(orders || [], oldOrderPeriod === 'today' ? 'today' : '7d');
    const q = oldOrderQuery.trim().toLowerCase();
    const list = base.filter((o) => {
      if (!o) return false;
      if (!q) return true;
      return (
        String(o.id || '').toLowerCase().includes(q) ||
        String(o.customerName || '').toLowerCase().includes(q) ||
        String(o.customerPhone || '').toLowerCase().includes(q) ||
        String(o.note || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => String(it.name || '').toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const getMs = (o) => {
        if (o?.createdAt && typeof o.createdAt.toMillis === 'function') return o.createdAt.toMillis();
        if (o?.createdAt && typeof o.createdAt.seconds === 'number') return o.createdAt.seconds * 1000;
        const parsed = o?.createdAt ? new Date(o.createdAt).getTime() : 0;
        return Number.isNaN(parsed) ? 0 : parsed;
      };
      return getMs(b) - getMs(a);
    });
  }, [orders, oldOrderPeriod, oldOrderQuery]);

  const handleClickManagement = () => {
    if (!canEnterManagement || !onExitPos) return;
    requestPosExit(() => onExitPos());
  };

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
  const shippingProvince = activeInvoice.shippingProvince || '';
  const shippingWard = activeInvoice.shippingWard || '';
  const shippingAddressDetail = activeInvoice.shippingAddressDetail ?? activeInvoice.shippingAddress ?? '';
  const channel = activeInvoice.channel || 'Tại quầy';
  const carrier = activeInvoice.carrier || 'Tự giao';
  const trackingCode = activeInvoice.trackingCode || '';
  const platformOrderId = activeInvoice.platformOrderId || '';
  const expectedCodDate = activeInvoice.expectedCodDate || '';
  const platformFee = activeInvoice.platformFee || '';
  const feeManual = Boolean(activeInvoice.feeManual);
  const isCod = activeInvoice.isCod !== false;
  const codAmountInput = activeInvoice.codAmountInput ?? '';
  const packageWeightGram = activeInvoice.packageWeightGram ?? '';
  const lengthCm = activeInvoice.lengthCm ?? '';
  const widthCm = activeInvoice.widthCm ?? '';
  const heightCm = activeInvoice.heightCm ?? '';
  const ktvId = activeInvoice.ktvId || '';
  const ktvName = activeInvoice.ktvName || '';
  const pushCarrierOnCheckout = Boolean(
    activeInvoice.pushCarrierOnCheckout ?? activeInvoice.pushVtpOnCheckout
  );
  const activePushCarrier = useMemo(() => {
    if (isDemoMode) return null;
    if (carrier === 'GHN' && workspace?.ghnConnected) {
      return { key: 'ghn', label: 'GHN', provider: 'ghn' };
    }
    if (carrier === 'GHTK' && workspace?.ghtkConnected) {
      return { key: 'ghtk', label: 'GHTK', provider: 'ghtk' };
    }
    return null;
  }, [carrier, workspace?.ghnConnected, workspace?.ghtkConnected, isDemoMode]);
  const paymentMethod = activeInvoice.paymentMethod || 'cash';
  const qrBankRef = activeInvoice.qrBankRef || '';
  const pagerNumber = String(activeInvoice.pagerNumber || '');
  const existingOrderIdsSet = useMemo(
    () =>
      new Set(
        (Array.isArray(orders) ? orders : [])
          .map((o) => String(o?.id || '').trim().toUpperCase())
          .filter(Boolean)
      ),
    [orders]
  );
  const draftOrderCode = useMemo(() => {
    const raw = String(activeInvoice?.draftOrderCode || '').trim().toUpperCase();
    const otherInvoiceCodes = new Set(
      invoices
        .filter((inv) => inv.id !== activeInvoice?.id)
        .map((inv) => String(inv.draftOrderCode || '').trim().toUpperCase())
        .filter(Boolean)
    );
    if (
      /^POS-\d{9,}$/.test(raw) &&
      !existingOrderIdsSet.has(raw) &&
      !otherInvoiceCodes.has(raw)
    ) {
      return raw;
    }
    const syntheticOrders = [
      ...(Array.isArray(orders) ? orders : []),
      ...Array.from(otherInvoiceCodes).map((id) => ({ id })),
    ];
    return resolveDailyOrderCode(syntheticOrders, new Date(), 'POS');
  }, [activeInvoice?.id, activeInvoice?.draftOrderCode, orders, existingOrderIdsSet, invoices]);
  const resolvedServiceMode = useMemo(() => {
    if (posMode === 'delivery' || String(shippingAddress || '').trim()) return 'delivery';
    const cleanTbl = String(activeInvoice?.tableName || '').trim();
    if (posMode === 'table' || (cleanTbl && !/^(mang về|tại quầy)$/i.test(cleanTbl))) return 'dine_in';
    if (/mang về/i.test(cleanTbl) || posMode === 'standard') return 'takeaway';
    return 'dine_in';
  }, [posMode, shippingAddress, activeInvoice?.tableName]);
  const resolvedBranchCode = useMemo(() => {
    if (branchId && branchId !== 'main') return String(branchId).trim();
    return String(workspace?.shopCode || branchId || 'CN-01').trim();
  }, [branchId, workspace?.shopCode]);
  const showPagerInput = Boolean(
    showSpotMapStrip ||
      /fnb|cafe|coffee|tea|drink|fast|bakery|restaurant|milk_tea/i.test(String(preset?.id || ''))
  );
  const bookingId = activeInvoice.bookingId || '';
  const depositApplied = Math.max(0, Number(activeInvoice.depositApplied) || 0);
  const activePriceBookId = activeInvoice.priceBookId || '';
  const customerGroupId = activeInvoice.customerGroupId || '';
  const customerGroupDiscount = Math.max(0, Number(activeInvoice.customerGroupDiscount) || 0);
  const redeemPoints = Boolean(activeInvoice.redeemPoints);
  const redeemFreeDrink = Boolean(activeInvoice.redeemFreeDrink);
  const ticketEnabled = Boolean(activeInvoice.ticketEnabled);
  const returnDate = activeInvoice.returnDate || '';
  const returnTime = activeInvoice.returnTime || '';
  const conditionNotes = activeInvoice.conditionNotes || '';
  const giftCardNote = activeInvoice.giftCardNote || '';
  const sampleImageUrl = activeInvoice.sampleImageUrl || '';
  const giftCardEnabled = Boolean(
    activeInvoice.giftCardEnabled || String(giftCardNote).trim() || sampleImageUrl
  );
  const contractEnabled = Boolean(activeInvoice.contractEnabled);
  const progressStage = activeInvoice.progressStage || 'deposit';
  const contractMilestones = Array.isArray(activeInvoice.contractMilestones)
    ? activeInvoice.contractMilestones
    : [];
  const utilityMeterEnabled = Boolean(activeInvoice.utilityMeterEnabled);
  const utilityMeterReading = activeInvoice.utilityMeterReading || {
    monthKey: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
    electricStart: 0,
    electricEnd: 0,
    electricRate: 3500,
    waterStart: 0,
    waterEnd: 0,
    waterRate: 15000,
  };
  const utilityMeterComputed = useMemo(
    () => computeUtilityMeterReading(utilityMeterReading),
    [utilityMeterReading]
  );
  const vehiclePlate = activeInvoice.vehiclePlate || '';
  const vehicleModel = activeInvoice.vehicleModel || '';
  const vehicleOdoKm = activeInvoice.vehicleOdoKm || '';

  const activePriceBook = useMemo(
    () => resolvedPriceBooks.find((pb) => pb.id === activePriceBookId) || null,
    [resolvedPriceBooks, activePriceBookId]
  );

  const resolveProductPrice = (prod) =>
    computeChannelAdjustedPrice(Number(prod?.price) || 0, activePriceBook, prod?.id);

  const effectiveBookingPrefill = prefillBookingOrder || pendingBookingOrder;
  useEffect(() => {
    if (!effectiveBookingPrefill || hydratedDraftWsKey !== draftWsKey) return;
    const rawItems = Array.isArray(effectiveBookingPrefill.items) && effectiveBookingPrefill.items.length > 0
      ? effectiveBookingPrefill.items
      : effectiveBookingPrefill.serviceName || effectiveBookingPrefill.productName
      ? [{
          id: effectiveBookingPrefill.productId || `SVC-${Date.now().toString().slice(-4)}`,
          name: effectiveBookingPrefill.serviceName || effectiveBookingPrefill.productName,
          price: Number(effectiveBookingPrefill.estimatedAmount || effectiveBookingPrefill.price || 0),
          qty: 1,
        }]
      : [];
    const hydratedCart = rawItems.map((it, idx) => ({
      id: it.id || `BOK-IT-${idx}`,
      cartKey: it.cartKey || it.id || `BOK-IT-${idx}`,
      name: it.name || 'Dịch vụ đặt lịch',
      basePrice: Number(it.price) || 0,
      price: Number(it.price) || 0,
      qty: Math.max(1, Number(it.qty) || 1),
      weightGram: Number(it.weightGram) > 0 ? Number(it.weightGram) : 250,
      note: it.note || '',
    }));
    const dep = Math.max(0, Number(effectiveBookingPrefill.depositPaid ?? effectiveBookingPrefill.depositAmount) || 0);
    const bId = effectiveBookingPrefill.bookingId || effectiveBookingPrefill.id || '';
    const rawTableName = String(effectiveBookingPrefill.tableName || '').trim();
    const isRealTableName = Boolean(
      rawTableName &&
        !/^(mang\s*về|tại\s*quầy|tại\s*tiệm|takeaway|delivery|ship|giao\s*hàng)$/i.test(rawTableName)
    );
    const resolvedTableName = isRealTableName && canUseTableMode ? rawTableName : '';
    const patch = {
      cart: hydratedCart,
      bookingId: bId,
      bookingCode: String(effectiveBookingPrefill.bookingCode || bId || '').trim(),
      depositApplied: dep,
      customerId: effectiveBookingPrefill.customerId || '',
      customerName: effectiveBookingPrefill.customerName || '',
      customerPhone: effectiveBookingPrefill.customerPhone || '',
      orderNote: effectiveBookingPrefill.note || (bId ? `Từ lịch hẹn ${bId}` : ''),
    };
    if ((activeInvoice?.cart || []).length > 0) {
      const seq = invoiceSeqRef.current++;
      const nextInv = {
        ...createEmptyInvoice(seq, preset, workspace),
        ...patch,
        tableName: resolvedTableName,
      };
      setInvoices((prev) => [...prev, nextInv]);
      setActiveInvoiceId(nextInv.id);
    } else {
      updateActiveInvoice((prev) => ({
        ...patch,
        tableName: resolvedTableName || (canUseTableMode ? prev.tableName || '' : ''),
      }));
    }
    setPosMode(resolvedTableName && canUseTableMode ? 'table' : 'standard');
    setCheckoutStep('cart');
    onClearPendingBookingOrder?.();
  }, [effectiveBookingPrefill, hydratedDraftWsKey, draftWsKey]);

  useEffect(() => {
    if (!prefillTableOrder || hydratedDraftWsKey !== draftWsKey) return;
    if (lastPrefillTableRef.current === prefillTableOrder) return;
    lastPrefillTableRef.current = prefillTableOrder;
    const rawTName = String(prefillTableOrder.tableName || '').trim();
    const isRealTName = Boolean(
      rawTName &&
        !/^(mang\s*về|tại\s*quầy|tại\s*tiệm|takeaway|delivery|ship|giao\s*hàng)$/i.test(rawTName)
    );
    const tName = isRealTName && canUseTableMode ? rawTName : '';
    const matched = tName
      ? invoices.find((inv) => String(inv.tableName || '').trim().toLowerCase() === tName.toLowerCase())
      : null;
    if (matched) {
      setActiveInvoiceId(matched.id);
    } else {
      const rawCart = Array.isArray(prefillTableOrder.cart) ? prefillTableOrder.cart : [];
      const patch = {
        tableName: tName || (canUseTableMode ? activeInvoice?.tableName || '' : ''),
        ...(rawCart.length > 0 ? { cart: rawCart } : {}),
        ...(prefillTableOrder.customerName ? { customerName: prefillTableOrder.customerName } : {}),
        ...(prefillTableOrder.customerPhone ? { customerPhone: prefillTableOrder.customerPhone } : {}),
        ...(prefillTableOrder.depositAmount ? { depositApplied: Math.max(0, Number(prefillTableOrder.depositAmount) || 0) } : {}),
        ...(prefillTableOrder.note ? { orderNote: prefillTableOrder.note } : {}),
      };
      if ((activeInvoice?.cart || []).length > 0 && tName && activeInvoice.tableName !== tName) {
        const seq = invoiceSeqRef.current++;
        const nextInv = { ...createEmptyInvoice(seq, preset, workspace, orders), ...patch, label: tName };
        setInvoices((prev) => [...prev, nextInv]);
        setActiveInvoiceId(nextInv.id);
      } else {
        updateActiveInvoice(patch);
      }
    }
    setPosMode(tName && canUseTableMode ? 'table' : 'standard');
    setCheckoutStep('cart');
  }, [prefillTableOrder, hydratedDraftWsKey, draftWsKey]);

  const matchedCustomerPartner = useMemo(() => {
    if (!customerPartners.length) return null;
    if (customerId) {
      const byId = customerPartners.find((p) => p.id === customerId);
      if (byId) return byId;
    }
    const cleanPhoneKey = normalizePhoneKey(customerPhone);
    if (cleanPhoneKey) {
      const byPhone =
        customerPartners.find(
          (p) =>
            String(p.id || '').startsWith('CUS-') &&
            normalizePhoneKey(p.phone) === cleanPhoneKey
        ) ||
        customerPartners.find((p) => normalizePhoneKey(p.phone) === cleanPhoneKey);
      if (byPhone) return byPhone;
    }
    return null;
  }, [customerPartners, customerId, customerPhone]);

  const todayIso = getTodayKey(new Date());

  const usableCustomerPackages = useMemo(() => {
    if (!matchedCustomerPartner || !Array.isArray(matchedCustomerPartner.sessionPackages)) {
      return [];
    }
    return matchedCustomerPartner.sessionPackages.filter((pkg) =>
      isSessionPackageUsable(pkg, todayIso)
    );
  }, [matchedCustomerPartner, todayIso]);

  const queuedRedeemByPkgId = useMemo(() => {
    const map = {};
    (cart || []).forEach((it) => {
      if (it?.isSessionRedeem && it.sessionPackageId) {
        map[it.sessionPackageId] = (map[it.sessionPackageId] || 0) + Math.max(0, Number(it.qty) || 0);
      }
    });
    return map;
  }, [cart]);

  const activeCustomerGroup = useMemo(() => {
    if (customerGroupId) {
      const g = resolvedCustomerGroups.find((x) => x.id === customerGroupId);
      if (g) return g;
    }
    if (matchedCustomerPartner?.groupId || matchedCustomerPartner?.customerGroupId) {
      const gid = matchedCustomerPartner.groupId || matchedCustomerPartner.customerGroupId;
      const g = resolvedCustomerGroups.find((x) => x.id === gid);
      if (g) return g;
    }
    if (matchedCustomerPartner && Number(matchedCustomerPartner.totalSpent || 0) > 0) {
      const spent = Number(matchedCustomerPartner.totalSpent || 0);
      const eligible = resolvedCustomerGroups
        .filter((g) => Number(g.discountPercent) > 0 && Number(g.minSpend || 0) <= spent)
        .sort((a, b) => Number(b.discountPercent) - Number(a.discountPercent));
      if (eligible[0]) return eligible[0];
    }
    return null;
  }, [customerGroupId, matchedCustomerPartner, resolvedCustomerGroups]);

  const PROMO_PRESETS = useMemo(() => {
    const activePromos = loadPromotions(wsId, workspace).filter(
      (p) => p.active !== false && p.status !== 'cancelled'
    );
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
    if (p.active === false || p.status === 'cancelled' || p.deletedAt || p.deletedAtMs) return false;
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
    if (resolvedCombos.length > 0) set.add('Combo');
    (products || []).forEach((p) => {
      if (!isSellableProduct(p)) return;
      if (p.category && !archivedCategoryNames.has(String(p.category).trim().toLowerCase())) {
        set.add(p.category);
      }
    });
    return Array.from(set);
  }, [products, resolvedCombos.length, archivedCategoryNames]);

  const sellableItems = useMemo(() => {
    const baseList = (products || []).filter(isSellableProduct).map((p) => ({
      ...p,
      effectivePrice: resolveProductPrice(p),
    }));
    const comboList = resolvedCombos.map((cb) => ({
      id: cb.id,
      name: cb.name,
      displayName: cb.name,
      category: 'Combo',
      price: Number(cb.price) || 0,
      effectivePrice: Number(cb.price) || 0,
      isComboItem: true,
      comboItems: cb.items || [],
      stock: cb.stock ?? 99,
      imageUrl: cb.imageUrl || '',
    }));
    return [...baseList, ...comboList];
  }, [products, resolvedCombos, activePriceBook]);

  const filtered = useMemo(() => {
    const q = (localQuery || searchQuery || '').trim();
    const qLow = q.toLowerCase();
    return sellableItems.filter((p) => {
      const matchCat = (posMode !== 'standard' && posMode !== 'table') || selectedCat === 'Tất cả' || p.category === selectedCat;
      const matchText =
        !q ||
        matchesInitials(p.displayName || p.name || '', q) ||
        (p.id || '').toLowerCase().includes(qLow) ||
        (p.sku || '').toLowerCase().includes(qLow) ||
        (p.barcode || '').toLowerCase().includes(qLow) ||
        (p.category || '').toLowerCase().includes(qLow) ||
        (Array.isArray(p.serials) &&
          p.serials.some(
            (s) =>
              s &&
              (s.status || 'in_stock') === 'in_stock' &&
              String(s.code || '').toLowerCase().includes(qLow)
          ));
      return matchCat && matchText;
    });
  }, [sellableItems, searchQuery, localQuery, selectedCat, posMode]);

  const restaurantExtras = activeInvoice.restaurantExtras || null;
  const tradeInCredit = activeInvoice.tradeInCredit || null;
  const tradeInCreditVal = Math.max(0, Number(tradeInCredit?.valuation) || 0);

  const restaurantExtrasFee = useMemo(() => {
    if (!restaurantExtras) return 0;
    const netSubtotal = cart.reduce((s, it) => {
      const lineGross = (Number(it.price) || 0) * (Number(it.qty) || 0);
      const lineDisc = Math.max(0, Math.min(lineGross, Number(it.itemDiscount) || 0));
      return s + (lineGross - lineDisc);
    }, 0);
    const rawDisc = Number(discount) || 0;
    const compDisc =
      discountType === 'percent'
        ? Math.round((netSubtotal * Math.max(0, Math.min(100, rawDisc))) / 100)
        : rawDisc;
    const netAfterDisc = Math.max(0, netSubtotal - Math.min(netSubtotal, compDisc));
    const svcPct = Math.max(0, Number(restaurantExtras.serviceChargePct) || 0);
    const vatPct = Math.max(0, Number(restaurantExtras.vatPct) || 0);
    const vipFee = Math.max(0, Number(restaurantExtras.vipSurcharge) || 0);
    return Math.round((netAfterDisc * (svcPct + vatPct)) / 100) + vipFee;
  }, [restaurantExtras, cart, discount, discountType]);

  const totals = useMemo(() => {
    const combinedSurcharge = (Number(surcharge) || 0) + restaurantExtrasFee;
    const raw = calculateCartTotals(cart, discount, { discountType, surcharge: combinedSurcharge });
    return {
      ...raw,
      subtotal: Math.round(Number(raw.subtotal) || 0),
      discount: Math.round(Number(raw.discount) || 0),
      surcharge: Math.round(Number(raw.surcharge) || 0),
      total: Math.round(Number(raw.total) || 0),
    };
  }, [cart, discount, discountType, surcharge, restaurantExtrasFee]);

  const cartWeightGram = useMemo(
    () =>
      cart.reduce((sum, it) => {
        const unitW = Number(it.weightGram) > 0 ? Number(it.weightGram) : 250;
        return sum + unitW * Math.max(1, Number(it.qty) || 1);
      }, 0),
    [cart]
  );

  const resolvedPackageWeightGram = useMemo(() => {
    const raw = String(packageWeightGram ?? '').trim();
    if (raw !== '') {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed);
    }
    return Math.round(cartWeightGram);
  }, [packageWeightGram, cartWeightGram]);

  const loyaltySummary = useMemo(() => {
    const cfg = resolvedLoyaltyConfig;
    if (!cfg?.enabled) {
      return {
        enabled: false,
        pointsEarned: 0,
        pointsRedeemed: 0,
        pointsDiscountAmount: 0,
        freeDrinkDiscountAmount: 0,
        availablePoints: 0,
        earnRate: 10000,
        pointVal: 1000,
        minRedeem: 10,
      };
    }
    const availablePoints = Math.max(0, Number(matchedCustomerPartner?.loyaltyPoints) || 0);
    const pointVal = Math.max(100, Number(cfg.pointValueVnd) || 1000);
    const minRedeem = Math.max(0, Number(cfg.minRedeemPoints) || 10);
    const maxPct = Math.max(0, Math.min(100, Number(cfg.maxRedeemPercent) || 50));
    const freeDrinkPoints = Math.max(1, Number(cfg.freeDrinkPoints) || 100);
    const freeDrinkMaxValue = Math.max(0, Number(cfg.freeDrinkMaxValue) || 45000);

    let pointsRedeemed = 0;
    let pointsDiscountAmount = 0;
    let freeDrinkDiscountAmount = 0;

    if (redeemFreeDrink && availablePoints >= freeDrinkPoints && totals.total > 0) {
      const eligibleLinePrices = (cart || [])
        .filter((it) => it && !it.isSessionRedeem && Number(it.price) > 0)
        .map((it) => Math.max(0, Number(it.price) || 0));
      const bestCupPrice = eligibleLinePrices.length > 0 ? Math.max(...eligibleLinePrices) : 0;
      const cap = freeDrinkMaxValue > 0 ? freeDrinkMaxValue : bestCupPrice;
      freeDrinkDiscountAmount = Math.min(totals.total, bestCupPrice, cap);
      if (freeDrinkDiscountAmount > 0) {
        pointsRedeemed = freeDrinkPoints;
        pointsDiscountAmount = freeDrinkDiscountAmount;
      }
    } else if (redeemPoints && availablePoints >= minRedeem && totals.total > 0) {
      const maxDiscount = Math.round((totals.total * maxPct) / 100);
      const maxPts = Math.floor(maxDiscount / pointVal);
      pointsRedeemed = Math.min(availablePoints, maxPts);
      pointsDiscountAmount = pointsRedeemed * pointVal;
    }
    const eligibleSpend = Math.max(0, totals.total - pointsDiscountAmount);
    const allowEarn = totals.discount <= 0 || cfg.applyOnDiscountedOrder !== false;
    const earnRate = Math.max(1000, Number(cfg.earnAmountPerPoint) || 10000);
    const pointsEarned =
      allowEarn && (customerName.trim() || customerPhone.trim() || matchedCustomerPartner)
        ? Math.floor(eligibleSpend / earnRate)
        : 0;
    return {
      enabled: true,
      pointsEarned,
      pointsRedeemed,
      pointsDiscountAmount,
      freeDrinkDiscountAmount,
      availablePoints,
      minRedeem,
      earnRate,
      pointVal,
    };
  }, [
    resolvedLoyaltyConfig,
    matchedCustomerPartner,
    redeemPoints,
    redeemFreeDrink,
    cart,
    totals.total,
    totals.discount,
    customerName,
    customerPhone,
  ]);

  const amountDue = useMemo(
    () => Math.max(0, totals.total - loyaltySummary.pointsDiscountAmount - depositApplied - tradeInCreditVal),
    [totals.total, loyaltySummary.pointsDiscountAmount, depositApplied, tradeInCreditVal]
  );

  const cashGivenNum = Number(cashGiven) || 0;
  const cashChange = cashGivenNum > 0 ? Math.max(0, cashGivenNum - amountDue) : 0;
  const splitCashNum = Math.max(0, Math.min(amountDue, Number(splitCash) || 0));
  const splitQrAmount = Math.max(0, amountDue - splitCashNum);
  const effectiveCodAmount =
    posMode === 'delivery' && isCod
      ? Math.max(0, codAmountInput !== '' ? Number(parseDigits(codAmountInput)) || 0 : amountDue)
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
    try {
      if (posTerminalId) {
        localStorage.setItem('fdl_pos_terminal_id', posTerminalId);
      }
    } catch {}
  }, [posTerminalId]);

  useEffect(() => {
    const logs = Array.isArray(auditLogs) ? auditLogs : [];
    const newest = logs.find((entry) => {
      if (!entry || entry.action !== 'KITCHEN_BELL') return false;
      const ts =
        Number(entry.createdAtMs) ||
        (entry.createdAt && typeof entry.createdAt.toMillis === 'function'
          ? entry.createdAt.toMillis()
          : entry.createdAt && typeof entry.createdAt.seconds === 'number'
          ? entry.createdAt.seconds * 1000
          : 0);
      if (ts <= mountTsRef.current) return false;
      const key = `${entry.id || entry.targetId || ''}_${ts}`;
      return !seenBellKeysRef.current.has(key);
    });
    if (newest) {
      const ts =
        Number(newest.createdAtMs) ||
        (newest.createdAt && typeof newest.createdAt.toMillis === 'function'
          ? newest.createdAt.toMillis()
          : newest.createdAt && typeof newest.createdAt.seconds === 'number'
          ? newest.createdAt.seconds * 1000
          : Date.now());
      const key = `${newest.id || newest.targetId || ''}_${ts}`;
      seenBellKeysRef.current.add(key);
      if (workspace?.notificationSettings?.posPaymentSound !== false) {
        playPosSuccessChime();
      }
      setKitchenBellBanner({
        id: key,
        text: newest.summary || `Bếp gọi bưng món: ${newest.targetId || ''}`.trim(),
      });
    }
  }, [auditLogs, workspace?.notificationSettings?.posPaymentSound]);

  useEffect(() => {
    const list = Array.isArray(kitchenTickets) ? kitchenTickets : [];
    if (prevTicketStatusRef.current === null) {
      const initMap = new Map();
      list.forEach((t) => {
        if (t?.id) initMap.set(t.id, String(t.status || 'pending'));
      });
      prevTicketStatusRef.current = initMap;
      return;
    }
    const prevMap = prevTicketStatusRef.current;
    const nextMap = new Map();
    let newlyReadyTicket = null;
    list.forEach((t) => {
      if (!t?.id) return;
      const curStatus = String(t.status || 'pending');
      nextMap.set(t.id, curStatus);
      const prevStatus = prevMap.get(t.id);
      if (curStatus === 'ready' && prevStatus && prevStatus !== 'ready') {
        const bellKey = `ticket_ready_${t.id}_${t.updatedAtMs || ''}`;
        if (!seenBellKeysRef.current.has(bellKey)) {
          seenBellKeysRef.current.add(bellKey);
          newlyReadyTicket = t;
        }
      }
    });
    prevTicketStatusRef.current = nextMap;
    if (newlyReadyTicket) {
      if (workspace?.notificationSettings?.posPaymentSound !== false) {
        playPosSuccessChime();
      }
      const spotLabel = newlyReadyTicket.tableName || newlyReadyTicket.channel || 'Tại quầy';
      setKitchenBellBanner({
        id: `ready_${newlyReadyTicket.id}_${Date.now()}`,
        text: `Bếp gọi bưng món: ${spotLabel} (${newlyReadyTicket.id})`,
      });
    }
  }, [kitchenTickets, workspace?.notificationSettings?.posPaymentSound]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
      return undefined;
    }
    let ch = null;
    try {
      ch = new BroadcastChannel('fdl_kitchen_bell');
      ch.onmessage = (ev) => {
        const payload = ev?.data || {};
        const key = `bc_${payload.ticketId || ''}_${payload.ts || Date.now()}`;
        if (seenBellKeysRef.current.has(key)) return;
        seenBellKeysRef.current.add(key);
        if (workspace?.notificationSettings?.posPaymentSound !== false) {
          playPosSuccessChime();
        }
        const spotLabel = payload.tableName || payload.summary || payload.ticketId || 'Món đã xong';
        setKitchenBellBanner({
          id: key,
          text: String(spotLabel).startsWith('Bếp gọi') ? spotLabel : `Bếp gọi bưng món: ${spotLabel}`,
        });
      };
    } catch {
      ch = null;
    }
    return () => {
      try {
        ch?.close?.();
      } catch {}
    };
  }, [workspace?.notificationSettings?.posPaymentSound]);

  useEffect(() => {
    const list = Array.isArray(products) ? products : [];
    if (prevOutOfStockRef.current === null) {
      const initMap = new Map();
      list.forEach((p) => {
        if (p?.id) initMap.set(p.id, Boolean(p.isOutOfStock));
      });
      prevOutOfStockRef.current = initMap;
      return;
    }
    const prevMap = prevOutOfStockRef.current;
    const nextMap = new Map();
    let newlyOosProd = null;
    list.forEach((p) => {
      if (!p?.id) return;
      const curOos = Boolean(p.isOutOfStock);
      nextMap.set(p.id, curOos);
      if (curOos && prevMap.get(p.id) === false) {
        newlyOosProd = p;
      }
    });
    prevOutOfStockRef.current = nextMap;
    if (newlyOosProd) {
      showPosToast(`Mặt hàng "${newlyOosProd.displayName || newlyOosProd.name}" vừa được báo hết món từ Bếp.`, 4000);
    }
  }, [products]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F3') {
        e.preventDefault();
        setMobileSearchExpanded(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setMobileSearchExpanded(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key === 'F11') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (!cart.length || saving) return;
        if (posMode === 'standard' || posMode === 'table') {
          if (checkoutStep === 'cart') {
            setCheckoutStepSynced('customer');
          } else if (checkoutStep === 'customer') {
            setCheckoutStepSynced('payment');
          } else {
            executeCheckout();
          }
        } else {
          executeCheckout();
        }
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

  const getApplicableOptionGroups = (prod) => {
    if (!prod || !resolvedOptionGroups.length) return [];
    const linkedIds = Array.isArray(prod.optionGroupIds) ? prod.optionGroupIds : [];
    return resolvedOptionGroups.filter((og) => {
      if (linkedIds.length > 0) return linkedIds.includes(og.id);
      if (Array.isArray(og.categories) && og.categories.length > 0) {
        return og.categories.includes(prod.category);
      }
      if (Array.isArray(og.productIds) && og.productIds.length > 0) {
        return og.productIds.includes(prod.id);
      }
      return false;
    });
  };

  const getCurrentHmStr = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const logDeleteAfterBar = (item, qtyRemoved) => {
    if (!item || item.isSessionRedeem) return;
    const removedNum = Math.max(0, Number(qtyRemoved) || 0);
    if (removedNum <= 0) return;
    const sentToBar = Boolean(
      item.sentToBarAtMs || activeInvoice?.sentToKitchen || activeInvoice?.kitchenTicketId
    );
    if (!sentToBar) return;
    onLogAudit?.(
      'DELETE_AFTER_BAR',
      'Quầy POS',
      `Xóa món sau khi đã báo Bar: ${removedNum}× ${item.name}`,
      {
        shiftId: activeShift?.id || '',
        tableName: activeInvoice?.tableName || 'Tại quầy',
        itemName: item.name,
        qtyRemoved: removedNum,
      }
    );
  };

  const isItemFnbModifierEligible = (itemOrProd) =>
    posFeatures.fnbModifiers === true &&
    !itemOrProd?.isComboItem &&
    !itemOrProd?.isCombo &&
    itemOrProd?.itemType !== 'combo' &&
    itemOrProd?.enableFnbModifiers !== false &&
    (itemOrProd?.enableFnbModifiers === true ||
      !/^(đồ ăn|bánh|xôi|mì|cơm|phở|bún|lẩu|nướng|combo|đóng chai|ăn vặt|khai vị|món chính|tráng miệng)$/i.test(
        String(itemOrProd?.category || '').trim()
      ));

  const addToCart = (
    prod,
    chosenVariant = null,
    chosenOptions = [],
    preSelectedSerialCode = '',
    opts = null
  ) => {
    const effAvail = computeEffectiveProductAvailability(prod, todayIso);
    if (effAvail.isOutOfStock) {
      showPosToast(`Mặt hàng "${prod.displayName || prod.name}" đã hết món.`, 2500);
      return;
    }
    const isFnbDrinkEligible = isItemFnbModifierEligible(prod);
    if (
      opts?.openFnbModifier === true &&
      !chosenVariant &&
      !preSelectedSerialCode &&
      isFnbDrinkEligible
    ) {
      setFnbModifierState({
        open: true,
        product: { ...prod, price: prod.effectivePrice ?? resolveProductPrice(prod) },
        cartRowKey: '',
        initialModifier: null,
      });
      return;
    }
    if (
      chosenVariant &&
      chosenVariant.stock !== undefined &&
      chosenVariant.stock !== null &&
      chosenVariant.stock !== '' &&
      Number(chosenVariant.stock) <= 0
    ) {
      showPosToast(`Phân loại "${chosenVariant.name || 'đã chọn'}" đang tạm hết hàng.`, 2500);
      return;
    }
    const appOptGroups = getApplicableOptionGroups(prod);
    const activeVariants = Array.isArray(prod.variants)
      ? prod.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
      : [];
    const hasVariants = activeVariants.length > 0;
    if (!chosenVariant && (hasVariants || appOptGroups.length > 0)) {
      const hasMatrix = activeVariants.some(
        (v) => String(v.size || '').trim() || String(v.color || '').trim()
      );
      if (hasMatrix) {
        const firstInStock =
          activeVariants.find(
            (v) =>
              v.stock === undefined || v.stock === null || v.stock === '' || Number(v.stock) > 0
          ) || activeVariants[0];
        setSelectedVariantSize(String(firstInStock?.size || '').trim());
        setSelectedVariantColor(String(firstInStock?.color || '').trim());
      } else {
        setSelectedVariantSize('');
        setSelectedVariantColor('');
      }
      setSelectedVariantIdx(0);
      const initOptMap = {};
      appOptGroups.forEach((og) => {
        if (!og.multi && Array.isArray(og.options) && og.options[0]) {
          initOptMap[og.id] = [og.options[0].name];
        }
      });
      setSelectedOptionMap(initOptMap);
      setVariantModalProd({ ...prod, _optionGroups: appOptGroups });
      return;
    }
    const label = prod.displayName || prod.name;
    const isMatrixVar = Boolean(
      chosenVariant &&
        (chosenVariant.size ||
          chosenVariant.color ||
          chosenVariant.stock !== undefined ||
          (chosenVariant.price !== undefined &&
            chosenVariant.price !== null &&
            chosenVariant.price !== ''))
    );
    const hasExplicitVarPrice =
      isMatrixVar &&
      chosenVariant.price !== undefined &&
      chosenVariant.price !== null &&
      chosenVariant.price !== '';
    const baseUnitPrice = hasExplicitVarPrice
      ? Number(chosenVariant.price) || 0
      : prod.effectivePrice !== undefined
      ? Number(prod.effectivePrice)
      : Number(prod.price) || 0;
    const variantExtra = hasExplicitVarPrice ? 0 : Number(chosenVariant?.extraPrice) || 0;
    const optionsExtra = (chosenOptions || []).reduce((s, o) => s + (Number(o.extraPrice) || 0), 0);
    const unitPrice = baseUnitPrice + variantExtra + optionsExtra;
    const varSize = String(chosenVariant?.size || '').trim();
    const varColor = String(chosenVariant?.color || '').trim();
    const varDisplay =
      chosenVariant && chosenVariant.name && chosenVariant.name !== 'Mặc định'
        ? String(chosenVariant.name).trim()
        : [varSize, varColor].filter(Boolean).join(' / ');
    const modParts = [
      varDisplay,
      ...(chosenOptions || []).map((o) => o.name),
    ].filter(Boolean);
    const modLabel = modParts.join(', ');
    const varKeyPart = chosenVariant?.id ? String(chosenVariant.id) : varDisplay;
    const cartKey =
      varKeyPart || (chosenOptions || []).length > 0
        ? `${prod.id}__${[varKeyPart, ...(chosenOptions || []).map((o) => o.name)]
            .filter(Boolean)
            .join('__')}`
        : prod.id;
    const unitWeightGram = Number(prod.weightGram) > 0 ? Number(prod.weightGram) : 250;
    const cleanSerialCode = String(preSelectedSerialCode || '').trim();
    const prodWarrantyMonths = Math.max(0, Math.floor(Number(prod.warrantyMonths) || 0));
    const isKgUnit =
      preset?.id === 'laundry_cleaning' || /\bkg\b|ký|cân/i.test(String(prod.unit || ''));
    const prodGoldWeightChi = Math.max(0, Math.round((Number(prod.goldWeightChi) || 0) * 1000) / 1000);
    const prodGoldPurity = String(prod.goldPurity || '').trim();
    const prodCraftFee = Math.max(0, Math.round(Number(prod.craftFee) || 0));
    const addedAtMs = Date.now();
    const addedAtStr = getCurrentHmStr();
    updateActiveInvoice((inv) => {
      const prevCart = inv.cart || [];
      const existing = prevCart.find((it) => (it.cartKey || it.id) === cartKey);
      const nextCart = existing
        ? prevCart.map((it) => {
            if ((it.cartKey || it.id) !== cartKey) return it;
            const prevSel = Array.isArray(it.selectedSerialIds) ? it.selectedSerialIds : [];
            const nextSel =
              cleanSerialCode && !prevSel.some((c) => String(c).toLowerCase() === cleanSerialCode.toLowerCase())
                ? [...prevSel, cleanSerialCode]
                : prevSel;
            const nextQty = cleanSerialCode
              ? Math.max(it.qty + 1, nextSel.length)
              : Math.round((it.qty + 1) * 100) / 100;
            return {
              ...it,
              qty: nextQty,
              addedAtStr: it.addedAtStr || addedAtStr,
              addedAtMs: it.addedAtMs || addedAtMs,
              ...(isKgUnit || Number(it.laundryWeightKg) > 0 ? { laundryWeightKg: nextQty } : {}),
              ...(nextSel.length > 0 ? { selectedSerialIds: nextSel } : {}),
              ...(prodWarrantyMonths > 0 && !it.warrantyMonths ? { warrantyMonths: prodWarrantyMonths } : {}),
            };
          })
        : [
            ...prevCart,
            {
              id: prod.id,
              cartKey,
              name: modLabel ? `${label} (${modLabel})` : label,
              basePrice: unitPrice,
              price: unitPrice,
              qty: 1,
              weightGram: unitWeightGram,
              addedAtStr,
              addedAtMs,
              note: '',
              ...(isKgUnit ? { laundryWeightKg: 1 } : {}),
              ...(prodGoldWeightChi > 0 ? { goldWeightChi: prodGoldWeightChi } : {}),
              ...(prodGoldPurity ? { goldPurity: prodGoldPurity } : {}),
              ...(prodCraftFee > 0 ? { craftFee: prodCraftFee } : {}),
              ...(chosenVariant?.id ? { variantId: String(chosenVariant.id) } : {}),
              ...(varDisplay ? { variantName: varDisplay } : {}),
              ...(varSize ? { size: varSize } : {}),
              ...(varColor ? { color: varColor } : {}),
              ...(prod.category ? { category: prod.category } : {}),
              ...(prodWarrantyMonths > 0 ? { warrantyMonths: prodWarrantyMonths } : {}),
              ...(cleanSerialCode ? { selectedSerialIds: [cleanSerialCode] } : {}),
              ...(Number(prod.sessionCount) >= 2
                ? {
                    sessionCount: Math.floor(Number(prod.sessionCount)),
                    sessionValidityDays: Math.max(0, Math.floor(Number(prod.sessionValidityDays) || 0)),
                  }
                : {}),
              ...(prod.isComboItem ? { isCombo: true, comboItems: prod.comboItems || [] } : {}),
            },
          ];
      return {
        cart: nextCart,
        enteredAtMs: inv.enteredAtMs || addedAtMs,
      };
    });
  };

  const handleInstantCheckInPackage = async (pkg) => {
    if (!matchedCustomerPartner?.id || !pkg?.id || checkInBusyPkgId) return;
    setCheckInBusyPkgId(pkg.id);
    try {
      const res = await checkInCustomerPackageTransaction({
        user,
        wsId,
        customer: matchedCustomerPartner,
        packageId: pkg.id,
        staffId: staffSession?.staffId || user?.uid || '',
        staffName: user?.displayName || activeShift?.staffName || '',
        branchId: branchId || '',
        isDemoMode,
      });
      if (res?.customer) {
        onLocalPartnerSync?.(res.customer);
      }
      if (workspace?.notificationSettings?.posPaymentSound !== false) {
        playPosSuccessChime();
      }
      const rem = res?.checkInEntry?.remainingAfter ?? 0;
      const tot = res?.checkInEntry?.totalSessions ?? 0;
      showPosToast(
        `Đã check-in 1 chạm "${pkg.packageName}" cho ${matchedCustomerPartner.name || matchedCustomerPartner.id} • Còn ${rem}/${tot} buổi.`,
        3500
      );
    } catch (err) {
      const rec = captureSessionError({
        category: err?.isTimeout ? 'timeout' : 'firestore',
        error: err,
        action: 'pos_checkin_package',
        tab: 'pos',
      });
      showPosToast(translateAppError(err, 'Không thể check-in thẻ hội viên / liệu trình.'), 6500, rec);
    } finally {
      setCheckInBusyPkgId('');
    }
  };

  const handleRedeemSession = (pkg) => {
    if (!pkg || !pkg.id) return;
    const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
    const used = Math.max(0, Math.floor(Number(pkg.usedSessions) || 0));
    const queued = queuedRedeemByPkgId[pkg.id] || 0;
    if (used + queued >= total) {
      showPosToast('Đã dùng hết số buổi còn lại của thẻ này.');
      return;
    }
    const cartKey = `REDEEM__${pkg.id}`;
    updateActiveInvoice((inv) => {
      const prevCart = inv.cart || [];
      const existing = prevCart.find((it) => (it.cartKey || it.id) === cartKey);
      if (existing) {
        const nextQty = existing.qty + 1;
        return {
          cart: prevCart.map((it) =>
            (it.cartKey || it.id) === cartKey
              ? {
                  ...it,
                  qty: nextQty,
                  note:
                    nextQty === 1
                      ? `Buổi ${used + 1}/${total}`
                      : `Trừ ${nextQty} buổi (${used + 1}-${used + nextQty}/${total})`,
                }
              : it
          ),
        };
      }
      return {
        cart: [
          ...prevCart,
          {
            id: pkg.productId || pkg.id,
            cartKey,
            name: `Sử dụng buổi: ${pkg.packageName}`,
            basePrice: 0,
            price: 0,
            qty: 1,
            weightGram: 0,
            isSessionRedeem: true,
            sessionPackageId: pkg.id,
            note: `Buổi ${used + 1}/${total}`,
          },
        ],
      };
    });
  };

  const updateQty = (key, delta) => {
    const target = cart.find((it) => (it.cartKey || it.id) === key);
    if (target?.isSessionRedeem && delta > 0) {
      const pkg = (matchedCustomerPartner?.sessionPackages || []).find(
        (p) => p.id === target.sessionPackageId
      );
      const total = Math.max(0, Math.floor(Number(pkg?.totalSessions) || 0));
      const used = Math.max(0, Math.floor(Number(pkg?.usedSessions) || 0));
      const maxAvail = Math.max(0, total - used);
      if (target.qty + delta > maxAvail) {
        showPosToast('Đã đạt tối đa số buổi còn lại của thẻ liệu trình.');
        return;
      }
    }
    if (target && delta < 0) {
      const removed = Math.min(Number(target.qty) || 0, Math.abs(delta));
      logDeleteAfterBar(target, removed);
    }
    updateActiveInvoice((inv) => ({
      cart: (inv.cart || [])
        .map((it) => {
          if ((it.cartKey || it.id) !== key) return it;
          const nextQty = Math.round((it.qty + delta) * 100) / 100;
          if (it.isSessionRedeem && nextQty > 0) {
            const pkg = (matchedCustomerPartner?.sessionPackages || []).find(
              (p) => p.id === it.sessionPackageId
            );
            const total = Math.max(0, Math.floor(Number(pkg?.totalSessions) || 0));
            const used = Math.max(0, Math.floor(Number(pkg?.usedSessions) || 0));
            return {
              ...it,
              qty: nextQty,
              note:
                nextQty === 1
                  ? `Buổi ${used + 1}/${total}`
                  : `Trừ ${nextQty} buổi (${used + 1}-${used + nextQty}/${total})`,
            };
          }
          return {
            ...it,
            qty: nextQty,
            ...(preset?.id === 'laundry_cleaning' || Number(it.laundryWeightKg) > 0
              ? { laundryWeightKg: nextQty }
              : {}),
          };
        })
        .filter((it) => it.qty > 0),
    }));
  };

  const setExactQty = (key, rawNextQty) => {
    const target = cart.find((it) => (it.cartKey || it.id) === key);
    if (!target) return;
    let cleanQty = Math.round((Number(rawNextQty) || 0) * 1000) / 1000;
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      logDeleteAfterBar(target, target.qty);
      updateActiveInvoice((inv) => ({
        cart: (inv.cart || []).filter((it) => (it.cartKey || it.id) !== key),
      }));
      return;
    }
    if (cleanQty < Number(target.qty || 0)) {
      logDeleteAfterBar(target, Number(target.qty || 0) - cleanQty);
    }
    if (target.isSessionRedeem) {
      cleanQty = Math.max(1, Math.floor(cleanQty));
      const pkg = (matchedCustomerPartner?.sessionPackages || []).find(
        (p) => p.id === target.sessionPackageId
      );
      const total = Math.max(0, Math.floor(Number(pkg?.totalSessions) || 0));
      const used = Math.max(0, Math.floor(Number(pkg?.usedSessions) || 0));
      const maxAvail = Math.max(0, total - used);
      if (maxAvail > 0 && cleanQty > maxAvail) {
        cleanQty = maxAvail;
        showPosToast(`Đã giới hạn tối đa ${maxAvail} buổi còn lại của thẻ liệu trình.`);
      }
    }
    updateActiveInvoice((inv) => ({
      cart: (inv.cart || []).map((it) => {
        if ((it.cartKey || it.id) !== key) return it;
        if (it.isSessionRedeem) {
          const pkg = (matchedCustomerPartner?.sessionPackages || []).find(
            (p) => p.id === it.sessionPackageId
          );
          const total = Math.max(0, Math.floor(Number(pkg?.totalSessions) || 0));
          const used = Math.max(0, Math.floor(Number(pkg?.usedSessions) || 0));
          return {
            ...it,
            qty: cleanQty,
            note:
              cleanQty === 1
                ? `Buổi ${used + 1}/${total}`
                : `Trừ ${cleanQty} buổi (${used + 1}-${used + cleanQty}/${total})`,
          };
        }
        return {
          ...it,
          qty: cleanQty,
          ...(preset?.id === 'laundry_cleaning' || Number(it.laundryWeightKg) > 0
            ? { laundryWeightKg: cleanQty }
            : {}),
        };
      }),
    }));
  };

  const setProductCardQty = (prod, rawNextQty) => {
    if (!prod || !prod.id) return;
    const cleanQty = Math.round((Number(rawNextQty) || 0) * 1000) / 1000;
    const matchingLines = cart.filter((it) => it && it.id === prod.id && !it.isSessionRedeem);
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      if (matchingLines.length === 0) return;
      matchingLines.forEach((line) => logDeleteAfterBar(line, line.qty));
      updateActiveInvoice((inv) => ({
        cart: (inv.cart || []).filter((it) => !(it && it.id === prod.id && !it.isSessionRedeem)),
      }));
      return;
    }
    if (matchingLines.length === 1) {
      const targetLine = matchingLines[0];
      setExactQty(targetLine.cartKey || targetLine.id, cleanQty);
      return;
    }
    if (matchingLines.length > 1) {
      const lastLine = matchingLines[matchingLines.length - 1];
      setExactQty(lastLine.cartKey || lastLine.id, cleanQty);
      return;
    }
    addToCart(prod);
  };

  const applyUtilityFeeToCart = () => {
    if (!utilityMeterComputed.valid) {
      showPosToast(utilityMeterComputed.error || 'Chỉ số Điện – Nước không hợp lệ.', 3200);
      return;
    }
    const feeTotal = Math.max(0, Math.round(utilityMeterComputed.totalAmount));
    if (feeTotal <= 0) {
      showPosToast('Số tiền Điện – Nước bằng 0đ, hãy kiểm tra lại chỉ số mới/cũ và đơn giá.', 3200);
      return;
    }
    const detailText = `Điện ${utilityMeterComputed.electricStart}-${utilityMeterComputed.electricEnd} (${utilityMeterComputed.electricUsage}kWh) • Nước ${utilityMeterComputed.waterStart}-${utilityMeterComputed.waterEnd} (${utilityMeterComputed.waterUsage}m³)`;
    updateActiveInvoice((inv) => {
      const prevCart = inv.cart || [];
      const existing = prevCart.find((it) => it.id === 'UTILITY-METER');
      const utilityRow = {
        id: 'UTILITY-METER',
        cartKey: 'UTILITY-METER',
        name: `Tiền Điện – Nước (${utilityMeterComputed.monthKey})`,
        basePrice: feeTotal,
        price: feeTotal,
        qty: 1,
        weightGram: 0,
        note: detailText,
      };
      return {
        utilityMeterEnabled: true,
        cart: existing
          ? prevCart.map((it) => (it.id === 'UTILITY-METER' ? utilityRow : it))
          : [...prevCart, utilityRow],
      };
    });
    showPosToast(`Đã cộng ${formatVnd(feeTotal)} tiền Điện – Nước vào hóa đơn.`, 2800);
  };

  const updateItemField = (key, patch) => {
    updateActiveInvoice((inv) => ({
      cart: (inv.cart || []).map((it) => ((it.cartKey || it.id) === key ? { ...it, ...patch } : it)),
    }));
  };

  const resolveWeightPopoverMode = (prodObj) => {
    const indId = String(preset?.id || '').toLowerCase();
    if (prodObj?.isGoldItem || indId === 'jewelry_watch') return 'gold';
    if (prodObj?.isPrintItem || indId === 'print_photo' || indId === 'construction_materials') {
      return 'print_sqm';
    }
    if (isMedicalPharmacyIndustry(preset || workspace)) return 'cut_dose';
    return 'weight';
  };

  const handleApplyWeightPricing = (res) => {
    const targetProd = weightPopoverState.product;
    const targetItem = weightPopoverState.item;
    const unitPrice = Math.max(0, Number(res?.computedPrice) || 0);
    const netQty = Number(res?.weightNetQty) || 0;
    const factor = Number(res?.unitConversionFactor) > 0 ? Number(res.unitConversionFactor) : 1;
    const unitLabel = String(res?.unitLabel || '').trim();
    const metaNote = String(res?.metaNote || '').trim();
    const dosageNote = String(res?.dosageNote || '').trim();
    const computedCost = Number(res?.computedCost) || 0;

    if (targetItem) {
      const rowKey = targetItem.cartKey || targetItem.id;
      updateItemField(rowKey, {
        qty: 1,
        price: unitPrice,
        basePrice: unitPrice,
        weightNetQty: netQty,
        unitConversionFactor: factor,
        unitLabel,
        metaNote,
        dosageNote,
        ...(computedCost > 0 ? { computedCost } : {}),
      });
    } else if (targetProd) {
      const label = targetProd.displayName || targetProd.name || 'Sản phẩm';
      const rowKey = `${targetProd.id}__w_${Date.now().toString(36)}`;
      const addedAtMs = Date.now();
      const addedAtStr = getCurrentHmStr();
      updateActiveInvoice((inv) => ({
        enteredAtMs: inv.enteredAtMs || addedAtMs,
        cart: [
          ...(inv.cart || []),
          {
            id: targetProd.id,
            cartKey: rowKey,
            name: label,
            basePrice: unitPrice,
            price: unitPrice,
            qty: 1,
            weightGram: Number(targetProd.weightGram) > 0 ? Number(targetProd.weightGram) : 250,
            weightNetQty: netQty,
            unitConversionFactor: factor,
            unitLabel,
            metaNote,
            dosageNote,
            addedAtStr,
            addedAtMs,
            ...(computedCost > 0 ? { computedCost } : {}),
            note: '',
          },
        ],
      }));
    }
  };

  const handleApplyFnbModifier = (modResult) => {
    if (!modResult) return;
    const baseProdPrice = Number(fnbModifierState.product?.price ?? modResult.price) || 0;
    const normalizedMods = {
      ...(modResult.fnbModifiers || {}),
      modifierNote: modResult.note || modResult.fnbModifiers?.note || '',
      extraPrice: Math.max(0, (Number(modResult.price) || 0) - baseProdPrice),
    };
    const editingKey = fnbModifierState.cartRowKey;
    const addedAtMs = Date.now();
    const addedAtStr = getCurrentHmStr();
    updateActiveInvoice((inv) => {
      const prevCart = inv.cart || [];
      if (editingKey) {
        return {
          cart: prevCart.map((it) =>
            (it.cartKey || it.id) === editingKey
              ? {
                  ...it,
                  cartKey: modResult.cartKey || editingKey,
                  baseName: modResult.baseName || it.baseName || it.name,
                  name: modResult.name || it.name,
                  variantName: modResult.variantName || it.variantName,
                  optionSummary: modResult.optionSummary || '',
                  price: modResult.price,
                  basePrice: modResult.price,
                  qty: modResult.qty,
                  note: modResult.note || '',
                  addedAtStr: it.addedAtStr || addedAtStr,
                  addedAtMs: it.addedAtMs || addedAtMs,
                  fnbModifiers: normalizedMods,
                  cupSticker: modResult.cupSticker || null,
                }
              : it
          ),
        };
      }
      const existingIdx = prevCart.findIndex((it) => (it.cartKey || it.id) === modResult.cartKey);
      if (existingIdx >= 0) {
        return {
          cart: prevCart.map((it, idx) =>
            idx === existingIdx
              ? {
                  ...it,
                  qty: (Number(it.qty) || 0) + (Number(modResult.qty) || 1),
                  addedAtStr: it.addedAtStr || addedAtStr,
                  addedAtMs: it.addedAtMs || addedAtMs,
                }
              : it
          ),
        };
      }
      return {
        enteredAtMs: inv.enteredAtMs || addedAtMs,
        cart: [
          ...prevCart,
          {
            id: modResult.id,
            cartKey: modResult.cartKey || modResult.id,
            baseName: modResult.baseName,
            name: modResult.name,
            variantName: modResult.variantName,
            optionSummary: modResult.optionSummary || '',
            basePrice: modResult.price,
            price: modResult.price,
            qty: modResult.qty || 1,
            weightGram: Number(modResult.weightGram) > 0 ? Number(modResult.weightGram) : 250,
            addedAtStr,
            addedAtMs,
            note: modResult.note || '',
            category: modResult.category || '',
            fnbModifiers: normalizedMods,
            cupSticker: modResult.cupSticker || null,
          },
        ],
      };
    });
  };

  const usedBookingIds = useMemo(() => {
    const ids = [];
    (invoices || []).forEach((inv) => {
      if (!inv || inv.id === activeInvoice?.id) return;
      if (inv.bookingId) ids.push(String(inv.bookingId).trim());
      if (inv.bookingCode) ids.push(String(inv.bookingCode).trim());
    });
    return ids;
  }, [invoices, activeInvoice?.id]);

  const handleSelectTableOrder = (tableInfo) => {
    if (!tableInfo) return;
    const rawTable = typeof tableInfo === 'string' ? tableInfo : tableInfo.tableName || tableInfo.name || '';
    const tName = String(rawTable || '').trim();
    const party = typeof tableInfo === 'object' ? tableInfo.party || null : null;
    const targetInvId = typeof tableInfo === 'object' ? tableInfo.invoice?.id || tableInfo.invoiceId || '' : '';
    const matched =
      (targetInvId && invoices.find((inv) => inv.id === targetInvId)) ||
      (tName
        ? invoices.find((inv) => String(inv.tableName || '').trim().toLowerCase() === tName.toLowerCase())
        : null);
    if (matched) {
      setActiveInvoiceId(matched.id);
    } else if (tName) {
      const hasItems = (activeInvoice?.cart || []).length > 0;
      const sameTable = String(activeInvoice?.tableName || '').trim().toLowerCase() === tName.toLowerCase();
      const partyPatch = party
        ? {
            customerName: party.partyName || '',
            customerPhone: party.customerPhone || '',
            depositApplied: Math.max(0, Number(party.depositAmount) || 0),
            ...(party.note ? { orderNote: party.note } : {}),
          }
        : {};
      if (!hasItems && (!activeInvoice?.tableName || sameTable)) {
        updateActiveInvoice({ tableName: tName, ...partyPatch });
      } else {
        const seq = getNextInvoiceSeq(invoices);
        invoiceSeqRef.current = seq + 1;
        const created = {
          ...createEmptyInvoice(seq, preset, workspace, orders),
          tableName: tName,
          label: tName,
          ...partyPatch,
        };
        setInvoices((prev) => [...prev, created]);
        setActiveInvoiceId(created.id);
      }
    }
    setCheckoutStep('cart');
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && tableInfo?.focusCartOnMobile) {
      setMobileStep('cart');
    }
  };

  const handleApplyBooking = async (booking) => {
    if (!booking) return;
    const bCode = String(booking.bookingCode || booking.id || '').trim();
    const bIdKey = String(booking.id || '').trim().toUpperCase();
    const bCodeKey = bCode.toUpperCase();
    const isDuplicate = usedBookingIds.some((u) => {
      const uKey = String(u || '').trim().toUpperCase();
      return uKey && (uKey === bIdKey || uKey === bCodeKey);
    });
    if (isDuplicate) {
      showPosToast('Mã Booking này đang được áp dụng ở một đơn giữ khác.', 3200);
      return;
    }
    const dep = Math.max(0, Number(booking.depositAmount ?? booking.depositPaid) || 0);
    const bTableRaw = String(booking.tableName || '').trim();
    const isRealBookingTable = Boolean(
      bTableRaw &&
        !/^(mang\s*về|tại\s*quầy|tại\s*tiệm|takeaway|delivery|ship|giao\s*hàng)$/i.test(bTableRaw)
    );
    const resolvedBookingTable = isRealBookingTable && canUseTableMode ? bTableRaw : '';
    const shouldSwitchToTable = Boolean(resolvedBookingTable && posMode === 'standard');
    const nowMs = Date.now();
    const addedAtStr = getCurrentHmStr();
    const rawItems =
      Array.isArray(booking.items) && booking.items.length > 0
        ? booking.items
        : booking.serviceName || booking.productName
        ? [
            {
              id: booking.productId || `SVC-${nowMs.toString().slice(-4)}`,
              name: booking.serviceName || booking.productName,
              price: Number(booking.estimatedAmount || booking.price || 0),
              qty: 1,
            },
          ]
        : [];
    const bookingCart = rawItems.map((it, idx) => ({
      id: it.id || `BOK-IT-${idx}`,
      cartKey: it.cartKey || it.id || `BOK-IT-${idx}`,
      name: it.name || 'Món đặt bàn',
      basePrice: Number(it.price) || 0,
      price: Number(it.price) || 0,
      qty: Math.max(1, Number(it.qty) || 1),
      weightGram: Number(it.weightGram) > 0 ? Number(it.weightGram) : 250,
      addedAtStr: it.addedAtStr || addedAtStr,
      addedAtMs: it.addedAtMs || nowMs,
      note: it.note || '',
    }));

    updateActiveInvoice((inv) => ({
      bookingId: booking.id || bCode,
      bookingCode: bCode,
      depositApplied: dep,
      tableName: resolvedBookingTable || (canUseTableMode ? inv.tableName || '' : ''),
      ...(booking.customerId ? { customerId: booking.customerId } : {}),
      ...(booking.customerName ? { customerName: booking.customerName } : {}),
      ...(booking.customerPhone ? { customerPhone: booking.customerPhone } : {}),
      ...(booking.note && !inv.orderNote ? { orderNote: booking.note } : {}),
      enteredAtMs: inv.enteredAtMs || nowMs,
      ...(bookingCart.length > 0 && (!inv.cart || inv.cart.length === 0)
        ? { cart: bookingCart }
        : {}),
    }));
    if (shouldSwitchToTable) {
      preserveStepOnPosModeSwitchRef.current = true;
      setPosMode('table');
    }

    if (booking.id) {
      try {
        if (typeof onUpdateBookingStatus === 'function') {
          await onUpdateBookingStatus(booking.id, { status: 'seated' });
        } else {
          await onSaveSubdoc?.('bookings', { ...booking, status: 'seated' });
        }
      } catch {}
    }
    onLogAudit?.(
      'UPDATE',
      'Đặt bàn',
      `Áp dụng Booking ${bCode}${resolvedBookingTable ? ` vào ${resolvedBookingTable}` : ''}`,
      { bookingId: booking.id || bCode, tableName: resolvedBookingTable || (canUseTableMode ? activeInvoice.tableName || '' : '') }
    );
    showPosToast(
      `Đã áp dụng Booking ${bCode}${dep > 0 ? ` (Đã trừ cọc ${formatVnd(dep)})` : ''}.`,
      3200
    );
  };

  const handleSendBarRound = async () => {
    const unsentItems = (cart || [])
      .filter((it) => it && !it.isSessionRedeem)
      .map((it) => {
        const sentQty = it.sentToBarAtMs ? Number(it.sentToBarQty ?? it.qty) || 0 : 0;
        const deltaQty = Math.round(((Number(it.qty) || 0) - sentQty) * 1000) / 1000;
        if (deltaQty <= 0) return null;
        return { ...it, qty: deltaQty };
      })
      .filter(Boolean);

    if (unsentItems.length === 0) {
      showPosToast('Tất cả món trong giỏ đã được báo Bar. Thêm món mới để gọi lượt tiếp theo.', 3000);
      return;
    }

    const nowMs = Date.now();
    const addedAtStr = getCurrentHmStr();
    const nextRound = (Number(activeInvoice.barRoundCount) || 0) + 1;
    const cleanPager = String(pagerNumber || '').trim().replace(/^#/, '').slice(0, 16);
    const resolvedBarTable =
      String(activeInvoice.tableName || '').trim() ||
      (cleanPager ? `Mang về (#${cleanPager.padStart(2, '0')})` : '') ||
      String(activeInvoice.channel || 'Tại quầy');

    const ktkPayload = sanitizeKitchenTicketPayload(
      buildKitchenTicketPayload({
        invoice: {
          ...activeInvoice,
          cart: unsentItems.map((it) => ({
            ...it,
            addedAtStr: it.addedAtStr || addedAtStr,
            roundNumber: nextRound,
            ...(cleanPager ? { pagerNumber: cleanPager } : {}),
          })),
        },
        orderId: draftOrderCode,
        tableName: resolvedBarTable,
        channel: activeInvoice.channel || (cleanPager ? 'Mang về' : 'Tại bàn'),
        cashierName: user?.displayName || activeShift?.staffName || 'Thu ngân',
        pagerNumber: cleanPager,
        roundNumber: nextRound,
        note: orderNote,
        ticketId: posStoreModule.generateRecordId('KTK'),
        nowMs,
      })
    );

    try {
      await onSaveSubdoc?.('kitchen_tickets', ktkPayload);
    } catch {}

    updateActiveInvoice((inv) => ({
      sentToKitchen: true,
      kitchenTicketId: ktkPayload.id,
      barRoundCount: nextRound,
      enteredAtMs: inv.enteredAtMs || nowMs,
      cart: (inv.cart || []).map((it) =>
        it && !it.isSessionRedeem
          ? {
              ...it,
              sentToBarAtMs: it.sentToBarAtMs || nowMs,
              sentToBarQty: it.qty,
              roundNumber: it.roundNumber || nextRound,
              addedAtStr: it.addedAtStr || addedAtStr,
            }
          : it
      ),
    }));
    showPosToast(`Đã báo Bar lượt #${nextRound} (${ktkPayload.id}) — bàn vẫn đang mở.`, 3200);
  };

  const handlePrintCupStickers = () => {
    const printableItems = (cart || []).filter((it) => it && !it.isSessionRedeem);
    if (printableItems.length === 0) {
      showPosToast('Chưa có món để in tem dán ly.', 2500);
      return;
    }
    const cleanPager = String(pagerNumber || '').trim().replace(/^#/, '').slice(0, 16);
    setQueuedKitchenPrint(null);
    setLastOrderAutoPrint(false);
    setLastOrderDocType('cup_sticker');
    setLastOrder({
      id: draftOrderCode,
      tableName:
        activeInvoice.tableName ||
        (cleanPager ? `Mang về (#${cleanPager.padStart(2, '0')})` : 'Mang về'),
      channel: activeInvoice.channel || 'Tại quán',
      ...(cleanPager ? { pagerNumber: cleanPager } : {}),
      timeStr: getCurrentHmStr(),
      items: printableItems,
      createdAt: new Date().toISOString(),
    });
  };

  const handleOpenCashDrawerLog = (reason) => {
    const cleanReason = String(reason || '').trim() || 'Mở két kiểm tiền / đổi tiền lẻ';
    onLogAudit?.('OPEN_CASH_DRAWER', 'Quầy POS', cleanReason, {
      shiftId: activeShift?.id || '',
      tableName: activeInvoice?.tableName || '',
      reason: cleanReason,
    });
    showPosToast(`Đã ghi nhận mở két ngoài giao dịch: ${cleanReason}`, 3200);
  };

  const handleToggleRedeemFreeDrink = () => {
    updateActiveInvoice((inv) => {
      const nextFree = !inv.redeemFreeDrink;
      return {
        redeemFreeDrink: nextFree,
        ...(nextFree ? { redeemPoints: false } : {}),
      };
    });
  };

  const activeQrAmount = paymentMethod === 'split' ? splitQrAmount : amountDue;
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

  const shouldListenVietqrSignal = Boolean(
    !isDemoMode &&
      user?.uid &&
      wsId &&
      (paymentMethod === 'vietqr' || paymentMethod === 'split') &&
      activeQrAmount > 0 &&
      qrUrl &&
      draftOrderCode
  );

  useEffect(() => {
    if (!shouldListenVietqrSignal) {
      setVietqrPaidNotice((prev) => (prev && prev.orderCode === draftOrderCode ? null : prev));
      return undefined;
    }
    let cancelled = false;
    const sigRef = doc(db, 'webapp_workspaces', wsId, 'vietqr_signals', draftOrderCode);
    const initKey = `${wsId}:${draftOrderCode}:${activeQrAmount}`;
    if (initializedSignalKeyRef.current !== initKey) {
      initializedSignalKeyRef.current = initKey;
      getDoc(sigRef)
        .then((snap) => {
          if (cancelled) return;
          const existing = snap.exists() ? snap.data() : null;
          if (existing?.status === 'received') return;
          return setDoc(
            sigRef,
            {
              id: draftOrderCode,
              orderCode: draftOrderCode,
              expectedAmount: activeQrAmount,
              status: 'pending',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        })
        .catch(() => {});
    }

    const unsub = onSnapshot(
      sigRef,
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data() || {};
        if (
          data.status === 'received' &&
          Number(data.paidAmount || 0) >= activeQrAmount &&
          !autoPaidSignalHandledRef.current.has(draftOrderCode)
        ) {
          const autoRef = String(
            data.referenceCode || data.transactionId || 'VietQR Auto'
          ).trim();
          setVietqrPaidNotice({
            orderCode: draftOrderCode,
            amount: Number(data.paidAmount) || activeQrAmount,
            ref: autoRef,
          });
          if (workspace?.notificationSettings?.posPaymentSound !== false) {
            playPosSuccessChime();
          }
          const shouldAutoPrint = workspace?.paymentGateway?.autoPrintOnPaid !== false;
          if (savingRef.current) {
            if (shouldAutoPrint) {
              deferredAutoPrintOrderCodeRef.current = draftOrderCode;
            }
            return;
          }
          autoPaidSignalHandledRef.current.add(draftOrderCode);
          latestExecuteCheckoutRef.current?.({
            preferredOrderId: draftOrderCode,
            autoQrRef: autoRef,
            triggerAutoPrint: shouldAutoPrint,
          });
        }
      },
      () => {}
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [
    shouldListenVietqrSignal,
    wsId,
    draftOrderCode,
    activeQrAmount,
    workspace?.notificationSettings?.posPaymentSound,
    workspace?.paymentGateway?.autoPrintOnPaid,
  ]);

  const lastOrderId = lastOrder?.id || '';
  const lastOrderIsAwaitVietqr = Boolean(
    lastOrderId &&
      !lastOrder?.isProvisional &&
      (lastOrder?.paymentMethod === 'vietqr' || lastOrder?.paymentMethod === 'split') &&
      lastOrder?.vietqrStatus !== 'paid'
  );

  useEffect(() => {
    if (!lastOrderIsAwaitVietqr || !lastOrderId) return;
    const matched = (orders || []).find(
      (o) => o && o.id === lastOrderId && o.vietqrStatus === 'paid'
    );
    if (!matched) return;
    setLastOrder((prev) =>
      prev && prev.id === lastOrderId
        ? {
            ...prev,
            vietqrStatus: 'paid',
            status: matched.status || 'paid',
            qrBankRef: matched.qrBankRef || prev.qrBankRef || '',
          }
        : prev
    );
    if (
      workspace?.paymentGateway?.autoPrintOnPaid !== false &&
      !lastOrderAutoPrintedIdsRef.current.has(lastOrderId)
    ) {
      lastOrderAutoPrintedIdsRef.current.add(lastOrderId);
      setLastOrderAutoPrint(true);
    }
  }, [orders, lastOrderIsAwaitVietqr, lastOrderId, workspace?.paymentGateway?.autoPrintOnPaid]);

  useEffect(() => {
    if (isDemoMode || !user?.uid || !wsId || !lastOrderIsAwaitVietqr || !lastOrderId) {
      return undefined;
    }
    let cancelled = false;
    const sigRef = doc(db, 'webapp_workspaces', wsId, 'vietqr_signals', lastOrderId);
    const expectedDue =
      lastOrder?.paymentMethod === 'split'
        ? Number(lastOrder?.splitQrAmount || 0)
        : Number(lastOrder?.amountDue ?? lastOrder?.total ?? 0);

    const unsub = onSnapshot(
      sigRef,
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data() || {};
        if (data.status === 'received' && Number(data.paidAmount || 0) >= expectedDue) {
          autoPaidSignalHandledRef.current.add(lastOrderId);
          const autoRef = String(
            data.referenceCode || data.transactionId || 'VietQR Auto'
          ).trim();
          if (
            workspace?.notificationSettings?.posPaymentSound !== false &&
            !lastOrderAutoPrintedIdsRef.current.has(`chime_${lastOrderId}`)
          ) {
            lastOrderAutoPrintedIdsRef.current.add(`chime_${lastOrderId}`);
            playPosSuccessChime();
          }
          setLastOrder((prev) =>
            prev && prev.id === lastOrderId
              ? {
                  ...prev,
                  vietqrStatus: 'paid',
                  status: 'paid',
                  qrBankRef: prev.qrBankRef || autoRef,
                }
              : prev
          );
          if (
            workspace?.paymentGateway?.autoPrintOnPaid !== false &&
            !lastOrderAutoPrintedIdsRef.current.has(lastOrderId)
          ) {
            lastOrderAutoPrintedIdsRef.current.add(lastOrderId);
            setLastOrderAutoPrint(true);
          }
        }
      },
      () => {}
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [
    isDemoMode,
    user?.uid,
    wsId,
    lastOrderIsAwaitVietqr,
    lastOrderId,
    lastOrder?.paymentMethod,
    lastOrder?.splitQrAmount,
    lastOrder?.amountDue,
    lastOrder?.total,
    workspace?.notificationSettings?.posPaymentSound,
    workspace?.paymentGateway?.autoPrintOnPaid,
  ]);

  const shiftStats = useMemo(() => {
    const shiftDate = activeShift?.date || getTodayKey();
    const isInShiftDay = (item) => {
      if (item?.date) return item.date === shiftDate;
      const str = String(item?.dateStr || item?.createdAtStr || '');
      if (!str) return true;
      return str.includes(shiftDate.split('-').reverse().join('/')) || str.includes(shiftDate);
    };
    const dayOrders = (orders || []).filter((o) => o && o.status !== 'refunded' && isInShiftDay(o));
    const dayCashbook = (cashbook || []).filter(isInShiftDay);
    let cashSales = 0;
    let qrSales = 0;
    dayOrders.forEach((o) => {
      const amt = Number(o.paidAmount !== undefined ? o.paidAmount : o.total) || 0;
      const pm = o.paymentMethod || 'cash';
      if (pm === 'vietqr' || pm === 'qr') qrSales += amt;
      else if (pm === 'split') {
        cashSales += Number(o.splitCashAmount) || 0;
        qrSales += Number(o.splitQrAmount) || 0;
      } else if (pm !== 'debt' && pm !== 'cod') {
        cashSales += amt;
      }
    });
    const extraCashIn = dayCashbook.filter((c) => c.type === 'in' && c.source !== 'pos_order' && c.accountId !== 'bank').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const cashOut = dayCashbook.filter((c) => c.type === 'out' && c.accountId !== 'bank').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const openAmt = Number(activeShift?.openingCash) || 0;
    const expectedCash = openAmt + cashSales + extraCashIn - cashOut;
    return { cashSales, extraCashIn, qrSales, cashOut, openAmt, expectedCash, orderCount: dayOrders.length };
  }, [orders, cashbook, activeShift]);

  const activeEmployees = useMemo(
    () =>
      (staffList || []).filter(
        (s) =>
          s &&
          s.status !== 'cancelled' &&
          s.status !== 'inactive' &&
          s.active !== false &&
          !s.deletedAt &&
          !s.deletedAtMs
      ),
    [staffList]
  );

  const shiftStaffChoices = useMemo(() => {
    const list = activeEmployees.map((emp) => ({
      id: emp.id,
      name: emp.name || emp.id,
      role: emp.role || '',
      accessRole: emp.accessRole || 'staff',
    }));
    const currentId = staffSession?.staffId || user?.uid || 'OWNER';
    const hasCurrentInList = list.some(
      (x) => x.id === currentId || (displayName && x.name === displayName)
    );
    if (!hasCurrentInList && (displayName || list.length === 0)) {
      list.push({
        id: currentId,
        name: displayName || roleLabel || 'Chủ cửa hàng',
        role: roleLabel || 'Chủ cửa hàng',
        accessRole: roleMode || 'owner',
      });
    }
    return list;
  }, [activeEmployees, staffSession?.staffId, user?.uid, displayName, roleLabel, roleMode]);

  const isCashierLocked = roleMode !== 'owner';
  const lockedCashierEntry = useMemo(() => {
    if (!isCashierLocked) return null;
    const lockedId = staffSession?.staffId || staffRecord?.id || user?.uid || 'STAFF';
    const matched =
      shiftStaffChoices.find(
        (s) =>
          s.id === lockedId ||
          (staffRecord?.id && s.id === staffRecord.id) ||
          (user?.uid && s.id === user.uid)
      ) ||
      shiftStaffChoices.find((s) => displayName && s.name === displayName);
    return (
      matched || {
        id: lockedId,
        name: displayName || roleLabel || 'Thu ngân',
        role: roleLabel || 'Thu ngân',
        accessRole: roleMode || 'staff',
      }
    );
  }, [isCashierLocked, staffSession?.staffId, staffRecord?.id, user?.uid, shiftStaffChoices, displayName, roleLabel, roleMode]);

  const cashierSelectOptions = useMemo(() => {
    if (isCashierLocked && lockedCashierEntry) {
      return [
        {
          value: lockedCashierEntry.id,
          label: lockedCashierEntry.role
            ? `${lockedCashierEntry.name} — ${lockedCashierEntry.role}`
            : lockedCashierEntry.name,
        },
      ];
    }
    return shiftStaffChoices.map((emp) => ({
      value: emp.id,
      label: emp.role ? `${emp.name} — ${emp.role}` : emp.name,
    }));
  }, [isCashierLocked, lockedCashierEntry, shiftStaffChoices]);

  useEffect(() => {
    if (!shiftStaffChoices.length && !lockedCashierEntry) return;
    setShiftLeadId((prev) => {
      if (prev && shiftStaffChoices.some((s) => s.id === prev)) return prev;
      const managerMatch = shiftStaffChoices.find(
        (s) =>
          s.accessRole === 'manager' ||
          s.accessRole === 'owner' ||
          /trưởng|quản lý|chủ/i.test(String(s.role || ''))
      );
      return (managerMatch || shiftStaffChoices[0])?.id || '';
    });
    if (isCashierLocked && lockedCashierEntry) {
      setCashierStaffId(lockedCashierEntry.id);
      return;
    }
    setCashierStaffId((prev) => {
      if (prev && shiftStaffChoices.some((s) => s.id === prev)) return prev;
      const sessionMatch = staffSession?.staffId
        ? shiftStaffChoices.find((s) => s.id === staffSession.staffId)
        : null;
      const nameMatch = shiftStaffChoices.find((s) => s.name === displayName);
      const cashierMatch = shiftStaffChoices.find(
        (s) => s.accessRole === 'staff' || /thu ngân/i.test(String(s.role || ''))
      );
      return (sessionMatch || nameMatch || cashierMatch || shiftStaffChoices[0])?.id || '';
    });
  }, [shiftStaffChoices, staffSession?.staffId, displayName, isCashierLocked, lockedCashierEntry]);

  const handleOpenPosShift = async (e) => {
    e.preventDefault();
    if (shiftBusy) return;
    setShiftBusy(true);
    try {
      const id = `SHF-${Date.now().toString().slice(-6)}`;
      const now = new Date();
      const todayIso = getTodayKey(now);
      const todayVn = todayIso.split('-').reverse().join('/');
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const resolvedLead =
        shiftStaffChoices.find((s) => s.id === shiftLeadId) ||
        shiftStaffChoices[0] ||
        null;
      const resolvedCashier =
        shiftStaffChoices.find((s) => s.id === cashierStaffId) ||
        shiftStaffChoices.find((s) => s.name === displayName || s.id === staffSession?.staffId) ||
        shiftStaffChoices[0] ||
        null;
      const resolvedCashierName = resolvedCashier?.name || displayName;
      const resolvedCashierId = resolvedCashier?.id || staffSession?.staffId || user?.uid || '';
      const resolvedLeadName = resolvedLead?.name || resolvedCashierName || displayName;
      const resolvedLeadId = resolvedLead?.id || '';
      const openVal = Math.max(0, Number(parseDigits(shiftOpeningCash)) || 0);
      const record = {
        id,
        status: 'open',
        staffId: resolvedCashierId,
        staffName: resolvedCashierName,
        cashierStaffId: resolvedCashierId,
        cashierStaffName: resolvedCashierName,
        shiftLeadId: resolvedLeadId,
        shiftLeadName: resolvedLeadName,
        shiftSlot,
        area: 'Quầy thu ngân (POS)',
        terminalId: posTerminalId,
        openingCash: openVal,
        openCash: openVal,
        note: shiftOpenNote.trim(),
        openedAtStr: `${todayVn} ${hhmm}`,
        date: todayIso,
        dateStr: todayVn,
      };
      if (!isDemoMode && wsId && user?.uid) {
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'shifts', id), {
          ...record,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onLocalShiftAdd?.(record);
      if (typeof onLocalAttendanceAdd === 'function') {
        const attId = `ATD-${Date.now().toString().slice(-6)}`;
        const attRec = {
          id: attId,
          staffId: record.staffId,
          staffName: record.staffName,
          shiftId: id,
          date: todayIso,
          dateStr: todayVn,
          shiftName: shiftSlot,
          checkIn: hhmm,
          checkOut: '',
          hours: 0,
          otHours: 0,
          note: `Tự động chấm công khi mở ca ${id}`,
          status: 'working',
        };
        onLocalAttendanceAdd(attRec);
        if (!isDemoMode && wsId && user?.uid) {
          setDoc(doc(db, 'webapp_workspaces', wsId, 'attendance', attId), {
            ...attRec,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      setShiftOpenNote('');
      setShiftDrawerOpen(false);
      showPosToast(`Đã mở ca ${id} thành công.`, 2800);
    } catch (err) {
      const rec = captureSessionError({
        category: err?.isTimeout ? 'timeout' : 'firestore',
        error: err,
        action: 'pos_open_shift',
        tab: 'pos',
      });
      showPosToast(`Không thể mở ca: ${translateAppError(err)}`, 6500, rec);
    } finally {
      setShiftBusy(false);
    }
  };

  const executeClosePosShift = async () => {
    if (!activeShift || shiftBusy) return;
    setShiftBusy(true);
    try {
      const now = new Date();
      const todayVn = getTodayKey(now).split('-').reverse().join('/');
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const actual = shiftClosingCash !== '' ? Math.max(0, Number(parseDigits(shiftClosingCash)) || 0) : shiftStats.expectedCash;
      const diff = actual - shiftStats.expectedCash;
      const patch = {
        status: 'closed',
        cashSales: shiftStats.cashSales,
        qrSales: shiftStats.qrSales,
        cashOut: shiftStats.cashOut,
        expectedCash: shiftStats.expectedCash,
        closingCash: actual,
        diff,
        note: shiftCloseNote.trim(),
        closedAtStr: `${todayVn} ${hhmm}`,
      };
      if (!isDemoMode && wsId && user?.uid) {
        await setDoc(
          doc(db, 'webapp_workspaces', wsId, 'shifts', activeShift.id),
          { ...patch, updatedAt: serverTimestamp() },
          { merge: true }
        );
      }
      onLocalShiftUpdate?.(activeShift.id, patch);
      setShiftClosingCash('');
      setShiftCloseNote('');
      setConfirmCloseShiftOpen(false);
      setShiftDrawerOpen(false);
      showPosToast(`Đã chốt ca ${activeShift.id} (Lệch két: ${formatVnd(diff)}).`, 3200);
    } catch (err) {
      const rec = captureSessionError({
        category: err?.isTimeout ? 'timeout' : 'firestore',
        error: err,
        action: 'pos_close_shift',
        tab: 'pos',
      });
      showPosToast(`Không thể chốt ca: ${translateAppError(err)}`, 6500, rec);
    } finally {
      setShiftBusy(false);
    }
  };

  const handlePrintProvisional = () => {
    if (!cart.length) return;
    const netProvisionalTotal = Math.max(
      0,
      (Number(totals.total) || 0) - (Number(loyaltySummary.pointsDiscountAmount) || 0)
    );
    const hasTicketData = Boolean(
      preset?.enableTicketFlow ||
        ticketEnabled ||
        String(returnDate || '').trim() ||
        String(returnTime || '').trim() ||
        String(conditionNotes || '').trim()
    );
    setLastOrderDocType('');
    setLastOrder({
      id: draftOrderCode || resolveDailyOrderCode(orders, new Date(), 'POS'),
      isProvisional: true,
      orderMode: posMode,
      serviceMode: resolvedServiceMode,
      terminalId: posTerminalId,
      branchCode: resolvedBranchCode,
      ...(String(pagerNumber || '').trim() ? { pagerNumber: String(pagerNumber).trim().slice(0, 16) } : {}),
      tableName: activeInvoice.tableName || '',
      ...(ktvId ? { ktvId } : {}),
      ...(ktvName ? { ktvName } : {}),
      items: cart,
      subtotal: totals.subtotal,
      discount: totals.discount + loyaltySummary.pointsDiscountAmount,
      surcharge: totals.surcharge,
      total: netProvisionalTotal,
      depositApplied,
      amountDue,
      paymentMethod,
      splitCashAmount: paymentMethod === 'split' ? splitCashNum : 0,
      splitQrAmount: paymentMethod === 'split' ? splitQrAmount : 0,
      cashGiven: paymentMethod === 'cash' ? cashGivenNum : 0,
      cashChange: paymentMethod === 'cash' ? cashChange : 0,
      createdAt: new Date().toISOString(),
      note: orderNote,
      customerName,
      customerPhone,
      pointsEarned: loyaltySummary.pointsEarned,
      pointsRedeemed: loyaltySummary.pointsRedeemed,
      pointsDiscountAmount: loyaltySummary.pointsDiscountAmount,
      ...(loyaltySummary.enabled &&
      (customerPhone.trim() || matchedCustomerPartner || loyaltySummary.pointsEarned > 0 || loyaltySummary.pointsRedeemed > 0)
        ? {
            loyaltyBalanceAfter: Math.max(
              0,
              (Number(matchedCustomerPartner?.loyaltyPoints) || 0) -
                loyaltySummary.pointsRedeemed +
                loyaltySummary.pointsEarned
            ),
            loyaltyPolicySummary: `1 điểm / ${formatVnd(loyaltySummary.earnRate)}; đổi 1 điểm = ${formatVnd(loyaltySummary.pointVal)}`,
          }
        : {}),
      ...(hasTicketData
        ? {
            ticketStatus: 'received',
            returnDate: String(returnDate || '').trim(),
            returnTime: String(returnTime || '').trim(),
            conditionNotes: String(conditionNotes || '').trim().slice(0, 500),
          }
        : {}),
      ...(String(giftCardNote || '').trim() ? { giftCardNote: String(giftCardNote).trim().slice(0, 1000) } : {}),
      ...(sampleImageUrl ? { sampleImageUrl: sanitizeSampleImageUrl(sampleImageUrl, MAX_SAMPLE_IMAGE_CHARS) } : {}),
      ...(utilityMeterEnabled && utilityMeterComputed.valid && utilityMeterComputed.totalAmount > 0
        ? { utilityMeterReading: utilityMeterComputed }
        : {}),
      ...(String(vehiclePlate || '').trim()
        ? {
            vehiclePlate: String(vehiclePlate).trim().toUpperCase(),
            ...(String(vehicleModel || '').trim() ? { vehicleModel: String(vehicleModel).trim() } : {}),
            ...(Number(vehicleOdoKm) > 0 ? { vehicleOdoKm: Math.round(Number(vehicleOdoKm)) } : {}),
          }
        : {}),
    });
  };

  const openTableDrawer = (defaultMode = 'split') => {
    const curId = activeInvoice?.id || invoices[0]?.id || '';
    setSplitSourceId(curId);
    const srcInv = invoices.find((inv) => inv.id === curId) || activeInvoice;
    const initSplit = {};
    (srcInv?.cart || []).forEach((it) => {
      const key = String(it?.cartKey || it?.id || '');
      if (key) initSplit[key] = 0;
    });
    setSplitQuantities(initSplit);
    setSplitTargetTable('');
    setMergeTargetId(curId);
    const otherIds = invoices.filter((inv) => inv.id !== curId).map((inv) => inv.id);
    setMergeSourceIds(otherIds.slice(0, 1));
    setTableDrawerTab(defaultMode === 'merge' && invoices.length >= 2 ? 'merge' : 'split');
    setTableDrawerOpen(true);
  };

  const handleConfirmSplitTable = async () => {
    const sourceInv = invoices.find((inv) => inv.id === splitSourceId) || activeInvoice;
    const seq = invoiceSeqRef.current;
    const res = splitOrderTableItems(sourceInv, splitQuantities, seq);
    if (!res.canSplit || !res.newTargetInvoice) {
      showPosToast(
        res.reason === 'CANNOT_EMPTY_SOURCE'
          ? 'Cần giữ lại ít nhất 1 phần trên bàn gốc khi tách bàn.'
          : 'Vui lòng chọn số lượng món cần tách sang bàn mới.',
        3200
      );
      return;
    }
    invoiceSeqRef.current = seq + 1;
    const nextTargetInv = splitTargetTable.trim()
      ? { ...res.newTargetInvoice, tableName: splitTargetTable.trim() }
      : res.newTargetInvoice;

    setInvoices((prev) => [
      ...prev.map((inv) => (inv.id === sourceInv.id ? res.updatedSource : inv)),
      nextTargetInv,
    ]);
    setActiveInvoiceId(nextTargetInv.id);
    setTableDrawerOpen(false);
    showPosToast(`Đã tách ${res.movedQty} món sang ${nextTargetInv.tableName || nextTargetInv.label}.`, 3000);

    if (sourceInv.kitchenTicketId) {
      const existingTicket = (kitchenTickets || []).find((t) => t && t.id === sourceInv.kitchenTicketId);
      const updatedTicket = buildKitchenTicketPayload({
        invoice: res.updatedSource,
        tableName: res.updatedSource.tableName || res.updatedSource.label,
        cashierName: user?.displayName || activeShift?.staffName || 'Thu ngân',
        ticketId: sourceInv.kitchenTicketId,
        existingItems: existingTicket?.items || [],
        existingStatus: existingTicket?.status || 'pending',
      });
      onSaveSubdoc?.('kitchen_tickets', updatedTicket)?.catch?.(() => {});
    }
  };

  const executeMergeTables = async () => {
    const res = mergeOrderTables(invoices, mergeSourceIds, mergeTargetId);
    if (!res.canMerge || !res.mergedInvoice) {
      showPosToast('Vui lòng chọn ít nhất 1 bàn nguồn để gộp vào bàn đích.', 3000);
      return;
    }
    const closedSet = new Set(res.closedIds);
    const mergedTicketId = res.mergedInvoice.kitchenTicketId || '';
    const closedTickets = invoices
      .filter((inv) => closedSet.has(inv.id) && inv.kitchenTicketId && inv.kitchenTicketId !== mergedTicketId)
      .map((inv) => inv.kitchenTicketId);

    setInvoices((prev) =>
      prev
        .filter((inv) => !closedSet.has(inv.id))
        .map((inv) => (inv.id === res.mergedInvoice.id ? res.mergedInvoice : inv))
    );
    setActiveInvoiceId(res.mergedInvoice.id);
    setConfirmMergeOpen(false);
    setTableDrawerOpen(false);
    showPosToast(
      `Đã gộp ${res.closedIds.length + 1} bàn vào ${res.mergedInvoice.tableName || res.mergedInvoice.label}.`,
      3000
    );

    if (mergedTicketId) {
      const existingTicket = (kitchenTickets || []).find((t) => t && t.id === mergedTicketId);
      const updatedTicket = buildKitchenTicketPayload({
        invoice: res.mergedInvoice,
        tableName: res.mergedInvoice.tableName || res.mergedInvoice.label,
        cashierName: user?.displayName || activeShift?.staffName || 'Thu ngân',
        ticketId: mergedTicketId,
        existingItems: existingTicket?.items || [],
        existingStatus: existingTicket?.status || 'pending',
      });
      onSaveSubdoc?.('kitchen_tickets', updatedTicket)?.catch?.(() => {});
    }
    closedTickets.forEach((ktkId) => {
      const oldT = (kitchenTickets || []).find((t) => t && t.id === ktkId);
      if (oldT) {
        onSaveSubdoc?.('kitchen_tickets', {
          ...oldT,
          active: false,
          status: 'cancelled',
          note: `${oldT.note ? `${oldT.note} • ` : ''}Đã gộp sang ${res.mergedInvoice.tableName || res.mergedInvoice.label}`,
          deletedAtMs: Date.now(),
        })?.catch?.(() => {});
      }
    });
  };

  const handleConfirmMergeClick = () => {
    if (!mergeTargetId || mergeSourceIds.length === 0) {
      showPosToast('Vui lòng chọn ít nhất 1 bàn nguồn để gộp.', 3000);
      return;
    }
    const involvedIds = new Set([mergeTargetId, ...mergeSourceIds]);
    const hasSentKitchen = invoices.some(
      (inv) => involvedIds.has(inv.id) && (inv.sentToKitchen || inv.kitchenTicketId)
    );
    if (hasSentKitchen) {
      setConfirmMergeOpen(true);
      return;
    }
    executeMergeTables();
  };

  const renumberHoldInvoices = (list) =>
    list.map((inv, idx) => ({
      ...inv,
      label: `Hóa đơn ${idx + 1}`,
    }));

  const handleAddInvoiceTab = () => {
    if (invoices.length >= 10) {
      showPosToast('Tối đa 10 hóa đơn giữ song song.', 2500);
      return;
    }
    const seq = invoices.length + 1;
    invoiceSeqRef.current = seq + 1;
    const syntheticOrders = [
      ...(Array.isArray(orders) ? orders : []),
      ...invoices.map((inv) => ({ id: inv.draftOrderCode })).filter((x) => x.id),
    ];
    const nextInv = createEmptyInvoice(seq, preset, workspace, syntheticOrders);
    setInvoices((prev) => [...prev, nextInv]);
    setActiveInvoiceId(nextInv.id);
    setEditingItemId('');
  };

  const handleCloseInvoiceTab = (invId) => {
    if (invoices.length <= 1) {
      const fresh = createEmptyInvoice(1, preset, workspace, orders);
      invoiceSeqRef.current = 2;
      setInvoices([fresh]);
      setActiveInvoiceId(fresh.id);
      if (hydratedDraftWsRef.current === draftWsKey) {
        clearPosInvoicesDraft(draftWsKey);
      }
      return;
    }
    const remaining = renumberHoldInvoices(invoices.filter((x) => x.id !== invId));
    invoiceSeqRef.current = remaining.length + 1;
    const nextActiveId =
      activeInvoiceId === invId && remaining.length > 0 ? remaining[0].id : activeInvoiceId;
    setInvoices(remaining);
    if (activeInvoiceId === invId && remaining.length > 0) {
      setActiveInvoiceId(nextActiveId);
    }
    if (hydratedDraftWsRef.current === draftWsKey) {
      if (remaining.length > 1 || remaining.some(hasInvoiceDraftContent)) {
        writePosInvoicesDraft(draftWsKey, { invoices: remaining, activeInvoiceId: nextActiveId });
      } else {
        clearPosInvoicesDraft(draftWsKey);
      }
    }
  };

  const resetActiveInvoiceAfterCheckout = () => {
    setEditingItemId('');
    setCheckoutStep('cart');
    setMobileStep('main');
    if (invoices.length > 1) {
      const remaining = renumberHoldInvoices(invoices.filter((x) => x.id !== activeInvoice.id));
      invoiceSeqRef.current = remaining.length + 1;
      if (remaining.length > 0) {
        const nextActiveId = remaining[0].id;
        setInvoices(remaining);
        setActiveInvoiceId(nextActiveId);
        if (hydratedDraftWsRef.current === draftWsKey) {
          if (remaining.length > 1 || remaining.some(hasInvoiceDraftContent)) {
            writePosInvoicesDraft(draftWsKey, { invoices: remaining, activeInvoiceId: nextActiveId });
          } else {
            clearPosInvoicesDraft(draftWsKey);
          }
        }
        return;
      }
    }
    invoiceSeqRef.current = 2;
    const fresh = createEmptyInvoice(1, preset, workspace, orders);
    fresh.id = activeInvoice.id;
    setInvoices([fresh]);
    setActiveInvoiceId(fresh.id);
    if (hydratedDraftWsRef.current === draftWsKey) {
      clearPosInvoicesDraft(draftWsKey);
    }
  };

  const applyLocalCheckoutFallback = (payload) => {
    const now = new Date();
    const todayIso = getTodayKey(now);
    const todayVn = todayIso.split('-').reverse().join('/');
    const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const cleanPreferredId = String(payload.preferredOrderId || '').trim().toUpperCase();
    const fallbackOrderId = resolveDailyOrderCode(orders, now, 'POS');
    const orderId = /^(POS|DH)-(\d{6}|\d{9,})$/.test(cleanPreferredId) ? cleanPreferredId : fallbackOrderId;
    const orderTotalAfterPoints = Math.max(0, Number(payload.totals?.total) || 0);
    const appliedTradeIn = Math.max(0, Number(payload.tradeInCredit?.valuation) || 0);
    const appliedDeposit = Math.max(
      0,
      Math.min(orderTotalAfterPoints, (Number(payload.depositApplied) || 0) + appliedTradeIn)
    );
    const netTotal = Math.max(0, orderTotalAfterPoints - appliedDeposit);
    const cleanContractMilestones = normalizeContractMilestones(payload.contractMilestones || []);
    const hasContractMilestones = cleanContractMilestones.length > 0;
    const paidFromMilestones = hasContractMilestones
      ? cleanContractMilestones
          .filter((m) => m.status === 'paid')
          .reduce((s, m) => s + (Number(m.amount) || 0), 0)
      : 0;
    const resolvedDebt = hasContractMilestones
      ? Math.max(0, orderTotalAfterPoints - Math.min(orderTotalAfterPoints, paidFromMilestones + appliedDeposit))
      : payload.paymentMethod === 'debt'
      ? Math.max(0, Number(payload.debtAmount) > 0 ? Math.min(netTotal, Number(payload.debtAmount)) : netTotal)
      : Math.max(0, Number(payload.debtAmount) || 0);
    const resolvedCod =
      payload.paymentMethod === 'cod'
        ? Math.max(0, Number(payload.codAmount) > 0 ? Number(payload.codAmount) : netTotal)
        : Math.max(0, Number(payload.codAmount) || 0);
    const paidPortion = hasContractMilestones
      ? Math.max(0, Math.min(netTotal, paidFromMilestones))
      : payload.paymentMethod === 'debt'
      ? Math.max(0, netTotal - resolvedDebt)
      : payload.paymentMethod === 'cod'
      ? Math.max(0, netTotal - resolvedCod)
      : netTotal;

    const byId = Object.fromEntries((products || []).map((p) => [p.id, p]));
    const cleanPhone = String(payload.customerPhone || '').trim();
    const cleanPhoneKey = normalizePhoneKey(cleanPhone);
    const existingPartner =
      (payload.customerId && customerPartners.find((p) => p.id === payload.customerId)) ||
      customerPartners.find(
        (p) =>
          (cleanPhoneKey && normalizePhoneKey(p.phone) === cleanPhoneKey) ||
          (payload.customerName && String(p.name || '').trim().toLowerCase() === payload.customerName.trim().toLowerCase())
      ) ||
      null;
    const existingPackages = Array.isArray(existingPartner?.sessionPackages)
      ? existingPartner.sessionPackages
      : [];
    const { nextPackages, events: sessionPackageSummary } = applySessionCheckoutToPackages(
      existingPackages,
      {
        cartItems: payload.cartItems,
        orderId,
        productsMap: byId,
        todayIso,
        strictRedeem: true,
      }
    );
    const hasGrantedPackage = sessionPackageSummary.some((ev) => ev.action === 'grant');
    let resolvedCustomerId = String(existingPartner?.id || payload.customerId || '').trim();
    if (!resolvedCustomerId && (hasGrantedPackage || cleanPhone)) {
      resolvedCustomerId = `CUS-${Date.now().toString().slice(-6)}`;
    }

    const earnedPts = Math.max(0, Number(payload.pointsEarned) || 0);
    const redeemedPts = Math.max(0, Number(payload.pointsRedeemed) || 0);
    const prevPoints = Math.max(0, Number(existingPartner?.loyaltyPoints) || 0);
    const loyaltyBalanceAfter =
      existingPartner || resolvedCustomerId
        ? Math.max(0, prevPoints - redeemedPts + earnedPts)
        : 0;

    const cleanTicketStatus = ['received', 'processing', 'ready', 'returned'].includes(
      String(payload.ticketStatus || '').trim()
    )
      ? String(payload.ticketStatus).trim()
      : '';
    const cleanReturnDate = String(payload.returnDate || '').trim().slice(0, 20);
    const cleanReturnTime = String(payload.returnTime || '').trim().slice(0, 10);
    const cleanConditionNotes = String(payload.conditionNotes || '').trim().slice(0, 500);

    const workingLots = {};
    const workingVariants = {};
    const workingSerials = {};
    const lotsTouched = new Set();
    const variantsTouched = new Set();
    const serialsTouched = new Set();
    const itemLotAllocations = payload.cartItems.map(() => []);
    const itemSerialAllocations = payload.cartItems.map(() => ({
      selectedSerials: [],
      warrantyMonths: 0,
      warrantyExpiresAt: '',
    }));
    const isRentalOrderTicket = Boolean(
      cleanTicketStatus &&
        cleanTicketStatus !== 'returned' &&
        isRentalStudioIndustry(preset)
    );

    const shouldBlockExpiredLocal = Boolean(payload.blockExpiredLots ?? blockExpiredLotsFlag);

    payload.cartItems.forEach((it, idx) => {
      const targetId = it?.id;
      const pData = targetId ? byId[targetId] : null;
      if (!pData) return;
      const itemQty = resolveCartItemEffectiveQty(it);
      if (itemQty <= 0) return;

      const hasRecipe = Array.isArray(pData.recipe) && pData.recipe.length > 0;
      if (!hasRecipe) {
        if (it.variantId || it.variantName) {
          const curVariants =
            workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
          if (curVariants.length > 0) {
            workingVariants[targetId] = deductVariantStock(
              curVariants,
              it.variantId || it.variantName,
              itemQty
            );
            variantsTouched.add(targetId);
          }
        }
        if (pData.trackExpiry || (Array.isArray(pData.lots) && pData.lots.length > 0)) {
          const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
          if (curLots.length > 0) {
            const { nextLots, lotAllocations, remainingUncovered } = deductLotsFefo(curLots, itemQty, {
              blockExpired: shouldBlockExpiredLocal,
              todayIso,
            });
            if (
              shouldBlockExpiredLocal &&
              remainingUncovered > 0 &&
              curLots.some(
                (l) =>
                  l &&
                  l.active !== false &&
                  l.status !== 'cancelled' &&
                  Number(l.qty) > 0 &&
                  l.expiryDate &&
                  String(l.expiryDate) < todayIso
              )
            ) {
              throw new Error('LOT_EXPIRED_BLOCKED');
            }
            workingLots[targetId] = nextLots;
            lotsTouched.add(targetId);
            itemLotAllocations[idx] = lotAllocations;
          }
        }
        const curSerials =
          workingSerials[targetId] ?? (Array.isArray(pData.serials) ? pData.serials : []);
        const explicitCodes = Array.isArray(it.selectedSerialIds)
          ? it.selectedSerialIds.filter(Boolean)
          : Array.isArray(it.selectedSerials)
          ? it.selectedSerials.filter(Boolean)
          : [];
        const warrantyM = Math.max(
          0,
          Math.floor(Number(it.warrantyMonths ?? pData.warrantyMonths) || 0)
        );
        if (curSerials.length > 0 && (explicitCodes.length > 0 || pData.trackSerial)) {
          const selector = explicitCodes.length > 0 ? explicitCodes : Math.floor(itemQty);
          const allocRes = allocateSerials(curSerials, selector, {
            status: isRentalOrderTicket ? 'rented' : 'sold',
            orderId,
            soldAtIso: todayIso,
            warrantyMonths: warrantyM,
            customerPhone: cleanPhone,
            customerName: payload.customerName || '',
            strict: explicitCodes.length > 0,
          });
          workingSerials[targetId] = allocRes.nextSerials;
          serialsTouched.add(targetId);
          itemSerialAllocations[idx] = {
            selectedSerials: allocRes.allocatedSerials.map((s) => s.code),
            warrantyMonths: warrantyM,
            warrantyExpiresAt:
              allocRes.warrantyExpiresAt || computeWarrantyExpiresIso(todayIso, warrantyM),
          };
        } else if (warrantyM > 0) {
          itemSerialAllocations[idx] = {
            selectedSerials: explicitCodes,
            warrantyMonths: warrantyM,
            warrantyExpiresAt: computeWarrantyExpiresIso(todayIso, warrantyM),
          };
        }
      }
    });

    const cleanProgressStage = String(payload.progressStage || '').trim();
    const cleanGiftCardNote = String(payload.giftCardNote || '').trim().slice(0, 1000);
    const cleanOrderSampleImage = sanitizeSampleImageUrl(
      payload.sampleImageUrl || '',
      MAX_SAMPLE_IMAGE_CHARS
    );

    const localOrder = {
      id: orderId,
      isDemo: false,
      orderMode: payload.orderMode,
      items: payload.cartItems.map((it, idx) => {
        const allocs = itemLotAllocations[idx];
        const serAlloc = itemSerialAllocations[idx] || {};
        const itemImg = sanitizeSampleImageUrl(it.sampleImageUrl || '', MAX_SAMPLE_IMAGE_CHARS);
        const itemGiftNote = String(it.giftCardNote || '').trim().slice(0, 500);
        return {
          id: it.id,
          productId: it.id,
          name: it.name,
          price: it.price,
          qty: it.qty,
          note: it.note || '',
          itemDiscount: Number(it.itemDiscount) || 0,
          ...(it.weightGram !== undefined ? { weightGram: Math.max(0, Number(it.weightGram) || 0) } : {}),
          ...(it.variantId ? { variantId: String(it.variantId) } : {}),
          ...(it.variantName ? { variantName: String(it.variantName) } : {}),
          ...(it.size ? { size: String(it.size) } : {}),
          ...(it.color ? { color: String(it.color) } : {}),
          ...(Array.isArray(allocs) && allocs.length > 0 ? { lotAllocations: allocs } : {}),
          ...(Array.isArray(serAlloc.selectedSerials) && serAlloc.selectedSerials.length > 0
            ? { selectedSerials: serAlloc.selectedSerials }
            : {}),
          ...(serAlloc.warrantyMonths > 0
            ? {
                warrantyMonths: serAlloc.warrantyMonths,
                warrantyExpiresAt: serAlloc.warrantyExpiresAt || '',
              }
            : {}),
          ...(itemImg ? { sampleImageUrl: itemImg } : {}),
          ...(itemGiftNote ? { giftCardNote: itemGiftNote } : {}),
          ...(Number(it.laundryWeightKg) > 0 ? { laundryWeightKg: Math.round(Number(it.laundryWeightKg) * 100) / 100 } : {}),
          ...(Number(it.goldWeightChi) > 0 ? { goldWeightChi: Math.round(Number(it.goldWeightChi) * 1000) / 1000 } : {}),
          ...(it.goldPurity ? { goldPurity: String(it.goldPurity).trim().slice(0, 16) } : {}),
          ...(Number(it.craftFee) > 0 ? { craftFee: Math.round(Number(it.craftFee) || 0) } : {}),
          ...(Number(it.unitConversionFactor) > 0 && Number(it.unitConversionFactor) !== 1
            ? { unitConversionFactor: Math.round(Number(it.unitConversionFactor) * 10000) / 10000 }
            : {}),
          ...(Number(it.weightNetQty) > 0
            ? { weightNetQty: Math.round(Number(it.weightNetQty) * 10000) / 10000 }
            : {}),
          ...(it.unitLabel ? { unitLabel: String(it.unitLabel).trim() } : {}),
          ...(it.metaNote ? { metaNote: String(it.metaNote).trim().slice(0, 300) } : {}),
          ...(it.dosageNote ? { dosageNote: String(it.dosageNote).trim().slice(0, 300) } : {}),
          ...(sanitizeFnbModifiersForStorage(it.fnbModifiers)
            ? { fnbModifiers: sanitizeFnbModifiersForStorage(it.fnbModifiers) }
            : {}),
          ...(it.addedAtStr ? { addedAtStr: String(it.addedAtStr).trim().slice(0, 16) } : {}),
          ...(Number(it.roundNumber) >= 1 ? { roundNumber: Math.floor(Number(it.roundNumber)) } : {}),
          ...(it.isSessionRedeem ? { isSessionRedeem: true } : {}),
          ...(it.sessionPackageId ? { sessionPackageId: String(it.sessionPackageId) } : {}),
        };
      }),
      ...(payload.tradeInCredit ? { tradeInCredit: payload.tradeInCredit } : {}),
      ...(payload.restaurantExtras ? { restaurantExtras: payload.restaurantExtras } : {}),
      subtotal: payload.totals.subtotal,
      discount: payload.totals.discount,
      surcharge: Number(payload.totals.surcharge) || 0,
      platformFee: Number(payload.platformFee) || 0,
      ...(Number(payload.platformCommissionPct) > 0
        ? { platformCommissionPct: Math.max(0, Math.min(100, Number(payload.platformCommissionPct))) }
        : {}),
      ...(payload.netRevenue !== undefined && payload.netRevenue !== null && payload.netRevenue !== ''
        ? { netRevenue: Math.max(0, Math.round(Number(payload.netRevenue) || 0)) }
        : {}),
      ...(payload.priceBookId ? { priceBookId: String(payload.priceBookId).trim() } : {}),
      ...(payload.priceBookName ? { priceBookName: String(payload.priceBookName).trim() } : {}),
      total: orderTotalAfterPoints,
      paymentMethod: payload.paymentMethod,
      status: resolvedDebt > 0 ? 'unpaid' : 'paid',
      debtAmount: resolvedDebt,
      codAmount: resolvedCod,
      paidAmount: paidPortion,
      depositApplied: Number(payload.depositApplied) || 0,
      bookingId: payload.bookingId || '',
      pointsEarned: earnedPts,
      pointsRedeemed: redeemedPts,
      pointsDiscountAmount: Math.max(0, Number(payload.pointsDiscountAmount) || 0),
      ...(existingPartner || resolvedCustomerId || earnedPts > 0 || redeemedPts > 0
        ? { loyaltyBalanceAfter }
        : {}),
      customerGroupId: payload.customerGroupId || '',
      customerGroupDiscount: Number(payload.customerGroupDiscount) || 0,
      splitCashAmount: payload.splitCashAmount || 0,
      splitQrAmount: payload.splitQrAmount || 0,
      channel: payload.channel || '',
      carrier: payload.carrier || '',
      trackingCode: payload.trackingCode || '',
      platformOrderId: payload.platformOrderId || '',
      shippingProvince: payload.shippingProvince || '',
      shippingWard: payload.shippingWard || '',
      shippingAddressDetail: payload.shippingAddressDetail || '',
      shippingAddress: payload.shippingAddress || '',
      shippingStatus: payload.shippingStatus,
      expectedCodDate: payload.expectedCodDate || '',
      weightGram: Math.max(0, Number(payload.weightGram) || 0),
      ...(Number(payload.lengthCm) > 0 ? { lengthCm: Math.round(Number(payload.lengthCm)) } : {}),
      ...(Number(payload.widthCm) > 0 ? { widthCm: Math.round(Number(payload.widthCm)) } : {}),
      ...(Number(payload.heightCm) > 0 ? { heightCm: Math.round(Number(payload.heightCm)) } : {}),
      ...(payload.tableName ? { tableName: String(payload.tableName).trim() } : {}),
      ...(payload.serviceMode ? { serviceMode: String(payload.serviceMode).trim() } : {}),
      ...(payload.pagerNumber ? { pagerNumber: String(payload.pagerNumber).trim().slice(0, 16) } : {}),
      ...(payload.terminalId ? { terminalId: String(payload.terminalId).trim().slice(0, 16) } : {}),
      ...(payload.branchCode ? { branchCode: String(payload.branchCode).trim() } : {}),
      ...(payload.ktvId ? { ktvId: String(payload.ktvId).trim() } : {}),
      ...(payload.ktvName ? { ktvName: String(payload.ktvName).trim() } : {}),
      codStatus: resolvedCod > 0 ? 'pending' : 'none',
      stockRestored: false,
      note: payload.orderNote || '',
      customerId: resolvedCustomerId,
      customerName: payload.customerName || '',
      customerPhone: payload.customerPhone || '',
      ...(sessionPackageSummary.length > 0 ? { sessionPackageSummary } : {}),
      ...(cleanTicketStatus ? { ticketStatus: cleanTicketStatus } : {}),
      ...(cleanReturnDate ? { returnDate: cleanReturnDate } : {}),
      ...(cleanReturnTime ? { returnTime: cleanReturnTime } : {}),
      ...(cleanConditionNotes ? { conditionNotes: cleanConditionNotes } : {}),
      ...(cleanContractMilestones.length > 0
        ? {
            contractMilestones: cleanContractMilestones,
            progressStage: cleanProgressStage || 'deposit',
          }
        : cleanProgressStage
        ? { progressStage: cleanProgressStage }
        : {}),
      ...(cleanGiftCardNote ? { giftCardNote: cleanGiftCardNote } : {}),
      ...(cleanOrderSampleImage ? { sampleImageUrl: cleanOrderSampleImage } : {}),
      ...(payload.autoQrRef ? { qrBankRef: String(payload.autoQrRef).trim().slice(0, 128) } : {}),
      ...(payload.vietqrStatus ? { vietqrStatus: String(payload.vietqrStatus).trim().slice(0, 32) } : {}),
      ...(payload.utilityMeterReading ? { utilityMeterReading: payload.utilityMeterReading } : {}),
      ...(payload.vehiclePlate ? { vehiclePlate: String(payload.vehiclePlate).trim().toUpperCase() } : {}),
      ...(payload.vehicleModel ? { vehicleModel: String(payload.vehicleModel).trim() } : {}),
      ...(Number(payload.vehicleOdoKm) > 0 ? { vehicleOdoKm: Math.round(Number(payload.vehicleOdoKm)) } : {}),
      ...(Number(payload.laundryWeightKg) > 0 ? { laundryWeightKg: Math.round(Number(payload.laundryWeightKg) * 100) / 100 } : {}),
      shiftId: payload.shiftId || '',
      branchId: payload.branchId || '',
      cashierId: payload.cashierId || '',
      cashierName: payload.cashierName || '',
      date: todayIso,
      dateStr: todayVn,
      timeStr: timeHm,
      createdAt: now.toISOString(),
    };

    const soldQtyByProductId = {};
    (payload.cartItems || []).forEach((it) => {
      if (!it || it.isSessionRedeem || !it.id) return;
      const q = Math.max(0, Number(it.qty) || 0);
      if (q > 0) soldQtyByProductId[it.id] = (soldQtyByProductId[it.id] || 0) + q;
    });

    const buildLocalDailyCapPatch = (target, soldQty) => {
      const q = Math.max(0, Number(soldQty) || 0);
      if (!target || q <= 0) return null;
      const prevSold =
        target.dailySoldDate === todayIso ? Math.max(0, Number(target.dailySoldCount) || 0) : 0;
      const nextSold = Math.round((prevSold + q) * 10000) / 10000;
      const dailyCap = Math.max(0, Math.floor(Number(target.dailyCap) || 0));
      const capReached = dailyCap > 0 && nextSold >= dailyCap;
      const wasCapLockedEarlier = Boolean(
        target.dailyCapLockedDate && target.dailyCapLockedDate !== todayIso
      );
      return {
        dailySoldCount: nextSold,
        dailySoldDate: todayIso,
        ...(capReached
          ? {
              isOutOfStock: true,
              availabilityStatus: 'out_of_stock',
              dailyCapLockedDate: todayIso,
            }
          : wasCapLockedEarlier
          ? {
              isOutOfStock: false,
              availabilityStatus: 'available',
              dailyCapLockedDate: '',
            }
          : {}),
      };
    };

    const patchedDailyCapIds = new Set();
    const deductions = computeStockDeductions(payload.cartItems, byId);
    Object.entries(deductions).forEach(([targetId, deductQty]) => {
      const target = byId[targetId];
      if (target && typeof onLocalProductPatch === 'function') {
        if (
          !lotsTouched.has(targetId) &&
          (target.trackExpiry || (Array.isArray(target.lots) && target.lots.length > 0)) &&
          deductQty > 0
        ) {
          const { nextLots, remainingUncovered } = deductLotsFefo(target.lots || [], deductQty, {
            blockExpired: shouldBlockExpiredLocal,
            todayIso,
          });
          if (
            shouldBlockExpiredLocal &&
            remainingUncovered > 0 &&
            (target.lots || []).some(
              (l) =>
                l &&
                l.active !== false &&
                l.status !== 'cancelled' &&
                Number(l.qty) > 0 &&
                l.expiryDate &&
                String(l.expiryDate) < todayIso
            )
          ) {
            throw new Error('LOT_EXPIRED_BLOCKED');
          }
          workingLots[targetId] = nextLots;
          lotsTouched.add(targetId);
        }
        const nextVariants = variantsTouched.has(targetId) ? workingVariants[targetId] : target.variants;
        const hasVariantStocks =
          variantsTouched.has(targetId) &&
          Array.isArray(nextVariants) &&
          nextVariants.some(
            (v) =>
              v &&
              v.active !== false &&
              v.status !== 'cancelled' &&
              v.stock !== undefined &&
              v.stock !== null &&
              v.stock !== ''
          );
        const nextStock = hasVariantStocks
          ? sumVariantStocks(nextVariants)
          : Math.max(0, Math.round((Number(target.stock || 0) - deductQty) * 10000) / 10000);
        const capPatch = soldQtyByProductId[targetId]
          ? buildLocalDailyCapPatch(target, soldQtyByProductId[targetId])
          : null;
        if (capPatch) patchedDailyCapIds.add(targetId);
        onLocalProductPatch(targetId, {
          stock: nextStock,
          ...(capPatch || {}),
          ...(variantsTouched.has(targetId) ? { variants: nextVariants } : {}),
          ...(lotsTouched.has(targetId) ? { lots: workingLots[targetId] } : {}),
          ...(serialsTouched.has(targetId) ? { serials: workingSerials[targetId] } : {}),
        });
      }
    });
    Object.entries(soldQtyByProductId).forEach(([prodId, soldQty]) => {
      if (patchedDailyCapIds.has(prodId)) return;
      const target = byId[prodId];
      if (target && typeof onLocalProductPatch === 'function') {
        const capPatch = buildLocalDailyCapPatch(target, soldQty);
        if (capPatch) onLocalProductPatch(prodId, capPatch);
      }
    });

    if (existingPartner) {
      const nextUtilList = payload.utilityMeterReading
        ? [
            {
              ...payload.utilityMeterReading,
              id: payload.utilityMeterReading.id || `UTR-${Date.now().toString().slice(-6)}`,
              orderId,
              dateStr: todayVn,
            },
            ...(Array.isArray(existingPartner.utilityMeterReadings) ? existingPartner.utilityMeterReadings : []),
          ].slice(0, 36)
        : null;
      const cleanVehPlate = String(payload.vehiclePlate || '').trim().toUpperCase();
      let nextVehList = null;
      if (cleanVehPlate) {
        const curVehs = normalizeCustomerVehicles(existingPartner.vehicles || []);
        const hitIdx = curVehs.findIndex((v) => v.plate === cleanVehPlate);
        const odoVal = Math.max(0, Math.round(Number(payload.vehicleOdoKm) || 0));
        if (hitIdx >= 0) {
          nextVehList = curVehs.map((v, idx) =>
            idx === hitIdx ? { ...v, ...(odoVal > 0 ? { currentOdoKm: odoVal } : {}) } : v
          );
        } else {
          nextVehList = [
            {
              id: `VEH-${Date.now().toString().slice(-6)}`,
              plate: cleanVehPlate,
              model: String(payload.vehicleModel || '').trim(),
              currentOdoKm: odoVal,
              nextServiceOdoKm: 0,
              nextServiceDate: '',
              note: '',
            },
            ...curVehs,
          ].slice(0, 20);
        }
      }
      if (
        sessionPackageSummary.length > 0 ||
        resolvedDebt > 0 ||
        earnedPts !== 0 ||
        redeemedPts !== 0 ||
        orderTotalAfterPoints > 0 ||
        nextUtilList ||
        nextVehList
      ) {
        onLocalPartnerSync?.({
          ...existingPartner,
          totalSpent: Math.max(0, Number(existingPartner.totalSpent || 0) + orderTotalAfterPoints),
          ...(resolvedDebt > 0 ? { debtBalance: Math.max(0, Number(existingPartner.debtBalance || 0) + resolvedDebt) } : {}),
          loyaltyPoints: loyaltyBalanceAfter,
          ...(sessionPackageSummary.length > 0 ? { sessionPackages: nextPackages } : {}),
          ...(nextUtilList ? { utilityMeterReadings: nextUtilList } : {}),
          ...(nextVehList ? { vehicles: nextVehList } : {}),
          lastOrderId: orderId,
          updatedAtStr: todayVn,
        });
      }
    } else if ((hasGrantedPackage || cleanPhone) && resolvedCustomerId) {
      const cleanVehPlate = String(payload.vehiclePlate || '').trim().toUpperCase();
      const newUtilEntry = payload.utilityMeterReading
        ? {
            ...payload.utilityMeterReading,
            id: payload.utilityMeterReading.id || `UTR-${Date.now().toString().slice(-6)}`,
            orderId,
            dateStr: todayVn,
          }
        : null;
      onLocalPartnerSync?.({
        id: resolvedCustomerId,
        isDemo: false,
        kind: 'customer',
        name: String(payload.customerName || (cleanPhone ? `Khách ${cleanPhone}` : 'Khách hàng')).trim().slice(0, 300),
        phone: cleanPhone.slice(0, 30),
        totalSpent: orderTotalAfterPoints,
        debtBalance: resolvedDebt,
        loyaltyPoints: loyaltyBalanceAfter,
        ...(nextPackages.length > 0 ? { sessionPackages: nextPackages } : {}),
        ...(newUtilEntry ? { utilityMeterReadings: [newUtilEntry] } : {}),
        ...(cleanVehPlate
          ? {
              vehicles: [
                {
                  id: `VEH-${Date.now().toString().slice(-6)}`,
                  plate: cleanVehPlate,
                  model: String(payload.vehicleModel || '').trim(),
                  currentOdoKm: Math.max(0, Math.round(Number(payload.vehicleOdoKm) || 0)),
                  nextServiceOdoKm: 0,
                  nextServiceDate: '',
                  note: '',
                },
              ],
            }
          : {}),
        lastOrderId: orderId,
        createdAtStr: todayVn,
        updatedAtStr: todayVn,
      });
    }

    if (resolvedDebt > 0 && typeof onLocalCashbookAdd === 'function') {
      onLocalCashbookAdd({
        id: `DEB-${Date.now().toString().slice(-6)}`,
        isDemo: false,
        type: 'debt',
        debtType: 'customer',
        title: `Ghi nợ đơn ${orderId}`,
        partnerId: resolvedCustomerId,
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
        isDemo: false,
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
        partnerId: resolvedCustomerId,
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
    payload.onResult?.({
      orderId,
      customerId: resolvedCustomerId,
      loyaltyBalanceAfter,
      sessionPackageSummary,
    });
    return orderId;
  };

  const executeCheckout = async (rawOpts = {}) => {
    const opts =
      rawOpts &&
      typeof rawOpts === 'object' &&
      !('nativeEvent' in rawOpts) &&
      typeof rawOpts.preventDefault !== 'function'
        ? rawOpts
        : {};
    const preferredOrderId =
      typeof opts.preferredOrderId === 'string' ? opts.preferredOrderId.trim() : '';
    const autoQrRef = typeof opts.autoQrRef === 'string' ? opts.autoQrRef.trim() : '';
    const triggerAutoPrint = Boolean(opts.triggerAutoPrint);
    if (!cart.length || saving || savingRef.current) return;
    const mustOpenShiftFirst = workspace?.requireOpenShiftBeforePos ?? (roleMode === 'staff');
    if (!activeShift && mustOpenShiftFirst) {
      showPosToast('Vui lòng mở ca làm việc trước khi thanh toán đơn hàng.', 4500);
      setShiftDrawerOpen(true);
      return;
    }
    const todayIso = getTodayKey(new Date());
    if (isDateLocked(todayIso, securityConfig)) {
      const lockDmy = securityConfig?.lockBeforeDate
        ? securityConfig.lockBeforeDate.split('-').reverse().join('/')
        : '';
      showPosToast(`Kỳ dữ liệu trước ngày ${lockDmy} đã được khóa sổ kế toán.`, 4500);
      return;
    }
    if (utilityMeterEnabled && !utilityMeterComputed.valid) {
      showPosToast(
        utilityMeterComputed.error || 'Chỉ số Điện – Nước mới phải lớn hơn hoặc bằng chỉ số cũ.',
        4500
      );
      return;
    }
    const isDelivery = posMode === 'delivery';
    const finalPaymentMethod = isDelivery ? effectiveDeliveryPayMethod : paymentMethod;

    if (finalPaymentMethod === 'debt' && !customerName.trim() && !customerPhone.trim()) {
      showPosToast('Vui lòng nhập Tên hoặc SĐT khách hàng để lưu sổ Ghi nợ.', 4500);
      return;
    }
    const hasSessionCartItem = cart.some(
      (it) => it && (it.isSessionRedeem || resolveProductSessionCount(it) >= 2)
    );
    if (hasSessionCartItem && !customerName.trim() && !customerPhone.trim()) {
      showPosToast('Vui lòng chọn hoặc nhập Tên / SĐT khách hàng để lưu Thẻ liệu trình / Gói buổi.', 4500);
      return;
    }
    if (isDelivery) {
      const phoneDigits = customerPhone.replace(/\D/g, '');
      if (!/^0?\d{9,10}$/.test(phoneDigits)) {
        showPosToast('Vui lòng nhập Số điện thoại người nhận hợp lệ (9–11 chữ số) cho đơn giao hàng.', 4500);
        return;
      }
      const hasStructuredAddr = Boolean(
        String(shippingProvince || '').trim() &&
          String(shippingWard || '').trim() &&
          String(shippingAddressDetail || '').trim()
      );
      const hasLegacyAddr = Boolean(
        String(shippingAddress || '').trim() && !String(shippingProvince || '').trim()
      );
      if (!hasStructuredAddr && !hasLegacyAddr) {
        showPosToast('Vui lòng chọn Tỉnh/Thành, Phường/Xã và nhập địa chỉ chi tiết cho đơn giao hàng.', 4500);
        return;
      }
    }

    const ordersCount = usage?.ordersCount || 0;
    const weeklyOrdersCount = usage?.weekKey === getWeekKey() ? (usage?.weeklyOrdersCount || 0) : 0;
    if (!canCreateOrder(ordersCount, limits, weeklyOrdersCount)) {
      if (user?.uid) await trackQuotaHitTelemetry(user.uid);
      const hitWeekly = limits?.weeklyOrders && limits.weeklyOrders !== -1 && weeklyOrdersCount >= limits.weeklyOrders;
      showPosToast(
        hitWeekly
          ? `Bạn đã đạt hạn mức ${limits.weeklyOrders} đơn/tuần của gói hiện tại. Vui lòng nâng cấp gói để tiếp tục bán hàng.`
          : 'Bạn đã dùng hết hạn mức đơn hàng tháng này. Vui lòng nâng cấp gói để tiếp tục bán hàng.',
        5000
      );
      return;
    }

    const effectiveQrRef = qrBankRef.trim() || autoQrRef;
    const rawTableName = posMode === 'table' ? String(activeInvoice.tableName || '').trim() : '';
    const isTakeawayFnb = Boolean(posMode === 'standard' && (isTableKdsActive || showPagerInput));
    let resolvedPagerNumber = String(pagerNumber || '').trim().replace(/^#/, '').slice(0, 16);
    if (isTakeawayFnb && !resolvedPagerNumber) {
      resolvedPagerNumber = getNextDailyPagerNumber(orders, kitchenTickets, todayIso);
    }
    const cleanTableName =
      isTakeawayFnb && resolvedPagerNumber && (!rawTableName || /^mang\s*về$/i.test(rawTableName))
        ? `Mang về (#${resolvedPagerNumber})`
        : rawTableName;
    const cleanKtvId = String(ktvId || '').trim();
    const cleanKtvName = String(ktvName || '').trim();
    const resolvedLengthCm = isDelivery ? Math.max(0, Math.round(Number(lengthCm) || 0)) : 0;
    const resolvedWidthCm = isDelivery ? Math.max(0, Math.round(Number(widthCm) || 0)) : 0;
    const resolvedHeightCm = isDelivery ? Math.max(0, Math.round(Number(heightCm) || 0)) : 0;
    const combinedNote = [
      orderNote.trim(),
      cleanKtvName && !orderNote.includes(cleanKtvName) ? `KTV: ${cleanKtvName}` : '',
      discountReason.trim() ? `Lý do giảm: ${discountReason.trim()}` : '',
      tradeInCreditVal > 0
        ? `Thu cũ: ${tradeInCredit?.model || 'Máy cũ'}${tradeInCredit?.imei ? ` (${tradeInCredit.imei})` : ''} -${formatVnd(tradeInCreditVal)}`
        : '',
      (finalPaymentMethod === 'vietqr' || finalPaymentMethod === 'split') && effectiveQrRef
        ? `Mã CK: ${effectiveQrRef}`
        : '',
    ]
      .filter(Boolean)
      .join(' • ');

    savingRef.current = true;
    setSaving(true);
    showPosToast('', 0);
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
      const resolvedAddrParts = isDelivery
        ? {
            shippingProvince: String(shippingProvince || '').trim(),
            shippingWard: String(shippingWard || '').trim(),
            shippingAddressDetail: String(shippingAddressDetail || '').trim(),
          }
        : { shippingProvince: '', shippingWard: '', shippingAddressDetail: '' };
      const resolvedAddress = isDelivery
        ? composeFullAddress(shippingAddressDetail, shippingWard, shippingProvince) || shippingAddress.trim()
        : '';
      const activePbChannel = String(activePriceBook?.channel || '').trim();
      const resolvedChannel = isDelivery
        ? channel
        : activePbChannel || (preset?.enableChannel ? channel : '') || (isTakeawayFnb ? 'Mang về' : '');
      const resolvedCodAmount = isDelivery ? effectiveCodAmount : 0;

      const cleanPhoneKey = normalizePhoneKey(customerPhone);
      const matchedPartner =
        (customerId && customerPartners.find((p) => p.id === customerId)) ||
        customerPartners.find(
          (p) =>
            (cleanPhoneKey && normalizePhoneKey(p.phone) === cleanPhoneKey) ||
            (customerName.trim() && String(p.name || '').trim().toLowerCase() === customerName.trim().toLowerCase())
        );

      const hasTicketData = Boolean(
        preset?.enableTicketFlow ||
          ticketEnabled ||
          String(returnDate || '').trim() ||
          String(returnTime || '').trim() ||
          String(conditionNotes || '').trim()
      );

      let checkoutOutcome = {
        orderId: '',
        customerId: matchedPartner?.id || customerId || '',
        loyaltyBalanceAfter: undefined,
        sessionPackageSummary: [],
      };

      const netOrderTotalAfterPoints = Math.max(
        0,
        (Number(totals.total) || 0) - (Number(loyaltySummary.pointsDiscountAmount) || 0)
      );

      const resolvedCommissionPct = (() => {
        const explicitPct = Number(activePriceBook?.commissionPercent ?? activePriceBook?.commissionPct);
        if (Number.isFinite(explicitPct) && explicitPct > 0) return Math.min(100, explicitPct);
        const hit = Object.entries(FNB_DELIVERY_APP_COMMISSIONS).find(
          ([k]) => k.toLowerCase() === String(resolvedChannel || '').trim().toLowerCase()
        );
        return hit ? hit[1] : 0;
      })();
      const appCommission =
        resolvedCommissionPct > 0
          ? computeFoodAppCommission(netOrderTotalAfterPoints, resolvedCommissionPct)
          : null;
      const manualPlatformFee = Number(parseDigits(platformFee)) || 0;
      const resolvedPlatformFee = manualPlatformFee > 0 ? manualPlatformFee : appCommission?.platformFee || 0;
      const resolvedNetRevenue = appCommission
        ? Math.max(0, netOrderTotalAfterPoints - resolvedPlatformFee)
        : undefined;

      const hasContractData = Boolean(contractEnabled && contractMilestones.length > 0);
      const cleanOrderSample = sanitizeSampleImageUrl(sampleImageUrl, MAX_SAMPLE_IMAGE_CHARS);
      const cleanOrderGiftNote = String(giftCardNote || '').trim().slice(0, 1000);
      const totalLaundryKg = cart.reduce(
        (sumKg, it) =>
          sumKg +
          (preset?.id === 'laundry_cleaning' || Number(it.laundryWeightKg) > 0
            ? Math.max(0, Number(it.laundryWeightKg ?? it.qty) || 0)
            : 0),
        0
      );
      const roundedLaundryKg = Math.round(totalLaundryKg * 100) / 100;
      const validUtilityPayload =
        utilityMeterEnabled && utilityMeterComputed.valid && utilityMeterComputed.totalAmount > 0
          ? {
              ...utilityMeterComputed,
              id: `UTR-${Date.now().toString().slice(-6)}`,
            }
          : null;

      const txPayload = {
        user,
        wsId,
        cartItems: cart.map((it) => ({
          ...it,
          ...(Number(it.unitConversionFactor) > 0 && Number(it.unitConversionFactor) !== 1
            ? { unitConversionFactor: Math.round(Number(it.unitConversionFactor) * 10000) / 10000 }
            : {}),
          ...(Number(it.weightNetQty) > 0
            ? { weightNetQty: Math.round(Number(it.weightNetQty) * 10000) / 10000 }
            : {}),
          ...(it.unitLabel ? { unitLabel: String(it.unitLabel).trim() } : {}),
          ...(it.metaNote ? { metaNote: String(it.metaNote).trim().slice(0, 300) } : {}),
          ...(it.dosageNote ? { dosageNote: String(it.dosageNote).trim().slice(0, 300) } : {}),
          ...(it.fnbModifiers ? { fnbModifiers: it.fnbModifiers } : {}),
          ...(preset?.id === 'laundry_cleaning' && Number(it.qty) > 0
            ? { laundryWeightKg: Math.round(Number(it.qty) * 100) / 100 }
            : {}),
          ...(it.sampleImageUrl
            ? { sampleImageUrl: sanitizeSampleImageUrl(it.sampleImageUrl, MAX_SAMPLE_IMAGE_CHARS) }
            : {}),
        })),
        totals: {
          ...totals,
          discount: totals.discount + loyaltySummary.pointsDiscountAmount,
          total: netOrderTotalAfterPoints,
        },
        blockExpiredLots: blockExpiredLotsFlag,
        ...(tradeInCredit ? { tradeInCredit } : {}),
        ...(restaurantExtras ? { restaurantExtras } : {}),
        paymentMethod: finalPaymentMethod,
        limits,
        orderNote: combinedNote,
        customerId: matchedPartner?.id || customerId || '',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shiftId: activeShift?.id || '',
        branchId: branchId || '',
        branchCode: resolvedBranchCode,
        terminalId: posTerminalId,
        serviceMode: isTakeawayFnb ? 'takeaway' : resolvedServiceMode,
        ...(resolvedPagerNumber ? { pagerNumber: resolvedPagerNumber } : {}),
        cashierId: user?.uid || '',
        cashierName: user?.displayName || activeShift?.staffName || 'Thu ngân',
        orderMode: posMode,
        isDeliveryMode: isDelivery,
        codAmount: resolvedCodAmount,
        debtAmount: finalPaymentMethod === 'debt' ? amountDue : 0,
        splitCashAmount: finalPaymentMethod === 'split' ? splitCashNum : 0,
        splitQrAmount: finalPaymentMethod === 'split' ? splitQrAmount : 0,
        channel: resolvedChannel,
        carrier: resolvedCarrier,
        trackingCode: resolvedTracking,
        platformOrderId: isDelivery ? platformOrderId.trim() : '',
        shippingProvince: resolvedAddrParts.shippingProvince,
        shippingWard: resolvedAddrParts.shippingWard,
        shippingAddressDetail: resolvedAddrParts.shippingAddressDetail,
        shippingAddress: resolvedAddress,
        shippingStatus: resolvedShippingStatus,
        expectedCodDate: finalPaymentMethod === 'cod' ? codIso : '',
        platformFee: resolvedPlatformFee,
        ...(resolvedCommissionPct > 0 ? { platformCommissionPct: resolvedCommissionPct } : {}),
        ...(resolvedNetRevenue !== undefined ? { netRevenue: resolvedNetRevenue } : {}),
        ...(activePriceBook?.id ? { priceBookId: activePriceBook.id } : {}),
        ...(activePriceBook?.name ? { priceBookName: activePriceBook.name } : {}),
        bookingId: bookingId || '',
        depositApplied,
        pointsEarned: loyaltySummary.pointsEarned,
        pointsRedeemed: loyaltySummary.pointsRedeemed,
        pointsDiscountAmount: loyaltySummary.pointsDiscountAmount,
        customerGroupId: activeCustomerGroup?.id || customerGroupId || '',
        customerGroupDiscount: activeCustomerGroup?.discountPercent || customerGroupDiscount || 0,
        weightGram: isDelivery ? resolvedPackageWeightGram : cartWeightGram,
        ...(resolvedLengthCm > 0 ? { lengthCm: resolvedLengthCm } : {}),
        ...(resolvedWidthCm > 0 ? { widthCm: resolvedWidthCm } : {}),
        ...(resolvedHeightCm > 0 ? { heightCm: resolvedHeightCm } : {}),
        ...(cleanTableName ? { tableName: cleanTableName } : {}),
        ...(cleanKtvId ? { ktvId: cleanKtvId } : {}),
        ...(cleanKtvName ? { ktvName: cleanKtvName } : {}),
        preferredOrderId: preferredOrderId || draftOrderCode,
        autoQrRef: effectiveQrRef,
        vietqrStatus: autoQrRef ? 'paid' : '',
        isRentalMode: isRentalStudioIndustry(preset),
        ...(hasContractData
          ? {
              contractMilestones: normalizeContractMilestones(contractMilestones),
              progressStage: progressStage || 'deposit',
            }
          : {}),
        ...(cleanOrderGiftNote ? { giftCardNote: cleanOrderGiftNote } : {}),
        ...(cleanOrderSample ? { sampleImageUrl: cleanOrderSample } : {}),
        ...(validUtilityPayload ? { utilityMeterReading: validUtilityPayload } : {}),
        ...(String(vehiclePlate || '').trim()
          ? {
              vehiclePlate: String(vehiclePlate).trim().toUpperCase(),
              vehicleModel: String(vehicleModel || '').trim(),
              vehicleOdoKm: Math.max(0, Math.round(Number(vehicleOdoKm) || 0)),
            }
          : {}),
        ...(roundedLaundryKg > 0 ? { laundryWeightKg: roundedLaundryKg } : {}),
        ...(hasTicketData
          ? {
              ticketStatus: 'received',
              returnDate: String(returnDate || '').trim(),
              returnTime: String(returnTime || '').trim(),
              conditionNotes: String(conditionNotes || '').trim().slice(0, 500),
            }
          : {}),
        onResult: (res) => {
          if (res && typeof res === 'object') {
            checkoutOutcome = {
              orderId: res.orderId || checkoutOutcome.orderId,
              customerId: res.customerId ?? checkoutOutcome.customerId,
              loyaltyBalanceAfter: res.loyaltyBalanceAfter ?? checkoutOutcome.loyaltyBalanceAfter,
              sessionPackageSummary: Array.isArray(res.sessionPackageSummary)
                ? res.sessionPackageSummary
                : [],
            };
          }
        },
      };

      validateOrderPayloadSize({
        items: txPayload.cartItems,
        note: txPayload.orderNote,
        giftCardNote: txPayload.giftCardNote || '',
        sampleImageUrl: txPayload.sampleImageUrl || '',
        contractMilestones: txPayload.contractMilestones || [],
      });

      const pushTarget =
        isDelivery &&
        pushCarrierOnCheckout &&
        activePushCarrier &&
        !isDemoMode &&
        Boolean(user?.uid) &&
        Boolean(wsId)
          ? activePushCarrier
          : null;

      const orderId =
        typeof onCheckout === 'function'
          ? await onCheckout(txPayload)
          : user?.uid && !isDemoMode && wsId
          ? await checkoutOrderTransaction(txPayload)
          : applyLocalCheckoutFallback(txPayload);

      const extraOrderMetaPatch = {
        ...(cleanTableName ? { tableName: cleanTableName } : {}),
        ...(cleanKtvId ? { ktvId: cleanKtvId } : {}),
        ...(cleanKtvName ? { ktvName: cleanKtvName } : {}),
        ...(resolvedLengthCm > 0 ? { lengthCm: resolvedLengthCm } : {}),
        ...(resolvedWidthCm > 0 ? { widthCm: resolvedWidthCm } : {}),
        ...(resolvedHeightCm > 0 ? { heightCm: resolvedHeightCm } : {}),
      };
      if (Object.keys(extraOrderMetaPatch).length > 0) {
        onLocalOrderPatch?.(orderId, extraOrderMetaPatch);
        if (user?.uid && !isDemoMode && wsId) {
          if (pushTarget) {
            await updateOrderDetails(wsId, orderId, extraOrderMetaPatch).catch(() => {});
          } else {
            updateOrderDetails(wsId, orderId, extraOrderMetaPatch).catch(() => {});
          }
        }
      }

      if (!autoQrRef && workspace?.notificationSettings?.posPaymentSound !== false) {
        playPosSuccessChime();
      }

      if (bookingId) {
        await onSaveSubdoc?.('bookings', {
          id: bookingId,
          status: 'completed',
          convertedOrderId: orderId,
        })?.catch?.(() => {});
        onClearPendingBookingOrder?.();
      }

      let finalTrackingCode = resolvedTracking;
      let finalCarrier = resolvedCarrier;
      let finalCarrierFee = 0;
      let pushFailedInfo = null;

      if (pushTarget) {
        try {
          let carrierRes = null;
          const dimPayload = {
            ...(resolvedLengthCm > 0 ? { lengthCm: resolvedLengthCm } : {}),
            ...(resolvedWidthCm > 0 ? { widthCm: resolvedWidthCm } : {}),
            ...(resolvedHeightCm > 0 ? { heightCm: resolvedHeightCm } : {}),
          };
          if (pushTarget.key === 'ghn') {
            carrierRes = await pushOrderToGhn(user, wsId, {
              orderId,
              weightGram: resolvedPackageWeightGram,
              ...dimPayload,
              ...(workspace?.ghnServiceTypeId
                ? { serviceTypeId: Number(workspace.ghnServiceTypeId) }
                : {}),
            });
          } else if (pushTarget.key === 'ghtk') {
            carrierRes = await pushOrderToGhtk(user, wsId, {
              orderId,
              weightGram: resolvedPackageWeightGram,
              ...dimPayload,
            });
          } else {
            carrierRes = await pushOrderToVtp(user, wsId, {
              orderId,
              weightGram: resolvedPackageWeightGram,
              ...dimPayload,
            });
          }
          if (carrierRes?.trackingCode) {
            finalTrackingCode = carrierRes.trackingCode;
            finalCarrier = pushTarget.label;
            finalCarrierFee = Number(carrierRes.carrierFee) || 0;
            onLocalOrderPatch?.(orderId, {
              trackingCode: carrierRes.trackingCode,
              carrier: pushTarget.label,
              carrierProvider: pushTarget.provider,
              carrierPushStatus: 'pushed',
              carrierPushError: '',
              carrierServiceCode:
                pushTarget.key === 'ghn'
                  ? String(carrierRes.serviceTypeId || workspace?.ghnServiceTypeId || 2)
                  : pushTarget.key === 'ghtk'
                  ? String(carrierRes.transport || 'road')
                  : carrierRes.serviceCode || workspace?.vtpDefaultService || 'LCOD',
              carrierFee: finalCarrierFee,
              carrierStatus: pushTarget.key === 'ghtk' ? 'Đã tiếp nhận' : 'Chờ lấy hàng',
              shippingStatus: 'new',
              weightGram: resolvedPackageWeightGram,
            });
            showPosToast(`Đã tạo đơn ${orderId} & đẩy ${pushTarget.label} (${carrierRes.trackingCode}).`, 4000);
          }
        } catch (pushErr) {
          const errMsg = translateAppError(pushErr, 'Không thể đẩy đơn sang ĐVVC.');
          pushFailedInfo = { carrierLabel: pushTarget.label, error: errMsg };
          onLocalOrderPatch?.(orderId, {
            carrierPushStatus: 'failed',
            carrierPushError: errMsg,
          });
          if (!isDemoMode && wsId) {
            updateOrderDetails(wsId, orderId, {
              carrierPushStatus: 'failed',
              carrierPushError: errMsg,
            }).catch(() => {});
          }
          const pushErrRec = captureSessionError({
            category: pushErr?.isTimeout ? 'timeout' : 'http_api',
            error: pushErr,
            action: `pos_push_${pushTarget.key || 'carrier'}`,
            tab: 'pos',
          });
          showPosToast(
            `Đã lưu đơn ${orderId}, nhưng đẩy ${pushTarget.label} thất bại: ${errMsg}`,
            8000,
            pushErrRec
          );
        }
      }

      const fallbackLoyaltyBalanceAfter = Math.max(
        0,
        (Number(matchedPartner?.loyaltyPoints) || 0) -
          loyaltySummary.pointsRedeemed +
          loyaltySummary.pointsEarned
      );
      const quickPrintOnCheckout = Boolean(workspace?.printConfig?.quickPrintOnCheckout);
      const shouldAutoPrintNow =
        quickPrintOnCheckout ||
        (workspace?.paymentGateway?.autoPrintOnPaid !== false &&
          (triggerAutoPrint || deferredAutoPrintOrderCodeRef.current === orderId));
      if (deferredAutoPrintOrderCodeRef.current === orderId) {
        deferredAutoPrintOrderCodeRef.current = '';
        autoPaidSignalHandledRef.current.add(orderId);
      }
      if (shouldAutoPrintNow && !lastOrderAutoPrintedIdsRef.current.has(orderId)) {
        lastOrderAutoPrintedIdsRef.current.add(orderId);
        setLastOrderAutoPrint(true);
      } else {
        setLastOrderAutoPrint(false);
      }
      setLastOrderDocType(
        typeof opts.printReceiptDocType === 'string' ? opts.printReceiptDocType : ''
      );
      const todayIsoForPrint = getTodayKey(new Date());
      const receiptItems = txPayload.cartItems.map((it) => {
        const wMonths = Math.max(0, Number(it.warrantyMonths) || 0);
        const selSerials = Array.isArray(it.selectedSerialIds)
          ? it.selectedSerialIds
          : Array.isArray(it.selectedSerials)
          ? it.selectedSerials
          : [];
        return {
          ...it,
          ...(selSerials.length > 0 ? { selectedSerials: selSerials } : {}),
          ...(wMonths > 0
            ? {
                warrantyMonths: wMonths,
                warrantyExpiresAt: computeWarrantyExpiresIso(todayIsoForPrint, wMonths),
              }
            : {}),
        };
      });
      setLastOrder({
        id: orderId,
        orderMode: posMode,
        serviceMode: isTakeawayFnb ? 'takeaway' : resolvedServiceMode,
        terminalId: posTerminalId,
        branchCode: resolvedBranchCode,
        ...(resolvedPagerNumber ? { pagerNumber: resolvedPagerNumber } : {}),
        items: receiptItems,
        subtotal: totals.subtotal,
        discount: totals.discount + loyaltySummary.pointsDiscountAmount,
        surcharge: totals.surcharge,
        platformFee: txPayload.platformFee,
        ...(txPayload.platformCommissionPct > 0
          ? { platformCommissionPct: txPayload.platformCommissionPct }
          : {}),
        ...(txPayload.netRevenue !== undefined ? { netRevenue: txPayload.netRevenue } : {}),
        ...(txPayload.priceBookId ? { priceBookId: txPayload.priceBookId } : {}),
        ...(txPayload.priceBookName ? { priceBookName: txPayload.priceBookName } : {}),
        total: netOrderTotalAfterPoints,
        depositApplied,
        amountDue,
        paymentMethod: finalPaymentMethod,
        codAmount: resolvedCodAmount,
        codStatus: resolvedCodAmount > 0 ? 'pending' : 'none',
        channel: resolvedChannel,
        carrier: finalCarrier,
        trackingCode: finalTrackingCode,
        carrierFee: finalCarrierFee,
        ...(pushFailedInfo
          ? { carrierPushStatus: 'failed', carrierPushError: pushFailedInfo.error }
          : {}),
        weightGram: txPayload.weightGram,
        ...(resolvedLengthCm > 0 ? { lengthCm: resolvedLengthCm } : {}),
        ...(resolvedWidthCm > 0 ? { widthCm: resolvedWidthCm } : {}),
        ...(resolvedHeightCm > 0 ? { heightCm: resolvedHeightCm } : {}),
        ...(cleanTableName ? { tableName: cleanTableName } : {}),
        ...(cleanKtvId ? { ktvId: cleanKtvId } : {}),
        ...(cleanKtvName ? { ktvName: cleanKtvName } : {}),
        platformOrderId: txPayload.platformOrderId,
        shippingProvince: resolvedAddrParts.shippingProvince,
        shippingWard: resolvedAddrParts.shippingWard,
        shippingAddressDetail: resolvedAddrParts.shippingAddressDetail,
        shippingAddress: resolvedAddress,
        shippingStatus: resolvedShippingStatus,
        expectedCodDate: txPayload.expectedCodDate,
        splitCashAmount: txPayload.splitCashAmount,
        splitQrAmount: txPayload.splitQrAmount,
        cashGiven: finalPaymentMethod === 'cash' ? cashGivenNum : 0,
        cashChange: finalPaymentMethod === 'cash' ? cashChange : 0,
        createdAt: new Date().toISOString(),
        note: combinedNote,
        qrBankRef: effectiveQrRef,
        ...(autoQrRef ? { vietqrStatus: 'paid' } : {}),
        customerId: checkoutOutcome.customerId || txPayload.customerId || '',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        pointsEarned: loyaltySummary.pointsEarned,
        pointsRedeemed: loyaltySummary.pointsRedeemed,
        pointsDiscountAmount: loyaltySummary.pointsDiscountAmount,
        ...(loyaltySummary.enabled &&
        (customerPhone.trim() || checkoutOutcome.customerId || loyaltySummary.pointsEarned > 0 || loyaltySummary.pointsRedeemed > 0)
          ? {
              loyaltyBalanceAfter:
                checkoutOutcome.loyaltyBalanceAfter ?? fallbackLoyaltyBalanceAfter,
              loyaltyPolicySummary: `1 điểm / ${formatVnd(loyaltySummary.earnRate)}; đổi 1 điểm = ${formatVnd(loyaltySummary.pointVal)}`,
            }
          : {}),
        ...(checkoutOutcome.sessionPackageSummary?.length > 0
          ? { sessionPackageSummary: checkoutOutcome.sessionPackageSummary }
          : {}),
        ...(txPayload.ticketStatus ? { ticketStatus: txPayload.ticketStatus } : {}),
        ...(txPayload.returnDate ? { returnDate: txPayload.returnDate } : {}),
        ...(txPayload.returnTime ? { returnTime: txPayload.returnTime } : {}),
        ...(txPayload.conditionNotes ? { conditionNotes: txPayload.conditionNotes } : {}),
        ...(txPayload.contractMilestones?.length > 0
          ? {
              contractMilestones: txPayload.contractMilestones,
              progressStage: txPayload.progressStage || 'deposit',
            }
          : {}),
        ...(txPayload.giftCardNote ? { giftCardNote: txPayload.giftCardNote } : {}),
        ...(txPayload.sampleImageUrl ? { sampleImageUrl: txPayload.sampleImageUrl } : {}),
        ...(txPayload.utilityMeterReading ? { utilityMeterReading: txPayload.utilityMeterReading } : {}),
        ...(txPayload.vehiclePlate ? { vehiclePlate: txPayload.vehiclePlate } : {}),
        ...(txPayload.vehicleModel ? { vehicleModel: txPayload.vehicleModel } : {}),
        ...(txPayload.vehicleOdoKm ? { vehicleOdoKm: txPayload.vehicleOdoKm } : {}),
        ...(txPayload.laundryWeightKg ? { laundryWeightKg: txPayload.laundryWeightKg } : {}),
        ...(txPayload.tradeInCredit ? { tradeInCredit: txPayload.tradeInCredit } : {}),
        ...(txPayload.restaurantExtras ? { restaurantExtras: txPayload.restaurantExtras } : {}),
      });

      setVietqrPaidNotice(null);
      setQueuedKitchenPrint(null);

      if (showKitchenBarUi) {
        if (activeInvoice.kitchenTicketId) {
          const existingTicket = (kitchenTickets || []).find(
            (t) => t && t.id === activeInvoice.kitchenTicketId
          );
          if (existingTicket) {
            onSaveSubdoc?.(
              'kitchen_tickets',
              sanitizeKitchenTicketPayload({
                ...existingTicket,
                orderRef: orderId,
                updatedAtMs: Date.now(),
              })
            )?.catch?.(() => {});
          }
        } else {
          const autoTicket = sanitizeKitchenTicketPayload(
            buildKitchenTicketPayload({
              invoice: {
                ...activeInvoice,
                tableName: cleanTableName || activeInvoice.tableName || resolvedChannel || 'Tại quầy',
              },
              orderId,
              tableName: cleanTableName || activeInvoice.tableName || resolvedChannel || 'Tại quầy',
              channel: resolvedChannel || (isTakeawayFnb ? 'Mang về' : 'Tại quầy'),
              pagerNumber: resolvedPagerNumber,
              cashierName: txPayload.cashierName,
            })
          );
          if (autoTicket.items.length > 0) {
            onSaveSubdoc?.('kitchen_tickets', autoTicket)?.catch?.(() => {});
            if (workspace?.kitchenAutoPrintOnCheckout !== false) {
              setQueuedKitchenPrint(autoTicket);
            }
          }
        }
      }

      resetActiveInvoiceAfterCheckout();
    } catch (err) {
      if (err?.message === 'QUOTA_EXCEEDED_ORDERS' || err?.code === 'QUOTA_EXCEEDED_ORDERS') {
        if (user?.uid) await trackQuotaHitTelemetry(user.uid);
        showPosToast(translateAppError(err), 5000);
      } else if (err?.message === 'LOT_EXPIRED_BLOCKED' || err?.code === 'LOT_EXPIRED_BLOCKED') {
        showPosToast(translateAppError(err), 6500);
      } else {
        const rec = captureSessionError({
          category: err?.isTimeout ? 'timeout' : 'firestore',
          error: err,
          action: 'pos_checkout',
          tab: 'pos',
        });
        showPosToast(
          translateAppError(err, 'Không thể lưu đơn hàng, vui lòng thử lại.'),
          7000,
          rec
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  latestExecuteCheckoutRef.current = executeCheckout;

  const handleConfirmPendingQr = async (pq) => {
    const todayIso = getTodayKey(new Date());
    if (isDateLocked(todayIso, securityConfig)) {
      const lockDmy = securityConfig?.lockBeforeDate
        ? securityConfig.lockBeforeDate.split('-').reverse().join('/')
        : '';
      showPosToast(`Kỳ dữ liệu trước ngày ${lockDmy} đã được khóa sổ kế toán.`, 4500);
      return;
    }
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
        typeof onCheckout === 'function'
          ? await onCheckout(txPayload)
          : user?.uid && !isDemoMode && wsId
          ? await checkoutOrderTransaction(txPayload)
          : applyLocalCheckoutFallback(txPayload);
      if (workspace?.notificationSettings?.posPaymentSound !== false) {
        playPosSuccessChime();
      }
      setPendingQrOrders((prev) => prev.filter((item) => item.id !== pq.id));
      setPendingQrRefs((prev) => {
        const next = { ...prev };
        delete next[pq.id];
        return next;
      });
      setLastOrderDocType('');
      setLastOrder({ ...pq, id: orderId, paymentMethod: 'vietqr', note: noteText });
    } catch (err) {
      const rec = captureSessionError({
        category: err?.isTimeout ? 'timeout' : 'firestore',
        error: err,
        action: 'pos_confirm_pending_qr',
        tab: 'pos',
      });
      showPosToast(
        translateAppError(err, 'Không thể xác nhận Tạm Thu QR, vui lòng thử lại.'),
        7000,
        rec
      );
    } finally {
      setSaving(false);
    }
  };

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
  const activeTheme = getShopTheme(shopBrand?.themeId);
  const totalCartQty = cart.reduce((s, i) => s + i.qty, 0);

  const findProductOrVariantByCode = (list, codeRaw) => {
    const codeLow = String(codeRaw || '').trim().toLowerCase();
    if (!codeLow) return null;
    const directProd =
      list.find((p) => String(p.barcode || '').trim().toLowerCase() === codeLow) ||
      list.find((p) => String(p.sku || '').trim().toLowerCase() === codeLow) ||
      list.find((p) => String(p.id || '').trim().toLowerCase() === codeLow);
    if (directProd) return { prod: directProd, variant: null };
    for (const p of list) {
      const activeVars = Array.isArray(p.variants)
        ? p.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
        : [];
      const matchedVar =
        activeVars.find((v) => String(v.barcode || '').trim().toLowerCase() === codeLow) ||
        activeVars.find((v) => String(v.sku || '').trim().toLowerCase() === codeLow);
      if (matchedVar) return { prod: p, variant: matchedVar, serialCode: '' };
      const activeSerials = Array.isArray(p.serials)
        ? p.serials.filter((s) => s && (s.status || 'in_stock') === 'in_stock')
        : [];
      const matchedSerial = activeSerials.find(
        (s) => String(s.code || '').trim().toLowerCase() === codeLow
      );
      if (matchedSerial) return { prod: p, variant: null, serialCode: matchedSerial.code };
    }
    return null;
  };

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const qTrim = localQuery.trim();
    if (!qTrim) return;
    const hit =
      findProductOrVariantByCode(sellableItems, qTrim) ||
      (filtered.length === 1 ? { prod: filtered[0], variant: null, serialCode: '' } : null);
    if (!hit) return;
    e.preventDefault();
    const { prod: matched, variant: matchedVar, serialCode } = hit;
    const varOutOfStock =
      matchedVar &&
      matchedVar.stock !== undefined &&
      matchedVar.stock !== null &&
      matchedVar.stock !== '' &&
      Number(matchedVar.stock) <= 0;
    const displayLabel = matchedVar
      ? `${matched.displayName || matched.name} (${matchedVar.name || [matchedVar.size, matchedVar.color].filter(Boolean).join(' / ')})`
      : serialCode
      ? `${matched.displayName || matched.name} (${serialCode})`
      : matched.displayName || matched.name;
    if (computeEffectiveProductAvailability(matched, todayIso).isOutOfStock || varOutOfStock) {
      showPosToast(`Mặt hàng "${displayLabel}" đang tạm hết hàng.`, 2500);
    } else {
      addToCart(matched, matchedVar, [], serialCode || '');
      if (workspace?.notificationSettings?.posPaymentSound !== false) {
        playPosSuccessChime();
      }
      showPosToast(`Đã thêm: ${displayLabel} (+1)`, 2500);
    }
    setLocalQuery('');
    setSearchOpen(false);
  };

  latestScannerContextRef.current = {
    sellableItems,
    todayIso,
    addToCart,
    findProductOrVariantByCode,
    showPosToast,
    workspace,
    modalOpen: Boolean(
      lastOrder ||
        variantModalProd ||
        shiftDrawerOpen ||
        oldOrdersOpen ||
        tourOpen ||
        pwdPromptOpen ||
        confirmCloseShiftOpen
    ),
  };

  useEffect(() => {
    const onScannerKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        scannerBufRef.current = { chars: '', lastTs: 0 };
        return;
      }
      const ctx = latestScannerContextRef.current;
      if (ctx.modalOpen || document.querySelector('[role="dialog"]')) {
        scannerBufRef.current = { chars: '', lastTs: 0 };
        return;
      }
      const activeEl = document.activeElement;
      if (activeEl) {
        const tag = activeEl.tagName;
        if (
          activeEl === searchInputRef.current ||
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          activeEl.isContentEditable ||
          activeEl.getAttribute?.('contenteditable') === 'true'
        ) {
          scannerBufRef.current = { chars: '', lastTs: 0 };
          return;
        }
      }

      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'NumLock') {
        return;
      }

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

      if (e.key === 'Enter') {
        const { chars, lastTs } = scannerBufRef.current;
        scannerBufRef.current = { chars: '', lastTs: 0 };
        if (chars.length >= 3 && now - lastTs <= 75) {
          e.preventDefault();
          const code = chars.trim();
          if (!code) return;
          const list = ctx.sellableItems || [];
          const hit = ctx.findProductOrVariantByCode?.(list, code) || null;
          if (!hit) {
            ctx.showPosToast?.(`Không tìm thấy sản phẩm có mã vạch: ${code}`, 2500);
            return;
          }
          const { prod: matched, variant: matchedVar, serialCode } = hit;
          const varOutOfStock =
            matchedVar &&
            matchedVar.stock !== undefined &&
            matchedVar.stock !== null &&
            matchedVar.stock !== '' &&
            Number(matchedVar.stock) <= 0;
          const displayLabel = matchedVar
            ? `${matched.displayName || matched.name} (${matchedVar.name || [matchedVar.size, matchedVar.color].filter(Boolean).join(' / ')})`
            : serialCode
            ? `${matched.displayName || matched.name} (${serialCode})`
            : matched.displayName || matched.name;
          if (computeEffectiveProductAvailability(matched, ctx.todayIso).isOutOfStock || varOutOfStock) {
            ctx.showPosToast?.(`Mặt hàng "${displayLabel}" đang tạm hết hàng.`, 2500);
            return;
          }
          ctx.addToCart?.(matched, matchedVar, [], serialCode || '');
          if (ctx.workspace?.notificationSettings?.posPaymentSound !== false) {
            playPosSuccessChime();
          }
          ctx.showPosToast?.(`Đã thêm: ${displayLabel} (+1)`, 2500);
        }
        return;
      }

      if (e.key && e.key.length === 1) {
        if (now - scannerBufRef.current.lastTs > 75) {
          scannerBufRef.current = { chars: e.key, lastTs: now };
        } else {
          scannerBufRef.current = {
            chars: scannerBufRef.current.chars + e.key,
            lastTs: now,
          };
        }
      } else {
        scannerBufRef.current = { chars: '', lastTs: 0 };
      }
    };

    window.addEventListener('keydown', onScannerKeyDown);
    return () => window.removeEventListener('keydown', onScannerKeyDown);
  }, []);

  const renderCartLines = (wide = false) => (
    <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-0 pb-2">
      {(isLotExpiryActive ||
        Boolean(matchedCustomerPartner?.allergyNote || matchedCustomerPartner?.allergies)) && (
        <PosSafetyBanner
          cart={cart}
          products={products}
          selectedCustomer={matchedCustomerPartner}
          blockExpiredLots={blockExpiredLotsFlag}
          todayIso={todayIso}
        />
      )}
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
              <th className="sticky top-0 z-20 bg-white py-2 px-2 border-b border-slate-200 w-10">#</th>
              <th className="sticky top-0 z-20 bg-white py-2 px-2 border-b border-slate-200">Hàng hóa</th>
              <th className="sticky top-0 z-20 bg-white py-2 px-2 border-b border-slate-200 text-right w-28">Đơn giá</th>
              <th className="sticky top-0 z-20 bg-white py-2 px-2 border-b border-slate-200 text-center w-28">Số lượng</th>
              <th className="sticky top-0 z-20 bg-white py-2 px-2 border-b border-slate-200 text-right w-32">Thành tiền</th>
              <th className="sticky top-0 z-20 bg-white py-2 px-1 border-b border-slate-200 w-16" />
            </tr>
          </thead>
          <tbody>
            {cart.map((it, idx) => {
              const rowKey = it.cartKey || it.id;
              const isEditing = editingItemId === rowKey;
              const lineTotal = Math.max(0, computeLaundryLineTotal(it.qty, it.price) - (Number(it.itemDiscount) || 0));
              const isLaundryLine = preset?.id === 'laundry_cleaning' || Number(it.laundryWeightKg) > 0;
              const hasGoldFields = Boolean(it.goldPurity || Number(it.goldWeightChi) > 0 || Number(it.craftFee) > 0);
              const prodObj = (products || []).find((p) => p.id === it.id);
              const prodSerials = Array.isArray(prodObj?.serials) ? prodObj.serials : [];
              const inStockSerials = prodSerials.filter((s) => s && (s.status || 'in_stock') === 'in_stock');
              const selectedSerialIds = Array.isArray(it.selectedSerialIds) ? it.selectedSerialIds : [];
              const usedByOtherLines = new Set(
                cart
                  .filter((other) => (other.cartKey || other.id) !== rowKey && other.id === it.id)
                  .flatMap((other) => (Array.isArray(other.selectedSerialIds) ? other.selectedSerialIds : []))
              );
              const availableSerialOpts = inStockSerials.filter(
                (s) => !selectedSerialIds.includes(s.code) && !usedByOtherLines.has(s.code)
              );
              const hasSerialSupport = Boolean(prodObj?.trackSerial || inStockSerials.length > 0 || selectedSerialIds.length > 0);
              const itemWarrantyM = Math.max(0, Number(it.warrantyMonths ?? prodObj?.warrantyMonths) || 0);
              return (
                <React.Fragment key={rowKey}>
                  <tr className="align-middle hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                    <td className="py-2.5 px-2 text-xs font-light text-slate-900 tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-2">
                      <div className="text-xs font-medium text-slate-900">{it.name}</div>
                      <div className="text-[11px] font-mono font-light text-slate-900">
                        {it.id}
                        {isLaundryLine ? <span className="font-sans text-[var(--fdl-primary-text)] ml-2">• {it.qty} kg</span> : null}
                        {hasGoldFields ? (
                          <span className="font-sans text-[var(--fdl-primary-text)] ml-2">
                            • {[
                              it.goldPurity ? `Vàng ${it.goldPurity}` : '',
                              Number(it.goldWeightChi) > 0 ? formatGoldWeightLabel(it.goldWeightChi) : '',
                              Number(it.craftFee) > 0 ? `Công ${formatVnd(it.craftFee)}` : '',
                            ].filter(Boolean).join(' / ')}
                          </span>
                        ) : null}
                        {itemWarrantyM > 0 ? <span className="font-sans text-slate-600 ml-2">• BH {itemWarrantyM}T</span> : null}
                        {selectedSerialIds.length > 0 ? (
                          <span className="font-mono text-[var(--fdl-primary-text)] ml-2">
                            • SN: {selectedSerialIds.join(', ')}
                          </span>
                        ) : null}
                        {it.sampleImageUrl ? <span className="font-sans text-[var(--fdl-primary-text)] ml-2">• Có ảnh mẫu</span> : null}
                        {it.metaNote ? <span className="font-sans text-[var(--fdl-primary-text)] ml-2">• {it.metaNote}</span> : null}
                        {it.dosageNote ? <span className="font-sans text-slate-700 ml-2">• Liều: {it.dosageNote}</span> : null}
                        {it.fnbModifiers?.size ? (
                          <span className="font-sans text-[var(--fdl-primary-text)] ml-2">
                            • {it.fnbModifiers.size} / {it.fnbModifiers.sugar || '100%'} đường / {it.fnbModifiers.ice || 'Đá chung'}
                          </span>
                        ) : null}
                        {it.addedAtStr ? (
                          <span className="font-mono text-slate-500 ml-2">• Giờ gọi {it.addedAtStr}</span>
                        ) : null}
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
                      <QtyStepperInput
                        qty={it.qty}
                        isDecimal={isLaundryLine}
                        onDecrease={() => updateQty(rowKey, isLaundryLine ? -0.5 : -1)}
                        onIncrease={() => updateQty(rowKey, isLaundryLine ? 0.5 : 1)}
                        onSetQty={(val) => setExactQty(rowKey, val)}
                      />
                    </td>
                    <td className="py-2.5 px-2 text-right text-xs font-semibold text-slate-900 tabular-nums">
                      {formatVnd(lineTotal)}
                    </td>
                    <td className="py-2.5 px-1 text-right">
                      <div className="inline-flex items-center gap-0.5">
                        {((posFeatures.weightScale === true && !it.isComboItem && !it.isCombo) || Number(it.weightNetQty) > 0 || it.metaNote || it.dosageNote) && (
                          <button
                            type="button"
                            onClick={() =>
                              setWeightPopoverState({
                                open: true,
                                item: it,
                                product: prodObj,
                                initialMode: resolveWeightPopoverMode(prodObj),
                              })
                            }
                            title="Cân ký / Định lượng / Quy đổi"
                            className={`p-1.5 rounded-md ${
                              Number(it.weightNetQty) > 0 || it.metaNote || it.dosageNote
                                ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                : 'text-slate-500 hover:text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]'
                            }`}
                          >
                            <Scale className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isItemFnbModifierEligible(prodObj || it) && (
                          <button
                            type="button"
                            onClick={() =>
                              setFnbModifierState({
                                open: true,
                                product: prodObj || it,
                                cartRowKey: rowKey,
                                initialModifier: it.fnbModifiers || {
                                  size: it.variantName,
                                  note: it.note,
                                  qty: it.qty,
                                },
                              })
                            }
                            title="Size, Đường, Đá, Topping"
                            className={`p-1.5 rounded-md ${
                              it.fnbModifiers
                                ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                : 'text-slate-500 hover:text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingItemId(isEditing ? '' : rowKey)}
                          title="Ghi chú / Giảm riêng"
                          className={`p-1.5 rounded-md ${
                            isEditing || selectedSerialIds.length > 0 || it.sampleImageUrl || it.note || Number(it.itemDiscount) > 0
                              ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                              : 'text-slate-500 hover:text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]'
                          }`}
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
                  {(isEditing || posFeatures.lineDetailCollapsed === false || Boolean(it.note) || Number(it.itemDiscount) > 0) && (
                    <tr className="[&>td]:border-b [&>td]:border-slate-100 bg-slate-50/70">
                      <td colSpan={6} className="px-3 py-2 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="block">
                            <span className="block text-[11px] font-light text-slate-900 mb-0.5">Ghi chú món</span>
                            <input
                              type="text"
                              value={it.note || ''}
                              onChange={(e) => updateItemField(rowKey, { note: e.target.value })}
                              className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[11px] font-light text-slate-900 mb-0.5">Giảm riêng (đ)</span>
                            <input
                              type="number"
                              min="0"
                              value={it.itemDiscount || ''}
                              onChange={(e) => updateItemField(rowKey, { itemDiscount: Number(e.target.value) || 0 })}
                              className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                            />
                          </label>
                        </div>
                        {hasSerialSupport && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70">
                            <span className="text-[11px] font-semibold text-slate-700 shrink-0">IMEI / Serial:</span>
                            <div className="w-48">
                              <SaasSelect
                                value=""
                                placeholder={availableSerialOpts.length > 0 ? 'Chọn mã Serial...' : 'Hết Serial sẵn bán'}
                                disabled={availableSerialOpts.length === 0}
                                options={availableSerialOpts.map((s) => ({ value: s.code, label: s.code }))}
                                onChange={(code) => {
                                  if (!code) return;
                                  const nextSel = [...selectedSerialIds, code];
                                  updateItemField(rowKey, {
                                    selectedSerialIds: nextSel,
                                    qty: Math.max(it.qty, nextSel.length),
                                  });
                                }}
                              />
                            </div>
                            {selectedSerialIds.map((code) => (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-mono text-slate-800"
                              >
                                <span>{code}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateItemField(rowKey, {
                                      selectedSerialIds: selectedSerialIds.filter((x) => x !== code),
                                    })
                                  }
                                  className="text-rose-600 hover:text-rose-700"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                        {(posFeatures.sampleImage === true || Boolean(it.sampleImageUrl)) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70">
                          {it.sampleImageUrl && (
                            <img src={it.sampleImageUrl} alt="" className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0" />
                          )}
                          <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <Camera className="w-3 h-3 text-slate-500" />
                            <span>{it.sampleImageUrl ? 'Đổi ảnh mẫu' : 'Ảnh mẫu món'}</span>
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
                                  updateItemField(rowKey, { sampleImageUrl: dataUrl });
                                } catch (err) {
                                  const rec = captureSessionError({
                                    category: 'runtime',
                                    error: err,
                                    action: 'pos_compress_sample_image',
                                    tab: 'pos',
                                  });
                                  showPosToast(translateAppError(err, 'Không thể nén ảnh mẫu.'), 5500, rec);
                                }
                              }}
                            />
                          </label>
                          {it.sampleImageUrl && (
                            <button
                              type="button"
                              onClick={() => updateItemField(rowKey, { sampleImageUrl: '' })}
                              className="text-[11px] font-medium text-rose-600 hover:underline"
                            >
                              Xóa ảnh
                            </button>
                          )}
                          <input
                            type="text"
                            aria-label="Lời nhắn hoặc thiệp riêng"
                            value={it.giftCardNote || ''}
                            onChange={(e) => updateItemField(rowKey, { giftCardNote: e.target.value })}
                            className="flex-1 min-w-[160px] h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                        </div>
                        )}
                        {(preset?.id === 'jewelry_watch' || hasGoldFields) && (
                          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200/70">
                            <label className="block">
                              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Chỉ vàng</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={it.goldWeightChi ?? ''}
                                onChange={(e) => updateItemField(rowKey, { goldWeightChi: Number(e.target.value) || 0 })}
                                className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-right tabular-nums"
                              />
                            </label>
                            <div className="pt-4">
                              <SaasSelect
                                value={it.goldPurity || ''}
                                onChange={(v) => updateItemField(rowKey, { goldPurity: v })}
                                options={[
                                  { value: '', label: 'Tuổi vàng' },
                                  ...GOLD_PURITY_OPTIONS.map((gp) => ({ value: gp, label: gp })),
                                ]}
                              />
                            </div>
                            <label className="block">
                              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Tiền công (đ)</span>
                              <input
                                type="number"
                                min="0"
                                value={it.craftFee ?? ''}
                                onChange={(e) => updateItemField(rowKey, { craftFee: Math.max(0, Number(e.target.value) || 0) })}
                                className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-right tabular-nums"
                              />
                            </label>
                          </div>
                        )}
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
            const lineTotal = Math.max(0, computeLaundryLineTotal(it.qty, it.price) - (Number(it.itemDiscount) || 0));
            const isLaundryLine = preset?.id === 'laundry_cleaning' || Number(it.laundryWeightKg) > 0;
            const hasGoldFields = Boolean(it.goldPurity || Number(it.goldWeightChi) > 0 || Number(it.craftFee) > 0);
            const prodObj = (products || []).find((p) => p.id === it.id);
            const inStockSerials = Array.isArray(prodObj?.serials)
              ? prodObj.serials.filter((s) => s && (s.status || 'in_stock') === 'in_stock')
              : [];
            const selectedSerialIds = Array.isArray(it.selectedSerialIds) ? it.selectedSerialIds : [];
            const usedByOtherLines = new Set(
              cart
                .filter((other) => (other.cartKey || other.id) !== rowKey && other.id === it.id)
                .flatMap((other) => (Array.isArray(other.selectedSerialIds) ? other.selectedSerialIds : []))
            );
            const availableSerialOpts = inStockSerials.filter(
              (s) => !selectedSerialIds.includes(s.code) && !usedByOtherLines.has(s.code)
            );
            const hasSerialSupport = Boolean(prodObj?.trackSerial || inStockSerials.length > 0 || selectedSerialIds.length > 0);
            return (
              <div key={rowKey} className="py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{it.name}</div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-slate-900">{formatVnd(lineTotal)}</span>
                      {isLaundryLine && <span className="text-[var(--fdl-primary-text)] font-medium">{it.qty} kg</span>}
                      {hasGoldFields && (
                        <span className="text-[var(--fdl-primary-text)]">
                          {[
                            it.goldPurity ? `Vàng ${it.goldPurity}` : '',
                            Number(it.goldWeightChi) > 0 ? formatGoldWeightLabel(it.goldWeightChi) : '',
                            Number(it.craftFee) > 0 ? `Công ${formatVnd(it.craftFee)}` : '',
                          ].filter(Boolean).join(' • ')}
                        </span>
                      )}
                      {it.itemDiscount > 0 && <span className="text-rose-600">(-{formatVnd(it.itemDiscount)})</span>}
                      {selectedSerialIds.length > 0 && (
                        <span className="font-mono text-[var(--fdl-primary-text)]">SN: {selectedSerialIds.join(', ')}</span>
                      )}
                      {it.metaNote && <span className="text-[var(--fdl-primary-text)]">• {it.metaNote}</span>}
                      {it.dosageNote && <span className="text-slate-700">• {it.dosageNote}</span>}
                      {it.fnbModifiers?.size && (
                        <span className="text-[var(--fdl-primary-text)]">
                          • {it.fnbModifiers.size}/{it.fnbModifiers.sugar || '100%'}
                        </span>
                      )}
                      {it.addedAtStr && (
                        <span className="font-mono text-slate-500">• Giờ gọi {it.addedAtStr}</span>
                      )}
                      {it.note && <span className="text-[var(--fdl-primary-text)] italic">• {it.note}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {((posFeatures.weightScale === true && !it.isComboItem && !it.isCombo) || Number(it.weightNetQty) > 0 || it.metaNote || it.dosageNote) && (
                      <button
                        type="button"
                        onClick={() =>
                          setWeightPopoverState({
                            open: true,
                            item: it,
                            product: prodObj,
                            initialMode: resolveWeightPopoverMode(prodObj),
                          })
                        }
                        title="Cân ký / Định lượng / Quy đổi"
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                          Number(it.weightNetQty) > 0 || it.metaNote || it.dosageNote
                            ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Scale className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isItemFnbModifierEligible(prodObj || it) && (
                      <button
                        type="button"
                        onClick={() =>
                          setFnbModifierState({
                            open: true,
                            product: prodObj || it,
                            cartRowKey: rowKey,
                            initialModifier: it.fnbModifiers || {
                              size: it.variantName,
                              note: it.note,
                              qty: it.qty,
                            },
                          })
                        }
                        title="Size, Đường, Đá, Topping"
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                          it.fnbModifiers
                            ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingItemId(isEditing ? '' : rowKey)}
                      title="Ghi chú / Giảm riêng"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                        isEditing || it.note || it.itemDiscount > 0 || selectedSerialIds.length > 0 || it.sampleImageUrl
                          ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </button>
                    <QtyStepperInput
                      qty={it.qty}
                      compact
                      isDecimal={isLaundryLine}
                      onDecrease={() => updateQty(rowKey, isLaundryLine ? -0.5 : -1)}
                      onIncrease={() => updateQty(rowKey, isLaundryLine ? 0.5 : 1)}
                      onSetQty={(val) => setExactQty(rowKey, val)}
                    />
                  </div>
                </div>
                {(isEditing || posFeatures.lineDetailCollapsed === false || Boolean(it.note) || Number(it.itemDiscount) > 0) && (
                  <div className="space-y-1.5 pt-1">
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="block">
                        <span className="block text-[11px] font-light text-slate-900 mb-0.5">Ghi chú món</span>
                        <input
                          type="text"
                          value={it.note || ''}
                          onChange={(e) => updateItemField(rowKey, { note: e.target.value })}
                          className="w-full h-8 lg:h-7 px-2 rounded border border-slate-200 bg-slate-50 text-base lg:text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[var(--fdl-primary)]"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-[11px] font-light text-slate-900 mb-0.5">Giảm riêng (đ)</span>
                        <input
                          type="number"
                          min="0"
                          value={it.itemDiscount || ''}
                          onChange={(e) => updateItemField(rowKey, { itemDiscount: Number(e.target.value) || 0 })}
                          className="w-full h-8 lg:h-7 px-2 rounded border border-slate-200 bg-slate-50 text-base lg:text-xs text-slate-900 text-right tabular-nums focus:outline-none focus:bg-white focus:border-[var(--fdl-primary)]"
                        />
                      </label>
                    </div>
                    {hasSerialSupport && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="w-40">
                          <SaasSelect
                            value=""
                            placeholder={availableSerialOpts.length > 0 ? 'Chọn Serial...' : 'Hết Serial'}
                            disabled={availableSerialOpts.length === 0}
                            options={availableSerialOpts.map((s) => ({ value: s.code, label: s.code }))}
                            onChange={(code) => {
                              if (!code) return;
                              const nextSel = [...selectedSerialIds, code];
                              updateItemField(rowKey, {
                                selectedSerialIds: nextSel,
                                qty: Math.max(it.qty, nextSel.length),
                              });
                            }}
                          />
                        </div>
                        {selectedSerialIds.map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() =>
                              updateItemField(rowKey, {
                                selectedSerialIds: selectedSerialIds.filter((x) => x !== code),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-mono text-slate-800"
                          >
                            <span>{code}</span>
                            <X className="w-2.5 h-2.5 text-rose-600" />
                          </button>
                        ))}
                      </div>
                    )}
                    {(posFeatures.sampleImage === true || Boolean(it.sampleImageUrl)) && (
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 h-7 px-2 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 cursor-pointer shrink-0">
                        <Camera className="w-3 h-3 text-slate-500" />
                        <span>{it.sampleImageUrl ? 'Đổi ảnh' : 'Ảnh mẫu'}</span>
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
                              updateItemField(rowKey, { sampleImageUrl: dataUrl });
                            } catch (err) {
                              const rec = captureSessionError({
                                category: 'runtime',
                                error: err,
                                action: 'pos_compress_sample_image',
                                tab: 'pos',
                              });
                              showPosToast(translateAppError(err, 'Không thể nén ảnh mẫu.'), 5500, rec);
                            }
                          }}
                        />
                      </label>
                      <input
                        type="text"
                        aria-label="Lời nhắn hoặc thiệp"
                        value={it.giftCardNote || ''}
                        onChange={(e) => updateItemField(rowKey, { giftCardNote: e.target.value })}
                        className="flex-1 min-w-0 h-7 px-2 rounded border border-slate-200 bg-slate-50 text-base lg:text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    )}
                    {(preset?.id === 'jewelry_watch' || hasGoldFields) && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <label className="block">
                          <span className="block text-[11px] font-light text-slate-900 mb-0.5">Chỉ vàng</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={it.goldWeightChi ?? ''}
                            onChange={(e) => updateItemField(rowKey, { goldWeightChi: Number(e.target.value) || 0 })}
                            className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-right tabular-nums"
                          />
                        </label>
                        <div className="pt-4">
                          <SaasSelect
                            value={it.goldPurity || ''}
                            onChange={(v) => updateItemField(rowKey, { goldPurity: v })}
                            options={[
                              { value: '', label: 'Tuổi' },
                              ...GOLD_PURITY_OPTIONS.map((gp) => ({ value: gp, label: gp })),
                            ]}
                          />
                        </div>
                        <label className="block">
                          <span className="block text-[11px] font-light text-slate-900 mb-0.5">Tiền công</span>
                          <input
                            type="number"
                            min="0"
                            value={it.craftFee ?? ''}
                            onChange={(e) => updateItemField(rowKey, { craftFee: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-right tabular-nums"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const handleCustomerPhoneMatch = (rawPhone, fillNameOnMatch = false) => {
    const cleanPhoneKey = normalizePhoneKey(rawPhone);
    const byPhone = cleanPhoneKey
      ? customerPartners.find(
          (p) =>
            String(p.id || '').startsWith('CUS-') &&
            normalizePhoneKey(p.phone) === cleanPhoneKey
        ) || customerPartners.find((p) => normalizePhoneKey(p.phone) === cleanPhoneKey)
      : null;

    if (byPhone) {
      const grp = resolvedCustomerGroups.find((g) => g.id === (byPhone.groupId || byPhone.customerGroupId));
      const grpDisc = Number(grp?.discountPercent) || 0;
      const patch = {
        customerPhone: rawPhone,
        customerId: byPhone.id,
        ...(fillNameOnMatch || !customerName.trim() ? { customerName: byPhone.name || customerName } : {}),
        shippingAddress:
          activeInvoice.shippingAddress ||
          composeFullAddress(byPhone.address, byPhone.ward, byPhone.province) ||
          '',
        shippingProvince: activeInvoice.shippingProvince || byPhone.province || '',
        shippingWard: activeInvoice.shippingWard || byPhone.ward || '',
        shippingAddressDetail: activeInvoice.shippingAddressDetail || byPhone.address || '',
        customerGroupId: grp?.id || '',
        customerGroupDiscount: grpDisc,
      };
      if (grpDisc > 0 && !activeInvoice.promoId && !activeInvoice.discount) {
        patch.discountType = 'percent';
        patch.discount = grpDisc;
        patch.discountReason = `Chiết khấu ${grp.name}`;
      }
      const firstVeh = Array.isArray(byPhone.vehicles) ? byPhone.vehicles[0] : null;
      if (firstVeh && !vehiclePlate) {
        patch.vehiclePlate = firstVeh.plate || '';
        patch.vehicleModel = firstVeh.model || '';
        patch.vehicleOdoKm = firstVeh.currentOdoKm ? String(firstVeh.currentOdoKm) : '';
      }
      const latestUtil = Array.isArray(byPhone.utilityMeterReadings) ? byPhone.utilityMeterReadings[0] : null;
      if (latestUtil && !utilityMeterReading.electricEnd && !utilityMeterReading.waterEnd) {
        patch.utilityMeterReading = {
          ...utilityMeterReading,
          electricStart: Number(latestUtil.electricEnd) || 0,
          electricEnd: Number(latestUtil.electricEnd) || 0,
          electricRate: Number(latestUtil.electricRate) || 3500,
          waterStart: Number(latestUtil.waterEnd) || 0,
          waterEnd: Number(latestUtil.waterEnd) || 0,
          waterRate: Number(latestUtil.waterRate) || 15000,
        };
      }
      updateActiveInvoice(patch);
      return;
    }

    const patch = { customerPhone: rawPhone };
    if (customerId) {
      const linked = customerPartners.find((p) => p.id === customerId);
      if (!linked || normalizePhoneKey(linked.phone) !== cleanPhoneKey) {
        patch.customerId = '';
        patch.customerGroupId = '';
        patch.customerGroupDiscount = 0;
        patch.redeemPoints = false;
        patch.redeemFreeDrink = false;
      }
    }
    updateActiveInvoice(patch);
  };

  const renderCustomerInputs = () => (
    <div className="space-y-1.5 relative">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Khách hàng</label>
          <input
            type="text"
            value={customerName}
            onFocus={() => customerPartners.length > 0 && setCustomerDropdownOpen(true)}
            onBlur={() => setTimeout(() => setCustomerDropdownOpen(false), 150)}
            onChange={(e) =>
              updateActiveInvoice({
                customerName: e.target.value,
                customerId: '',
                customerGroupId: '',
                customerGroupDiscount: 0,
                redeemPoints: false,
                redeemFreeDrink: false,
              })
            }
            className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-900 mb-0.5">
            Số điện thoại{posMode === 'delivery' ? ' *' : ''}
          </label>
          <input
            type="tel"
            inputMode="tel"
            required={posMode === 'delivery'}
            value={customerPhone}
            onChange={(e) => handleCustomerPhoneMatch(e.target.value, false)}
            onBlur={(e) => handleCustomerPhoneMatch(e.target.value, true)}
            className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs font-mono text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
      </div>

      {(preset?.id === 'garage' || Boolean(vehiclePlate) || (Array.isArray(matchedCustomerPartner?.vehicles) && matchedCustomerPartner.vehicles.length > 0)) && (
        <div className="pt-1.5 border-t border-slate-100 space-y-1.5">
          {Array.isArray(matchedCustomerPartner?.vehicles) && matchedCustomerPartner.vehicles.length > 0 && (
            <SaasSelect
              value={vehiclePlate}
              onChange={(plateVal) => {
                const picked = (matchedCustomerPartner.vehicles || []).find((v) => v.plate === plateVal);
                updateActiveInvoice({
                  vehiclePlate: plateVal,
                  vehicleModel: picked?.model || vehicleModel,
                  vehicleOdoKm: picked?.currentOdoKm ? String(picked.currentOdoKm) : vehicleOdoKm,
                });
              }}
              options={[
                { value: '', label: 'Chọn xe đã lưu của khách...' },
                ...matchedCustomerPartner.vehicles.map((v) => ({
                  value: v.plate,
                  label: `${v.plate}${v.model ? ` • ${v.model}` : ''}${v.currentOdoKm ? ` (${v.currentOdoKm} km)` : ''}`,
                })),
              ]}
            />
          )}
          <div className="grid grid-cols-3 gap-1.5">
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Biển số xe</span>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => updateActiveInvoice({ vehiclePlate: e.target.value.toUpperCase() })}
                className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] font-mono uppercase text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Dòng xe</span>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => updateActiveInvoice({ vehicleModel: e.target.value })}
                className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">ODO (km)</span>
              <input
                type="number"
                min="0"
                value={vehicleOdoKm}
                onChange={(e) => updateActiveInvoice({ vehicleOdoKm: e.target.value })}
                className="w-full h-7 px-2 rounded border border-slate-200 bg-white text-[11px] text-right tabular-nums text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
          </div>
        </div>
      )}

      {(activeCustomerGroup || loyaltySummary.enabled) && (customerName.trim() || customerPhone.trim() || matchedCustomerPartner) && (
        <div className="space-y-1 text-[11px]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {activeCustomerGroup && Number(activeCustomerGroup.discountPercent) > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--fdl-primary-text)] font-medium">
                <Tag className="w-3 h-3 shrink-0" />
                <span>{activeCustomerGroup.name} (-{activeCustomerGroup.discountPercent}%)</span>
              </span>
            )}
            {loyaltySummary.enabled && (
              <div className="flex items-center gap-2.5 ml-auto flex-wrap">
                {matchedCustomerPartner && (
                  <span className="text-[11px] font-medium text-slate-900 tabular-nums">
                    Điểm hiện có: <strong className="font-mono text-[var(--fdl-primary-text)]">{loyaltySummary.availablePoints}</strong> điểm
                  </span>
                )}
                {loyaltySummary.pointsEarned > 0 && (
                  <span className="text-[11px] font-medium text-[var(--fdl-primary-text)] inline-flex items-center gap-1 tabular-nums">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>+{loyaltySummary.pointsEarned} điểm</span>
                  </span>
                )}
                {loyaltySummary.availablePoints >= (loyaltySummary.minRedeem || 10) && (
                  <label className="inline-flex items-center gap-1 cursor-pointer select-none text-[11px] font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={redeemPoints}
                      onChange={(e) =>
                        updateActiveInvoice({
                          redeemPoints: e.target.checked,
                          ...(e.target.checked ? { redeemFreeDrink: false } : {}),
                        })
                      }
                      className="w-3.5 h-3.5 accent-[var(--fdl-primary)]"
                    />
                    <span>Đổi {loyaltySummary.availablePoints} điểm</span>
                  </label>
                )}
              </div>
            )}
          </div>
          {loyaltySummary.enabled && (
            <div className="text-[11px] font-light text-slate-900 tabular-nums">
              Tích điểm: 1 điểm / {formatVnd(loyaltySummary.earnRate)}; đổi 1 điểm = {formatVnd(loyaltySummary.pointVal)}
            </div>
          )}
        </div>
      )}

      {matchedCustomerPartner && usableCustomerPackages.length > 0 && (
        <div className="border-l-2 border-[var(--fdl-primary)] pl-2.5 py-1 space-y-1">
          <div className="text-[11px] font-semibold text-slate-900">
            Thẻ liệu trình / Gói buổi
          </div>
          <div className="divide-y divide-slate-100">
            {usableCustomerPackages.map((pkg) => {
              const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
              const used = Math.max(0, Math.floor(Number(pkg.usedSessions) || 0));
              const queued = queuedRedeemByPkgId[pkg.id] || 0;
              const canDeduct = used + queued < total;
              return (
                <div key={pkg.id} className="py-1 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{pkg.packageName}</div>
                    <div className="text-[11px] font-light text-slate-900 tabular-nums">
                      {formatSessionProgressLabel(pkg, todayIso)}
                      {pkg.expiryDate ? ` • HSD: ${isoToVnDate(pkg.expiryDate)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canDeduct || checkInBusyPkgId === pkg.id}
                      onClick={() => handleInstantCheckInPackage(pkg)}
                      className="h-7 px-2.5 rounded-md bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold text-white whitespace-nowrap shrink-0 transition"
                    >
                      {checkInBusyPkgId === pkg.id ? 'Đang lưu...' : 'Check-in 1 chạm'}
                    </button>
                    <button
                      type="button"
                      disabled={!canDeduct}
                      onClick={() => handleRedeemSession(pkg)}
                      className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold text-[var(--fdl-primary-text)] whitespace-nowrap shrink-0 transition"
                    >
                      Trừ 1 buổi
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {customerDropdownOpen && customerPartners.length > 0 && (
        <div className="absolute left-0 right-0 top-14 z-30 max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg p-1">
          {customerPartners
            .filter((p) => {
              const q = customerName.trim().toLowerCase();
              return !q || String(p.name || '').toLowerCase().includes(q) || String(p.phone || '').includes(q);
            })
            .slice(0, 6)
            .map((p) => {
              const grp = resolvedCustomerGroups.find((g) => g.id === (p.groupId || p.customerGroupId));
              return (
                <button
                  key={p.id}
                  type="button"
                  onMouseDown={() => {
                    const grpDisc = Number(grp?.discountPercent) || 0;
                    const patch = {
                      customerId: p.id,
                      customerName: p.name || '',
                      customerPhone: p.phone || '',
                      shippingAddress:
                        composeFullAddress(p.address, p.ward, p.province) ||
                        activeInvoice.shippingAddress ||
                        '',
                      shippingProvince: p.province || activeInvoice.shippingProvince || '',
                      shippingWard: p.ward || activeInvoice.shippingWard || '',
                      shippingAddressDetail: p.address || activeInvoice.shippingAddressDetail || '',
                      customerGroupId: grp?.id || '',
                      customerGroupDiscount: grpDisc,
                    };
                    if (grpDisc > 0 && !activeInvoice.promoId && !activeInvoice.discount) {
                      patch.discountType = 'percent';
                      patch.discount = grpDisc;
                      patch.discountReason = `Chiết khấu ${grp.name}`;
                    }
                    const firstVeh = Array.isArray(p.vehicles) ? p.vehicles[0] : null;
                    if (firstVeh) {
                      patch.vehiclePlate = firstVeh.plate || '';
                      patch.vehicleModel = firstVeh.model || '';
                      patch.vehicleOdoKm = firstVeh.currentOdoKm ? String(firstVeh.currentOdoKm) : '';
                    }
                    const latestUtil = Array.isArray(p.utilityMeterReadings) ? p.utilityMeterReadings[0] : null;
                    if (latestUtil) {
                      patch.utilityMeterReading = {
                        ...utilityMeterReading,
                        electricStart: Number(latestUtil.electricEnd) || 0,
                        electricEnd: Number(latestUtil.electricEnd) || 0,
                        electricRate: Number(latestUtil.electricRate) || 3500,
                        waterStart: Number(latestUtil.waterEnd) || 0,
                        waterEnd: Number(latestUtil.waterEnd) || 0,
                        waterRate: Number(latestUtil.waterRate) || 15000,
                      };
                    }
                    updateActiveInvoice(patch);
                    setCustomerDropdownOpen(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md hover:bg-[var(--fdl-primary-soft)] flex items-center justify-between text-xs text-left"
                >
                  <span className="font-medium text-slate-900 truncate">
                    {p.name}
                    {grp && Number(grp.discountPercent) > 0 ? ` (${grp.name})` : ''}
                  </span>
                  <span className="font-mono text-[11px] font-light text-slate-900">{p.phone || p.id}</span>
                </button>
              );
            })}
        </div>
      )}
    </div>
  );

  const renderPaymentPanelBody = (spacious = false) => (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-slate-100 p-0.5">
        {(spacious ? PAYMENT_OPTIONS_SHORT : PAYMENT_OPTIONS_SHORT).map((pm) => {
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

      {paymentMethod === 'cash' && amountDue > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[11px] font-medium text-slate-900">Khách đưa</span>
            <div className="relative w-40">
              <input
                type="text"
                inputMode="numeric"
                value={formatDigits(cashGiven)}
                onChange={(e) => updateActiveInvoice({ cashGiven: parseDigits(e.target.value) })}
                className="w-full h-9 pl-2.5 pr-6 text-right rounded-lg border border-slate-200 bg-white text-base lg:text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-light text-slate-900">đ</span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {getSmartCashSuggestions(amountDue).map((amt, idx) => (
              <button
                key={amt}
                type="button"
                onClick={() => updateActiveInvoice({ cashGiven: String(amt) })}
                className="h-8 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 tabular-nums transition"
              >
                {idx === 0 ? 'Đủ' : `${new Intl.NumberFormat('vi-VN').format(amt / 1000)}k`}
              </button>
            ))}
          </div>
          {cashGivenNum > 0 && (
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <span className="text-slate-900 font-light">Tiền thừa trả khách</span>
              <span
                className={
                  'text-sm font-bold text-emerald-700 tabular-nums' // semantic-status
                }
              >
                {formatVnd(cashChange)}
              </span>
            </div>
          )}
        </div>
      )}

      {paymentMethod === 'vietqr' &&
        (amountDue <= 0 ? (
          <div className="py-6 text-center text-xs font-light text-slate-900 border border-dashed border-slate-200 rounded-lg">
            {totals.total <= 0 ? 'Thêm sản phẩm vào đơn để hiện mã VietQR' : 'Đơn đã được cọc / đổi điểm đủ 0đ'}
          </div>
        ) : qrUrl ? (() => {
          const bankInfo = findBankByBin(workspace?.bankBin);
          const bankName = bankInfo?.shortName || bankInfo?.name || workspace?.bankName || 'Ngân hàng';
          const accountName = normalizeVietQrName(workspace?.accountName || '', { trim: true });
          return (
            <div className="pt-1 text-center space-y-2">
              {vietqrPaidNotice && vietqrPaidNotice.orderCode === draftOrderCode && (
                <div
                  className={
                    'flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-left' // semantic-status
                  }
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={
                        'w-4 h-4 text-emerald-600 shrink-0' // semantic-status
                      }
                    />
                    <div className="min-w-0">
                      <div
                        className={
                          'text-xs font-semibold text-emerald-800' // semantic-status
                        }
                      >
                        Đã nhận tiền VietQR ({formatVnd(vietqrPaidNotice.amount)})
                      </div>
                      {vietqrPaidNotice.ref && (
                        <div
                          className={
                            'text-[11px] font-mono text-emerald-700 truncate' // semantic-status
                          }
                        >
                          Mã GD: {vietqrPaidNotice.ref}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <div className="mx-auto w-fit p-1 bg-white">
                <img
                  src={qrUrl.replace('-compact2.png', '-qr_only.png')}
                  alt="VietQR"
                  className={`${spacious ? 'w-44 h-44' : 'w-32 h-32'} object-contain`}
                />
              </div>
              <div className="text-[11px] font-medium text-slate-900">
                {bankName}
                {workspace?.accountNo ? <span className="font-mono font-semibold"> • {workspace.accountNo}</span> : null}
                {accountName ? ` • ${accountName}` : null}
              </div>
              <div className="text-[11px] font-light text-slate-900">
                Nội dung CK: <span className="font-mono font-semibold">{draftOrderCode}</span>
              </div>
            </div>
          );
        })() : (
          <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
            Chưa cài số tài khoản VietQR.
            {roleMode === 'owner' && onGoSettings && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => requestPosExit(() => onGoSettings('payment'))}
                  className="underline font-semibold text-[var(--fdl-primary-text)]"
                >
                  Cài đặt ngay
                </button>
              </>
            )}
          </div>
        ))}

      {paymentMethod === 'card' && (
        <div className="border-l-2 border-slate-300 pl-3 py-2 text-xs text-slate-900">
          Thu qua máy quẹt thẻ / POS ngân hàng số tiền <strong className="tabular-nums">{formatVnd(amountDue)}</strong>.
        </div>
      )}

      {paymentMethod === 'debt' && (
        <div className="border-l-2 border-amber-500 pl-3 py-2 text-xs text-slate-900">
          Khách mua chịu số tiền <strong className="tabular-nums">{formatVnd(amountDue)}</strong> sẽ tự động ghi vào <strong>Công nợ KH &amp; NCC</strong>. Vui lòng nhập Tên hoặc SĐT khách.
        </div>
      )}
    </div>
  );

  const vatEnabled = Boolean(
    activeInvoice.vatEnabled ||
      restaurantExtras?.taxCode ||
      restaurantExtras?.companyName ||
      restaurantExtras?.vatEmail ||
      Number(restaurantExtras?.vatPct) > 0
  );

  const renderStep2OrderDetails = () => (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-2">
        <div className="flex-1 min-w-0">
          <span className="block text-[11px] font-medium text-slate-900 mb-0.5">Mã Booking / Đặt lịch</span>
          <BookingPickerButton
            bookings={bookings}
            selectedBookingId={bookingId}
            selectedBookingCode={activeInvoice.bookingCode || ''}
            usedBookingIds={usedBookingIds}
            onApplyBooking={handleApplyBooking}
            onClearBooking={() =>
              updateActiveInvoice({
                bookingId: '',
                bookingCode: '',
                depositApplied: 0,
              })
            }
          />
        </div>
        {showPagerInput && (
          <label className="w-28 shrink-0 block">
            <span className="block text-[11px] font-medium text-slate-900 mb-0.5">Số thẻ / Pager</span>
            <input
              type="text"
              maxLength={16}
              value={pagerNumber}
              onChange={(e) => updateActiveInvoice({ pagerNumber: e.target.value.slice(0, 16) })}
              className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </label>
        )}
      </div>

      {isSpa && (
        <div className={posMode === 'table' ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'space-y-2'}>
          {posMode === 'table' && (
            <div>
              <div className="flex items-center justify-between gap-1.5 mb-0.5">
                <span className="text-[11px] font-light text-slate-900">Chọn giường</span>
                <button
                  type="button"
                  onClick={() => {
                    if (canUseTableMode) {
                      setPosMode('table');
                    } else {
                      setTableMapDrawerOpen(true);
                    }
                  }}
                  className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
                >
                  {spotLabels.mapLabel}
                </button>
              </div>
              <SaasSelect
                value={activeInvoice.tableName || ''}
                onChange={(val) => updateActiveInvoice({ tableName: val })}
                options={[
                  { value: '', label: spotLabels.emptyLabel },
                  ...TABLE_PRESETS.map((t) => ({ value: t, label: t })),
                ]}
                accentColor="var(--fdl-primary, #334155)"
                dropUp
              />
            </div>
          )}
          <div>
            <span className="block text-[11px] font-light text-slate-900 mb-0.5">KTV thực hiện</span>
            <SaasSelect
              value={ktvId}
              onChange={(val) => {
                const picked = activeEmployees.find((emp) => emp.id === val);
                updateActiveInvoice({
                  ktvId: val,
                  ktvName: picked ? picked.name || picked.id : '',
                });
              }}
              options={[
                { value: '', label: 'Chưa chọn KTV' },
                ...activeEmployees.map((emp) => ({
                  value: emp.id,
                  label: emp.role ? `${emp.name} — ${emp.role}` : emp.name,
                })),
              ]}
              accentColor="var(--fdl-primary, #334155)"
              dropUp
            />
          </div>
        </div>
      )}

      <label className="block">
        <span className="block text-[11px] font-medium text-slate-900 mb-0.5">Ghi chú đơn hàng</span>
        <input
          type="text"
          value={orderNote}
          onChange={(e) => updateActiveInvoice({ orderNote: e.target.value })}
          className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
        />
      </label>

      <div className="pt-1 border-t border-slate-100 space-y-2">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
          <input
            type="checkbox"
            checked={vatEnabled}
            onChange={(e) => {
              const nextOn = e.target.checked;
              updateActiveInvoice({
                vatEnabled: nextOn,
                restaurantExtras: nextOn
                  ? { ...(restaurantExtras || {}) }
                  : restaurantExtras
                  ? { ...restaurantExtras, taxCode: '', companyName: '', vatEmail: '', vatPct: 0 }
                  : null,
              });
            }}
            className="w-4 h-4 accent-[var(--fdl-primary)] rounded"
          />
          <span className="text-xs font-medium text-slate-900">Xuất hóa đơn VAT</span>
        </label>

        {vatEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Mã số thuế (MST)</span>
              <input
                type="text"
                value={restaurantExtras?.taxCode || ''}
                onChange={(e) =>
                  updateActiveInvoice({
                    vatEnabled: true,
                    restaurantExtras: { ...(restaurantExtras || {}), taxCode: e.target.value },
                  })
                }
                className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Email nhận HĐĐT</span>
              <input
                type="email"
                value={restaurantExtras?.vatEmail || ''}
                onChange={(e) =>
                  updateActiveInvoice({
                    vatEnabled: true,
                    restaurantExtras: { ...(restaurantExtras || {}), vatEmail: e.target.value },
                  })
                }
                className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Tên công ty</span>
              <input
                type="text"
                value={restaurantExtras?.companyName || ''}
                onChange={(e) =>
                  updateActiveInvoice({
                    vatEnabled: true,
                    restaurantExtras: { ...(restaurantExtras || {}), companyName: e.target.value },
                  })
                }
                className="w-full h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
          </div>
        )}
      </div>

      {(posFeatures.enableTicketFlow || ticketEnabled) && !preset?.enableTicketFlow && (
        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
          <span className="text-[11px] font-medium text-slate-900">Phiếu nhận – Hẹn trả</span>
          <input
            type="checkbox"
            checked={ticketEnabled}
            onChange={(e) => updateActiveInvoice({ ticketEnabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[var(--fdl-primary)]"
          />
        </label>
      )}

      {(preset?.enableTicketFlow || ticketEnabled) && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-900">Phiếu nhận – Hẹn trả</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateActiveInvoice({ returnDate: offsetVnDate(0), ticketEnabled: true })}
                className="h-7 px-2 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => updateActiveInvoice({ returnDate: offsetVnDate(1), ticketEnabled: true })}
                className="h-7 px-2 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
              >
                Ngày mai
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Ngày hẹn trả</span>
              <div className="relative w-full h-8 lg:h-7 px-2 rounded border border-slate-200 bg-white flex items-center justify-between text-xs tabular-nums">
                <span className={returnDate ? 'text-slate-900 font-medium' : 'text-slate-400'}>
                  {returnDate || 'dd/mm/yyyy'}
                </span>
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <input
                  type="date"
                  value={vnDateToIso(returnDate)}
                  onChange={(e) =>
                    updateActiveInvoice({
                      returnDate: isoToVnDate(e.target.value),
                      ticketEnabled: true,
                    })
                  }
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
            <div>
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Giờ hẹn trả</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={5}
                value={returnTime}
                onChange={(e) =>
                  updateActiveInvoice({
                    returnTime: e.target.value.replace(/[^\d:]/g, '').slice(0, 5),
                    ticketEnabled: true,
                  })
                }
                className="w-full h-8 lg:h-7 px-2 rounded border border-slate-200 bg-white text-base lg:text-xs font-mono text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
          <label className="block">
            <span className="block text-[11px] font-light text-slate-900 mb-0.5">Tình trạng đồ nhận / Ghi chú kỹ thuật</span>
            <input
              type="text"
              maxLength={500}
              value={conditionNotes}
              onChange={(e) =>
                updateActiveInvoice({
                  conditionNotes: e.target.value.slice(0, 500),
                  ticketEnabled: true,
                })
              }
              className="w-full h-8 lg:h-7 px-2.5 rounded border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </label>
        </div>
      )}

      {(posFeatures.sampleImage === true || posFeatures.enableGiftCard || giftCardEnabled) && (
        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
          <span className="text-[11px] font-medium text-slate-900">
            {posFeatures.sampleImage === true ? 'Ảnh mẫu thành phẩm & Thiệp chúc' : 'Thiệp chúc & Lời nhắn'}
          </span>
          <input
            type="checkbox"
            checked={giftCardEnabled}
            onChange={(e) => updateActiveInvoice({ giftCardEnabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[var(--fdl-primary)]"
          />
        </label>
      )}

      {giftCardEnabled && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          {(posFeatures.sampleImage === true || Boolean(sampleImageUrl)) && (
          <div className="flex items-center gap-2">
            {sampleImageUrl && (
              <img src={sampleImageUrl} alt="" className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />
            )}
            <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <Camera className="w-3.5 h-3.5 text-slate-500" />
              <span>{sampleImageUrl ? 'Đổi ảnh mẫu' : 'Tải ảnh mẫu thành phẩm'}</span>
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
                    updateActiveInvoice({ sampleImageUrl: dataUrl, giftCardEnabled: true });
                  } catch (err) {
                    const rec = captureSessionError({
                      category: 'runtime',
                      error: err,
                      action: 'pos_compress_sample_image',
                      tab: 'pos',
                    });
                    showPosToast(translateAppError(err, 'Không thể tải ảnh mẫu.'), 5500, rec);
                  }
                }}
              />
            </label>
            {sampleImageUrl && (
              <button
                type="button"
                onClick={() => updateActiveInvoice({ sampleImageUrl: '' })}
                className="text-[11px] font-medium text-rose-600 hover:underline"
              >
                Xóa ảnh
              </button>
            )}
          </div>
          )}
          <label className="block">
            <span className="block text-[11px] font-light text-slate-900 mb-0.5">Nội dung thiệp chúc / lời nhắn</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={giftCardNote}
              onChange={(e) => updateActiveInvoice({ giftCardNote: e.target.value.slice(0, 1000), giftCardEnabled: true })}
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white text-base lg:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </label>
        </div>
      )}

      {(posFeatures.enableContractMilestones || contractEnabled) && (
        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
          <span className="text-[11px] font-medium text-slate-900">Hợp đồng &amp; Thu theo đợt</span>
          <input
            type="checkbox"
            checked={contractEnabled}
            onChange={(e) => {
              const nextOn = e.target.checked;
              updateActiveInvoice({
                contractEnabled: nextOn,
                ...(nextOn && contractMilestones.length === 0
                  ? {
                      progressStage: 'deposit',
                      contractMilestones: buildDefaultContractMilestones(totals.total, depositApplied),
                    }
                  : {}),
              });
            }}
            className="w-3.5 h-3.5 accent-[var(--fdl-primary)]"
          />
        </label>
      )}

      {contractEnabled && (
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-900">Tiến độ hợp đồng</span>
            <div className="w-40">
              <SaasSelect
                value={progressStage}
                onChange={(v) => updateActiveInvoice({ progressStage: v })}
                options={CONTRACT_PROGRESS_STAGES}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            {contractMilestones.map((ms, idx) => (
              <div key={ms.id || idx} className="grid grid-cols-12 gap-1.5 items-center">
                <input
                  type="text"
                  aria-label="Tên đợt thu"
                  value={ms.name || ''}
                  onChange={(e) =>
                    updateActiveInvoice({
                      contractMilestones: contractMilestones.map((it, i) =>
                        i === idx ? { ...it, name: e.target.value } : it
                      ),
                    })
                  }
                  className="col-span-5 h-7 px-2 rounded border border-slate-200 text-base lg:text-xs"
                />
                <input
                  type="number"
                  min="0"
                  aria-label="Số tiền đợt thu"
                  value={ms.amount ?? 0}
                  onChange={(e) =>
                    updateActiveInvoice({
                      contractMilestones: contractMilestones.map((it, i) =>
                        i === idx ? { ...it, amount: Math.max(0, Number(e.target.value) || 0) } : it
                      ),
                    })
                  }
                  className="col-span-4 h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                />
                <input
                  type="text"
                  aria-label="Hạn thu"
                  value={ms.dueDate || ''}
                  onChange={(e) =>
                    updateActiveInvoice({
                      contractMilestones: contractMilestones.map((it, i) =>
                        i === idx ? { ...it, dueDate: e.target.value } : it
                      ),
                    })
                  }
                  className="col-span-2 h-7 px-1.5 rounded border border-slate-200 text-base lg:text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateActiveInvoice({
                      contractMilestones: contractMilestones.filter((_, i) => i !== idx),
                    })
                  }
                  className="col-span-1 h-7 rounded text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                updateActiveInvoice({
                  contractMilestones: [
                    ...contractMilestones,
                    {
                      id: `MS-${Date.now().toString().slice(-4)}-${contractMilestones.length + 1}`,
                      name: `Đợt ${contractMilestones.length + 1}`,
                      amount: 0,
                      dueDate: '',
                      status: 'pending',
                      paidAmount: 0,
                      paidAt: '',
                      txnId: '',
                    },
                  ],
                })
              }
              className="h-7 px-2.5 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              + Thêm đợt thu
            </button>
            <button
              type="button"
              onClick={() =>
                updateActiveInvoice({
                  contractMilestones: buildDefaultContractMilestones(totals.total, depositApplied),
                })
              }
              className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              Tạo lại 3 đợt chuẩn
            </button>
          </div>
        </div>
      )}

      {(posFeatures.enableUtilityMeter || utilityMeterEnabled) && (
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
            <span className="text-[11px] font-semibold text-slate-900">Chốt chỉ số Điện – Nước</span>
            <input
              type="checkbox"
              checked={utilityMeterEnabled}
              onChange={(e) => updateActiveInvoice({ utilityMeterEnabled: e.target.checked })}
              className="w-3.5 h-3.5 accent-[var(--fdl-primary)]"
            />
          </label>
          {utilityMeterEnabled && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <span className="block text-[11px] font-light text-slate-900">Điện cũ</span>
                  <input
                    type="number"
                    min="0"
                    value={utilityMeterReading.electricStart ?? 0}
                    onChange={(e) =>
                      updateActiveInvoice({
                        utilityMeterReading: { ...utilityMeterReading, electricStart: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-light text-slate-900">Điện mới</span>
                  <input
                    type="number"
                    min="0"
                    value={utilityMeterReading.electricEnd ?? 0}
                    onChange={(e) =>
                      updateActiveInvoice({
                        utilityMeterReading: { ...utilityMeterReading, electricEnd: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-light text-slate-900">Giá/kWh</span>
                  <input
                    type="number"
                    min="0"
                    value={utilityMeterReading.electricRate ?? 3500}
                    onChange={(e) =>
                      updateActiveInvoice({
                        utilityMeterReading: { ...utilityMeterReading, electricRate: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <span className="block text-[11px] font-light text-slate-900">Nước cũ</span>
                  <input
                    type="number"
                    min="0"
                    value={utilityMeterReading.waterStart ?? 0}
                    onChange={(e) =>
                      updateActiveInvoice({
                        utilityMeterReading: { ...utilityMeterReading, waterStart: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-light text-slate-900">Nước mới</span>
                  <input
                    type="number"
                    min="0"
                    value={utilityMeterReading.waterEnd ?? 0}
                    onChange={(e) =>
                      updateActiveInvoice({
                        utilityMeterReading: { ...utilityMeterReading, waterEnd: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-light text-slate-900">Giá/m³</span>
                  <input
                    type="number"
                    min="0"
                    value={utilityMeterReading.waterRate ?? 15000}
                    onChange={(e) =>
                      updateActiveInvoice({
                        utilityMeterReading: { ...utilityMeterReading, waterRate: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full h-7 px-2 rounded border border-slate-200 text-base lg:text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              {!utilityMeterComputed.valid ? (
                <div className="border-l-2 border-rose-500 pl-2 py-0.5 text-[11px] text-rose-600">
                  {utilityMeterComputed.error}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                  <span className="text-slate-900 tabular-nums">
                    Điện {utilityMeterComputed.electricUsage}kWh + Nước {utilityMeterComputed.waterUsage}m³ ={' '}
                    <strong className="text-[var(--fdl-primary-text)]">{formatVnd(utilityMeterComputed.totalAmount)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={applyUtilityFeeToCart}
                    className="h-7 px-2.5 rounded border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] shrink-0"
                  >
                    Cộng vào hóa đơn
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {(isSerialWarrantyActive || tradeInCreditVal > 0) && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          {isSerialWarrantyActive && (
            <SerialTradeInHelper
              products={products}
              onSelectSerial={(prod, serialObj) => addToCart(prod, null, [], serialObj?.code || '')}
              onApplyTradeIn={(credit) => {
                updateActiveInvoice({ tradeInCredit: credit });
                showPosToast(
                  `Đã áp dụng Thu cũ "${credit.model}": -${formatVnd(credit.valuation)}`,
                  3500
                );
              }}
            />
          )}
          {tradeInCreditVal > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px] border-l-2 border-[var(--fdl-primary)] pl-2.5 py-0.5">
              <span className="text-slate-800 truncate">
                Thu cũ: <strong>{tradeInCredit?.model}</strong>
                {tradeInCredit?.imei ? ` (${tradeInCredit.imei})` : ''} •{' '}
                <strong className="text-[var(--fdl-primary-text)] tabular-nums">
                  -{formatVnd(tradeInCreditVal)}
                </strong>
              </span>
              <button
                type="button"
                aria-label="Xóa thu cũ"
                onClick={() => updateActiveInvoice({ tradeInCredit: null })}
                className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderStep3DiscountAndExtras = () => {
    const cleanPeople = Math.max(2, Number(splitBillPeople) || 2);
    const perPerson = Math.round(amountDue / cleanPeople);
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-3 gap-2 items-end">
          <div>
            <span className="h-5 flex items-center text-[11px] font-light text-slate-900 mb-1">Khuyến mãi</span>
            <SaasSelect
              value={promoId}
              onChange={handleSelectPromo}
              options={PROMO_PRESETS.map((pr) => ({ value: pr.id, label: pr.label }))}
              accentColor="var(--fdl-primary, #334155)"
              dropUp
            />
          </div>
          <label className="block">
            <span className="h-5 flex items-center justify-between text-[11px] font-light text-slate-900 mb-1">
              <span>Giảm giá</span>
              {!promoId && (
                <span className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 leading-none">
                  {[
                    { id: 'amount', label: 'đ' },
                    { id: 'percent', label: '%' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateActiveInvoice({
                          promoId: '',
                          discountType: opt.id,
                          discount:
                            opt.id === 'percent'
                              ? Math.min(100, Number(discount) || 0)
                              : discount,
                        })
                      }
                      className={`px-1.5 py-0.5 rounded text-[11px] leading-none font-semibold transition ${
                        discountType === opt.id
                          ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </span>
              )}
            </span>
            <input
              type="text"
              inputMode="numeric"
              readOnly={Boolean(promoId)}
              title={promoId ? 'Đang áp dụng Mã khuyến mãi — chọn lại "Không KM" để nhập giảm giá tay' : undefined}
              value={discountType === 'percent' ? discount || '' : formatDigits(discount)}
              onChange={(e) => {
                if (promoId) return;
                const num = Number(parseDigits(e.target.value)) || 0;
                updateActiveInvoice({
                  promoId: '',
                  discount: discountType === 'percent' ? Math.min(100, num) : num,
                });
              }}
              className={`w-full h-9 lg:h-8 px-2 text-right rounded border border-slate-200 text-base lg:text-xs tabular-nums focus:outline-none ${
                promoId
                  ? 'bg-slate-50 text-slate-600 cursor-not-allowed'
                  : 'bg-white text-slate-900 focus:border-[var(--fdl-primary)]'
              }`}
            />
          </label>
          <label className="block">
            <span className="h-5 flex items-center text-[11px] font-light text-slate-900 mb-1">Phụ thu (đ)</span>
            <input
              type="text"
              inputMode="numeric"
              value={formatDigits(surcharge)}
              onChange={(e) => updateActiveInvoice({ surcharge: Number(parseDigits(e.target.value)) || 0 })}
              className="w-full h-9 lg:h-8 px-2 text-right rounded border border-slate-200 bg-white text-base lg:text-xs text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </label>
        </div>

        {workspace?.buffetMode === true && (
          <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Số vé Buffet</span>
              <input
                type="number"
                min="0"
                value={restaurantExtras?.buffetAdults ?? 0}
                onChange={(e) =>
                  updateActiveInvoice({
                    restaurantExtras: {
                      ...(restaurantExtras || {}),
                      buffetAdults: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-full h-9 lg:h-8 px-2 rounded border border-slate-200 bg-white text-base lg:text-xs text-right tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Phí phục vụ (%)</span>
              <input
                type="number"
                min="0"
                max="30"
                value={restaurantExtras?.serviceChargePct ?? 0}
                onChange={(e) =>
                  updateActiveInvoice({
                    restaurantExtras: {
                      ...(restaurantExtras || {}),
                      serviceChargePct: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                    },
                  })
                }
                className="w-full h-9 lg:h-8 px-2 rounded border border-slate-200 bg-white text-base lg:text-xs text-right tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Phụ thu VIP (đ)</span>
              <input
                type="number"
                min="0"
                value={restaurantExtras?.vipSurcharge ?? 0}
                onChange={(e) =>
                  updateActiveInvoice({
                    restaurantExtras: {
                      ...(restaurantExtras || {}),
                      vipSurcharge: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-full h-9 lg:h-8 px-2 rounded border border-slate-200 bg-white text-base lg:text-xs text-right tabular-nums"
              />
            </label>
          </div>
        )}

        <div className="pt-1 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSplitBillOpen((v) => !v)}
            className={`min-h-[36px] h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              splitBillOpen
                ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Chia bill nhóm</span>
          </button>
          {vatEnabled && (
            <span className="text-[11px] font-medium text-[var(--fdl-primary-text)]">
              Đã bật xuất hóa đơn VAT
            </span>
          )}
        </div>

        {splitBillOpen && (
          <div className="pt-2 border-t border-slate-100 flex items-end gap-2">
            <label className="w-24 block shrink-0">
              <span className="block text-[11px] font-light text-slate-900 mb-0.5">Số người</span>
              <input
                type="number"
                min="2"
                max="50"
                value={splitBillPeople}
                onChange={(e) => setSplitBillPeople(Math.max(2, Number(e.target.value) || 2))}
                className="w-full h-9 lg:h-8 px-2 rounded border border-slate-200 bg-white text-base lg:text-xs text-right tabular-nums"
              />
            </label>
            <div className="flex-1 text-xs pb-1.5">
              <span className="text-slate-600">Mỗi người: </span>
              <strong className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                {formatVnd(perPerson)}
              </strong>
            </div>
            <button
              type="button"
              onClick={() =>
                showPosToast(`Chia đều cho ${cleanPeople} người: ${formatVnd(perPerson)}/người`, 4500)
              }
              className="h-9 lg:h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
            >
              Áp dụng chia
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderOrderOptions = () => (
    <div className="space-y-3">
      {renderStep3DiscountAndExtras()}
      {renderStep2OrderDetails()}
    </div>
  );

  const renderTotalsSummary = () => (
    <div className="space-y-1 text-xs">
      <div className="flex items-center justify-between text-slate-900 font-light">
        <span>
          Tạm tính ({totalCartQty} {preset?.itemNoun || 'sản phẩm'})
        </span>
        <span className="font-medium text-slate-900 tabular-nums">{formatVnd(totals.subtotal)}</span>
      </div>
      {(totals.discount > 0 ||
        loyaltySummary.pointsDiscountAmount > 0 ||
        totals.surcharge > 0 ||
        depositApplied > 0 ||
        tradeInCreditVal > 0) && (
        <div className="flex items-center justify-between text-[11px] text-slate-700 tabular-nums">
          <span>Giảm / Phụ thu</span>
          <span>
            {totals.discount + loyaltySummary.pointsDiscountAmount > 0
              ? `-${formatVnd(totals.discount + loyaltySummary.pointsDiscountAmount)} `
              : ''}
            {totals.surcharge > 0 ? `+${formatVnd(totals.surcharge)} ` : ''}
            {depositApplied > 0 ? `(Cọc -${formatVnd(depositApplied)}) ` : ''}
            {tradeInCreditVal > 0 ? `(Thu cũ -${formatVnd(tradeInCreditVal)})` : ''}
          </span>
        </div>
      )}
      <div className="flex items-baseline justify-between pt-1.5 border-t border-slate-200">
        <span className="text-xs font-semibold text-slate-900">
          {depositApplied > 0 || loyaltySummary.pointsDiscountAmount > 0 || tradeInCreditVal > 0
            ? 'Còn phải thu'
            : 'Tổng thanh toán'}
        </span>
        <span className="text-base font-bold text-slate-900 tabular-nums">{formatVnd(amountDue)}</span>
      </div>
    </div>
  );

  const renderDiscountAndTotals = (compact = false) => (
    <div className={`space-y-2 ${compact ? '' : 'pt-2 border-t border-slate-100'}`}>
      {renderOrderOptions()}
      {renderTotalsSummary()}
    </div>
  );

  const getCompactInvoiceTabLabel = (inv, idx) => {
    const cleanTable = String(inv?.tableName || '').trim();
    if (cleanTable) return cleanTable;
    const stripped = String(inv?.label || '').replace(/^Hóa đơn\s*/i, '').trim();
    return stripped ? `Đơn ${stripped}` : `Đơn ${idx + 1}`;
  };

  const renderHoldOrderTabs = () => (
    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1" data-tour="pos-hold">
      {invoices.map((inv, idx) => {
        const active = inv.id === activeInvoice.id;
        const tabText = getCompactInvoiceTabLabel(inv, idx);
        return (
          <div
            key={inv.id}
            className={`h-7 rounded-md border inline-flex items-center text-xs font-medium transition shrink-0 ${
              active
                ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveInvoiceId(inv.id)}
              aria-label={inv.tableName ? inv.tableName : inv.label}
              className="h-full px-2.5 inline-flex items-center whitespace-nowrap"
            >
              <span className="tabular-nums">{tabText}</span>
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
        aria-label="Thêm đơn"
        title="Thêm đơn"
        className="h-7 w-7 rounded-md border border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shrink-0 transition"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const showPortalManagement = Boolean(
    canEnterManagement && (typeof onSwitchTab === 'function' || typeof onExitPos === 'function')
  );
  const showPortalPos = roleMode !== 'kitchen';
  const showPortalKitchen = Boolean(
    showKitchenBarUi &&
      roleMode !== 'staff' &&
      hasPermission(roleMode, 'view_kitchen', rolePermissions) &&
      (typeof onSwitchTab === 'function' || typeof onGoKitchen === 'function')
  );
  const planSummaryLabel =
    planSummary?.topbarLabel ||
    workspace?.planName ||
    (limits?.label ? `Gói ${limits.label}` : 'Gói hiện tại');

  const unifiedShopSubtitle =
    shopBrand?.tagline ||
    workspace?.tagline ||
    preset?.shortDesc ||
    preset?.name ||
    'Quản lý bán hàng, kho và tài chính';

  const posModeOptions = useMemo(
    () => [
      { value: 'standard', label: 'Bán thường' },
      { value: 'delivery', label: 'Bán giao hàng' },
      ...(canUseTableMode ? [{ value: 'table', label: tableModeLabel }] : []),
    ],
    [canUseTableMode, tableModeLabel]
  );

  const renderDesktopBottomFooter = () => {
    const footerIndustryName =
      String(workspace?.customIndustryName || '').trim() ||
      preset?.shortName ||
      preset?.name ||
      preset?.label ||
      'Bán hàng';
    const footerVersion = versionInfo?.currentCoreVer || 'v2.1.1';
    return (
    <footer
      data-tour="pos-modes"
      className="hidden lg:flex border-t border-slate-200 bg-white px-4 h-9 items-center justify-between gap-3 shrink-0"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 truncate max-w-[240px]"
          title={`${footerIndustryName} • ${footerVersion}`}
        >
          <span className="truncate">{footerIndustryName}</span>
          <span className="text-slate-300">•</span>
          <span className="font-mono text-slate-500 shrink-0">{footerVersion}</span>
        </span>

        <span className="text-slate-300">|</span>

        <div className="w-[148px] shrink-0">
          <SaasSelect
            value={posMode === 'delivery' ? 'delivery' : posMode === 'table' && canUseTableMode ? 'table' : 'standard'}
            onChange={(val) => setPosMode(val)}
            options={posModeOptions}
            size="sm"
            placement="top"
          />
        </div>

        <span className="text-slate-300">|</span>

        <button
          type="button"
          data-tour="pos-shift-btn"
          onClick={() => {
            setShiftClosingCash(String(shiftStats.expectedCash || 0));
            setShiftDrawerOpen(true);
          }}
          className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center gap-1.5 text-[11px] transition shrink-0"
          title="Mở / Chốt ca tại quầy"
        >
          {activeShift ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
              <span className="text-[var(--fdl-primary-text)] font-semibold">
                Ca mở: {activeShift.id}
              </span>
            </>
          ) : (
            <>
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="text-slate-900 font-medium">Mở ca</span>
            </>
          )}
        </button>
      </div>
    </footer>
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* SINGLE POS HEADER (h-11) */}
      <header className="h-11 border-b border-slate-200 bg-white px-3 sm:px-4 flex items-center justify-between gap-2 lg:grid lg:grid-cols-[1fr_minmax(260px,360px)_1fr] shrink-0">
        {/* Left: Logo + Tên cửa hàng + Mô tả tiệm đồng nhất */}
        <div
          className={`${
            mobileSearchExpanded ? 'hidden sm:flex' : 'flex'
          } items-center gap-2 min-w-0 max-w-[170px] sm:max-w-[220px] lg:max-w-none shrink-0`}
        >
          {shopLogoUrl && !logoError ? (
            <img
              src={shopLogoUrl}
              alt={displayShopName}
              onError={() => setLogoError(true)}
              className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-7 h-7 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] border border-[var(--fdl-primary-border)] flex items-center justify-center text-xs font-bold shrink-0">
              {String(displayShopName || 'F').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-[13px] font-semibold text-slate-900 truncate leading-tight">
              {displayShopName}
            </h1>
            <h2 className="hidden sm:block text-[11px] font-light text-slate-900 truncate leading-tight">
              {unifiedShopSubtitle}
            </h2>
          </div>
        </div>

        {/* Center: Tìm hàng hóa (F3) — expandable on < sm, centered on Desktop */}
        <div
          className={`relative ${
            mobileSearchExpanded
              ? 'flex flex-1 min-w-0 items-center gap-1.5 sm:block'
              : 'hidden sm:block flex-1 min-w-0 max-w-[240px] lg:max-w-[360px] lg:w-full mx-auto'
          }`}
        >
          <div className="relative flex-1 min-w-0">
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
              <div className="absolute left-0 top-10 z-50 w-80 max-w-[calc(100vw-24px)] max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 space-y-0.5">
                {filtered.slice(0, 8).map((p) => {
                  const rInfo = rentalAvailability.byProductId[p.id];
                  const showRental = isRentalStudio || (rInfo && rInfo.rentedQty > 0);
                  const quickEff = computeEffectiveProductAvailability(p, todayIso);
                  const quickOos = Boolean(quickEff.isOutOfStock);
                  const stockText = quickOos
                    ? 'Hết món'
                    : showRental && rInfo
                    ? `Còn ${rInfo.availableQty}/${rInfo.totalOwned}`
                    : `Tồn ${p.stock ?? 0}`;
                  return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={quickOos}
                    onMouseDown={() => {
                      addToCart(p);
                      setLocalQuery('');
                      setSearchOpen(false);
                      setMobileSearchExpanded(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-[var(--fdl-primary-soft)] disabled:opacity-45 flex items-center justify-between gap-2 text-left transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProductThumb item={p} sizeClass={isRentalStudio ? 'w-10 h-10 rounded-lg' : 'w-7 h-7'} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 truncate">{p.displayName || p.name}</div>
                        <div className="text-[11px] font-mono font-light text-slate-900">
                          {p.id} • {stockText}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                      {formatVnd(p.price)}
                    </span>
                  </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="py-4 text-center text-xs font-light text-slate-900">Không tìm thấy hàng hóa.</div>
                )}
              </div>
            )}
          </div>
          {mobileSearchExpanded && (
            <button
              type="button"
              onClick={() => {
                setMobileSearchExpanded(false);
                setSearchOpen(false);
              }}
              className="sm:hidden h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 shrink-0"
            >
              Đóng
            </button>
          )}
        </div>

        {/* Right: Mobile Search Icon, Hóa đơn cũ (lg+), Quản lý, Hỗ trợ (lg+), Avatar */}
        <div
          className={`${
            mobileSearchExpanded ? 'hidden sm:flex' : 'flex'
          } items-center gap-1.5 justify-end shrink-0`}
        >
          <button
            type="button"
            onClick={() => {
              setMobileSearchExpanded(true);
              setTimeout(() => searchInputRef.current?.focus(), 0);
            }}
            aria-label="Tìm hàng hóa"
            title="Tìm hàng hóa"
            className="sm:hidden w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shrink-0 transition"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setOldOrdersOpen(true)}
            className="hidden lg:inline-flex h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 items-center whitespace-nowrap transition"
          >
            <span>Hóa đơn cũ</span>
          </button>

          {canEnterManagement && onExitPos && (
            <button
              type="button"
              data-tour="pos-manager-btn"
              onClick={handleClickManagement}
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition"
            >
              <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
              <span>Quản lý</span>
            </button>
          )}

          {/* Support Dropdown (lg+ desktop; on < lg moved into Avatar menu) */}
          <div ref={supportRef} className="relative hidden lg:block">
            <button
              type="button"
              onClick={() => {
                setSupportOpen((v) => !v);
              }}
              aria-expanded={supportOpen}
              className={`group h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                supportOpen
                  ? 'border-slate-300 bg-slate-50 text-slate-900'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Hỗ trợ</span>
              <ChevronDown
                className={`w-3 h-3 text-slate-500 shrink-0 transition-transform duration-150 ${
                  supportOpen ? 'rotate-180 opacity-100' : 'opacity-70'
                }`}
              />
            </button>

            {supportOpen && (
              <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 space-y-0.5 animate-popover-in">
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenAssistant?.();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Hỏi nhanh Trợ lý</span>
                  </span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-mono font-medium text-slate-600">
                    Ctrl+/
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    setTourOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <span className="inline-flex items-center gap-2">
                    <HelpCircle className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Hướng dẫn nhanh POS</span>
                  </span>
                </button>
                <a
                  href="https://zalo.me/0938134576"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span>Zalo 1-1 • 0938.134.576</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)]">Trực tiếp</span>
                </a>
                <button
                  type="button"
                  onClick={handleOpenPosFeedbackDrawer}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Báo lỗi &amp; Góp ý</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <div className="px-2.5 py-1.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                    <Keyboard className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Phím tắt bàn phím</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-700">
                    <div className="flex items-center justify-between gap-1">
                      <span>Tìm hàng</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-700">F3</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span>Thanh toán</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-700">F9</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span>Toàn màn</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-700">F11</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span>Trợ lý</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-700">Ctrl+/</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1 col-span-2">
                      <span>Đóng hộp thoại / Menu</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-700">Esc</kbd>
                    </div>
                  </div>
                </div>
                <div className="my-1 border-t border-slate-100" />
                <a
                  href="https://www.ultraviewer.net/vi/download.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Monitor className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Tải UltraViewer</span>
                </a>
                <a
                  href="https://anydesk.com/en/downloads"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Monitor className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>Tải AnyDesk</span>
                </a>
              </div>
            )}
          </div>

          {/* Guest Controls / Compact User Avatar Dropdown */}
          {!user ? (
            <div className="flex items-center gap-1 shrink-0">
              {showPortalKitchen && (
                <button
                  type="button"
                  aria-label="Bếp / Bar"
                  title="Mở màn hình Bếp / Bar"
                  onClick={() =>
                    requestPosExit(() => (onGoKitchen ? onGoKitchen() : onSwitchTab?.('kitchen')))
                  }
                  className="h-8 px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                >
                  <ChefHat className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span className="hidden md:inline">Bếp / Bar</span>
                </button>
              )}
              {typeof onGoSettings === 'function' && (
                <button
                  type="button"
                  aria-label="Cài đặt"
                  title="Cài đặt"
                  onClick={() => requestPosExit(() => onGoSettings('hub'))}
                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 inline-flex items-center justify-center shrink-0 transition"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                </button>
              )}
              <button
                type="button"
                aria-label="Về trang chủ"
                title="Về trang chủ"
                onClick={() => {
                  if (typeof document !== 'undefined') {
                    document.documentElement.classList.remove('fdl-app-locked');
                    document.body.classList.remove('fdl-app-locked');
                    document.documentElement.style.overflow = '';
                    document.body.style.overflow = '';
                  }
                  if (typeof onBackToPortal === 'function') {
                    onBackToPortal();
                  } else if (typeof window !== 'undefined') {
                    try {
                      localStorage.removeItem('fdl_launch_ctx');
                      localStorage.removeItem('fdl_needs_onboarding');
                    } catch {}
                    window.location.assign('/');
                  }
                }}
                className="inline-flex items-center gap-1.5 h-8 px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap transition shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="hidden sm:inline">Về trang chủ</span>
              </button>
              <button
                type="button"
                onClick={() => (onOpenTrial ? onOpenTrial() : onSignInGoogle?.())}
                className="h-8 px-2 sm:px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition shrink-0"
              >
                <span>Đăng ký</span>
              </button>
            </div>
          ) : (
            <AccountPopover
              user={user}
              displayName={displayName}
              cleanIdentity={cleanIdentity}
              avatarInitials={avatarInitials}
              planSummary={planSummary || planSummaryLabel}
              quotaSummary={quotaSummary}
              planLabel={planSummaryLabel}
              trialState={planSummary?.trialState || null}
              quotaItems={quotaSummary?.items || null}
              roleMode={roleMode}
              roleLabel={roleLabel}
              activePortal="pos"
              canEnterManagement={showPortalManagement}
              canAccessPos={showPortalPos}
              canAccessKitchen={showPortalKitchen}
              pendingKitchenCount={activePendingKitchenCount}
              onBeforeSwitchPortal={requestPosExit}
              onGoManagement={() => (onExitPos ? onExitPos() : onSwitchTab?.('dashboard'))}
              onGoPos={() => {}}
              onGoKitchen={() => (onGoKitchen ? onGoKitchen() : onSwitchTab?.('kitchen'))}
              onOpenPricing={() => {
                if (typeof onOpenPricing === 'function') onOpenPricing();
                else if (typeof onGoSettings === 'function') onGoSettings('subscription');
              }}
              onOpenSettings={(subTab) => onGoSettings?.(subTab || 'hub')}
              onOpenWhatsNew={onOpenWhatsNew}
              onOpenFeedback={() => handleOpenPosFeedbackDrawer()}
              onInstallPwa={onInstallPwa}
              onSignOut={onSignOut}
              compactTrigger={true}
              onOpenStateChange={(isOpen) => {
                if (isOpen) setSupportOpen(false);
              }}
              mobileExtraActions={[
                ...(roleMode !== 'kitchen'
                  ? [
                      {
                        id: 'pos-shift',
                        label: activeShift ? `Chốt ca (${activeShift.id})` : 'Mở ca',
                        icon: Clock,
                        hasIndicator: Boolean(activeShift),
                        onClick: () => {
                          setShiftClosingCash(String(shiftStats.expectedCash || 0));
                          setShiftDrawerOpen(true);
                        },
                      },
                    ]
                  : []),
                {
                  id: 'pos-old-orders',
                  label: 'Hóa đơn cũ',
                  icon: Receipt,
                  onClick: () => setOldOrdersOpen(true),
                },
                {
                  id: 'pos-quick-tour',
                  label: 'Hướng dẫn nhanh POS',
                  icon: HelpCircle,
                  onClick: () => setTourOpen(true),
                },
              ]}
            />
          )}
        </div>
      </header>

      {/* KITCHEN READY BELL BANNER (XXI.6) */}
      {kitchenBellBanner && (
        <div
          role="status"
          className="border-b border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[var(--fdl-primary-text)] shrink-0" />
            <span className="text-xs font-semibold text-slate-900 truncate">
              {kitchenBellBanner.text}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setKitchenBellBanner(null)}
            className="h-7 px-2.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 shrink-0 transition"
          >
            Đóng
          </button>
        </div>
      )}

      {/* MOBILE & iPAD PORTRAIT (< lg) TOP SUB-BAR: Mode Selector + Single Hold Tabs Strip */}
      <div className="lg:hidden border-b border-slate-200 bg-white px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
        <div data-tour="pos-modes" className="w-36 shrink-0">
          <SaasSelect
            value={posMode === 'delivery' ? 'delivery' : posMode === 'table' && canUseTableMode ? 'table' : 'standard'}
            onChange={setPosMode}
            accentColor="var(--fdl-primary, #334155)"
            options={posModeOptions}
          />
        </div>
        {renderHoldOrderTabs()}
      </div>

      {/* SHIFT OPEN REMINDER BANNER (VIII.3 — lightweight non-blocking prompt) */}
      {!activeShift && !shiftPromptDismissed && (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50/75 px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
            <span className="text-xs font-medium text-slate-900 truncate">
              Chưa mở ca bán hàng — Vui lòng khai báo tiền mặt đầu két trước khi bán.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShiftDrawerOpen(true)}
              className="h-7 px-2.5 rounded-md bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold whitespace-nowrap transition"
            >
              Mở ca ngay
            </button>
            <button
              type="button"
              onClick={() => setShiftPromptDismissed(true)}
              aria-label="Ẩn nhắc mở ca"
              className="w-7 h-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-amber-100/70 inline-flex items-center justify-center transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* BODY BY MODE */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* MODE 1 & 2: BÁN THƯỜNG & THEO BÀN/PHÒNG/GIƯỜNG */}
        {(posMode === 'standard' || posMode === 'table') && (() => {
          const hideRetailStock = Boolean(
            posFeatures.tableServiceMode || posFeatures.fnbModifiers || showKitchenBarUi || isSpa
          );
          const renderStandardProductCatalog = () => (
            <div className="flex flex-1 min-h-0 overflow-hidden" data-tour="pos-mobile-rail">
              <nav
                aria-label="Danh mục sản phẩm"
                className="w-[84px] lg:w-[92px] shrink-0 border-r border-slate-200 bg-slate-50/70 overflow-y-auto no-scrollbar divide-y divide-slate-100"
              >
                {categories.map((c) => {
                  const active = selectedCat === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedCat(c)}
                      className={`w-full min-h-[44px] px-2 py-2.5 text-left text-[11px] leading-snug transition ${
                        active
                          ? 'bg-white font-semibold text-[var(--fdl-primary-text)] shadow-[inset_3px_0_0_0_var(--fdl-primary)]'
                          : 'text-slate-700 font-normal hover:bg-slate-100/70'
                      }`}
                    >
                      <span className="line-clamp-2 break-words">{c}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex-1 min-w-0 p-2.5 sm:p-3.5 overflow-y-auto bg-white" data-tour="pos-grid">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {filtered.map((p) => {
                    const matchingLines = cart.filter((it) => it && it.id === p.id && !it.isSessionRedeem);
                    const inCartQty = matchingLines.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
                    const hasVariantsOrOpts =
                      (Array.isArray(p.variants) &&
                        p.variants.some((v) => v && v.active !== false && v.status !== 'cancelled')) ||
                      getApplicableOptionGroups(p).length > 0;
                    const isLaundryProd =
                      preset?.id === 'laundry_cleaning' || /\bkg\b|ký|cân/i.test(String(p.unit || ''));
                    const label = p.displayName || p.name || 'SP';
                    const isCombo =
                      Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished';
                    const rInfo = rentalAvailability.byProductId[p.id];
                    const showRental =
                      !isCombo && (isRentalStudio || (rInfo && rInfo.rentedQty > 0)) && Boolean(rInfo);
                    const effAvail = computeEffectiveProductAvailability(p, todayIso);
                    const cardOutOfStock = Boolean(effAvail.isOutOfStock);
                    const avail = isCombo
                      ? computeMaxAssemblableQty(p.recipe, products)
                      : showRental
                      ? rInfo.availableQty
                      : effAvail.dailyCap > 0 && effAvail.remainingCap !== null
                      ? effAvail.remainingCap
                      : Number(p.stock ?? 0);
                    const stockText = cardOutOfStock
                      ? 'Hết món'
                      : isCombo
                      ? `Đủ làm ${avail}`
                      : showRental
                      ? `Còn ${avail}/${rInfo.totalOwned}`
                      : effAvail.dailyCap > 0 && effAvail.remainingCap !== null
                      ? `Còn ${effAvail.remainingCap}/${effAvail.dailyCap} suất`
                      : `Còn ${avail}`;
                    const nearestLot =
                      p.trackExpiry || (Array.isArray(p.lots) && p.lots.length > 0)
                        ? getNearestExpiryLot(p.lots)
                        : null;
                    const expiryMeta = nearestLot
                      ? getExpiryAlertMeta(nearestLot.expiryDate, todayIso, 30)
                      : null;
                    const showExpiryAlert =
                      expiryMeta &&
                      (expiryMeta.level === 'expired' || expiryMeta.level === 'expiring_soon');

                    return (
                      <div
                        key={p.id}
                        role="button"
                        tabIndex={cardOutOfStock ? -1 : 0}
                        aria-disabled={!!cardOutOfStock}
                        onClick={() => {
                          if (cardOutOfStock) return;
                          if (p.sellByWeight) {
                            setWeightPopoverState({
                              open: true,
                              item: null,
                              product: p,
                              initialMode: resolveWeightPopoverMode(p),
                            });
                            return;
                          }
                          addToCart(p, null, [], '', { openFnbModifier: true });
                        }}
                        onKeyDown={(e) => {
                          if (!cardOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            if (p.sellByWeight) {
                              setWeightPopoverState({
                                open: true,
                                item: null,
                                product: p,
                                initialMode: resolveWeightPopoverMode(p),
                              });
                              return;
                            }
                            addToCart(p, null, [], '', { openFnbModifier: true });
                          }
                        }}
                        className={`rounded-xl border p-2.5 flex items-stretch gap-2.5 text-left select-none active:scale-[0.985] transition-transform duration-150 ${
                          cardOutOfStock
                            ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                            : inCartQty > 0
                            ? 'border-[var(--fdl-primary)] bg-white cursor-pointer'
                            : 'border-slate-200 bg-white hover:border-[var(--fdl-primary-border)] cursor-pointer'
                        }`}
                      >
                        <ProductThumb
                          item={p}
                          sizeClass="w-14 h-14 sm:w-16 sm:h-16 rounded-lg"
                        />
                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                          <div className="flex items-start justify-between gap-1">
                            <div className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                              {label}
                            </div>
                            {showExpiryAlert && !cardOutOfStock && (
                              <span
                                title={`HSD: ${formatExpiryDmy(nearestLot.expiryDate)}`}
                                className={`px-1 py-0.5 rounded text-[11px] font-semibold leading-none shrink-0 ${
                                  expiryMeta.level === 'expired'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {expiryMeta.level === 'expired' ? 'Hết hạn' : 'Cận date'}
                              </span>
                            )}
                          </div>

                          <div className="flex items-baseline justify-between gap-1.5">
                            <div className="min-w-0 flex items-center gap-1.5 truncate">
                              {hideRetailStock && cardOutOfStock ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[11px] font-semibold shrink-0">
                                  Hết món
                                </span>
                              ) : !hideRetailStock ? (
                                <span
                                  className={`text-[11px] tabular-nums truncate ${
                                    cardOutOfStock
                                      ? 'px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold'
                                      : avail <= 5
                                      ? 'text-amber-700 font-medium'
                                      : 'font-light text-slate-500'
                                  }`}
                                >
                                  {stockText}
                                </span>
                              ) : null}
                              {inCartQty > 0 && (
                                <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                                  ×{inCartQty}
                                </span>
                              )}
                            </div>
                            <span className="ml-auto text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums whitespace-nowrap shrink-0 text-right">
                              {formatVnd(p.effectivePrice ?? p.price)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {filtered.length === 0 && (
                    <div className="col-span-full py-12 px-6 text-center rounded-xl border border-dashed border-slate-200 space-y-2">
                      <div className="text-xs font-semibold text-slate-900">Không tìm thấy sản phẩm phù hợp</div>
                      {canEnterManagement && onGoInventory && (
                        <button
                          type="button"
                          onClick={() => requestPosExit(() => onGoInventory())}
                          className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" /> Mở Kho hàng
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );

          return (
            <>
              {/* Left: Category Rail + Product Grid OR Embedded Table Map */}
              <section
                className={`${
                  mobileStep === 'main' ? 'flex' : 'hidden lg:flex'
                } flex-1 min-w-0 min-h-0 flex-col bg-white overflow-hidden`}
              >
                {posMode === 'table' && canUseTableMode ? (
                  <TableMapPage
                    embeddedInPos={true}
                    workspace={workspace}
                    preset={preset}
                    products={products}
                    orders={orders}
                    bookings={bookings}
                    kitchenTickets={kitchenTickets}
                    heldInvoices={invoices}
                    activeInvoiceId={activeInvoice?.id}
                    shopBrand={shopBrand}
                    renderMenuSlot={renderStandardProductCatalog}
                    onSelectTableOrder={handleSelectTableOrder}
                    onOpenTableInPos={handleSelectTableOrder}
                    onTransferTable={(invoiceId, targetName) => {
                      const src = invoices.find((inv) => inv.id === invoiceId);
                      if (!src || !targetName) return;
                      setInvoices((prev) =>
                        prev.map((inv) => (inv.id === invoiceId ? { ...inv, tableName: targetName } : inv))
                      );
                    }}
                    onMergeTables={(sourceIds, targetId) => {
                      const res = mergeOrderTables(invoices, sourceIds, targetId);
                      if (res.canMerge && res.mergedInvoice) {
                        const closedSet = new Set(res.closedIds);
                        setInvoices((prev) =>
                          prev
                            .filter((inv) => !closedSet.has(inv.id))
                            .map((inv) => (inv.id === res.mergedInvoice.id ? res.mergedInvoice : inv))
                        );
                        setActiveInvoiceId(res.mergedInvoice.id);
                      }
                    }}
                    onSplitTableItems={(invoiceId, splitMap) => {
                      const srcInv = invoices.find((inv) => inv.id === invoiceId);
                      if (!srcInv) return;
                      const seq = getNextInvoiceSeq(invoices);
                      const res = splitOrderTableItems(srcInv, splitMap, seq);
                      if (res.canSplit && res.newTargetInvoice) {
                        invoiceSeqRef.current = seq + 1;
                        setInvoices((prev) => [
                          ...prev.map((inv) => (inv.id === srcInv.id ? res.updatedSource : inv)),
                          res.newTargetInvoice,
                        ]);
                        setActiveInvoiceId(res.newTargetInvoice.id);
                      }
                    }}
                    onSaveSubdoc={onSaveSubdoc}
                    onPrintCupStickers={handlePrintCupStickers}
                    onToast={showPosToast}
                    onLogAudit={onLogAudit}
                  />
                ) : (
                  renderStandardProductCatalog()
                )}

                <div className="lg:hidden sticky bottom-0 border-t border-slate-200 bg-white px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <div className="text-[11px] font-light text-slate-900">{totalCartQty} món</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(totals.total)}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!cart.length}
                    onClick={() => {
                      setCheckoutStep('cart');
                      setMobileStep('cart');
                    }}
                    className="min-h-[44px] h-11 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Xem đơn ({totalCartQty})</span>
                  </button>
                </div>
                {renderDesktopBottomFooter()}
              </section>

              {/* Right: Clean 3-Step Panel (1. Món -> 2. Khách -> 3. Thanh toán) */}
              <aside
                className={`${
                  mobileStep === 'cart' || mobileStep === 'customer' || mobileStep === 'pay'
                    ? 'flex flex-1 lg:flex-none'
                    : 'hidden lg:flex'
                } w-full lg:w-[430px] min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-hidden shrink-0`}
              >
                {/* 3-Step Header Bar (allows 1-tap jump between Step 1, Step 2, Step 3) */}
                <div className="px-2.5 lg:px-3 py-1.5 border-b border-slate-200 bg-slate-50/60 flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={
                      checkoutStep === 'payment'
                        ? 'Quay lại thông tin khách'
                        : checkoutStep === 'customer'
                        ? 'Quay lại giỏ món'
                        : 'Quay lại chọn món'
                    }
                    onClick={() => {
                      if (checkoutStep === 'payment') setCheckoutStepSynced('customer');
                      else if (checkoutStep === 'customer') setCheckoutStepSynced('cart');
                      else setMobileStep('main');
                    }}
                    className="lg:hidden min-h-[36px] min-w-[36px] px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shrink-0 transition"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-600" />
                  </button>
                  {[
                    { id: 'cart', label: '1. Món' },
                    { id: 'customer', label: '2. Khách' },
                    { id: 'payment', label: '3. Thanh toán' },
                  ].map((st) => {
                    const active = checkoutStep === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setCheckoutStepSynced(st.id)}
                        className={`flex-1 min-h-[36px] lg:min-h-0 h-9 lg:h-7 px-1.5 sm:px-2 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap transition ${
                          active
                            ? 'bg-white text-[var(--fdl-primary-text)] border border-[var(--fdl-primary-border)] shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                  {checkoutStep === 'cart' && cart.length > 0 && (
                    <button
                      type="button"
                      aria-label="Xóa giỏ"
                      title="Xóa giỏ"
                      onClick={() => {
                        cart.forEach((it) => logDeleteAfterBar(it, it.qty));
                        updateActiveInvoice({
                          cart: [],
                          bookingId: '',
                          bookingCode: '',
                          depositApplied: 0,
                        });
                        setMobileStep('main');
                      }}
                      className="lg:hidden min-h-[36px] min-w-[36px] px-2 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 inline-flex items-center justify-center shrink-0 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {checkoutStep === 'cart' && (
                  <div key="step-cart" className="flex-1 min-h-0 flex flex-col animate-fade-in">
                    <div className="hidden lg:flex px-3.5 py-2 border-b border-slate-100 items-center justify-between gap-2 shrink-0">
                      {renderHoldOrderTabs()}
                      <div className="flex items-center gap-1 shrink-0">
                        {bookingId && (
                          <span className="text-[11px] font-mono font-semibold text-[var(--fdl-primary-text)] truncate max-w-[84px]">
                            {activeInvoice.bookingCode || bookingId}
                          </span>
                        )}
                        {cart.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              cart.forEach((it) => logDeleteAfterBar(it, it.qty));
                              updateActiveInvoice({
                                cart: [],
                                bookingId: '',
                                bookingCode: '',
                                depositApplied: 0,
                              });
                            }}
                            className="h-7 w-7 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                            title="Xóa giỏ hàng"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <FnbPosBarPanel
                      showKitchenBar={showKitchenBarUi}
                      showSplitMerge={posMode === 'table'}
                      canPrintCupStickers={canShowCupStickers}
                      onSendBarRound={handleSendBarRound}
                      onPrintCupStickers={handlePrintCupStickers}
                      onOpenCashDrawer={handleOpenCashDrawerLog}
                      onOpenSplitMerge={() => openTableDrawer('split')}
                      onOpenSplitBill={() => {
                        setSplitBillOpen(true);
                        setCheckoutStepSynced('payment');
                      }}
                      canSendBar={cart.some((it) => it && !it.isSessionRedeem)}
                      roundCount={Number(activeInvoice.barRoundCount) || 0}
                      loyaltyConfig={resolvedLoyaltyConfig}
                      availablePoints={loyaltySummary.availablePoints}
                      redeemFreeDrink={redeemFreeDrink}
                      redeemPoints={redeemPoints}
                      onToggleRedeemFreeDrink={handleToggleRedeemFreeDrink}
                      prepaidPackages={usableCustomerPackages}
                      onRedeemPrepaidCup={handleRedeemSession}
                    />

                    {/* Step 1: Dedicated Cart Items */}
                    {renderCartLines(false)}

                    {/* Step 1: Bottom Freeze Totals + Proceed CTA */}
                    <div className="sticky bottom-0 border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3 space-y-2.5 bg-slate-50/40 shrink-0">
                      {renderTotalsSummary()}
                      {renderPosToastBanner()}
                      <button
                        type="button"
                        data-tour="pos-checkout-btn"
                        disabled={!cart.length || saving}
                        onClick={() => setCheckoutStepSynced('customer')}
                        className="w-full min-h-[44px] h-11 lg:h-10 lg:min-h-0 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center transition"
                      >
                        <span>
                          {cart.length > 0 ? 'Tiếp tục (F9)' : 'Chọn hàng để tiếp tục'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {checkoutStep === 'customer' && (
                  <div key="step-customer" className="flex-1 min-h-0 flex flex-col animate-fade-in">
                    <div className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
                      <button
                        type="button"
                        aria-label="Quay lại giỏ món"
                        onClick={() => setCheckoutStepSynced('cart')}
                        className="min-h-[44px] px-2 -ml-1 lg:min-h-0 lg:h-8 lg:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 transition"
                      >
                        <ChevronLeft className="w-4 h-4 text-slate-600" />
                        <span>Giỏ món</span>
                      </button>
                      <div className="text-[11px] font-mono font-light text-slate-900 truncate">
                        {posMode === 'table' && activeInvoice.tableName ? `${activeInvoice.tableName} • ` : ''}
                        {activeInvoice.label}
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 bg-white">
                      {renderCustomerInputs()}
                      {renderStep2OrderDetails()}
                    </div>

                    <div className="sticky bottom-0 border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3 space-y-2.5 bg-slate-50/40 shrink-0">
                      {renderTotalsSummary()}
                      {renderPosToastBanner()}
                      <button
                        type="button"
                        disabled={!cart.length || saving}
                        onClick={() => setCheckoutStepSynced('payment')}
                        className="w-full min-h-[44px] h-11 lg:h-10 lg:min-h-0 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center transition"
                      >
                        <span>Tiếp tục thanh toán (F9)</span>
                      </button>
                    </div>
                  </div>
                )}

                {checkoutStep === 'payment' && (
                  <div key="step-payment" className="flex-1 min-h-0 flex flex-col animate-fade-in">
                    {/* Step 3: Back Bar (<ChevronLeft /> icon) */}
                    <div className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
                      <button
                        type="button"
                        aria-label="Quay lại thông tin khách"
                        onClick={() => setCheckoutStepSynced('customer')}
                        className="min-h-[44px] min-w-[44px] lg:h-8 lg:w-8 lg:min-h-0 lg:min-w-0 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center transition"
                      >
                        <ChevronLeft className="w-4 h-4 text-slate-600" />
                      </button>
                      <div className="text-[11px] font-mono font-light text-slate-900 truncate">
                        {posMode === 'table' && activeInvoice.tableName ? `${activeInvoice.tableName} • ` : ''}
                        {activeInvoice.label} • {draftOrderCode}
                      </div>
                    </div>

                    {/* Step 3: Scrollable Discount, Split Bill & Payment Options */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
                      {renderStep3DiscountAndExtras()}
                      <div className="pt-2 border-t border-slate-100">
                        {renderPaymentPanelBody(true)}
                      </div>
                    </div>

                    {/* Step 3: Bottom Freeze Amount Due + In tạm tính & Confirm CTA */}
                    <div className="sticky bottom-0 p-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3.5 border-t border-slate-200 bg-slate-50/60 space-y-2.5 shrink-0">
                      <div className="space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-medium text-slate-700">Số tiền cần thu</span>
                          <span className="text-xl font-bold font-heading text-slate-900 tabular-nums">
                            {formatVnd(amountDue)}
                          </span>
                        </div>
                        {(totals.total !== amountDue || customerName) && (
                          <div className="text-[11px] font-light text-slate-700 flex items-center justify-between gap-2 flex-wrap tabular-nums">
                            {customerName ? (
                              <span className="truncate">
                                Khách: <span className="font-semibold text-slate-900">{customerName}</span>
                              </span>
                            ) : <span />}
                            {totals.total !== amountDue && (
                              <span>
                                Tổng đơn: {formatVnd(totals.total)}
                                {depositApplied > 0 ? ` • Đã cọc -${formatVnd(depositApplied)}` : ''}
                                {loyaltySummary.pointsDiscountAmount > 0 ? ` • Đổi điểm -${formatVnd(loyaltySummary.pointsDiscountAmount)}` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {renderPosToastBanner()}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!cart.length || saving}
                          onClick={handlePrintProvisional}
                          className="min-h-[44px] h-11 lg:h-10 lg:min-h-0 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 transition"
                        >
                          In tạm tính
                        </button>
                        <button
                          type="button"
                          data-tour="pos-checkout-btn"
                          disabled={!cart.length || saving}
                          onClick={() => executeCheckout()}
                          className="flex-1 min-h-[44px] h-11 lg:h-10 lg:min-h-0 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center transition"
                        >
                          <span>
                            {saving ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </aside>
            </>
          );
        })()}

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
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-slate-900">Đơn giao hàng</span>
                  <span className="text-[11px] font-mono font-light text-slate-900 truncate">{draftOrderCode}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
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

              <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
                {renderCartLines(true)}
                <div className="p-3 border-t border-slate-100 bg-white shrink-0">
                  {renderOrderOptions()}
                </div>
              </div>

              <div className="p-3 border-t border-slate-200 bg-slate-50/40 shrink-0">
                {renderTotalsSummary()}
              </div>
              {renderDesktopBottomFooter()}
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
                  <label className="block text-[11px] font-medium text-slate-900 mb-1">Địa chỉ giao hàng *</label>
                  <AddressPicker2Level
                    compact
                    stacked
                    province={shippingProvince}
                    ward={shippingWard}
                    detail={shippingAddressDetail}
                    detailPlaceholder=""
                    onChangeAll={({ province: pVal, ward: wVal, detail: dVal }) =>
                      updateActiveInvoice({
                        shippingProvince: pVal,
                        shippingWard: wVal,
                        shippingAddressDetail: dVal,
                        shippingAddress: composeFullAddress(dVal, wVal, pVal),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Phí ship thu khách (đ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatDigits(surcharge)}
                    onChange={(e) => updateActiveInvoice({ surcharge: Number(parseDigits(e.target.value)) || 0 })}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 text-right font-semibold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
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
                        accentColor="var(--fdl-primary, #334155)"
                        options={PAYMENT_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:hidden sticky bottom-0 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] bg-white">
                <button
                  type="button"
                  disabled={!cart.length}
                  onClick={() => setMobileStep('pay')}
                  className="w-full min-h-[44px] h-11 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <span>Chọn ĐVVC &amp; Tạo đơn</span>
                </button>
              </div>
            </section>

            {/* Right: Manual Carrier & Create Order */}
            <aside
              className={`${
                mobileStep === 'pay' ? 'flex flex-1 lg:flex-none' : 'hidden lg:flex'
              } w-full lg:w-72 min-h-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-hidden shrink-0`}
            >
              <div className="hidden lg:flex px-3.5 py-2 border-b border-slate-100 items-center justify-between gap-2 shrink-0">
                {renderHoldOrderTabs()}
              </div>
              <div className="lg:hidden px-3.5 py-1.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
                <button
                  type="button"
                  onClick={() => setMobileStep('main')}
                  className="min-h-[44px] px-2 -ml-1 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4 text-slate-600" />
                  <span>Quay lại thông tin đơn</span>
                </button>
                <span className="text-[11px] font-mono text-slate-700">{draftOrderCode}</span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5">
                <div className="text-xs font-semibold text-slate-900">Đơn vị giao hàng thủ công</div>

                <div className="grid grid-cols-2 gap-1.5">
                  {MANUAL_DELIVERY_CARRIERS.map((c) => {
                    const active = carrier === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateActiveInvoice({ carrier: c, carrierTouched: true })}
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
                    Mã vận đơn
                  </label>
                  <input
                    type="text"
                    value={trackingCode}
                    onChange={(e) => updateActiveInvoice({ trackingCode: e.target.value })}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-900 mb-0.5">Kênh bán</label>
                  <SaasSelect
                    value={channel}
                    onChange={(val) => updateActiveInvoice({ channel: val })}
                    accentColor="var(--fdl-primary, #334155)"
                    options={(ECOM_CHANNELS.includes('Online') ? ECOM_CHANNELS : ['Online', ...ECOM_CHANNELS]).map((ch) => ({
                      value: ch,
                      label: ch,
                    }))}
                  />
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <label className="block text-[11px] font-medium text-slate-900">Khối lượng (g)</label>
                      {cartWeightGram > 0 && (
                        <span className="text-[11px] font-light text-slate-900 tabular-nums">
                          Theo SP: {cartWeightGram}g
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={
                        packageWeightGram !== '' && packageWeightGram !== undefined
                          ? packageWeightGram
                          : cartWeightGram > 0
                          ? String(cartWeightGram)
                          : ''
                      }
                      onChange={(e) => updateActiveInvoice({ packageWeightGram: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-right font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="block">
                      <span className="block text-[11px] font-light text-slate-900 mb-0.5">Dài (cm)</span>
                      <input
                        type="number"
                        min="0"
                        value={lengthCm}
                        onChange={(e) => updateActiveInvoice({ lengthCm: e.target.value })}
                        className="w-full h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-right font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[11px] font-light text-slate-900 mb-0.5">Rộng (cm)</span>
                      <input
                        type="number"
                        min="0"
                        value={widthCm}
                        onChange={(e) => updateActiveInvoice({ widthCm: e.target.value })}
                        className="w-full h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-right font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[11px] font-light text-slate-900 mb-0.5">Cao (cm)</span>
                      <input
                        type="number"
                        min="0"
                        value={heightCm}
                        onChange={(e) => updateActiveInvoice({ heightCm: e.target.value })}
                        className="w-full h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-right font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </label>
                  </div>
                </div>

                {activePushCarrier && (
                  <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 cursor-pointer select-none">
                    <span className="text-xs font-semibold text-slate-900">
                      Tạo đơn &amp; Đẩy {activePushCarrier.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={pushCarrierOnCheckout}
                      onChange={(e) => updateActiveInvoice({ pushCarrierOnCheckout: e.target.checked })}
                      className="w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
                    />
                  </label>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-900 font-light">
                    <span>Trạng thái giao</span>
                    <span className="font-medium text-slate-900">Chờ giao</span>
                  </div>
                  {(!isCod || effectiveCodAmount !== totals.total) && (
                    <div className="flex justify-between text-slate-900 font-light">
                      <span>Tổng đơn hàng</span>
                      <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(totals.total)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-900">
                    <span>Thu hộ COD</span>
                    <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                      {formatVnd(effectiveCodAmount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 p-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3.5 border-t border-slate-200 bg-slate-50/60 space-y-2 shrink-0">
                {renderPosToastBanner()}
                <button
                  type="button"
                  data-tour="pos-checkout-btn"
                  disabled={!cart.length || saving}
                  onClick={() => executeCheckout()}
                  className="w-full min-h-[44px] h-11 lg:h-10 lg:min-h-0 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center justify-center transition"
                >
                  <span>{saving ? 'Đang tạo đơn...' : 'TẠO ĐƠN & THANH TOÁN (F9)'}</span>
                </button>
              </div>
            </aside>
          </>
        )}
      </div>

      <SideDrawer
        open={oldOrdersOpen}
        onClose={() => setOldOrdersOpen(false)}
        title="Hóa đơn cũ"
        subtitle="Xem nhanh và in lại hóa đơn ngay tại quầy"
        widthClass="max-w-lg"
        footer={
          canEnterManagement && onGoOrders ? (
            <div className="w-full flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setOldOrdersOpen(false);
                  requestPosExit(() => onGoOrders());
                }}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                <span>Mở trang Đơn hàng</span>
              </button>
              <button
                type="button"
                onClick={() => setOldOrdersOpen(false)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Đóng
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={oldOrderQuery}
              onChange={(e) => setOldOrderQuery(e.target.value)}
              placeholder="Tìm mã đơn, tên khách, SĐT..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {oldOrderQuery && (
              <button
                type="button"
                onClick={() => setOldOrderQuery('')}
                aria-label="Xóa tìm hóa đơn"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 shrink-0">
            {[
              { id: 'today', label: 'Hôm nay' },
              { id: '7d', label: '7 ngày' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setOldOrderPeriod(p.id)}
                className={`h-8 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                  oldOrderPeriod === p.id
                    ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOldOrders.length === 0 ? (
          <div className="py-12 text-center border-t border-slate-100 space-y-1.5">
            <Receipt className="w-6 h-6 mx-auto text-slate-300" />
            <div className="text-xs font-medium text-slate-900">Không có hóa đơn phù hợp</div>
            <div className="text-[11px] font-light text-slate-900">
              Thử đổi khoảng thời gian sang 7 ngày hoặc xóa từ khóa tìm kiếm.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {filteredOldOrders.slice(0, 50).map((ord) => {
              const isExpanded = expandedOldOrderId === ord.id;
              const pmText =
                ord.paymentMethod === 'vietqr' || ord.paymentMethod === 'qr'
                  ? 'VietQR'
                  : ord.paymentMethod === 'split'
                  ? 'Kết hợp'
                  : ord.paymentMethod === 'debt'
                  ? 'Ghi nợ'
                  : ord.paymentMethod === 'cod'
                  ? 'COD'
                  : ord.paymentMethod === 'card'
                  ? 'Thẻ'
                  : 'Tiền mặt';
              return (
                <div key={ord.id} className="py-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedOldOrderId(isExpanded ? '' : ord.id)}
                      className="flex-1 min-w-0 text-left space-y-0.5"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-slate-900">{ord.id}</span>
                        <span className="text-[11px] font-light text-slate-900 tabular-nums">
                          {ord.dateStr || ord.date || ''} {ord.timeStr || ''}
                        </span>
                      </div>
                      <div className="text-xs font-normal text-slate-900 truncate">
                        {ord.customerName || ord.customerPhone || 'Khách lẻ'}
                        {ord.customerName && ord.customerPhone ? ` • ${ord.customerPhone}` : ''}
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        {pmText} • {(ord.items || []).reduce((s, it) => s + (Number(it.qty) || 0), 0)} món
                      </div>
                    </button>
                    <div className="text-right shrink-0 space-y-1.5">
                      <div className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatVnd(ord.total)}
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReprint(ord, 'label')}
                          title="In tem từng ly / sản phẩm"
                          className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Tag className="w-3 h-3 shrink-0" />
                          <span>In tem</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReprint(ord)}
                          className="h-7 px-2.5 rounded-md bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Printer className="w-3 h-3 shrink-0" />
                          <span>In lại hóa đơn</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      {(ord.items || []).map((it, idx) => (
                        <div
                          key={`${ord.id}-it-${idx}`}
                          className="flex items-center justify-between gap-2 text-[11px] text-slate-900"
                        >
                          <span className="truncate">
                            {it.name} <span className="font-light">x{it.qty}</span>
                          </span>
                          <span className="font-medium tabular-nums shrink-0">
                            {formatVnd(Math.max(0, (Number(it.price) || 0) * (Number(it.qty) || 0) - (Number(it.itemDiscount) || 0)))}
                          </span>
                        </div>
                      ))}
                      {ord.note && (
                        <div className="text-[11px] font-light text-slate-900 pt-1">
                          Ghi chú: {ord.note}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SideDrawer>

      <PasswordConfirmDialog
        open={pwdPromptOpen}
        title="Xác nhận rời quầy POS"
        description="Nhập mật khẩu tài khoản để chuyển từ màn Bán hàng sang khu vực Quản lý."
        user={user}
        staffSession={staffSession}
        isDemoMode={isDemoMode}
        onVerified={() => {
          setPwdPromptOpen(false);
          const nextFn = pendingPosExitRef.current;
          pendingPosExitRef.current = null;
          if (typeof nextFn === 'function') nextFn();
          else onExitPos?.();
        }}
        onCancel={() => {
          pendingPosExitRef.current = null;
          setPwdPromptOpen(false);
        }}
      />

      <SideDrawer
        open={Boolean(variantModalProd)}
        onClose={() => setVariantModalProd(null)}
        title={variantModalProd ? variantModalProd.displayName || variantModalProd.name : ''}
        subtitle="Chọn phân loại & tùy chọn"
        widthClass="max-w-sm"
        footer={
          variantModalProd && (() => {
            const activeVars = Array.isArray(variantModalProd.variants)
              ? variantModalProd.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
              : [];
            const hasMatrix = activeVars.some(
              (v) => String(v.size || '').trim() || String(v.color || '').trim()
            );
            const sizeOpts = Array.from(
              new Set(activeVars.map((v) => String(v.size || '').trim()).filter(Boolean))
            );
            const colorOpts = Array.from(
              new Set(activeVars.map((v) => String(v.color || '').trim()).filter(Boolean))
            );
            const matchedMatrixVar = hasMatrix
              ? activeVars.find(
                  (v) =>
                    (sizeOpts.length === 0 || String(v.size || '').trim() === selectedVariantSize) &&
                    (colorOpts.length === 0 || String(v.color || '').trim() === selectedVariantColor)
                ) || null
              : null;
            const matrixOutOfStock =
              hasMatrix &&
              (!matchedMatrixVar ||
                (matchedMatrixVar.stock !== undefined &&
                  matchedMatrixVar.stock !== null &&
                  matchedMatrixVar.stock !== '' &&
                  Number(matchedMatrixVar.stock) <= 0));
            return (
              <>
                <button
                  type="button"
                  onClick={() => setVariantModalProd(null)}
                  className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={matrixOutOfStock}
                  onClick={() => {
                    const prod = variantModalProd;
                    let chosenVar = { name: 'Mặc định', extraPrice: 0 };
                    if (hasMatrix) {
                      if (!matchedMatrixVar) return;
                      chosenVar = matchedMatrixVar;
                    } else if (activeVars.length > 0) {
                      chosenVar =
                        selectedVariantIdx === 0
                          ? { name: 'Mặc định', extraPrice: 0 }
                          : activeVars[selectedVariantIdx - 1] || { name: 'Mặc định', extraPrice: 0 };
                    }
                    const chosenOpts = [];
                    (prod._optionGroups || []).forEach((og) => {
                      const picked = selectedOptionMap[og.id] || [];
                      (og.options || []).forEach((opt) => {
                        if (picked.includes(opt.name)) chosenOpts.push(opt);
                      });
                    });
                    setVariantModalProd(null);
                    addToCart(prod, chosenVar, chosenOpts);
                  }}
                  className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold"
                >
                  Thêm vào đơn
                </button>
              </>
            );
          })()
        }
      >
        {variantModalProd && (() => {
          const activeVars = Array.isArray(variantModalProd.variants)
            ? variantModalProd.variants.filter((v) => v && v.active !== false && v.status !== 'cancelled')
            : [];
          const hasMatrix = activeVars.some(
            (v) => String(v.size || '').trim() || String(v.color || '').trim()
          );
          const sizeOpts = Array.from(
            new Set(activeVars.map((v) => String(v.size || '').trim()).filter(Boolean))
          );
          const colorOpts = Array.from(
            new Set(activeVars.map((v) => String(v.color || '').trim()).filter(Boolean))
          );
          const matchedMatrixVar = hasMatrix
            ? activeVars.find(
                (v) =>
                  (sizeOpts.length === 0 || String(v.size || '').trim() === selectedVariantSize) &&
                  (colorOpts.length === 0 || String(v.color || '').trim() === selectedVariantColor)
              ) || null
            : null;
          const baseP = variantModalProd.effectivePrice ?? variantModalProd.price ?? 0;

          return (
            <div className="space-y-4">
              {activeVars.length > 0 && hasMatrix && (
                <div className="space-y-3">
                  {sizeOpts.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-900">Kích cỡ (Size)</div>
                      <div className="flex flex-wrap gap-1.5">
                        {sizeOpts.map((sz) => {
                          const active = selectedVariantSize === sz;
                          const varsForSize = activeVars.filter((v) => String(v.size || '').trim() === sz);
                          const hasAnyStock = varsForSize.some(
                            (v) =>
                              v.stock === undefined || v.stock === null || v.stock === '' || Number(v.stock) > 0
                          );
                          return (
                            <button
                              key={sz}
                              type="button"
                              disabled={!hasAnyStock}
                              onClick={() => {
                                setSelectedVariantSize(sz);
                                if (colorOpts.length > 0) {
                                  const exactKeep = varsForSize.find(
                                    (v) =>
                                      String(v.color || '').trim() === selectedVariantColor &&
                                      (v.stock === undefined ||
                                        v.stock === null ||
                                        v.stock === '' ||
                                        Number(v.stock) > 0)
                                  );
                                  if (!exactKeep) {
                                    const fallbackVar =
                                      varsForSize.find(
                                        (v) =>
                                          v.stock === undefined ||
                                          v.stock === null ||
                                          v.stock === '' ||
                                          Number(v.stock) > 0
                                      ) || varsForSize[0];
                                    if (fallbackVar) {
                                      setSelectedVariantColor(String(fallbackVar.color || '').trim());
                                    }
                                  }
                                }
                              }}
                              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium transition ${
                                !hasAnyStock
                                  ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed line-through'
                                  : active
                                  ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                                  : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {colorOpts.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-900">Màu sắc</div>
                      <div className="flex flex-wrap gap-1.5">
                        {colorOpts.map((clr) => {
                          const active = selectedVariantColor === clr;
                          const cand =
                            sizeOpts.length > 0
                              ? activeVars.find(
                                  (v) =>
                                    String(v.size || '').trim() === selectedVariantSize &&
                                    String(v.color || '').trim() === clr
                                )
                              : activeVars.find((v) => String(v.color || '').trim() === clr);
                          const hasStock =
                            cand &&
                            (cand.stock === undefined ||
                              cand.stock === null ||
                              cand.stock === '' ||
                              Number(cand.stock) > 0);
                          return (
                            <button
                              key={clr}
                              type="button"
                              disabled={!hasStock}
                              onClick={() => setSelectedVariantColor(clr)}
                              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium transition ${
                                !hasStock
                                  ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed line-through'
                                  : active
                                  ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                                  : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                              }`}
                            >
                              {clr}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    {matchedMatrixVar ? (
                      <>
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-900">
                            {matchedMatrixVar.name ||
                              [matchedMatrixVar.size, matchedMatrixVar.color].filter(Boolean).join(' / ')}
                          </div>
                          <div className="text-[11px] font-light text-slate-700 tabular-nums">
                            {matchedMatrixVar.sku ? `SKU: ${matchedMatrixVar.sku} • ` : ''}
                            {matchedMatrixVar.stock !== undefined && matchedMatrixVar.stock !== null && matchedMatrixVar.stock !== ''
                              ? Number(matchedMatrixVar.stock) > 0
                                ? `Tồn kho: ${matchedMatrixVar.stock}`
                                : 'Hết hàng'
                              : 'Còn hàng'}
                          </div>
                        </div>
                        <div className="text-sm font-bold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                          {formatVnd(
                            matchedMatrixVar.price !== undefined &&
                              matchedMatrixVar.price !== null &&
                              matchedMatrixVar.price !== ''
                              ? matchedMatrixVar.price
                              : Number(baseP) + (Number(matchedMatrixVar.extraPrice) || 0)
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-rose-700 font-medium">
                        Không có biến thể cho tổ hợp đã chọn.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeVars.length > 0 && !hasMatrix && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900">Phân loại</div>
                  {[
                    { name: 'Mặc định (Tiêu chuẩn)', extraPrice: 0 },
                    ...activeVars,
                  ].map((v, idx) => {
                    const active = selectedVariantIdx === idx;
                    const disabledVar =
                      v.stock !== undefined && v.stock !== null && v.stock !== '' && Number(v.stock) <= 0;
                    return (
                      <button
                        key={v.id || idx}
                        type="button"
                        disabled={disabledVar}
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`w-full p-2.5 rounded-lg border flex items-center justify-between text-xs font-medium transition ${
                          disabledVar
                            ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                            : active
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                            : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <span>{v.name}</span>
                        <span className="font-bold tabular-nums">
                          {formatVnd(Number(baseP) + (Number(v.extraPrice) || 0))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {(variantModalProd._optionGroups || []).map((og) => {
              const picked = selectedOptionMap[og.id] || [];
              return (
                <div key={og.id} className="space-y-1.5 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{og.name}</span>
                    <span className="text-[11px] font-light text-slate-900">
                      {og.multi ? 'Chọn nhiều' : 'Chọn 1'}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {(og.options || []).map((opt) => {
                      const isPicked = picked.includes(opt.name);
                      return (
                        <button
                          key={opt.name}
                          type="button"
                          onClick={() => {
                            setSelectedOptionMap((prev) => {
                              const cur = prev[og.id] || [];
                              if (og.multi) {
                                return {
                                  ...prev,
                                  [og.id]: cur.includes(opt.name)
                                    ? cur.filter((x) => x !== opt.name)
                                    : [...cur, opt.name],
                                };
                              }
                              return { ...prev, [og.id]: [opt.name] };
                            });
                          }}
                          className={`w-full px-3 py-2 rounded-lg border flex items-center justify-between text-xs transition ${
                            isPicked
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                              : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <span>{opt.name}</span>
                          <span className="tabular-nums font-medium">
                            {Number(opt.extraPrice) > 0 ? `+${formatVnd(opt.extraPrice)}` : '0đ'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            </div>
          );
        })()}
      </SideDrawer>

      {/* Item 25: Cashier Self Open / Close Shift Drawer */}
      <SideDrawer
        open={shiftDrawerOpen}
        onClose={() => setShiftDrawerOpen(false)}
        title={activeShift ? `Chốt ca ${activeShift.id}` : 'Mở ca làm việc mới'}
        subtitle={
          activeShift
            ? `${activeShift.shiftLeadName ? `Trưởng ca: ${activeShift.shiftLeadName} • ` : ''}Thu ngân: ${activeShift.cashierStaffName || activeShift.staffName || displayName} • Mở lúc ${activeShift.openedAtStr || 'hôm nay'}`
            : 'Chọn Trưởng ca, Thu ngân đứng quầy & khai báo tiền mặt đầu két'
        }
        widthClass="max-w-md"
        onSubmit={
          activeShift
            ? (e) => {
                e.preventDefault();
                setConfirmCloseShiftOpen(true);
              }
            : handleOpenPosShift
        }
        footer={
          <>
            <button
              type="button"
              disabled={shiftBusy}
              onClick={() => setShiftDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={shiftBusy}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {shiftBusy ? 'Đang lưu...' : activeShift ? 'Chốt ca & Bàn giao' : 'Mở ca ngay'}
            </button>
          </>
        }
      >
        {!activeShift ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Trưởng ca
                </label>
                <SaasSelect
                  size="md"
                  value={shiftLeadId}
                  onChange={setShiftLeadId}
                  accentColor="var(--fdl-primary, #334155)"
                  options={shiftStaffChoices.map((emp) => ({
                    value: emp.id,
                    label: emp.role ? `${emp.name} — ${emp.role}` : emp.name,
                  }))}
                />
              </div>
              <div className={isCashierLocked ? 'pointer-events-none opacity-75' : ''}>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Thu ngân
                </label>
                <SaasSelect
                  size="md"
                  value={cashierStaffId}
                  onChange={(val) => {
                    if (!isCashierLocked) setCashierStaffId(val);
                  }}
                  accentColor="var(--fdl-primary, #334155)"
                  options={cashierSelectOptions}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Khung ca làm việc</label>
                <SaasSelect
                  size="md"
                  value={shiftSlot}
                  onChange={setShiftSlot}
                  accentColor="var(--fdl-primary, #334155)"
                  options={shiftTemplateOptions}
                />
              </div>
              <div>
                <label htmlFor="pos-terminal-id-input" className="block text-xs font-semibold text-slate-800 mb-1">
                  Mã máy quầy
                </label>
                <input
                  id="pos-terminal-id-input"
                  type="text"
                  maxLength={16}
                  value={posTerminalId}
                  onChange={(e) => {
                    const cleaned = String(e.target.value || '')
                      .toUpperCase()
                      .replace(/[^A-Z0-9_-]/g, '')
                      .slice(0, 16);
                    setPosTerminalId(cleaned || 'POS01');
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">Tiền mặt đầu két (đ)</label>
              <input
                type="text"
                inputMode="numeric"
                value={formatDigits(shiftOpeningCash)}
                onChange={(e) => setShiftOpeningCash(parseDigits(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-bold text-slate-900 text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">Ghi chú nhận ca</label>
              <input
                type="text"
                value={shiftOpenNote}
                onChange={(e) => setShiftOpenNote(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
              {activeShift.shiftLeadName && (
                <div className="py-2 flex items-center justify-between">
                  <span className="font-light text-slate-900">Trưởng ca</span>
                  <span className="font-semibold text-slate-900">{activeShift.shiftLeadName}</span>
                </div>
              )}
              <div className="py-2 flex items-center justify-between">
                <span className="font-light text-slate-900">Thu ngân</span>
                <span className="font-semibold text-slate-900">
                  {activeShift.cashierStaffName || activeShift.staffName || displayName}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-light text-slate-900">Mã máy quầy</span>
                <span className="font-mono font-semibold text-slate-900">{activeShift.terminalId || posTerminalId}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-light text-slate-900">Tiền mặt đầu két</span>
                <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(shiftStats.openAmt)}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-light text-slate-900">Thu tiền mặt trong ca ({shiftStats.orderCount} đơn)</span>
                <span className="font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                  +{formatVnd(shiftStats.cashSales)}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-light text-slate-900">Thu chuyển khoản VietQR</span>
                <span className="font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                  {formatVnd(shiftStats.qrSales)}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-light text-slate-900">Thu ngoài / Chi tiền mặt</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  +{formatVnd(shiftStats.extraCashIn)} / -{formatVnd(shiftStats.cashOut)}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="font-semibold text-slate-900">Tiền mặt dự kiến trong két</span>
                <span className="text-sm font-bold text-slate-900 tabular-nums">{formatVnd(shiftStats.expectedCash)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">Tiền mặt thực đếm (đ)</label>
              <input
                type="text"
                inputMode="numeric"
                value={shiftClosingCash !== '' ? formatDigits(shiftClosingCash) : formatDigits(shiftStats.expectedCash)}
                onChange={(e) => setShiftClosingCash(parseDigits(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>

            {(() => {
              const actual =
                shiftClosingCash !== ''
                  ? Math.max(0, Number(parseDigits(shiftClosingCash)) || 0)
                  : shiftStats.expectedCash;
              const variance = actual - shiftStats.expectedCash;
              return (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-light text-slate-900">Chênh lệch két (Thực tế − Dự kiến)</span>
                    <span
                      className={`font-bold tabular-nums ${
                        variance < 0
                          ? 'text-rose-600'
                          : variance > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700' // semantic-status
                      }`}
                    >
                      {variance > 0 ? `+${formatVnd(variance)}` : formatVnd(variance)}
                    </span>
                  </div>
                  {variance !== 0 && workspace?.notificationSettings?.shiftDiffAlert !== false && (
                    <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
                      Cảnh báo lệch két {variance > 0 ? `+${formatVnd(variance)}` : formatVnd(variance)}. Vui lòng kiểm tra lại tiền mặt thực đếm hoặc ghi chú lý do trước khi chốt ca.
                    </div>
                  )}
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">Ghi chú bàn giao ca</label>
              <input
                type="text"
                value={shiftCloseNote}
                onChange={(e) => setShiftCloseNote(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
        )}
      </SideDrawer>

      <ConfirmDialog
        open={confirmCloseShiftOpen}
        tone="primary"
        title="Xác nhận chốt ca & bàn giao két?"
        description={`Hệ thống sẽ chốt ca ${activeShift?.id || ''} với tiền thực đếm ${formatVnd(
          shiftClosingCash !== ''
            ? Math.max(0, Number(parseDigits(shiftClosingCash)) || 0)
            : shiftStats.expectedCash
        )} và lưu kết quả bàn giao ca.`}
        confirmLabel="Xác nhận chốt ca"
        onConfirm={executeClosePosShift}
        onClose={() => setConfirmCloseShiftOpen(false)}
      />

      {/* SideDrawer: Sơ đồ bàn / giường theo khu vực (X.1 & X.17) */}
      <SideDrawer
        open={tableMapDrawerOpen}
        onClose={() => setTableMapDrawerOpen(false)}
        title={isSpa ? 'Sơ đồ giường & Trạng thái phục vụ' : 'Sơ đồ bàn & Trạng thái phục vụ'}
        subtitle={
          isSpa
            ? 'Bấm 1 chạm để chuyển sang hoặc mở phiếu cho giường'
            : 'Bấm 1 chạm để chuyển sang hoặc mở hóa đơn cho bàn'
        }
        widthClass="max-w-xl"
        footer={
          <button
            type="button"
            onClick={() => setTableMapDrawerOpen(false)}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Đóng
          </button>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-2 pb-3 border-b border-slate-100">
            <label className="flex-1 block">
              <span className="block text-[11px] font-medium text-slate-900 mb-1">
                {isSpa ? 'Nhập tên giường tùy chỉnh' : 'Nhập tên bàn tùy chỉnh'}
              </span>
              <input
                type="text"
                value={activeInvoice.tableName || ''}
                onChange={(e) => updateActiveInvoice({ tableName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                updateActiveInvoice({ tableName: spotLabels.takeawayLabel });
                setTableMapDrawerOpen(false);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 transition"
            >
              {spotLabels.takeawayLabel}
            </button>
          </div>
          {tableAreasList.map((area) => (
            <div key={area.id} className="space-y-2">
              <div className="text-xs font-semibold text-slate-900 flex items-center justify-between">
                <span>{area.name}</span>
                <span className="text-[11px] font-light text-slate-500">
                  {area.tables.length} {isSpa ? 'giường' : 'bàn'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {area.tables.map((tbl) => {
                  const matchedInv = invoices.find(
                    (inv) => String(inv.tableName || '').trim().toLowerCase() === tbl.toLowerCase()
                  );
                  const qtySum = (matchedInv?.cart || []).reduce((s, it) => s + (Number(it.qty) || 0), 0);
                  const invTotal = matchedInv
                    ? calculateCartTotals(
                        matchedInv.cart || [],
                        matchedInv.discount,
                        {
                          discountType: matchedInv.discountType,
                          surcharge: matchedInv.surcharge,
                        }
                      ).total
                    : 0;
                  const occupied = Boolean(matchedInv && qtySum > 0);
                  const isCurrent = matchedInv?.id === activeInvoice?.id;
                  return (
                    <button
                      key={`${area.id}-${tbl}`}
                      type="button"
                      onClick={() => {
                        if (matchedInv) {
                          setActiveInvoiceId(matchedInv.id);
                        } else if (!activeInvoice.cart.length && !activeInvoice.tableName) {
                          updateActiveInvoice({ tableName: tbl });
                        } else {
                          const nextNum =
                            invoices.reduce((mx, inv) => {
                              const m = String(inv.label || '').match(/(\d+)/);
                              return Math.max(mx, m ? Number(m[1]) : 0);
                            }, invoices.length) + 1;
                          const created = {
                            ...createEmptyInvoice(nextNum, preset, workspace),
                            tableName: tbl,
                            label: tbl,
                          };
                          setInvoices((prev) => [...prev, created]);
                          setActiveInvoiceId(created.id);
                        }
                        setTableMapDrawerOpen(false);
                      }}
                      className={`p-3 rounded-xl border text-left transition ${
                        isCurrent
                          ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                          : occupied
                          ? 'border-amber-300 bg-amber-50/60 hover:bg-amber-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 truncate">{tbl}</span>
                        <span
                          className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                            occupied
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {occupied ? (isSpa ? 'Đang làm' : 'Đang ngồi') : 'Trống'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-700 mt-1 tabular-nums">
                        {occupied
                          ? `${qtySum} ${preset?.itemUnit || 'món'} • ${formatVnd(invTotal)}`
                          : isSpa
                          ? 'Chạm để mở giường'
                          : 'Chạm để mở bàn'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </SideDrawer>

      {/* SideDrawer: Tách / Gộp bàn */}
      <SideDrawer
        open={tableDrawerOpen}
        onClose={() => setTableDrawerOpen(false)}
        title="Tách / Gộp bàn & Đơn đang mở"
        subtitle="Chuyển món giữa các bàn hoặc gộp nhiều hóa đơn vào một bàn thanh toán"
        widthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTableDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Đóng
            </button>
            {tableDrawerTab === 'split' ? (
              <button
                type="button"
                onClick={handleConfirmSplitTable}
                className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
              >
                Tách sang bàn/đơn mới
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmMergeClick}
                className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
              >
                Gộp bàn
              </button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
            {[
              { id: 'split', label: 'Tách bàn' },
              { id: 'merge', label: 'Gộp bàn' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setTableDrawerTab(m.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  tableDrawerTab === m.id
                    ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {tableDrawerTab === 'split' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Chọn bàn / đơn nguồn cần tách
                </label>
                <SaasSelect
                  size="md"
                  value={splitSourceId || activeInvoice.id}
                  onChange={(nextId) => {
                    setSplitSourceId(nextId);
                    const nextInv = invoices.find((inv) => inv.id === nextId);
                    const resetMap = {};
                    (nextInv?.cart || []).forEach((it) => {
                      const k = String(it?.cartKey || it?.id || '');
                      if (k) resetMap[k] = 0;
                    });
                    setSplitQuantities(resetMap);
                  }}
                  options={invoices.map((inv) => ({
                    value: inv.id,
                    label: `${inv.tableName ? `${inv.tableName} (${inv.label})` : inv.label} • ${(inv.cart || []).reduce(
                      (s, it) => s + (Number(it.qty) || 0),
                      0
                    )} món`,
                  }))}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Tên bàn mới sau khi tách
                </label>
                <input
                  type="text"
                  value={splitTargetTable}
                  onChange={(e) => setSplitTargetTable(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Chọn số lượng từng món muốn chuyển sang bàn mới
                </div>
                {(() => {
                  const srcInv = invoices.find((inv) => inv.id === splitSourceId) || activeInvoice;
                  const srcCart = Array.isArray(srcInv?.cart) ? srcInv.cart : [];
                  if (srcCart.length === 0) {
                    return (
                      <div className="py-6 text-center text-xs font-light text-slate-900">
                        Đơn nguồn đang trống, chưa có món để tách.
                      </div>
                    );
                  }
                  return (
                    <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                      {srcCart.map((it) => {
                        const key = String(it.cartKey || it.id || '');
                        const maxQty = Math.max(0, Number(it.qty) || 0);
                        const curSplit = Math.max(0, Math.min(maxQty, Number(splitQuantities[key]) || 0));
                        return (
                          <div key={key} className="py-2.5 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-slate-900 truncate">{it.name}</div>
                              <div className="text-[11px] font-light text-slate-900 tabular-nums">
                                Đang có: {maxQty} • Còn lại: {Math.max(0, maxQty - curSplit)}
                              </div>
                            </div>
                            <div className="inline-flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setSplitQuantities((prev) => ({
                                    ...prev,
                                    [key]: Math.max(0, curSplit - 1),
                                  }))
                                }
                                className="w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-8 text-center text-xs font-bold text-slate-900 tabular-nums">
                                {curSplit}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSplitQuantities((prev) => ({
                                    ...prev,
                                    [key]: Math.min(maxQty, curSplit + 1),
                                  }))
                                }
                                className="w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {invoices.length < 2 ? (
                <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
                  Cần mở ít nhất 2 đơn / bàn song song (bấm nút + trên thanh đầu) để thực hiện gộp bàn.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Chọn bàn / đơn đích giữ lại
                    </label>
                    <SaasSelect
                      size="md"
                      value={mergeTargetId || activeInvoice.id}
                      onChange={(val) => {
                        setMergeTargetId(val);
                        setMergeSourceIds((prev) => prev.filter((id) => id !== val));
                      }}
                      options={invoices.map((inv) => ({
                        value: inv.id,
                        label: `${inv.tableName ? `${inv.tableName} (${inv.label})` : inv.label} • ${(inv.cart || []).reduce(
                          (s, it) => s + (Number(it.qty) || 0),
                          0
                        )} món`,
                      }))}
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="text-xs font-semibold text-slate-800">
                      Chọn các bàn nguồn muốn gộp vào bàn đích
                    </div>
                    <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                      {invoices
                        .filter((inv) => inv.id !== (mergeTargetId || activeInvoice.id))
                        .map((inv) => {
                          const checked = mergeSourceIds.includes(inv.id);
                          const qtyCount = (inv.cart || []).reduce((s, it) => s + (Number(it.qty) || 0), 0);
                          return (
                            <label
                              key={inv.id}
                              className="py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setMergeSourceIds((prev) =>
                                      prev.includes(inv.id)
                                        ? prev.filter((id) => id !== inv.id)
                                        : [...prev, inv.id]
                                    )
                                  }
                                  className="w-4 h-4 accent-[var(--fdl-primary)]"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 truncate">
                                    {inv.tableName ? `${inv.tableName} (${inv.label})` : inv.label}
                                  </div>
                                  <div className="text-[11px] font-light text-slate-900 tabular-nums">
                                    {qtyCount} món{inv.kitchenTicketId ? ` • Đã gửi bếp (${inv.kitchenTicketId})` : ''}
                                  </div>
                                </div>
                              </div>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={confirmMergeOpen}
        tone="primary"
        title="Xác nhận gộp bàn đã gửi bếp?"
        description="Một hoặc nhiều bàn đang chọn đã gửi phiếu bếp. Sau khi gộp, hệ thống sẽ đồng bộ lại món trên phiếu bếp bàn đích và đóng các bàn nguồn."
        confirmLabel="Xác nhận gộp bàn"
        onConfirm={executeMergeTables}
        onClose={() => setConfirmMergeOpen(false)}
      />

      {lastOrder && (
        <ReceiptModal
          order={lastOrder}
          docType={lastOrderDocType || undefined}
          autoPrintOnOpen={lastOrderAutoPrint}
          workspace={workspace}
          catalogs={catalogs}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => {
            if (queuedKitchenPrint && lastOrderDocType !== 'kitchen_ticket') {
              const nextTicket = queuedKitchenPrint;
              setQueuedKitchenPrint(null);
              setLastOrderDocType('kitchen_ticket');
              setLastOrderAutoPrint(true);
              setLastOrder(nextTicket);
              return;
            }
            setQueuedKitchenPrint(null);
            setLastOrder(null);
            setLastOrderDocType('');
            setLastOrderAutoPrint(false);
          }}
        />
      )}

      <SideDrawer
        open={feedbackDrawerOpen}
        onClose={() => {
          if (!posTicketSubmitting) setFeedbackDrawerOpen(false);
        }}
        title="Báo lỗi & Góp ý"
        subtitle="Gửi Ticket cho kỹ thuật kèm lỗi gần nhất và ảnh màn hình POS"
        widthClass="max-w-lg"
        onSubmit={handleSubmitPosFeedback}
        footer={
          <>
            <button
              type="button"
              disabled={posTicketSubmitting}
              onClick={() => setFeedbackDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={
                posTicketSubmitting ||
                (!posTicketSubject.trim() &&
                  !posTicketDetail.trim() &&
                  !(posTicketAttachError && Boolean(getLatestSessionError())))
              }
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>{posTicketSubmitting ? 'Đang gửi...' : 'Gửi báo lỗi'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="pos-ticket-category"
              className="block text-xs font-semibold text-slate-800"
            >
              Phân loại vấn đề
            </label>
            <SaasSelect
              value={posTicketCategory}
              onChange={setPosTicketCategory}
              options={POS_TICKET_CATEGORY_OPTIONS}
              size="md"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pos-ticket-subject"
              className="block text-xs font-semibold text-slate-800"
            >
              Tiêu đề vấn đề
            </label>
            <input
              id="pos-ticket-subject"
              type="text"
              value={posTicketSubject}
              onChange={(e) => setPosTicketSubject(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pos-ticket-detail"
              className="block text-xs font-semibold text-slate-800"
            >
              Mô tả chi tiết
            </label>
            <textarea
              id="pos-ticket-detail"
              rows={3}
              value={posTicketDetail}
              onChange={(e) => setPosTicketDetail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>

          <SupportTicketFields
            idPrefix="pos-drawer-ticket"
            attachLatestError={posTicketAttachError}
            onToggleAttachLatestError={setPosTicketAttachError}
            attachScreenshot={posTicketAttachScreenshot}
            onToggleAttachScreenshot={setPosTicketAttachScreenshot}
            screenshotDataUrl={posTicketScreenshot}
            onScreenshotChange={setPosTicketScreenshot}
            capturingScreenshot={posTicketCapturing}
            onRecaptureScreenshot={async () => {
              setPosTicketCapturing(true);
              try {
                const shot = await captureCompressedScreenshot();
                if (shot) {
                  setPosTicketScreenshot(shot);
                  setPosTicketAttachScreenshot(true);
                }
              } finally {
                setPosTicketCapturing(false);
              }
            }}
          />

          {posTicketSuccess && (
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1.5 text-xs text-slate-900 font-medium">
              {posTicketSuccess}
            </div>
          )}

          {posTicketError && (
            <div className="border-l-2 border-rose-500 pl-3 py-1.5 text-xs text-rose-700">
              {posTicketError}
            </div>
          )}
        </div>
      </SideDrawer>

      <WeightPricingPopover
        open={weightPopoverState.open}
        onClose={() => setWeightPopoverState((s) => ({ ...s, open: false }))}
        item={weightPopoverState.item}
        product={weightPopoverState.product}
        preset={preset}
        workspace={workspace}
        initialMode={weightPopoverState.initialMode}
        onApply={handleApplyWeightPricing}
      />

      <FnbModifierDrawer
        open={fnbModifierState.open}
        onClose={() => setFnbModifierState((s) => ({ ...s, open: false }))}
        product={fnbModifierState.product}
        initialModifier={fnbModifierState.initialModifier}
        tableName={activeInvoice?.tableName || 'Tại quầy'}
        onConfirm={handleApplyFnbModifier}
      />

      <SpotlightTour
        open={tourOpen}
        tourContext="pos"
        roleMode={roleMode}
        steps={posTourSteps}
        onFinish={closePosTour}
        onSkip={closePosTour}
      />
    </div>
  );
}
