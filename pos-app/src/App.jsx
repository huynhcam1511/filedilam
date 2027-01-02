import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signInWithPopup, signOut } from 'firebase/auth';
import { arrayUnion, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Bell,
  ChevronDown,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Package,
  Receipt,
  ShoppingCart,
  Sparkles,
  Store,
  Wallet,
  X,
  TrendingUp,
  Users,
  Settings,
  Clock,
  ArrowDownToLine,
  ArrowLeft,
  Boxes,
  CalendarClock,
  Factory,
  BookOpen,
  PhoneCall,
  WifiOff,
} from 'lucide-react';
import { auth, db, googleProvider } from './firebase';
import SideDrawer from './components/SideDrawer';
import { APP_ID, buildUsageMeters, computeHistoryCutoffMs, DEFAULT_NAV_ORDER, DEFAULT_PRINT_PAPER_SIZES_BY_TYPE, DEFAULT_ROLE_PERMISSIONS, evaluateDeviceSessions, filterFreshSessions, formatUserIdentity, getEffectiveLimits, getLocationKind, getMonthKey, getPlanExpiryMeta, getTierDisplayName, getTodayKey, hasPermission, hasTierFeature, isSessionFresh, loadNavPrefs, MANAGEMENT_PORTAL_PERMS, PLAN_LIMITS, resolveEffectiveTier, resolveIndustryEntitlement, resolvePaperSizeForDocType, resolveTrialWindowState, resolveWeekIsoInfo, saveNavPrefs, syncStaffToSecurityMembers } from './services/quota';
import {
  getDefaultBusinessTypesForIndustry,
  getIndustryPreset,
  getModuleDisplayLabel,
  INDUSTRY_PRESETS,
  resolveIndustryPosFeatures,
  resolveIndustryPreset,
  resolveWorkspaceBusinessTypes,
  resolveWorkspaceEnabledModules,
} from './services/industryPresets';
import { DEFAULT_CASHBOOK_CATEGORIES, DEFAULT_CUSTOMER_GROUPS, DEFAULT_LOYALTY_CONFIG, loadWorkspaceCatalogs, saveWorkspaceCatalogs } from './services/masterCatalogs';
import {
  calculateDistanceMeters,
  getPosLockModeStorage,
  loadAuditLogs,
  buildFieldDiffs,
  normalizePosLockIdleMinutes,
  ORDER_AUDIT_LABELS,
  loadSecurityConfig,
  recordAuditLog,
  saveSecurityConfig,
  setPosLockModeStorage,
} from './services/auditLog';
import { applyBrandCssVars, buildThemeCssVars, getShopTheme, initBrandThemeSync, isGenericOrOtherPresetShopName, LAST_WS_STORAGE_KEY, loadShopBrand, saveShopBrand } from './services/shopTheme';
import { decryptText, isEncryptedValue } from './services/crypto';
import { DEMO_ATTENDANCE, DEMO_CASHBOOK, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_ROSTER, DEMO_SHIFTS, DEMO_STAFF, DEMO_STOCK_INS, getDemoDataset, getExtraDemoCollections } from './services/demoData';
import { CORE_VERSION } from './services/appVersion';
import {
  claimPendingEntitlement,
  claimShopSlug,
  createBookingWithDepositTransaction,
  createSupportErrorTicket,
  deleteWorkspaceSubdoc,
  ensureWorkspaceAndSeed,
  ensureWorkspaceShopCode,
  fetchUserTelemetryFlags,
  fetchWeeklyFeedbackTelemetryDoneWeek,
  getWorkspaceId,
  incrementProActionUsage,
  isValidShopCode,
  loadDemoSubcollection,
  markSpotlightTourSeenTelemetry,
  pickNewerSemver,
  readWeeklyFeedbackLocalStatus,
  reportClientError,
  resolveShopCodeOrSlug,
  resolveStaffInvite,
  resolveStaffWorkspaceMap,
  saveDemoSubcollection,
  saveWorkspaceSubdoc,
  seedIndustryDemoData,
  submitBetaFeedback,
  submitWeeklyFeedback,
  subscribeWorkspaceSubcollection,
  syncFoodAppOrders,
  syncWorkspaceStaffInvites,
  trackSignInTelemetry,
  upgradeLegacySeedProducts,
  upgradeLegacySeedCashbook,
  upgradeLegacySeedCollection,
  clearWorkspaceDemoData,
  writeWeeklyFeedbackLocalStatus,
  generateRecordId,
  saveContractTransaction,
  saveRentalHandoverTransaction,
  createTripManifestTransaction,
  recordOrderDeliveryBatch,
  saveUtilityBillsBatchTransaction,
} from './services/posStore';
import ProductionOrdersPage from './modules/ProductionOrdersPage';
import BranchTransferPage from './modules/BranchTransferPage';
import VariantsMatrixPage from './modules/VariantsMatrixPage';
import LotExpiryPage from './modules/LotExpiryPage';
import WeightPricingPage from './modules/WeightPricingModule';
import ServicePackagesPage from './modules/ServicePackagesPage';
import SerialWarrantyPage from './modules/SerialWarrantyPage';
import { ContractsRentalPage } from './modules/ContractsRentalPage';
import { FleetConsignmentPage } from './modules/FleetConsignmentPage';
import { UtilityBillingPage } from './modules/UtilityBillingPage';
import LoginPage from './pages/LoginPage';
import AccountPage from './pages/AccountPage';
import ReportsCatalogPage from './pages/ReportsCatalogPage';
import DashboardPage from './pages/DashboardPage';
import PosPage from './pages/PosPage';
import OrdersPage from './pages/OrdersPage';
import CashbookPage from './pages/CashbookPage';
import InventoryPage from './pages/InventoryPage';
import BookingsPage, { PublicBookingView } from './pages/BookingsPage';
import KitchenPage from './pages/KitchenPage';
import {
  LowStockPage,
  CustomersPage,
  SimpleSettingsPage,
  PublicFeedbackView,
} from './pages/ExtraPages';
import { ShiftsPage, StockInPage, RecurringExpensesPage } from './pages/CoreOperationsPages';
import { HrStaffPage, HrPayrollPage } from './pages/HrPages';
import PromotionsPage from './pages/PromotionsPage';
import ReceiptModal from './components/ReceiptModal';
import TopNavBar from './components/TopNavBar';
import SidebarNav, { canAccessNavTab, FNB_OPTION_INDUSTRIES, getPageTitleByTab } from './components/SidebarNav';
import MobileBottomBar from './components/MobileBottomBar';
import OnboardingModal from './components/OnboardingModal';
import PasswordConfirmDialog from './components/PasswordConfirmDialog';
import ManagerPasscodeModal from './components/ManagerPasscodeModal';
import SpotlightTour, { hasSeenTour, markTourSeen } from './components/SpotlightTour';
import HelpChatDrawer from './components/HelpChatDrawer';
import ChatCenterPage from './pages/ChatCenterPage';
import WeeklyFeedbackModal from './components/WeeklyFeedbackModal';
import WhatsNewModal from './components/WhatsNewModal';
import { buildBlankWorkspaceState, isDemoRecord, isDemoRecordId, isSoftDeletedRecord } from './services/setupProgress';
import { translateAppError } from './services/errorMessages';
import {
  captureCompressedScreenshot,
  captureSessionError,
  getLatestSessionError,
  installApiFetchObserver,
  registerErrorContextProvider,
} from './services/errorTelemetry';
import { Agentation } from 'agentation';

if (typeof window !== 'undefined') {
  initBrandThemeSync();
}

const APP_VERSION = CORE_VERSION;

const NEW_MODULE_SUBCOL_KEYS = [
  'production_orders',
  'branch_transfers',
  'product_lots',
  'product_serials',
  'warranty_tickets',
  'service_packages',
  'contracts',
  'utility_readings',
  'trip_manifests',
  'post_production',
  'delivery_batches',
  'exchange_tickets',
  'repair_orders',
  'vehicle_profiles',
  'room_units',
  'loss_adjustments',
  'waybills',
  'rental_handovers',
  'labo_orders',
  'laundry_tickets',
];
const NEW_MODULE_SUBCOL_SET = new Set(NEW_MODULE_SUBCOL_KEYS);

class TabErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMsg: '',
      errorRecord: null,
      sending: false,
      sentTicketId: '',
      sendError: '',
    };
    this.handleSendBoundaryError = this.handleSendBoundaryError.bind(this);
  }
  static getDerivedStateFromError(err) {
    return {
      hasError: true,
      errorMsg: translateAppError(err, 'Có lỗi nhỏ khi tải mục này. Vui lòng thử lại.'),
      sending: false,
      sentTicketId: '',
      sendError: '',
    };
  }
  componentDidCatch(error, errorInfo) {
    const rec = captureSessionError({
      category: 'render_boundary',
      error,
      componentStack: errorInfo?.componentStack || '',
      tab: this.props.tabKey || 'app',
      action: 'TabErrorBoundary',
    });
    this.setState({ errorRecord: rec });
    try {
      this.props.onCaptureError?.(error, errorInfo, rec);
    } catch {}
  }
  componentDidUpdate(prevProps) {
    if (prevProps.tabKey !== this.props.tabKey && this.state.hasError) {
      this.setState({
        hasError: false,
        errorMsg: '',
        errorRecord: null,
        sending: false,
        sentTicketId: '',
        sendError: '',
      });
    }
  }
  async handleSendBoundaryError() {
    if (this.state.sending || this.state.sentTicketId) return;
    if (typeof this.props.onSendErrorTicket !== 'function') return;
    this.setState({ sending: true, sendError: '' });
    try {
      const shot =
        this.state.errorRecord?.screenshotDataUrl || (await captureCompressedScreenshot());
      const res = await this.props.onSendErrorTicket(this.state.errorRecord, shot);
      if (res?.ok && res?.ticketId) {
        this.setState({ sending: false, sentTicketId: res.ticketId, sendError: '' });
      } else {
        this.setState({
          sending: false,
          sendError:
            res?.error ||
            'Chưa gửi được báo lỗi tự động. Vui lòng liên hệ Zalo 0938.134.576.',
        });
      }
    } catch (err) {
      this.setState({
        sending: false,
        sendError: `${translateAppError(err, 'Chưa gửi được báo lỗi.')} Liên hệ Zalo 0938.134.576.`,
      });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center space-y-3">
          <div className="text-sm font-bold text-slate-900">Có lỗi nhỏ khi tải mục này</div>
          <div className="text-xs text-slate-600 max-w-md mx-auto">{this.state.errorMsg}</div>
          <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => {
                this.setState({
                  hasError: false,
                  errorMsg: '',
                  errorRecord: null,
                  sending: false,
                  sentTicketId: '',
                  sendError: '',
                });
                this.props.onReset?.();
              }}
              className="h-9 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold"
            >
              Quay về Trang chủ
            </button>
            {typeof this.props.onSendErrorTicket === 'function' && (
              this.state.sentTicketId ? (
                <span className="h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5">{/* // semantic-status */}
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />{/* // semantic-status */}
                  <span>Đã gửi báo lỗi ({this.state.sentTicketId})</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={this.state.sending}
                  onClick={this.handleSendBoundaryError}
                  className="h-9 px-4 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold disabled:opacity-50 transition"
                >
                  {this.state.sending ? 'Đang gửi báo lỗi...' : 'Gửi báo lỗi cho kỹ thuật'}
                </button>
              )
            )}
          </div>
          {this.state.sendError && (
            <div className="text-xs text-rose-600 max-w-md mx-auto">{this.state.sendError}</div>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

function isStaleDemoDocs(docsList, targetList, kind) {
  if (!Array.isArray(docsList) || docsList.length === 0) return false;
  if (!Array.isArray(targetList) || targetList.length === 0) return false;
  if (docsList.some((d) => d?.isDemo === false)) return false;
  if (!docsList.every((d) => isDemoRecord(d, kind))) return false;
  const targetIds = new Set(targetList.map((x) => x.id));
  if (docsList.some((d) => !targetIds.has(d.id))) return true;
  const upgradeFloor = Math.max(1, Math.floor(targetList.length * 0.8));
  return docsList.length < targetList.length && docsList.length <= upgradeFloor;
}

function readLocalWorkspaceFallback(scopeKey = '') {
  try {
    const suffix = scopeKey ? `_${scopeKey}` : '';
    if (!suffix) {
      return {
        shopName: '',
        bankBin: '970422',
        accountNo: '',
        accountName: '',
      };
    }
    return {
      shopName: localStorage.getItem(`fdl_pos_shop_name${suffix}`) || '',
      bankBin: localStorage.getItem(`fdl_pos_bank_bin${suffix}`) || '970422',
      accountNo: localStorage.getItem(`fdl_pos_bank_acc${suffix}`) || '',
      accountName: localStorage.getItem(`fdl_pos_bank_name${suffix}`) || '',
    };
  } catch {
    return {};
  }
}

function readGuestJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeGuestJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function readCachedLastWsId() {
  try {
    return typeof localStorage !== 'undefined'
      ? String(localStorage.getItem(LAST_WS_STORAGE_KEY) || '').trim()
      : '';
  } catch {
    return '';
  }
}

function resolveOrderPrintDocType(order) {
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
    order.shippingAddress ||
    order.deliveryAddress ||
    order.carrier ||
    order.courierName ||
    order.trackingCode ||
    (order.shippingStatus && !['none', 'completed'].includes(order.shippingStatus))
  ) {
    return 'delivery';
  }
  return 'sales_receipt';
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [wsId, setWsId] = useState('');
  const wsIdRef = useRef(wsId);
  wsIdRef.current = wsId;
  const deferredWizardUserRef = useRef(null);
  const [workspace, setWorkspace] = useState(() => readLocalWorkspaceFallback());
  const [rawProducts, setRawProducts] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cashbook, setCashbook] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [stockIns, setStockIns] = useState([]);
  const [partners, setPartners] = useState([]);
  const partnersRef = useRef(partners);
  partnersRef.current = partners;
  const [syncedFlags, setSyncedFlags] = useState({ products: false, orders: false, cashbook: false, workspace: false });
  const [workspaceServerReady, setWorkspaceServerReady] = useState(false);
  const [syncSlow, setSyncSlow] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [rosterByWeek, setRosterByWeek] = useState({});
  const [attendance, setAttendance] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [kitchenTickets, setKitchenTickets] = useState([]);
  const [productCategories, setProductCategories] = useState([]);
  const [optionGroups, setOptionGroups] = useState([]);
  const [combos, setCombos] = useState([]);
  const [priceBooks, setPriceBooks] = useState([]);
  const [customerGroups, setCustomerGroups] = useState(DEFAULT_CUSTOMER_GROUPS);
  const [loyaltyConfig, setLoyaltyConfig] = useState(DEFAULT_LOYALTY_CONFIG);
  const [cashbookCategories, setCashbookCategories] = useState(DEFAULT_CASHBOOK_CATEGORIES);
  const [roles, setRoles] = useState([]);
  const [moduleCollections, setModuleCollections] = useState({});
  const [pendingBookingOrder, setPendingBookingOrder] = useState(null);
  const [prefillBookingOrder, setPrefillBookingOrder] = useState(null);
  const [prefillTableOrder, setPrefillTableOrder] = useState(null);
  const [prefillBookingCustomer, setPrefillBookingCustomer] = useState(null);
  const [customerRouteIntent, setCustomerRouteIntent] = useState(null);
  const roster = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
    const curWeekKey = `week_${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
    if (rosterByWeek && rosterByWeek[curWeekKey]) return rosterByWeek[curWeekKey];
    const keys = Object.keys(rosterByWeek || {});
    return rosterByWeek?.default || (keys.length ? rosterByWeek[keys[0]] : {}) || {};
  }, [rosterByWeek]);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [tier, setTier] = useState('free');
  const [appEntitlement, setAppEntitlement] = useState(null);
  const [staffSession, setStaffSession] = useState(null);
  const [inviteMismatch, setInviteMismatch] = useState(null);
  const [blockedInfo, setBlockedInfo] = useState(null);
  const [previewTier, setPreviewTier] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        return (new URLSearchParams(window.location.search).get('previewTier') || '').toLowerCase();
      } catch {
        return '';
      }
    }
    return '';
  });
  const [freeBetaMode, setFreeBetaMode] = useState(true);
  const [usage, setUsage] = useState({ ordersCount: 0, proActionsCount: 0 });
  const [hasPriorPaidBaseOrder, setHasPriorPaidBaseOrder] = useState(false);
  const [firstTimeBonusMonths, setFirstTimeBonusMonths] = useState(1);
  const [renewalBannerDismissed, setRenewalBannerDismissed] = useState(false);
  const [appPosExitPwdOpen, setAppPosExitPwdOpen] = useState(false);
  const pendingAppPosExitRef = useRef(null);
  const [posLockMode, setPosLockMode] = useState(false);
  const [posUnlocked, setPosUnlocked] = useState(false);
  const [passcodeModalOpen, setPasscodeModalOpen] = useState(false);
  const [passcodeModalMode, setPasscodeModalMode] = useState('verify');
  const pendingPasscodeActionRef = useRef(null);
  const [entitlementReady, setEntitlementReady] = useState(false);
  const [entitlementSnapshotLoaded, setEntitlementSnapshotLoaded] = useState(false);
  const [initialUpgradePlan, setInitialUpgradePlan] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const persistedRole = localStorage.getItem('fdl_pos_role_mode') || '';
      if (persistedRole === 'staff' || persistedRole === 'kitchen') {
        return '';
      }
      const up = new URLSearchParams(window.location.search).get('upgrade') || '';
      return /^(go|plus|pro|addon_branch|addon_warehouse|addon_staff)(_3month|_6month|_yearly)?$/i.test(up.trim())
        ? up.trim().toLowerCase()
        : '';
    } catch {
      return '';
    }
  });
  const [tab, setTab] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const persistedRole = localStorage.getItem('fdl_pos_role_mode') || '';
        if (persistedRole === 'kitchen') {
          return 'kitchen';
        }
        if (persistedRole === 'staff') {
          return 'pos';
        }
        if (sessionStorage.getItem('fdl_post_login_portal') === 'pos') {
          return 'pos';
        }
        const params = new URLSearchParams(window.location.search);
        const modeParam = params.get('mode');
        if (window.__FDL_LAUNCH_CONTEXT__?.initialTab === 'pos' || modeParam === 'pos') {
          return 'pos';
        }
        const up = params.get('upgrade') || '';
        const viewParam = (params.get('view') || '').toLowerCase();
        const settingsParam = (params.get('settings') || '').toLowerCase();
        if (
          /^(go|plus|pro|addon_branch|addon_warehouse|addon_staff)(_3month|_6month|_yearly)?$/i.test(up.trim()) ||
          viewParam === 'renew' ||
          settingsParam === 'subscription'
        ) {
          return 'settings';
        }
      } catch {}
    }
    return 'dashboard';
  });
  const [lastManagementTab, setLastManagementTab] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem('fdl_sidebar_collapsed');
      if (saved === '1' || saved === '0') return saved === '1';
      if (typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });
  const [sidebarHoverExpanded, setSidebarHoverExpanded] = useState(false);
  const [resetOobCode, setResetOobCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const sp = new URLSearchParams(window.location.search || '');
      return sp.get('mode') === 'resetPassword' && sp.get('oobCode') ? String(sp.get('oobCode')).trim() : '';
    } catch {
      return '';
    }
  });
  const [visibleIndustryIds, setVisibleIndustryIds] = useState(null);
  const [syncedEmailMeta, setSyncedEmailMeta] = useState({ email: '', verified: false, verifiedFor: '' });
  const [entitlementEmailMeta, setEntitlementEmailMeta] = useState({ email: '', verified: false, verifiedFor: '' });
  const [settingsInitialTab, setSettingsInitialTab] = useState(() => {
    if (initialUpgradePlan) return 'subscription';
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (
          (params.get('view') || '').toLowerCase() === 'renew' ||
          (params.get('settings') || '').toLowerCase() === 'subscription'
        ) {
          return 'subscription';
        }
      } catch {}
    }
    return 'hub';
  });
  const [settingsNavSeq, setSettingsNavSeq] = useState(0);
  const [chatCenterInitialTab, setChatCenterInitialTab] = useState('assistant');
  const [chatCenterNavSeq, setChatCenterNavSeq] = useState(0);
  const [hrRouteIntent, setHrRouteIntent] = useState(null);
  const [ordersPreset, setOrdersPreset] = useState('all');
  const [bookingsPreset, setBookingsPreset] = useState('all');
  const [customersInitialKind, setCustomersInitialKind] = useState('customer');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [masterCatalogs, setMasterCatalogs] = useState(() => loadWorkspaceCatalogs('demo', 'retail_fnb', {}));
  const [securityConfig, setSecurityConfig] = useState(() => loadSecurityConfig('demo', ''));
  const [auditLogs, setAuditLogs] = useState(() => loadAuditLogs('demo'));
  const [gpsStatus, setGpsStatus] = useState({ checked: false, allowed: true, distance: null, nearestName: '', error: '' });
  const [deviceId] = useState(() => {
    try {
      const existing = localStorage.getItem('fdl_device_id');
      if (existing) return existing;
      const next = `DEV-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem('fdl_device_id', next);
      return next;
    } catch {
      return `DEV-${Date.now().toString(36).toUpperCase()}`;
    }
  });
  const [activeSessions, setActiveSessions] = useState([]);
  const prunedSessionIdsRef = useRef(new Set());
  const [sessionRevokedMsg, setSessionRevokedMsg] = useState('');
  const [rolePermissions, setRolePermissions] = useState(DEFAULT_ROLE_PERMISSIONS);
  const [showGuide, setShowGuide] = useState(false);
  const [guideSection, setGuideSection] = useState('quickstart');
  const [tourOpen, setTourOpen] = useState(false);
  const [tourContext, setTourContext] = useState('welcome');
  const [tourAllowDismiss, setTourAllowDismiss] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const whatsNewAutoShownRef = useRef('');
  const [weeklyFeedbackOpen, setWeeklyFeedbackOpen] = useState(false);
  const [weeklyFeedbackSubmitting, setWeeklyFeedbackSubmitting] = useState(false);
  const weeklyFeedbackAutoShownRef = useRef('');
  const [telemetryWeeklyDoneWeek, setTelemetryWeeklyDoneWeek] = useState('');
  const [telemetryTourSeen, setTelemetryTourSeen] = useState(false);
  const [telemetryWeeklyLoaded, setTelemetryWeeklyLoaded] = useState(false);
  const syncedOwnerVerifiedEmailRef = useRef('');
  const [staffAccessDeniedMsg, setStaffAccessDeniedMsg] = useState('');
  const [globalToast, setGlobalToast] = useState({ text: '', tone: 'success', errorRecord: null, durationMs: 3500 });
  const [toastTicketState, setToastTicketState] = useState({ sending: false, sentTicketId: '', errorMsg: '' });
  const toastTimerRef = useRef(null);
  const toastHoveredRef = useRef(false);
  const toastSendingRef = useRef(false);
  const showGlobalToastRef = useRef(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const wasOfflineRef = useRef(false);
  const [privacyPin, setPrivacyPin] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);
  const [fbTopics, setFbTopics] = useState([]);
  const [fbText, setFbText] = useState('');
  const [fbPhone, setFbPhone] = useState('');
  const [fbSent, setFbSent] = useState(false);
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [reprintOrder, setReprintOrder] = useState(null);
  const [reprintDocType, setReprintDocType] = useState('');
  const [initialPosMode, setInitialPosMode] = useState('');
  const [isSyncingFoodApp, setIsSyncingFoodApp] = useState(false);
  const processedAutoPrintIdsRef = useRef(new Set());
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return localStorage.getItem('fdl_needs_onboarding') === '1';
    } catch {
      return false;
    }
  });
  const explicitWsInviteRef = useRef(false);
  const migratedShopCodeWsRef = useRef(new Set());
  const [shopCode, setShopCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      if (window.__FDL_LAUNCH_CONTEXT__?.shopCode) {
        return String(window.__FDL_LAUNCH_CONTEXT__.shopCode).trim();
      }
      return (new URLSearchParams(window.location.search).get('s') || '').trim();
    } catch {
      return '';
    }
  });
  const [shopSlug, setShopSlug] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      if (window.__FDL_LAUNCH_CONTEXT__?.shopSlug) {
        return String(window.__FDL_LAUNCH_CONTEXT__.shopSlug);
      }
      const sp = (new URLSearchParams(window.location.search).get('shop') || '').trim();
      return sp && !/_pos($|_)/i.test(sp) ? sp : '';
    } catch {
      return '';
    }
  });
  const [launchContext, setLaunchContext] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const sParam = params.get('s');
        const shopParam = params.get('shop');
        const inviteParam = params.get('invite');
        const modeParam = params.get('mode');
        const wantLoginView = params.get('view') === 'login';
        const rawIndParam = (params.get('industry') || '').trim();
        const indParam = rawIndParam ? resolveIndustryPreset(rawIndParam).id : '';
        const cleanSParam = String(sParam || '').trim();
        const cleanShopParam = String(shopParam || '').trim();
        const isWsIdShop = Boolean(cleanShopParam && /_pos($|_)/i.test(cleanShopParam));

        if (inviteParam) {
          explicitWsInviteRef.current = true;
          sessionStorage.setItem('fdl_target_shop_ws', inviteParam.trim());
        } else if (isWsIdShop) {
          explicitWsInviteRef.current = true;
          sessionStorage.setItem('fdl_target_shop_ws', cleanShopParam);
        } else if (cleanSParam || (cleanShopParam && !isWsIdShop)) {
          try {
            sessionStorage.removeItem('fdl_target_shop_ws');
          } catch {}
        }

        if (inviteParam || isWsIdShop) {
          window.history.replaceState({}, '', '/');
        } else if (window.location.hash === '#phan-he' && !(cleanSParam || (cleanShopParam && !isWsIdShop))) {
          window.history.replaceState({}, '', '/');
        }

        if (wantLoginView && !cleanSParam && !(cleanShopParam && !isWsIdShop)) {
          try {
            localStorage.removeItem('fdl_launch_ctx');
            localStorage.removeItem('fdl_needs_onboarding');
          } catch {}
          return null;
        }

        if (params.get('booking') === '1' && (cleanSParam || (cleanShopParam && !isWsIdShop))) {
          return {
            appId: 'pos',
            ...(cleanSParam ? { shopCode: cleanSParam } : {}),
            ...(cleanShopParam && !isWsIdShop ? { shopSlug: cleanShopParam } : {}),
            bookingMode: true,
            shopLogin: false,
            guestTrial: false,
          };
        }

        if (params.get('feedback') === '1' && (cleanSParam || (cleanShopParam && !isWsIdShop))) {
          return {
            appId: 'pos',
            ...(cleanSParam ? { shopCode: cleanSParam } : {}),
            ...(cleanShopParam && !isWsIdShop ? { shopSlug: cleanShopParam } : {}),
            feedbackMode: true,
            shopLogin: false,
            guestTrial: false,
          };
        }

        if (window.__FDL_LAUNCH_CONTEXT__) {
          const bootCtx = window.__FDL_LAUNCH_CONTEXT__;
          const resolvedInd = indParam || (bootCtx.industry ? resolveIndustryPreset(bootCtx.industry).id : '');
          const normalizedBoot = {
            ...bootCtx,
            ...(resolvedInd ? { industry: resolvedInd } : {}),
            ...(indParam ? { explicitIndustry: true } : {}),
          };
          if ((cleanSParam || (cleanShopParam && !isWsIdShop)) && normalizedBoot.shopLogin) {
            return { ...normalizedBoot, guestTrial: false };
          }
          return normalizedBoot;
        }
        if (cleanSParam || (cleanShopParam && !isWsIdShop)) {
          return {
            appId: 'pos',
            ...(cleanSParam ? { shopCode: cleanSParam } : {}),
            ...(cleanShopParam && !isWsIdShop ? { shopSlug: cleanShopParam } : {}),
            ...(indParam ? { industry: indParam, explicitIndustry: true } : {}),
            shopLogin: true,
            guestTrial: false,
            ...(modeParam === 'pos' ? { initialTab: 'pos' } : {}),
          };
        }
        if (indParam) {
          const ctx = {
            appId: 'pos',
            industry: indParam,
            explicitIndustry: true,
            guestTrial: Boolean(window.__FDL_LAUNCH_CONTEXT__?.guestTrial ?? true),
          };
          localStorage.setItem('fdl_launch_ctx', JSON.stringify(ctx));
          return ctx;
        }
      } catch {}
      if (window.__FDL_LAUNCH_CONTEXT__) {
        return window.__FDL_LAUNCH_CONTEXT__;
      }
    }
    try {
      const raw = localStorage.getItem('fdl_launch_ctx');
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && parsed.industry) {
        return { ...parsed, industry: resolveIndustryPreset(parsed.industry).id };
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const shopCodeRef = useRef(shopCode);
  const shopSlugRef = useRef(shopSlug);
  const launchContextRef = useRef(launchContext);
  useEffect(() => {
    shopCodeRef.current = shopCode;
  }, [shopCode]);
  useEffect(() => {
    shopSlugRef.current = shopSlug;
  }, [shopSlug]);
  useEffect(() => {
    launchContextRef.current = launchContext;
  }, [launchContext]);
  const [remoteVersions, setRemoteVersions] = useState({ coreVersion: '', industryVersions: {}, releaseHistory: [] });
  const initialLastWsId = useMemo(() => {
    try {
      return typeof localStorage !== 'undefined' ? String(localStorage.getItem(LAST_WS_STORAGE_KEY) || '').trim() : '';
    } catch {
      return '';
    }
  }, []);
  const isUrlIndustryActive = Boolean(
    launchContext?.explicitIndustry ||
    (typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('industry') || '').trim())
  );
  const brandScopeKey = wsId || (user === undefined && !isUrlIndustryActive ? initialLastWsId : '') || launchContext?.industry || 'retail_fnb';
  const accountTourScopeKey = user?.uid ? `uid_${user.uid}` : 'guest';
  const initialBootIndustry = resolveIndustryPreset(launchContext?.industry || 'retail_fnb').id;
  const [shopBrand, setShopBrand] = useState(() => {
    const scopeForBoot = isUrlIndustryActive
      ? initialBootIndustry
      : (initialLastWsId || initialBootIndustry);
    const loaded = loadShopBrand(scopeForBoot);
    if (loaded?.shopName && isGenericOrOtherPresetShopName(loaded.shopName, initialBootIndustry)) {
      return { ...loaded, shopName: '' };
    }
    return loaded;
  });
  const [reportPeriod, setReportPeriod] = useState('7d');
  const [roleMode, setRoleMode] = useState('owner');

  useEffect(() => {
    initBrandThemeSync();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (import.meta.env?.DEV) return;
    const { pathname, search, hash } = window.location;
    if (!pathname.startsWith('/pos')) return;
    if (pathname === '/pos/admin' || pathname.startsWith('/pos/admin/')) {
      window.location.replace('/admin' + search + hash);
    } else if (pathname === '/pos/ecom' || pathname.startsWith('/pos/ecom/')) {
      window.location.replace('/ecom' + search + hash);
    } else {
      window.history.replaceState({}, '', '/' + search + hash);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
    };
    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        showGlobalToastRef.current?.('Đã có mạng trở lại — Đang đồng bộ dữ liệu...', 'info');
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (!wsId) return;
    try {
      localStorage.setItem(LAST_WS_STORAGE_KEY, wsId);
    } catch {}
  }, [wsId]);

  useEffect(() => {
    if (tab === 'table_map') {
      setInitialPosMode('table');
      setTab('pos');
      return;
    }
    if (tab && !['pos', 'kitchen', 'settings', 'account'].includes(tab)) {
      setLastManagementTab(tab);
    }
    if (tab !== 'pos' && prefillTableOrder) {
      setPrefillTableOrder(null);
    }
  }, [tab, prefillTableOrder]);

  const handleToggleSidebar = () => {
    setSidebarHoverExpanded(false);
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fdl_sidebar_collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const activeIndForScope = resolveIndustryPreset(
      (isUrlIndustryActive && !wsId ? launchContext?.industry : '') ||
        workspaceRef.current?.industryId ||
        workspaceRef.current?.industry ||
        launchContext?.industry ||
        'retail_fnb'
    ).id;
    const loaded = loadShopBrand(brandScopeKey);
    const sanitized =
      loaded?.shopName && isGenericOrOtherPresetShopName(loaded.shopName, activeIndForScope)
        ? { ...loaded, shopName: '' }
        : loaded;
    setShopBrand(sanitized);
    applyBrandCssVars(sanitized.themeId, sanitized.secondaryThemeId, sanitized.tertiaryThemeId);
  }, [brandScopeKey, isUrlIndustryActive, wsId, launchContext?.industry]);

  useEffect(() => {
    const onBrandUpdate = (e) => {
      const d = e.detail;
      if (d && d._scopeKey && d._scopeKey !== brandScopeKey) return;
      const nextBrand = d || loadShopBrand(brandScopeKey);
      setShopBrand(nextBrand);
      if (nextBrand && (nextBrand.shopName !== undefined || nextBrand.tagline !== undefined)) {
        const nextName = String(nextBrand.shopName || '').trim();
        const scope = wsId || brandScopeKey;
        try {
          if (nextName) localStorage.setItem(`fdl_pos_shop_name_${scope}`, nextName);
        } catch {}
        setWorkspace((prev) => {
          if (!prev) return prev;
          const patchName = nextName || prev.shopName || '';
          const patchTagline = nextBrand.tagline !== undefined ? nextBrand.tagline : prev.tagline;
          if (prev.shopName === patchName && prev.tagline === patchTagline) return prev;
          return {
            ...prev,
            ...(nextName ? { shopName: nextName, name: nextName } : {}),
            ...(nextBrand.tagline !== undefined ? { tagline: nextBrand.tagline } : {}),
          };
        });
      }
    };
    window.addEventListener('fdl-brand-updated', onBrandUpdate);
    return () => window.removeEventListener('fdl-brand-updated', onBrandUpdate);
  }, [brandScopeKey, wsId]);

  const activeTheme = useMemo(() => getShopTheme(shopBrand.themeId), [shopBrand.themeId]);
  const themeVars = useMemo(
    () => buildThemeCssVars(shopBrand.themeId, shopBrand.secondaryThemeId, shopBrand.tertiaryThemeId),
    [shopBrand.themeId, shopBrand.secondaryThemeId, shopBrand.tertiaryThemeId]
  );

  useEffect(() => {
    if (user?.uid || !db) return undefined;
    const unsubPublicCfg = onSnapshot(
      doc(db, 'webapp_config', APP_ID),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() || {};
          setVisibleIndustryIds(Array.isArray(d.visibleIndustryIds) ? d.visibleIndustryIds : null);
        }
      },
      () => {}
    );
    return () => {
      try { unsubPublicCfg(); } catch {}
    };
  }, [user?.uid]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement.style;
    Object.entries(themeVars).forEach(([k, v]) => {
      rootStyle.setProperty(k, v);
    });
  }, [themeVars]);

  const hydrateSignedInUser = async (u, overrideCtx = null) => {
    if (!u) return;
    const curLaunchCtx = overrideCtx || launchContextRef.current;
    try { localStorage.setItem('fdl_last_app', 'pos'); } catch {}
    // Lưu/đồng bộ hồ sơ User ngay khi đăng nhập (kiểm tra xung đột 1 Người = 1 UID & ghi nhận lên /admin)
    const syncProfilePromise = u
      .getIdToken()
      .then(async (token) => {
        const r = await fetch('/api/webapp/sync-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            industry: curLaunchCtx?.industry || 'retail_fnb',
            email: u.email || '',
            displayName: u.displayName || '',
            photoURL: u.photoURL || '',
          }),
        });
        const data = await r.json().catch(() => null);
        if (r && r.ok && data && (data.linkedEmail || data.linkedEmailVerified || data.linkedEmailVerifiedFor)) {
          setSyncedEmailMeta({
            email: String(data.linkedEmail || '').trim(),
            verified: Boolean(data.linkedEmailVerified),
            verifiedFor: String(data.linkedEmailVerifiedFor || '').trim(),
          });
        }
        return { ok: Boolean(r && r.ok), status: r ? r.status : 0, data };
      })
      .catch(() => null);
    const isAdminEmail = ['huynhkiencam151102@gmail.com', 'kiencam.work@gmail.com'].includes(
      String(u.email || '').toLowerCase()
    );
    if (previewTier && isAdminEmail) {
      setWsId('');
      setIsDemoMode(true);
      setEntitlementReady(true);
      return;
    }
    try {
      const withTimeout = (promise, ms) =>
        Promise.race([
          promise,
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
        ]);

      // 1. Check staffWorkspaceMap/{uid} FIRST (O(1) authoritative staff/manager mapping)
      let staffMap = await withTimeout(resolveStaffWorkspaceMap(u.uid), 3500).catch(() => null);
      if (!staffMap && u.email && !/@phone\.filedilam\.vn$/i.test(u.email)) {
        const syncRes = await withTimeout(syncProfilePromise, 3500).catch(() => null);
        if (syncRes?.data?.claimedStaffInvite?.claimed) {
          staffMap = await withTimeout(resolveStaffWorkspaceMap(u.uid), 3500).catch(() => null);
        } else if (!syncRes?.ok) {
          const claimRes = await withTimeout(
            u.getIdToken().then((tok) =>
              fetch('/api/webapp/accept-staff-invite', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({}),
              }).then((r) => r.json().catch(() => null))
            ),
            3000
          ).catch(() => null);
          if (claimRes?.claimed) {
            staffMap = await withTimeout(resolveStaffWorkspaceMap(u.uid), 3500).catch(() => null);
          }
        }
      }
      if (staffMap) {
        if (staffMap.active === false) {
          setStaffAccessDeniedMsg('Tài khoản nhân viên đã bị khóa hoặc thu hồi quyền.');
          setWsId('');
          setStaffSession(null);
          setIsDemoMode(true);
          setEntitlementReady(true);
          await signOut(auth).catch(() => {});
          return;
        }
        if (staffMap.wsId) {
          const isKitchenPortal =
            staffMap.systemRoleId === 'kitchen' || staffMap.defaultPortal === 'kitchen';
          const staffRole = isKitchenPortal
            ? 'kitchen'
            : staffMap.role === 'manager'
            ? 'manager'
            : 'staff';
          const staffInd = staffMap.industryId || 'retail_fnb';
          setStaffSession({
            ...staffMap,
            workspaceId: staffMap.wsId,
            industryId: staffInd,
            branchIds: Array.isArray(staffMap.branchIds) ? staffMap.branchIds : [],
          });
          setInviteMismatch(null);
          setStaffAccessDeniedMsg('');
          setWsId(staffMap.wsId);
          setIsDemoMode(false);
          setEntitlementReady(true);
          const urlModePos =
            typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('mode') === 'pos';
          setRoleMode(staffRole);
          setTab(isKitchenPortal ? 'kitchen' : staffRole === 'staff' || urlModePos ? 'pos' : 'dashboard');
          try {
            localStorage.setItem('fdl_pos_role_mode', staffRole);
            const ctx = { appId: APP_ID, industry: staffInd, title: getIndustryPreset(staffInd).name };
            localStorage.setItem('fdl_launch_ctx', JSON.stringify(ctx));
            setLaunchContext(ctx);
          } catch {}
          return;
        }
      }

      // 2. Fallback to legacy Gmail invites
      const invite = await withTimeout(resolveStaffInvite(u.email), 3000).catch(() => null);
      if (invite && invite.workspaceId) {
        const staffRole = invite.role === 'manager' ? 'manager' : 'staff';
        const staffInd = invite.industryId || 'core';
        setStaffSession(invite);
        setInviteMismatch(null);
        setStaffAccessDeniedMsg('');
        setWsId(invite.workspaceId);
        setIsDemoMode(false);
        setEntitlementReady(true);
        const urlModePos =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('mode') === 'pos';
        setRoleMode(staffRole);
        setTab(staffRole === 'staff' || urlModePos ? 'pos' : 'dashboard');
        try {
          localStorage.setItem('fdl_pos_role_mode', staffRole);
          const ctx = { appId: APP_ID, industry: staffInd, title: getIndustryPreset(staffInd).name };
          localStorage.setItem('fdl_launch_ctx', JSON.stringify(ctx));
          setLaunchContext(ctx);
        } catch {}
        return;
      }

      let targetShopWs = '';
      try {
        targetShopWs = sessionStorage.getItem('fdl_target_shop_ws') || '';
      } catch {}
      if (explicitWsInviteRef.current && targetShopWs && targetShopWs !== `${u.uid}_${APP_ID}`) {
        setInviteMismatch({ shopWs: targetShopWs, email: u.email });
        setEntitlementReady(true);
        return;
      }

      setStaffSession(null);
      setInviteMismatch(null);
      const activeShopCode = String(shopCodeRef.current || curLaunchCtx?.shopCode || '').trim();
      const activeShopSlug = String(shopSlugRef.current || curLaunchCtx?.shopSlug || '').trim();
      const rawUrlInd =
        typeof window !== 'undefined'
          ? (new URLSearchParams(window.location.search).get('industry') || '').trim()
          : '';
      const explicitUrlInd = rawUrlInd ? resolveIndustryPreset(rawUrlInd).id : '';
      let targetInd =
        explicitUrlInd ||
        (curLaunchCtx?.industry ? resolveIndustryPreset(curLaunchCtx.industry).id : '') ||
        'retail_fnb';
      if (explicitUrlInd && curLaunchCtx?.industry !== explicitUrlInd) {
        const nextUrlCtx = {
          ...(curLaunchCtx || {}),
          appId: APP_ID,
          industry: explicitUrlInd,
          explicitIndustry: true,
        };
        setLaunchContext(nextUrlCtx);
        try {
          localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextUrlCtx));
        } catch {}
      }
      let preferredWsId = '';
      if (activeShopCode || activeShopSlug) {
        const resolvedShop = await withTimeout(
          resolveShopCodeOrSlug({ shopCode: activeShopCode, shopSlug: activeShopSlug }),
          2500
        ).catch(() => null);
        if (resolvedShop?.found && resolvedShop?.wsId?.startsWith(`${u.uid}_`)) {
          preferredWsId = resolvedShop.wsId;
          if (!explicitUrlInd && !curLaunchCtx?.industry && resolvedShop?.industry) {
            targetInd = resolveIndustryPreset(resolvedShop.industry).id;
            const syncedCtx = {
              ...(curLaunchCtx || {}),
              appId: APP_ID,
              industry: targetInd,
              shopLogin: false,
              guestTrial: false,
            };
            setLaunchContext(syncedCtx);
            try {
              localStorage.setItem('fdl_launch_ctx', JSON.stringify(syncedCtx));
            } catch {}
          }
        }
      }
      const isLegacyEcomTarget =
        rawUrlInd.toLowerCase() === 'ecom' ||
        String(curLaunchCtx?.industry || '').toLowerCase() === 'ecom' ||
        preferredWsId === getWorkspaceId(u.uid, 'ecom');
      if (isLegacyEcomTarget && !preferredWsId) {
        preferredWsId = getWorkspaceId(u.uid, 'ecom');
      }
      const syncResult = await withTimeout(syncProfilePromise, 3500).catch(() => null);
      if (
        syncResult?.data &&
        (syncResult.data.conflict === true ||
          syncResult.data.error === 'GMAIL_LINKED_TO_OTHER_UID' ||
          syncResult.status === 409)
      ) {
        setStaffAccessDeniedMsg(
          'Gmail này đang liên kết với một tài khoản SĐT — vui lòng đăng nhập bằng SĐT đó (hoặc vào Tài khoản của tôi để Liên kết Google).'
        );
        setWsId('');
        setStaffSession(null);
        setIsDemoMode(true);
        setEntitlementReady(true);
        await signOut(auth).catch(() => {});
        return;
      }

      const isExplicitIndustry = Boolean(explicitUrlInd || curLaunchCtx?.explicitIndustry);
      const seedInd = rawUrlInd.toLowerCase() === 'ecom' ? 'ecom' : targetInd;
      const fallbackWsId = preferredWsId || getWorkspaceId(u.uid, seedInd);
      const seedPromise = ensureWorkspaceAndSeed(u, seedInd, {
        explicitIndustry: isExplicitIndustry,
        ...(preferredWsId ? { preferredWsId } : {}),
      });
      let id = fallbackWsId;
      try {
        id = await withTimeout(seedPromise, 4500);
      } catch {
        seedPromise.catch(() => {});
      }
      const urlModePos =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('mode') === 'pos';
      setRoleMode('owner');
      setWsId(id);
      setIsDemoMode(false);
      setEntitlementReady(false);
      setTab(urlModePos ? 'pos' : 'dashboard');
      try {
        if (localStorage.getItem('fdl_needs_onboarding') === '1') {
          setShowOnboarding(true);
        }
      } catch {}
      trackSignInTelemetry(u).catch(() => {});
      Promise.race([
        claimPendingEntitlement(u),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ])
        .catch(() => {})
        .finally(() => setEntitlementReady(true));
    } catch {
      setWsId(`${u.uid}_${APP_ID}`);
      setIsDemoMode(true);
      setEntitlementReady(true);
    }
  };
  const hydrateSignedInUserRef = useRef(hydrateSignedInUser);
  hydrateSignedInUserRef.current = hydrateSignedInUser;

  useEffect(() => {
    window.__FDL_SET_CONTEXT__ = (ctx) => {
      if (!ctx) {
        setLaunchContext(null);
      } else {
        const sp =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const isLoginView = sp?.get('view') === 'login';
        const rawUrlInd =
          !isLoginView && sp ? (sp.get('industry') || '').trim() : '';
        const targetInd = rawUrlInd || ctx.industry || '';
        const normalizedInd = targetInd ? resolveIndustryPreset(targetInd).id : '';
        const nextCtx = {
          ...ctx,
          ...(normalizedInd ? { industry: normalizedInd } : {}),
          ...(rawUrlInd || ctx.explicitIndustry ? { explicitIndustry: true } : {}),
        };
        setLaunchContext(nextCtx);
        launchContextRef.current = nextCtx;
        if (!(typeof window !== 'undefined' && window.__FDL_TRIAL_WIZARD_ACTIVE__)) {
          const activeU = deferredWizardUserRef.current || auth?.currentUser || null;
          if (activeU && (deferredWizardUserRef.current || !wsIdRef.current)) {
            deferredWizardUserRef.current = null;
            hydrateSignedInUserRef.current?.(activeU, nextCtx);
          }
        }
      }
      if (ctx?.initialTab) setTab(ctx.initialTab);
      if (ctx?.shopCode !== undefined) setShopCode(ctx.shopCode || '');
      if (ctx?.shopSlug !== undefined) setShopSlug(ctx.shopSlug || '');
      try {
        if (localStorage.getItem('fdl_needs_onboarding') === '1') {
          setShowOnboarding(true);
        }
      } catch {}
    };
    return () => {
      if (window.__FDL_SET_CONTEXT__) delete window.__FDL_SET_CONTEXT__;
    };
  }, []);

  const handleGuestToLogin = () => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('fdl-app-locked');
      document.body.classList.remove('fdl-app-locked');
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
    try {
      localStorage.removeItem('fdl_needs_onboarding');
      localStorage.removeItem('fdl_launch_ctx');
    } catch {}
    setShowOnboarding(false);
    setLaunchContext(null);
    setShopCode('');
    setShopSlug('');
    if (typeof window !== 'undefined') {
      const nextLoginUrl = window.location.pathname.startsWith('/pos')
        ? '/pos/?view=login'
        : '/?view=login';
      window.history.replaceState({}, '', nextLoginUrl);
    }
  };

  const handleGuestToTrial = () => {
    const targetInd = resolveIndustryPreset(
      launchContext?.industry || industryId || preset?.id || 'retail_fnb'
    ).id;
    const targetLabel = String(workspace?.customIndustryName || preset?.name || '').trim();
    try {
      localStorage.removeItem('fdl_launch_ctx');
      localStorage.removeItem('fdl_needs_onboarding');
    } catch {}
    if (typeof window !== 'undefined' && typeof window.__FDL_OPEN_TRIAL__ === 'function') {
      window.__FDL_OPEN_TRIAL__(targetInd, targetLabel);
      return;
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('fdl-app-locked');
      document.body.classList.remove('fdl-app-locked');
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
    if (typeof window !== 'undefined') {
      window.location.assign(
        '/?openTrial=1&industry=' +
          encodeURIComponent(targetInd) +
          (targetLabel ? '&industryLabel=' + encodeURIComponent(targetLabel) : '')
      );
    }
  };

  const handleBackToPortal = () => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('fdl-app-locked');
      document.body.classList.remove('fdl-app-locked');
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
    if (!user) {
      try {
        localStorage.removeItem('fdl_needs_onboarding');
        localStorage.removeItem('fdl_launch_ctx');
      } catch {}
      setShowOnboarding(false);
      setLaunchContext(null);
      setShopCode('');
      setShopSlug('');
      if (typeof window.__FDL_BACK_TO_HOME__ === 'function') {
        window.__FDL_BACK_TO_HOME__();
        return;
      }
      window.location.assign('/');
      return;
    }
    if (typeof window.__FDL_BACK_TO_HOME__ === 'function') {
      window.__FDL_BACK_TO_HOME__();
    } else {
      window.location.assign('/?view=home');
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u || null);
      if (!u) {
        deferredWizardUserRef.current = null;
        setWsId('');
        setStaffSession(null);
        setInviteMismatch(null);
        setSyncedEmailMeta({ email: '', verified: false, verifiedFor: '' });
        setEntitlementEmailMeta({ email: '', verified: false, verifiedFor: '' });
        setPosUnlocked(false);
        setPasscodeModalOpen(false);
        pendingPasscodeActionRef.current = null;
        setIsDemoMode(true);
        setEntitlementReady(true);
        return;
      }
      if (typeof window !== 'undefined' && window.__FDL_TRIAL_WIZARD_ACTIVE__) {
        deferredWizardUserRef.current = u;
        return;
      }
      if (
        (typeof window !== 'undefined' &&
          (() => {
            try {
              const p = new URLSearchParams(window.location.search);
              return p.get('booking') === '1' && Boolean(p.get('s') || p.get('shop'));
            } catch {
              return false;
            }
          })()) ||
        Boolean(launchContextRef.current?.bookingMode)
      ) {
        deferredWizardUserRef.current = null;
        return;
      }
      deferredWizardUserRef.current = null;
      await hydrateSignedInUserRef.current?.(u);
    });
    return unsub;
  }, []);

  const allDemoIds = useMemo(() => {
    const prods = new Set(DEMO_PRODUCTS.map((x) => x.id));
    const orders = new Set(DEMO_ORDERS.map((x) => x.id));
    const cashbook = new Set(DEMO_CASHBOOK.map((x) => x.id));
    const shifts = new Set(DEMO_SHIFTS.map((x) => x.id));
    const stockIns = new Set(DEMO_STOCK_INS.map((x) => x.id));
    const attendance = new Set(DEMO_ATTENDANCE.map((x) => x.id));
    Object.keys(INDUSTRY_PRESETS).forEach((indId) => {
      const ds = getDemoDataset(indId);
      (ds.products || []).forEach((x) => prods.add(x.id));
      (ds.orders || []).forEach((x) => orders.add(x.id));
      (ds.cashbook || []).forEach((x) => cashbook.add(x.id));
      (ds.shifts || []).forEach((x) => shifts.add(x.id));
      (ds.stockIns || []).forEach((x) => stockIns.add(x.id));
    });
    return { prods, orders, cashbook, shifts, stockIns, attendance };
  }, []);

  const demoClearedRef = useRef(false);
  const workspaceRef = useRef(workspace);
  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);
  const workspaceIndustryRef = useRef(workspace?.industry || '');
  useEffect(() => {
    workspaceIndustryRef.current = workspace?.industry || '';
  }, [workspace?.industry]);
  useEffect(() => {
    let flag = Boolean(workspace?.demoCleared);
    if (!flag) {
      try {
        const key = wsId || brandScopeKey || 'demo';
        const allowLegacyDemoKey = Boolean(wsId || !isUrlIndustryActive);
        flag =
          localStorage.getItem(`fdl_pos_demo_cleared_${key}`) === '1' ||
          (allowLegacyDemoKey && localStorage.getItem(`fdl_pos_demo_cleared_${wsId || 'demo'}`) === '1');
      } catch {}
    }
    demoClearedRef.current = flag;
    if (flag) {
      setRawProducts((prev) => prev.filter((x) => !isDemoRecord(x, 'product', allDemoIds.prods)));
      setProducts((prev) => prev.filter((x) => !isDemoRecord(x, 'product', allDemoIds.prods)));
      setOrders((prev) => prev.filter((x) => !isDemoRecord(x, 'order', allDemoIds.orders)));
      setCashbook((prev) => prev.filter((x) => !isDemoRecord(x, 'cashbook', allDemoIds.cashbook)));
      setShifts((prev) => prev.filter((x) => !isDemoRecord(x, 'shift', allDemoIds.shifts)));
      setStockIns((prev) => prev.filter((x) => !isDemoRecord(x, 'stockIn', allDemoIds.stockIns)));
      setAttendance((prev) => prev.filter((x) => !isDemoRecord(x, 'attendance', allDemoIds.attendance)));
      setStaffList((prev) => prev.filter((x) => !isDemoRecord(x, 'staff')));
      setPartners((prev) => prev.filter((x) => !isDemoRecord(x, 'partner')));
      setBookings((prev) => prev.filter((x) => !isDemoRecord(x, 'booking')));
      setKitchenTickets((prev) => prev.filter((x) => x?.isDemo === false));
      setCombos((prev) => prev.filter((x) => !isDemoRecord(x, 'combo')));
      setModuleCollections((prev) => {
        const next = {};
        for (const k of NEW_MODULE_SUBCOL_KEYS) {
          const list = Array.isArray(prev?.[k]) ? prev[k] : [];
          next[k] = list.filter((x) => x?.isDemo === false);
        }
        return next;
      });
      setRosterByWeek({});
    }
  }, [workspace?.demoCleared, wsId, brandScopeKey, isDemoMode, isUrlIndustryActive, allDemoIds]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleSavePaperSize = (ev) => {
      const docType = String(ev?.detail?.docType || '').trim();
      const rawPaperSize = String(ev?.detail?.paperSize || '').trim();
      if (!docType || !rawPaperSize) return;
      const paperSize = resolvePaperSizeForDocType(docType, {}, rawPaperSize);
      if (!paperSize) return;
      const prevMap =
        workspaceRef.current?.printPaperSizesByType ||
        workspaceRef.current?.printConfig?.printPaperSizesByType ||
        {};
      const nextMap = {
        ...DEFAULT_PRINT_PAPER_SIZES_BY_TYPE,
        ...(prevMap && typeof prevMap === 'object' ? prevMap : {}),
        [docType]: paperSize,
      };
      try {
        localStorage.setItem('fdl_pos_print_paper_sizes_by_type', JSON.stringify(nextMap));
      } catch {}
      setWorkspace((prev) => ({
        ...(prev || {}),
        printPaperSizesByType: nextMap,
        printConfig: {
          ...(prev?.printConfig || {}),
          printPaperSizesByType: nextMap,
        },
      }));
      if (user?.uid && wsId && !isDemoMode) {
        setDoc(
          doc(db, 'webapp_workspaces', wsId),
          {
            printPaperSizesByType: nextMap,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
    };
    window.addEventListener('fdl:save-paper-size', handleSavePaperSize);
    return () => window.removeEventListener('fdl:save-paper-size', handleSavePaperSize);
  }, [user?.uid, wsId, isDemoMode]);

  const resolvedStockIns = useMemo(() => {
    const wsCancelled = Array.isArray(workspace?.cancelledDemoStockIds)
      ? workspace.cancelledDemoStockIds
      : [];
    let localCancelled = [];
    try {
      const raw = localStorage.getItem(`fdl_cancelled_demo_stockins_${wsId || 'demo'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) localCancelled = parsed;
    } catch {}
    const cancelledSet = new Set([...wsCancelled, ...localCancelled]);
    if (cancelledSet.size === 0) return stockIns;
    return (stockIns || []).map((s) =>
      s && cancelledSet.has(s.id) ? { ...s, status: 'cancelled', stockRestored: true } : s
    );
  }, [stockIns, workspace?.cancelledDemoStockIds, wsId]);

  useEffect(() => {
    if (!syncedFlags.workspace || !syncedFlags.products || !syncedFlags.orders || !syncedFlags.cashbook) return;
    setSyncSlow(false);
    if (user && !workspace?.ownerUid && !workspace?.shopName) return;
    if (demoClearedRef.current || workspace?.demoCleared || rawProducts.length > 0 || orders.length > 0 || cashbook.length > 0) return;
    const ds = getDemoDataset(launchContext?.industry);
    setProducts(ds.products.map((p) => ({ ...p, displayName: p.name })));
    setOrders(ds.orders);
    setCashbook(ds.cashbook);
    setShifts(ds.shifts);
    setStockIns(ds.stockIns);
    if (Array.isArray(ds.staff) && ds.staff.length) setStaffList(ds.staff);
    if (ds.roster) setRosterByWeek({ default: ds.roster });
  }, [launchContext?.industry, rawProducts.length, orders.length, cashbook.length, syncedFlags.workspace, syncedFlags.products, syncedFlags.orders, syncedFlags.cashbook]);

  useEffect(() => {
    if (!user || !wsId) {
      setHasPriorPaidBaseOrder(false);
      if (!user && (launchContext?.guestTrial || (launchContext?.industry && !launchContext?.shopLogin))) {
        const scopeKey = brandScopeKey;
        const activeInd = resolveIndustryPreset(launchContext?.industry || 'retail_fnb').id;
        const ds = getDemoDataset(activeInd);
        const extraDemo = getExtraDemoCollections(activeInd);
        const hasExplicitInd = Boolean(launchContext?.explicitIndustry || isUrlIndustryActive);
        let guestCleared = false;
        try {
          guestCleared =
            localStorage.getItem(`fdl_pos_demo_cleared_${scopeKey}`) === '1' ||
            (!hasExplicitInd && localStorage.getItem('fdl_pos_demo_cleared_demo') === '1');
        } catch {}
        demoClearedRef.current = guestCleared;

        const guestWsPatch = readGuestJson(`fdl_guest_workspace_${scopeKey}`, null);
        if (guestWsPatch && typeof guestWsPatch === 'object') {
          setWorkspace((prev) => ({ ...readLocalWorkspaceFallback(scopeKey), ...(prev || {}), ...guestWsPatch }));
        }

        const savedProducts = readGuestJson(`fdl_guest_products_${scopeKey}`, null);
        const nextProducts = Array.isArray(savedProducts)
          ? savedProducts
          : guestCleared
          ? []
          : ds.products;
        setRawProducts(nextProducts);
        setProducts(nextProducts.map((p) => ({ ...p, displayName: p.displayName || p.name })));

        const savedOrders = readGuestJson(`fdl_guest_orders_${scopeKey}`, null);
        setOrders(Array.isArray(savedOrders) ? savedOrders : (guestCleared ? [] : ds.orders));

        const savedCashbook = readGuestJson(`fdl_guest_cashbook_${scopeKey}`, null);
        setCashbook(Array.isArray(savedCashbook) ? savedCashbook : (guestCleared ? [] : ds.cashbook));

        const savedShifts = readGuestJson(`fdl_guest_shifts_${scopeKey}`, null);
        setShifts(Array.isArray(savedShifts) ? savedShifts : (guestCleared ? [] : ds.shifts));

        const savedStockIns = readGuestJson(`fdl_guest_stockins_${scopeKey}`, null);
        setStockIns(Array.isArray(savedStockIns) ? savedStockIns : (guestCleared ? [] : ds.stockIns));

        const savedPartners = readGuestJson(`fdl_guest_partners_${scopeKey}`, null);
        setPartners(
          Array.isArray(savedPartners)
            ? savedPartners
            : guestCleared
            ? []
            : (extraDemo.partners || [])
        );

        const savedStaff = readGuestJson(`fdl_guest_staff_${scopeKey}`, null);
        const savedRoster = readGuestJson(`fdl_guest_roster_${scopeKey}`, null);
        const savedAtt = readGuestJson(`fdl_guest_att_${scopeKey}`, null);
        setStaffList(Array.isArray(savedStaff) ? savedStaff : (guestCleared ? [] : (ds.staff || DEMO_STAFF)));
        setRosterByWeek(savedRoster && typeof savedRoster === 'object' ? savedRoster : (guestCleared ? {} : { default: ds.roster || DEMO_ROSTER }));
        setAttendance(Array.isArray(savedAtt) ? savedAtt : (guestCleared ? [] : (ds.attendance || DEMO_ATTENDANCE)));

        setBookings(loadDemoSubcollection(scopeKey, 'bookings', guestCleared ? [] : extraDemo.bookings));
        setKitchenTickets(loadDemoSubcollection(scopeKey, 'kitchen_tickets', []));
        setProductCategories(loadDemoSubcollection(scopeKey, 'productCategories', guestCleared ? [] : extraDemo.productCategories));
        setOptionGroups(loadDemoSubcollection(scopeKey, 'optionGroups', guestCleared ? [] : extraDemo.optionGroups));
        setCombos(loadDemoSubcollection(scopeKey, 'combos', guestCleared ? [] : extraDemo.combos));
        setPriceBooks(loadDemoSubcollection(scopeKey, 'priceBooks', guestCleared ? [] : extraDemo.priceBooks));
        setCustomerGroups(loadDemoSubcollection(scopeKey, 'customerGroups', extraDemo.customerGroups));
        setCashbookCategories(loadDemoSubcollection(scopeKey, 'cashbookCategories', extraDemo.cashbookCategories));
        const savedLoyalty = loadDemoSubcollection(scopeKey, 'loyaltyConfig', extraDemo.loyaltyConfig);
        setLoyaltyConfig(
          Array.isArray(savedLoyalty)
            ? (savedLoyalty[0] || DEFAULT_LOYALTY_CONFIG)
            : (savedLoyalty && typeof savedLoyalty === 'object' ? savedLoyalty : DEFAULT_LOYALTY_CONFIG)
        );
        setRoles(loadDemoSubcollection(scopeKey, 'roles', []));
        const nextModCols = {};
        for (const modSub of NEW_MODULE_SUBCOL_KEYS) {
          nextModCols[modSub] = loadDemoSubcollection(
            scopeKey,
            modSub,
            guestCleared ? [] : (extraDemo[modSub] || [])
          );
        }
        setModuleCollections(nextModCols);
        setSyncedFlags({ products: true, orders: true, cashbook: true, workspace: true });
        setEntitlementSnapshotLoaded(true);
      } else {
        setSyncedFlags({ products: false, orders: false, cashbook: false, workspace: false });
        setWorkspaceServerReady(false);
        setEntitlementSnapshotLoaded(false);
      }
      return undefined;
    }
    setSyncedFlags({ products: false, orders: false, cashbook: false, workspace: false });
    setWorkspaceServerReady(false);
    setEntitlementSnapshotLoaded(false);
    const serverWaitTimer = setTimeout(() => {
      setWorkspaceServerReady(true);
    }, 1500);
    const entWaitTimer = setTimeout(() => {
      setEntitlementSnapshotLoaded(true);
    }, 2000);
    setSyncSlow(false);
    setRawProducts([]);
    setProducts([]);
    setOrders([]);
    setCashbook([]);
    setShifts([]);
    setStockIns([]);
    setWorkspace(readLocalWorkspaceFallback(wsId));
    const syncFallbackTimer = setTimeout(() => {
      setSyncSlow(true);
    }, 4000);
    const monthKey = getMonthKey();
    const onErr = (err) => {
      clearTimeout(serverWaitTimer);
      clearTimeout(entWaitTimer);
      setIsDemoMode(true);
      setSyncedFlags({ products: true, orders: true, cashbook: true, workspace: true });
      setWorkspaceServerReady(true);
      setEntitlementSnapshotLoaded(true);
      if (err?.message) {
        reportClientError({
          uid: user.uid,
          email: user.email || '',
          page: 'sync',
          action: 'firestore_snapshot',
          message: err.message,
        });
      }
    };

    const unsubWs = onSnapshot(doc(db, 'webapp_workspaces', wsId), { includeMetadataChanges: true }, (snap) => {
      if (snap.exists()) {
        const remote = snap.data() || {};
        demoClearedRef.current = Boolean(remote.demoCleared);
        if (
          !staffSession &&
          !previewTier &&
          user?.uid &&
          remote.ownerUid === user.uid &&
          !isValidShopCode(remote.shopCode) &&
          !migratedShopCodeWsRef.current.has(wsId)
        ) {
          migratedShopCodeWsRef.current.add(wsId);
          ensureWorkspaceShopCode(user, wsId, remote).catch(() => {});
        }
        const local = readLocalWorkspaceFallback(wsId);
        const remoteInd = resolveIndustryPreset(
          remote.industryId || remote.industry || launchContextRef.current?.industry || 'retail_fnb'
        ).id;
        const rawRemoteShopName = String(remote.shopName || remote.name || '').trim();
        const rawLocalShopName = String(local.shopName || '').trim();
        const validRemoteShopName =
          rawRemoteShopName && !isGenericOrOtherPresetShopName(rawRemoteShopName, remoteInd)
            ? rawRemoteShopName
            : '';
        const validLocalShopName =
          rawLocalShopName && !isGenericOrOtherPresetShopName(rawLocalShopName, remoteInd)
            ? rawLocalShopName
            : '';
        setWorkspace({
          ...local,
          ...remote,
          bankBin: remote.bankBin || local.bankBin || '970422',
          accountNo: remote.accountNo || local.accountNo || '',
          accountName: remote.accountName || local.accountName || '',
          shopName: validRemoteShopName || rawRemoteShopName || validLocalShopName || '',
        });
        const addrMeta = remote.addressMeta || {};
        const printCfg = remote.printConfig || {};
        const syncedProvince = addrMeta.province !== undefined ? addrMeta.province : remote.province;
        const syncedWard = addrMeta.ward !== undefined ? addrMeta.ward : remote.ward;
        const syncedAddress =
          addrMeta.address !== undefined
            ? addrMeta.address
            : addrMeta.street !== undefined
              ? addrMeta.street
              : remote.address !== undefined
                ? remote.address
                : undefined;
        const syncedFooter = printCfg.receiptFooter !== undefined ? printCfg.receiptFooter : remote.receiptFooter;
        const syncedWifi = printCfg.receiptWifi !== undefined ? printCfg.receiptWifi : remote.receiptWifi;
        const currentStoredBrand = loadShopBrand(wsId);
        const hasStaleCachedBrandName =
          Boolean(currentStoredBrand?.shopName) &&
          isGenericOrOtherPresetShopName(currentStoredBrand.shopName, remoteInd);
        if (
          validRemoteShopName ||
          hasStaleCachedBrandName ||
          remote.themeId ||
          remote.secondaryThemeId ||
          remote.tertiaryThemeId ||
          remote.logoUrl !== undefined ||
          syncedProvince !== undefined ||
          syncedWard !== undefined ||
          syncedAddress !== undefined ||
          syncedFooter !== undefined ||
          syncedWifi !== undefined
        ) {
          const nextBrandPatch = {
            ...(validRemoteShopName
              ? { shopName: validRemoteShopName }
              : hasStaleCachedBrandName
              ? { shopName: '' }
              : {}),
            ...(remote.logoUrl !== undefined ? { logoUrl: remote.logoUrl || '' } : {}),
            ...(remote.themeId ? { themeId: remote.themeId } : {}),
            ...(remote.secondaryThemeId ? { secondaryThemeId: remote.secondaryThemeId } : {}),
            ...(remote.tertiaryThemeId ? { tertiaryThemeId: remote.tertiaryThemeId } : {}),
            ...(syncedProvince !== undefined ? { province: syncedProvince || '' } : {}),
            ...(syncedWard !== undefined ? { ward: syncedWard || '' } : {}),
            ...(syncedAddress !== undefined ? { address: syncedAddress || '' } : {}),
            ...(syncedFooter !== undefined ? { receiptFooter: syncedFooter || '' } : {}),
            ...(syncedWifi !== undefined ? { receiptWifi: syncedWifi || '' } : {}),
          };
          saveShopBrand(nextBrandPatch, wsId);
          setShopBrand(loadShopBrand(wsId));
        }
        if (staffSession && remote.industry) {
          setLaunchContext({ appId: APP_ID, industry: remote.industry });
        }
      }
      setSyncedFlags((prev) => (prev.workspace ? prev : { ...prev, workspace: true }));
      if (!snap.metadata?.fromCache) {
        clearTimeout(serverWaitTimer);
        setWorkspaceServerReady(true);
      }
    }, onErr);
    const unsubProds = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'products'), limit(5000)),
      (snap) => {
        setSyncedFlags((prev) => (prev.products ? prev : { ...prev, products: true }));
        if (!snap.empty) {
          const toProdMs = (p) => {
            if (typeof p?.createdAtMs === 'number') return p.createdAtMs;
            if (typeof p?.updatedAt?.toMillis === 'function') return p.updatedAt.toMillis();
            if (typeof p?.createdAt?.toMillis === 'function') return p.createdAt.toMillis();
            if (typeof p?.createdAt?.seconds === 'number') return p.createdAt.seconds * 1000;
            return 0;
          };
          const docsList = snap.docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .sort((a, b) => toProdMs(b) - toProdMs(a));
          if (demoClearedRef.current) {
            setIsDemoMode(false);
            setRawProducts(docsList.filter((d) => !isDemoRecord(d, 'product', allDemoIds.prods)));
            return;
          }
          const activeIndustry = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
          const ds = getDemoDataset(activeIndustry);
          const onlyLegacySeed = docsList.length <= 6 && docsList.every((d) => /^sp-\d+$/i.test(d.id));
          if (onlyLegacySeed) {
            setRawProducts(ds.products);
            upgradeLegacySeedProducts(wsId, docsList).catch(() => {});
            return;
          }
          if (isStaleDemoDocs(docsList, ds.products, 'product')) {
            setIsDemoMode(false);
            setRawProducts(ds.products);
            return;
          }
          setIsDemoMode(false);
          setRawProducts(docsList);
        } else if (demoClearedRef.current) {
          setIsDemoMode(false);
          setRawProducts([]);
          setProducts([]);
        } else {
          const activeIndustry = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
          setRawProducts(getDemoDataset(activeIndustry).products);
        }
      },
      onErr
    );
    const unsubEnt = onSnapshot(doc(db, 'webapp_entitlements', staffSession?.ownerUid || user.uid), (snap) => {
      clearTimeout(entWaitTimer);
      const rootData = snap.exists() ? snap.data() : null;
      const appInfo = rootData?.apps?.[APP_ID] || null;
      if (!staffSession) {
        if (rootData && (rootData.linkedEmail || rootData.linkedEmailVerified || rootData.linkedEmailVerifiedFor)) {
          setEntitlementEmailMeta({
            email: String(rootData.linkedEmail || '').trim(),
            verified: Boolean(rootData.linkedEmailVerified),
            verifiedFor: String(rootData.linkedEmailVerifiedFor || '').trim(),
          });
        } else {
          setEntitlementEmailMeta({ email: '', verified: false, verifiedFor: '' });
        }
      }
      const isBlocked = Boolean(rootData?.blocked === true || appInfo?.blocked === true);
      if (isBlocked) {
        setBlockedInfo({
          reason: rootData?.blockedReason || appInfo?.blockedReason || 'Tài khoản đã bị tạm khóa bởi quản trị viên.',
        });
      } else {
        setBlockedInfo(null);
      }
      const paymentHistory = Array.isArray(rootData?.paymentHistory) ? rootData.paymentHistory : [];
      const paidBaseTiers = new Set(['go', 'plus', 'pro', 'starter', 'lifetime', 'lifetime_plus', 'lifetime_pro']);
      const hasPaidBase = paymentHistory.some((entry) => {
        if (!entry || typeof entry !== 'object') return false;
        if (entry.status && String(entry.status).toUpperCase() !== 'PAID') return false;
        const entryTier = String(entry.tier || entry.planTier || entry.plan || '').trim().toLowerCase();
        const entryProd = String(entry.productId || entry.product_id || '').trim().toLowerCase();
        if (paidBaseTiers.has(entryTier)) return true;
        if (/^(?:webapp_plan_)?(go|plus|pro)(?:_|$)/.test(entryProd)) return true;
        return Number(entry.amount || 0) > 0 && !entryProd.includes('addon_');
      });
      setHasPriorPaidBaseOrder(hasPaidBase);
      setAppEntitlement(appInfo);
      setTier(resolveEffectiveTier(appInfo));
      setEntitlementSnapshotLoaded(true);
      const grantedInds = Array.isArray(appInfo?.industries) ? appInfo.industries.filter(Boolean) : [];
      const hasUrlIndOverride = Boolean(
        launchContextRef.current?.explicitIndustry ||
        (typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('industry') || '').trim())
      );
      if (grantedInds.length > 0 && !grantedInds.includes('all_industries') && !hasUrlIndOverride) {
        setLaunchContext((prev) => {
          if (prev?.industry && grantedInds.includes(prev.industry)) return prev;
          const nextCtx = { appId: APP_ID, industry: resolveIndustryPreset(grantedInds[0]).id };
          try {
            localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx));
          } catch {}
          return nextCtx;
        });
      }
    }, () => {
      clearTimeout(entWaitTimer);
      setEntitlementSnapshotLoaded(true);
    });
    const unsubCfg = onSnapshot(doc(db, 'webapp_config', APP_ID), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        setFreeBetaMode(d.freeBetaMode !== false);
        const bonusEnabled = d.firstTimeBonusEnabled !== false;
        const rawBonus = Number(d.firstTimeBonusMonths ?? 1);
        setFirstTimeBonusMonths(bonusEnabled && Number.isFinite(rawBonus) && rawBonus > 0 ? Math.floor(rawBonus) : 0);
        setRemoteVersions({
          coreVersion: d.coreVersion || '',
          industryVersions: (d.industryVersions && typeof d.industryVersions === 'object') ? d.industryVersions : {},
          releaseHistory: Array.isArray(d.releaseHistory) ? d.releaseHistory : [],
        });
        setVisibleIndustryIds(Array.isArray(d.visibleIndustryIds) ? d.visibleIndustryIds : null);
      }
    });
    const unsubUsage = onSnapshot(
      doc(db, 'webapp_usage', `${user.uid}_${APP_ID}_${monthKey}`),
      (snap) => {
        if (snap.exists()) setUsage(snap.data());
      }
    );
    const unsubAudit = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'audit_logs'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        if (!snap.empty) {
          setAuditLogs(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        }
      },
      () => {}
    );
    const unsubStaff = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'staff'), limit(200)),
      (snap) => {
        const activeIndustry = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
        const ds = getDemoDataset(activeIndustry);
        const demoStaff = ds.staff || DEMO_STAFF;
        if (!snap.empty) {
          const toProdMs = (p) => {
            if (typeof p?.createdAtMs === 'number') return p.createdAtMs;
            if (typeof p?.updatedAt?.toMillis === 'function') return p.updatedAt.toMillis();
            if (typeof p?.createdAt?.toMillis === 'function') return p.createdAt.toMillis();
            if (typeof p?.createdAt?.seconds === 'number') return p.createdAt.seconds * 1000;
            return 0;
          };
          const docsList = snap.docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .sort((a, b) => toProdMs(b) - toProdMs(a));
          if (demoClearedRef.current) {
            setStaffList(docsList.filter((d) => !isDemoRecord(d, 'staff')));
          } else if (isStaleDemoDocs(docsList, demoStaff, 'staff')) {
            setStaffList(demoStaff);
          } else {
            setStaffList(docsList);
          }
        } else if (demoClearedRef.current) {
          setStaffList([]);
        } else {
          setStaffList(demoStaff);
        }
      },
      () => {}
    );
    const unsubRoster = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'roster'), limit(100)),
      (snap) => {
        const activeIndustry = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
        if (!snap.empty) {
          const map = {};
          snap.docs.forEach((d) => {
            const data = d.data() || {};
            const { updatedAt, ...slots } = data;
            map[d.id] = slots;
          });
          setRosterByWeek(map);
        } else if (demoClearedRef.current) {
          setRosterByWeek({});
        } else {
          const ds = getDemoDataset(activeIndustry);
          setRosterByWeek({ default: ds.roster || DEMO_ROSTER });
        }
      },
      () => {}
    );
    const unsubAttendance = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'attendance'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const activeIndustry = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
        const ds = getDemoDataset(activeIndustry);
        const demoAtt = ds.attendance || DEMO_ATTENDANCE;
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          if (demoClearedRef.current) {
            setAttendance(docsList.filter((d) => !isDemoRecord(d, 'attendance', allDemoIds.attendance)));
          } else if (isStaleDemoDocs(docsList, demoAtt, 'attendance')) {
            setAttendance(demoAtt);
          } else {
            setAttendance(docsList);
          }
        } else if (demoClearedRef.current) {
          setAttendance([]);
        } else {
          setAttendance(demoAtt);
        }
      },
      () => {}
    );

    return () => {
      clearTimeout(syncFallbackTimer);
      clearTimeout(serverWaitTimer);
      clearTimeout(entWaitTimer);
      unsubWs();
      unsubProds();
      unsubEnt();
      unsubCfg();
      unsubUsage();
      unsubAudit();
      unsubStaff();
      unsubRoster();
      unsubAttendance();
    };
  }, [user, wsId, launchContext?.industry, brandScopeKey]);

  useEffect(() => {
    if (!wsId) return;
    try {
      localStorage.setItem(LAST_WS_STORAGE_KEY, wsId);
    } catch {}
  }, [wsId]);

  useEffect(() => {
    if (!user || !wsId) return undefined;
    const activeInd = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
    const extraDemo = getExtraDemoCollections(activeInd);
    const unsubs = [];

    const bindListSubcol = (subcol, setter, fallbackList, filterDemoFn, staleKind = '') => {
      const unsub = subscribeWorkspaceSubcollection(
        wsId,
        subcol,
        (docs) => {
          if (docs.length > 0) {
            if (demoClearedRef.current && filterDemoFn) {
              setter(docs.filter((d) => d?.isDemo === false || (d?.isDemo !== true && filterDemoFn(d))));
            } else if (!demoClearedRef.current && staleKind && isStaleDemoDocs(docs, fallbackList, staleKind)) {
              setter(fallbackList);
            } else {
              setter(docs);
            }
          } else if (demoClearedRef.current) {
            setter([]);
          } else {
            setter(fallbackList);
          }
        },
        () => {}
      );
      unsubs.push(unsub);
    };

    bindListSubcol('bookings', setBookings, extraDemo.bookings || [], (d) => !isDemoRecord(d, 'booking'), 'booking');
    bindListSubcol('kitchen_tickets', setKitchenTickets, [], (d) => d?.isDemo !== true);
    bindListSubcol('productCategories', setProductCategories, extraDemo.productCategories || [], (d) => !/^CAT-910/i.test(String(d?.id || '')));
    bindListSubcol('optionGroups', setOptionGroups, extraDemo.optionGroups || [], (d) => !/^OPT-910/i.test(String(d?.id || '')));
    bindListSubcol('combos', setCombos, extraDemo.combos || [], (d) => !isDemoRecord(d, 'combo'), 'combo');
    bindListSubcol('priceBooks', setPriceBooks, extraDemo.priceBooks || [], (d) => !/^PRB-910/i.test(String(d?.id || '')));
    bindListSubcol('customerGroups', setCustomerGroups, extraDemo.customerGroups || DEFAULT_CUSTOMER_GROUPS);
    bindListSubcol('cashbookCategories', setCashbookCategories, extraDemo.cashbookCategories || DEFAULT_CASHBOOK_CATEGORIES);
    bindListSubcol('roles', setRoles, []);

    for (const modSub of NEW_MODULE_SUBCOL_KEYS) {
      const modSetter = (nextOrUpdater) => {
        setModuleCollections((prev) => {
          const curList = Array.isArray(prev?.[modSub]) ? prev[modSub] : [];
          const nextList = typeof nextOrUpdater === 'function' ? nextOrUpdater(curList) : nextOrUpdater;
          return { ...(prev || {}), [modSub]: Array.isArray(nextList) ? nextList : [] };
        });
      };
      bindListSubcol(modSub, modSetter, extraDemo[modSub] || [], (d) => !isDemoRecord(d, 'module'));
    }

    const unsubLoyalty = subscribeWorkspaceSubcollection(
      wsId,
      'loyaltyConfig',
      (docs) => {
        if (docs.length > 0) {
          setLoyaltyConfig(docs.find((d) => d.id === 'default') || docs[0]);
        } else {
          setLoyaltyConfig(extraDemo.loyaltyConfig || DEFAULT_LOYALTY_CONFIG);
        }
      },
      () => {}
    );
    unsubs.push(unsubLoyalty);

    return () => {
      unsubs.forEach((fn) => {
        if (typeof fn === 'function') fn();
      });
    };
  }, [user, wsId, launchContext?.industry]);

  // Firestore subscription for `partners` (owner & active staff per firestore.rules)
  // Guest trials and error fallback use local `partners` state + `localStorage` cache.
  useEffect(() => {
    const cacheKey = `fdl_guest_partners_${brandScopeKey}`;
    const activeInd = resolveIndustryPreset(launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb').id;
    if (!user) {
      const saved = readGuestJson(cacheKey, null);
      if (Array.isArray(saved)) {
        setPartners(saved);
      } else if (demoClearedRef.current) {
        setPartners([]);
      } else {
        setPartners(getExtraDemoCollections(activeInd)?.partners || []);
      }
      return undefined;
    }
    if (!wsId) return undefined;
    const cached = readGuestJson(cacheKey, null);
    if (Array.isArray(cached)) {
      setPartners(cached);
    }
    const unsubPartners = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'partners'), limit(2000)),
      (snap) => {
        const demoPartners = getExtraDemoCollections(activeInd)?.partners || [];
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          const nextList = demoClearedRef.current
            ? docsList.filter((p) => !isDemoRecord(p, 'partner'))
            : isStaleDemoDocs(docsList, demoPartners, 'partner')
            ? demoPartners
            : docsList;
          setPartners(nextList);
          writeGuestJson(cacheKey, nextList);
        } else if (demoClearedRef.current) {
          setPartners([]);
          writeGuestJson(cacheKey, []);
        } else {
          setPartners(demoPartners);
          writeGuestJson(cacheKey, demoPartners);
        }
      },
      (err) => {
        const fallbackCached = readGuestJson(cacheKey, null);
        if (Array.isArray(fallbackCached)) {
          setPartners(fallbackCached);
        } else if (!demoClearedRef.current) {
          setPartners(getExtraDemoCollections(activeInd)?.partners || []);
        }
        if (err?.message) {
          reportClientError({
            uid: user.uid,
            email: user.email || '',
            page: 'sync',
            action: 'partners_snapshot',
            message: err.message,
          });
        }
      }
    );
    return () => unsubPartners();
  }, [user, wsId, launchContext?.industry, brandScopeKey]);

  useEffect(() => {
    if (isDemoMode && rawProducts.length === 0) return;
    let active = true;
    let cachedMap = {};
    try {
      cachedMap = JSON.parse(localStorage.getItem(`fdl_prod_imgs_${wsId || 'demo'}`) || '{}');
    } catch {}
    (async () => {
      const resolved = await Promise.all(
        rawProducts.map(async (p) => {
          const img = p.imageUrl || p.image || cachedMap[p.id] || '';
          if (isEncryptedValue(p.name)) {
            return { ...p, imageUrl: img, displayName: await decryptText(p.name, privacyPin) };
          }
          return { ...p, imageUrl: img, displayName: p.name };
        })
      );
      if (active) setProducts(resolved);
    })();
    return () => {
      active = false;
    };
  }, [rawProducts, privacyPin, isDemoMode, wsId]);

  const handleLocalProductImage = (prodId, nextImageUrl) => {
    setRawProducts((prev) =>
      prev.map((p) => (p.id === prodId ? { ...p, imageUrl: nextImageUrl } : p))
    );
    setProducts((prev) =>
      prev.map((p) => (p.id === prodId ? { ...p, imageUrl: nextImageUrl } : p))
    );
    try {
      const cacheKey = `fdl_prod_imgs_${wsId || 'demo'}`;
      const map = JSON.parse(localStorage.getItem(cacheKey) || '{}');
      if (nextImageUrl) map[prodId] = nextImageUrl;
      else delete map[prodId];
      localStorage.setItem(cacheKey, JSON.stringify(map));
    } catch {}
  };

  useEffect(() => {
    try {
      const cacheKey = `fdl_prod_imgs_${wsId || 'demo'}`;
      const map = JSON.parse(localStorage.getItem(cacheKey) || '{}');
      const keys = Object.keys(map);
      if (keys.length > 0) {
        setProducts((prev) =>
          prev.map((p) => (!p.imageUrl && map[p.id] ? { ...p, imageUrl: map[p.id] } : p))
        );
      }
    } catch {}
  }, [wsId, rawProducts.length]);

  const activeEntitlement = useMemo(
    () => resolveIndustryEntitlement(appEntitlement, launchContext?.industry),
    [appEntitlement, launchContext?.industry]
  );
  const activeTier = useMemo(
    () => (activeEntitlement ? resolveEffectiveTier(activeEntitlement) : tier),
    [activeEntitlement, tier]
  );
  const effectiveTier = previewTier || activeTier;
  const limits = useMemo(
    () =>
      getEffectiveLimits(effectiveTier, freeBetaMode, activeEntitlement || appEntitlement, {
        workspace,
        user,
      }),
    [effectiveTier, freeBetaMode, activeEntitlement, appEntitlement, workspace, user]
  );

  const resolvedHistoryDaysLimit = limits?.historyDaysLimit ?? 30;
  const isWorkspaceDemoCleared = Boolean(workspace?.demoCleared);

  useEffect(() => {
    if (!user || !wsId || !syncedFlags.workspace || !entitlementSnapshotLoaded) {
      return undefined;
    }
    const activeIndustry = resolveIndustryPreset(
      launchContext?.industry || workspaceIndustryRef.current || 'retail_fnb'
    ).id;
    const historyCutoffMs = computeHistoryCutoffMs(limits);
    const shouldScopeHistory = isWorkspaceDemoCleared && historyCutoffMs !== null;
    const sinceMs = shouldScopeHistory ? historyCutoffMs : undefined;

    const onHistoryErr = (err) => {
      setIsDemoMode(true);
      setSyncedFlags((prev) => ({ ...prev, orders: true, cashbook: true }));
      if (err?.message) {
        reportClientError({
          uid: user.uid,
          email: user.email || '',
          page: 'sync',
          action: 'firestore_history_snapshot',
          message: err.message,
        });
      }
    };

    const toOrderMs = (o) => {
      if (typeof o?.createdAtMs === 'number') return o.createdAtMs;
      if (typeof o?.createdAt?.toMillis === 'function') return o.createdAt.toMillis();
      if (typeof o?.createdAt?.seconds === 'number') return o.createdAt.seconds * 1000;
      const parsed = Date.parse(o?.createdAt || o?.dateStr || '');
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    const toCreatedMs = (p) => {
      if (typeof p?.createdAtMs === 'number') return p.createdAtMs;
      if (typeof p?.updatedAt?.toMillis === 'function') return p.updatedAt.toMillis();
      if (typeof p?.createdAt?.toMillis === 'function') return p.createdAt.toMillis();
      if (typeof p?.createdAt?.seconds === 'number') return p.createdAt.seconds * 1000;
      return 0;
    };

    const overlayCancelledDemoStock = (list) => {
      const wsCancelled = Array.isArray(workspaceRef.current?.cancelledDemoStockIds)
        ? workspaceRef.current.cancelledDemoStockIds
        : [];
      let localCancelled = [];
      try {
        const raw = localStorage.getItem(`fdl_cancelled_demo_stockins_${wsId || 'demo'}`);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) localCancelled = parsed;
      } catch {}
      const cancelledSet = new Set([...wsCancelled, ...localCancelled]);
      if (cancelledSet.size === 0) return list;
      return (list || []).map((s) =>
        s && cancelledSet.has(s.id) ? { ...s, status: 'cancelled', stockRestored: true } : s
      );
    };

    const onSupplementalErr = (err) => {
      if (err?.message) {
        reportClientError({
          uid: user.uid,
          email: user.email || '',
          page: 'sync',
          action: 'firestore_supplemental_snapshot',
          message: err.message,
        });
      }
    };

    const mergeSortedDocs = (buckets, sortMsFn, kind, demoIdSet) => {
      const byId = new Map();
      for (const bucket of buckets) {
        for (const item of bucket || []) {
          if (!item || !item.id) continue;
          if (demoClearedRef.current && isDemoRecord(item, kind, demoIdSet)) continue;
          if (!byId.has(item.id)) {
            byId.set(item.id, item);
          }
        }
      }
      return Array.from(byId.values()).sort((a, b) => sortMsFn(b) - sortMsFn(a));
    };

    let recentOrdersDocs = [];
    let debtOrdersDocs = [];
    let unpaidOrdersDocs = [];
    let shippingOrdersDocs = [];

    const flushMergedOrders = () => {
      setOrders(
        mergeSortedDocs(
          [recentOrdersDocs, debtOrdersDocs, unpaidOrdersDocs, shippingOrdersDocs],
          toOrderMs,
          'order',
          allDemoIds.orders
        )
      );
    };

    const unsubOrders = subscribeWorkspaceSubcollection(
      wsId,
      'orders',
      (rawDocs) => {
        setSyncedFlags((prev) => (prev.orders ? prev : { ...prev, orders: true }));
        if (shouldScopeHistory) {
          recentOrdersDocs = rawDocs;
          flushMergedOrders();
          return;
        }
        if (rawDocs.length > 0) {
          const docsList = [...rawDocs].sort((a, b) => toOrderMs(b) - toOrderMs(a));
          if (demoClearedRef.current) {
            setOrders(docsList.filter((d) => !isDemoRecord(d, 'order', allDemoIds.orders)));
            return;
          }
          const ds = getDemoDataset(activeIndustry);
          if (docsList.length <= 20 && docsList.every((d) => /^POS-8107/i.test(String(d.id || '')))) {
            setOrders(ds.orders);
            upgradeLegacySeedCollection(wsId, 'orders', ds.orders).catch(() => {});
            return;
          }
          if (isStaleDemoDocs(docsList, ds.orders, 'order')) {
            setOrders(ds.orders);
            return;
          }
          setOrders(docsList);
        } else if (demoClearedRef.current) {
          setOrders([]);
        } else {
          setOrders(getDemoDataset(activeIndustry).orders);
        }
      },
      onHistoryErr,
      { limit: 500, sinceMs }
    );

    let recentCashbookDocs = [];
    let debtCashbookDocs = [];

    const flushMergedCashbook = () => {
      setCashbook(
        mergeSortedDocs(
          [recentCashbookDocs, debtCashbookDocs],
          toCreatedMs,
          'cashbook',
          allDemoIds.cashbook
        )
      );
    };

    const unsubCashbook = subscribeWorkspaceSubcollection(
      wsId,
      'cashbook',
      (rawDocs) => {
        setSyncedFlags((prev) => (prev.cashbook ? prev : { ...prev, cashbook: true }));
        if (shouldScopeHistory) {
          recentCashbookDocs = rawDocs;
          flushMergedCashbook();
          return;
        }
        if (rawDocs.length > 0) {
          const docsList = [...rawDocs].sort((a, b) => toCreatedMs(b) - toCreatedMs(a));
          if (demoClearedRef.current) {
            setCashbook(docsList.filter((d) => !isDemoRecord(d, 'cashbook', allDemoIds.cashbook)));
            return;
          }
          const ds = getDemoDataset(activeIndustry);
          const debts = docsList.filter((d) => d.type === 'debt');
          const hasLegacyDebtSeed =
            debts.length > 0 &&
            debts.length <= 4 &&
            debts.every((d) => /^TXN-/i.test(String(d.id || '')) && String(d.partner || '').includes('Anh Tuấn'));
          if (hasLegacyDebtSeed) {
            setCashbook(ds.cashbook);
            upgradeLegacySeedCashbook(wsId, docsList).catch(() => {});
            return;
          }
          if (isStaleDemoDocs(docsList, ds.cashbook, 'cashbook')) {
            setCashbook(ds.cashbook);
            return;
          }
          setCashbook(docsList);
        } else if (demoClearedRef.current) {
          setCashbook([]);
        } else {
          setCashbook(getDemoDataset(activeIndustry).cashbook);
        }
      },
      onHistoryErr,
      { limit: shouldScopeHistory ? 500 : 300, sinceMs }
    );

    const extraUnsubs = [];
    if (shouldScopeHistory) {
      extraUnsubs.push(
        subscribeWorkspaceSubcollection(
          wsId,
          'orders',
          (docs) => {
            debtOrdersDocs = docs;
            flushMergedOrders();
          },
          onSupplementalErr,
          { limit: 200, filters: [['debtAmount', '>', 0]] }
        ),
        subscribeWorkspaceSubcollection(
          wsId,
          'orders',
          (docs) => {
            unpaidOrdersDocs = docs;
            flushMergedOrders();
          },
          onSupplementalErr,
          { limit: 200, filters: [['status', '==', 'unpaid']] }
        ),
        subscribeWorkspaceSubcollection(
          wsId,
          'orders',
          (docs) => {
            shippingOrdersDocs = docs;
            flushMergedOrders();
          },
          onSupplementalErr,
          { limit: 200, filters: [['shippingStatus', 'in', ['new', 'shipping']]] }
        ),
        subscribeWorkspaceSubcollection(
          wsId,
          'cashbook',
          (docs) => {
            debtCashbookDocs = docs;
            flushMergedCashbook();
          },
          onSupplementalErr,
          { limit: 200, filters: [['type', '==', 'debt']] }
        )
      );
    }

    const unsubShifts = subscribeWorkspaceSubcollection(
      wsId,
      'shifts',
      (rawDocs) => {
        if (rawDocs.length > 0) {
          const docsList = [...rawDocs].sort((a, b) => toCreatedMs(b) - toCreatedMs(a));
          if (demoClearedRef.current) {
            setShifts(docsList.filter((d) => !isDemoRecord(d, 'shift', allDemoIds.shifts)));
            return;
          }
          const ds = getDemoDataset(activeIndustry);
          if (docsList.length <= 6 && docsList.every((d) => /^SHF-3001/i.test(String(d.id || '')))) {
            setShifts(ds.shifts);
            upgradeLegacySeedCollection(wsId, 'shifts', ds.shifts).catch(() => {});
            return;
          }
          if (isStaleDemoDocs(docsList, ds.shifts, 'shift')) {
            setShifts(ds.shifts);
            return;
          }
          setShifts(docsList);
        } else if (demoClearedRef.current) {
          setShifts([]);
        } else {
          setShifts(getDemoDataset(activeIndustry).shifts);
        }
      },
      onHistoryErr,
      { limit: 120, sinceMs }
    );

    const unsubStockIns = subscribeWorkspaceSubcollection(
      wsId,
      'stock_ins',
      (rawDocs) => {
        if (rawDocs.length > 0) {
          const docsList = [...rawDocs].sort((a, b) => toCreatedMs(b) - toCreatedMs(a));
          if (demoClearedRef.current) {
            setStockIns(overlayCancelledDemoStock(docsList.filter((d) => !isDemoRecord(d, 'stockIn', allDemoIds.stockIns))));
            return;
          }
          const ds = getDemoDataset(activeIndustry);
          if (docsList.length <= 8 && docsList.every((d) => /^STK-4001/i.test(String(d.id || '')))) {
            setStockIns(overlayCancelledDemoStock(ds.stockIns));
            upgradeLegacySeedCollection(wsId, 'stock_ins', ds.stockIns).catch(() => {});
            return;
          }
          if (isStaleDemoDocs(docsList, ds.stockIns, 'stockIn')) {
            setStockIns(overlayCancelledDemoStock(ds.stockIns));
            return;
          }
          setStockIns(overlayCancelledDemoStock(docsList));
        } else if (demoClearedRef.current) {
          setStockIns([]);
        } else {
          setStockIns(overlayCancelledDemoStock(getDemoDataset(activeIndustry).stockIns));
        }
      },
      onHistoryErr,
      { limit: 200, sinceMs }
    );

    return () => {
      unsubOrders?.();
      unsubCashbook?.();
      unsubShifts?.();
      unsubStockIns?.();
      extraUnsubs.forEach((fn) => {
        if (typeof fn === 'function') fn();
      });
    };
  }, [
    user,
    wsId,
    launchContext?.industry,
    brandScopeKey,
    syncedFlags.workspace,
    entitlementSnapshotLoaded,
    isWorkspaceDemoCleared,
    resolvedHistoryDaysLimit,
  ]);

  const trialState = useMemo(
    () =>
      resolveTrialWindowState({
        tier: effectiveTier,
        entitlement: activeEntitlement || appEntitlement,
        workspace,
        user,
      }),
    [effectiveTier, activeEntitlement, appEntitlement, workspace, user]
  );

  const planSummary = useMemo(() => {
    const cycle = activeEntitlement?.billingCycle;
    const tierLabel = getTierDisplayName(effectiveTier);
    let name = tierLabel;
    if (effectiveTier === 'free') name = tierLabel;
    else if (effectiveTier === 'lifetime_plus') name = 'Nâng cao Trọn đời';
    else if (effectiveTier === 'lifetime_pro' || effectiveTier === 'lifetime') name = 'Chuyên nghiệp Trọn đời';
    else if (cycle === 'yearly') name = `${tierLabel} • Năm`;
    else if (cycle === 'monthly') name = `${tierLabel} • Tháng`;

    const topbarLabel =
      trialState?.isTrialActive && Number(trialState?.daysLeft) > 0
        ? `Dùng thử • Còn ${trialState.daysLeft} ngày`
        : effectiveTier === 'free'
        ? 'Gói Miễn phí 0đ'
        : `Gói ${tierLabel}`;

    let expiryLabel = '';
    if (activeTier.startsWith('lifetime')) {
      expiryLabel = 'Vĩnh viễn';
    } else if (activeEntitlement?.expiresAt) {
      const raw = activeEntitlement.expiresAt;
      const d = typeof raw?.toDate === 'function' ? raw.toDate() : new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        expiryLabel = `HSD ${dd}/${mm}/${d.getFullYear()}`;
      }
    }
    const rawInds = Array.isArray(activeEntitlement?.industries) ? activeEntitlement.industries.filter(Boolean) : [];
    const allowedIndustries =
      activeTier !== 'free' && rawInds.length > 0 && !rawInds.includes('all_industries')
        ? Object.values(INDUSTRY_PRESETS).filter((ind) => rawInds.includes(ind.id))
        : Object.values(INDUSTRY_PRESETS);

    return { name, topbarLabel, trialState, expiryLabel, allowedIndustries };
  }, [effectiveTier, activeTier, freeBetaMode, limits.label, activeEntitlement, trialState]);

  const currentStaffRecord = useMemo(() => {
    if (!user || roleMode === 'owner') return null;
    const normEmail = String(user.email || '').trim().toLowerCase();
    return (
      (staffList || []).find(
        (s) =>
          (staffSession?.staffId && s.id === staffSession.staffId) ||
          (s.authUid && s.authUid === user.uid) ||
          (normEmail && String(s.loginEmail || '').trim().toLowerCase() === normEmail)
      ) || null
    );
  }, [user, roleMode, staffList, staffSession?.staffId]);

  const linkedEmailStatus = useMemo(() => {
    const rawAuthEmail = String(user?.email || '').trim();
    const isSyntheticPhone = /@phone\.filedilam\.vn$/i.test(rawAuthEmail);
    if (user && rawAuthEmail && !isSyntheticPhone) {
      return {
        email: rawAuthEmail,
        verified: Boolean(user.emailVerified),
        isSyntheticPhone: false,
        source: 'auth',
      };
    }
    const norm = (val) => String(val || '').trim().toLowerCase();
    if (roleMode !== 'owner') {
      const staffRecEmail = String(currentStaffRecord?.linkedEmail || '').trim();
      const staffSessEmail = String(staffSession?.linkedEmail || '').trim();
      const syncStaffEmail = String(syncedEmailMeta?.email || '').trim();
      const fallbackEmail = staffRecEmail || staffSessEmail || syncStaffEmail;
      if (fallbackEmail) {
        const normTarget = norm(fallbackEmail);
        const recVerified = Boolean(
          currentStaffRecord?.linkedEmailVerified &&
            norm(currentStaffRecord?.linkedEmailVerifiedFor) === normTarget
        );
        const sessVerified = Boolean(
          staffSession?.linkedEmailVerified &&
            norm(staffSession?.linkedEmailVerifiedFor) === normTarget
        );
        const syncVerified = Boolean(
          syncedEmailMeta?.verified &&
            norm(syncedEmailMeta?.email) === normTarget &&
            (!syncedEmailMeta?.verifiedFor || norm(syncedEmailMeta?.verifiedFor) === normTarget)
        );
        return {
          email: fallbackEmail,
          verified: Boolean(recVerified || sessVerified || syncVerified),
          isSyntheticPhone,
          source: staffRecEmail ? 'staff_record' : staffSessEmail ? 'staff_session' : 'sync',
        };
      }
      return {
        email: '',
        verified: false,
        isSyntheticPhone,
        source: '',
      };
    }
    const wsEmail = String(workspace?.ownerProfile?.linkedEmail || '').trim();
    const entEmail = String(entitlementEmailMeta?.email || appEntitlement?.linkedEmail || '').trim();
    const syncEmail = String(syncedEmailMeta?.email || '').trim();
    const fallbackEmail = wsEmail || entEmail || syncEmail;
    if (fallbackEmail) {
      const normTarget = norm(fallbackEmail);
      const ownerVerified = Boolean(
        workspace?.ownerProfile?.linkedEmailVerified &&
          norm(workspace?.ownerProfile?.linkedEmailVerifiedFor) === normTarget
      );
      const entRootVerified = Boolean(
        entitlementEmailMeta?.verified &&
          norm(entitlementEmailMeta?.verifiedFor) === normTarget
      );
      const entAppVerified = Boolean(
        appEntitlement?.linkedEmailVerified &&
          norm(appEntitlement?.linkedEmailVerifiedFor) === normTarget
      );
      const syncVerified = Boolean(
        syncedEmailMeta?.verified &&
          norm(syncedEmailMeta?.email) === normTarget &&
          (!syncedEmailMeta?.verifiedFor || norm(syncedEmailMeta?.verifiedFor) === normTarget)
      );
      return {
        email: fallbackEmail,
        verified: Boolean(ownerVerified || entRootVerified || entAppVerified || syncVerified),
        isSyntheticPhone,
        source: wsEmail ? 'workspace' : entEmail ? 'entitlement' : 'sync',
      };
    }
    return {
      email: '',
      verified: false,
      isSyntheticPhone,
      source: '',
    };
  }, [
    user,
    roleMode,
    currentStaffRecord?.linkedEmail,
    currentStaffRecord?.linkedEmailVerified,
    currentStaffRecord?.linkedEmailVerifiedFor,
    staffSession?.linkedEmail,
    staffSession?.linkedEmailVerified,
    staffSession?.linkedEmailVerifiedFor,
    workspace?.ownerProfile?.linkedEmail,
    workspace?.ownerProfile?.linkedEmailVerified,
    workspace?.ownerProfile?.linkedEmailVerifiedFor,
    entitlementEmailMeta,
    appEntitlement?.linkedEmail,
    appEntitlement?.linkedEmailVerified,
    appEntitlement?.linkedEmailVerifiedFor,
    syncedEmailMeta,
  ]);

  const handleSendEmailVerification = async (overrideEmail = '') => {
    if (!user) return { ok: false, error: 'Chưa đăng nhập tài khoản.' };
    if (linkedEmailStatus.isSyntheticPhone) {
      const targetEmail = String(overrideEmail || linkedEmailStatus.email || '').trim().toLowerCase();
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail) || /@phone\.filedilam\.vn$/i.test(targetEmail)) {
        return {
          ok: false,
          error: 'Vui lòng nhập Gmail thật hợp lệ trong mục Tài khoản trước khi gửi xác minh.',
        };
      }
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/webapp/send-email-verification', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            email: targetEmail,
            workspaceId: wsId || '',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.ok === false || data?.error) {
          return {
            ok: false,
            error: translateAppError(data?.error || data?.message, 'Không thể gửi email xác minh lúc này.'),
          };
        }
        showGlobalToastRef.current?.(
          data?.mode === 'link' ? 'Đã tạo liên kết xác minh Gmail!' : 'Đã gửi email xác minh! Vui lòng kiểm tra hộp thư.',
          'success'
        );
        return {
          ok: true,
          mode: data?.mode || 'email',
          verificationLink: data?.verificationLink || '',
        };
      } catch (err) {
        return { ok: false, error: translateAppError(err, 'Không thể gửi email xác minh lúc này.') };
      }
    }
    try {
      await sendEmailVerification(user);
      showGlobalToastRef.current?.('Đã gửi email xác minh! Vui lòng kiểm tra hộp thư.', 'success');
      return { ok: true, mode: 'firebase_auth', verificationLink: '' };
    } catch (err) {
      return { ok: false, error: translateAppError(err, 'Không thể gửi email xác minh lúc này.') };
    }
  };

  const handleRefreshEmailStatus = async () => {
    if (!user) return;
    try {
      await user.reload();
      if (auth.currentUser) {
        setUser(Object.assign(Object.create(Object.getPrototypeOf(auth.currentUser)), auth.currentUser));
      }
      const token = await user.getIdToken(true);
      const res = await fetch('/api/webapp/sync-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          industry: launchContext?.industry || 'retail_fnb',
          email: auth.currentUser?.email || user.email || '',
          displayName: auth.currentUser?.displayName || user.displayName || '',
          photoURL: auth.currentUser?.photoURL || user.photoURL || '',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && (data.linkedEmail || data.linkedEmailVerified || data.linkedEmailVerifiedFor)) {
          setSyncedEmailMeta({
            email: String(data.linkedEmail || '').trim(),
            verified: Boolean(data.linkedEmailVerified),
            verifiedFor: String(data.linkedEmailVerifiedFor || '').trim(),
          });
        }
      }
    } catch {}
  };

  const customIndustryName = String(
    workspace?.customIndustryName || launchContext?.customIndustryName || ''
  ).trim();
  const preset = resolveIndustryPreset(
    launchContext?.industry || workspace?.industryId || workspace?.industry || 'retail_fnb',
    customIndustryName
  );
  const industryId = preset.id || resolveIndustryPreset(launchContext?.industry || 'retail_fnb').id;
  const enabledModules = useMemo(
    () => resolveWorkspaceEnabledModules(preset, workspace),
    [preset, workspace]
  );
  const posFeatureFlags = useMemo(
    () => resolveIndustryPosFeatures(preset, workspace),
    [preset, workspace]
  );
  const enableKitchenFlow = Boolean(posFeatureFlags.enableKitchenFlow);
  const resolvedShopName = useMemo(() => {
    const rawBrand = String(shopBrand?.shopName || '').trim();
    const rawWs = String(workspace?.shopName || workspace?.name || '').trim();
    const customBrand =
      rawBrand && !isGenericOrOtherPresetShopName(rawBrand, industryId) ? rawBrand : '';
    const customWs =
      rawWs && !isGenericOrOtherPresetShopName(rawWs, industryId) ? rawWs : '';
    return customBrand || customWs || preset?.defaultShopName || 'Cửa hàng của tôi';
  }, [shopBrand?.shopName, workspace?.shopName, workspace?.name, industryId, preset?.defaultShopName]);
  const effectivePromotions = useMemo(() => {
    const demoPromos = getExtraDemoCollections(industryId)?.promotions || [];
    const cleared = Boolean(workspace?.demoCleared || demoClearedRef.current);
    if (Array.isArray(workspace?.promotions)) {
      if (cleared) return workspace.promotions.filter((p) => !isDemoRecord(p, 'promotion'));
      if (isStaleDemoDocs(workspace.promotions, demoPromos, 'promotion')) return demoPromos;
      return workspace.promotions;
    }
    try {
      const raw = localStorage.getItem(`fdl_pos_promotions_${wsId || 'demo'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          if (cleared) return parsed.filter((p) => !isDemoRecord(p, 'promotion'));
          if (isStaleDemoDocs(parsed, demoPromos, 'promotion')) return demoPromos;
          return parsed;
        }
      }
    } catch {}
    return cleared ? [] : demoPromos;
  }, [workspace?.promotions, workspace?.demoCleared, wsId, industryId]);
  const workspaceWithPromos = useMemo(
    () => ({ ...(workspace || {}), promotions: effectivePromotions }),
    [workspace, effectivePromotions]
  );
  const businessTypes = useMemo(
    () =>
      resolveWorkspaceBusinessTypes({
        ...(workspace || {}),
        industryId: workspace?.industryId || workspace?.industry || industryId,
        businessTypes:
          Array.isArray(workspace?.businessTypes) && workspace.businessTypes.length > 0
            ? workspace.businessTypes
            : launchContext?.businessTypes,
      }),
    [workspace, industryId, launchContext?.businessTypes]
  );

  const subcolSetterMap = useMemo(() => {
    const base = {
      bookings: setBookings,
      kitchen_tickets: setKitchenTickets,
      partners: setPartners,
      orders: setOrders,
      cashbook: setCashbook,
      productCategories: setProductCategories,
      optionGroups: setOptionGroups,
      combos: setCombos,
      priceBooks: setPriceBooks,
      customerGroups: setCustomerGroups,
      cashbookCategories: setCashbookCategories,
      roles: setRoles,
      attendance: setAttendance,
    };
    NEW_MODULE_SUBCOL_KEYS.forEach((modSub) => {
      base[modSub] = (updater) => {
        setModuleCollections((prev) => {
          const curList = Array.isArray(prev?.[modSub]) ? prev[modSub] : [];
          const nextList = typeof updater === 'function' ? updater(curList) : updater;
          return { ...(prev || {}), [modSub]: Array.isArray(nextList) ? nextList : [] };
        });
      };
    });
    return base;
  }, []);

  const subcolStateRef = useRef({});
  subcolStateRef.current = {
    bookings,
    kitchen_tickets: kitchenTickets,
    partners,
    orders,
    cashbook,
    products: rawProducts,
    productCategories,
    optionGroups,
    combos,
    priceBooks,
    customerGroups,
    cashbookCategories,
    roles,
    attendance,
    loyaltyConfig,
    ...(moduleCollections || {}),
  };

  const handleSaveSubdoc = async (subcol, record) => {
    if (!subcol || !record) return null;
    const isGuestOrDemo = !user || isDemoMode || !wsId;
    const normalizedRecord =
      subcol === 'loyaltyConfig' ? { ...record, id: record.id || 'default' } : { ...record };

    const targetId = normalizedRecord.id || '';
    const currentSnapshot = subcolStateRef.current[subcol];
    const prevConfig = subcol === 'loyaltyConfig' ? currentSnapshot : null;
    const prevList = subcol !== 'loyaltyConfig' && Array.isArray(currentSnapshot) ? currentSnapshot : [];
    const prevItem =
      subcol !== 'loyaltyConfig' && targetId
        ? prevList.find((item) => item && item.id === targetId) || null
        : null;
    const localScopeKey = !user ? brandScopeKey : (wsId || brandScopeKey);
    const prevLocalSnapshot =
      subcol === 'partners'
        ? readGuestJson(`fdl_guest_partners_${brandScopeKey}`, null)
        : subcol === 'products'
        ? readGuestJson(`fdl_guest_products_${brandScopeKey}`, null)
        : subcol === 'orders'
        ? readGuestJson(`fdl_guest_orders_${brandScopeKey}`, null)
        : subcol === 'cashbook'
        ? readGuestJson(`fdl_guest_cashbook_${brandScopeKey}`, null)
        : isGuestOrDemo
        ? loadDemoSubcollection(localScopeKey, subcol, [])
        : null;

    if (subcol === 'loyaltyConfig') {
      setLoyaltyConfig((prev) => ({ ...(prev || DEFAULT_LOYALTY_CONFIG), ...normalizedRecord }));
      if (!user) {
        saveDemoSubcollection(brandScopeKey, 'loyaltyConfig', normalizedRecord);
      }
    } else if (subcol === 'products') {
      const exists = targetId && prevList.some((item) => item && item.id === targetId);
      const nextRaw = exists
        ? prevList.map((item) => (item && item.id === targetId ? { ...item, ...normalizedRecord } : item))
        : [normalizedRecord, ...prevList];
      const nextWithDisplay = nextRaw.map((p) => (p ? { ...p, displayName: p.displayName || p.name } : p));
      setRawProducts(nextWithDisplay);
      setProducts(nextWithDisplay);
      if (!user) writeGuestJson(`fdl_guest_products_${brandScopeKey}`, nextWithDisplay);
    } else {
      const setter = subcolSetterMap[subcol];
      if (setter) {
        setter((prev) => {
          const list = Array.isArray(prev) ? prev : [];
          const exists = targetId && list.some((item) => item.id === targetId);
          const next = exists
            ? list.map((item) => (item.id === targetId ? { ...item, ...normalizedRecord } : item))
            : [normalizedRecord, ...list];
          if (subcol === 'partners') {
            writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, next);
          } else if (subcol === 'orders' && !user) {
            writeGuestJson(`fdl_guest_orders_${brandScopeKey}`, next);
          } else if (subcol === 'cashbook' && !user) {
            writeGuestJson(`fdl_guest_cashbook_${brandScopeKey}`, next);
          } else if (subcol === 'attendance' && !user) {
            writeGuestJson(`fdl_guest_att_${brandScopeKey}`, next);
          } else if (!user) {
            saveDemoSubcollection(brandScopeKey, subcol, next);
          }
          return next;
        });
      }
    }

    try {
      return await saveWorkspaceSubdoc(wsId || brandScopeKey, subcol, normalizedRecord, {
        isDemoMode: isGuestOrDemo,
      });
    } catch (err) {
      if (subcol === 'loyaltyConfig') {
        setLoyaltyConfig(prevConfig || DEFAULT_LOYALTY_CONFIG);
      } else if (subcol === 'products') {
        setRawProducts(prevList);
        setProducts(prevList.map((p) => (p ? { ...p, displayName: p.displayName || p.name } : p)));
      } else {
        const setter = subcolSetterMap[subcol];
        if (setter) {
          setter((prev) => {
            const list = Array.isArray(prev) ? prev : [];
            if (prevItem && targetId) {
              const hasRow = list.some((item) => item && item.id === targetId);
              return hasRow
                ? list.map((item) => (item && item.id === targetId ? prevItem : item))
                : [prevItem, ...list];
            }
            if (targetId) {
              return list.filter((item) => item && item.id !== targetId);
            }
            return list.filter((item) => item !== normalizedRecord);
          });
        }
      }
      if (subcol === 'partners') {
        writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, Array.isArray(prevLocalSnapshot) ? prevLocalSnapshot : prevList);
      } else if (subcol === 'products' && !user && Array.isArray(prevLocalSnapshot)) {
        writeGuestJson(`fdl_guest_products_${brandScopeKey}`, prevLocalSnapshot);
      } else if (subcol === 'orders' && !user && Array.isArray(prevLocalSnapshot)) {
        writeGuestJson(`fdl_guest_orders_${brandScopeKey}`, prevLocalSnapshot);
      } else if (subcol === 'cashbook' && !user && Array.isArray(prevLocalSnapshot)) {
        writeGuestJson(`fdl_guest_cashbook_${brandScopeKey}`, prevLocalSnapshot);
      } else if (prevLocalSnapshot !== null) {
        saveDemoSubcollection(localScopeKey, subcol, prevLocalSnapshot);
      }
      const errRec =
        err?.errorRecord ||
        captureSessionError({
          category: err?.isTimeout ? 'timeout' : 'firestore',
          error: err,
          tab: tab || 'app',
          action: `handleSaveSubdoc:${subcol}`,
        });
      reportClientError?.({
        uid: user?.uid || '',
        email: user?.email || '',
        page: tab || 'app',
        action: 'handleSaveSubdoc',
        message: errRec.rawError || err?.message || String(err || ''),
      });
      showGlobalToast?.(
        translateAppError(err, 'Không thể lưu dữ liệu lên hệ thống. Vui lòng thử lại.'),
        'error',
        { errorRecord: errRec }
      );
      throw err;
    }
  };

  const handleDeleteSubdoc = async (subcol, docId, options = {}) => {
    if (!subcol || !docId) return false;
    const isGuestOrDemo = !user || isDemoMode || !wsId;
    const softArchive = true;
    const setter = subcolSetterMap[subcol];
    const currentSnapshot = subcolStateRef.current[subcol];
    const prevList = Array.isArray(currentSnapshot) ? currentSnapshot : [];
    const prevItem = prevList.find((item) => item && item.id === docId) || null;
    const localScopeKey = !user ? brandScopeKey : (wsId || brandScopeKey);
    const prevLocalSnapshot = isGuestOrDemo
      ? loadDemoSubcollection(localScopeKey, subcol, [])
      : null;

    if (setter) {
      setter((prev) => {
        const list = Array.isArray(prev) ? prev : [];
        const next = list.map((item) =>
          item && item.id === docId
            ? { ...item, active: false, status: 'cancelled', deletedAtMs: Date.now() }
            : item
        );
        if (!user) {
          saveDemoSubcollection(brandScopeKey, subcol, next);
        }
        return next;
      });
    }

    try {
      await deleteWorkspaceSubdoc(wsId || brandScopeKey, subcol, docId, {
        isDemoMode: isGuestOrDemo,
        softArchive,
      });
      return true;
    } catch (err) {
      if (setter && prevItem) {
        setter((prev) => {
          const list = Array.isArray(prev) ? prev : [];
          const hasRow = list.some((item) => item && item.id === docId);
          return hasRow
            ? list.map((item) => (item && item.id === docId ? prevItem : item))
            : [prevItem, ...list];
        });
      }
      if (prevLocalSnapshot !== null) {
        saveDemoSubcollection(localScopeKey, subcol, prevLocalSnapshot);
      }
      const errRec =
        err?.errorRecord ||
        captureSessionError({
          category: err?.isTimeout ? 'timeout' : 'firestore',
          error: err,
          tab: tab || 'app',
          action: `handleDeleteSubdoc:${subcol}`,
        });
      reportClientError?.({
        uid: user?.uid || '',
        email: user?.email || '',
        page: tab || 'app',
        action: 'handleDeleteSubdoc',
        message: errRec.rawError || err?.message || String(err || ''),
      });
      showGlobalToast?.(
        translateAppError(err, 'Không thể xóa dữ liệu. Vui lòng thử lại.'),
        'error',
        { errorRecord: errRec }
      );
      throw err;
    }
  };

  const handleCreateBookingWithDeposit = async (booking) => {
    if (!booking) return null;
    const isGuestOrDemo = !user || isDemoMode || !wsId;
    const result = await createBookingWithDepositTransaction({
      user,
      wsId: wsId || brandScopeKey,
      booking,
      isDemoMode: isGuestOrDemo,
    });
    const savedBooking = result?.booking || booking;
    if (isGuestOrDemo && savedBooking) {
      setBookings((prev) => {
        const next = [savedBooking, ...(prev || []).filter((b) => b.id !== savedBooking.id)];
        saveDemoSubcollection(brandScopeKey, 'bookings', next);
        return next;
      });
      if (result?.depositTxn) {
        handleLocalCashbookAdd(result.depositTxn);
      }
    }
    logAudit(
      'CREATE',
      'Đặt lịch & Giữ chỗ',
      `Tạo lịch ${savedBooking.id || ''} (${savedBooking.customerName || 'Khách lẻ'})`
    );
    return result;
  };

  const handleCreateOrderFromBooking = (booking) => {
    if (!booking) return;
    setPendingBookingOrder(booking);
    setTab('pos');
  };

  const resolveTourContextFromTab = (activeTabId) => {
    const id = String(activeTabId || '').trim();
    if (!id || id === 'dashboard') return 'welcome';
    return id;
  };

  const handleOpenTour = (ctx, allowDismiss = false) => {
    const resolved = ctx || resolveTourContextFromTab(tab);
    setTourContext(resolved);
    setTourAllowDismiss(Boolean(allowDismiss));
    setTourOpen(true);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOpenTourEvent = (ev) => {
      const ctx = ev?.detail?.context || ev?.detail?.screen || resolveTourContextFromTab(tab);
      const allowDismiss = Boolean(ev?.detail?.allowDismiss);
      setTourContext(ctx);
      setTourAllowDismiss(allowDismiss);
      setTourOpen(true);
    };
    window.addEventListener('fdl:open-tour', onOpenTourEvent);
    return () => window.removeEventListener('fdl:open-tour', onOpenTourEvent);
  }, [tab]);

  const versionInfo = useMemo(() => {
    let localAck = null;
    try {
      localAck = JSON.parse(localStorage.getItem(`fdl_pos_ack_ver_${wsId || 'demo'}`) || 'null');
    } catch {}
    const rawAckCoreVer = String(workspace?.acknowledgedVersions?.coreVersion || localAck?.coreVersion || '').trim();
    const wsAck = workspace?.acknowledgedVersions || localAck || null;
    const latestCoreVer = pickNewerSemver(remoteVersions.coreVersion, APP_VERSION);
    const latestIndVer = remoteVersions.industryVersions?.[industryId] || preset.version || 'v1.0.0';
    const currentCoreVer = pickNewerSemver(wsAck?.coreVersion, APP_VERSION);
    const currentIndVer = wsAck?.industryVersions?.[industryId] || preset.version || 'v1.0.0';
    const hasUpdate = latestCoreVer !== currentCoreVer || (industryId !== 'core' && latestIndVer !== currentIndVer);
    const matchingReleases = (remoteVersions.releaseHistory || []).filter(
      (r) => r && (r.target === 'core' || r.target === industryId)
    );
    const latestRelease = matchingReleases[0] || null;
    return {
      rawAckCoreVer,
      currentCoreVer,
      currentIndVer,
      latestCoreVer,
      latestIndVer,
      hasUpdate,
      latestRelease,
      updatedAtLabel: wsAck?.updatedAtLabel || localAck?.updatedAtLabel || '',
    };
  }, [wsId, workspace?.acknowledgedVersions, remoteVersions, industryId, preset.version]);

  const handleApplyUpdate = async () => {
    const nextAck = {
      coreVersion: versionInfo.latestCoreVer,
      industryVersions: {
        ...(workspace?.acknowledgedVersions?.industryVersions || {}),
        [industryId]: versionInfo.latestIndVer,
      },
      updatedAtLabel: new Date().toLocaleString('vi-VN'),
    };
    try {
      localStorage.setItem(`fdl_pos_ack_ver_${wsId || 'demo'}`, JSON.stringify(nextAck));
    } catch {}
    setWorkspace((prev) => ({ ...(prev || {}), acknowledgedVersions: nextAck }));
    if (!isDemoMode && wsId && user?.uid) {
      await setDoc(
        doc(db, 'webapp_workspaces', wsId),
        { acknowledgedVersions: nextAck, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    recordAuditLog(wsId, {
      actorEmail: formatUserIdentity(user?.email) || '',
      actorRole: roleMode,
      module: 'Phiên bản & Cập nhật',
      summary: `Cập nhật an toàn lên Core ${versionInfo.latestCoreVer}${industryId !== 'core' ? ` / ${preset.name} ${versionInfo.latestIndVer}` : ''} (giữ nguyên 100% dữ liệu)`,
    });
  };

  useEffect(() => {
    if (workspace?.masterCatalogs) {
      setMasterCatalogs(workspace.masterCatalogs);
      saveWorkspaceCatalogs(wsId, industryId, workspace.masterCatalogs);
    } else {
      setMasterCatalogs(loadWorkspaceCatalogs(wsId, industryId, workspace));
    }
  }, [wsId, industryId, workspace?.masterCatalogs]);

  useEffect(() => {
    const cfg = workspace?.securityConfig || loadSecurityConfig(wsId, user?.email || '');
    setSecurityConfig(cfg);
    saveSecurityConfig(wsId, cfg);
    setAuditLogs(loadAuditLogs(wsId));

    // Tự động phân quyền theo Gmail đang đăng nhập
    const curEmail = String(user?.email || '').trim().toLowerCase();
    if (curEmail && cfg.ownerEmail && curEmail !== String(cfg.ownerEmail).trim().toLowerCase()) {
      const matched = (cfg.staffMembers || []).find(
        (m) => m.active !== false && String(m.email || '').trim().toLowerCase() === curEmail
      );
      if (matched && ['manager', 'staff'].includes(matched.role)) {
        setRoleMode(matched.role);
      }
    }
  }, [wsId, workspace?.securityConfig, user?.email]);

  const logAudit = (action, module, summary, meta = null) => {
    const activeBranch =
      (Array.isArray(workspace?.branches) ? workspace.branches : []).find(
        (b) => b.id === (currentStaffRecord?.branchId || workspace?.defaultBranchId)
      ) ||
      (Array.isArray(workspace?.branches) ? workspace.branches[0] : null);
    const memberCode =
      roleMode === 'owner'
        ? workspace?.ownerCode || ''
        : currentStaffRecord?.id || '';
    const { entry, next } = recordAuditLog(wsId, {
      actorEmail: formatUserIdentity(user?.email) || securityConfig?.ownerEmail || 'chu-tiem@filedilam.vn',
      actorName: user?.displayName || formatUserIdentity(user?.email) || (roleMode === 'owner' ? (preset.ownerTitle || 'Chủ cửa hàng') : roleMode === 'manager' ? 'Quản lý' : 'Thu ngân'),
      actorRole: roleMode,
      memberCode,
      branchId: activeBranch?.id || 'BR-MAIN',
      branchName: activeBranch?.name || 'Cửa hàng chính',
      action,
      module,
      summary,
      geoNote: gpsStatus?.distance != null ? `Cách điểm bán ${gpsStatus.distance}m` : '',
      meta,
    });
    setAuditLogs(next);
    if (!isDemoMode && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'audit_logs', entry.id), {
        ...entry,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    const activeLocs = (securityConfig?.storeLocations || []).filter(
      (l) =>
        l &&
        l.active !== false &&
        l.status !== 'cancelled' &&
        !l.deletedAt &&
        !l.deletedAtMs &&
        l.lat &&
        l.lng
    );
    if (!hasTierFeature(limits, 'gpsLock') || !securityConfig?.requireGpsForStaff || roleMode === 'owner' || activeLocs.length === 0) {
      setGpsStatus({ checked: true, allowed: true, distance: null, nearestName: '', error: '' });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus({ checked: true, allowed: false, distance: null, nearestName: '', error: 'Trình duyệt không hỗ trợ định vị GPS.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let best = { dist: Infinity, radius: 150, name: '' };
        activeLocs.forEach((loc) => {
          const d = calculateDistanceMeters(latitude, longitude, Number(loc.lat), Number(loc.lng));
          if (d < best.dist) {
            best = { dist: d, radius: Number(loc.radiusMeters) || 150, name: loc.name || 'Cửa hàng' };
          }
        });
        const ok = best.dist <= best.radius;
        setGpsStatus({ checked: true, allowed: ok, distance: best.dist, nearestName: best.name, error: '' });
      },
      () => {
        setGpsStatus({ checked: true, allowed: false, distance: null, nearestName: '', error: 'Vui lòng bật quyền Vị trí (GPS) để xác thực đang làm việc tại cửa hàng.' });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [securityConfig, roleMode]);
  useEffect(() => {
    if (workspace?.rolePermissions) {
      setRolePermissions({
        ...(workspace.rolePermissions || {}),
        manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...(workspace.rolePermissions.manager || {}) },
        staff: { ...DEFAULT_ROLE_PERMISSIONS.staff, ...(workspace.rolePermissions.staff || {}) },
        kitchen: { ...DEFAULT_ROLE_PERMISSIONS.kitchen, ...(workspace.rolePermissions.kitchen || {}) },
      });
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(`fdl_role_perms_${wsId || 'demo'}`) || 'null');
      if (saved && (saved.manager || saved.staff || saved.kitchen)) {
        setRolePermissions({
          ...(saved || {}),
          manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...(saved.manager || {}) },
          staff: { ...DEFAULT_ROLE_PERMISSIONS.staff, ...(saved.staff || {}) },
          kitchen: { ...DEFAULT_ROLE_PERMISSIONS.kitchen, ...(saved.kitchen || {}) },
        });
      }
    } catch {}
  }, [wsId, workspace?.rolePermissions]);

  useEffect(() => {
    if (!user?.uid || !staffSession?.wsId) return undefined;
    const unsubMap = onSnapshot(
      doc(db, 'staffWorkspaceMap', user.uid),
      (snap) => {
        if (!snap.exists()) {
          setSessionRevokedMsg('Tài khoản nhân viên đã bị khóa hoặc thu hồi quyền.');
          signOut(auth).catch(() => {});
          return;
        }
        const d = snap.data() || {};
        if (d.active === false) {
          setSessionRevokedMsg('Tài khoản nhân viên đã bị khóa hoặc thu hồi quyền.');
          signOut(auth).catch(() => {});
          return;
        }
        const isKitchenPortal = d.systemRoleId === 'kitchen' || d.defaultPortal === 'kitchen';
        const nextRole = isKitchenPortal ? 'kitchen' : d.role === 'manager' ? 'manager' : 'staff';
        setRoleMode(nextRole);
        try {
          localStorage.setItem('fdl_pos_role_mode', nextRole);
        } catch {}
        setStaffSession((prev) => (prev ? { ...prev, ...d } : prev));
      },
      () => {}
    );
    return () => unsubMap();
  }, [user?.uid, staffSession?.wsId]);

  useEffect(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const deviceLabel = /iPhone|iPad|Android/i.test(ua)
      ? (/iPhone|iPad/i.test(ua) ? 'iPhone / iPad' : 'Điện thoại Android')
      : (/Edg/i.test(ua) ? 'Máy tính (Edge)' : /Chrome/i.test(ua) ? 'Máy tính (Chrome)' : 'Trình duyệt Web');
    const nowStr = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const email = user?.email || 'dung-thu@filedilam.vn';
    const originHost =
      typeof window !== 'undefined' ? String(window.location.host || '').slice(0, 120) : '';
    if (originHost) {
      try {
        localStorage.setItem(`fdl_session_host_${deviceId}`, originHost);
      } catch {}
    }
    const curSession = {
      id: deviceId,
      deviceId,
      uid: user?.uid || 'guest',
      deviceLabel,
      email,
      role: roleMode,
      ...(originHost ? { originHost } : {}),
      lastActiveMs: Date.now(),
      lastActiveStr: nowStr,
      revoked: false,
    };
    if (!user || !wsId || isDemoMode) {
      setActiveSessions([curSession]);
      return undefined;
    }
    const sessionDocRef = doc(db, 'webapp_workspaces', wsId, 'sessions', deviceId);
    const sessionPayload = { ...curSession, updatedAt: serverTimestamp() };
    setDoc(sessionDocRef, sessionPayload, { merge: true }).catch((err) => {
      const code = String(err?.code || err?.message || '').toLowerCase();
      if (code.includes('permission-denied') || code.includes('permission_denied')) {
        const { originHost: _omitHost, ...fallbackPayload } = sessionPayload;
        setDoc(sessionDocRef, fallbackPayload, { merge: true }).catch(() => {});
      }
    });
    const unsubSess = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'sessions'), limit(100)),
      (snap) => {
        const nowMs = Date.now();
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        setActiveSessions(list);
        const curRec = list.find((s) => s.id === deviceId || s.deviceId === deviceId);
        if (curRec?.revoked) {
          setSessionRevokedMsg('Thiết bị này đã được đăng xuất từ xa.');
          signOut(auth).catch(() => {});
          return;
        }
        const check = evaluateDeviceSessions(list, deviceId, user.email, roleMode, limits, { nowMs });
        if (Array.isArray(check?.expiredSessions) && check.expiredSessions.length > 0) {
          check.expiredSessions.forEach((exp) => {
            const expId = exp?.id || exp?.deviceId;
            if (!expId || expId === deviceId) return;
            if (prunedSessionIdsRef.current.has(expId)) return;
            if (roleMode === 'owner' || (exp.uid && exp.uid === user.uid)) {
              prunedSessionIdsRef.current.add(expId);
              deleteDoc(doc(db, 'webapp_workspaces', wsId, 'sessions', expId)).catch(() => {});
            }
          });
        }
        if (!check.allowed) {
          setSessionRevokedMsg(check.reason);
          if (roleMode !== 'owner') {
            signOut(auth).catch(() => {});
          }
        }
      },
      () => {}
    );
    return () => unsubSess();
  }, [user?.uid, user?.email, wsId, isDemoMode, deviceId, roleMode, limits?.maxOwnerDevices]);

  const scopedCatalogs = useMemo(() => {
    const allowed = Array.isArray(staffSession?.branchIds) && staffSession.branchIds.length > 0
      ? staffSession.branchIds
      : Array.isArray(currentStaffRecord?.branchIds) && currentStaffRecord.branchIds.length > 0
        ? currentStaffRecord.branchIds
        : [];
    if (roleMode === 'owner' || allowed.length === 0) return masterCatalogs;
    const allowedSet = new Set(allowed);
    const filteredWh = (masterCatalogs?.warehouses || []).filter((w) => allowedSet.has(w.id));
    if (filteredWh.length === 0) return masterCatalogs;
    return { ...masterCatalogs, warehouses: filteredWh };
  }, [masterCatalogs, roleMode, staffSession?.branchIds, currentStaffRecord?.branchIds]);

  const handleRemoteRevokeSession = (sessId) => {
    if (!sessId) return;
    setActiveSessions((prev) => prev.map((s) => (s.id === sessId ? { ...s, revoked: true } : s)));
    if (!isDemoMode && wsId) {
      const targetSess = (activeSessions || []).find((s) => s.id === sessId);
      const patch = {
        revoked: true,
        updatedAt: serverTimestamp(),
        ...(targetSess?.uid ? { uid: targetSess.uid } : {}),
      };
      setDoc(doc(db, 'webapp_workspaces', wsId, 'sessions', sessId), patch, { merge: true }).catch(() => {});
    }
    logAudit('SECURITY', 'Thiết bị đăng nhập', `Đăng xuất từ xa thiết bị ${sessId}`);
  };

  const scheduleToastAutoDismiss = (ms) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (!ms || ms <= 0) return;
    toastTimerRef.current = setTimeout(() => {
      if (toastHoveredRef.current || toastSendingRef.current) return;
      setGlobalToast({ text: '', tone: 'success', errorRecord: null, durationMs: 3500 });
      setToastTicketState({ sending: false, sentTicketId: '', errorMsg: '' });
    }, ms);
  };

  const showGlobalToast = (text, tone = 'success', opts = {}) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (!text) {
      toastSendingRef.current = false;
      setToastTicketState({ sending: false, sentTicketId: '', errorMsg: '' });
      setGlobalToast({ text: '', tone: 'success', errorRecord: null, durationMs: 3500 });
      return;
    }
    let resolvedErrorRecord = null;
    if (tone === 'error' && !opts?.skipReport) {
      if (opts?.errorRecord) {
        resolvedErrorRecord = opts.errorRecord;
      } else {
        const latest = getLatestSessionError();
        if (latest && Date.now() - (Number(latest.timestampMs) || 0) <= 5000) {
          resolvedErrorRecord = latest;
        }
      }
    }
    const durationMs = Number.isFinite(Number(opts?.durationMs))
      ? Number(opts.durationMs)
      : tone === 'error' && resolvedErrorRecord
      ? 8500
      : 3500;
    toastSendingRef.current = false;
    setToastTicketState({ sending: false, sentTicketId: '', errorMsg: '' });
    setGlobalToast({ text, tone, errorRecord: resolvedErrorRecord, durationMs });
    if (!toastHoveredRef.current) {
      scheduleToastAutoDismiss(durationMs);
    }
  };
  showGlobalToastRef.current = showGlobalToast;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const telemetryUserRef = useRef(user);
  telemetryUserRef.current = user;
  const telemetryTabRef = useRef(tab);
  telemetryTabRef.current = tab;
  const errorContextRef = useRef({});
  errorContextRef.current = {
    wsId: wsId || '',
    shopCode: workspace?.shopCode || '',
    shopName: resolvedShopName || shopBrand?.shopName || workspace?.shopName || '',
    customerPhone: workspace?.phone || shopBrand?.phone || '',
    customerEmail: formatUserIdentity(user?.email) || '',
    roleMode: roleMode || (user ? 'owner' : 'guest'),
    tab: tab || 'app',
    appVersion: APP_VERSION,
  };

  useEffect(() => {
    const unregisterCtx = registerErrorContextProvider(() => errorContextRef.current);
    const uninstallFetch = installApiFetchObserver({
      getCurrentUser: () => telemetryUserRef.current,
      onApiError: (errRec, meta) => {
        if (meta?.isExpectedGuestProbe) return;
        const u = telemetryUserRef.current;
        if (u?.uid && errRec?.rawError) {
          reportClientError({
            uid: u.uid,
            email: u.email || '',
            page: errRec.tab || telemetryTabRef.current || 'app',
            action: errRec.action || 'http_api',
            message: errRec.rawError,
          });
        }
        showGlobalToastRef.current?.(
          errRec?.friendlyError || 'Lỗi kết nối máy chủ. Vui lòng thử lại.',
          'error',
          { errorRecord: errRec }
        );
      },
    });
    return () => {
      unregisterCtx?.();
      uninstallFetch?.();
    };
  }, []);

  const handleSendOneTapErrorTicket = async (errorRecord = null, explicitScreenshot = '') => {
    if (!user?.uid) {
      return {
        ok: false,
        error: 'Vui lòng đăng nhập tài khoản để gửi báo lỗi tự động, hoặc nhắn Zalo 0938.134.576.',
      };
    }
    try {
      const shot =
        explicitScreenshot ||
        errorRecord?.screenshotDataUrl ||
        (await captureCompressedScreenshot());
      return await createSupportErrorTicket({
        user,
        wsId,
        workspace,
        shopBrand,
        preset,
        roleMode,
        ticketCategory: 'bug_save_load',
        errorRecord,
        screenshotDataUrl: shot,
        source: errorRecord?.category === 'render_boundary' ? 'error_boundary' : 'one_tap_error',
        attachLatestError: true,
      });
    } catch (err) {
      return {
        ok: false,
        error: `${translateAppError(err, 'Chưa gửi được báo lỗi.')} Liên hệ Zalo 0938.134.576.`,
      };
    }
  };

  const handleBoundaryCaptureError = (error, errorInfo, rec) => {
    if (!user?.uid) return;
    reportClientError({
      uid: user.uid,
      email: user.email || '',
      page: tab || 'app',
      action: 'render_boundary',
      message: rec?.rawError || error?.message || String(error || ''),
    });
  };

  const allNavItems = useMemo(
    () => {
      const salesGroup = preset.enableShifts === false ? 'BÁN HÀNG & ĐƠN' : 'BÁN HÀNG & CA';
      return [
        { group: 'TỔNG QUAN', id: 'dashboard', label: 'Trang chủ & Việc hôm nay', icon: LayoutDashboard, perm: 'view_cashbook', allowManagerDefault: true },
        { group: 'TỔNG QUAN', id: 'report', label: 'Báo cáo Lời / Lỗ', icon: TrendingUp, perm: 'view_reports' },
        { group: salesGroup, id: 'pos', label: preset.posLabel, icon: ShoppingCart, perm: 'always' },
        { group: salesGroup, id: 'orders', label: preset.ordersLabel, icon: Receipt, perm: 'always' },
        { group: salesGroup, id: 'shifts', label: preset.shiftsLabel, icon: Clock, perm: 'always' },
        { group: 'THƯƠNG MẠI', id: 'inventory', label: 'Sản phẩm & Combo', icon: Package, perm: 'manage_inventory' },
        { group: 'THƯƠNG MẠI', id: 'stock_in', label: 'Nhập – Xuất – Kiểm kho', icon: ArrowDownToLine, perm: 'manage_inventory' },
        { group: 'SẢN XUẤT', id: 'materials', label: 'Nguyên vật liệu & Nhập NVL', icon: Boxes, perm: 'manage_inventory' },
        { group: 'SẢN XUẤT', id: 'production', label: 'Công thức & Lệnh sản xuất', icon: Factory, perm: 'manage_inventory' },
        { group: 'TÀI CHÍNH', id: 'cashbook', label: preset.cashbookLabel, icon: Wallet, perm: 'view_cashbook' },
        { group: 'TÀI CHÍNH', id: 'expenses', label: 'Chi phí định kỳ & Lương', icon: CalendarClock, perm: 'view_reports' },
        { group: 'TÀI CHÍNH', id: 'customers', label: preset.customersLabel || 'Công nợ & Khách quen', icon: Users, perm: 'always' },
        { group: 'NHÂN SỰ', id: 'hr_staff', label: 'Nhân viên & Lịch ca', icon: Users, perm: 'manage_hr' },
        { group: 'NHÂN SỰ', id: 'hr_payroll', label: 'Chấm công & Bảng lương', icon: Clock, perm: 'manage_hr' },
      ];
    },
    [preset]
  );

  const navPrefs = useMemo(() => loadNavPrefs(wsId, workspace), [wsId, workspace]);

  const orderedNavCatalog = useMemo(() => {
    const orderList = Array.isArray(navPrefs?.order) && navPrefs.order.length ? navPrefs.order : DEFAULT_NAV_ORDER;
    const rank = new Map(orderList.map((id, idx) => [id, idx]));
    return [...allNavItems].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  }, [allNavItems, navPrefs]);

  const hiddenNavSet = useMemo(() => {
    const base = new Set(navPrefs?.hidden || []);
    if (preset.enableShifts === false && !navPrefs?.customized) {
      base.add('shifts');
    }
    return base;
  }, [navPrefs, preset.enableShifts]);

  const managementPriorityTabs = useMemo(
    () => [
      'dashboard',
      'report_revenue',
      'report_products',
      'report_inventory',
      'report_finance',
      'report_promotions',
      'report_staff',
      'orders',
      'bookings',
      'serial_warranty',
      'fleet_consignment',
      'rental_contracts',
      'rental_schedule',
      'post_production',
      'utility_billing',
      'customers',
      'service_packages',
      'customer_groups',
      'customer_loyalty',
      'promotions',
      'inventory',
      'product_categories',
      'product_options',
      'variants_matrix',
      'product_combos',
      'product_price_books',
      'lowstock',
      'stock_in',
      'stock_out',
      'stock_audit',
      'stock_history',
      'production_orders',
      'branch_transfer',
      'lot_expiry',
      'loss_adjustments',
      'materials',
      'production',
      'suppliers',
      'hr_staff',
      'hr_roles',
      'hr_roster',
      'shifts',
      'shifts_checklist',
      'shifts_eod',
      'hr_attendance',
      'hr_payroll',
      'cashbook',
      'cashbook_categories',
      'expenses',
    ],
    []
  );

  const canEnterManagement = useMemo(
    () =>
      roleMode === 'owner' ||
      (roleMode !== 'kitchen' &&
        MANAGEMENT_PORTAL_PERMS.some((k) => hasPermission(roleMode, k, rolePermissions))),
    [roleMode, rolePermissions]
  );

  const resolveManagementExitTab = (preferredTab) => {
    if (!canEnterManagement) {
      return roleMode === 'kitchen' ? 'kitchen' : 'pos';
    }
    const ctx = {
      hiddenNavSet,
      preset,
      industryId,
      businessTypes,
      navPrefs,
      roleMode,
      rolePermissions,
      hybridMode: true,
      enableKitchenFlow,
      enabledModules,
      workspace,
    };
    if (preferredTab && !['pos', 'kitchen', 'settings', 'account'].includes(preferredTab) && canAccessNavTab(preferredTab, ctx)) {
      return preferredTab;
    }
    return managementPriorityTabs.find((id) => id !== 'kitchen' && canAccessNavTab(id, ctx)) || 'pos';
  };

  useEffect(() => {
    if (roleMode === 'owner') return;
    if (roleMode === 'kitchen') {
      if (tab !== 'kitchen') setTab('kitchen');
      return;
    }
    if (tab === 'account' && user) return;
    if (!canEnterManagement) {
      if (tab !== 'pos') setTab('pos');
      return;
    }
    const ctx = {
      hiddenNavSet,
      preset,
      industryId,
      businessTypes,
      navPrefs,
      roleMode,
      rolePermissions,
      hybridMode: true,
      enableKitchenFlow,
      enabledModules,
      workspace,
    };
    if (canAccessNavTab(tab, ctx)) return;
    const firstAllowed =
      managementPriorityTabs.find((id) => canAccessNavTab(id, ctx)) || 'pos';
    if (firstAllowed !== tab) {
      setTab(firstAllowed);
    }
  }, [tab, user, roleMode, canEnterManagement, rolePermissions, hiddenNavSet, preset, industryId, businessTypes, navPrefs, managementPriorityTabs, enableKitchenFlow, enabledModules, workspace]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const isBenignNoise = (msg) => /ResizeObserver loop/i.test(String(msg || ''));
    const onUnhandledRejection = (ev) => {
      const reason = ev?.reason;
      const msg = reason?.message || String(reason || '');
      if (!msg || isBenignNoise(msg)) return;
      const rec = captureSessionError({
        category: 'unhandled_rejection',
        error: reason || msg,
        tab: telemetryTabRef.current || 'app',
        action: 'unhandledrejection',
      });
      const u = telemetryUserRef.current;
      if (u?.uid) {
        reportClientError({
          uid: u.uid,
          email: u.email || '',
          page: telemetryTabRef.current || 'app',
          action: 'unhandledrejection',
          message: rec.rawError || msg,
        });
      }
      showGlobalToastRef.current?.(
        rec.friendlyError || 'Có sự cố bất ngờ vừa xảy ra.',
        'error',
        { errorRecord: rec }
      );
    };
    const onWindowError = (ev) => {
      const errObj = ev?.error || ev?.message || '';
      const msg = ev?.error?.message || ev?.message || String(errObj || '');
      if (!msg || isBenignNoise(msg)) return;
      const rec = captureSessionError({
        category: 'runtime',
        error: errObj,
        rawError: msg,
        tab: telemetryTabRef.current || 'app',
        action: 'window_onerror',
      });
      const u = telemetryUserRef.current;
      if (u?.uid) {
        reportClientError({
          uid: u.uid,
          email: u.email || '',
          page: telemetryTabRef.current || 'app',
          action: 'window_onerror',
          message: rec.rawError || msg,
        });
      }
      showGlobalToastRef.current?.(
        rec.friendlyError || 'Có sự cố bất ngờ vừa xảy ra.',
        'error',
        { errorRecord: rec }
      );
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onWindowError);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onWindowError);
    };
  }, []);

  useEffect(() => {
    if (!user || staffSession || previewTier) return;
    const ind = resolveIndustryPreset(launchContext?.industry || 'retail_fnb').id;
    const expectedWsId = getWorkspaceId(user.uid, ind);
    const legacyEcomWsId = getWorkspaceId(user.uid, 'ecom');
    const isResolvedLegacyAlias =
      (wsId === legacyEcomWsId && (ind === 'retail_general' || !launchContext?.explicitIndustry)) ||
      (ind === 'beauty_cosmetics' && wsId === getWorkspaceId(user.uid, 'cosmetics')) ||
      (ind === 'medical_clinic' && wsId === getWorkspaceId(user.uid, 'clinic')) ||
      (ind === 'rental' && wsId === getWorkspaceId(user.uid, 'hotel_homestay')) ||
      (ind === 'manufacturing_craft' && wsId === getWorkspaceId(user.uid, 'workshop'));
    if (wsId && wsId !== expectedWsId && !isResolvedLegacyAlias) {
      ensureWorkspaceAndSeed(user, ind, {
        explicitIndustry: Boolean(launchContext?.explicitIndustry),
        ...(wsId === legacyEcomWsId ? { preferredWsId: wsId } : {}),
      })
        .then((nextId) => setWsId(nextId))
        .catch(() => {});
    }
  }, [user, launchContext?.industry, launchContext?.explicitIndustry, staffSession, previewTier, wsId]);

  const trialMeta = useMemo(() => {
    try {
      const raw = localStorage.getItem('fdl_trial_meta');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  }, [showOnboarding]);

  const handleCompleteOnboarding = async ({
    salutation = '',
    ownerName = '',
    phone: modalPhone = '',
    industryId: nextInd,
    customIndustryName: nextCustomIndustryName = '',
    businessTypes: nextBusinessTypes,
    openHours = '',
    channels = [],
    mode = 'sample',
    shopName: modalShopName = '',
    shopSlug: modalShopSlug = '',
    shopCode: modalShopCode = '',
  } = {}) => {
    try {
      localStorage.removeItem('fdl_needs_onboarding');
    } catch {}
    setShowOnboarding(false);

    const resolvedInd = nextInd || industryId || 'retail_fnb';
    const resolvedCustomIndustryName = String(nextCustomIndustryName || '').trim();
    const resolvedBusinessTypes =
      Array.isArray(nextBusinessTypes) && nextBusinessTypes.length
        ? nextBusinessTypes
        : ['commerce', 'production', 'service'];
    let targetWsId = wsId;
    if (user && !staffSession && !previewTier) {
      const legacyEcomWsId = getWorkspaceId(user.uid, 'ecom');
      const isLegacyEcomWs = wsId === legacyEcomWsId;
      if (isLegacyEcomWs && (resolvedInd === 'retail_general' || resolvedInd === 'ecom')) {
        targetWsId = wsId;
      } else {
        const expectedWsId = getWorkspaceId(user.uid, resolvedInd);
        if (expectedWsId !== wsId) {
          targetWsId = expectedWsId;
        }
      }
    }
    const nextScopeKey = targetWsId || resolvedInd || 'retail_fnb';
    const resolvedShopName =
      String(modalShopName || trialMeta?.shopName || shopBrand?.shopName || workspace?.shopName || '').trim();
    const resolvedOwnerName =
      String(ownerName || trialMeta?.ownerName || trialMeta?.fullName || shopBrand?.ownerName || '').trim();
    const resolvedShopPhone =
      String(modalPhone || trialMeta?.phone || shopBrand?.phone || workspace?.phone || '').trim();
    const resolvedProvince =
      String(trialMeta?.province || workspace?.province || '').trim();
    const resolvedSlug = String(modalShopSlug || trialMeta?.shopSlug || '').trim();
    if (user?.uid && !staffSession && !previewTier && targetWsId && (resolvedSlug || resolvedShopName)) {
      claimShopSlug(user, targetWsId, resolvedShopName, resolvedSlug).catch(() => {});
    }

    if (mode === 'blank') {
      demoClearedRef.current = true;
      try {
        localStorage.setItem(`fdl_pos_demo_cleared_${nextScopeKey}`, '1');
        localStorage.setItem('fdl_pos_demo_cleared_demo', '1');
        writeGuestJson(`fdl_guest_products_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_orders_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_cashbook_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_shifts_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_stockins_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_partners_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_staff_${nextScopeKey}`, []);
        writeGuestJson(`fdl_guest_roster_${nextScopeKey}`, {});
        writeGuestJson(`fdl_guest_att_${nextScopeKey}`, []);
        saveDemoSubcollection(nextScopeKey, 'bookings', []);
        saveDemoSubcollection(nextScopeKey, 'productCategories', []);
        saveDemoSubcollection(nextScopeKey, 'optionGroups', []);
        saveDemoSubcollection(nextScopeKey, 'combos', []);
        saveDemoSubcollection(nextScopeKey, 'priceBooks', []);
        localStorage.setItem(`fdl_recurring_expenses_${nextScopeKey}_${resolvedInd}`, '[]');
        localStorage.setItem(`fdl_recurring_expenses_demo_${resolvedInd}`, '[]');
      } catch {}
    } else {
      demoClearedRef.current = false;
      try {
        localStorage.removeItem(`fdl_pos_demo_cleared_${nextScopeKey}`);
        localStorage.removeItem('fdl_pos_demo_cleared_demo');
        if (wsId) localStorage.removeItem(`fdl_pos_demo_cleared_${wsId}`);
        if (!user) {
          [
            `fdl_guest_products_${nextScopeKey}`,
            `fdl_guest_orders_${nextScopeKey}`,
            `fdl_guest_cashbook_${nextScopeKey}`,
            `fdl_guest_shifts_${nextScopeKey}`,
            `fdl_guest_stockins_${nextScopeKey}`,
            `fdl_guest_partners_${nextScopeKey}`,
            `fdl_guest_staff_${nextScopeKey}`,
            `fdl_guest_roster_${nextScopeKey}`,
            `fdl_guest_att_${nextScopeKey}`,
          ].forEach((k) => localStorage.removeItem(k));
        }
      } catch {}
    }

    if (user && !staffSession && !previewTier && targetWsId && targetWsId !== wsId) {
      try {
        targetWsId = await ensureWorkspaceAndSeed(user, resolvedInd, {
          explicitIndustry: true,
          preferredWsId: targetWsId,
        });
        setWsId(targetWsId);
      } catch {}
    }

    const candidateShopCode = String(modalShopCode || workspace?.shopCode || '').trim();
    let ensuredShopCode = isValidShopCode(workspace?.shopCode) ? workspace.shopCode.trim() : '';
    if (
      user?.uid &&
      !staffSession &&
      !previewTier &&
      targetWsId &&
      (isValidShopCode(candidateShopCode) || !ensuredShopCode)
    ) {
      const claimedCode = await ensureWorkspaceShopCode(user, targetWsId, {
        ...(isValidShopCode(candidateShopCode) ? { shopCode: candidateShopCode } : {}),
        shopName: resolvedShopName,
        industry: resolvedInd,
        businessTypes: resolvedBusinessTypes,
      }).catch(() => '');
      if (isValidShopCode(claimedCode)) {
        ensuredShopCode = claimedCode;
      }
    }

    if (
      resolvedInd !== launchContext?.industry ||
      resolvedCustomIndustryName !== (launchContext?.customIndustryName || '') ||
      JSON.stringify(resolvedBusinessTypes) !== JSON.stringify(launchContext?.businessTypes || [])
    ) {
      const nextCtx = {
        ...(launchContext || {}),
        appId: APP_ID,
        industry: resolvedInd,
        customIndustryName: resolvedCustomIndustryName,
        businessTypes: resolvedBusinessTypes,
        guestTrial: !user,
      };
      try {
        localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx));
      } catch {}
      setLaunchContext(nextCtx);
    }

    saveShopBrand(
      {
        ...shopBrand,
        ...(resolvedShopName ? { shopName: resolvedShopName } : {}),
        ...(resolvedOwnerName ? { ownerName: resolvedOwnerName } : {}),
        ...(resolvedShopPhone ? { phone: resolvedShopPhone } : {}),
        ...(salutation ? { salutation } : {}),
      },
      nextScopeKey
    );

    if (mode === 'sample') {
      if (!user || (rawProducts.length === 0 && orders.length === 0 && cashbook.length === 0)) {
        const ds = getDemoDataset(resolvedInd);
        const extraDemo = getExtraDemoCollections(resolvedInd);
        const nextProds = (ds.products || []).map((p) => ({ ...p, displayName: p.displayName || p.name }));
        setRawProducts(ds.products || []);
        setProducts(nextProds);
        setOrders(ds.orders || []);
        setCashbook(ds.cashbook || []);
        setShifts(ds.shifts || []);
        setStockIns(ds.stockIns || []);
        setStaffList(ds.staff || DEMO_STAFF);
        setRosterByWeek({ default: ds.roster || DEMO_ROSTER });
        setAttendance(ds.attendance || DEMO_ATTENDANCE);
        setPartners(extraDemo.partners || []);
        if (!user) {
          writeGuestJson(`fdl_guest_partners_${nextScopeKey}`, extraDemo.partners || []);
        }
        setBookings(extraDemo.bookings || []);
        setProductCategories(extraDemo.productCategories || []);
        setOptionGroups(extraDemo.optionGroups || []);
        setCombos(extraDemo.combos || []);
        setPriceBooks(extraDemo.priceBooks || []);
        setCustomerGroups(extraDemo.customerGroups || DEFAULT_CUSTOMER_GROUPS);
        setCashbookCategories(extraDemo.cashbookCategories || DEFAULT_CASHBOOK_CATEGORIES);
        setLoyaltyConfig(extraDemo.loyaltyConfig || DEFAULT_LOYALTY_CONFIG);
      }
      const samplePatch = {
        onboardingCompleted: true,
        salutation: String(salutation || '').trim(),
        ownerName: resolvedOwnerName,
        openHours: String(openHours || '').trim(),
        onboardingChannels: Array.isArray(channels) ? channels.filter(Boolean) : [],
        demoCleared: false,
        industry: resolvedInd,
        industryId: resolvedInd,
        customIndustryName: resolvedCustomIndustryName,
        businessTypes: resolvedBusinessTypes,
        ...(resolvedShopName ? { shopName: resolvedShopName, name: resolvedShopName } : {}),
        ...(resolvedShopPhone ? { phone: resolvedShopPhone } : {}),
        ...(resolvedSlug ? { shopSlug: resolvedSlug } : {}),
        ...(ensuredShopCode ? { shopCode: ensuredShopCode } : {}),
      };
      setWorkspace((prev) => ({ ...(prev || {}), ...samplePatch }));
      if (!user) {
        writeGuestJson(`fdl_guest_workspace_${nextScopeKey}`, samplePatch);
      } else if (!isDemoMode && targetWsId) {
        await setDoc(
          doc(db, 'webapp_workspaces', targetWsId),
          { ...samplePatch, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
      return;
    }

    const blank = buildBlankWorkspaceState({
      shopName: resolvedShopName,
      industryId: resolvedInd,
      businessTypes: resolvedBusinessTypes,
      salutation,
      province: resolvedProvince,
      channels,
    });
    const blankPatch = {
      ...blank.workspacePatch,
      customIndustryName: resolvedCustomIndustryName,
      ownerName: resolvedOwnerName,
      ...(resolvedShopPhone ? { phone: resolvedShopPhone } : {}),
      openHours: String(openHours || '').trim(),
      ...(resolvedSlug ? { shopSlug: resolvedSlug } : {}),
      ...(ensuredShopCode ? { shopCode: ensuredShopCode } : {}),
    };
    setRawProducts([]);
    setProducts([]);
    setOrders([]);
    setCashbook([]);
    setShifts([]);
    setStockIns([]);
    setPartners([]);
    setStaffList([]);
    setRosterByWeek({});
    setAttendance([]);
    setBookings([]);
    setKitchenTickets([]);
    setProductCategories([]);
    setOptionGroups([]);
    setCombos([]);
    setPriceBooks([]);
    setWorkspace((prev) => ({ ...(prev || {}), ...blankPatch }));
    if (!user) {
      writeGuestJson(`fdl_guest_workspace_${nextScopeKey}`, blankPatch);
    } else if (!isDemoMode && targetWsId) {
      await clearWorkspaceDemoData(targetWsId);
      await setDoc(
        doc(db, 'webapp_workspaces', targetWsId),
        { ...blankPatch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  };

  const isPublicBookingMode = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('booking') === '1' && (params.get('s') || params.get('shop'))) {
          return true;
        }
      } catch {}
    }
    return Boolean(launchContext?.bookingMode && (shopCode || shopSlug));
  }, [launchContext?.bookingMode, shopCode, shopSlug]);

  const feedbackOrderId = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        return String(params.get('o') || params.get('order') || '').trim();
      } catch {}
    }
    return '';
  }, []);

  const isPublicFeedbackMode = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('feedback') === '1' && (params.get('s') || params.get('shop'))) {
          return true;
        }
      } catch {}
    }
    return Boolean(launchContext?.feedbackMode && (shopCode || shopSlug));
  }, [launchContext?.feedbackMode, shopCode, shopSlug]);

  const isGuestTrial = !isPublicBookingMode && !isPublicFeedbackMode && !user && Boolean(launchContext?.guestTrial || (launchContext?.industry && !launchContext?.shopLogin));
  const isShellBootLoading =
    !isPublicBookingMode &&
    !isPublicFeedbackMode &&
    (user === undefined ||
      Boolean(
        user &&
          !previewTier &&
          !inviteMismatch &&
          !(blockedInfo && !previewTier) &&
          (!wsId || (!isDemoMode && (!syncedFlags.workspace || !workspaceServerReady)))
      ));
  const isWorkspaceShellActive =
    !isPublicBookingMode &&
    !isPublicFeedbackMode &&
    !isShellBootLoading &&
    (Boolean(user) || isGuestTrial) &&
    !inviteMismatch &&
    !(blockedInfo && !previewTier);

  const effectiveSecurityConfig = workspace?.securityConfig || securityConfig;
  const managerPasscodeHash = String(effectiveSecurityConfig?.managerPasscodeHash || '').trim().toLowerCase();
  const isPosLocked = Boolean(posLockMode && managerPasscodeHash && !posUnlocked);
  const posLockIdleMinutes = normalizePosLockIdleMinutes(effectiveSecurityConfig?.posLockIdleMinutes, 15);

  useEffect(() => {
    const scope = wsId || readCachedLastWsId() || 'demo';
    const nextLocked = Boolean(
      managerPasscodeHash && effectiveSecurityConfig?.posLockEnabled === true
    );
    setPosLockMode(nextLocked);
    setPosLockModeStorage(scope, nextLocked);
    if (!nextLocked) {
      setPosUnlocked(false);
      setPasscodeModalOpen(false);
    }
  }, [wsId, managerPasscodeHash, effectiveSecurityConfig?.posLockEnabled]);

  useEffect(() => {
    processedAutoPrintIdsRef.current.clear();
  }, [wsId]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPosLockChanged = (ev) => {
      const activeScope = wsId || readCachedLastWsId() || 'demo';
      if (ev?.detail?.wsId && activeScope && ev.detail.wsId !== activeScope) return;
      if (typeof ev?.detail?.enabled === 'boolean') {
        setPosLockMode(Boolean(ev.detail.enabled && managerPasscodeHash));
        if (!ev.detail.enabled) setPosUnlocked(false);
      } else {
        setPosLockMode(Boolean(managerPasscodeHash && effectiveSecurityConfig?.posLockEnabled === true));
      }
    };
    window.addEventListener('fdl:pos-lock-changed', onPosLockChanged);
    return () => window.removeEventListener('fdl:pos-lock-changed', onPosLockChanged);
  }, [wsId, managerPasscodeHash, effectiveSecurityConfig?.posLockEnabled]);

  const postLoginRedirectedRef = useRef('');
  useEffect(() => {
    if (!user?.uid || isDemoMode || !wsId || !syncedFlags.workspace) {
      if (!user?.uid) {
        postLoginRedirectedRef.current = '';
      }
      return;
    }
    const hydrationKey = `${user.uid}:${wsId}`;
    if (postLoginRedirectedRef.current === hydrationKey) return;
    postLoginRedirectedRef.current = hydrationKey;

    let portalTarget = '';
    try {
      portalTarget = sessionStorage.getItem('fdl_post_login_portal') || '';
      if (portalTarget) {
        sessionStorage.removeItem('fdl_post_login_portal');
      }
    } catch {}
    if (roleMode === 'kitchen') {
      setTab('kitchen');
      return;
    }
    if (roleMode === 'staff') {
      setTab('pos');
      return;
    }
    const urlModePos =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('mode') === 'pos';
    const lockEnabled = Boolean(
      managerPasscodeHash && effectiveSecurityConfig?.posLockEnabled === true
    );
    if (portalTarget === 'pos' || urlModePos || lockEnabled) {
      setTab('pos');
      if (lockEnabled) {
        setPosLockMode(true);
        setPosUnlocked(false);
      }
    } else {
      setTab('dashboard');
    }
  }, [user, isDemoMode, wsId, syncedFlags.workspace, roleMode, managerPasscodeHash, effectiveSecurityConfig?.posLockEnabled]);

  useEffect(() => {
    if (!isWorkspaceShellActive) return;
    if (isPosLocked && tab !== 'pos' && tab !== 'kitchen' && tab !== 'account') {
      setTab('pos');
    }
  }, [isWorkspaceShellActive, isPosLocked, tab]);

  const prevTabForLockRef = useRef(tab);
  useEffect(() => {
    const prevTab = prevTabForLockRef.current;
    prevTabForLockRef.current = tab;
    if (prevTab !== 'pos' && tab === 'pos' && posLockMode) {
      setPosUnlocked(false);
    }
  }, [tab, posLockMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!isWorkspaceShellActive || !posLockMode || !managerPasscodeHash || !posUnlocked || tab === 'pos') {
      return undefined;
    }
    if (posLockIdleMinutes <= 0) return undefined;
    const timeoutMs = posLockIdleMinutes * 60 * 1000;
    let timerId = null;

    const triggerAutoRelock = () => {
      setPosUnlocked(false);
      setTab('pos');
      showGlobalToast('Đã tự động khóa lại quầy POS do không thao tác.', 'info');
    };

    const resetTimer = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(triggerAutoRelock, timeoutMs);
    };

    resetTimer();
    const events = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [isWorkspaceShellActive, posLockMode, managerPasscodeHash, posUnlocked, tab, posLockIdleMinutes]);

  useEffect(() => {
    if (!user?.uid || isDemoMode || !wsId || !syncedFlags.workspace) return;
    if (roleMode !== 'owner' || staffSession) return;
    if (workspace?.ownerUid && workspace.ownerUid !== user.uid) return;
    if (user.emailVerified !== true) return;
    const emailLower = String(user.email || '').trim().toLowerCase();
    if (!emailLower || !emailLower.includes('@') || /@phone\.filedilam\.vn$/i.test(emailLower)) return;
    const curProfile = workspace?.ownerProfile || {};
    const alreadySynced =
      curProfile.linkedEmailVerified === true &&
      String(curProfile.linkedEmailVerifiedFor || '').trim().toLowerCase() === emailLower &&
      String(curProfile.linkedEmail || '').trim().toLowerCase() === emailLower;
    if (alreadySynced) return;
    const syncKey = `${wsId}::${emailLower}`;
    if (syncedOwnerVerifiedEmailRef.current === syncKey) return;
    syncedOwnerVerifiedEmailRef.current = syncKey;
    const nextOwnerProfile = {
      ...curProfile,
      linkedEmail: emailLower,
      linkedEmailVerified: true,
      linkedEmailVerifiedFor: emailLower,
    };
    setWorkspace((prev) => ({
      ...(prev || {}),
      ownerProfile: nextOwnerProfile,
    }));
    setDoc(
      doc(db, 'webapp_workspaces', wsId),
      {
        ownerProfile: nextOwnerProfile,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
  }, [
    user?.uid,
    user?.email,
    user?.emailVerified,
    isDemoMode,
    wsId,
    syncedFlags.workspace,
    roleMode,
    staffSession,
    workspace?.ownerUid,
    workspace?.ownerProfile,
  ]);

  const sessionMountMsRef = useRef(Date.now());

  useEffect(() => {
    if (!isWorkspaceShellActive || showOnboarding) return;
    if (workspace?.foodAppSettings?.autoPrintLabels !== true) return;
    const pendingOrders = (orders || []).filter((o) => {
      if (!o || !o.id || o.foodAppAutoPrintPending !== true) return false;
      if (processedAutoPrintIdsRef.current.has(o.id)) return false;
      const items = Array.isArray(o.items) ? o.items : [];
      if (items.length === 0) return false;
      const createdMs = Number(o.createdAtMs || (o.createdAt ? Date.parse(o.createdAt) : 0)) || 0;
      // Chỉ tự động bật popup in khi đơn vừa mới phát sinh trong phiên làm việc hiện tại
      return createdMs >= sessionMountMsRef.current - 15000;
    });
    if (pendingOrders.length === 0) return;
    const targetOrder = pendingOrders[0];
    const pendingIds = new Set(pendingOrders.map((o) => o.id));
    pendingOrders.forEach((o) => processedAutoPrintIdsRef.current.add(o.id));
    setOrders((prev) =>
      prev.map((o) => (o && pendingIds.has(o.id) ? { ...o, foodAppAutoPrintPending: false } : o))
    );
    pendingOrders.forEach((o) => {
      saveWorkspaceSubdoc(
        wsId || brandScopeKey,
        'orders',
        {
          id: o.id,
          foodAppAutoPrintPending: false,
          ...(o.createdAt ? { createdAt: o.createdAt } : {}),
        },
        { isDemoMode: !user || isDemoMode || !wsId }
      ).catch(() => {});
    });
    setReprintOrder({ ...targetOrder, foodAppAutoPrintPending: false });
    setReprintDocType('label');
  }, [
    orders,
    workspace?.foodAppSettings?.autoPrintLabels,
    isWorkspaceShellActive,
    showOnboarding,
    wsId,
    brandScopeKey,
    user,
    isDemoMode,
  ]);

  useEffect(() => {
    let active = true;
    const uid = user?.uid || '';
    if (!uid) {
      setTelemetryWeeklyDoneWeek('');
      setTelemetryTourSeen(false);
      setTelemetryWeeklyLoaded(true);
      return () => {
        active = false;
      };
    }
    setTelemetryWeeklyLoaded(false);
    setTelemetryWeeklyDoneWeek('');
    setTelemetryTourSeen(false);
    fetchUserTelemetryFlags(uid)
      .then((flags) => {
        if (!active) return;
        setTelemetryWeeklyDoneWeek(String(flags?.weeklyFeedbackDoneWeek || '').trim());
        const tourSeen = Boolean(flags?.spotlightTourSeen);
        setTelemetryTourSeen(tourSeen);
        if (tourSeen) {
          markTourSeen('__auto__', `uid_${uid}`);
        }
      })
      .catch(() => {
        if (!active) return;
        setTelemetryWeeklyDoneWeek('');
        setTelemetryTourSeen(false);
      })
      .finally(() => {
        if (active) setTelemetryWeeklyLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const isWorkspaceHydrated =
    isDemoMode || Boolean(wsId && syncedFlags.workspace && syncedFlags.products && syncedFlags.orders && syncedFlags.cashbook);
  const autoWelcomeShownRef = useRef('');
  useEffect(() => {
    if (!isWorkspaceShellActive || showOnboarding || !isWorkspaceHydrated) return undefined;
    if (user?.uid && !telemetryWeeklyLoaded) return undefined;
    const initialTourCtx = tab === 'pos' ? 'pos' : 'welcome';
    if (autoWelcomeShownRef.current === accountTourScopeKey) return undefined;
    if (
      telemetryTourSeen ||
      hasSeenTour('__auto__', accountTourScopeKey) ||
      hasSeenTour('welcome', accountTourScopeKey) ||
      hasSeenTour('pos', accountTourScopeKey)
    ) {
      return undefined;
    }
    const t = setTimeout(() => {
      autoWelcomeShownRef.current = accountTourScopeKey;
      markTourSeen('__auto__', accountTourScopeKey);
      markTourSeen(initialTourCtx, accountTourScopeKey);
      if (user?.uid) {
        setTelemetryTourSeen(true);
        markSpotlightTourSeenTelemetry(user.uid);
      }
      setTourContext(initialTourCtx);
      setTourAllowDismiss(true);
      setTourOpen(true);
    }, 450);
    return () => clearTimeout(t);
  }, [
    isWorkspaceShellActive,
    showOnboarding,
    isWorkspaceHydrated,
    user?.uid,
    telemetryWeeklyLoaded,
    telemetryTourSeen,
    accountTourScopeKey,
    tab,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const canToggleAssistant =
      isWorkspaceShellActive &&
      !showOnboarding &&
      (!user || isWorkspaceHydrated || isDemoMode);
    if (!canToggleAssistant) return undefined;
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/' && !e.altKey) {
        e.preventDefault();
        setAssistantOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isWorkspaceShellActive, showOnboarding, user, isWorkspaceHydrated, isDemoMode]);

  const currentWeekInfo = useMemo(() => resolveWeekIsoInfo(), []);
  useEffect(() => {
    if (!isWorkspaceShellActive || showOnboarding || !isWorkspaceHydrated) return undefined;
    if (!syncedFlags.workspace && !isDemoMode) return undefined;
    if (tourOpen || whatsNewOpen || staffSession || !user?.uid || !telemetryWeeklyLoaded) return undefined;
    if (
      !telemetryTourSeen &&
      !hasSeenTour('__auto__', accountTourScopeKey) &&
      !hasSeenTour('welcome', accountTourScopeKey) &&
      !hasSeenTour('pos', accountTourScopeKey)
    ) {
      return undefined;
    }
    const weekKey = currentWeekInfo.weekKey;
    const localWeekStatus = readWeeklyFeedbackLocalStatus(user.uid, weekKey);
    const fbDoneKey = `fdl_weekly_fb_${weekKey}_${user.uid}`;
    const fbDeferKey = `fdl_weekly_fb_defer_${weekKey}_${user.uid}`;
    if (localWeekStatus) return undefined;
    try {
      if (localStorage.getItem(fbDoneKey)) {
        writeWeeklyFeedbackLocalStatus(user.uid, weekKey, String(localStorage.getItem(fbDoneKey)));
        return undefined;
      }
    } catch {}
    try {
      if (sessionStorage.getItem(fbDeferKey)) return undefined;
    } catch {}
    if (workspace?.weeklyFeedbackDoneWeeks?.[weekKey]) {
      writeWeeklyFeedbackLocalStatus(user.uid, weekKey, String(workspace.weeklyFeedbackDoneWeeks[weekKey]));
      try {
        localStorage.setItem(fbDoneKey, String(workspace.weeklyFeedbackDoneWeeks[weekKey]));
      } catch {}
      return undefined;
    }
    if (telemetryWeeklyDoneWeek === weekKey) {
      writeWeeklyFeedbackLocalStatus(user.uid, weekKey, 'submitted');
      try {
        localStorage.setItem(fbDoneKey, '1');
      } catch {}
      return undefined;
    }
    const queueKey = `${user.uid}::${weekKey}`;
    if (weeklyFeedbackAutoShownRef.current === queueKey) return undefined;
    const t = setTimeout(() => {
      weeklyFeedbackAutoShownRef.current = queueKey;
      setWeeklyFeedbackOpen(true);
    }, 650);
    return () => clearTimeout(t);
  }, [
    isWorkspaceShellActive,
    showOnboarding,
    isWorkspaceHydrated,
    syncedFlags.workspace,
    isDemoMode,
    tourOpen,
    whatsNewOpen,
    staffSession,
    user?.uid,
    telemetryWeeklyLoaded,
    telemetryWeeklyDoneWeek,
    workspace?.weeklyFeedbackDoneWeeks,
    tab,
    brandScopeKey,
    currentWeekInfo.weekKey,
  ]);

  const lockWeeklyFeedbackState = (uid, weekKey, weeklyStatus) => {
    weeklyFeedbackAutoShownRef.current = `${uid}::${weekKey}`;
    setWeeklyFeedbackOpen(false);
    setTelemetryWeeklyDoneWeek(weekKey);
    writeWeeklyFeedbackLocalStatus(uid, weekKey, weeklyStatus);
    try {
      localStorage.setItem(`fdl_weekly_fb_${weekKey}_${uid}`, weeklyStatus);
      sessionStorage.setItem(`fdl_weekly_fb_defer_${weekKey}_${uid}`, '1');
    } catch {}
    setWorkspace((prev) => ({
      ...(prev || {}),
      weeklyFeedbackDoneWeeks: {
        ...(prev?.weeklyFeedbackDoneWeeks || {}),
        [weekKey]: weeklyStatus,
      },
    }));
  };

  const handleSubmitWeeklyFeedback = async ({ sentiment, reasons = [], note = '', dismissed = false }) => {
    const weekKey = currentWeekInfo.weekKey;
    if (!user?.uid || weeklyFeedbackSubmitting) {
      setWeeklyFeedbackOpen(false);
      return;
    }
    const weeklyStatus = dismissed ? 'skipped' : 'submitted';
    lockWeeklyFeedbackState(user.uid, weekKey, weeklyStatus);
    setWeeklyFeedbackSubmitting(true);
    try {
      await submitWeeklyFeedback(user, {
        weekKey,
        weekLabel: currentWeekInfo.weekLabel,
        sentiment,
        reasons,
        note,
        dismissed,
        roleMode,
        wsId: wsId || '',
        shopName: resolvedShopName || shopBrand?.shopName || workspace?.shopName || '',
        shopCode: workspace?.shopCode || '',
        memberCode: staffSession?.staffCode || workspace?.ownerCode || '',
        industryId: industryId || 'core',
      });
      if (!dismissed) {
        showGlobalToast(`Cảm ơn bạn đã gửi đánh giá ${currentWeekInfo.weekLabel}!`);
      }
    } catch (err) {
      if (!dismissed) {
        const errRec =
          err?.errorRecord ||
          captureSessionError({
            category: err?.isTimeout ? 'timeout' : 'firestore',
            error: err,
            tab: tab || 'app',
            action: 'handleSubmitWeeklyFeedback',
          });
        showGlobalToast(
          translateAppError(err, 'Chưa gửi được đánh giá. Vui lòng thử lại sau.'),
          'error',
          { errorRecord: errRec }
        );
      }
    } finally {
      setWeeklyFeedbackSubmitting(false);
    }
  };

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const rootEl = document.documentElement;
    const bodyEl = document.body;
    if (isWorkspaceShellActive) {
      rootEl.classList.add('fdl-app-locked');
      bodyEl.classList.add('fdl-app-locked');
    } else {
      rootEl.classList.remove('fdl-app-locked');
      bodyEl.classList.remove('fdl-app-locked');
    }
    return () => {
      rootEl.classList.remove('fdl-app-locked');
      bodyEl.classList.remove('fdl-app-locked');
    };
  }, [isWorkspaceShellActive]);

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

  const handleInstallPwa = async () => {
    const deferredPrompt =
      typeof window !== 'undefined' ? window.__fdlDeferredPwaPrompt : null;
    if (deferredPrompt && typeof deferredPrompt.prompt === 'function') {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice?.catch(() => null);
        if (choice?.outcome === 'accepted') {
          window.__fdlDeferredPwaPrompt = null;
          showGlobalToast('Đã cài đặt App File Đi Làm lên thiết bị của bạn!', 'success');
          return;
        }
      } catch {}
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const msg = isIos
      ? 'Cài App File Đi Làm trên iPhone/iPad: bấm biểu tượng Chia sẻ (Share) ở thanh dưới Safari, rồi chọn "Thêm vào MH chính".'
      : 'Cài App File Đi Làm trên máy tính/Android: bấm biểu tượng Cài đặt ở thanh địa chỉ Chrome/Edge hoặc Menu trình duyệt, chọn Cài đặt ứng dụng.';
    showGlobalToast(msg, 'info', { durationMs: 7000 });
  };
  const handleInstallPwaRef = useRef(handleInstallPwa);
  handleInstallPwaRef.current = handleInstallPwa;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onBeforeInstallPrompt = (e) => {
      e.preventDefault();
      window.__fdlDeferredPwaPrompt = e;
    };
    const triggerInstall = () => handleInstallPwaRef.current?.();
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.__fdlTriggerPwaInstall = triggerInstall;
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      if (window.__fdlTriggerPwaInstall === triggerInstall) {
        delete window.__fdlTriggerPwaInstall;
      }
    };
  }, []);

  const locationList = Array.isArray(masterCatalogs?.warehouses)
    ? masterCatalogs.warehouses.filter(
        (w) => w && w.active !== false && w.status !== 'cancelled' && !w.deletedAt && !w.deletedAtMs
      )
    : [];
  const branchesCount = Math.max(1, locationList.filter((w) => getLocationKind(w) === 'branch').length);
  const warehousesCount = Math.max(1, locationList.filter((w) => getLocationKind(w) === 'warehouse').length);
  const activeProductsCount = (products || []).filter((p) => p && !isSoftDeletedRecord(p)).length;
  const activeStaffCount = (staffList || []).filter((e) => e && e.loginEnabled && e.status !== 'inactive' && !isSoftDeletedRecord(e)).length;
  const freshDeviceSessions = filterFreshSessions(
    (activeSessions || []).filter((s) => s && isSessionFresh(s, Date.now())),
    Date.now()
  );
  const uniqueFreshDeviceIds = new Set(
    freshDeviceSessions.map((s) => s.deviceId || s.id).filter(Boolean)
  );
  const rawActiveDevicesCount = Math.max(
    1,
    uniqueFreshDeviceIds.size || freshDeviceSessions.length || 1
  );
  const activeDevicesCount = rawActiveDevicesCount;
  const proActionsCount = Number(usage?.proActionsCount || 0);
  const quotaSummary = useMemo(() => {
    const meters = buildUsageMeters({
      limits,
      productsCount: activeProductsCount,
      monthlyOrdersCount: usage?.ordersCount || 0,
      staffCount: activeStaffCount,
      devicesCount: activeDevicesCount,
      branchesCount,
      warehousesCount,
      proActionsCount,
      entitlement: activeEntitlement || appEntitlement,
    });
    const prodMeter = meters.find((m) => m.key === 'products');
    const ordMeter = meters.find((m) => m.key === 'orders');
    const formatMeterRatio = (m) =>
      !m
        ? '0'
        : m.max === -1
        ? m.used.toLocaleString('vi-VN')
        : `${m.used.toLocaleString('vi-VN')} / ${m.max.toLocaleString('vi-VN')}`;
    const items = [
      prodMeter && {
        key: 'products',
        label: 'Sản phẩm & nguyên liệu',
        ratioText: formatMeterRatio(prodMeter),
        pct: prodMeter.pct,
        isWarning: prodMeter.isWarning,
        isExhausted: prodMeter.isExhausted,
      },
      ordMeter && {
        key: 'orders',
        label: 'Đơn bán trong tháng',
        ratioText: formatMeterRatio(ordMeter),
        pct: ordMeter.pct,
        isWarning: ordMeter.isWarning,
        isExhausted: ordMeter.isExhausted,
      },
    ].filter(Boolean);

    const coreMeters = meters.filter(
      (m) => ['products', 'orders', 'staff', 'exports'].includes(m.key) && m.max > 0
    );
    const topMeter = [...coreMeters].sort((a, b) => (b.pct || 0) - (a.pct || 0))[0] || meters[0];
    if (!topMeter) {
      return {
        label: 'Hạn mức gói',
        ratioText: '',
        pct: 0,
        isWarning: false,
        isExhausted: false,
        items,
      };
    }
    const isUnlimited = topMeter.max === -1;
    return {
      label: isUnlimited ? `${topMeter.label} (Không giới hạn)` : `Hạn mức • ${topMeter.label}`,
      ratioText: isUnlimited
        ? topMeter.used.toLocaleString('vi-VN')
        : `${topMeter.used.toLocaleString('vi-VN')} / ${topMeter.max.toLocaleString('vi-VN')}`,
      pct: topMeter.pct,
      isWarning: topMeter.isWarning,
      isExhausted: topMeter.isExhausted,
      items,
    };
  }, [
    limits,
    activeProductsCount,
    usage?.ordersCount,
    activeStaffCount,
    activeDevicesCount,
    branchesCount,
    warehousesCount,
    proActionsCount,
    activeEntitlement,
    appEntitlement,
  ]);

  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);
  const topQuotaBanner = useMemo(() => {
    if (quotaBannerDismissed || trialState.phase === 'trial_early') return null;
    const isTrialWarning = trialState.phase === 'trial_warning';
    const targetLimits = isTrialWarning || trialState.phase === 'free' ? PLAN_LIMITS.free : limits;
    const meters = buildUsageMeters({
      limits: targetLimits,
      productsCount: activeProductsCount,
      monthlyOrdersCount: usage?.ordersCount || 0,
      staffCount: activeStaffCount,
      devicesCount: activeDevicesCount,
      branchesCount,
      warehousesCount,
      proActionsCount,
      entitlement: isTrialWarning || trialState.phase === 'free' ? null : activeEntitlement || appEntitlement,
    });
    const coreKeys = new Set(['products', 'orders']);
    const flagged = meters
      .filter((m) => coreKeys.has(m.key) && m.max > 0 && (m.used / m.max >= 0.8 || m.isWarning || m.isExhausted))
      .sort((a, b) => b.pct - a.pct);
    if (!isTrialWarning && flagged.length === 0) return null;
    const top = flagged[0] || null;
    const shortLabelMap = {
      products: 'Sản phẩm & nguyên liệu',
      orders: 'Đơn bán trong tháng',
    };
    const shortName = top ? shortLabelMap[top.key] || top.label : '';
    const ratioStr = top ? `${top.used.toLocaleString('vi-VN')}/${top.max.toLocaleString('vi-VN')}` : '';
    const text = isTrialWarning
      ? top
        ? `Dùng thử còn ${trialState.daysLeft} ngày • ${shortName} đang dùng ${ratioStr} (sau ngày 7 áp dụng gói Miễn phí 0đ)`
        : `Dùng thử còn ${trialState.daysLeft} ngày (sau ngày 7 áp dụng gói Miễn phí 0đ)`
      : `${top.isExhausted ? 'Đã đạt giới hạn' : 'Sắp đạt giới hạn'} ${shortName.toLowerCase()} (${ratioStr}) trên gói hiện tại`;
    return { text };
  }, [
    quotaBannerDismissed,
    trialState.phase,
    trialState.daysLeft,
    limits,
    activeProductsCount,
    usage?.ordersCount,
    activeStaffCount,
    activeDevicesCount,
    branchesCount,
    warehousesCount,
    proActionsCount,
    activeEntitlement,
    appEntitlement,
  ]);

  if (isPublicBookingMode) {
    return (
      <PublicBookingView
        shopCode={shopCode}
        shopSlug={shopSlug}
        onBackToHome={() => {
          if (typeof window !== 'undefined') {
            window.location.assign('/?view=home');
          }
        }}
      />
    );
  }

  if (isPublicFeedbackMode) {
    return (
      <PublicFeedbackView
        shopCode={shopCode || shopSlug}
        orderId={feedbackOrderId}
        onBackToHome={() => {
          if (typeof window !== 'undefined') {
            window.location.assign('/?view=home');
          }
        }}
      />
    );
  }

  if (isShellBootLoading) {
    if (tab === 'kitchen' || roleMode === 'kitchen') {
      return (
        <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-white" aria-busy="true" aria-label="Đang tải cổng Bếp / Bar">
          <div className="h-12 px-4 border-b border-slate-200 bg-white flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-slate-200 animate-pulse" />
              <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-24 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-8 w-24 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          </div>
          <div className="flex-1 min-h-0 p-4 grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/50">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="h-5 w-32 rounded bg-slate-200 animate-pulse" />
              <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="h-5 w-32 rounded bg-slate-200 animate-pulse" />
              <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="h-5 w-32 rounded bg-slate-200 animate-pulse" />
              <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          </div>
        </div>
      );
    }

    if (tab === 'pos') {
      return (
        <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-white" aria-busy="true" aria-label="Đang tải Quầy Thu tiền POS">
          <div className="h-11 px-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-56 sm:w-72 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-8 w-24 rounded-lg bg-slate-200/80 animate-pulse" />
              <div className="h-8 w-20 rounded-lg bg-slate-100 animate-pulse" />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="hidden sm:block h-8 w-24 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-8 w-20 rounded-lg bg-slate-200/80 animate-pulse" />
              <div className="h-8 w-20 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          </div>
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            <div className="flex-1 min-w-0 flex flex-col border-r border-slate-200 bg-white">
              <div className="flex-1 p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 content-start">
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
              </div>
              <div className="h-10 px-3 border-t border-slate-200 flex items-center justify-between">
                <div className="h-4 w-44 rounded bg-slate-100 animate-pulse" />
                <div className="h-4 w-28 rounded bg-slate-200 animate-pulse" />
              </div>
            </div>
            <div className="w-full lg:w-[390px] xl:w-[420px] flex-shrink-0 flex flex-col justify-between p-3 bg-white">
              <div className="space-y-3">
                <div className="h-9 rounded-lg bg-slate-100 animate-pulse" />
                <div className="h-28 rounded-lg bg-slate-100 animate-pulse" />
                <div className="h-16 rounded-lg bg-slate-100 animate-pulse" />
              </div>
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
                <div className="h-5 w-full rounded bg-slate-200 animate-pulse" />
                <div className="h-11 w-full rounded-xl bg-slate-200 animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-white" aria-busy="true" aria-label="Đang tải không gian quản lý">
        <div className="h-12 px-4 border-b border-slate-200 bg-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-md bg-slate-200 animate-pulse" />
            <div className="h-3.5 w-40 rounded bg-slate-200 animate-pulse" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-24 rounded-md bg-slate-100 animate-pulse" />
            <div className="h-8 w-20 rounded-md bg-slate-100 animate-pulse" />
            <div className="h-8 w-28 rounded-md bg-slate-100 animate-pulse" />
          </div>
        </div>
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div
            className={`hidden lg:flex ${
              sidebarCollapsed ? 'w-14' : 'w-56'
            } flex-shrink-0 border-r border-slate-200 bg-white p-2.5 flex-col gap-2`}
          >
            <div className="h-8 rounded-md bg-slate-200/80 animate-pulse" />
            <div className="h-8 rounded-md bg-slate-100 animate-pulse" />
            <div className="h-8 rounded-md bg-slate-100 animate-pulse" />
            <div className="h-8 rounded-md bg-slate-100 animate-pulse" />
            <div className="h-8 rounded-md bg-slate-100 animate-pulse" />
            <div className="mt-auto h-9 rounded-md bg-slate-100 animate-pulse" />
          </div>
          <div className="flex-1 p-2.5 sm:p-3 bg-white overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_250px] xl:grid-cols-[minmax(0,1fr)_265px] gap-3 items-stretch animate-pulse">
              <div className="min-w-0 flex flex-col gap-3">
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="px-3.5 py-2.5 lg:min-h-[86px] flex flex-col justify-center space-y-2">
                        <div className="h-3 w-24 rounded bg-slate-100" />
                        <div className="h-5 w-28 rounded bg-slate-200/70" />
                        <div className="h-2.5 w-32 rounded bg-slate-100" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="px-3.5 py-2.5 lg:min-h-[86px] flex flex-col justify-center space-y-2">
                        <div className="h-3 w-24 rounded bg-slate-100" />
                        <div className="h-5 w-24 rounded bg-slate-200/70" />
                        <div className="h-2.5 w-28 rounded bg-slate-100" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="h-4 w-44 rounded bg-slate-100" />
                  <div className="h-72 rounded-lg bg-slate-50/70" />
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  <div className="h-64 rounded-xl border border-slate-200 bg-white p-4" />
                  <div className="h-64 rounded-xl border border-slate-200 bg-white p-4" />
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <div className="min-h-[86px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-col justify-center gap-2">
                  <div className="h-3 w-40 rounded bg-slate-100" />
                  <div className="h-8 w-full rounded bg-slate-100" />
                </div>
                <div className="h-48 rounded-xl border border-slate-200 bg-white p-3.5" />
                <div className="flex-1 min-h-[260px] rounded-xl border border-slate-200 bg-white p-3.5" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isLocalHostDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (resetOobCode || (!user && !isGuestTrial)) {
    const authNoticeMsg = staffAccessDeniedMsg || sessionRevokedMsg;
    return (
      <>
        <LoginPage
          shopCode={shopCode}
          shopSlug={shopSlug}
          initialResetOobCode={resetOobCode}
          onClearResetOobCode={() => setResetOobCode('')}
          onBackToHome={handleBackToPortal}
          onSelectPostLoginTab={(nextTab) => {
            if (!nextTab) return;
            const cachedScope = wsId || readCachedLastWsId() || 'demo';
            if (getPosLockModeStorage(cachedScope) && nextTab !== 'pos') {
              setTab('pos');
              return;
            }
            setTab(nextTab);
          }}
          onEnterGuestTrial={() => {
            setShopCode('');
            setShopSlug('');
            const nextCtx = {
              appId: APP_ID,
              industry: launchContext?.industry || 'retail_fnb',
              guestTrial: true,
              shopLogin: false,
              shopCode: '',
              shopSlug: '',
            };
            try {
              localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx));
              if (localStorage.getItem('fdl_needs_onboarding') === '1') {
                setShowOnboarding(true);
              }
            } catch {}
            setLaunchContext(nextCtx);
          }}
        />
        {authNoticeMsg && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-600">
                  Thông báo truy cập
                </div>
                <h3 className="text-sm font-bold text-slate-900">Không thể tiếp tục phiên làm việc</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{authNoticeMsg}</p>
              </div>
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setStaffAccessDeniedMsg('');
                    setSessionRevokedMsg('');
                  }}
                  className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  Đã hiểu
                </button>
              </div>
            </div>
          </div>
        )}
        {isLocalHostDev && <Agentation />}
      </>
    );
  }

  if (inviteMismatch) {
    return (
      <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full border border-slate-200 rounded-xl p-6 bg-white space-y-3">
          <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto font-bold text-base">!</div>
          <h2 className="text-base font-bold text-slate-900">Tài khoản chưa được cấp quyền vào shop này</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Gmail <strong className="text-slate-900">{formatUserIdentity(inviteMismatch.email)}</strong> chưa có trong danh sách nhân viên của shop này. Vui lòng nhờ Chủ shop thêm Gmail của bạn tại mục <strong>Nhân viên &amp; Bảo mật</strong>, hoặc mở dùng thử cửa hàng mới của riêng bạn.
          </p>
          <div className="pt-2 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                try { sessionStorage.removeItem('fdl_target_shop_ws'); } catch {}
                window.location.href = '/';
              }}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
            >
              Mở không gian dùng thử riêng
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="h-9 px-4 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Đổi Gmail khác
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (blockedInfo && !previewTier) {
    return (
      <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full border border-slate-200 rounded-2xl p-6 bg-white">
          <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3 font-bold text-lg">!</div>
          <h2 className="text-lg font-bold text-slate-900">Tài khoản đang tạm khóa</h2>
          <p className="text-sm text-slate-600 mt-2">{blockedInfo.reason}</p>
          <p className="text-xs text-slate-500 mt-3">
            Vui lòng liên hệ hỗ trợ File Đi Làm qua Zalo/Hotline <strong className="text-slate-800">0938.134.576</strong>.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="mt-5 h-9 px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }



  const persistGuestList = (collectionKey, nextList) => {
    if (user) return;
    writeGuestJson(`fdl_guest_${collectionKey}_${brandScopeKey}`, nextList);
  };

  const handleLocalProductAdd = (newProd) => {
    if (!newProd || !newProd.id) return;
    const withDisplay = { ...newProd, displayName: newProd.displayName || newProd.name };
    setRawProducts((prev) => {
      const next = [withDisplay, ...prev.filter((p) => p.id !== withDisplay.id)];
      persistGuestList('products', next);
      return next;
    });
    setProducts((prev) => [withDisplay, ...prev.filter((p) => p.id !== withDisplay.id)]);
  };

  const handleLocalProductPatch = (prodId, patch) => {
    setRawProducts((prev) => {
      const next = prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p));
      persistGuestList('products', next);
      return next;
    });
    setProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
  };

  const handleLocalProductsBatchPatch = (updatedList) => {
    const arr = Array.isArray(updatedList) ? updatedList.filter((p) => p && p.id) : [];
    if (arr.length === 0) return;
    const byId = new Map(arr.map((p) => [p.id, p]));
    setRawProducts((prev) => {
      const next = prev.map((p) => (byId.has(p.id) ? { ...p, ...byId.get(p.id) } : p));
      persistGuestList('products', next);
      return next;
    });
    setProducts((prev) =>
      prev.map((p) =>
        byId.has(p.id)
          ? {
              ...p,
              ...byId.get(p.id),
              displayName: byId.get(p.id).displayName || byId.get(p.id).name || p.displayName,
            }
          : p
      )
    );
  };

  const handleLocalProductDelete = (prodId) => {
    if (!prodId) return;
    const nowMs = Date.now();
    setRawProducts((prev) => {
      const next = prev.map((p) =>
        p && p.id === prodId
          ? { ...p, active: false, status: 'cancelled', deletedAtMs: nowMs }
          : p
      );
      persistGuestList('products', next);
      return next;
    });
    setProducts((prev) =>
      prev.map((p) =>
        p && p.id === prodId
          ? { ...p, active: false, status: 'cancelled', deletedAtMs: nowMs }
          : p
      )
    );
  };

  const handleLocalCashbookAdd = (entry) => {
    if (!entry) return;
    setCashbook((prev) => {
      const next = [entry, ...prev.filter((c) => c.id !== entry.id)];
      persistGuestList('cashbook', next);
      return next;
    });
  };

  const handleLocalCashbookDelete = (id) => {
    if (!id) return;
    const nowMs = Date.now();
    setCashbook((prev) => {
      const next = prev.map((c) =>
        c && c.id === id
          ? { ...c, active: false, status: 'cancelled', includeInPnl: false, deletedAtMs: nowMs }
          : c
      );
      persistGuestList('cashbook', next);
      return next;
    });
  };

  const handleLocalPartnerSync = (rec) => {
    if (!rec || !rec.id) return;
    setPartners((prev) => {
      const exists = prev.some((p) => p.id === rec.id);
      const next = exists
        ? prev.map((p) => (p.id === rec.id ? { ...p, ...rec } : p))
        : [rec, ...prev];
      writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, next);
      return next;
    });
  };

  const handleLocalPartnerSave = (rec, options = {}) => {
    if (!rec || !rec.id) return;
    const isLocalOnly = Boolean(options?.localOnly);
    const cacheKey = `fdl_guest_partners_${brandScopeKey}`;
    const prevPartners = Array.isArray(partnersRef.current) ? partnersRef.current : [];
    const prevCached = readGuestJson(cacheKey, null);
    setPartners((prev) => {
      const exists = prev.some((p) => p.id === rec.id);
      const next = exists
        ? prev.map((p) => (p.id === rec.id ? { ...p, ...rec } : p))
        : [rec, ...prev];
      writeGuestJson(cacheKey, next);
      return next;
    });
    if (!isLocalOnly && !isDemoMode && wsId && user?.uid) {
      saveWorkspaceSubdoc(wsId, 'partners', rec, { isDemoMode: false }).catch((err) => {
        setPartners(prevPartners);
        writeGuestJson(cacheKey, Array.isArray(prevCached) ? prevCached : prevPartners);
        const errRec =
          err?.errorRecord ||
          captureSessionError({
            category: err?.isTimeout ? 'timeout' : 'firestore',
            error: err,
            tab: tab || 'app',
            action: 'handleLocalPartnerSave',
          });
        reportClientError?.({
          uid: user?.uid || '',
          email: user?.email || '',
          page: tab || 'app',
          action: 'handleLocalPartnerSave',
          message: errRec.rawError || err?.message || String(err || ''),
        });
        showGlobalToast?.(
          translateAppError(err, 'Không thể lưu thông tin khách hàng / đối tác.'),
          'error',
          { errorRecord: errRec }
        );
      });
    }
    if (!isLocalOnly) {
      logAudit('UPDATE', 'Khách hàng & NCC', `Lưu đối tác ${rec.name || rec.id} (${rec.id})`);
    }
  };

  const handleLocalPartnerDelete = (id) => {
    if (!id) return;
    const cacheKey = `fdl_guest_partners_${brandScopeKey}`;
    const prevPartners = Array.isArray(partnersRef.current) ? partnersRef.current : [];
    const prevCached = readGuestJson(cacheKey, null);
    const nowMs = Date.now();
    setPartners((prev) => {
      const next = prev.map((p) =>
        p.id === id ? { ...p, active: false, status: 'cancelled', deletedAtMs: nowMs } : p
      );
      writeGuestJson(cacheKey, next);
      return next;
    });
    if (!isDemoMode && wsId && user?.uid) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'partners', id),
        { active: false, status: 'cancelled', deletedAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch((err) => {
        setPartners(prevPartners);
        writeGuestJson(cacheKey, Array.isArray(prevCached) ? prevCached : prevPartners);
        const errRec =
          err?.errorRecord ||
          captureSessionError({
            category: err?.isTimeout ? 'timeout' : 'firestore',
            error: err,
            tab: tab || 'app',
            action: 'handleLocalPartnerDelete',
          });
        reportClientError?.({
          uid: user?.uid || '',
          email: user?.email || '',
          page: tab || 'app',
          action: 'handleLocalPartnerDelete',
          message: errRec.rawError || err?.message || String(err || ''),
        });
        showGlobalToast?.(
          translateAppError(err, 'Không thể ngừng giao dịch đối tác.'),
          'error',
          { errorRecord: errRec }
        );
      });
    }
    logAudit('CANCEL', 'Khách hàng & NCC', `Ngừng giao dịch đối tác ${id}`);
  };

  const FEEDBACK_TOPICS = [
    'Giao diện mới',
    'Bán online',
    'Quản lý hàng hóa',
    'Bán hàng (POS)',
    'Nhập hàng',
    'Kiểm kho',
    'Xem báo cáo',
    'Công nợ khách hàng',
    'Nhân sự & Lương',
    'Khác',
  ];

  const handleToggleFbTopic = (topic) => {
    setFbTopics((prev) => (prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]));
  };

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    if (!fbText.trim() && fbTopics.length === 0) return;
    setFbSubmitting(true);
    try {
      await submitBetaFeedback(user, {
        topics: fbTopics,
        message: fbText,
        phone: fbPhone,
        industryId,
      });
      setFbText('');
      setFbTopics([]);
      setFbPhone('');
      setFbSent(true);
      setTimeout(() => {
        setFbSent(false);
        setShowFeedback(false);
      }, 1500);
    } catch (err) {
      const errRec =
        err?.errorRecord ||
        captureSessionError({
          category: err?.isTimeout ? 'timeout' : 'firestore',
          error: err,
          tab: tab || 'app',
          action: 'handleSendFeedback',
        });
      showGlobalToast(
        translateAppError(err, 'Chưa gửi được góp ý. Vui lòng thử lại.'),
        'error',
        { errorRecord: errRec }
      );
    } finally {
      setFbSubmitting(false);
    }
  };

  const handleUpdateRolePermissions = (nextPerms) => {
    setRolePermissions(nextPerms);
    try {
      localStorage.setItem(`fdl_role_perms_${wsId || 'demo'}`, JSON.stringify(nextPerms));
    } catch {}
    setWorkspace((prev) => ({ ...(prev || {}), rolePermissions: nextPerms }));
    if (!isDemoMode && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId), { rolePermissions: nextPerms }, { merge: true }).catch(() => {});
    }
    logAudit('SECURITY', 'Phân quyền chi tiết', 'Cập nhật ma trận quyền Quản lý / Thu ngân');
  };

  const navItems = orderedNavCatalog.filter((it) =>
    canAccessNavTab(it.id, { hiddenNavSet, preset, navPrefs, roleMode, rolePermissions, hybridMode: true })
  );

  const handleUpdateNavPrefs = (nextPrefs) => {
    const payload = {
      order: nextPrefs?.order || DEFAULT_NAV_ORDER,
      hidden: Array.isArray(nextPrefs?.hidden) ? nextPrefs.hidden : [],
      customized: !nextPrefs?.resetDefault,
    };
    saveNavPrefs(wsId, payload);
    setWorkspace((prev) => ({ ...(prev || {}), navPrefs: payload }));
    if (payload?.hidden?.includes(tab)) {
      setTab('dashboard');
    }
    if (!isDemoMode && wsId && user?.uid) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId),
        { navPrefs: payload, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  };

  const handleSyncFoodApp = async () => {
    if (isSyncingFoodApp) return;
    if (!user || isDemoMode || !wsId) {
      showGlobalToast('Vui lòng đăng nhập tài khoản cửa hàng để đồng bộ đơn Food App.', 'info');
      return;
    }
    setIsSyncingFoodApp(true);
    try {
      const res = await syncFoodAppOrders(user, wsId);
      const syncedCount = Number(res?.synced ?? res?.importedCount ?? res?.createdCount ?? res?.count ?? 0);
      const dupCount = Number(res?.duplicates ?? 0);
      const defaultMsg =
        syncedCount > 0
          ? `Đã đồng bộ ${syncedCount} đơn mới từ Food App${dupCount > 0 ? ` (bỏ qua ${dupCount} đơn trùng)` : ''}.`
          : dupCount > 0
          ? `Đã kiểm tra Food App — ${dupCount} đơn đã đồng bộ trước đó, chưa có đơn mới.`
          : 'Đã đồng bộ Food App — chưa có đơn mới.';
      showGlobalToast(res?.message || defaultMsg, 'success');
    } catch (err) {
      const errRec =
        err?.errorRecord ||
        captureSessionError({
          category: err?.isTimeout ? 'timeout' : 'http_api',
          error: err,
          tab: tab || 'app',
          action: 'handleSyncFoodApp',
        });
      showGlobalToast(
        translateAppError(err, 'Không thể đồng bộ đơn Food App lúc này.'),
        'error',
        { errorRecord: errRec }
      );
    } finally {
      setIsSyncingFoodApp(false);
    }
  };

  const handleUpdateSecurityConfig = (nextCfg, auditSummary = '') => {
    const prevMembers = securityConfig?.staffMembers || [];
    setSecurityConfig(nextCfg);
    saveSecurityConfig(wsId, nextCfg);
    setWorkspace((prev) => ({ ...(prev || {}), securityConfig: nextCfg }));
    if (!isDemoMode && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId), { securityConfig: nextCfg }, { merge: true }).catch(() => {});
      if (!staffSession && user?.uid) {
        const hasLegacyInvites = [...(nextCfg.staffMembers || []), ...prevMembers].some(
          (m) => m && !m.authUid && m.provisionedBy !== 'admin_api' && !/@phone\.filedilam\.vn$/i.test(String(m.email || ''))
        );
        if (hasLegacyInvites) {
          syncWorkspaceStaffInvites({
            ownerUid: user.uid,
            wsId,
            shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
            industryId,
            staffMembers: nextCfg.staffMembers || [],
            prevMembers,
            existingStaffList: staffList,
          }).catch(() => {});
        }
      }
    }
    logAudit('SECURITY', 'Bảo mật & GPS', auditSummary || 'Cập nhật phân quyền / Tọa độ cửa hàng');
  };

  const guardNavigation = (targetTab, actionFn, options = {}) => {
    const fn = typeof actionFn === 'function' ? actionFn : () => {};
    const resolvedTarget = String(targetTab || '').trim();
    if (!resolvedTarget || resolvedTarget === 'pos') {
      if (posLockMode) setPosUnlocked(false);
      fn();
      return;
    }
    if (resolvedTarget === 'account' || resolvedTarget === 'kitchen') {
      fn();
      return;
    }
    const currentlyOnPosOrKitchen = tab === 'pos' || tab === 'kitchen';
    if (isPosLocked && currentlyOnPosOrKitchen) {
      pendingPasscodeActionRef.current = fn;
      setPasscodeModalMode('verify');
      setPasscodeModalOpen(true);
      return;
    }
    if (
      !options?.skipLegacyPwd &&
      tab === 'pos' &&
      !managerPasscodeHash &&
      effectiveSecurityConfig?.requirePwdOnPosToAdmin
    ) {
      pendingAppPosExitRef.current = fn;
      setAppPosExitPwdOpen(true);
      return;
    }
    fn();
  };

  const openSubscriptionFullscreen = (planId = '', opts = {}) => {
    guardNavigation(
      'settings',
      () => {
        const normalizedPlan = typeof planId === 'string' ? planId.trim().toLowerCase() : '';
        setInitialUpgradePlan(normalizedPlan);
        setSettingsInitialTab('subscription');
        setSettingsNavSeq((n) => n + 1);
        setTab('settings');
      },
      { skipLegacyPwd: Boolean(opts?.skipLegacyPwd) }
    );
  };

  const handleNavigateTab = (nextTab, opts = {}) => {
    setMobileNavOpen(false);
    if (nextTab === 'table_map') {
      if (posLockMode) setPosUnlocked(false);
      setInitialPosMode('table');
      setTab('pos');
      return;
    }
    if (nextTab === 'pos') {
      if (posLockMode) setPosUnlocked(false);
      setTab('pos');
      return;
    }
    guardNavigation(nextTab, () => {
      if (nextTab === 'stockin') {
        setTab('stock_in');
        return;
      }
      if (nextTab === 'report' || nextTab === 'report_list' || nextTab === 'reports') {
        setTab('report_revenue');
        return;
      }
      if (nextTab === 'orders_cod') {
        setOrdersPreset('cod');
        setTab('orders');
        return;
      }
      if (nextTab === 'orders_returns') {
        setOrdersPreset('returns');
        setTab('orders');
        return;
      }
      if (nextTab === 'orders') {
        setOrdersPreset('all');
        setTab('orders');
        return;
      }
      if (nextTab === 'bookings') {
        setBookingsPreset(opts?.preset || 'all');
        setTab('bookings');
        return;
      }
      if (nextTab === 'promotions') {
        setTab('promotions');
        return;
      }
      if (nextTab === 'suppliers') {
        setCustomersInitialKind('supplier');
        setTab('suppliers');
        return;
      }
      if (['customers', 'customer_groups', 'customer_loyalty'].includes(nextTab)) {
        setCustomersInitialKind('customer');
        setTab(nextTab);
        return;
      }
      if (
        ['inventory', 'product_categories', 'product_options', 'product_combos', 'product_price_books'].includes(nextTab)
      ) {
        setTab(nextTab);
        return;
      }
      if (['shifts', 'shifts_checklist', 'shifts_eod'].includes(nextTab)) {
        setTab(nextTab);
        return;
      }
      if (nextTab === 'chat_center') {
        const nextChatTab = opts?.chatTab || 'assistant';
        if (!opts?.chatTab) {
          try {
            sessionStorage.removeItem('fdl_chat_center_tab');
            localStorage.removeItem('fdl_chat_center_tab');
          } catch {}
        }
        setChatCenterInitialTab(nextChatTab);
        setChatCenterNavSeq((n) => n + 1);
        setTab('chat_center');
        return;
      }
      if (nextTab === 'settings') {
        setSettingsInitialTab(opts?.settingsSubTab || 'hub');
        setSettingsNavSeq((n) => n + 1);
        setTab('settings');
        return;
      }
      if (
        ['hr_staff', 'hr_roster', 'hr_roles', 'hr_attendance', 'hr_payroll'].includes(nextTab) &&
        (opts?.hrSubTab || opts?.openAction)
      ) {
        setHrRouteIntent((prev) => ({
          tab: nextTab,
          subTab: opts.hrSubTab,
          openAction: opts.openAction,
          seq: Math.max(Date.now(), (prev?.seq || 0) + 1),
        }));
      }
      setTab(nextTab);
    });
  };

  const handleFullSignOut = async () => {
    try {
      localStorage.removeItem('fdl_launch_ctx');
      localStorage.removeItem('fdl_needs_onboarding');
      localStorage.removeItem(LAST_WS_STORAGE_KEY);
      localStorage.removeItem('fdl_pos_role_mode');
      sessionStorage.removeItem('fdl_post_login_portal');
      sessionStorage.removeItem('fdl_target_shop_ws');
    } catch {}
    setLaunchContext(null);
    setWsId('');
    setStaffSession(null);
    setPosUnlocked(false);
    setPasscodeModalOpen(false);
    pendingPasscodeActionRef.current = null;
    try {
      await signOut(auth);
    } catch {}
    if (typeof window !== 'undefined') {
      window.location.replace(
        window.location.pathname.startsWith('/pos') ? '/pos/?view=login' : '/?view=login'
      );
    }
  };

  const rawBaseEntitlementTier = String(activeEntitlement?.tier || appEntitlement?.tier || effectiveTier || 'free').trim().toLowerCase();
  const planExpiryMeta = getPlanExpiryMeta(rawBaseEntitlementTier, activeEntitlement || appEntitlement);
  const showInAppRenewalBanner =
    tab !== 'pos' &&
    Boolean(user) &&
    !previewTier &&
    planExpiryMeta.isExpiringSoon &&
    workspace?.notificationSettings?.planRenewalInApp !== false &&
    !renewalBannerDismissed &&
    !(tab === 'settings' && settingsInitialTab === 'subscription');

  return (
    <div
      style={themeVars}
      className={tab === 'pos' || tab === 'kitchen' ? 'h-[100dvh] w-screen overflow-hidden flex flex-col bg-white' : 'h-[100dvh] w-full overflow-hidden bg-white flex flex-col'}
    >
      {!isOnline && (
        <div
          role="status"
          className="flex-shrink-0 z-50 bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Đang mất kết nối mạng — Kiểm tra Wi-Fi/4G</span>
        </div>
      )}
      {isOnline && syncSlow && user && wsId && !(syncedFlags.workspace && syncedFlags.products && syncedFlags.orders && syncedFlags.cashbook) && (
        <div
          role="status"
          className="flex-shrink-0 z-50 bg-sky-50 border-b border-sky-200 text-sky-900 px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2"
        >
          <span>Đang đồng bộ dữ liệu cửa hàng từ máy chủ (mạng hơi chậm, dữ liệu vẫn an toàn)...</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="underline font-semibold hover:text-sky-700"
          >
            Tải lại
          </button>
        </div>
      )}
      {showInAppRenewalBanner && (
        <div
          role="status"
          className="flex-shrink-0 z-40 bg-amber-50 border-b border-amber-200 text-slate-900 px-4 py-2 text-xs flex items-center justify-between gap-3 flex-wrap"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
            <span className="truncate">
              Gói <strong className="font-semibold">{getTierDisplayName(rawBaseEntitlementTier)}</strong>{' '}
              {planExpiryMeta.kind === 'expired' ? 'đã hết hạn' : `sắp hết hạn (${planExpiryMeta.label})`}
              {planExpiryMeta.dateStr ? ` • ${planExpiryMeta.dateStr}` : ''}. Gia hạn sớm để cộng dồn ngày còn lại.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const renewTier = ['go', 'plus', 'pro'].includes(rawBaseEntitlementTier) ? rawBaseEntitlementTier : '';
                const renewCycle = ['3month', '6month', 'yearly'].includes(activeEntitlement?.billingCycle)
                  ? activeEntitlement.billingCycle
                  : '6month';
                openSubscriptionFullscreen(renewTier ? `renew_${renewTier}_${renewCycle}` : '');
              }}
              className="h-7 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
            >
              Gia hạn ngay
            </button>
            <button
              type="button"
              onClick={() => setRenewalBannerDismissed(true)}
              aria-label="Ẩn thông báo gia hạn"
              className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-amber-100/70 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {previewTier && (
        <div className="h-9 px-4 bg-slate-900 text-white text-xs font-medium flex items-center justify-between gap-3 flex-shrink-0 z-50">
          <span>
            Chế độ Mô phỏng (Dữ liệu mẫu — Zero-snooping): Gói <strong className="text-amber-300 uppercase">{previewTier}</strong>
            {launchContext?.industry ? <> &bull; Ngành <strong>{launchContext.industry}</strong></> : null}
          </span>
          <button
            type="button"
            onClick={() => {
              setPreviewTier('');
              window.location.href = '/';
            }}
            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-semibold transition"
          >
            Thoát mô phỏng
          </button>
        </div>
      )}

      {tab === 'pos' ? (
        <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col bg-white">
          <TabErrorBoundary
            tabKey={tab}
            onReset={() => setTab(isPosLocked ? 'pos' : 'dashboard')}
            onCaptureError={handleBoundaryCaptureError}
            onSendErrorTicket={handleSendOneTapErrorTicket}
          >
            <PosPage
              user={user}
              wsId={wsId}
              workspace={workspaceWithPromos}
              catalogs={masterCatalogs}
              resolvedShopName={resolvedShopName}
              coreVersion={versionInfo?.currentCoreVer || APP_VERSION}
              products={products}
              orders={orders}
              partners={partners}
              shifts={shifts}
              staffList={staffList}
              staffRecord={currentStaffRecord}
              productCategories={productCategories}
              optionGroups={optionGroups}
              combos={combos}
              priceBooks={priceBooks}
              customerGroups={customerGroups}
              loyaltyConfig={loyaltyConfig}
              pendingBookingOrder={pendingBookingOrder}
              prefillBookingOrder={prefillBookingOrder}
              prefillTableOrder={prefillTableOrder}
              onClearPendingBookingOrder={() => {
                setPendingBookingOrder(null);
                setPrefillBookingOrder(null);
                setPrefillTableOrder(null);
              }}
              onSaveSubdoc={handleSaveSubdoc}
              initialPosMode={initialPosMode}
              onConsumeInitialPosMode={() => setInitialPosMode('')}
              onOpenTableMap={() => {
                setInitialPosMode('table');
                setTab('pos');
              }}
              enableKitchenFlow={enableKitchenFlow}
              enabledModules={enabledModules}
              kitchenTickets={kitchenTickets}
              bookings={bookings}
              auditLogs={auditLogs}
              onLogAudit={logAudit}
              onUpdateBookingStatus={(bookingId, patch) =>
                handleSaveSubdoc('bookings', { id: bookingId, ...patch })
              }
              canEnterManagement={canEnterManagement}
              onSwitchTab={handleNavigateTab}
              onGoKitchen={() => {
                setMobileNavOpen(false);
                guardNavigation('kitchen', () => setTab('kitchen'), { skipLegacyPwd: true });
              }}
              onOpenTour={() => handleOpenTour('pos')}
              onOpenAssistant={() => setAssistantOpen(true)}
              branchId={workspace?.activeBranchId || locationList[0]?.id || 'main'}
              isDemoMode={isDemoMode}
              searchQuery=""
              usage={usage}
              limits={limits}
              planSummary={planSummary}
              quotaSummary={quotaSummary}
              shopBrand={shopBrand}
              preset={preset}
              versionInfo={versionInfo}
              businessTypes={businessTypes}
              roleMode={roleMode}
              rolePermissions={rolePermissions}
              securityConfig={effectiveSecurityConfig}
              linkedEmailStatus={linkedEmailStatus}
              staffSession={staffSession}
              onRefreshEmailStatus={handleRefreshEmailStatus}
              onProfileUpdated={(patch) => {
                if (patch && typeof patch === 'object') {
                  if (roleMode === 'owner') {
                    setWorkspace((prev) => ({
                      ...(prev || {}),
                      ownerName: patch.displayName || prev?.ownerName || '',
                      ownerProfile: {
                        ...(prev?.ownerProfile || {}),
                        ...patch,
                      },
                    }));
                  } else if (currentStaffRecord?.id) {
                    setStaffList((prev) =>
                      prev.map((s) =>
                        s.id === currentStaffRecord.id
                          ? {
                              ...s,
                              name: patch.displayName || s.name,
                              phone: patch.phone ?? s.phone,
                              linkedEmail: patch.linkedEmail ?? s.linkedEmail,
                              birthday: patch.birthday ?? s.birthday,
                              address: patch.address ?? s.address,
                              notes: patch.notes ?? s.notes,
                            }
                          : s
                      )
                    );
                  }
                }
                logAudit('UPDATE', 'Tài khoản', 'Cập nhật hồ sơ cá nhân tại quầy POS');
              }}
              onToast={showGlobalToast}
              onOpenAccount={() => guardNavigation('account', () => setTab('account'), { skipLegacyPwd: true })}
              onOpenPricing={(planId) => openSubscriptionFullscreen(planId, { skipLegacyPwd: true })}
              onOpenThemeSettings={() =>
                guardNavigation(
                  'settings',
                  () => {
                    setSettingsInitialTab('theme');
                    setSettingsNavSeq((n) => n + 1);
                    setTab('settings');
                  },
                  { skipLegacyPwd: true }
                )
              }
              onOpenWhatsNew={() => setWhatsNewOpen(true)}
              onInstallPwa={handleInstallPwa}
              onBackToPortal={handleBackToPortal}
              onOpenTrial={handleGuestToTrial}
              onSignInGoogle={handleGuestToLogin}
              onSignOut={handleFullSignOut}
              onReprintOrder={(o, docType) => {
                setReprintOrder(o);
                setReprintDocType(docType || '');
              }}
              onGoInventory={() => guardNavigation('inventory', () => setTab('inventory'), { skipLegacyPwd: true })}
              onGoSettings={(subTab) =>
                guardNavigation(
                  'settings',
                  () => {
                    setSettingsInitialTab(subTab || 'hub');
                    setSettingsNavSeq((n) => n + 1);
                    setTab('settings');
                  },
                  { skipLegacyPwd: true }
                )
              }
              onGoOrders={() => guardNavigation('orders', () => setTab('orders'), { skipLegacyPwd: true })}
              onExitPos={() => {
                const target = resolveManagementExitTab(lastManagementTab);
                guardNavigation(target, () => setTab(target), { skipLegacyPwd: true });
              }}
              onLocalOrderAdd={(newOrder) => {
                setOrders((prev) => {
                  const next = [newOrder, ...prev];
                  persistGuestList('orders', next);
                  return next;
                });
                logAudit('CREATE', 'Đơn hàng', `Bán POS đơn ${newOrder.id} (${new Intl.NumberFormat('vi-VN').format(Number(newOrder.total) || 0)} đ)`);
              }}
              onLocalOrderPatch={(orderId, patch) => {
                const prevOrder = (orders || []).find((o) => o.id === orderId) || {};
                const diff = buildFieldDiffs(prevOrder, patch, ORDER_AUDIT_LABELS);
                setOrders((prev) => {
                  const next = prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
                  persistGuestList('orders', next);
                  return next;
                });
                if (diff.changes.length > 0) {
                  logAudit('UPDATE', 'Đơn hàng', `Đơn ${orderId}: ${diff.summaryText}`, {
                    targetId: orderId,
                    changes: diff.changes,
                  });
                }
              }}
              onLocalProductPatch={handleLocalProductPatch}
              onLocalPartnerSync={handleLocalPartnerSync}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Thu – Chi', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onLocalShiftAdd={(rec) => {
                setShifts((prev) => {
                  const next = [rec, ...prev];
                  persistGuestList('shifts', next);
                  return next;
                });
                logAudit('CREATE', 'Ca làm việc', `Mở ca ${rec.id} (${rec.cashierStaffName || rec.staffName || ''} • Đầu két ${new Intl.NumberFormat('vi-VN').format(Number(rec.openingCash) || 0)} đ)`);
              }}
              onLocalShiftUpdate={(id, patch) => {
                setShifts((prev) => {
                  const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
                  persistGuestList('shifts', next);
                  return next;
                });
                if (patch?.status === 'closed') {
                  logAudit('UPDATE', 'Ca làm việc', `Chốt ca ${id} (Thực đếm ${new Intl.NumberFormat('vi-VN').format(Number(patch.closingCash) || 0)} đ)`);
                }
              }}
              onLocalAttendanceAdd={(rec) => {
                setAttendance((prev) => {
                  const next = [rec, ...prev];
                  persistGuestList('att', next);
                  return next;
                });
              }}
            />
          </TabErrorBoundary>
        </div>
      ) : tab === 'kitchen' ? (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <TabErrorBoundary
            tabKey="kitchen"
            onReset={() => setTab(roleMode === 'kitchen' ? 'kitchen' : 'pos')}
            onCaptureError={handleBoundaryCaptureError}
            onSendErrorTicket={handleSendOneTapErrorTicket}
          >
            <KitchenPage
              kitchenTickets={kitchenTickets}
              products={products}
              workspace={workspace}
              shopBrand={shopBrand}
              preset={preset}
              user={user}
              resolvedShopName={resolvedShopName}
              roleMode={roleMode}
              staffList={staffList}
              staffRecord={currentStaffRecord}
              attendance={attendance}
              canEnterManagement={canEnterManagement}
              planSummary={planSummary}
              quotaSummary={quotaSummary}
              rolePermissions={rolePermissions}
              enableKitchenFlow={enableKitchenFlow}
              activePendingKitchenCount={activePendingKitchenCount}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onUpdateProduct={async (nextProd) => {
                if (!nextProd?.id) return null;
                return handleSaveSubdoc('products', nextProd);
              }}
              onRingKitchenBell={async (ticket) => {
                if (!ticket || !ticket.id) return;
                const nowMs = Date.now();
                const tableLabel = ticket.tableName || ticket.channel || 'Tại quầy';
                try {
                  await handleSaveSubdoc('kitchen_tickets', {
                    id: ticket.id,
                    updatedAtMs: nowMs,
                  });
                } catch {}
                logAudit('KITCHEN_BELL', 'Bếp / Bar', `Bếp gọi bưng món: ${tableLabel} (${ticket.id})`, {
                  targetId: ticket.id,
                  tableName: tableLabel,
                });
                try {
                  if (typeof BroadcastChannel !== 'undefined') {
                    const ch = new BroadcastChannel('fdl_kitchen_bell');
                    ch.postMessage({
                      ticketId: ticket.id,
                      tableName: tableLabel,
                      orderId: ticket.orderRef || ticket.orderId || '',
                      atMs: nowMs,
                    });
                    ch.close();
                  }
                } catch {}
              }}
              onGoPos={() => {
                if (roleMode === 'kitchen') return;
                setMobileNavOpen(false);
                handleNavigateTab('pos');
              }}
              onExitKitchenToManagement={() => {
                if (roleMode === 'kitchen') return;
                setMobileNavOpen(false);
                const target = resolveManagementExitTab(lastManagementTab);
                guardNavigation(target, () => setTab(target), { skipLegacyPwd: true });
              }}
              onOpenPricing={(planId) => openSubscriptionFullscreen(planId, { skipLegacyPwd: true })}
              onOpenSettings={(subTab) =>
                guardNavigation(
                  'settings',
                  () => {
                    setSettingsInitialTab(subTab || 'hub');
                    setSettingsNavSeq((n) => n + 1);
                    setTab('settings');
                  },
                  { skipLegacyPwd: true }
                )
              }
              onOpenWhatsNew={() => setWhatsNewOpen(true)}
              onOpenFeedback={() => setShowFeedback(true)}
              onInstallPwa={handleInstallPwa}
              onSignOut={handleFullSignOut}
              onOpenTour={() => handleOpenTour('kitchen')}
              onLogAudit={logAudit}
              onToast={showGlobalToast}
            />
          </TabErrorBoundary>
        </div>
      ) : (
        <>
          <TopNavBar
            user={user}
            wsId={wsId}
            workspace={workspace}
            shopBrand={shopBrand}
            resolvedShopName={resolvedShopName}
            activeTheme={activeTheme}
            preset={preset}
            industryId={industryId}
            businessTypes={businessTypes}
            launchContext={launchContext}
            tab={tab}
            ordersPreset={ordersPreset}
            customersInitialKind={customersInitialKind}
            settingsInitialTab={settingsInitialTab}
            onSelectTab={handleNavigateTab}
            roleMode={roleMode}
            rolePermissions={rolePermissions}
            enableKitchenFlow={enableKitchenFlow}
            canEnterManagement={canEnterManagement}
            planSummary={planSummary}
            quotaSummary={quotaSummary}
            staffSession={staffSession}
            products={products}
            orders={orders}
            cashbook={cashbook}
            stockIns={resolvedStockIns}
            shifts={shifts}
            auditLogs={auditLogs}
            navItems={navItems}
            sidebarCollapsed={sidebarCollapsed}
            sidebarHoverExpanded={sidebarHoverExpanded}
            onToggleSidebar={handleToggleSidebar}
            onGoPos={() => {
              setMobileNavOpen(false);
              handleNavigateTab('pos');
            }}
            onGoKitchen={() => {
              setMobileNavOpen(false);
              guardNavigation('kitchen', () => setTab('kitchen'), { skipLegacyPwd: true });
            }}
            onBackFromFullpage={() => {
              const target = resolveManagementExitTab(lastManagementTab);
              guardNavigation(target, () => setTab(target));
            }}
            linkedEmailStatus={linkedEmailStatus}
            onSendEmailVerification={handleSendEmailVerification}
            onOpenMobileMenu={() => setMobileNavOpen(true)}
            onOpenGuide={() => {
              handleOpenTour(resolveTourContextFromTab(tab), false);
            }}
            onOpenAssistant={() => setAssistantOpen(true)}
            onOpenFeedback={() => setShowFeedback(true)}
            onOpenTicketComposer={() => {
              try {
                sessionStorage.setItem('fdl_chat_center_tab', 'tickets');
                localStorage.setItem('fdl_chat_center_tab', 'tickets');
              } catch {}
              handleNavigateTab('chat_center', { chatTab: 'tickets' });
            }}
            onOpenAccount={() => guardNavigation('account', () => setTab('account'))}
            onOpenSettings={(subTab) =>
              guardNavigation('settings', () => {
                setSettingsInitialTab(subTab || 'profile');
                setSettingsNavSeq((n) => n + 1);
                setTab('settings');
              })
            }
            onOpenPricing={openSubscriptionFullscreen}
            onOpenThemeSettings={() =>
              guardNavigation('settings', () => {
                setSettingsInitialTab('theme');
                setSettingsNavSeq((n) => n + 1);
                setTab('settings');
              })
            }
            onOpenWhatsNew={() => setWhatsNewOpen(true)}
            onInstallPwa={handleInstallPwa}
            onSwitchIndustry={(nextInd) => {
              const nextPreset = resolveIndustryPreset(nextInd);
              const nextCtx = {
                appId: 'pos',
                industry: nextInd,
                businessTypes: getDefaultBusinessTypesForIndustry(nextInd),
                title: nextPreset.name,
              };
              try {
                localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx));
              } catch {}
              setLaunchContext(nextCtx);
            }}
            onBackToPortal={handleBackToPortal}
            onOpenTrial={handleGuestToTrial}
            onSignInGoogle={handleGuestToLogin}
            onSignOut={handleFullSignOut}
            onInspectOrder={(order, docType) => {
              setReprintOrder(order);
              setReprintDocType(docType || '');
            }}
          />

          {topQuotaBanner && !['pos', 'kitchen'].includes(tab) && !(tab === 'settings' && settingsInitialTab === 'subscription') && (
            <div
              data-tour="dash-quota"
              className="w-full shrink-0 border-b border-rose-200 bg-rose-50 px-3 sm:px-4 h-9 flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span className="font-medium text-rose-900 truncate min-w-0 tabular-nums">
                  {topQuotaBanner.text}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openSubscriptionFullscreen()}
                  className="px-2.5 py-1 rounded-md border border-rose-200 bg-white text-[11px] font-semibold text-rose-700 hover:bg-rose-600 hover:text-white transition whitespace-nowrap"
                >
                  Nâng cấp gói
                </button>
                <button
                  type="button"
                  onClick={() => setQuotaBannerDismissed(true)}
                  aria-label="Ẩn thông báo hạn mức"
                  className="w-6 h-6 rounded-md hover:bg-rose-100/80 text-rose-500 hover:text-rose-800 inline-flex items-center justify-center transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 w-full flex overflow-hidden">
            <SidebarNav
              user={user}
              workspace={workspace}
              shopBrand={shopBrand}
              preset={preset}
              industryId={industryId}
              businessTypes={businessTypes}
              hybridMode={true}
              enableKitchenFlow={enableKitchenFlow}
              enabledModules={enabledModules}
              tab={tab}
              ordersPreset={ordersPreset}
              customersInitialKind={customersInitialKind}
              settingsInitialTab={settingsInitialTab}
              onSelectTab={handleNavigateTab}
              roleMode={roleMode}
              rolePermissions={rolePermissions}
              hiddenNavSet={hiddenNavSet}
              navPrefs={navPrefs}
              versionInfo={versionInfo}
              collapsed={sidebarCollapsed}
              hoverExpanded={sidebarHoverExpanded}
              onHoverExpandedChange={setSidebarHoverExpanded}
              mobileOpen={mobileNavOpen}
              onCloseMobile={() => setMobileNavOpen(false)}
              onBackToPortal={handleBackToPortal}
            />

            <main
              key={tab}
              id="fdl-workspace-main"
              className={`flex-1 min-w-0 min-h-0 bg-white animate-fade-in ${
                [
                  'chat_center',
                  'dashboard',
                  'pos',
                  'orders',
                  'kitchen',
                  'bookings',
                  'serial_warranty',
                  'fleet_consignment',
                  'rental_contracts',
                  'rental_schedule',
                  'post_production',
                  'utility_billing',
                  'cashbook',
                  'cashbook_categories',
                  'inventory',
                  'product_categories',
                  'product_options',
                  'variants_matrix',
                  'product_combos',
                  'product_price_books',
                  'materials',
                  'promotions',
                  'report',
                  'report_list',
                  'reports',
                  'report_revenue',
                  'report_products',
                  'report_inventory',
                  'report_finance',
                  'report_promotions',
                  'report_staff',
                  'lowstock',
                  'customers',
                  'service_packages',
                  'customer_groups',
                  'customer_loyalty',
                  'suppliers',
                  'settings',
                  'account',
                  'shifts',
                  'shifts_checklist',
                  'shifts_eod',
                  'stock_in',
                  'stock_out',
                  'stock_audit',
                  'stock_history',
                  'production_orders',
                  'branch_transfer',
                  'lot_expiry',
                  'loss_adjustments',
                  'production',
                  'expenses',
                  'hr_staff',
                  'hr_roster',
                  'hr_roles',
                  'hr_attendance',
                  'hr_payroll',
                ].includes(tab)
                  ? tab === 'pos'
                    ? 'overflow-hidden'
                    : tab === 'dashboard'
                    ? 'overflow-hidden p-2.5 sm:p-3 pb-20 lg:pb-3'
                    : 'overflow-hidden pb-20 lg:pb-0'
                  : 'overflow-y-auto p-4 sm:p-5 pb-20 lg:pb-5 space-y-4'
              }`}
            >
          <TabErrorBoundary
            tabKey={tab}
            onReset={() => setTab(isPosLocked ? 'pos' : 'dashboard')}
            onCaptureError={handleBoundaryCaptureError}
            onSendErrorTicket={handleSendOneTapErrorTicket}
          >
          {tab === 'chat_center' && (
            <ChatCenterPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              initialTab={chatCenterInitialTab}
              initialChannel={chatCenterInitialTab}
              navSeq={chatCenterNavSeq}
              coreVersion={versionInfo?.currentCoreVer || APP_VERSION}
              context={{
                roleMode,
                preset,
                businessTypes,
                workspace,
                shopBrand,
                products,
                orders,
                cashbook,
                partners,
                shifts,
                coreVersion: versionInfo?.currentCoreVer || APP_VERSION,
              }}
              onNavigate={(targetTab, settingsSubTab) => {
                guardNavigation(targetTab, () => {
                  if (targetTab === 'settings') {
                    setSettingsInitialTab(settingsSubTab || 'hub');
                    setSettingsNavSeq((n) => n + 1);
                    setTab('settings');
                  } else if (targetTab) {
                    handleNavigateTab(targetTab);
                  }
                });
              }}
              onOpenTour={(ctx) => {
                setTourContext(ctx);
                setTourAllowDismiss(false);
                setTourOpen(true);
              }}
            />
          )}
          {tab === 'account' && (
            user ? (
            <AccountPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              roleMode={roleMode}
              staffRecord={currentStaffRecord}
              activeSessions={activeSessions}
              currentDeviceId={deviceId}
              onRemoteRevokeSession={handleRemoteRevokeSession}
              linkedEmailStatus={linkedEmailStatus}
              onRefreshEmailStatus={handleRefreshEmailStatus}
              onBackToSettings={() => {
                setSettingsInitialTab('hub');
                setSettingsNavSeq((n) => n + 1);
                setTab('settings');
              }}
              onProfileUpdated={(patch) => {
                if (patch && typeof patch === 'object') {
                  if (roleMode === 'owner') {
                    setWorkspace((prev) => ({
                      ...(prev || {}),
                      ownerName: patch.displayName || prev?.ownerName || '',
                      ownerProfile: {
                        ...(prev?.ownerProfile || {}),
                        ...patch,
                      },
                    }));
                  } else if (currentStaffRecord?.id) {
                    setStaffList((prev) =>
                      prev.map((s) =>
                        s.id === currentStaffRecord.id
                          ? {
                              ...s,
                              name: patch.displayName || s.name,
                              linkedEmail: patch.linkedEmail ?? s.linkedEmail,
                              birthday: patch.birthday ?? s.birthday,
                              address: patch.address ?? s.address,
                              notes: patch.notes ?? s.notes,
                            }
                          : s
                      )
                    );
                  }
                }
                logAudit('UPDATE', 'Tài khoản', 'Cập nhật hồ sơ cá nhân');
              }}
              onToast={showGlobalToast}
            />
            ) : (
              <div className="h-full w-full flex items-center justify-center p-6 bg-white">
                <div className="max-w-md w-full space-y-4 text-center">
                  <div className="w-10 h-10 rounded-lg bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] flex items-center justify-center mx-auto">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-semibold font-heading text-slate-900">
                      Đăng nhập để quản lý Hồ sơ cá nhân
                    </h2>
                    <p className="text-xs font-light text-slate-900 leading-relaxed">
                      Bạn đang ở chế độ Dùng thử nhanh. Hãy đăng nhập hoặc tạo tài khoản để lưu dữ liệu cửa hàng lên đám mây, liên kết Gmail và quản lý thiết bị đăng nhập.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={handleGuestToLogin}
                      className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
                    >
                      Đăng nhập / Tạo tài khoản
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('dashboard')}
                      className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                    >
                      Về Tổng quan
                    </button>
                  </div>
                </div>
              </div>
            )
          )}
          {tab === 'dashboard' && (
            <DashboardPage
              key={`dash_${brandScopeKey}`}
              brandScopeKey={brandScopeKey}
              user={user}
              products={products}
              orders={orders}
              bookings={bookings}
              partners={partners}
              cashbook={cashbook}
              stockIns={resolvedStockIns}
              shifts={shifts}
              staffList={staffList}
              auditLogs={auditLogs}
              workspace={workspace}
              wsId={wsId}
              roleMode={roleMode}
              shopBrand={shopBrand}
              securityConfig={effectiveSecurityConfig}
              preset={preset}
              tier={effectiveTier}
              limits={limits}
              activeEntitlement={activeEntitlement || appEntitlement}
              productsCount={activeProductsCount}
              monthlyOrdersCount={usage?.ordersCount || 0}
              staffCount={activeStaffCount}
              devicesCount={activeDevicesCount}
              branchesCount={branchesCount}
              warehousesCount={warehousesCount}
              proActionsCount={proActionsCount}
              period={reportPeriod}
              isLoading={user !== null && (!wsId || !syncedFlags.workspace || !syncedFlags.products || !syncedFlags.orders || !syncedFlags.cashbook)}
              onChangePeriod={setReportPeriod}
              onGoPos={() => setTab('pos')}
              onGoOrders={(presetFilter) => {
                setOrdersPreset(presetFilter || 'all');
                setTab('orders');
              }}
              onGoBookings={(presetFilter) => {
                setBookingsPreset(presetFilter || 'all');
                setTab('bookings');
              }}
              onGoCustomers={(custId) => {
                setCustomersInitialKind('customer');
                if (custId) {
                  setCustomerRouteIntent({ customerId: custId, openCareTab: true, seq: Date.now() });
                }
                setTab('customers');
              }}
              onQuickBookingForCustomer={(cust) => {
                if (!cust) return;
                setPrefillBookingCustomer({
                  customerId: cust.id || '',
                  customerName: cust.name || '',
                  customerPhone: cust.phone || '',
                  bookingDate: cust.nextFollowUpDate || '',
                  note: cust.nextFollowUpNote || '',
                  seq: Date.now(),
                });
                setBookingsPreset('all');
                setTab('bookings');
              }}
              onToast={showGlobalToast}
              onOpenPricing={openSubscriptionFullscreen}
              onGoInventory={() => setTab('inventory')}
              onGoCashbook={() => setTab('cashbook')}
              onGoExpenses={() => setTab('expenses')}
              onGoSettings={(subTab) => {
                setSettingsInitialTab(subTab || 'brand');
                setSettingsNavSeq((n) => n + 1);
                setTab('settings');
              }}
              onGoHrStaff={() => setTab('hr_staff')}
              onGoLowStock={() => setTab('lowstock')}
            />
          )}
          {tab === 'orders' && (
            <OrdersPage
              user={user}
              orders={orders}
              products={products}
              partners={partners}
              catalogs={masterCatalogs}
              workspace={workspace}
              shopBrand={shopBrand}
              securityConfig={securityConfig}
              cashbook={cashbook}
              wsId={wsId}
              branchId={workspace?.activeBranchId || locationList[0]?.id || 'main'}
              isDemoMode={isDemoMode}
              roleMode={roleMode}
              preset={preset}
              usage={usage}
              limits={limits}
              enabledModules={enabledModules}
              onSaveSubdoc={handleSaveSubdoc}
              onToast={showGlobalToast}
              onOrderExchanged={(result) => {
                if (result?.exchangeTicket) {
                  setModuleCollections((prev) => {
                    const cur = Array.isArray(prev?.exchange_tickets) ? prev.exchange_tickets : [];
                    const next = [
                      result.exchangeTicket,
                      ...cur.filter((x) => x?.id !== result.exchangeTicket.id),
                    ];
                    if (!user) saveDemoSubcollection(brandScopeKey, 'exchange_tickets', next);
                    return { ...(prev || {}), exchange_tickets: next };
                  });
                  logAudit(
                    'CREATE',
                    'Đổi trả hàng',
                    `Phiếu đổi ${result.exchangeTicket.id} cho đơn ${result.exchangeTicket.orderId || ''}`
                  );
                }
              }}
              isLoading={Boolean(user) && (!wsId || !syncedFlags.orders)}
              initialFilterPreset={ordersPreset}
              onNavigateTab={handleNavigateTab}
              onOpenPricing={openSubscriptionFullscreen}
              onIncrementProAction={() => incrementProActionUsage(user)}
              onPrintOrder={(o, docType) => {
                setReprintOrder(o);
                setReprintDocType(docType || '');
              }}
              onReprint={(o, docType) => {
                setReprintOrder(o);
                setReprintDocType(docType || '');
              }}
              onSyncFoodApp={handleSyncFoodApp}
              isSyncingFoodApp={isSyncingFoodApp}
              onLocalOrderAdd={(newOrder) => {
                setOrders((prev) => {
                  const next = [newOrder, ...prev];
                  persistGuestList('orders', next);
                  return next;
                });
                logAudit('CREATE', 'Đơn hàng', `Tạo đơn ${newOrder.id} (${new Intl.NumberFormat('vi-VN').format(Number(newOrder.total) || 0)} đ)`);
              }}
              onLocalOrderPatch={(orderId, patch) => {
                const prevOrder = (orders || []).find((o) => o.id === orderId) || {};
                const diff = buildFieldDiffs(prevOrder, patch, ORDER_AUDIT_LABELS);
                setOrders((prev) => {
                  const next = prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
                  persistGuestList('orders', next);
                  return next;
                });
                if (diff.changes.length > 0) {
                  logAudit('UPDATE', 'Đơn hàng', `Đơn ${orderId}: ${diff.summaryText}`, {
                    targetId: orderId,
                    changes: diff.changes,
                  });
                }
              }}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Thu – Chi', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onLocalCashbookDelete={handleLocalCashbookDelete}
              onLocalProductPatch={handleLocalProductPatch}
            />
          )}
          {(tab === 'cashbook' || tab === 'cashbook_categories') && (
            <CashbookPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              preset={preset}
              versionInfo={versionInfo}
              businessTypes={businessTypes}
              securityConfig={securityConfig}
              cashbook={cashbook}
              cashbookCategories={cashbookCategories}
              initialSubTab={tab === 'cashbook_categories' ? 'categories' : 'list'}
              partners={partners}
              orders={orders}
              stockIns={resolvedStockIns}
              branchId={workspace?.activeBranchId || locationList[0]?.id || 'main'}
              catalogs={masterCatalogs}
              isDemoMode={isDemoMode}
              defaultCollectorName={user?.displayName || formatUserIdentity(user?.email) || 'Chủ cửa hàng'}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onOpenTour={() => handleOpenTour('cashbook')}
              onLocalAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Sổ Thu – Chi', `${entry.type === 'in' ? 'Thu' : 'Chi'} "${entry.title}" (${entry.amount}đ)`);
              }}
              onLocalDelete={(id) => {
                handleLocalCashbookDelete(id);
                logAudit('CANCEL', 'Sổ Thu – Chi', `Hủy phiếu ${id} (ẩn khỏi dòng tiền & P&L)`);
              }}
            />
          )}
          {tab === 'bookings' && (
            <BookingsPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              isDemoMode={isDemoMode}
              roleMode={roleMode}
              initialFilterPreset={bookingsPreset}
              preset={preset}
              industryId={industryId}
              businessTypes={businessTypes}
              bookings={bookings}
              products={products}
              orders={orders}
              partners={partners}
              staffList={staffList}
              cashbook={cashbook}
              catalogs={masterCatalogs}
              onSaveSubdoc={handleSaveSubdoc}
              onSaveBooking={(b) => handleSaveSubdoc('bookings', b)}
              onDeleteSubdoc={handleDeleteSubdoc}
              onCreateBookingWithDeposit={handleCreateBookingWithDeposit}
              onCreateOrderFromBooking={handleCreateOrderFromBooking}
              prefillCustomer={prefillBookingCustomer}
              onClearPrefillCustomer={() => setPrefillBookingCustomer(null)}
              onWorkspaceUpdate={(patch) => setWorkspace((prev) => ({ ...(prev || {}), ...(patch || {}) }))}
              onNavigateTab={handleNavigateTab}
              onOpenTour={() => handleOpenTour('bookings')}
              onLogAudit={logAudit}
              onToast={showGlobalToast}
            />
          )}
          {['inventory', 'product_categories', 'product_options', 'product_combos', 'product_price_books', 'materials'].includes(tab) && (
            <InventoryPage
              mode={tab === 'materials' ? 'materials' : 'commerce'}
              isLoading={!isWorkspaceHydrated}
              initialSubTab={
                tab === 'product_categories'
                  ? 'categories'
                  : tab === 'product_options'
                  ? 'options'
                  : tab === 'product_combos'
                  ? 'combos'
                  : tab === 'product_price_books'
                  ? 'price_books'
                  : 'all'
              }
              user={user}
              wsId={wsId}
              workspace={workspace}
              products={products}
              orders={orders}
              enabledModules={enabledModules}
              usage={usage}
              limits={limits}
              privacyPin={privacyPin}
              setPrivacyPin={setPrivacyPin}
              preset={preset}
              businessTypes={businessTypes}
              productCategories={productCategories}
              optionGroups={optionGroups}
              combos={combos}
              priceBooks={priceBooks}
              productionOrders={moduleCollections.production_orders || []}
              lossAdjustments={moduleCollections.loss_adjustments || []}
              catalogs={masterCatalogs}
              securityConfig={securityConfig}
              staffSession={staffSession}
              isDemoMode={isDemoMode}
              onGoStockIn={() => setTab('stock_in')}
              onGoProduction={() => setTab('production')}
              onNavigate={handleNavigateTab}
              onNavigateTab={handleNavigateTab}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onOpenTour={() => handleOpenTour('inventory')}
              onToast={showGlobalToast}
              onOpenPricing={openSubscriptionFullscreen}
              onIncrementProAction={() => incrementProActionUsage(user)}
              onLocalImageUpdate={handleLocalProductImage}
              onLogAudit={logAudit}
              onLocalProductAdd={handleLocalProductAdd}
              onLocalProductPatch={(prodId, patch) => {
                handleLocalProductPatch(prodId, patch);
                if (patch?.name) logAudit('UPDATE', 'Sản phẩm & Định lượng', `Cập nhật "${patch.name}" (${prodId})`);
              }}
              onLocalProductsPatch={handleLocalProductsBatchPatch}
              onLocalOrderSave={(savedOrder) => {
                if (!savedOrder?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.production_orders) ? prev.production_orders : [];
                  const exists = cur.some((x) => x?.id === savedOrder.id);
                  const next = exists
                    ? cur.map((x) => (x?.id === savedOrder.id ? { ...x, ...savedOrder } : x))
                    : [savedOrder, ...cur];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'production_orders', next);
                  return { ...(prev || {}), production_orders: next };
                });
                logAudit('UPDATE', 'Lệnh sản xuất', `Lưu lệnh ${savedOrder.id} (${savedOrder.productName || ''})`);
              }}
              onLocalLossAdjustmentAdd={(adj) => {
                if (!adj?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.loss_adjustments) ? prev.loss_adjustments : [];
                  const next = [adj, ...cur.filter((x) => x?.id !== adj.id)];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'loss_adjustments', next);
                  return { ...(prev || {}), loss_adjustments: next };
                });
                logAudit('CREATE', 'Hao hụt & Sơ chế', `Ghi nhận phiếu ${adj.id}`);
              }}
              onLocalProductDelete={handleLocalProductDelete}
            />
          )}
          {tab === 'promotions' && (
            <PromotionsPage
              user={user}
              wsId={wsId}
              workspace={workspaceWithPromos}
              isDemoMode={isDemoMode}
              roleMode={roleMode}
              visibleIndustryIds={visibleIndustryIds}
              products={products}
              combos={combos}
              priceBooks={priceBooks}
              customerGroups={customerGroups}
              loyaltyConfig={loyaltyConfig}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onOpenTour={() => handleOpenTour('promotions')}
              onWorkspaceUpdate={(patch) => setWorkspace((prev) => ({ ...(prev || {}), ...patch }))}
              onLogAudit={logAudit}
              onToast={showGlobalToast}
            />
          )}
          {['report', 'report_list', 'reports', 'report_revenue', 'report_products', 'report_inventory', 'report_finance', 'report_promotions', 'report_staff'].includes(tab) && (
            <ReportsCatalogPage
              user={user}
              wsId={wsId}
              shopBrand={shopBrand}
              staffSession={staffSession}
              roleMode={roleMode}
              rolePermissions={rolePermissions}
              isDemoMode={isDemoMode}
              securityConfig={securityConfig}
              orders={orders}
              products={products}
              cashbook={cashbook}
              partners={partners}
              stockIns={resolvedStockIns}
              shifts={shifts}
              staffList={staffList}
              attendance={attendance}
              bookings={bookings}
              promotions={effectivePromotions}
              moduleCollections={moduleCollections}
              preset={preset}
              businessTypes={businessTypes}
              activeReportTab={['report', 'report_list', 'reports'].includes(tab) ? 'report_revenue' : tab}
              onSelectReportTab={(nextRep) => setTab(nextRep)}
              onNavigateTab={handleNavigateTab}
              period={reportPeriod}
              usage={usage}
              limits={limits}
              onChangePeriod={setReportPeriod}
              onOpenTour={() => handleOpenTour('reports')}
              onOpenPricing={openSubscriptionFullscreen}
              onIncrementProAction={() => incrementProActionUsage(user)}
              onToast={showGlobalToast}
              onGoOverview={() => setTab('dashboard')}
            />
          )}
          {tab === 'lowstock' && (
            <LowStockPage
              products={products}
              onGoInventory={() => setTab('inventory')}
            />
          )}
          {['customers', 'customer_groups', 'customer_loyalty', 'suppliers'].includes(tab) && (
            <CustomersPage
              user={user}
              wsId={wsId}
              isDemoMode={isDemoMode}
              cashbook={cashbook}
              orders={orders}
              bookings={bookings}
              partners={partners}
              shopBrand={shopBrand}
              branchId={workspace?.activeBranchId || locationList[0]?.id || 'KHO-100001'}
              customerGroups={customerGroups}
              loyaltyConfig={loyaltyConfig}
              preset={preset}
              businessTypes={businessTypes}
              initialLedgerKind={tab === 'suppliers' ? 'supplier' : customersInitialKind}
              initialSubTab={
                tab === 'customer_groups'
                  ? 'group'
                  : tab === 'customer_loyalty'
                  ? 'loyalty'
                  : 'customer'
              }
              routeIntent={customerRouteIntent}
              onClearRouteIntent={() => setCustomerRouteIntent(null)}
              onQuickBookingForCustomer={(cust) => {
                if (!cust) return;
                setPrefillBookingCustomer({
                  customerId: cust.id || '',
                  customerName: cust.name || '',
                  customerPhone: cust.phone || '',
                  bookingDate: cust.nextFollowUpDate || '',
                  note: cust.nextFollowUpNote || '',
                  seq: Date.now(),
                });
                setBookingsPreset('all');
                setTab('bookings');
              }}
              onLogAudit={logAudit}
              onToast={showGlobalToast}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onOpenTour={() => handleOpenTour('customers')}
              onLocalPartnerSave={handleLocalPartnerSave}
              onLocalPartnerDelete={handleLocalPartnerDelete}
              onLocalCashbookDelete={handleLocalCashbookDelete}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Công nợ KH & NCC', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onCollectDebt={async (row) => {
                const isSupplier = row.debtType === 'supplier' || String(row.id || '').startsWith('SUP-');
                const paidId = `TXN-${Date.now().toString().slice(-6)}`;
                const matchedPartner = (partners || []).find(
                  (p) =>
                    (row.partnerId && p.id === row.partnerId) ||
                    (row.phone && p.phone && String(p.phone).trim() === String(row.phone).trim()) ||
                    (row.partner && p.name && String(p.name).trim().toLowerCase() === String(row.partner).trim().toLowerCase())
                );
                const linkedOrderId = row.refOrderId || (row.rowType === 'order' ? row.id : '');
                const paidEntry = {
                  id: paidId,
                  isDemo: false,
                  type: isSupplier ? 'out' : 'in',
                  ...(isSupplier ? { expenseGroup: 'Nhập hàng', categoryId: 'stock_in' } : { categoryId: 'debt_collection' }),
                  title: isSupplier
                    ? `Trả nợ NCC ${row.partner} (${row.id})`
                    : `${row.partner} thanh toán nợ (${row.id})`,
                  partner: row.partner,
                  partnerId: matchedPartner?.id || row.partnerId || '',
                  phone: row.phone || '',
                  amount: row.amount,
                  refDebtId: row.id || '',
                  refOrderId: linkedOrderId || '',
                  refStockInId: row.refStockInId || '',
                  branchId: row.branchId || workspace?.activeBranchId || masterCatalogs?.warehouses?.[0]?.id || 'main',
                  staffId: user?.uid || '',
                  accountId: 'cash',
                  includeInPnl: row.rowType === 'order' ? false : true,
                  ...(row.rowType === 'order' ? { source: 'pos_order' } : {}),
                  date: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
                };
                setCashbook((prev) => {
                  const next = [
                    paidEntry,
                    ...prev.map((c) =>
                      c && c.id === row.id
                        ? {
                            ...c,
                            type: isSupplier ? 'out' : 'in',
                            settledBy: paidId,
                            settledAtMs: Date.now(),
                          }
                        : c
                    ),
                  ];
                  persistGuestList('cashbook', next);
                  return next;
                });
                if (linkedOrderId) {
                  setOrders((prev) => {
                    const next = prev.map((o) =>
                      o.id === linkedOrderId ? { ...o, status: 'paid', debtAmount: 0, paymentMethod: 'cash' } : o
                    );
                    persistGuestList('orders', next);
                    return next;
                  });
                }
                if (matchedPartner?.id) {
                  setPartners((prev) => {
                    const next = prev.map((p) =>
                      p.id === matchedPartner.id
                        ? { ...p, debtBalance: Math.max(0, Number(p.debtBalance || 0) - Number(row.amount || 0)) }
                        : p
                    );
                    persistGuestList('partners', next);
                    return next;
                  });
                }
                logAudit('UPDATE', 'Công nợ KH & NCC', `${paidEntry.title} (${new Intl.NumberFormat('vi-VN').format(Number(row.amount) || 0)} đ)`);
                if (!isDemoMode && wsId && user?.uid) {
                  setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', paidId), {
                    ...paidEntry,
                    createdAt: serverTimestamp(),
                  }).catch(() => {});
                  if (row.rowType !== 'order' && row.id) {
                    setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', row.id), {
                      type: isSupplier ? 'out' : 'in',
                      settledBy: paidId,
                      updatedAt: serverTimestamp(),
                    }, { merge: true }).catch(() => {});
                  }
                  if (linkedOrderId) {
                    setDoc(doc(db, 'webapp_workspaces', wsId, 'orders', linkedOrderId), {
                      status: 'paid',
                      debtAmount: 0,
                      settledBy: paidId,
                      updatedAt: serverTimestamp(),
                    }, { merge: true }).catch(() => {});
                  }
                  if (matchedPartner?.id) {
                    const nextPartnerDebt = Math.max(0, Number(matchedPartner.debtBalance || 0) - Number(row.amount || 0));
                    setDoc(doc(db, 'webapp_workspaces', wsId, 'partners', matchedPartner.id), {
                      debtBalance: nextPartnerDebt,
                      updatedAt: serverTimestamp(),
                    }, { merge: true }).catch(() => {});
                  }
                }
              }}
              onGoCashbook={() => setTab('cashbook')}
            />
          )}
          {['shifts', 'shifts_checklist', 'shifts_eod'].includes(tab) && (
            <ShiftsPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              preset={preset}
              securityConfig={securityConfig}
              initialSubTab={
                tab === 'shifts_checklist'
                  ? 'checklist'
                  : tab === 'shifts_eod'
                  ? 'eod'
                  : 'shifts'
              }
              orders={orders}
              cashbook={cashbook}
              products={products}
              shifts={shifts}
              staffList={staffList}
              attendance={attendance}
              auditLogs={auditLogs}
              isDemoMode={isDemoMode}
              onSaveSubdoc={handleSaveSubdoc}
              onLogAudit={logAudit}
              onLocalCashbookAdd={handleLocalCashbookAdd}
              onLocalProductPatch={handleLocalProductPatch}
              onLocalShiftAdd={(rec) => {
                setShifts((prev) => {
                  const next = [rec, ...prev];
                  persistGuestList('shifts', next);
                  return next;
                });
                logAudit('CREATE', 'Ca làm việc', `Mở ca ${rec.id} (${rec.staffName} • Đầu két ${new Intl.NumberFormat('vi-VN').format(Number(rec.openingCash) || 0)} đ)`);
              }}
              onLocalShiftUpdate={(id, patch) => {
                setShifts((prev) => {
                  const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
                  persistGuestList('shifts', next);
                  return next;
                });
                if (patch?.status === 'closed') {
                  logAudit('UPDATE', 'Ca làm việc', `Chốt ca ${id} (Thực đếm ${new Intl.NumberFormat('vi-VN').format(Number(patch.closingCash) || 0)} đ)`);
                }
              }}
              onLocalAttendanceAdd={(rec) => setAttendance((prev) => [rec, ...prev])}
              onLocalAttendanceUpdate={(id, patch) =>
                setAttendance((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
              }
            />
          )}
          {['hr_staff', 'hr_roster', 'hr_roles'].includes(tab) && (
            <HrStaffPage
              user={user}
              wsId={wsId}
              limits={limits}
              catalogs={scopedCatalogs}
              workspace={workspace}
              roleMode={roleMode}
              initialSubTab={tab === 'hr_roles' ? 'roles' : tab === 'hr_roster' ? 'roster' : 'directory'}
              roles={roles}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onOpenTour={() => handleOpenTour('hr')}
              onOpenPricing={openSubscriptionFullscreen}
              staffList={staffList}
              rosterByWeek={rosterByWeek}
              attendance={attendance}
              cashbook={cashbook}
              activeSessions={activeSessions}
              currentDeviceId={deviceId}
              onRevokeSession={handleRemoteRevokeSession}
              rolePermissions={rolePermissions}
              onUpdateRolePermissions={handleUpdateRolePermissions}
              securityConfig={securityConfig}
              routeIntent={hrRouteIntent}
              onNavigateTab={handleNavigateTab}
              onLocalStaffAdd={(emp) => {
                setStaffList((prev) => {
                  const next = [emp, ...prev];
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_staff_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  const legacyOnly = next.filter((e) => e.status !== 'cancelled' && !e.authUid && e.provisionedBy !== 'admin_api' && !/@phone\.filedilam\.vn$/i.test(String(e.loginEmail || '')));
                  const nextMembers = syncStaffToSecurityMembers(legacyOnly, securityConfig?.staffMembers || []);
                  const nextSec = { ...securityConfig, staffMembers: nextMembers };
                  setSecurityConfig(nextSec);
                  saveSecurityConfig(wsId, nextSec);
                  if (!isDemoMode && wsId && user?.uid && !emp.authUid && emp.provisionedBy !== 'admin_api') {
                    syncWorkspaceStaffInvites({
                      ownerUid: user.uid,
                      wsId,
                      shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                      industryId,
                      staffMembers: nextMembers,
                      prevMembers: securityConfig?.staffMembers || [],
                      existingStaffList: next,
                    }).catch(() => {});
                  }
                  return next;
                });
                logAudit('CREATE', 'Nhân sự', `Thêm nhân viên ${emp.name} (${emp.id})${emp.loginEnabled ? ` • Cấp TK ${formatUserIdentity(emp.loginPhone || emp.loginEmail)}` : ''}`);
              }}
              onLocalStaffUpdate={(id, patch) => {
                const prevEmp = (staffList || []).find((e) => e.id === id);
                const oldName = prevEmp?.name || '';
                const newName = patch?.name || '';
                setStaffList((prev) => {
                  const next = prev.map((e) => (e.id === id ? { ...e, ...patch } : e));
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_staff_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  const legacyOnly = next.filter((e) => e.status !== 'cancelled' && !e.authUid && e.provisionedBy !== 'admin_api' && !/@phone\.filedilam\.vn$/i.test(String(e.loginEmail || '')));
                  const nextMembers = syncStaffToSecurityMembers(legacyOnly, securityConfig?.staffMembers || []);
                  const nextSec = { ...securityConfig, staffMembers: nextMembers };
                  setSecurityConfig(nextSec);
                  saveSecurityConfig(wsId, nextSec);
                  const targetEmp = next.find((e) => e.id === id);
                  if (!isDemoMode && wsId && user?.uid && targetEmp && !targetEmp.authUid && targetEmp.provisionedBy !== 'admin_api') {
                    syncWorkspaceStaffInvites({
                      ownerUid: user.uid,
                      wsId,
                      shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                      industryId,
                      staffMembers: nextMembers,
                      prevMembers: securityConfig?.staffMembers || [],
                      existingStaffList: next,
                    }).catch(() => {});
                  }
                  return next;
                });
                if (newName && oldName && newName !== oldName) {
                  setAttendance((prev) => {
                    const nextAtt = prev.map((a) =>
                      a.staffId === id || a.staffName === oldName ? { ...a, staffName: newName } : a
                    );
                    if (!user) {
                      try { localStorage.setItem(`fdl_guest_att_${brandScopeKey}`, JSON.stringify(nextAtt)); } catch {}
                    }
                    return nextAtt;
                  });
                  setShifts((prev) =>
                    prev.map((s) => (s.staffId === id || s.staffName === oldName ? { ...s, staffName: newName } : s))
                  );
                  setRosterByWeek((prev) => {
                    const updated = {};
                    Object.entries(prev || {}).forEach(([wk, slots]) => {
                      const nextSlots = {};
                      Object.entries(slots || {}).forEach(([k, v]) => {
                        nextSlots[k] = v === oldName ? newName : v;
                      });
                      updated[wk] = nextSlots;
                    });
                    if (!user) {
                      try { localStorage.setItem(`fdl_guest_roster_${brandScopeKey}`, JSON.stringify(updated)); } catch {}
                    }
                    return updated;
                  });
                }
                logAudit('UPDATE', 'Nhân sự', `Cập nhật hồ sơ nhân viên ${patch?.name || id}`);
              }}
              onLocalStaffDelete={(id) => {
                const targetEmp = (staffList || []).find((e) => e.id === id);
                const nowMs = Date.now();
                setStaffList((prev) => {
                  const next = prev.map((e) =>
                    e.id === id
                      ? { ...e, status: 'cancelled', active: false, loginEnabled: false, deletedAtMs: nowMs }
                      : e
                  );
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_staff_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  const legacyOnly = next.filter(
                    (e) =>
                      e.status !== 'cancelled' &&
                      !e.authUid &&
                      e.provisionedBy !== 'admin_api' &&
                      !/@phone\.filedilam\.vn$/i.test(String(e.loginEmail || ''))
                  );
                  const nextMembers = syncStaffToSecurityMembers(legacyOnly, securityConfig?.staffMembers || []);
                  const nextSec = { ...securityConfig, staffMembers: nextMembers };
                  setSecurityConfig(nextSec);
                  saveSecurityConfig(wsId, nextSec);
                  if (!isDemoMode && user?.uid && wsId) {
                    setDoc(
                      doc(db, 'webapp_workspaces', wsId, 'staff', id),
                      {
                        status: 'cancelled',
                        active: false,
                        loginEnabled: false,
                        deletedAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      },
                      { merge: true }
                    ).catch(() => {});
                    if (!targetEmp?.authUid && targetEmp?.provisionedBy !== 'admin_api') {
                      syncWorkspaceStaffInvites({
                        ownerUid: user.uid,
                        wsId,
                        shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                        industryId,
                        staffMembers: nextMembers,
                        prevMembers: securityConfig?.staffMembers || [],
                        existingStaffList: next,
                      }).catch(() => {});
                    }
                  }
                  return next;
                });
                logAudit('CANCEL', 'Nhân sự', `Ngừng làm việc nhân viên ${id}`);
              }}
              onLocalRosterChange={(weekKey, slotKey, empName) => {
                setRosterByWeek((prev) => {
                  const next = { ...prev, [weekKey]: { ...(prev[weekKey] || {}), [slotKey]: empName } };
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_roster_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  return next;
                });
              }}
              onLocalRosterWeekReplace={(weekKey, weekMap) => {
                setRosterByWeek((prev) => {
                  const next = { ...prev, [weekKey]: { ...weekMap } };
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_roster_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  return next;
                });
              }}
            />
          )}
          {['hr_payroll', 'hr_attendance'].includes(tab) && (
            <HrPayrollPage
              user={user}
              wsId={wsId}
              initialSubTab={tab === 'hr_attendance' ? 'attendance' : 'payroll'}
              staffList={staffList}
              roster={roster}
              rosterByWeek={rosterByWeek}
              attendance={attendance}
              cashbook={cashbook}
              orders={orders}
              routeIntent={hrRouteIntent}
              onNavigateTab={handleNavigateTab}
              onLocalAttendanceAdd={(rec) => {
                setAttendance((prev) => {
                  const next = [rec, ...prev];
                  persistGuestList('att', next);
                  return next;
                });
                logAudit('CREATE', 'Chấm công', `Chấm công ${rec.staffName} (${rec.dateStr} • ${rec.checkIn})`);
              }}
              onLocalAttendanceUpdate={(id, patch) => {
                setAttendance((prev) => {
                  const next = prev.map((a) => (a.id === id ? { ...a, ...patch } : a));
                  persistGuestList('att', next);
                  return next;
                });
                logAudit('UPDATE', 'Chấm công', `Cập nhật chấm công ${id}${patch.hours ? ` (${patch.hours}h)` : ''}`);
              }}
              onLocalStaffUpdate={(id, patch) => {
                setStaffList((prev) => {
                  const next = prev.map((e) => (e.id === id ? { ...e, ...patch } : e));
                  persistGuestList('staff', next);
                  return next;
                });
              }}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Bảng lương', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
            />
          )}
          {['stock_in', 'stock_out', 'stock_audit', 'stock_history', 'production'].includes(tab) && (
            <StockInPage
              mode={tab === 'production' ? 'production' : 'commerce'}
              initialSlipType={
                tab === 'stock_out'
                  ? 'XUAT'
                  : tab === 'stock_audit'
                  ? 'KIEM_KE'
                  : tab === 'stock_history'
                  ? 'HISTORY'
                  : tab === 'production'
                  ? 'SAN_XUAT'
                  : 'NHAP'
              }
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              securityConfig={securityConfig}
              isDemoMode={isDemoMode}
              products={products}
              orders={orders}
              stockIns={resolvedStockIns}
              cashbook={cashbook}
              partners={partners}
              catalogs={masterCatalogs}
              preset={preset}
              businessTypes={businessTypes}
              onOpenTour={() => handleOpenTour('inventory')}
              onGoMaterials={() => setTab('materials')}
              onGoInventory={() => setTab('inventory')}
              onNavigateTab={handleNavigateTab}
              onLocalProductPatch={handleLocalProductPatch}
              onLocalCashbookAdd={handleLocalCashbookAdd}
              onLocalStockTransfer={(record, updatedProducts = []) => {
                if (record) {
                  setStockIns((prev) => {
                    const next = [record, ...prev];
                    persistGuestList('stockins', next);
                    return next;
                  });
                }
                if (Array.isArray(updatedProducts) && updatedProducts.length > 0) {
                  const byId = new Map(updatedProducts.map((u) => [u.id, u]));
                  const patchList = (prev) => {
                    const next = prev.map((p) => {
                      const upd = byId.get(p.id);
                      return upd ? { ...p, branchStocks: upd.branchStocks, stock: upd.stock } : p;
                    });
                    return next;
                  };
                  setRawProducts((prev) => {
                    const next = patchList(prev);
                    persistGuestList('products', next);
                    return next;
                  });
                  setProducts((prev) => patchList(prev));
                }
                if (record) {
                  logAudit('CREATE', 'Điều chuyển kho CN', `Phiếu chuyển ${record.id}: ${record.productName} (${record.qty}) từ ${record.fromBranchName} sang ${record.toBranchName}`);
                }
              }}
              onLocalCancelStockIn={(rec, reversedStock, linkedCbIds = []) => {
                const isDemoSlip = isDemoRecordId(rec.id) || allDemoIds.stockIns.has(rec.id);
                setStockIns((prev) => {
                  const next = prev.map((x) =>
                    x.id === rec.id ? { ...x, status: 'cancelled', stockRestored: true } : x
                  );
                  persistGuestList('stockins', next);
                  return next;
                });
                if (rec.productId && reversedStock !== undefined) {
                  handleLocalProductPatch(rec.productId, { stock: reversedStock });
                  if (user?.uid && wsId && !isDemoMode && !isDemoSlip) {
                    setDoc(
                      doc(db, 'webapp_workspaces', wsId, 'products', rec.productId),
                      { stock: reversedStock, updatedAt: serverTimestamp() },
                      { merge: true }
                    ).catch(() => {});
                  }
                }
                if (linkedCbIds.length > 0) {
                  const idSet = new Set(linkedCbIds);
                  setCashbook((prev) => {
                    const next = prev.map((c) =>
                      idSet.has(c.id) ? { ...c, status: 'cancelled', includeInPnl: false } : c
                    );
                    persistGuestList('cashbook', next);
                    return next;
                  });
                }
                if (isDemoSlip) {
                  try {
                    const lsKey = `fdl_cancelled_demo_stockins_${wsId || 'demo'}`;
                    const prevIds = readGuestJson(lsKey, []);
                    const nextIds = Array.from(new Set([...(Array.isArray(prevIds) ? prevIds : []), rec.id]));
                    writeGuestJson(lsKey, nextIds);
                  } catch {}
                  setWorkspace((prev) => ({
                    ...(prev || {}),
                    cancelledDemoStockIds: Array.from(
                      new Set([...(Array.isArray(prev?.cancelledDemoStockIds) ? prev.cancelledDemoStockIds : []), rec.id])
                    ),
                  }));
                }
                if (user?.uid && wsId && !isDemoMode) {
                  if (isDemoSlip) {
                    setDoc(
                      doc(db, 'webapp_workspaces', wsId),
                      { cancelledDemoStockIds: arrayUnion(rec.id), updatedAt: serverTimestamp() },
                      { merge: true }
                    ).catch(() => {});
                  } else {
                    setDoc(
                      doc(db, 'webapp_workspaces', wsId, 'stock_ins', rec.id),
                      {
                        ...rec,
                        status: 'cancelled',
                        stockRestored: true,
                        cancelledAt: serverTimestamp(),
                        cancelledBy: user.uid,
                      },
                      { merge: true }
                    ).catch(() => {});
                  }
                }
                logAudit('CANCEL', tab === 'production' ? 'Sản xuất' : 'Kho hàng', `Hủy phiếu kho ${rec.id} (${rec.slipType}) — hoàn tồn kho`);
              }}
              onLocalStockIn={(rec, target, deltaQty, costVal) => {
                setStockIns((prev) => {
                  const next = [rec, ...prev];
                  persistGuestList('stockins', next);
                  return next;
                });
                logAudit('CREATE', tab === 'production' ? 'Sản xuất' : 'Kho hàng', `Lập phiếu ${rec.id} (${rec.slipType}): ${rec.productName} (${deltaQty >= 0 ? '+' : ''}${deltaQty})`);
                const patchFn = (p) =>
                  p.id === target.id
                    ? {
                        ...p,
                        stock: Math.max(0, Number(p.stock || 0) + Number(deltaQty || 0)),
                        ...(costVal !== undefined && costVal !== null ? { cost: costVal } : {}),
                      }
                    : p;
                setRawProducts((prev) => {
                  const next = prev.map(patchFn);
                  persistGuestList('products', next);
                  return next;
                });
                setProducts((prev) => prev.map(patchFn));
              }}
            />
          )}
          {tab === 'expenses' && (
            <RecurringExpensesPage
              wsId={wsId}
              industryId={industryId}
              cashbook={cashbook}
              catalogs={masterCatalogs}
              isDemoMode={isDemoMode}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Chi phí định kỳ', `Hạch toán "${entry.title}" (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onGoCashbook={() => setTab('cashbook')}
            />
          )}
          {tab === 'settings' && (
            <SimpleSettingsPage
              key={`settings_${brandScopeKey}_${settingsInitialTab}`}
              brandScopeKey={brandScopeKey}
              user={user}
              workspace={workspace}
              wsId={wsId}
              roleMode={roleMode}
              visibleIndustryIds={visibleIndustryIds}
              products={products}
              orders={orders}
              staffList={staffList}
              tier={effectiveTier}
              limits={limits}
              usage={usage}
              activeEntitlement={activeEntitlement || appEntitlement}
              productsCount={activeProductsCount}
              monthlyOrdersCount={usage?.ordersCount || 0}
              staffCount={activeStaffCount}
              devicesCount={activeDevicesCount}
              proActionsCount={proActionsCount}
              branchesCount={branchesCount}
              warehousesCount={warehousesCount}
              hasPriorPaidBaseOrder={hasPriorPaidBaseOrder}
              firstTimeBonusMonths={firstTimeBonusMonths}
              preset={preset}
              businessTypes={businessTypes}
              initialTab={settingsInitialTab}
              initialSection={settingsInitialTab}
              initialUpgradePlan={initialUpgradePlan}
              onClearUpgradePlan={() => setInitialUpgradePlan('')}
              navSeq={settingsNavSeq}
              industryId={industryId}
              catalogs={masterCatalogs}
              securityConfig={effectiveSecurityConfig}
              auditLogs={auditLogs}
              rolePermissions={rolePermissions}
              linkedEmailStatus={linkedEmailStatus}
              onOpenPricing={openSubscriptionFullscreen}
              onIncrementProAction={() => incrementProActionUsage(user)}
              onToast={showGlobalToast}
              onSignInGoogle={() => {
                if (!user) {
                  handleGuestToLogin();
                  return;
                }
                signInWithPopup(auth, googleProvider).catch(() => {});
              }}
              onNavigateTab={handleNavigateTab}
              onUpdateRolePermissions={handleUpdateRolePermissions}
              onOpenTour={handleOpenTour}
              onPosLockModeChange={(nextEnabled) => {
                setPosLockMode(Boolean(nextEnabled));
                if (nextEnabled && tab !== 'pos') {
                  setPosUnlocked(true);
                } else if (!nextEnabled) {
                  setPosUnlocked(false);
                }
              }}
              activeSessions={activeSessions}
              currentDeviceId={deviceId}
              onRevokeSession={handleRemoteRevokeSession}
              onGoHrStaff={() => setTab('hr_staff')}
              onUpdateSecurityConfig={handleUpdateSecurityConfig}
              onLogAudit={logAudit}
              onUpdateCatalogs={(nextCat) => {
                setMasterCatalogs(nextCat);
                setWorkspace((prev) => (prev ? { ...prev, masterCatalogs: nextCat } : { masterCatalogs: nextCat }));
                saveWorkspaceCatalogs(wsId, industryId, nextCat);
                if (!isDemoMode && wsId) {
                  setDoc(doc(db, 'webapp_workspaces', wsId), { masterCatalogs: nextCat }, { merge: true }).catch(() => {});
                }
                logAudit('CONFIG', 'Danh mục Hệ thống', 'Cập nhật danh mục sản phẩm / chi phí / tài khoản');
              }}
              navCatalog={orderedNavCatalog}
              navPrefs={navPrefs}
              hiddenNavSet={hiddenNavSet}
              onUpdateNavPrefs={handleUpdateNavPrefs}
              onLocalImageUpdate={handleLocalProductImage}
              onWorkspaceUpdate={(patch) => {
                setWorkspace((prev) => ({ ...(prev || {}), ...patch }));
                if (patch && (patch.shopName !== undefined || patch.name !== undefined || patch.tagline !== undefined)) {
                  const nextName = String(patch.shopName ?? patch.name ?? '').trim();
                  const scope = wsId || brandScopeKey;
                  if (nextName) {
                    try {
                      localStorage.setItem(`fdl_pos_shop_name_${scope}`, nextName);
                    } catch {}
                  }
                  setShopBrand((prev) => {
                    if (!prev) return prev;
                    const nextBrandName = nextName || prev.shopName;
                    const nextTagline = patch.tagline !== undefined ? patch.tagline : prev.tagline;
                    if (prev.shopName === nextBrandName && prev.tagline === nextTagline) return prev;
                    return { ...prev, shopName: nextBrandName, tagline: nextTagline };
                  });
                }
              }}
              onBrandChange={(nextBrand) => {
                if (nextBrand && typeof nextBrand === 'object') {
                  setShopBrand(nextBrand);
                }
              }}
              onOpenGuide={() => {
                handleOpenTour('settings', false);
              }}
              onOpenFeedback={() => setShowFeedback(true)}
              versionInfo={versionInfo}
              industryName={preset.name}
              onApplyUpdate={handleApplyUpdate}
              onSeedDemoData={async (targetIndustryId) => {
                const resolvedInd = resolveIndustryPreset(targetIndustryId || industryId).id;
                const scopeKey = wsId || brandScopeKey || 'demo';
                demoClearedRef.current = false;
                try {
                  localStorage.removeItem(`fdl_pos_demo_cleared_${scopeKey}`);
                  localStorage.removeItem(`fdl_pos_demo_cleared_${brandScopeKey}`);
                  localStorage.removeItem('fdl_pos_demo_cleared_demo');
                } catch {}
                await seedIndustryDemoData(scopeKey, resolvedInd, {
                  user,
                  isDemoMode: !user || isDemoMode,
                });
                const ds = getDemoDataset(resolvedInd);
                const extra = getExtraDemoCollections(resolvedInd);
                const mergeRealAndDemo = (prevList, demoList) => {
                  const keptReal = (Array.isArray(prevList) ? prevList : []).filter((x) => x && x.isDemo === false);
                  const taggedDemo = (Array.isArray(demoList) ? demoList : []).map((x) => ({ ...x, isDemo: true }));
                  return [...taggedDemo, ...keptReal];
                };
                setRawProducts((prev) => {
                  const next = mergeRealAndDemo(prev, ds.products);
                  if (!user) writeGuestJson(`fdl_guest_products_${brandScopeKey}`, next);
                  setProducts(next.map((p) => ({ ...p, displayName: p.displayName || p.name })));
                  return next;
                });
                setOrders((prev) => {
                  const next = mergeRealAndDemo(prev, ds.orders);
                  if (!user) writeGuestJson(`fdl_guest_orders_${brandScopeKey}`, next);
                  return next;
                });
                setCashbook((prev) => {
                  const next = mergeRealAndDemo(prev, ds.cashbook);
                  if (!user) writeGuestJson(`fdl_guest_cashbook_${brandScopeKey}`, next);
                  return next;
                });
                setShifts((prev) => {
                  const next = mergeRealAndDemo(prev, ds.shifts);
                  if (!user) writeGuestJson(`fdl_guest_shifts_${brandScopeKey}`, next);
                  return next;
                });
                setStockIns((prev) => {
                  const next = mergeRealAndDemo(prev, ds.stockIns);
                  if (!user) writeGuestJson(`fdl_guest_stockins_${brandScopeKey}`, next);
                  return next;
                });
                setAttendance((prev) => {
                  const next = mergeRealAndDemo(prev, ds.attendance);
                  if (!user) writeGuestJson(`fdl_guest_att_${brandScopeKey}`, next);
                  return next;
                });
                setStaffList((prev) => {
                  const next = mergeRealAndDemo(prev, ds.staff);
                  if (!user) writeGuestJson(`fdl_guest_staff_${brandScopeKey}`, next);
                  return next;
                });
                setPartners((prev) => {
                  const next = mergeRealAndDemo(prev, extra.partners);
                  writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, next);
                  return next;
                });
                setBookings((prev) => mergeRealAndDemo(prev, extra.bookings));
                setProductCategories((prev) => mergeRealAndDemo(prev, extra.productCategories));
                setOptionGroups((prev) => mergeRealAndDemo(prev, extra.optionGroups));
                setCombos((prev) => mergeRealAndDemo(prev, extra.combos));
                setPriceBooks((prev) => mergeRealAndDemo(prev, extra.priceBooks));
                setCustomerGroups((prev) => mergeRealAndDemo(prev, extra.customerGroups));
                setCashbookCategories((prev) => mergeRealAndDemo(prev, extra.cashbookCategories));
                if (extra.loyaltyConfig) setLoyaltyConfig({ ...extra.loyaltyConfig, isDemo: true });
                if (ds.roster) {
                  const nextRoster = { default: { ...ds.roster, isDemo: true } };
                  setRosterByWeek(nextRoster);
                  if (!user) writeGuestJson(`fdl_guest_roster_${brandScopeKey}`, nextRoster);
                }
                setModuleCollections((prev) => {
                  const nextMods = {};
                  for (const modSub of NEW_MODULE_SUBCOL_KEYS) {
                    nextMods[modSub] = mergeRealAndDemo(prev?.[modSub], extra[modSub]);
                  }
                  return nextMods;
                });
                const keptPromos = (effectivePromotions || []).filter((p) => p && p.isDemo === false);
                const seededPromos = (extra.promotions || []).map((p) => ({ ...p, isDemo: true }));
                const nextPromos = [...keptPromos, ...seededPromos];
                try {
                  localStorage.setItem(`fdl_pos_promotions_${wsId || 'demo'}`, JSON.stringify(nextPromos));
                } catch {}
                setWorkspace((prev) => ({ ...(prev || {}), demoCleared: false, promotions: nextPromos }));
              }}
              onClearDemoData={async () => {
                demoClearedRef.current = true;
                try {
                  localStorage.setItem(`fdl_pos_demo_cleared_${wsId || 'demo'}`, '1');
                  if (!user) {
                    localStorage.setItem(`fdl_pos_demo_cleared_${brandScopeKey}`, '1');
                    if (!isUrlIndustryActive) {
                      localStorage.setItem('fdl_pos_demo_cleared_demo', '1');
                    }
                  }
                  saveDemoSubcollection(brandScopeKey, 'bookings', []);
                  saveDemoSubcollection(brandScopeKey, 'kitchen_tickets', []);
                  saveDemoSubcollection(brandScopeKey, 'productCategories', []);
                  saveDemoSubcollection(brandScopeKey, 'optionGroups', []);
                  saveDemoSubcollection(brandScopeKey, 'combos', []);
                  saveDemoSubcollection(brandScopeKey, 'priceBooks', []);
                  for (const modSub of NEW_MODULE_SUBCOL_KEYS) {
                    const realOnly = (Array.isArray(moduleCollections?.[modSub]) ? moduleCollections[modSub] : []).filter(
                      (x) => x && x.isDemo === false
                    );
                    saveDemoSubcollection(brandScopeKey, modSub, realOnly);
                  }
                  localStorage.setItem(`fdl_recurring_expenses_${wsId || 'demo'}_${industryId || 'core'}`, '[]');
                } catch {}
                setModuleCollections((prev) => {
                  const next = {};
                  for (const modSub of NEW_MODULE_SUBCOL_KEYS) {
                    next[modSub] = (Array.isArray(prev?.[modSub]) ? prev[modSub] : []).filter(
                      (x) => x && x.isDemo === false
                    );
                  }
                  return next;
                });
                setBookings((prev) => prev.filter((x) => !isDemoRecord(x, 'booking')));
                setKitchenTickets((prev) => prev.filter((x) => x?.isDemo === false));
                setCombos((prev) => prev.filter((x) => !isDemoRecord(x, 'combo')));
                setProductCategories((prev) =>
                  prev.filter((x) => x?.isDemo === false || (x?.isDemo !== true && !/^CAT-910/i.test(String(x?.id || ''))))
                );
                setOptionGroups((prev) =>
                  prev.filter((x) => x?.isDemo === false || (x?.isDemo !== true && !/^OPT-910/i.test(String(x?.id || ''))))
                );
                setPriceBooks((prev) =>
                  prev.filter((x) => x?.isDemo === false || (x?.isDemo !== true && !/^PRB-910/i.test(String(x?.id || ''))))
                );
                setRawProducts((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'product', allDemoIds.prods));
                  if (!user) writeGuestJson(`fdl_guest_products_${brandScopeKey}`, next);
                  return next;
                });
                setProducts((prev) => prev.filter((x) => !isDemoRecord(x, 'product', allDemoIds.prods)));
                setOrders((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'order', allDemoIds.orders));
                  if (!user) writeGuestJson(`fdl_guest_orders_${brandScopeKey}`, next);
                  return next;
                });
                setCashbook((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'cashbook', allDemoIds.cashbook));
                  if (!user) writeGuestJson(`fdl_guest_cashbook_${brandScopeKey}`, next);
                  return next;
                });
                setShifts((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'shift', allDemoIds.shifts));
                  if (!user) writeGuestJson(`fdl_guest_shifts_${brandScopeKey}`, next);
                  return next;
                });
                setStockIns((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'stockIn', allDemoIds.stockIns));
                  if (!user) writeGuestJson(`fdl_guest_stockins_${brandScopeKey}`, next);
                  return next;
                });
                setAttendance((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'attendance', allDemoIds.attendance));
                  if (!user) writeGuestJson(`fdl_guest_att_${brandScopeKey}`, next);
                  return next;
                });
                setStaffList((prev) => {
                  const next = prev.filter((x) => !isDemoRecord(x, 'staff'));
                  if (!user) writeGuestJson(`fdl_guest_staff_${brandScopeKey}`, next);
                  return next;
                });
                setPartners((prev) => {
                  const next = prev.filter((p) => !isDemoRecord(p, 'partner'));
                  writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, next);
                  return next;
                });
                const nextPromos = (effectivePromotions || []).filter((p) => !isDemoRecord(p, 'promotion'));
                try {
                  localStorage.setItem(`fdl_pos_promotions_${wsId || 'demo'}`, JSON.stringify(nextPromos));
                } catch {}
                setRosterByWeek({});
                if (!user) writeGuestJson(`fdl_guest_roster_${brandScopeKey}`, {});
                setWorkspace((prev) => ({ ...(prev || {}), demoCleared: true, promotions: nextPromos }));
                if (!isDemoMode && wsId) {
                  await clearWorkspaceDemoData(wsId);
                }
              }}
            />
          )}
          {tab === 'production_orders' && (
            <ProductionOrdersPage
              user={user}
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              products={products}
              productionOrders={moduleCollections.production_orders || []}
              branches={locationList}
              staffList={staffList}
              onLocalOrderSave={(savedOrder) => {
                if (!savedOrder?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.production_orders) ? prev.production_orders : [];
                  const exists = cur.some((x) => x?.id === savedOrder.id);
                  const next = exists
                    ? cur.map((x) => (x?.id === savedOrder.id ? { ...x, ...savedOrder } : x))
                    : [savedOrder, ...cur];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'production_orders', next);
                  return { ...(prev || {}), production_orders: next };
                });
                logAudit('UPDATE', 'Lệnh sản xuất', `Lưu lệnh ${savedOrder.id} (${savedOrder.productName || ''})`);
              }}
              onLocalOrderDelete={(orderId) => handleDeleteSubdoc('production_orders', orderId)}
              onLocalProductsPatch={handleLocalProductsBatchPatch}
              onLocalCashbookAdd={handleLocalCashbookAdd}
              onToast={showGlobalToast}
            />
          )}
          {tab === 'branch_transfer' && (
            <BranchTransferPage
              user={user}
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              products={products}
              branches={locationList}
              branchTransfers={moduleCollections.branch_transfers || []}
              stockIns={resolvedStockIns}
              activeBranchId={workspace?.activeBranchId || locationList[0]?.id || 'KHO-100001'}
              onLocalTransferSave={(savedTrf) => {
                if (!savedTrf?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.branch_transfers) ? prev.branch_transfers : [];
                  const exists = cur.some((x) => x?.id === savedTrf.id);
                  const next = exists
                    ? cur.map((x) => (x?.id === savedTrf.id ? { ...x, ...savedTrf } : x))
                    : [savedTrf, ...cur];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'branch_transfers', next);
                  return { ...(prev || {}), branch_transfers: next };
                });
                logAudit('UPDATE', 'Chuyển kho CN', `Lưu phiếu chuyển ${savedTrf.id}`);
              }}
              onLocalStockInAdd={(rec) => {
                if (!rec) return;
                setStockIns((prev) => {
                  const next = [rec, ...prev.filter((s) => s?.id !== rec.id)];
                  persistGuestList('stockins', next);
                  return next;
                });
              }}
              onLocalProductsPatch={handleLocalProductsBatchPatch}
              onToast={showGlobalToast}
            />
          )}
          {tab === 'variants_matrix' && (
            <VariantsMatrixPage
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              products={products}
              onLocalProductsPatch={handleLocalProductsBatchPatch}
              onToast={showGlobalToast}
            />
          )}
          {tab === 'lot_expiry' && (
            <LotExpiryPage
              user={user}
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              products={products}
              orders={orders}
              productLots={moduleCollections.product_lots || []}
              lossAdjustments={moduleCollections.loss_adjustments || []}
              onLocalLotSave={(savedLot) => {
                if (!savedLot?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.product_lots) ? prev.product_lots : [];
                  const exists = cur.some((x) => x?.id === savedLot.id);
                  const next = exists
                    ? cur.map((x) => (x?.id === savedLot.id ? { ...x, ...savedLot } : x))
                    : [savedLot, ...cur];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'product_lots', next);
                  return { ...(prev || {}), product_lots: next };
                });
              }}
              onLocalProductPatch={handleLocalProductsBatchPatch}
              onLocalLossAdjustmentAdd={(adj) => {
                if (!adj?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.loss_adjustments) ? prev.loss_adjustments : [];
                  const next = [adj, ...cur.filter((x) => x?.id !== adj.id)];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'loss_adjustments', next);
                  return { ...(prev || {}), loss_adjustments: next };
                });
              }}
              onPromotionCreate={async (promo) => {
                if (!promo?.id) return;
                const nextPromos = [promo, ...(effectivePromotions || []).filter((p) => p?.id !== promo.id)];
                try {
                  localStorage.setItem(`fdl_pos_promotions_${wsId || 'demo'}`, JSON.stringify(nextPromos));
                } catch {}
                setWorkspace((prev) => ({ ...(prev || {}), promotions: nextPromos }));
                if (!isDemoMode && wsId && user?.uid) {
                  await setDoc(
                    doc(db, 'webapp_workspaces', wsId),
                    { promotions: nextPromos, updatedAt: serverTimestamp() },
                    { merge: true }
                  );
                }
                logAudit('CREATE', 'Khuyến mãi', `Tạo khuyến mãi xả hàng ${promo.label || promo.id}`);
              }}
              onToast={showGlobalToast}
            />
          )}
          {tab === 'loss_adjustments' && (
            <WeightPricingPage
              user={user}
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              products={products}
              lossAdjustments={moduleCollections.loss_adjustments || []}
              onLocalLossAdjustmentAdd={(adj) => {
                if (!adj?.id) return;
                setModuleCollections((prev) => {
                  const cur = Array.isArray(prev?.loss_adjustments) ? prev.loss_adjustments : [];
                  const next = [adj, ...cur.filter((x) => x?.id !== adj.id)];
                  if (!user) saveDemoSubcollection(brandScopeKey, 'loss_adjustments', next);
                  return { ...(prev || {}), loss_adjustments: next };
                });
                logAudit('CREATE', 'Sơ chế & Hao hụt', `Ghi nhận phiếu ${adj.id}`);
              }}
              onLocalProductsPatch={handleLocalProductsBatchPatch}
              onToast={showGlobalToast}
            />
          )}
          {tab === 'service_packages' && (
            <ServicePackagesPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              isDemoMode={isDemoMode}
              preset={preset}
              industryId={industryId}
              servicePackages={moduleCollections.service_packages || []}
              moduleCollections={moduleCollections}
              partners={partners}
              products={products}
              staffList={staffList}
              shopBrand={shopBrand}
              onSaveSubdoc={handleSaveSubdoc}
              onOpenTour={() => handleOpenTour('service_packages')}
              onLogAudit={logAudit}
              onToast={showGlobalToast}
            />
          )}
          {tab === 'serial_warranty' && (
            <SerialWarrantyPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              isDemoMode={isDemoMode}
              preset={preset}
              industryId={industryId}
              products={products}
              partners={partners}
              staffList={staffList}
              moduleCollections={moduleCollections}
              onSaveSubdoc={handleSaveSubdoc}
              onOpenTour={() => handleOpenTour('serial_warranty')}
              onLogAudit={logAudit}
              onToast={showGlobalToast}
            />
          )}
          {['rental_contracts', 'rental_schedule', 'post_production'].includes(tab) && (
            <ContractsRentalPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              isDemoMode={isDemoMode}
              roleMode={roleMode}
              mode={tab === 'rental_schedule' ? 'schedule' : tab === 'post_production' ? 'post_production' : 'contracts'}
              contracts={moduleCollections.contracts || []}
              rentalHandovers={moduleCollections.rental_handovers || []}
              postProduction={moduleCollections.post_production || []}
              products={products}
              partners={partners}
              staffList={staffList}
              cashbook={cashbook}
              onSaveContract={async ({ contract, existingHandovers }) => {
                const res = await saveContractTransaction({
                  user,
                  wsId,
                  contract,
                  existingHandovers,
                  autoCreatePrepOrder: true,
                  isDemoMode,
                });
                const saved = res?.contract || contract;
                if (saved?.id) {
                  setModuleCollections((prev) => {
                    const cur = Array.isArray(prev?.contracts) ? prev.contracts : [];
                    const exists = cur.some((c) => c?.id === saved.id);
                    const next = exists
                      ? cur.map((c) => (c?.id === saved.id ? { ...c, ...saved } : c))
                      : [saved, ...cur];
                    if (!user) saveDemoSubcollection(brandScopeKey, 'contracts', next);
                    return { ...(prev || {}), contracts: next };
                  });
                }
                if (res?.prepOrder?.id) {
                  setOrders((prev) => {
                    const exists = prev.some((o) => o?.id === res.prepOrder.id);
                    const next = exists ? prev : [res.prepOrder, ...prev];
                    persistGuestList('orders', next);
                    return next;
                  });
                }
                const paidMilestones = Array.isArray(saved?.paymentMilestones)
                  ? saved.paymentMilestones.filter((m) => m.status === 'paid' && Number(m.amount) > 0)
                  : [];
                if (paidMilestones.length > 0 && (!user || isDemoMode)) {
                  const now = new Date();
                  const todayIso = getTodayKey(now);
                  const todayVn = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
                  for (const ms of paidMilestones) {
                    if (!ms.txnId) {
                      const txnId = generateRecordId('TXN');
                      ms.txnId = txnId;
                      handleLocalCashbookAdd({
                        id: txnId,
                        isDemo: false,
                        active: true,
                        type: 'in',
                        source: 'contract_milestone',
                        includeInPnl: false,
                        category: 'Thu tiền hợp đồng',
                        refContractId: saved.id,
                        title: `Thu ${ms.name || 'đợt thanh toán'} — HĐ ${saved.id}`,
                        partner: saved.customerName || saved.customerPhone || 'Khách hợp đồng',
                        phone: saved.customerPhone || '',
                        paymentMethod: ms.paymentMethod || 'cash',
                        amount: ms.amount,
                        date: todayIso,
                        dateStr: todayVn,
                      });
                    }
                  }
                }
                if (saved?.contractType === 'SERVICE' && Array.isArray(saved.items) && (!user || isDemoMode)) {
                  const events = Array.isArray(saved.events) ? saved.events : [];
                  const newHandovers = [];
                  saved.items.forEach((it) => {
                    if (!it?.productId) return;
                    const evt = events.find((e) => e.id === it.eventId) || events[0];
                    const pDate = it.pickupDate || evt?.pickupDate || evt?.eventDate || '';
                    const rDate = it.returnDate || evt?.returnDate || evt?.eventDate || pDate;
                    if (!pDate) return;
                    newHandovers.push({
                      id: generateRecordId('RNT'),
                      isDemo: false,
                      active: true,
                      contractId: saved.id,
                      customerId: saved.customerId || '',
                      customerName: saved.customerName || '',
                      customerPhone: saved.customerPhone || '',
                      productId: it.productId,
                      productName: it.name || 'Đồ cho thuê',
                      pickupDate: pDate,
                      returnDate: rDate || pDate,
                      status: 'reserved',
                    });
                  });
                  if (newHandovers.length > 0) {
                    setModuleCollections((prev) => {
                      const cur = Array.isArray(prev?.rental_handovers) ? prev.rental_handovers : [];
                      const next = [...newHandovers, ...cur];
                      if (!user) saveDemoSubcollection(brandScopeKey, 'rental_handovers', next);
                      return { ...(prev || {}), rental_handovers: next };
                    });
                  }
                }
                logAudit('UPDATE', 'Hợp đồng & Cho thuê', `Lưu hợp đồng ${saved?.id || ''}`);
                return res;
              }}
              onSaveHandover={async ({ handover, existingHandovers }) => {
                const res = await saveRentalHandoverTransaction({
                  wsId,
                  handover,
                  existingHandovers,
                  isDemoMode,
                });
                const saved = res?.handover || handover;
                if (saved?.id) {
                  setModuleCollections((prev) => {
                    const cur = Array.isArray(prev?.rental_handovers) ? prev.rental_handovers : [];
                    const exists = cur.some((h) => h?.id === saved.id);
                    const next = exists
                      ? cur.map((h) => (h?.id === saved.id ? { ...h, ...saved } : h))
                      : [saved, ...cur];
                    if (!user) saveDemoSubcollection(brandScopeKey, 'rental_handovers', next);
                    return { ...(prev || {}), rental_handovers: next };
                  });
                }
                logAudit('UPDATE', 'Lịch thuê & Bàn giao', `Cập nhật phiếu ${saved?.id || ''}`);
                return res;
              }}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onToast={showGlobalToast}
              onOpenTour={() => handleOpenTour(tab)}
            />
          )}
          {tab === 'fleet_consignment' && (
            <FleetConsignmentPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              isDemoMode={isDemoMode}
              orders={orders}
              products={products}
              partners={partners}
              staffList={staffList}
              tripManifests={moduleCollections.trip_manifests || []}
              waybills={moduleCollections.waybills || []}
              vehicleProfiles={moduleCollections.vehicle_profiles || []}
              cashbook={cashbook}
              onSaveSubdoc={handleSaveSubdoc}
              onSaveOrder={(newOrd) => handleSaveSubdoc('orders', newOrd)}
              onCreateTripManifest={async (payload) => {
                const res = await createTripManifestTransaction({
                  user,
                  wsId,
                  ...payload,
                  branchId: workspace?.activeBranchId || locationList[0]?.id || '',
                  isDemoMode,
                });
                if (res?.txnEntry) {
                  handleLocalCashbookAdd(res.txnEntry);
                }
                if (res?.tripManifestId && Array.isArray(payload?.orderIds) && payload.orderIds.length > 0) {
                  const idSet = new Set(payload.orderIds);
                  setOrders((prev) => {
                    const next = prev.map((o) =>
                      idSet.has(o.id)
                        ? {
                            ...o,
                            tripManifestId: res.tripManifestId,
                            ...(payload.driverName ? { tripDriverName: payload.driverName } : {}),
                            ...(payload.vehiclePlate ? { tripVehiclePlate: payload.vehiclePlate } : {}),
                            ...(payload.routeName ? { tripRouteName: payload.routeName } : {}),
                          }
                        : o
                    );
                    persistGuestList('orders', next);
                    return next;
                  });
                }
                logAudit('CREATE', 'Chuyến xe & Đối soát', `Lập chuyến ${res?.tripManifestId || ''}`);
                return res;
              }}
              onRecordDeliveryBatch={async ({ order, batch }) => {
                const res = await recordOrderDeliveryBatch({
                  user,
                  wsId,
                  order,
                  batch,
                  isDemoMode,
                });
                if (order?.id && res) {
                  setOrders((prev) => {
                    const next = prev.map((o) =>
                      o.id === order.id
                        ? {
                            ...o,
                            deliveryBatches: res.deliveryBatches || o.deliveryBatches,
                            shippingStatus: res.shippingStatus || o.shippingStatus,
                          }
                        : o
                    );
                    persistGuestList('orders', next);
                    return next;
                  });
                }
                if (res?.batch?.id) {
                  setModuleCollections((prev) => {
                    const cur = Array.isArray(prev?.delivery_batches) ? prev.delivery_batches : [];
                    const batchDoc = {
                      ...res.batch,
                      orderId: order?.id || '',
                      customerName: order?.customerName || '',
                      customerPhone: order?.customerPhone || '',
                      status: 'completed',
                      active: true,
                      isDemo: false,
                    };
                    const next = [batchDoc, ...cur.filter((x) => x?.id !== batchDoc.id)];
                    if (!user) saveDemoSubcollection(brandScopeKey, 'delivery_batches', next);
                    return { ...(prev || {}), delivery_batches: next };
                  });
                }
                logAudit('UPDATE', 'Giao hàng nhiều đợt', `Ghi nhận ${res?.batch?.id || ''} cho đơn ${order?.id || ''}`);
                return res;
              }}
              onToast={showGlobalToast}
              onOpenTour={() => handleOpenTour('fleet_consignment')}
            />
          )}
          {tab === 'utility_billing' && (
            <UtilityBillingPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              shopBrand={shopBrand}
              isDemoMode={isDemoMode}
              roleMode={roleMode}
              roomUnits={moduleCollections.room_units || []}
              utilityReadings={moduleCollections.utility_readings || []}
              contracts={moduleCollections.contracts || []}
              onSaveSubdoc={handleSaveSubdoc}
              onDeleteSubdoc={handleDeleteSubdoc}
              onSaveUtilityBillsBatch={async ({ readings, createDebtOrders }) => {
                const res = await saveUtilityBillsBatchTransaction({
                  user,
                  wsId,
                  readings,
                  createDebtOrders,
                  isDemoMode,
                });
                const savedReadings = Array.isArray(res?.savedReadings) ? res.savedReadings : [];
                const generatedOrders = Array.isArray(res?.generatedOrders) ? res.generatedOrders : [];
                if (savedReadings.length > 0) {
                  setModuleCollections((prev) => {
                    const curUtl = Array.isArray(prev?.utility_readings) ? prev.utility_readings : [];
                    const utlMap = new Map(curUtl.map((x) => [x.id, x]));
                    savedReadings.forEach((s) => utlMap.set(s.id, s));
                    const nextUtl = Array.from(utlMap.values());

                    const curRooms = Array.isArray(prev?.room_units) ? prev.room_units : [];
                    const nextRooms = curRooms.map((rm) => {
                      const match = savedReadings.find((s) => s.roomId === rm.id);
                      return match
                        ? {
                            ...rm,
                            lastElectricReading: match.electricEnd,
                            lastWaterReading: match.waterEnd,
                          }
                        : rm;
                    });
                    if (!user) {
                      saveDemoSubcollection(brandScopeKey, 'utility_readings', nextUtl);
                      saveDemoSubcollection(brandScopeKey, 'room_units', nextRooms);
                    }
                    return { ...(prev || {}), utility_readings: nextUtl, room_units: nextRooms };
                  });
                }
                if (generatedOrders.length > 0) {
                  setOrders((prev) => {
                    const existingIds = new Set(prev.map((o) => o?.id));
                    const fresh = generatedOrders.filter((o) => !existingIds.has(o.id));
                    const next = [...fresh, ...prev];
                    persistGuestList('orders', next);
                    return next;
                  });
                  if (!user || isDemoMode) {
                    generatedOrders.forEach((ord) => {
                      handleLocalCashbookAdd({
                        id: generateRecordId('DEB'),
                        isDemo: false,
                        type: 'debt',
                        debtType: 'customer',
                        title: `Phiếu thu ${ord.items?.[0]?.name || ord.id}`,
                        partner: ord.customerName,
                        phone: ord.customerPhone,
                        refOrderId: ord.id,
                        orderId: ord.id,
                        amount: ord.total,
                        date: ord.date,
                        dateStr: ord.dateStr,
                        time: ord.timeStr,
                      });
                    });
                  }
                }
                logAudit('CREATE', 'Chốt Điện – Nước', `Chốt ${savedReadings.length} hóa đơn điện nước`);
                return res;
              }}
              onCollectUtilityPayment={async (updatedReading) => {
                if (!updatedReading?.id) return;
                await handleSaveSubdoc('utility_readings', updatedReading);
                const now = new Date();
                const todayIso = getTodayKey(now);
                const todayVn = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
                const txn = {
                  id: generateRecordId('TXN'),
                  isDemo: false,
                  active: true,
                  type: 'in',
                  source: 'utility_billing',
                  includeInPnl: true,
                  category: 'Thu tiền phòng & Điện nước',
                  refUtilityId: updatedReading.id,
                  refOrderId: updatedReading.orderId || '',
                  title: `Thu tiền ${updatedReading.roomName || ''} (${updatedReading.monthKey || ''})`,
                  partner: updatedReading.tenantName || updatedReading.roomName || 'Khách thuê',
                  phone: updatedReading.tenantPhone || '',
                  paymentMethod: 'vietqr',
                  amount: Math.max(0, Number(updatedReading.totalAmount) || 0),
                  date: todayIso,
                  dateStr: todayVn,
                };
                await handleSaveSubdoc('cashbook', txn);
                if (updatedReading.orderId) {
                  const targetOrd = (orders || []).find((o) => o?.id === updatedReading.orderId);
                  if (targetOrd) {
                    await handleSaveSubdoc('orders', {
                      ...targetOrd,
                      status: 'paid',
                      debtAmount: 0,
                      paidAmount: Math.max(0, Number(updatedReading.totalAmount) || Number(targetOrd.total) || 0),
                      paymentMethod: 'vietqr',
                    });
                  }
                }
                logAudit('UPDATE', 'Thu tiền Phòng & Điện – Nước', `Gạch nợ ${updatedReading.roomName || updatedReading.id}`);
              }}
              onToast={showGlobalToast}
              onOpenTour={() => handleOpenTour('utility_billing')}
            />
          )}
          </TabErrorBoundary>
            </main>
          </div>

          {tab !== 'pos' && tab !== 'kitchen' && roleMode !== 'kitchen' && (
            <MobileBottomBar
              tab={tab}
              onSelectTab={handleNavigateTab}
              onOpenMenu={() => setMobileNavOpen(true)}
              roleMode={roleMode}
              rolePermissions={rolePermissions}
              preset={preset}
              industryId={industryId}
              businessTypes={businessTypes}
              hiddenNavSet={hiddenNavSet}
              navPrefs={navPrefs}
              enableKitchenFlow={enableKitchenFlow}
            />
          )}
        </>
      )}

      {reprintOrder && (
        <ReceiptModal
          order={reprintOrder}
          docType={reprintDocType || resolveOrderPrintDocType(reprintOrder)}
          workspace={workspace}
          catalogs={masterCatalogs}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => {
            setReprintOrder(null);
            setReprintDocType('');
          }}
        />
      )}

      <SideDrawer
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Hướng dẫn sử dụng (HDSD)"
        subtitle="Tài liệu vận hành nhanh cho Chủ cửa hàng, Quản lý & Thu ngân"
        widthClass="max-w-2xl"
        footer={
          <div className="w-full flex items-center justify-between gap-2 flex-wrap">
            <a
              href="https://zalo.me/0938134576"
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
              <span>Hỗ trợ Zalo 0938.134.576</span>
            </a>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowGuide(false);
                  setShowFeedback(true);
                }}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-slate-500" />
                <span>Gửi góp ý</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="border-b border-slate-200 flex items-center gap-4 overflow-x-auto no-scrollbar">
            {[
              { id: 'quickstart', label: '1. Bắt đầu 5 phút' },
              { id: 'roles', label: '2. Phân việc nhân viên' },
              { id: 'modules', label: '3. Các phân hệ chính' },
              { id: 'faq', label: '4. Hỏi đáp nhanh' },
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGuideSection(g.id)}
                className={`pb-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
                  guideSection === g.id
                    ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                    : 'border-transparent text-slate-700 hover:text-slate-900'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {guideSection === 'quickstart' && (
            <div className="divide-y divide-slate-100 text-xs font-light text-slate-900 leading-relaxed">
              <div className="pb-3">
                <div className="font-semibold text-slate-900">Bước 1 — Nhập thông tin cửa hàng &amp; VietQR</div>
                <p className="mt-1">Vào <strong className="font-medium">Cài đặt cửa hàng</strong> để điền tên shop, hotline, địa chỉ in bill và số tài khoản ngân hàng VietQR.</p>
              </div>
              <div className="py-3">
                <div className="font-semibold text-slate-900">Bước 2 — Khai báo hàng hóa &amp; Định lượng (BOM)</div>
                <p className="mt-1">Vào <strong className="font-medium">Hàng hóa</strong> để thêm sản phẩm, giá bán, giá vốn hoặc gắn nguyên liệu để phần mềm tự trừ kho khi bán.</p>
              </div>
              <div className="py-3">
                <div className="font-semibold text-slate-900">Bước 3 — Cấp tài khoản SĐT + Mật khẩu cho nhân viên</div>
                <p className="mt-1">Vào <strong className="font-medium">Nhân sự / Nhân viên &amp; Lịch ca</strong>, bật cấp quyền đăng nhập bằng SĐT và mật khẩu khởi tạo cho Thu ngân / Quản lý.</p>
              </div>
              <div className="pt-3">
                <div className="font-semibold text-slate-900">Bước 4 — Bán hàng trên POS &amp; Xem Lời / Lỗ cuối ngày</div>
                <p className="mt-1">Bấm nút <strong className="font-medium">Bán hàng (POS)</strong> trên góc trái để lên đơn trong 0 giây, in bill K58/K80 và xem lãi ròng thực tế tại <strong className="font-medium">Báo cáo</strong>.</p>
              </div>
            </div>
          )}

          {guideSection === 'roles' && (
            <div className="divide-y divide-slate-100 text-xs font-light text-slate-900 leading-relaxed">
              <div className="pb-3 space-y-1">
                <div className="font-semibold text-slate-900">Thu ngân</div>
                <p>Đăng nhập bằng SĐT + mật khẩu do Chủ tiệm cấp. Mở/chốt ca két, bán hàng POS, tạo mã VietQR và in hóa đơn.</p>
              </div>
              <div className="py-3 space-y-1">
                <div className="font-semibold text-slate-900">Quản lý</div>
                <p>Theo dõi đơn hàng, đối soát COD, nhập/xuất kho, xếp lịch ca tuần và xử lý tác vụ theo Ma trận phân quyền.</p>
              </div>
              <div className="pt-3 space-y-1">
                <div className="font-semibold text-slate-900">Chủ cửa hàng</div>
                <p>Toàn quyền xem Báo cáo Lời / Lỗ, Sổ Thu – Chi, bảng lương, cài đặt GPS cửa hàng, khóa/thu hồi tài khoản nhân viên.</p>
              </div>
            </div>
          )}

          {guideSection === 'modules' && (
            <div className="divide-y divide-slate-100 text-xs font-light text-slate-900 leading-relaxed">
              {[
                ['Bán hàng (POS)', 'Màn hình bán hàng toàn màn hình với 3 chế độ: Bán nhanh, Bán thường, Bán giao hàng.'],
                ['Hàng hóa & Định lượng BOM', 'Quản lý thành phẩm, nguyên vật liệu và tự động trừ kho theo công thức.'],
                ['Đơn hàng & Ca làm việc', 'Xem lại hóa đơn cũ, đối soát COD, trả hàng và kiểm đếm tiền két bàn giao ca.'],
                ['Tài chính & Báo cáo', 'Sổ Thu – Chi, chi phí định kỳ, công nợ khách hàng / NCC và biểu đồ Lời / Lỗ.'],
              ].map(([title, desc]) => (
                <div key={title} className="py-2.5">
                  <div className="font-semibold text-slate-900">{title}</div>
                  <p className="mt-0.5 font-light text-slate-900">{desc}</p>
                </div>
              ))}
            </div>
          )}

          {guideSection === 'faq' && (
            <div className="divide-y divide-slate-100 text-xs font-light text-slate-900 leading-relaxed">
              <div className="pb-3">
                <div className="font-semibold text-slate-900">Nhân viên quên mật khẩu thì xử lý thế nào?</div>
                <p className="mt-1">Chủ cửa hàng vào <strong className="font-medium">Nhân sự / Nhân viên &amp; Lịch ca</strong> / bấm menu 3 chấm ở dòng nhân viên đó / chọn <strong className="font-medium">Đổi mật khẩu</strong>. Nếu nhân viên đã liên kết Gmail thật trong <strong className="font-medium">Tài khoản của tôi</strong>, có thể tự bấm <strong className="font-medium">Quên mật khẩu?</strong> ở màn đăng nhập.</p>
              </div>
              <div className="py-3">
                <div className="font-semibold text-slate-900">Làm sao xóa dữ liệu mẫu ban đầu?</div>
                <p className="mt-1">Vào <strong className="font-medium">Thiết lập / Phân quyền &amp; Bảo mật</strong> / bấm <strong className="font-medium">Xóa hết dữ liệu mẫu</strong>.</p>
              </div>
              <div className="pt-3">
                <div className="font-semibold text-slate-900">Cần hỗ trợ kỹ thuật trực tiếp 1-1?</div>
                <p className="mt-1">Liên hệ Zalo / Hotline chính thức của FILE ĐI LÀM: <strong className="font-mono font-medium text-slate-900">0938.134.576</strong>.</p>
              </div>
            </div>
          )}
        </div>
      </SideDrawer>

      {showFeedback && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowFeedback(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Gửi góp ý cải tiến"
        >
          <form
            onSubmit={handleSendFeedback}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold font-heading text-slate-900">Gửi góp ý cải tiến</h3>
                <p className="text-xs font-light text-slate-900 mt-0.5">
                  Nhắn trực tiếp tính năng bạn cần để đội ngũ File Đi Làm cải tiến
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFeedback(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {fbSent ? (
                <div className="py-4 text-center space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--fdl-primary-text)]">
                    <span className="w-2 h-2 rounded-full bg-[var(--fdl-primary)]" />
                    <span>Đã gửi góp ý thành công</span>
                  </div>
                  <p className="text-xs font-light text-slate-900">
                    Cảm ơn bạn! Góp ý đã được ghi nhận và gửi trực tiếp tới đội ngũ File Đi Làm.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Chọn tính năng bạn muốn góp ý
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {FEEDBACK_TOPICS.map((topic) => {
                        const selected = fbTopics.includes(topic);
                        return (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => handleToggleFbTopic(topic)}
                            className={`h-8 px-3 rounded-lg text-xs font-medium border transition ${
                              selected
                                ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {topic}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Chi tiết góp ý của bạn
                    </label>
                    <textarea
                      rows={4}
                      value={fbText}
                      onChange={(e) => setFbText(e.target.value)}
                      placeholder="Chia sẻ điều bạn muốn cải thiện hoặc tính năng cần bổ sung..."
                      className="w-full p-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Số điện thoại / Zalo để liên hệ khi cần
                    </label>
                    <input
                      type="tel"
                      value={fbPhone}
                      onChange={(e) => setFbPhone(e.target.value)}
                      placeholder="0938 134 576"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-center text-xs font-light text-slate-900">
                    Cần hỗ trợ gấp? Nhắn Zalo{' '}
                    <a href="https://zalo.me/0938134576" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--fdl-primary-text)] hover:underline">
                      0938 134 576
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/60 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowFeedback(false)}
                className="px-4 h-9 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                Đóng
              </button>
              {!fbSent && (
                <button
                  type="submit"
                  disabled={fbSubmitting || (!fbText.trim() && fbTopics.length === 0)}
                  className="px-5 h-9 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  {fbSubmitting ? 'Đang gửi...' : 'Gửi góp ý'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
      {gpsStatus.checked && !gpsStatus.allowed && roleMode !== 'owner' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-600">Giới hạn vị trí làm việc (GPS)</div>
              <h3 className="text-base font-bold text-slate-900">Bạn đang ở ngoài phạm vi cửa hàng</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {gpsStatus.error ||
                  `Vị trí hiện tại cách "${gpsStatus.nearestName}" khoảng ${gpsStatus.distance}m. Chủ tiệm đã bật khóa chỉ cho phép thao tác tại cửa hàng.`}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Kiểm tra lại GPS
              </button>
              <button
                type="button"
                onClick={handleFullSignOut}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}
      {sessionRevokedMsg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-600">Phiên đăng nhập đã kết thúc</div>
              <h3 className="text-sm font-bold text-slate-900">Thiết bị không còn quyền truy cập</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{sessionRevokedMsg}</p>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleFullSignOut}
                className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Đăng xuất về trang chủ
              </button>
            </div>
          </div>
        </div>
      )}

      <OnboardingModal
        open={showOnboarding && !staffSession && !previewTier && (Boolean(user) || isGuestTrial)}
        hasTrialSetup={Boolean(trialMeta?.shopName && (trialMeta?.industryId || launchContext?.industry))}
        initialShopName={trialMeta?.shopName || shopBrand?.shopName || workspace?.shopName || ''}
        initialIndustryId={trialMeta?.industryId || launchContext?.industry || workspace?.industry || 'retail_fnb'}
        initialCustomIndustryName={workspace?.customIndustryName || launchContext?.customIndustryName || ''}
        initialBusinessTypes={
          Array.isArray(trialMeta?.businessTypes) && trialMeta.businessTypes.length
            ? trialMeta.businessTypes
            : businessTypes
        }
        initialOwnerName={trialMeta?.ownerName || trialMeta?.fullName || shopBrand?.ownerName || workspace?.ownerName || user?.displayName || formatUserIdentity(user?.email) || ''}
        initialPhone={trialMeta?.phone || shopBrand?.phone || workspace?.phone || ''}
        initialProvince={trialMeta?.province || shopBrand?.province || workspace?.province || ''}
        visibleIndustryIds={visibleIndustryIds}
        onClose={() => {
          try {
            localStorage.removeItem('fdl_needs_onboarding');
          } catch {}
          setShowOnboarding(false);
        }}
        onComplete={handleCompleteOnboarding}
      />

      <SpotlightTour
        open={tourOpen}
        roleMode={roleMode}
        tourContext={tourContext}
        scopeKey={accountTourScopeKey}
        allowPermanentDismiss={tourAllowDismiss}
        onNavigateTab={(nextTab, opts) => {
          guardNavigation(nextTab, () => handleNavigateTab(nextTab, opts));
        }}
        onFinish={() => {
          setTourOpen(false);
          if (tourAllowDismiss && user?.uid) {
            setTelemetryTourSeen(true);
            markSpotlightTourSeenTelemetry(user.uid);
          }
        }}
        onSkip={() => {
          setTourOpen(false);
          if (tourAllowDismiss && user?.uid) {
            setTelemetryTourSeen(true);
            markSpotlightTourSeenTelemetry(user.uid);
          }
        }}
        onDismissPermanent={() => {
          setTourOpen(false);
          if (user?.uid) {
            setTelemetryTourSeen(true);
            markSpotlightTourSeenTelemetry(user.uid);
          }
        }}
        onClose={() => setTourOpen(false)}
      />

      <HelpChatDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        context={{
          roleMode,
          preset,
          businessTypes,
          products,
          orders,
          cashbook,
          partners,
          shifts,
        }}
        onNavigate={(targetTab, settingsSubTab) => {
          const runNav = () => {
            if (targetTab === 'account' && !user) {
              setSettingsInitialTab('profile');
              setSettingsNavSeq((n) => n + 1);
              setTab('settings');
              showGlobalToast('Đăng nhập tài khoản để dùng trang Hồ sơ cá nhân', 'info');
              setAssistantOpen(false);
              return;
            }
            if (targetTab === 'settings') {
              setSettingsInitialTab(settingsSubTab || 'hub');
              setSettingsNavSeq((n) => n + 1);
              setTab('settings');
            } else if (targetTab) {
              handleNavigateTab(targetTab);
            }
            setAssistantOpen(false);
          };
          guardNavigation(targetTab, runNav);
        }}
        onOpenTour={(ctx) => {
          setAssistantOpen(false);
          handleOpenTour(ctx, false);
        }}
      />

      <WhatsNewModal
        open={whatsNewOpen}
        version={versionInfo.latestCoreVer}
        releaseInfo={versionInfo.latestRelease}
        onAcknowledge={async () => {
          setWhatsNewOpen(false);
          await handleApplyUpdate();
        }}
        onTryFeature={async (targetTab, settingsSubTab, item) => {
          setWhatsNewOpen(false);
          await handleApplyUpdate();
          if (item?.openAssistant) {
            setAssistantOpen(true);
            return;
          }
          const runTry = () => {
            if (targetTab === 'account' && !user) {
              setSettingsInitialTab('profile');
              setSettingsNavSeq((n) => n + 1);
              setTab('settings');
              showGlobalToast('Đăng nhập tài khoản để dùng trang Hồ sơ cá nhân', 'info');
              return;
            }
            if (targetTab === 'settings') {
              setSettingsInitialTab(settingsSubTab || 'hub');
              setSettingsNavSeq((n) => n + 1);
              setTab('settings');
            } else if (targetTab) {
              handleNavigateTab(targetTab);
            }
          };
          guardNavigation(targetTab, runTry);
        }}
      />

      <ManagerPasscodeModal
        open={passcodeModalOpen}
        wsId={wsId || 'demo'}
        managerPasscodeHash={managerPasscodeHash}
        initialMode={passcodeModalMode}
        roleMode={roleMode}
        user={user}
        onVerified={() => {
          setPasscodeModalOpen(false);
          setPosUnlocked(true);
          const fn = pendingPasscodeActionRef.current;
          pendingPasscodeActionRef.current = null;
          fn?.();
        }}
        onClose={() => {
          pendingPasscodeActionRef.current = null;
          setPasscodeModalOpen(false);
        }}
        onLockoutAudit={() => {
          logAudit(
            'SECURITY',
            'Khóa POS',
            'Nhập sai Passcode Quản lý 5 lần liên tiếp — khóa tạm 60 giây'
          );
        }}
        onResetPasscode={async (newHash) => {
          const nextCfg = {
            ...(effectiveSecurityConfig || {}),
            managerPasscodeHash: newHash,
          };
          handleUpdateSecurityConfig(nextCfg, 'Đặt lại Passcode Quản lý 6 số');
        }}
      />

      <PasswordConfirmDialog
        open={appPosExitPwdOpen}
        title="Xác nhận rời quầy POS"
        description="Nhập mật khẩu tài khoản để chuyển từ màn Bán hàng sang khu vực Quản lý."
        user={user}
        staffSession={staffSession}
        isDemoMode={isDemoMode}
        onVerified={() => {
          setAppPosExitPwdOpen(false);
          const fn = pendingAppPosExitRef.current;
          pendingAppPosExitRef.current = null;
          fn?.();
        }}
        onCancel={() => {
          pendingAppPosExitRef.current = null;
          setAppPosExitPwdOpen(false);
        }}
      />

      <WeeklyFeedbackModal
        open={weeklyFeedbackOpen}
        weekInfo={currentWeekInfo}
        roleMode={roleMode}
        submitting={weeklyFeedbackSubmitting}
        onSubmit={handleSubmitWeeklyFeedback}
        onClose={() => {
          const weekKey = currentWeekInfo.weekKey;
          if (!user?.uid) {
            setWeeklyFeedbackOpen(false);
            return;
          }
          lockWeeklyFeedbackState(user.uid, weekKey, 'skipped');
          submitWeeklyFeedback(user, {
            weekKey,
            weekLabel: currentWeekInfo.weekLabel,
            sentiment: 'skipped',
            reasons: [],
            note: '',
            dismissed: true,
            roleMode,
            wsId: wsId || '',
            shopName: resolvedShopName || shopBrand?.shopName || workspace?.shopName || '',
            shopCode: workspace?.shopCode || '',
            memberCode: staffSession?.staffCode || workspace?.ownerCode || '',
            industryId: industryId || 'core',
          }).catch(() => {});
        }}
      />

      {globalToast?.text && (
        <div
          role="status"
          onMouseEnter={() => {
            toastHoveredRef.current = true;
            if (toastTimerRef.current) {
              clearTimeout(toastTimerRef.current);
              toastTimerRef.current = null;
            }
          }}
          onMouseLeave={() => {
            toastHoveredRef.current = false;
            if (!toastSendingRef.current && globalToast.durationMs) {
              scheduleToastAutoDismiss(globalToast.tone === 'error' ? 5000 : 2500);
            }
          }}
          className={`fixed bottom-4 right-4 z-50 max-w-md rounded-xl border bg-white shadow-lg px-4 py-2.5 text-xs flex flex-col gap-1.5 ${
            globalToast.tone === 'error'
              ? 'border-rose-200 text-rose-700'
              : globalToast.tone === 'info'
              ? 'border-slate-200 text-slate-900'
              : 'border-emerald-200 text-emerald-700' // semantic-status
          }`}
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2 font-semibold leading-snug pt-0.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  globalToast.tone === 'error'
                    ? 'bg-rose-500'
                    : globalToast.tone === 'info'
                    ? 'bg-[var(--fdl-primary)]'
                    : 'bg-emerald-500' // semantic-status
                }`}
              />
              <span>{globalToast.text}</span>
            </div>
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => showGlobalToast('')}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {globalToast.tone === 'error' && Boolean(globalToast.errorRecord) && (
            <div className="flex items-center gap-2 flex-wrap pl-3.5">
              {toastTicketState.sentTicketId ? (
                <span className="text-[11px] font-semibold text-emerald-700">{/* // semantic-status */}
                  Đã gửi báo lỗi ({toastTicketState.sentTicketId})
                </span>
              ) : (
                <button
                  type="button"
                  disabled={toastTicketState.sending}
                  onClick={async () => {
                    if (toastSendingRef.current) return;
                    toastSendingRef.current = true;
                    if (toastTimerRef.current) {
                      clearTimeout(toastTimerRef.current);
                      toastTimerRef.current = null;
                    }
                    setToastTicketState({ sending: true, sentTicketId: '', errorMsg: '' });
                    const rec =
                      globalToast.errorRecord ||
                      captureSessionError({
                        category: 'runtime',
                        rawError: globalToast.text,
                        friendlyError: globalToast.text,
                        tab: tab || 'app',
                        action: 'toast_error_report',
                      });
                    const res = await handleSendOneTapErrorTicket(rec);
                    toastSendingRef.current = false;
                    if (res?.ok && res?.ticketId) {
                      setToastTicketState({
                        sending: false,
                        sentTicketId: res.ticketId,
                        errorMsg: '',
                      });
                      scheduleToastAutoDismiss(4500);
                    } else {
                      setToastTicketState({
                        sending: false,
                        sentTicketId: '',
                        errorMsg: res?.error || 'Chưa gửi được báo lỗi. Nhắn Zalo 0938.134.576.',
                      });
                    }
                  }}
                  className="h-7 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold disabled:opacity-50 transition"
                >
                  {toastTicketState.sending ? 'Đang gửi báo lỗi...' : 'Gửi báo lỗi cho kỹ thuật'}
                </button>
              )}
              {toastTicketState.errorMsg && (
                <span className="text-[11px] font-normal text-rose-600">
                  {toastTicketState.errorMsg}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {isLocalHostDev && <Agentation />}
    </div>
  );
}
