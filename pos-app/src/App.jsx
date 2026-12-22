import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db } from './firebase';
import { APP_ID, getEffectiveLimits, getMonthKey } from './services/quota';
import { decryptText, isEncryptedValue } from './services/crypto';
import { DEMO_CASHBOOK, DEMO_ORDERS, DEMO_PRODUCTS } from './services/demoData';
import {
  claimPendingEntitlement,
  ensureWorkspaceAndSeed,
  submitBetaFeedback,
  trackSignInTelemetry,
} from './services/posStore';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PosPage from './pages/PosPage';
import OrdersPage from './pages/OrdersPage';
import CashbookPage from './pages/CashbookPage';
import InventoryPage from './pages/InventoryPage';
import ReceiptModal from './components/ReceiptModal';

const APP_VERSION = 'v1.0.0';

export default function App() {
  const [user, setUser] = useState(undefined);
  const [wsId, setWsId] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [rawProducts, setRawProducts] = useState([]);
  const [products, setProducts] = useState(DEMO_PRODUCTS.map((p) => ({ ...p, displayName: p.name })));
  const [orders, setOrders] = useState(DEMO_ORDERS);
  const [cashbook, setCashbook] = useState(DEMO_CASHBOOK);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [tier, setTier] = useState('free');
  const [freeBetaMode, setFreeBetaMode] = useState(true);
  const [usage, setUsage] = useState({ ordersCount: 0, proActionsCount: 0 });
  const [tab, setTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [privacyPin, setPrivacyPin] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);
  const [fbText, setFbText] = useState('');
  const [fbSent, setFbSent] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [reprintOrder, setReprintOrder] = useState(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u || null);
      if (!u) {
        setWsId('');
        return;
      }
      try { localStorage.setItem('fdl_last_app', 'pos'); } catch {}
      try {
        const id = await ensureWorkspaceAndSeed(u);
        setWsId(id);
        setSyncError('');
        setIsDemoMode(false);
        trackSignInTelemetry(u).catch(() => {});
        claimPendingEntitlement(u).catch(() => {});
      } catch (err) {
        setWsId(`${u.uid}_${APP_ID}`);
        setIsDemoMode(true);
        setSyncError(
          err?.code === 'permission-denied'
            ? 'Đang chạy chế độ Dữ liệu Mẫu (0.05s) do Firestore Rules mới chưa deploy. Chạy `firebase deploy --only firestore:rules` để lưu dữ liệu thật lên Cloud.'
            : err?.message || 'Lỗi kết nối Cloud, đang dùng Dữ liệu Mẫu.'
        );
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user || !wsId) return undefined;
    const monthKey = getMonthKey();

    const onErr = (err) => {
      if (err?.code === 'permission-denied') {
        setIsDemoMode(true);
      }
    };

    const unsubWs = onSnapshot(doc(db, 'webapp_workspaces', wsId), (snap) => {
      if (snap.exists()) setWorkspace(snap.data());
    }, onErr);
    const unsubProds = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'products'),
      (snap) => {
        if (!snap.empty) {
          setIsDemoMode(false);
          setRawProducts(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        }
      },
      onErr
    );
    const unsubOrders = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'orders'),
      (snap) => {
        if (!snap.empty) setOrders(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
      },
      onErr
    );
    const unsubCashbook = onSnapshot(
      collection(db, 'webapp_workspaces', wsId, 'cashbook'),
      (snap) => {
        if (!snap.empty) setCashbook(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
      },
      onErr
    );
    const unsubEnt = onSnapshot(doc(db, 'webapp_entitlements', user.uid), (snap) => {
      const appTier = snap.exists() ? snap.data()?.apps?.[APP_ID]?.tier : 'free';
      setTier(appTier || 'free');
    });
    const unsubCfg = onSnapshot(doc(db, 'webapp_config', APP_ID), (snap) => {
      if (snap.exists()) setFreeBetaMode(snap.data()?.freeBetaMode !== false);
    });
    const unsubUsage = onSnapshot(
      doc(db, 'webapp_usage', `${user.uid}_${APP_ID}_${monthKey}`),
      (snap) => {
        if (snap.exists()) setUsage(snap.data());
      }
    );

    return () => {
      unsubWs();
      unsubProds();
      unsubOrders();
      unsubCashbook();
      unsubEnt();
      unsubCfg();
      unsubUsage();
    };
  }, [user, wsId]);

  useEffect(() => {
    if (isDemoMode && rawProducts.length === 0) return;
    let active = true;
    (async () => {
      const resolved = await Promise.all(
        rawProducts.map(async (p) => {
          if (isEncryptedValue(p.name)) {
            return { ...p, displayName: await decryptText(p.name, privacyPin) };
          }
          return { ...p, displayName: p.name };
        })
      );
      if (active) setProducts(resolved);
    })();
    return () => {
      active = false;
    };
  }, [rawProducts, privacyPin, isDemoMode]);

  const limits = useMemo(() => getEffectiveLimits(tier, freeBetaMode), [tier, freeBetaMode]);

  if (user === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Đang khởi động FILE ĐI LÀM POS...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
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

  const navItems = [
    { group: 'TỔNG QUAN', id: 'dashboard', label: 'Tổng quan & Việc hôm nay', icon: LayoutDashboard },
    { group: 'QUẦY BÁN HÀNG', id: 'pos', label: 'Bán hàng tại quầy (POS)', icon: ShoppingCart },
    { group: 'QUẦY BÁN HÀNG', id: 'orders', label: 'Lịch sử Phiếu tính tiền', icon: Receipt, badge: orders.length },
    { group: 'VẬN HÀNH & KHO', id: 'cashbook', label: 'Sổ Thu – Chi & Công nợ', icon: Wallet, badge: cashbook.length },
    { group: 'VẬN HÀNH & KHO', id: 'inventory', label: 'Kho hàng & Bảo mật', icon: Package, badge: products.length },
  ];

  const groups = ['TỔNG QUAN', 'QUẦY BÁN HÀNG', 'VẬN HÀNH & KHO'];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar trái 240px */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-60 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/logo.jpg"
                alt="File Đi Làm"
                className="w-8 h-8 rounded-lg object-cover border border-slate-200"
              />
              <div>
                <div className="font-extrabold text-slate-900 text-sm leading-none flex items-center gap-1.5">
                  <span>File Đi Làm</span>
                  <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 rounded">
                    {APP_VERSION}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-slate-500 mt-0.5">POS &amp; Tài chính Mini</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-4">
            {groups.map((grp) => (
              <div key={grp}>
                <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  {grp}
                </div>
                <div className="space-y-0.5">
                  {navItems
                    .filter((item) => item.group === grp)
                    .map((item) => {
                      const Icon = item.icon;
                      const active = tab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setTab(item.id);
                            setSidebarOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                            active
                              ? 'bg-emerald-50 text-emerald-700 font-bold'
                              : 'text-slate-600 hover:bg-slate-50 font-medium'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {typeof item.badge === 'number' && (
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">{limits.label}</span>
              <span className="text-[10px] font-mono text-emerald-700 font-bold">{APP_VERSION}</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              Đơn tháng: {usage.ordersCount || 0}
              {limits.monthlyOrders === -1 ? '' : ` / ${limits.monthlyOrders}`}
            </div>
            {tier === 'free' && (
              <a
                href="/ecom"
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
              >
                <Sparkles className="w-3 h-3" /> Mở khóa gói Trọn đời &rarr;
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFeedback(true)}
            className="w-full py-2 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" /> Góp ý Beta
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh sản phẩm, danh mục..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('pos')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-emerald-600" /> Bán nhanh
            </button>
            <button
              type="button"
              onClick={() => setTab('cashbook')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Ghi Thu / Chi
            </button>

            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  className="w-7 h-7 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="text-right leading-tight">
                <div className="text-xs font-bold text-slate-900">
                  {user.displayName || 'Chủ cửa hàng'}
                </div>
                <div className="text-[10px] text-slate-500">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              title="Đăng xuất"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-red-600"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {syncError && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>{syncError}</div>
            </div>
          )}

          {tab === 'dashboard' && (
            <DashboardPage
              products={products}
              orders={orders}
              cashbook={cashbook}
              onGoPos={() => setTab('pos')}
              onGoInventory={() => setTab('inventory')}
              onGoCashbook={() => setTab('cashbook')}
            />
          )}
          {tab === 'pos' && (
            <PosPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              products={products}
              searchQuery={searchQuery}
              usage={usage}
              limits={limits}
              onGoInventory={() => setTab('inventory')}
            />
          )}
          {tab === 'orders' && (
            <OrdersPage orders={orders} onPrintOrder={(o) => setReprintOrder(o)} />
          )}
          {tab === 'cashbook' && (
            <CashbookPage
              wsId={wsId}
              cashbook={cashbook}
              isDemoMode={isDemoMode}
              onLocalAdd={(entry) => setCashbook((prev) => [entry, ...prev])}
              onLocalDelete={(id) => setCashbook((prev) => prev.filter((c) => c.id !== id))}
            />
          )}
          {tab === 'inventory' && (
            <InventoryPage
              user={user}
              wsId={wsId}
              workspace={workspace}
              products={products}
              orders={orders}
              limits={limits}
              privacyPin={privacyPin}
              setPrivacyPin={setPrivacyPin}
            />
          )}
        </main>
      </div>

      {reprintOrder && (
        <ReceiptModal
          order={reprintOrder}
          workspace={workspace}
          onClose={() => setReprintOrder(null)}
        />
      )}

      {showFeedback && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendFeedback}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-3 shadow-xl"
          >
            <h3 className="font-bold text-slate-900 text-base">Góp ý phát triển (Beta)</h3>
            <p className="text-xs text-slate-500">
              Bạn cần thêm tính năng gì hoặc thấy chỗ nào chưa tiện, nhắn trực tiếp tại đây nhé!
            </p>
            {fbSent ? (
              <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                Cảm ơn bạn! Góp ý đã được gửi tới đội ngũ FILE ĐI LÀM.
              </div>
            ) : (
              <textarea
                rows={4}
                required
                value={fbText}
                onChange={(e) => setFbText(e.target.value)}
                placeholder="VD: Thêm chức năng quét mã vạch bằng camera điện thoại..."
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFeedback(false)}
                className="px-4 h-9 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
              >
                Đóng
              </button>
              {!fbSent && (
                <button
                  type="submit"
                  className="px-4 h-9 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                >
                  Gửi góp ý
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
