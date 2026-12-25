import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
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
} from 'lucide-react';
import { auth, db, googleProvider } from './firebase';
import SideDrawer from './components/SideDrawer';
import { APP_ID, DEFAULT_NAV_ORDER, DEFAULT_ROLE_PERMISSIONS, evaluateDeviceSessions, getEffectiveLimits, getMonthKey, hasPermission, loadNavPrefs, resolveEffectiveTier, resolveIndustryEntitlement, saveNavPrefs, syncStaffToSecurityMembers } from './services/quota';
import { getIndustryPreset, INDUSTRY_PRESETS } from './services/industryPresets';
import { loadWorkspaceCatalogs, saveWorkspaceCatalogs } from './services/masterCatalogs';
import {
  calculateDistanceMeters,
  loadAuditLogs,
  loadSecurityConfig,
  recordAuditLog,
  saveSecurityConfig,
} from './services/auditLog';
import { getShopTheme, loadShopBrand, saveShopBrand } from './services/shopTheme';
import { decryptText, isEncryptedValue } from './services/crypto';
import { DEMO_ATTENDANCE, DEMO_CASHBOOK, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_ROSTER, DEMO_SHIFTS, DEMO_STAFF, DEMO_STOCK_INS, getDemoDataset } from './services/demoData';
import {
  claimPendingEntitlement,
  ensureWorkspaceAndSeed,
  reportClientError,
  resolveStaffInvite,
  submitBetaFeedback,
  syncWorkspaceStaffInvites,
  trackSignInTelemetry,
  upgradeLegacySeedProducts,
  upgradeLegacySeedCashbook,
  upgradeLegacySeedCollection,
  clearWorkspaceDemoData,
} from './services/posStore';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PosPage from './pages/PosPage';
import OrdersPage from './pages/OrdersPage';
import CashbookPage from './pages/CashbookPage';
import InventoryPage from './pages/InventoryPage';
import {
  DailyReportPage,
  LowStockPage,
  CustomersPage,
  SimpleSettingsPage,
} from './pages/ExtraPages';
import { ShiftsPage, StockInPage, RecurringExpensesPage } from './pages/CoreOperationsPages';
import { HrStaffPage, HrPayrollPage } from './pages/HrPages';
import ReceiptModal from './components/ReceiptModal';
import PricingSection from './components/PricingSection';
import TopNavBar from './components/TopNavBar';
import OnboardingModal from './components/OnboardingModal';
import { buildBlankWorkspaceState } from './services/setupProgress';
import { Agentation } from 'agentation';

const APP_VERSION = 'v1.2.0';

class TabErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(err) {
    return { hasError: true, errorMsg: err?.message || 'Lỗi hiển thị' };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.tabKey !== this.props.tabKey && this.state.hasError) {
      this.setState({ hasError: false, errorMsg: '' });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center space-y-3">
          <div className="text-sm font-bold text-slate-900">Có lỗi nhỏ khi tải mục này</div>
          <div className="text-xs text-slate-500 font-mono">{this.state.errorMsg}</div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMsg: '' });
              this.props.onReset?.();
            }}
            className="h-9 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold"
          >
            Quay về Trang chủ
          </button>
        </div>
      );
    }
    return this.props.children;
  }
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

export default function App() {
  const [user, setUser] = useState(undefined);
  const [wsId, setWsId] = useState('');
  const [workspace, setWorkspace] = useState(() => readLocalWorkspaceFallback());
  const [rawProducts, setRawProducts] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cashbook, setCashbook] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [stockIns, setStockIns] = useState([]);
  const [partners, setPartners] = useState([]);
  const [syncedFlags, setSyncedFlags] = useState({ products: false, orders: false, cashbook: false });
  const [staffList, setStaffList] = useState(DEMO_STAFF);
  const [rosterByWeek, setRosterByWeek] = useState(() => ({ default: DEMO_ROSTER }));
  const [attendance, setAttendance] = useState(DEMO_ATTENDANCE);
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
  const [entitlementReady, setEntitlementReady] = useState(false);
  const [tab, setTab] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const modeParam = new URLSearchParams(window.location.search).get('mode');
        if (window.__FDL_LAUNCH_CONTEXT__?.initialTab === 'pos' || modeParam === 'pos') {
          return 'pos';
        }
      } catch {}
    }
    return 'dashboard';
  });
  const [settingsInitialTab, setSettingsInitialTab] = useState('brand');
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
  const [sessionRevokedMsg, setSessionRevokedMsg] = useState('');
  const [rolePermissions, setRolePermissions] = useState(DEFAULT_ROLE_PERMISSIONS);
  const [showGuide, setShowGuide] = useState(false);
  const [initialUpgradePlan, setInitialUpgradePlan] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      const up = new URLSearchParams(window.location.search).get('upgrade') || '';
      return /^(go|plus|pro)(_yearly)?$/i.test(up.trim()) ? up.trim().toLowerCase() : '';
    } catch {
      return '';
    }
  });
  const [showPricing, setShowPricing] = useState(() => Boolean(initialUpgradePlan));
  const [privacyPin, setPrivacyPin] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);
  const [fbText, setFbText] = useState('');
  const [fbSent, setFbSent] = useState(false);
  const [reprintOrder, setReprintOrder] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return localStorage.getItem('fdl_needs_onboarding') === '1';
    } catch {
      return false;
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
        const shopParam = params.get('shop');
        const inviteParam = params.get('invite');
        const modeParam = params.get('mode');
        const indParam = params.get('industry');
        const cleanShopParam = String(shopParam || '').trim();
        const isWsIdShop = Boolean(cleanShopParam && /_pos($|_)/i.test(cleanShopParam));

        if (inviteParam) {
          sessionStorage.setItem('fdl_target_shop_ws', inviteParam.trim());
        } else if (isWsIdShop) {
          sessionStorage.setItem('fdl_target_shop_ws', cleanShopParam);
        }

        if (inviteParam || isWsIdShop) {
          window.history.replaceState({}, '', '/');
        } else if (window.location.hash === '#phan-he' && !(cleanShopParam && !isWsIdShop)) {
          window.history.replaceState({}, '', '/');
        }

        if (window.__FDL_LAUNCH_CONTEXT__) {
          return window.__FDL_LAUNCH_CONTEXT__;
        }
        if (indParam) {
          const ctx = {
            appId: 'pos',
            industry: indParam,
            guestTrial: Boolean(window.__FDL_LAUNCH_CONTEXT__?.guestTrial ?? true),
          };
          localStorage.setItem('fdl_launch_ctx', JSON.stringify(ctx));
          return ctx;
        }
        if (cleanShopParam && !isWsIdShop) {
          return {
            appId: 'pos',
            shopSlug: cleanShopParam,
            shopLogin: true,
            ...(modeParam === 'pos' ? { initialTab: 'pos' } : {}),
          };
        }
      } catch {}
      if (window.__FDL_LAUNCH_CONTEXT__) {
        return window.__FDL_LAUNCH_CONTEXT__;
      }
    }
    try {
      const raw = localStorage.getItem('fdl_launch_ctx');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [remoteVersions, setRemoteVersions] = useState({ coreVersion: '', industryVersions: {}, releaseHistory: [] });
  const brandScopeKey = wsId || launchContext?.industry || 'retail_fnb';
  const [shopBrand, setShopBrand] = useState(() => loadShopBrand(launchContext?.industry || 'retail_fnb'));
  const [reportPeriod, setReportPeriod] = useState('7d');
  const [roleMode, setRoleMode] = useState('owner');

  useEffect(() => {
    setShopBrand(loadShopBrand(brandScopeKey));
  }, [brandScopeKey]);

  useEffect(() => {
    const onBrandUpdate = (e) => {
      const d = e.detail;
      if (d && d._scopeKey && d._scopeKey !== brandScopeKey) return;
      setShopBrand(d || loadShopBrand(brandScopeKey));
    };
    window.addEventListener('fdl-brand-updated', onBrandUpdate);
    return () => window.removeEventListener('fdl-brand-updated', onBrandUpdate);
  }, [brandScopeKey]);

  const activeTheme = useMemo(() => getShopTheme(shopBrand.themeId), [shopBrand.themeId]);

  useEffect(() => {
    window.__FDL_SET_CONTEXT__ = (ctx) => {
      setLaunchContext(ctx || null);
      if (ctx?.initialTab) setTab(ctx.initialTab);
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

  const handleBackToPortal = () => {
    if (typeof window.__FDL_BACK_TO_PORTAL__ === 'function') {
      window.__FDL_BACK_TO_PORTAL__();
    } else {
      window.location.href = '/?view=portal';
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u || null);
      if (!u) {
        setWsId('');
        setStaffSession(null);
        setInviteMismatch(null);
        setIsDemoMode(true);
        setEntitlementReady(true);
        return;
      }
      try { localStorage.setItem('fdl_last_app', 'pos'); } catch {}
      // Lưu/đồng bộ hồ sơ User ngay khi đăng nhập Google (ghi nhận cả user Free lên /admin)
      u.getIdToken()
        .then((token) =>
          fetch('/api/webapp/sync-profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              industry: launchContext?.industry || 'retail_fnb',
              email: u.email || '',
              displayName: u.displayName || '',
              photoURL: u.photoURL || '',
            }),
          })
        )
        .catch(() => {});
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
        const invite = await resolveStaffInvite(u.email).catch(() => null);
        if (invite && invite.workspaceId) {
          const staffRole = invite.role === 'manager' ? 'manager' : 'staff';
          const staffInd = invite.industryId || 'core';
          setStaffSession(invite);
          setInviteMismatch(null);
          setWsId(invite.workspaceId);
          setIsDemoMode(false);
          setEntitlementReady(true);
          setRoleMode(staffRole);
          setTab(staffRole === 'manager' ? 'dashboard' : 'pos');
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
        if (targetShopWs && targetShopWs !== `${u.uid}_${APP_ID}`) {
          setInviteMismatch({ shopWs: targetShopWs, email: u.email });
          setEntitlementReady(true);
          return;
        }

        setStaffSession(null);
        setInviteMismatch(null);
        const targetInd = launchContext?.industry || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('industry')) || 'retail_fnb';
        const id = await ensureWorkspaceAndSeed(u, targetInd);
        setWsId(id);
        setIsDemoMode(false);
        setEntitlementReady(false);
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
  useEffect(() => {
    let flag = Boolean(workspace?.demoCleared);
    if (!flag) {
      try {
        const key = wsId || brandScopeKey || 'demo';
        flag =
          localStorage.getItem(`fdl_pos_demo_cleared_${key}`) === '1' ||
          localStorage.getItem(`fdl_pos_demo_cleared_${wsId || 'demo'}`) === '1';
      } catch {}
    }
    demoClearedRef.current = flag;
    if (flag) {
      setRawProducts((prev) => prev.filter((x) => !allDemoIds.prods.has(x.id) && !/^sp-\d+$/i.test(x.id)));
      setProducts((prev) => prev.filter((x) => !allDemoIds.prods.has(x.id) && !/^sp-\d+$/i.test(x.id)));
      setOrders((prev) => prev.filter((x) => !allDemoIds.orders.has(x.id)));
      setCashbook((prev) => prev.filter((x) => !allDemoIds.cashbook.has(x.id)));
      setShifts((prev) => prev.filter((x) => !allDemoIds.shifts.has(x.id)));
      setStockIns((prev) => prev.filter((x) => !allDemoIds.stockIns.has(x.id)));
      setAttendance((prev) => prev.filter((x) => !allDemoIds.attendance.has(x.id)));
      setStaffList((prev) => prev.filter((x) => !/^EMP-10000[123]$/.test(String(x.id || ''))));
      setRosterByWeek({});
    }
  }, [workspace?.demoCleared, wsId, brandScopeKey, isDemoMode, allDemoIds]);

  useEffect(() => {
    if (!syncedFlags.products || !syncedFlags.orders || !syncedFlags.cashbook) return;
    if (demoClearedRef.current || rawProducts.length > 0 || orders.length > 0 || cashbook.length > 0) return;
    const ds = getDemoDataset(launchContext?.industry);
    setProducts(ds.products.map((p) => ({ ...p, displayName: p.name })));
    setOrders(ds.orders);
    setCashbook(ds.cashbook);
    setShifts(ds.shifts);
    setStockIns(ds.stockIns);
    if (Array.isArray(ds.staff) && ds.staff.length) setStaffList(ds.staff);
    if (ds.roster) setRosterByWeek({ default: ds.roster });
  }, [launchContext?.industry, rawProducts.length, orders.length, cashbook.length, syncedFlags.products, syncedFlags.orders, syncedFlags.cashbook]);

  useEffect(() => {
    if (!user || !wsId) {
      if (!user && (launchContext?.guestTrial || (launchContext?.industry && !launchContext?.shopLogin))) {
        const scopeKey = brandScopeKey;
        const ds = getDemoDataset(launchContext?.industry);
        let guestCleared = false;
        try {
          guestCleared =
            localStorage.getItem(`fdl_pos_demo_cleared_${scopeKey}`) === '1' ||
            localStorage.getItem('fdl_pos_demo_cleared_demo') === '1';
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
        setPartners(Array.isArray(savedPartners) ? savedPartners : []);

        const savedStaff = readGuestJson(`fdl_guest_staff_${scopeKey}`, null);
        const savedRoster = readGuestJson(`fdl_guest_roster_${scopeKey}`, null);
        const savedAtt = readGuestJson(`fdl_guest_att_${scopeKey}`, null);
        setStaffList(Array.isArray(savedStaff) ? savedStaff : (guestCleared ? [] : (ds.staff || DEMO_STAFF)));
        setRosterByWeek(savedRoster && typeof savedRoster === 'object' ? savedRoster : (guestCleared ? {} : { default: ds.roster || DEMO_ROSTER }));
        setAttendance(Array.isArray(savedAtt) ? savedAtt : (guestCleared ? [] : (ds.attendance || DEMO_ATTENDANCE)));
        setSyncedFlags({ products: true, orders: true, cashbook: true });
      } else {
        setSyncedFlags({ products: false, orders: false, cashbook: false });
      }
      return undefined;
    }
    setSyncedFlags({ products: false, orders: false, cashbook: false });
    setRawProducts([]);
    setProducts([]);
    setOrders([]);
    setCashbook([]);
    setShifts([]);
    setStockIns([]);
    setWorkspace(readLocalWorkspaceFallback(wsId));
    const monthKey = getMonthKey();
    const onErr = (err) => {
      setIsDemoMode(true);
      setSyncedFlags({ products: true, orders: true, cashbook: true });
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

    const unsubWs = onSnapshot(doc(db, 'webapp_workspaces', wsId), (snap) => {
      if (snap.exists()) {
        const remote = snap.data() || {};
        const local = readLocalWorkspaceFallback(wsId);
        setWorkspace({
          ...local,
          ...remote,
          bankBin: remote.bankBin || local.bankBin || '970422',
          accountNo: remote.accountNo || local.accountNo || '',
          accountName: remote.accountName || local.accountName || '',
          shopName: remote.shopName || remote.name || local.shopName || '',
        });
        if (remote.shopName || remote.themeId || remote.logoUrl) {
          saveShopBrand({
            ...(remote.shopName || remote.name ? { shopName: remote.shopName || remote.name } : {}),
            ...(remote.logoUrl !== undefined ? { logoUrl: remote.logoUrl || '' } : {}),
            ...(remote.themeId ? { themeId: remote.themeId } : {}),
            ...(remote.secondaryThemeId ? { secondaryThemeId: remote.secondaryThemeId } : {}),
          }, wsId);
        }
        if (staffSession && remote.industry) {
          setLaunchContext({ appId: APP_ID, industry: remote.industry });
        }
      }
    }, onErr);
    const unsubProds = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'products'),
      (snap) => {
        setSyncedFlags((prev) => (prev.products ? prev : { ...prev, products: true }));
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          if (demoClearedRef.current) {
            setIsDemoMode(false);
            setRawProducts(docsList.filter((d) => !allDemoIds.prods.has(d.id) && !/^sp-\d+$/i.test(d.id)));
            return;
          }
          const onlyLegacySeed = docsList.length <= 6 && docsList.every((d) => /^sp-\d+$/i.test(d.id));
          if (onlyLegacySeed) {
            const ds = getDemoDataset(launchContext?.industry || workspace?.industry);
            setRawProducts(ds.products);
            upgradeLegacySeedProducts(wsId, docsList).catch(() => {});
            return;
          }
          const activeIndustry = launchContext?.industry || workspace?.industry || 'core';
          const defaultFnbProdIds = new Set(DEMO_PRODUCTS.map((x) => x.id));
          if (activeIndustry === 'ecom' && docsList.every((d) => defaultFnbProdIds.has(d.id))) {
            setIsDemoMode(true);
            setRawProducts(getDemoDataset('ecom').products);
            return;
          }
          setIsDemoMode(false);
          setRawProducts(docsList);
        } else if (demoClearedRef.current) {
          setIsDemoMode(false);
          setRawProducts([]);
          setProducts([]);
        } else {
          setRawProducts(getDemoDataset(launchContext?.industry || workspace?.industry).products);
        }
      },
      onErr
    );
    const unsubOrders = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'orders'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setSyncedFlags((prev) => (prev.orders ? prev : { ...prev, orders: true }));
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          if (demoClearedRef.current) {
            setOrders(docsList.filter((d) => !allDemoIds.orders.has(d.id)));
            return;
          }
          const activeIndustry = launchContext?.industry || workspace?.industry || 'core';
          const defaultFnbOrderIds = new Set(DEMO_ORDERS.map((x) => x.id));
          if (activeIndustry === 'ecom' && docsList.every((d) => defaultFnbOrderIds.has(d.id))) {
            setOrders(getDemoDataset('ecom').orders);
            return;
          }
          if (docsList.length <= 20 && docsList.every((d) => /^POS-8107/i.test(String(d.id || '')))) {
            setOrders(DEMO_ORDERS);
            upgradeLegacySeedCollection(wsId, 'orders', DEMO_ORDERS).catch(() => {});
            return;
          }
          setOrders(docsList);
        } else if (demoClearedRef.current) {
          setOrders([]);
        } else {
          setOrders(getDemoDataset(launchContext?.industry || workspace?.industry).orders);
        }
      },
      onErr
    );
    const unsubCashbook = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'cashbook'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setSyncedFlags((prev) => (prev.cashbook ? prev : { ...prev, cashbook: true }));
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          if (demoClearedRef.current) {
            setCashbook(docsList.filter((d) => !allDemoIds.cashbook.has(d.id)));
            return;
          }
          const activeIndustry = launchContext?.industry || workspace?.industry || 'core';
          const defaultFnbCashbookIds = new Set(DEMO_CASHBOOK.map((x) => x.id));
          if (activeIndustry === 'ecom' && docsList.every((d) => defaultFnbCashbookIds.has(d.id))) {
            setCashbook(getDemoDataset('ecom').cashbook);
            return;
          }
          const debts = docsList.filter((d) => d.type === 'debt');
          const hasLegacyDebtSeed =
            debts.length > 0 &&
            debts.length <= 4 &&
            debts.every((d) => /^TXN-/i.test(String(d.id || '')) && String(d.partner || '').includes('Anh Tuấn'));
          if (hasLegacyDebtSeed) {
            setCashbook(DEMO_CASHBOOK);
            upgradeLegacySeedCashbook(wsId, docsList).catch(() => {});
            return;
          }
          setCashbook(docsList);
        } else if (demoClearedRef.current) {
          setCashbook([]);
        } else {
          setCashbook(getDemoDataset(launchContext?.industry || workspace?.industry).cashbook);
        }
      },
      onErr
    );
    const unsubShifts = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'shifts'), orderBy('createdAt', 'desc'), limit(120)),
      (snap) => {
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          if (demoClearedRef.current) {
            setShifts(docsList.filter((d) => !allDemoIds.shifts.has(d.id)));
            return;
          }
          if (docsList.length <= 6 && docsList.every((d) => /^SHF-3001/i.test(String(d.id || '')))) {
            setShifts(DEMO_SHIFTS);
            upgradeLegacySeedCollection(wsId, 'shifts', DEMO_SHIFTS).catch(() => {});
            return;
          }
          setShifts(docsList);
        } else if (demoClearedRef.current) {
          setShifts([]);
        } else {
          setShifts(getDemoDataset(launchContext?.industry || workspace?.industry).shifts);
        }
      },
      onErr
    );
    const unsubStockIns = onSnapshot(
      query(collection(db, 'webapp_workspaces', wsId, 'stock_ins'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          if (demoClearedRef.current) {
            setStockIns(docsList.filter((d) => !allDemoIds.stockIns.has(d.id)));
            return;
          }
          const activeIndustry = launchContext?.industry || workspace?.industry || 'core';
          const defaultFnbStockIds = new Set(DEMO_STOCK_INS.map((x) => x.id));
          if (activeIndustry === 'ecom' && docsList.every((d) => defaultFnbStockIds.has(d.id))) {
            setStockIns(getDemoDataset('ecom').stockIns);
            return;
          }
          if (docsList.length <= 8 && docsList.every((d) => /^STK-4001/i.test(String(d.id || '')))) {
            setStockIns(DEMO_STOCK_INS);
            upgradeLegacySeedCollection(wsId, 'stock_ins', DEMO_STOCK_INS).catch(() => {});
            return;
          }
          setStockIns(docsList);
        } else if (demoClearedRef.current) {
          setStockIns([]);
        } else {
          setStockIns(getDemoDataset(launchContext?.industry || workspace?.industry).stockIns);
        }
      },
      onErr
    );
    const unsubEnt = onSnapshot(doc(db, 'webapp_entitlements', staffSession?.ownerUid || user.uid), (snap) => {
      const rootData = snap.exists() ? snap.data() : null;
      const appInfo = rootData?.apps?.[APP_ID] || null;
      const isBlocked = Boolean(rootData?.blocked === true || appInfo?.blocked === true);
      if (isBlocked) {
        setBlockedInfo({
          reason: rootData?.blockedReason || appInfo?.blockedReason || 'Tài khoản đã bị tạm khóa bởi quản trị viên.',
        });
      } else {
        setBlockedInfo(null);
      }
      setAppEntitlement(appInfo);
      setTier(resolveEffectiveTier(appInfo));
      const grantedInds = Array.isArray(appInfo?.industries) ? appInfo.industries.filter(Boolean) : [];
      if (grantedInds.length > 0 && !grantedInds.includes('all_industries')) {
        setLaunchContext((prev) => {
          if (prev?.industry && grantedInds.includes(prev.industry)) return prev;
          const nextCtx = { appId: APP_ID, industry: grantedInds[0] };
          try {
            localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx));
          } catch {}
          return nextCtx;
        });
      }
    });
    const unsubCfg = onSnapshot(doc(db, 'webapp_config', APP_ID), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        setFreeBetaMode(d.freeBetaMode !== false);
        setRemoteVersions({
          coreVersion: d.coreVersion || '',
          industryVersions: (d.industryVersions && typeof d.industryVersions === 'object') ? d.industryVersions : {},
          releaseHistory: Array.isArray(d.releaseHistory) ? d.releaseHistory : [],
        });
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
      collection(db, 'webapp_workspaces', wsId, 'staff'),
      (snap) => {
        const activeIndustry = launchContext?.industry || workspace?.industry || 'retail_fnb';
        if (!snap.empty) {
          const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          setStaffList(docsList);
        } else if (demoClearedRef.current) {
          setStaffList([]);
        } else {
          const ds = getDemoDataset(activeIndustry);
          setStaffList(ds.staff || DEMO_STAFF);
        }
      },
      () => {}
    );
    const unsubRoster = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'roster'),
      (snap) => {
        const activeIndustry = launchContext?.industry || workspace?.industry || 'retail_fnb';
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
        const activeIndustry = launchContext?.industry || workspace?.industry || 'retail_fnb';
        if (!snap.empty) {
          setAttendance(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        } else if (demoClearedRef.current) {
          setAttendance([]);
        } else {
          const ds = getDemoDataset(activeIndustry);
          setAttendance(ds.attendance || DEMO_ATTENDANCE);
        }
      },
      () => {}
    );

    return () => {
      unsubWs();
      unsubProds();
      unsubOrders();
      unsubCashbook();
      unsubShifts();
      unsubStockIns();
      unsubEnt();
      unsubCfg();
      unsubUsage();
      unsubAudit();
      unsubStaff();
      unsubRoster();
      unsubAttendance();
    };
  }, [user, wsId, launchContext?.industry, workspace?.industry, brandScopeKey]);

  // Owner-gated Firestore subscription for `partners` (firestore.rules restricts `partners` to owner only)
  // Staff sessions and guest trials use local `partners` state + `localStorage` fallback without triggering `onErr` / demo-mode fallback.
  useEffect(() => {
    const cacheKey = `fdl_guest_partners_${brandScopeKey}`;
    if (!user) {
      const saved = readGuestJson(cacheKey, []);
      setPartners(Array.isArray(saved) ? saved : []);
      return undefined;
    }
    if (!wsId) return undefined;
    if (staffSession || roleMode !== 'owner') {
      const saved = readGuestJson(cacheKey, []);
      setPartners(Array.isArray(saved) ? saved : []);
      return undefined;
    }
    const cached = readGuestJson(cacheKey, null);
    if (Array.isArray(cached)) {
      setPartners(cached);
    }
    const unsubPartners = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'partners'),
      (snap) => {
        const docsList = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        setPartners(docsList);
        writeGuestJson(cacheKey, docsList);
      },
      () => {}
    );
    return () => unsubPartners();
  }, [user, wsId, staffSession, roleMode, brandScopeKey]);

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
  const limits = useMemo(() => getEffectiveLimits(effectiveTier, freeBetaMode), [effectiveTier, freeBetaMode]);

  const planSummary = useMemo(() => {
    const cycle = activeEntitlement?.billingCycle;
    let name = limits.label;
    if (activeTier === 'free') name = 'Gói Miễn phí';
    else if (activeTier === 'go') name = cycle === 'yearly' ? 'Gói Go • Năm' : 'Gói Go • Tháng';
    else if (activeTier === 'plus' || activeTier === 'starter') name = cycle === 'yearly' ? 'Gói Plus • Năm' : 'Gói Plus • Tháng';
    else if (activeTier === 'pro') name = cycle === 'yearly' ? 'Gói Pro • Năm' : 'Gói Pro • Tháng';
    else if (activeTier === 'lifetime_plus') name = 'Plus Trọn đời';
    else if (activeTier === 'lifetime_pro' || activeTier === 'lifetime') name = 'Pro Trọn đời';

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

    return { name, expiryLabel, allowedIndustries };
  }, [activeTier, freeBetaMode, limits.label, activeEntitlement]);

  const preset = getIndustryPreset(launchContext?.industry);
  const industryId = preset.id || launchContext?.industry || 'core';

  const versionInfo = useMemo(() => {
    let localAck = null;
    try {
      localAck = JSON.parse(localStorage.getItem(`fdl_pos_ack_ver_${wsId || 'demo'}`) || 'null');
    } catch {}
    const wsAck = workspace?.acknowledgedVersions || localAck || null;
    const latestCoreVer = remoteVersions.coreVersion || APP_VERSION;
    const latestIndVer = remoteVersions.industryVersions?.[industryId] || preset.version || 'v1.0.0';
    const currentCoreVer = wsAck?.coreVersion || APP_VERSION;
    const currentIndVer = wsAck?.industryVersions?.[industryId] || preset.version || 'v1.0.0';
    const hasUpdate = latestCoreVer !== currentCoreVer || (industryId !== 'core' && latestIndVer !== currentIndVer);
    const matchingReleases = (remoteVersions.releaseHistory || []).filter(
      (r) => r && (r.target === 'core' || r.target === industryId)
    );
    const latestRelease = matchingReleases[0] || null;
    return {
      currentCoreVer,
      currentIndVer,
      latestCoreVer,
      latestIndVer,
      hasUpdate,
      latestRelease,
      updatedAtLabel: wsAck?.updatedAtLabel || '',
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
      actorEmail: user?.email || '',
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

  const logAudit = (action, module, summary) => {
    const { entry, next } = recordAuditLog(wsId, {
      actorEmail: user?.email || securityConfig?.ownerEmail || 'chu-tiem@filedilam.vn',
      actorName: user?.displayName || (roleMode === 'owner' ? (preset.ownerTitle || 'Chủ cửa hàng') : roleMode === 'manager' ? 'Quản lý' : 'Thu ngân'),
      actorRole: roleMode,
      action,
      module,
      summary,
      geoNote: gpsStatus?.distance != null ? `Cách điểm bán ${gpsStatus.distance}m` : '',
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
    const activeLocs = (securityConfig?.storeLocations || []).filter((l) => l.active !== false && l.lat && l.lng);
    if (!securityConfig?.requireGpsForStaff || roleMode === 'owner' || activeLocs.length === 0) {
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
        manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...(workspace.rolePermissions.manager || {}) },
        staff: { ...DEFAULT_ROLE_PERMISSIONS.staff, ...(workspace.rolePermissions.staff || {}) },
      });
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(`fdl_role_perms_${wsId || 'demo'}`) || 'null');
      if (saved && (saved.manager || saved.staff)) {
        setRolePermissions({
          manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...(saved.manager || {}) },
          staff: { ...DEFAULT_ROLE_PERMISSIONS.staff, ...(saved.staff || {}) },
        });
      }
    } catch {}
  }, [wsId, workspace?.rolePermissions]);

  useEffect(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const deviceLabel = /iPhone|iPad|Android/i.test(ua)
      ? (/iPhone|iPad/i.test(ua) ? 'iPhone / iPad' : 'Điện thoại Android')
      : (/Edg/i.test(ua) ? 'Máy tính (Edge)' : /Chrome/i.test(ua) ? 'Máy tính (Chrome)' : 'Trình duyệt Web');
    const nowStr = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const email = user?.email || 'dung-thu@filedilam.vn';
    const curSession = {
      id: deviceId,
      deviceId,
      deviceLabel,
      email,
      role: roleMode,
      lastActiveMs: Date.now(),
      lastActiveStr: nowStr,
      revoked: false,
    };
    if (!user || !wsId || isDemoMode) {
      setActiveSessions([curSession]);
      return undefined;
    }
    setDoc(
      doc(db, 'webapp_workspaces', wsId, 'sessions', deviceId),
      { ...curSession, updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => {});
    const unsubSess = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'sessions'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        setActiveSessions(list);
        const check = evaluateDeviceSessions(list, deviceId, user.email, roleMode, limits);
        if (!check.allowed) {
          setSessionRevokedMsg(check.reason);
        }
      },
      () => {}
    );
    return () => unsubSess();
  }, [user?.email, wsId, isDemoMode, deviceId, roleMode, limits?.maxOwnerDevices]);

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

  useEffect(() => {
    if (!user?.uid) return undefined;
    const onUnhandled = (ev) => {
      const msg = ev?.reason?.message || ev?.message || String(ev?.reason || '');
      if (msg) {
        reportClientError({
          uid: user.uid,
          email: user.email || '',
          page: tab,
          action: 'runtime_error',
          message: msg,
        });
      }
    };
    window.addEventListener('unhandledrejection', onUnhandled);
    window.addEventListener('error', onUnhandled);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandled);
      window.removeEventListener('error', onUnhandled);
    };
  }, [user?.uid, user?.email, tab]);

  useEffect(() => {
    if (!user || staffSession || previewTier) return;
    const ind = launchContext?.industry || 'retail_fnb';
    const expectedWsId = `${user.uid}_${APP_ID}${ind && ind !== 'retail_fnb' && ind !== 'core' ? `_${ind}` : ''}`;
    if (wsId && wsId !== expectedWsId) {
      ensureWorkspaceAndSeed(user, ind)
        .then((nextId) => setWsId(nextId))
        .catch(() => {});
    }
  }, [user, launchContext?.industry, staffSession, previewTier, wsId]);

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
    industryId: nextInd,
    openHours = '',
    channels = [],
    mode = 'sample',
    shopName: modalShopName = '',
  } = {}) => {
    try {
      localStorage.removeItem('fdl_needs_onboarding');
    } catch {}
    setShowOnboarding(false);

    const resolvedInd = nextInd || industryId || 'retail_fnb';
    let targetWsId = wsId;
    if (user && !staffSession && !previewTier) {
      const expectedWsId = `${user.uid}_${APP_ID}${resolvedInd && resolvedInd !== 'retail_fnb' && resolvedInd !== 'core' ? `_${resolvedInd}` : ''}`;
      if (expectedWsId !== wsId) {
        targetWsId = expectedWsId;
      }
    }
    const nextScopeKey = targetWsId || resolvedInd || 'retail_fnb';
    const resolvedShopName =
      String(modalShopName || trialMeta?.shopName || shopBrand?.shopName || workspace?.shopName || '').trim();
    const resolvedOwnerName =
      String(ownerName || trialMeta?.ownerName || trialMeta?.fullName || shopBrand?.ownerName || '').trim();
    const resolvedProvince =
      String(trialMeta?.province || workspace?.province || '').trim();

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
        targetWsId = await ensureWorkspaceAndSeed(user, resolvedInd);
        setWsId(targetWsId);
      } catch {}
    }

    if (resolvedInd !== launchContext?.industry) {
      const nextCtx = {
        ...(launchContext || {}),
        appId: APP_ID,
        industry: resolvedInd,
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
        ...(salutation ? { salutation } : {}),
      },
      nextScopeKey
    );

    if (mode === 'sample') {
      if (!user || (rawProducts.length === 0 && orders.length === 0 && cashbook.length === 0)) {
        const ds = getDemoDataset(resolvedInd);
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
      }
      const samplePatch = {
        onboardingCompleted: true,
        salutation: String(salutation || '').trim(),
        ownerName: resolvedOwnerName,
        openHours: String(openHours || '').trim(),
        onboardingChannels: Array.isArray(channels) ? channels.filter(Boolean) : [],
        demoCleared: false,
        industry: resolvedInd,
        ...(resolvedShopName ? { shopName: resolvedShopName, name: resolvedShopName } : {}),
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
      salutation,
      province: resolvedProvince,
      channels,
    });
    const blankPatch = {
      ...blank.workspacePatch,
      ownerName: resolvedOwnerName,
      openHours: String(openHours || '').trim(),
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

  if (user === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Đang tải không gian làm việc...
      </div>
    );
  }

  const isGuestTrial = !user && Boolean(launchContext?.guestTrial || (launchContext?.industry && !launchContext?.shopLogin));

  if (!user && !isGuestTrial) {
    return (
      <LoginPage
        shopSlug={shopSlug}
        onSelectPostLoginTab={(nextTab) => {
          if (nextTab) setTab(nextTab);
        }}
        onEnterGuestTrial={() => {
          setShopSlug('');
          const nextCtx = {
            appId: APP_ID,
            industry: launchContext?.industry || 'retail_fnb',
            guestTrial: true,
            shopLogin: false,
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
    );
  }

  if (inviteMismatch) {
    return (
      <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full border border-slate-200 rounded-xl p-6 bg-white space-y-3">
          <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto font-bold text-base">!</div>
          <h2 className="text-base font-bold text-slate-900">Tài khoản chưa được cấp quyền vào shop này</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Gmail <strong className="text-slate-900">{inviteMismatch.email}</strong> chưa có trong danh sách nhân viên của shop này. Vui lòng nhờ Chủ shop thêm Gmail của bạn tại mục <strong>Nhân viên &amp; Bảo mật</strong>, hoặc mở dùng thử cửa hàng mới của riêng bạn.
          </p>
          <div className="pt-2 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                try { sessionStorage.removeItem('fdl_target_shop_ws'); } catch {}
                window.location.href = '/';
              }}
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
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

  if (!isDemoMode && !entitlementReady && !launchContext?.industry) {
    return (
      <div className="h-screen w-full bg-[#f4f6f9] flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin" />
        <div className="text-sm font-semibold text-slate-700">
          Đang vào không gian làm việc {shopBrand?.shopName || user?.displayName || 'của bạn'}...
        </div>
        <div className="text-xs text-slate-400">Tự động nhận diện gói &amp; ngành nghề đã cấp quyền</div>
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

  const handleLocalProductDelete = (prodId) => {
    if (!prodId) return;
    setRawProducts((prev) => {
      const next = prev.filter((p) => p.id !== prodId);
      persistGuestList('products', next);
      return next;
    });
    setProducts((prev) => prev.filter((p) => p.id !== prodId));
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
    setCashbook((prev) => {
      const next = prev.filter((c) => c.id !== id);
      persistGuestList('cashbook', next);
      return next;
    });
  };

  const handleLocalPartnerSave = (rec) => {
    if (!rec || !rec.id) return;
    setPartners((prev) => {
      const exists = prev.some((p) => p.id === rec.id);
      const next = exists
        ? prev.map((p) => (p.id === rec.id ? { ...p, ...rec } : p))
        : [rec, ...prev];
      writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, next);
      return next;
    });
    if (!isDemoMode && wsId && user?.uid && !staffSession && roleMode === 'owner') {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'partners', rec.id),
        { ...rec, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    logAudit('UPDATE', 'Khách hàng & NCC', `Lưu đối tác ${rec.name || rec.id} (${rec.id})`);
  };

  const handleLocalPartnerDelete = (id) => {
    if (!id) return;
    setPartners((prev) => {
      const next = prev.filter((p) => p.id !== id);
      writeGuestJson(`fdl_guest_partners_${brandScopeKey}`, next);
      return next;
    });
    if (!isDemoMode && wsId && user?.uid && !staffSession && roleMode === 'owner') {
      deleteDoc(doc(db, 'webapp_workspaces', wsId, 'partners', id)).catch(() => {});
    }
    logAudit('DELETE', 'Khách hàng & NCC', `Xóa đối tác ${id}`);
  };

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    if (!fbText.trim()) return;
    await submitBetaFeedback(user, fbText);
    setFbText('');
    setFbSent(true);
    setTimeout(() => {
      setFbSent(false);
      setShowFeedback(false);
    }, 1200);
  };

  const navItems = orderedNavCatalog.filter((it) => {
    const allowed =
      roleMode === 'owner' ||
      it.perm === 'always' ||
      (it.allowManagerDefault && roleMode === 'manager') ||
      hasPermission(roleMode, it.perm, rolePermissions);
    return allowed && (it.id === 'dashboard' || !hiddenNavSet.has(it.id));
  });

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

  if (user && !isDemoMode && !entitlementReady && !launchContext?.industry) {
    return (
      <div className="h-screen w-full bg-[#f4f6f9] flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-10 h-10 rounded-full border-3 border-emerald-600 border-t-transparent animate-spin" />
        <div className="text-sm font-semibold text-slate-700">Đang đồng bộ không gian làm việc của bạn...</div>
        <div className="text-xs text-slate-400">Tự động nhận diện gói &amp; ngành nghề đã cấp quyền</div>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-[#f4f6f9] flex flex-col">
      {previewTier && (
        <div className="h-9 px-4 bg-slate-900 text-white text-xs font-medium flex items-center justify-between gap-3 flex-shrink-0 z-50">
          <span>
            Chế độ Mô phỏng (Dữ liệu mẫu — Zero-snooping): Gói <strong className="text-emerald-400 uppercase">{previewTier}</strong>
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
      <TopNavBar
        user={user}
        wsId={wsId}
        workspace={workspace}
        shopBrand={shopBrand}
        activeTheme={activeTheme}
        preset={preset}
        industryId={industryId}
        launchContext={launchContext}
        tab={tab}
        onSelectTab={(nextTab) => setTab(nextTab === 'stockin' ? 'stock_in' : nextTab)}
        roleMode={roleMode}
        rolePermissions={rolePermissions}
        hiddenNavSet={hiddenNavSet}
        navPrefs={navPrefs}
        tier={tier}
        limits={limits}
        usage={usage}
        planSummary={planSummary}
        staffSession={staffSession}
        versionInfo={versionInfo}
        products={products}
        orders={orders}
        cashbook={cashbook}
        stockIns={stockIns}
        shifts={shifts}
        auditLogs={auditLogs}
        navItems={navItems}
        onOpenPricing={() => setShowPricing(true)}
        onOpenGuide={() => setShowGuide(true)}
        onOpenFeedback={() => setShowFeedback(true)}
        onOpenSubscription={() => {
          if (roleMode === 'owner') {
            setSettingsInitialTab('subscription');
            setTab('settings');
          } else {
            setShowPricing(true);
          }
        }}
        onSwitchIndustry={(nextInd) => {
          const nextPreset = getIndustryPreset(nextInd);
          const nextCtx = { appId: 'pos', industry: nextInd, title: nextPreset.name };
          try {
            localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx));
          } catch {}
          setLaunchContext(nextCtx);
        }}
        onBackToPortal={handleBackToPortal}
        onSignInGoogle={() => signInWithPopup(auth, googleProvider).catch(() => {})}
        onSignOut={async () => {
          await signOut(auth);
          window.location.replace('/');
        }}
        onInspectOrder={(order) => setReprintOrder(order)}
      />

      <div className="flex-1 min-h-0 flex relative">
        <main
          className={`flex-1 min-h-0 w-full bg-white ${
            ['dashboard', 'pos', 'orders', 'cashbook', 'inventory', 'report', 'lowstock', 'customers', 'settings', 'shifts', 'stock_in', 'expenses'].includes(tab)
              ? 'overflow-hidden'
              : 'overflow-y-auto p-4 sm:p-5 space-y-4'
          }`}
        >
          <TabErrorBoundary tabKey={tab} onReset={() => setTab('dashboard')}>
          {tab === 'dashboard' && (
            <DashboardPage
              key={`dash_${brandScopeKey}`}
              brandScopeKey={brandScopeKey}
              products={products}
              orders={orders}
              cashbook={cashbook}
              stockIns={stockIns}
              staffList={staffList}
              auditLogs={auditLogs}
              workspace={workspace}
              wsId={wsId}
              shopBrand={shopBrand}
              securityConfig={securityConfig}
              preset={preset}
              period={reportPeriod}
              isLoading={Boolean(user) && (!wsId || !syncedFlags.products || !syncedFlags.orders || !syncedFlags.cashbook)}
              onChangePeriod={setReportPeriod}
              onGoPos={() => setTab('pos')}
              onGoInventory={() => setTab('inventory')}
              onGoCashbook={() => setTab('cashbook')}
              onGoExpenses={() => setTab('expenses')}
              onGoSettings={(subTab) => {
                setSettingsInitialTab(subTab || 'brand');
                setTab('settings');
              }}
              onGoHrStaff={() => setTab('hr_staff')}
              onGoLowStock={() => setTab('lowstock')}
            />
          )}
          {tab === 'pos' && (
            <PosPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              products={products}
              searchQuery=""
              usage={usage}
              limits={limits}
              shopBrand={shopBrand}
              preset={preset}
              onGoInventory={() => setTab('inventory')}
              onGoSettings={() => setTab('settings')}
            />
          )}
          {tab === 'orders' && (
            <OrdersPage
              orders={orders}
              products={products}
              catalogs={masterCatalogs}
              workspace={workspace}
              cashbook={cashbook}
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              isLoading={Boolean(user) && (!wsId || !syncedFlags.orders)}
              onNavigateTab={(nextTab) => setTab(nextTab)}
              onPrintOrder={(o) => setReprintOrder(o)}
              onLocalOrderAdd={(newOrder) => {
                setOrders((prev) => {
                  const next = [newOrder, ...prev];
                  persistGuestList('orders', next);
                  return next;
                });
                logAudit('CREATE', 'Đơn hàng', `Tạo đơn ${newOrder.id} (${new Intl.NumberFormat('vi-VN').format(Number(newOrder.total) || 0)} đ)`);
              }}
              onLocalOrderPatch={(orderId, patch) => {
                setOrders((prev) => {
                  const next = prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
                  persistGuestList('orders', next);
                  return next;
                });
                logAudit('UPDATE', 'Đơn hàng', `Cập nhật đơn ${orderId}${patch.shippingStatus ? ` → ${patch.shippingStatus}` : patch.codStatus ? ` (COD: ${patch.codStatus})` : ''}`);
              }}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Thu – Chi', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onLocalProductPatch={handleLocalProductPatch}
            />
          )}
          {tab === 'cashbook' && (
            <CashbookPage
              wsId={wsId}
              cashbook={cashbook}
              catalogs={masterCatalogs}
              isDemoMode={isDemoMode}
              defaultCollectorName={user?.displayName || 'Chủ cửa hàng'}
              onLocalAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Sổ Thu – Chi', `${entry.type === 'in' ? 'Thu' : 'Chi'} "${entry.title}" (${entry.amount}đ)`);
              }}
              onLocalDelete={(id) => {
                handleLocalCashbookDelete(id);
                logAudit('DELETE', 'Sổ Thu – Chi', `Xóa phiếu ${id}`);
              }}
            />
          )}
          {(tab === 'inventory' || tab === 'materials') && (
            <InventoryPage
              mode={tab === 'materials' ? 'materials' : 'commerce'}
              user={user}
              wsId={wsId}
              workspace={workspace}
              products={products}
              orders={orders}
              limits={limits}
              privacyPin={privacyPin}
              setPrivacyPin={setPrivacyPin}
              preset={preset}
              catalogs={masterCatalogs}
              onGoStockIn={() => setTab('stock_in')}
              onGoProduction={() => setTab('production')}
              onNavigateTab={(nextTab) => setTab(nextTab)}
              onLocalImageUpdate={handleLocalProductImage}
              onLogAudit={logAudit}
              onLocalProductAdd={handleLocalProductAdd}
              onLocalProductPatch={(prodId, patch) => {
                handleLocalProductPatch(prodId, patch);
                if (patch?.name) logAudit('UPDATE', 'Sản phẩm & Định lượng', `Cập nhật "${patch.name}" (${prodId})`);
              }}
              onLocalProductDelete={handleLocalProductDelete}
            />
          )}
          {tab === 'report' && (
            <DailyReportPage
              orders={orders}
              cashbook={cashbook}
              products={products}
              shopBrand={shopBrand}
              preset={preset}
              period={reportPeriod}
              onChangePeriod={setReportPeriod}
              onGoPos={() => setTab('pos')}
              onGoOrders={() => setTab('orders')}
              onGoShifts={() => setTab('shifts')}
            />
          )}
          {tab === 'lowstock' && (
            <LowStockPage
              products={products}
              onGoInventory={() => setTab('inventory')}
            />
          )}
          {tab === 'customers' && (
            <CustomersPage
              user={user}
              wsId={wsId}
              isDemoMode={isDemoMode}
              cashbook={cashbook}
              orders={orders}
              partners={partners}
              preset={preset}
              onLocalPartnerSave={handleLocalPartnerSave}
              onLocalPartnerDelete={handleLocalPartnerDelete}
              onLocalCashbookAdd={(entry) => {
                handleLocalCashbookAdd(entry);
                logAudit('CREATE', 'Công nợ KH & NCC', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onCollectDebt={async (row) => {
                const isSupplier = row.debtType === 'supplier' || String(row.id || '').startsWith('SUP-');
                const paidId = `TXN-${Date.now().toString().slice(-6)}`;
                const paidEntry = {
                  id: paidId,
                  type: isSupplier ? 'out' : 'in',
                  ...(isSupplier ? { expenseGroup: 'Nhập hàng' } : {}),
                  title: isSupplier
                    ? `Trả nợ NCC ${row.partner} (${row.id})`
                    : `${row.partner} thanh toán nợ (${row.id})`,
                  partner: row.partner,
                  phone: row.phone || '',
                  amount: row.amount,
                  date: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
                };
                setCashbook((prev) => {
                  const next = [paidEntry, ...prev.filter((c) => c.id !== row.id)];
                  persistGuestList('cashbook', next);
                  return next;
                });
                logAudit('UPDATE', 'Công nợ KH & NCC', `${paidEntry.title} (${new Intl.NumberFormat('vi-VN').format(Number(row.amount) || 0)} đ)`);
                if (!isDemoMode && wsId && user?.uid) {
                  setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', paidId), {
                    ...paidEntry,
                    createdAt: serverTimestamp(),
                  }).catch(() => {});
                  if (row.id) {
                    setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', row.id), {
                      type: isSupplier ? 'out' : 'in',
                      settledBy: paidId,
                      updatedAt: serverTimestamp(),
                    }, { merge: true }).catch(() => {});
                  }
                }
              }}
              onGoCashbook={() => setTab('cashbook')}
            />
          )}
          {tab === 'shifts' && (
            <ShiftsPage
              user={user}
              wsId={wsId}
              orders={orders}
              cashbook={cashbook}
              products={products}
              shifts={shifts}
              staffList={staffList}
              roster={roster}
              attendance={attendance}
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
              onLocalStaffAdd={(emp) => setStaffList((prev) => [emp, ...prev])}
              onLocalStaffDelete={(id) => setStaffList((prev) => prev.filter((e) => e.id !== id))}
              onLocalRosterChange={(k, v) =>
                setRosterByWeek((prev) => {
                  const next = { ...prev, default: { ...(prev?.default || {}), [k]: v } };
                  if (!user) writeGuestJson(`fdl_guest_roster_${brandScopeKey}`, next);
                  return next;
                })
              }
              onLocalAttendanceAdd={(rec) => setAttendance((prev) => [rec, ...prev])}
              onLocalAttendanceUpdate={(id, patch) =>
                setAttendance((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
              }
            />
          )}
          {tab === 'hr_staff' && (
            <HrStaffPage
              user={user}
              wsId={wsId}
              limits={limits}
              onOpenPricing={() => setShowPricing(true)}
              staffList={staffList}
              rosterByWeek={rosterByWeek}
              attendance={attendance}
              cashbook={cashbook}
              onNavigateTab={(nextTab) => setTab(nextTab)}
              onLocalStaffAdd={(emp) => {
                setStaffList((prev) => {
                  const next = [emp, ...prev];
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_staff_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  const nextMembers = syncStaffToSecurityMembers(next, securityConfig?.staffMembers || []);
                  const nextSec = { ...securityConfig, staffMembers: nextMembers };
                  setSecurityConfig(nextSec);
                  saveSecurityConfig(wsId, nextSec);
                  if (!isDemoMode && wsId && user?.uid) {
                    syncWorkspaceStaffInvites({
                      ownerUid: user.uid,
                      wsId,
                      shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                      industryId,
                      staffMembers: nextMembers,
                      prevMembers: securityConfig?.staffMembers || [],
                    }).catch(() => {});
                  }
                  return next;
                });
                logAudit('CREATE', 'Nhân sự', `Thêm nhân viên ${emp.name} (${emp.id})${emp.loginEnabled ? ` • Cấp Gmail ${emp.loginEmail}` : ''}`);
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
                  const nextMembers = syncStaffToSecurityMembers(next, securityConfig?.staffMembers || []);
                  const nextSec = { ...securityConfig, staffMembers: nextMembers };
                  setSecurityConfig(nextSec);
                  saveSecurityConfig(wsId, nextSec);
                  if (!isDemoMode && wsId && user?.uid) {
                    syncWorkspaceStaffInvites({
                      ownerUid: user.uid,
                      wsId,
                      shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                      industryId,
                      staffMembers: nextMembers,
                      prevMembers: securityConfig?.staffMembers || [],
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
                setStaffList((prev) => {
                  const next = prev.filter((e) => e.id !== id);
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_staff_${brandScopeKey}`, JSON.stringify(next)); } catch {}
                  }
                  const nextMembers = syncStaffToSecurityMembers(next, securityConfig?.staffMembers || []);
                  const nextSec = { ...securityConfig, staffMembers: nextMembers };
                  setSecurityConfig(nextSec);
                  saveSecurityConfig(wsId, nextSec);
                  if (user?.uid && wsId) {
                    deleteDoc(doc(db, 'webapp_workspaces', wsId, 'staff', id)).catch(() => {});
                    syncWorkspaceStaffInvites({
                      ownerUid: user.uid,
                      wsId,
                      shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                      industryId,
                      staffMembers: nextMembers,
                      prevMembers: securityConfig?.staffMembers || [],
                    }).catch(() => {});
                  }
                  return next;
                });
                logAudit('DELETE', 'Nhân sự', `Xóa nhân viên ${id}`);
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
          {tab === 'hr_payroll' && (
            <HrPayrollPage
              user={user}
              wsId={wsId}
              staffList={staffList}
              roster={roster}
              rosterByWeek={rosterByWeek}
              attendance={attendance}
              cashbook={cashbook}
              orders={orders}
              onNavigateTab={(nextTab) => setTab(nextTab)}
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
          {(tab === 'stock_in' || tab === 'production') && (
            <StockInPage
              mode={tab === 'production' ? 'production' : 'commerce'}
              user={user}
              wsId={wsId}
              products={products}
              orders={orders}
              stockIns={stockIns}
              catalogs={masterCatalogs}
              preset={preset}
              onGoMaterials={() => setTab('materials')}
              onGoInventory={() => setTab('inventory')}
              onNavigateTab={(nextTab) => setTab(nextTab)}
              onLocalProductPatch={handleLocalProductPatch}
              onLocalCashbookAdd={handleLocalCashbookAdd}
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
              products={products}
              orders={orders}
              staffList={staffList}
              tier={activeTier}
              limits={limits}
              activeEntitlement={activeEntitlement}
              preset={preset}
              initialTab={settingsInitialTab}
              industryId={industryId}
              catalogs={masterCatalogs}
              securityConfig={securityConfig}
              auditLogs={auditLogs}
              rolePermissions={rolePermissions}
              onOpenPricing={() => setShowPricing(true)}
              onSignInGoogle={() => signInWithPopup(auth, googleProvider).catch(() => {})}
              onNavigateTab={(nextTab) => setTab(nextTab)}
              onUpdateRolePermissions={(nextPerms) => {
                setRolePermissions(nextPerms);
                try {
                  localStorage.setItem(`fdl_role_perms_${wsId || 'demo'}`, JSON.stringify(nextPerms));
                } catch {}
                setWorkspace((prev) => ({ ...(prev || {}), rolePermissions: nextPerms }));
                if (!isDemoMode && wsId) {
                  setDoc(doc(db, 'webapp_workspaces', wsId), { rolePermissions: nextPerms }, { merge: true }).catch(() => {});
                }
                logAudit('SECURITY', 'Phân quyền chi tiết', 'Cập nhật ma trận quyền Quản lý / Thu ngân');
              }}
              activeSessions={activeSessions}
              currentDeviceId={deviceId}
              onRevokeSession={(sessId) => {
                setActiveSessions((prev) => prev.map((s) => (s.id === sessId ? { ...s, revoked: true } : s)));
                if (!isDemoMode && wsId) {
                  setDoc(
                    doc(db, 'webapp_workspaces', wsId, 'sessions', sessId),
                    { revoked: true, updatedAt: serverTimestamp() },
                    { merge: true }
                  ).catch(() => {});
                }
                logAudit('SECURITY', 'Thiết bị đăng nhập', `Đăng xuất từ xa thiết bị ${sessId}`);
              }}
              onGoHrStaff={() => setTab('hr_staff')}
              onUpdateSecurityConfig={(nextCfg, auditSummary) => {
                const prevMembers = securityConfig?.staffMembers || [];
                setSecurityConfig(nextCfg);
                saveSecurityConfig(wsId, nextCfg);
                if (!isDemoMode && wsId) {
                  setDoc(doc(db, 'webapp_workspaces', wsId), { securityConfig: nextCfg }, { merge: true }).catch(() => {});
                  if (!staffSession && user?.uid) {
                    syncWorkspaceStaffInvites({
                      ownerUid: user.uid,
                      wsId,
                      shopName: shopBrand?.shopName || workspace?.shopName || 'Cửa hàng',
                      industryId,
                      staffMembers: nextCfg.staffMembers || [],
                      prevMembers,
                    }).catch(() => {});
                  }
                }
                logAudit('SECURITY', 'Bảo mật & GPS', auditSummary || 'Cập nhật phân quyền Gmail / Tọa độ cửa hàng');
              }}
              onLogAudit={logAudit}
              onUpdateCatalogs={(nextCat) => {
                setMasterCatalogs(nextCat);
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
              onWorkspaceUpdate={(patch) => setWorkspace((prev) => ({ ...(prev || {}), ...patch }))}
              onOpenGuide={() => setShowGuide(true)}
              onOpenFeedback={() => setShowFeedback(true)}
              versionInfo={versionInfo}
              industryName={preset.name}
              onApplyUpdate={handleApplyUpdate}
              onClearDemoData={async () => {
                demoClearedRef.current = true;
                try {
                  localStorage.setItem(`fdl_pos_demo_cleared_${wsId || 'demo'}`, '1');
                  if (!user) {
                    localStorage.setItem(`fdl_pos_demo_cleared_${brandScopeKey}`, '1');
                    localStorage.setItem('fdl_pos_demo_cleared_demo', '1');
                  }
                  localStorage.setItem(`fdl_recurring_expenses_${wsId || 'demo'}_${industryId || 'core'}`, '[]');
                } catch {}
                setRawProducts((prev) => {
                  const next = prev.filter((x) => !allDemoIds.prods.has(x.id) && !/^sp-\d+$/i.test(x.id));
                  if (!user) writeGuestJson(`fdl_guest_products_${brandScopeKey}`, next);
                  return next;
                });
                setProducts((prev) => prev.filter((x) => !allDemoIds.prods.has(x.id) && !/^sp-\d+$/i.test(x.id)));
                setOrders((prev) => {
                  const next = prev.filter((x) => !allDemoIds.orders.has(x.id));
                  if (!user) writeGuestJson(`fdl_guest_orders_${brandScopeKey}`, next);
                  return next;
                });
                setCashbook((prev) => {
                  const next = prev.filter((x) => !allDemoIds.cashbook.has(x.id));
                  if (!user) writeGuestJson(`fdl_guest_cashbook_${brandScopeKey}`, next);
                  return next;
                });
                setShifts((prev) => {
                  const next = prev.filter((x) => !allDemoIds.shifts.has(x.id));
                  if (!user) writeGuestJson(`fdl_guest_shifts_${brandScopeKey}`, next);
                  return next;
                });
                setStockIns((prev) => {
                  const next = prev.filter((x) => !allDemoIds.stockIns.has(x.id));
                  if (!user) writeGuestJson(`fdl_guest_stockins_${brandScopeKey}`, next);
                  return next;
                });
                setAttendance((prev) => {
                  const next = prev.filter((x) => !allDemoIds.attendance.has(x.id));
                  if (!user) writeGuestJson(`fdl_guest_att_${brandScopeKey}`, next);
                  return next;
                });
                setStaffList((prev) => {
                  const next = prev.filter((x) => !/^EMP-10000[123]$/.test(String(x.id || '')));
                  if (!user) writeGuestJson(`fdl_guest_staff_${brandScopeKey}`, next);
                  return next;
                });
                setRosterByWeek({});
                if (!user) writeGuestJson(`fdl_guest_roster_${brandScopeKey}`, {});
                setWorkspace((prev) => ({ ...(prev || {}), demoCleared: true }));
                if (!isDemoMode && wsId) {
                  await clearWorkspaceDemoData(wsId);
                }
              }}
            />
          )}
          </TabErrorBoundary>
        </main>
      </div>

      {reprintOrder && (
        <ReceiptModal
          order={reprintOrder}
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => setReprintOrder(null)}
        />
      )}

      <SideDrawer
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Hướng dẫn nhanh 3 bước"
        footer={
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="px-4 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            Đã hiểu
          </button>
        }
      >
        <div className="divide-y divide-slate-200 text-xs text-slate-700 leading-relaxed">
          <div className="pb-3">
            <div className="font-bold text-slate-900 mb-1">Bước 1: Thêm sản phẩm &amp; Số tài khoản VietQR</div>
            <div>Vào <strong>Cài đặt &amp; Thương hiệu</strong> → <strong>Thanh toán &amp; Máy in</strong> để điền số tài khoản ngân hàng nhận tiền.</div>
          </div>
          <div className="py-3">
            <div className="font-bold text-slate-900 mb-1">Bước 2: Bán hàng nhanh &amp; in phiếu</div>
            <div>Chọn mặt hàng bên trái, chọn Tiền mặt hoặc VietQR bên phải → bấm <strong>Chốt đơn &amp; In phiếu</strong> (hỗ trợ khổ K58, K80, A5, A4 và máy in Bluetooth).</div>
          </div>
          <div className="pt-3">
            <div className="font-bold text-slate-900 mb-1">Bước 3: Theo dõi Sổ Thu – Chi &amp; Công nợ</div>
            <div>Ghi khoản chi nhập hàng hoặc công nợ ở mục <strong>Sổ Thu – Chi</strong> để Tổng quan tự tính <strong>Lãi/Lỗ dòng tiền</strong> thật.</div>
          </div>
        </div>
      </SideDrawer>

      <SideDrawer
        open={showFeedback}
        onClose={() => setShowFeedback(false)}
        title="Gửi góp ý cải tiến"
        subtitle="Nhắn trực tiếp tính năng bạn cần để đội ngũ File Đi Làm cải tiến"
        onSubmit={handleSendFeedback}
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowFeedback(false)}
              className="px-4 h-9 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
            {!fbSent && (
              <button
                type="submit"
                className="px-5 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Gửi góp ý
              </button>
            )}
          </>
        }
      >
        {fbSent ? (
          <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
            Cảm ơn bạn! Góp ý đã được gửi tới đội ngũ File Đi Làm.
          </div>
        ) : (
          <textarea
            rows={5}
            required
            value={fbText}
            onChange={(e) => setFbText(e.target.value)}
            placeholder="VD: Thêm chức năng quét mã vạch bằng camera điện thoại..."
            className="w-full p-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
          />
        )}
      </SideDrawer>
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
                onClick={() => signOut(auth).then(() => window.location.replace('/'))}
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
                onClick={async () => {
                  await signOut(auth).catch(() => {});
                  window.location.replace('/');
                }}
                className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Đăng xuất về trang chủ
              </button>
            </div>
          </div>
        </div>
      )}

      <SideDrawer
        open={showPricing}
        onClose={() => {
          setShowPricing(false);
          setInitialUpgradePlan('');
        }}
        title="Gói sử dụng & Nâng cấp"
        subtitle="Mở đủ 8 phân hệ lõi ở mọi gói • Thanh toán VietQR kích hoạt tức thì"
        widthClass="max-w-5xl"
      >
        <PricingSection
          currentTier={tier}
          industryId={industryId}
          initialPlanId={initialUpgradePlan}
          user={user}
          coreVersion={remoteVersions?.coreVersion || 'v1.2.0'}
          industryVersion={remoteVersions?.industryVersions?.[industryId] || 'v1.2.0'}
          onSelectFree={() => {
            setShowPricing(false);
            setInitialUpgradePlan('');
          }}
          onRequireLogin={() => signInWithPopup(auth, googleProvider).catch(() => {})}
          onUpgradeSuccess={() => logAudit('UPDATE', 'Gói dịch vụ', 'Kích hoạt nâng cấp gói thành công qua VietQR')}
        />
      </SideDrawer>

      <OnboardingModal
        open={showOnboarding && !staffSession && !previewTier && (Boolean(user) || isGuestTrial)}
        initialShopName={trialMeta?.shopName || shopBrand?.shopName || workspace?.shopName || ''}
        initialIndustryId={trialMeta?.industryId || launchContext?.industry || workspace?.industry || 'retail_fnb'}
        initialOwnerName={trialMeta?.ownerName || trialMeta?.fullName || shopBrand?.ownerName || workspace?.ownerName || user?.displayName || ''}
        initialProvince={trialMeta?.province || shopBrand?.province || workspace?.province || ''}
        onClose={() => {
          try {
            localStorage.removeItem('fdl_needs_onboarding');
          } catch {}
          setShowOnboarding(false);
        }}
        onComplete={handleCompleteOnboarding}
      />

      {typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && !window.__agentationVanilla && (
        <Agentation />
      )}
    </div>
  );
}
