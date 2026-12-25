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
import SaaSSelect from './components/SaaSSelect';
import PricingSection from './components/PricingSection';
import MasterSearch from './components/MasterSearch';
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
  const [tab, setTab] = useState('dashboard');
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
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
  const [launchContext, setLaunchContext] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const shopParam = params.get('shop');
        if (shopParam) {
          sessionStorage.setItem('fdl_target_shop_ws', shopParam.trim());
        }
        const indParam = params.get('industry');
        if (indParam) {
          const ctx = {
            appId: 'pos',
            industry: indParam,
            guestTrial: Boolean(window.__FDL_LAUNCH_CONTEXT__?.guestTrial ?? true),
          };
          localStorage.setItem('fdl_launch_ctx', JSON.stringify(ctx));
          return ctx;
        }
        if (shopParam) {
          window.history.replaceState({}, '', '/');
        }
        if (window.location.hash === '#phan-he') {
          window.history.replaceState({}, '', '/');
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
  const profileRef = useRef(null);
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
    window.__FDL_SET_CONTEXT__ = (ctx) => setLaunchContext(ctx || null);
    return () => {
      if (window.__FDL_SET_CONTEXT__) delete window.__FDL_SET_CONTEXT__;
    };
  }, []);

  const handleBackToPortal = () => {
    setProfileOpen(false);
    if (typeof window.__FDL_BACK_TO_PORTAL__ === 'function') {
      window.__FDL_BACK_TO_PORTAL__();
    } else {
      window.location.href = '/?view=portal';
    }
  };

  useEffect(() => {
    function handleOutside(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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
    if (!flag && wsId) {
      try {
        flag = localStorage.getItem(`fdl_pos_demo_cleared_${wsId}`) === '1';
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
  }, [workspace?.demoCleared, wsId, isDemoMode, allDemoIds]);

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
    if (ds.roster) setRoster(ds.roster);
  }, [launchContext?.industry, rawProducts.length, orders.length, cashbook.length, syncedFlags.products, syncedFlags.orders, syncedFlags.cashbook]);

  useEffect(() => {
    if (!user || !wsId) {
      if (!user && (launchContext?.guestTrial || launchContext?.industry)) {
        const ds = getDemoDataset(launchContext?.industry);
        setRawProducts(ds.products);
        setProducts(ds.products.map((p) => ({ ...p, displayName: p.name })));
        setOrders(ds.orders);
        setCashbook(ds.cashbook);
        setShifts(ds.shifts);
        setStockIns(ds.stockIns);
        try {
          const scopeKey = launchContext?.industry || 'retail_fnb';
          const savedStaff = JSON.parse(localStorage.getItem(`fdl_guest_staff_${scopeKey}`) || 'null');
          const savedRoster = JSON.parse(localStorage.getItem(`fdl_guest_roster_${scopeKey}`) || 'null');
          const savedAtt = JSON.parse(localStorage.getItem(`fdl_guest_att_${scopeKey}`) || 'null');
          setStaffList(Array.isArray(savedStaff) ? savedStaff : (ds.staff || DEMO_STAFF));
          setRosterByWeek(savedRoster && typeof savedRoster === 'object' ? savedRoster : { default: ds.roster || DEMO_ROSTER });
          setAttendance(Array.isArray(savedAtt) ? savedAtt : (ds.attendance || DEMO_ATTENDANCE));
        } catch {
          if (ds.staff) setStaffList(ds.staff);
          if (ds.roster) setRosterByWeek({ default: ds.roster });
          if (ds.attendance) setAttendance(ds.attendance);
        }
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
  }, [user, wsId, launchContext?.industry, workspace?.industry]);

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

  if (user === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Đang tải không gian làm việc...
      </div>
    );
  }

  const isGuestTrial =
    !user &&
    Boolean(
      launchContext?.guestTrial ||
        (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('industry'))
    );

  if (!user && !isGuestTrial) {
    return <LoginPage />;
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
      {/* Topbar toàn cục chuẩn ALOCAL (56px, hòa nền xám với Sidebar) */}
      <header className="h-14 bg-[#f4f6f9] px-3 flex items-center justify-between gap-3 flex-shrink-0 z-40">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((s) => !s)}
            aria-label="Toggle Sidebar"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 transition"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setTab('dashboard')}
            className="flex items-center gap-2.5 text-left hover:opacity-85 transition"
            title="Về Trang chủ & Việc hôm nay"
          >
            <img
              src={shopBrand.logoUrl || '/assets/logo.jpg'}
              alt={shopBrand.shopName || 'File Đi Làm'}
              className="w-8 h-8 rounded-full object-cover"
            />
            <span style={{ color: activeTheme.text }} className="font-bold text-base tracking-tight whitespace-nowrap">
              {shopBrand.shopName && shopBrand.shopName !== 'Cửa hàng của tôi' ? shopBrand.shopName : (preset.defaultShopName || 'File Đi Làm')}
            </span>
          </button>
          {launchContext?.title && (
            <span className="hidden lg:inline text-xs font-medium text-slate-500 border-l border-slate-200 pl-2.5 truncate max-w-[180px]">
              {launchContext.title}
            </span>
          )}
        </div>

        <MasterSearch
          products={products}
          orders={orders}
          cashbook={cashbook}
          stockIns={stockIns}
          shifts={shifts}
          auditLogs={auditLogs}
          navItems={navItems}
          preset={preset}
          onSelectTab={(nextTab) => setTab(nextTab)}
          onInspectOrder={(order) => setReprintOrder(order)}
        />

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="https://zalo.me/0938134576"
            target="_blank"
            rel="noopener noreferrer"
            title="Hỗ trợ trực tiếp qua Zalo: 0938.134.576"
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 inline-flex items-center gap-2 text-xs font-medium transition whitespace-nowrap"
          >
            <MessageSquarePlus className="w-4.5 h-4.5 shrink-0" style={{ color: activeTheme.primary }} />
            <span className="hidden sm:inline">Cần hỗ trợ Zalo</span>
          </a>

          {!user ? (
            <div className="flex items-center gap-2">
              <a
                href="/?view=portal"
                className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-medium transition whitespace-nowrap"
                title="Quay về trang chủ để xem bảng giá hoặc đổi ngành nghề khác"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Về trang chủ</span>
              </a>
              <button
                type="button"
                onClick={() => setShowPricing(true)}
                className="h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <span>Nâng cấp gói</span>
              </button>
              <button
                type="button"
                onClick={() => signInWithPopup(auth, googleProvider).catch(() => {})}
                title="Đăng nhập Google để lưu dữ liệu gói Free riêng cho tài khoản của bạn"
                className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <span>Đăng nhập Google</span>
              </button>
            </div>
          ) : (
          <div className="flex items-center gap-2">
            {(!tier || tier === 'free') && !staffSession && (
              <button
                type="button"
                onClick={() => setShowPricing(true)}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-700 text-xs font-semibold transition whitespace-nowrap"
              >
                <span>Nâng cấp gói</span>
              </button>
            )}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((o) => !o)}
              className={`h-11 flex items-center gap-2.5 px-2.5 rounded-xl border transition whitespace-nowrap ${
                profileOpen
                  ? 'bg-white border-slate-200 shadow-[0_2px_8px_rgba(15,23,42,0.08)]'
                  : 'border-transparent hover:bg-white hover:border-slate-200/80 hover:shadow-[0_2px_8px_rgba(15,23,42,0.06)]'
              }`}
            >
              {user?.photoURL && !avatarError ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center shrink-0">
                  {(user?.displayName || user?.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="hidden md:block text-left leading-snug">
                <div className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {user?.displayName || 'Chủ cửa hàng'}
                </div>
                <div className="text-[11px] text-slate-500 whitespace-nowrap">{user?.email}</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:block shrink-0" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 top-[50px] z-50 w-72 rounded-xl border border-slate-200/90 bg-white shadow-xl p-1.5">
                <div className="px-2.5 py-2 border-b border-slate-100 mb-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 whitespace-nowrap">{planSummary.name}</span>
                    {planSummary.expiryLabel && (
                      <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">{planSummary.expiryLabel}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>Đơn tháng này</span>
                      <span className="font-mono font-medium text-slate-700">
                        {usage.ordersCount || 0}
                        {limits.monthlyOrders === -1 ? ' (Không giới hạn)' : ` / ${limits.monthlyOrders.toLocaleString('vi-VN')}`}
                      </span>
                    </div>
                    {limits.monthlyOrders > 0 && (
                      <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all"
                          style={{
                            width: `${Math.min(100, Math.round(((usage.ordersCount || 0) / limits.monthlyOrders) * 100))}%`,
                            backgroundColor: activeTheme.primary,
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
                {!staffSession ? (
                  <div className="px-2.5 py-1.5">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Ngành đang sử dụng
                    </label>
                    <SaaSSelect
                      size="md"
                      value={industryId}
                      align="right"
                      accentColor={activeTheme.primary}
                      ariaLabel="Chuyển nhanh ngành"
                      onChange={(nextInd) => {
                        const nextPreset = getIndustryPreset(nextInd);
                        const nextCtx = { appId: 'pos', industry: nextInd, title: nextPreset.name };
                        try { localStorage.setItem('fdl_launch_ctx', JSON.stringify(nextCtx)); } catch {}
                        setLaunchContext(nextCtx);
                        setProfileOpen(false);
                      }}
                      options={planSummary.allowedIndustries.map((ind) => ({
                        value: ind.id,
                        label: ind.name,
                      }))}
                    />
                  </div>
                ) : (
                  <div className="px-2.5 py-1.5 text-[11px] text-slate-500">
                    Ngành shop: <strong className="text-slate-700">{preset.name}</strong>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium text-slate-700">
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Vai trò: {roleMode === 'owner' ? (preset.ownerTitle || 'Chủ cửa hàng') : roleMode === 'manager' ? 'Quản lý' : 'Thu ngân'}</span>
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700">Gmail</span>
                </div>
                <div className="my-1 border-t border-slate-100" />
                {!staffSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setShowPricing(true);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Bảng giá &amp; Nâng cấp gói</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setShowFeedback(true);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Gửi góp ý</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    window.location.replace('/');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
          </div>
          )}
        </div>
      </header>

      {/* Body: Sidebar trái + Workspace */}
      <div className="flex-1 min-h-0 flex relative">
        {sidebarOpen && (
          <aside className="w-52 bg-[#f4f6f9] flex-shrink-0 flex flex-col">
            <nav className="py-2.5 pl-1 pr-2 space-y-1 flex-1 overflow-y-auto no-scrollbar">
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                const active = tab === item.id;
                const prevGroup = idx > 0 ? navItems[idx - 1].group : null;
                const showGroupHeader = item.group !== prevGroup;
                return (
                  <React.Fragment key={item.id}>
                    {showGroupHeader && (
                      <div className={`px-1.5 pb-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase ${idx > 0 ? 'pt-3.5' : ''}`}>
                        {item.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`w-full px-1.5 py-2 rounded-xl text-xs flex items-center gap-2 transition ${
                        active
                          ? 'bg-white border border-slate-200/80 text-slate-900 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.05)]'
                          : 'text-slate-600 hover:bg-slate-200/60 font-medium border border-transparent'
                      }`}
                    >
                      <Icon
                        style={active ? { color: activeTheme.primary } : undefined}
                        className={`w-4 h-4 shrink-0 ${
                          active ? '' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
            {/* Ghim cố định ở đáy Sidebar: Nút Cài đặt + Phiên bản Core & Industry */}
            <div className="py-2.5 pl-1 pr-2 border-t border-slate-200/70 space-y-1.5">
              {roleMode === 'owner' && (
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className={`w-full px-1.5 py-2 rounded-xl text-xs flex items-center gap-2 transition ${
                    tab === 'settings'
                      ? 'bg-white border border-slate-200/80 text-slate-900 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.05)]'
                      : 'text-slate-600 hover:bg-slate-200/60 font-medium border border-transparent'
                  }`}
                >
                  <Settings
                    style={tab === 'settings' ? { color: activeTheme.primary } : undefined}
                    className={`w-4 h-4 shrink-0 ${tab === 'settings' ? '' : 'text-slate-400'}`}
                  />
                  <span className="truncate flex-1 text-left">Cài đặt &amp; Thương hiệu</span>
                  {versionInfo.hasUpdate && (
                    <span
                      title="Có phiên bản mới"
                      className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                    />
                  )}
                </button>
              )}
              <div className="px-2 pt-0.5 flex flex-col gap-0.5 text-[11px] font-normal text-slate-400 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span>Core Platform</span>
                  <span className="text-slate-400">{remoteVersions.coreVersion || APP_VERSION}</span>
                </div>
                {preset.id !== 'core' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{preset.name}</span>
                    <span className="text-slate-400 shrink-0">
                      {remoteVersions.industryVersions?.[preset.id] || preset.version || 'v1.0.0'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}

        <main
          className={`flex-1 min-h-0 w-full bg-white ${
            sidebarOpen ? 'rounded-tl-[20px] border-t border-l border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.03)]' : 'border-t border-slate-200/80'
          } ${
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
              shopBrand={shopBrand}
              preset={preset}
              period={reportPeriod}
              isLoading={Boolean(user) && (!wsId || !syncedFlags.products || !syncedFlags.orders || !syncedFlags.cashbook)}
              onChangePeriod={setReportPeriod}
              onGoPos={() => setTab('pos')}
              onGoInventory={() => setTab('inventory')}
              onGoCashbook={() => setTab('cashbook')}
              onGoExpenses={() => setTab('expenses')}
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
              wsId={wsId}
              isDemoMode={isDemoMode}
              preset={preset}
              isLoading={Boolean(user) && (!wsId || !syncedFlags.orders)}
              onPrintOrder={(o) => setReprintOrder(o)}
              onLocalOrderAdd={(newOrder) => {
                setOrders((prev) => [newOrder, ...prev]);
                logAudit('CREATE', 'Đơn hàng', `Tạo đơn ${newOrder.id} (${new Intl.NumberFormat('vi-VN').format(Number(newOrder.total) || 0)} đ)`);
              }}
              onLocalOrderPatch={(orderId, patch) => {
                setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)));
                logAudit('UPDATE', 'Đơn hàng', `Cập nhật đơn ${orderId}${patch.shippingStatus ? ` → ${patch.shippingStatus}` : patch.codStatus ? ` (COD: ${patch.codStatus})` : ''}`);
              }}
              onLocalCashbookAdd={(entry) => {
                setCashbook((prev) => [entry, ...prev]);
                logAudit('CREATE', 'Thu – Chi', `${entry.title} (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onLocalProductPatch={(prodId, patch) => {
                setRawProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
                setProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
              }}
            />
          )}
          {tab === 'cashbook' && (
            <CashbookPage
              wsId={wsId}
              cashbook={cashbook}
              catalogs={masterCatalogs}
              isDemoMode={isDemoMode}
              onLocalAdd={(entry) => {
                setCashbook((prev) => [entry, ...prev]);
                logAudit('CREATE', 'Sổ Thu – Chi', `${entry.type === 'in' ? 'Thu' : 'Chi'} "${entry.title}" (${entry.amount}đ)`);
              }}
              onLocalDelete={(id) => {
                setCashbook((prev) => prev.filter((c) => c.id !== id));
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
              onLocalImageUpdate={handleLocalProductImage}
              onLogAudit={logAudit}
              onLocalProductPatch={(prodId, patch) => {
                setRawProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
                setProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
                if (patch?.name) logAudit('UPDATE', 'Sản phẩm & Định lượng', `Cập nhật "${patch.name}" (${prodId})`);
              }}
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
              onLocalCashbookAdd={(entry) => {
                setCashbook((prev) => [entry, ...prev]);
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
                setCashbook((prev) => [
                  paidEntry,
                  ...prev.filter((c) => c.id !== row.id),
                ]);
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
              onLocalCashbookAdd={(entry) => setCashbook((prev) => [entry, ...prev])}
              onLocalProductPatch={(prodId, patch) => {
                setRawProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
                setProducts((prev) => prev.map((p) => (p.id === prodId ? { ...p, ...patch } : p)));
              }}
              onLocalShiftAdd={(rec) => {
                setShifts((prev) => [rec, ...prev]);
                logAudit('CREATE', 'Ca làm việc', `Mở ca ${rec.id} (${rec.staffName} • Đầu két ${new Intl.NumberFormat('vi-VN').format(Number(rec.openingCash) || 0)} đ)`);
              }}
              onLocalShiftUpdate={(id, patch) => {
                setShifts((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
                if (patch?.status === 'closed') {
                  logAudit('UPDATE', 'Ca làm việc', `Chốt ca ${id} (Thực đếm ${new Intl.NumberFormat('vi-VN').format(Number(patch.closingCash) || 0)} đ)`);
                }
              }}
              onLocalStaffAdd={(emp) => setStaffList((prev) => [emp, ...prev])}
              onLocalStaffDelete={(id) => setStaffList((prev) => prev.filter((e) => e.id !== id))}
              onLocalRosterChange={(k, v) => setRoster((prev) => ({ ...prev, [k]: v }))}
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
              onLocalStaffAdd={(emp) => {
                setStaffList((prev) => {
                  const next = [emp, ...prev];
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_staff_${industryId}`, JSON.stringify(next)); } catch {}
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
                    try { localStorage.setItem(`fdl_guest_staff_${industryId}`, JSON.stringify(next)); } catch {}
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
                      try { localStorage.setItem(`fdl_guest_att_${industryId}`, JSON.stringify(nextAtt)); } catch {}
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
                      try { localStorage.setItem(`fdl_guest_roster_${industryId}`, JSON.stringify(updated)); } catch {}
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
                    try { localStorage.setItem(`fdl_guest_staff_${industryId}`, JSON.stringify(next)); } catch {}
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
                    try { localStorage.setItem(`fdl_guest_roster_${industryId}`, JSON.stringify(next)); } catch {}
                  }
                  return next;
                });
              }}
              onLocalRosterWeekReplace={(weekKey, weekMap) => {
                setRosterByWeek((prev) => {
                  const next = { ...prev, [weekKey]: { ...weekMap } };
                  if (!user) {
                    try { localStorage.setItem(`fdl_guest_roster_${industryId}`, JSON.stringify(next)); } catch {}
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
              attendance={attendance}
              cashbook={cashbook}
              onLocalAttendanceAdd={(rec) => {
                setAttendance((prev) => [rec, ...prev]);
                logAudit('CREATE', 'Chấm công', `Chấm công ${rec.staffName} (${rec.dateStr} • ${rec.checkIn})`);
              }}
              onLocalAttendanceUpdate={(id, patch) => {
                setAttendance((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
                logAudit('UPDATE', 'Chấm công', `Cập nhật chấm công ${id}${patch.hours ? ` (${patch.hours}h)` : ''}`);
              }}
              onLocalStaffUpdate={(id, patch) => {
                setStaffList((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
              }}
              onLocalCashbookAdd={(entry) => {
                setCashbook((prev) => [entry, ...prev]);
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
              stockIns={stockIns}
              catalogs={masterCatalogs}
              preset={preset}
              onGoMaterials={() => setTab('materials')}
              onGoInventory={() => setTab('inventory')}
              onLocalProductPatch={(pid, patch) =>
                setProducts((prev) => prev.map((p) => (p.id === pid ? { ...p, ...patch } : p)))
              }
              onLocalCashbookAdd={(entry) => setCashbook((prev) => [entry, ...prev])}
              onLocalStockIn={(rec, target, deltaQty, costVal) => {
                setStockIns((prev) => [rec, ...prev]);
                logAudit('CREATE', tab === 'production' ? 'Sản xuất' : 'Kho hàng', `Lập phiếu ${rec.id} (${rec.slipType}): ${rec.productName} (${deltaQty >= 0 ? '+' : ''}${deltaQty})`);
                setProducts((prev) =>
                  prev.map((p) =>
                    p.id === target.id
                      ? {
                          ...p,
                          stock: Math.max(0, Number(p.stock || 0) + Number(deltaQty || 0)),
                          ...(costVal !== undefined && costVal !== null ? { cost: costVal } : {}),
                        }
                      : p
                  )
                );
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
                setCashbook((prev) => [entry, ...prev]);
                logAudit('CREATE', 'Chi phí định kỳ', `Hạch toán "${entry.title}" (${new Intl.NumberFormat('vi-VN').format(Number(entry.amount) || 0)} đ)`);
              }}
              onGoCashbook={() => setTab('cashbook')}
            />
          )}
          {tab === 'settings' && (
            <SimpleSettingsPage
              key={`settings_${brandScopeKey}`}
              brandScopeKey={brandScopeKey}
              user={user}
              workspace={workspace}
              wsId={wsId}
              products={products}
              initialTab={settingsInitialTab}
              industryId={industryId}
              catalogs={masterCatalogs}
              securityConfig={securityConfig}
              auditLogs={auditLogs}
              rolePermissions={rolePermissions}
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
                  localStorage.setItem(`fdl_recurring_expenses_${wsId || 'demo'}_${industryId || 'core'}`, '[]');
                } catch {}
                setRawProducts((prev) => prev.filter((x) => !allDemoIds.prods.has(x.id) && !/^sp-\d+$/i.test(x.id)));
                setProducts((prev) => prev.filter((x) => !allDemoIds.prods.has(x.id) && !/^sp-\d+$/i.test(x.id)));
                setOrders((prev) => prev.filter((x) => !allDemoIds.orders.has(x.id)));
                setCashbook((prev) => prev.filter((x) => !allDemoIds.cashbook.has(x.id)));
                setShifts((prev) => prev.filter((x) => !allDemoIds.shifts.has(x.id)));
                setStockIns((prev) => prev.filter((x) => !allDemoIds.stockIns.has(x.id)));
                setAttendance((prev) => prev.filter((x) => !allDemoIds.attendance.has(x.id)));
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
          onUpgradeSuccess={() => showToast?.('Đã kích hoạt gói mới thành công!', 'success')}
        />
      </SideDrawer>

      {typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && !window.__agentationVanilla && (
        <Agentation />
      )}
    </div>
  );
}
