import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  Boxes,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Factory,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Package,
  PackageMinus,
  Receipt,
  Settings,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { getIndustryPreset } from '../services/industryPresets';
import { hasPermission } from '../services/quota';
import MasterSearch from './MasterSearch';
import SaaSSelect from './SaaSSelect';

const PERM_BY_TAB = {
  dashboard: 'view_cashbook',
  report: 'view_reports',
  pos: 'always',
  orders: 'always',
  shifts: 'always',
  inventory: 'manage_inventory',
  lowstock: 'manage_inventory',
  stock_in: 'manage_inventory',
  materials: 'manage_inventory',
  production: 'manage_inventory',
  cashbook: 'view_cashbook',
  expenses: 'view_reports',
  customers: 'always',
  hr_staff: 'manage_hr',
  hr_payroll: 'manage_hr',
};

export default function TopNavBar({
  user,
  wsId,
  workspace,
  shopBrand,
  activeTheme,
  preset,
  industryId,
  launchContext,
  tab,
  onSelectTab,
  roleMode = 'owner',
  rolePermissions,
  hiddenNavSet,
  navPrefs,
  tier = 'free',
  limits,
  usage,
  planSummary,
  staffSession,
  versionInfo,
  products = [],
  orders = [],
  cashbook = [],
  stockIns = [],
  shifts = [],
  auditLogs = [],
  navItems = [],
  onOpenPricing,
  onOpenGuide,
  onOpenFeedback,
  onOpenSubscription,
  onSwitchIndustry,
  onBackToPortal,
  onSignInGoogle,
  onSignOut,
  onInspectOrder,
}) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const closeTimerRef = useRef(null);
  const navBarRef = useRef(null);
  const supportRef = useRef(null);
  const profileRef = useRef(null);

  const isPosMode = tab === 'pos';

  const canAccessTab = (tabId) => {
    if (tabId !== 'dashboard' && hiddenNavSet?.has?.(tabId)) return false;
    if (tabId === 'shifts' && preset?.enableShifts === false && !navPrefs?.customized) return false;
    if (tabId === 'production' && preset?.enableRecipe === false) return false;
    if (roleMode === 'owner') return true;
    const perm = PERM_BY_TAB[tabId] || 'always';
    if (perm === 'always') return true;
    if (tabId === 'dashboard' && roleMode === 'manager') return true;
    return hasPermission(roleMode, perm, rolePermissions);
  };

  const navGroups = useMemo(() => {
    const rawGroups = [
      {
        id: 'overview',
        label: 'Tổng quan',
        tabId: 'dashboard',
        icon: LayoutDashboard,
      },
      {
        id: 'goods',
        label: 'Hàng hóa',
        icon: Package,
        columns: [
          {
            heading: 'Sản phẩm',
            items: [
              { id: 'inventory', label: 'Sản phẩm & Combo', desc: 'Danh mục, giá bán & tồn kho', icon: Package },
              { id: 'lowstock', label: 'Sắp hết hàng', desc: 'Cảnh báo hàng dưới định mức', icon: PackageMinus },
            ],
          },
          {
            heading: 'Kho & Định lượng',
            items: [
              { id: 'stock_in', label: 'Nhập – Xuất – Kiểm kho', desc: 'Phiếu nhập NCC & kiểm kê', icon: ArrowDownToLine },
              { id: 'materials', label: 'Nguyên vật liệu', desc: 'Quản lý NVL & bán thành phẩm', icon: Boxes },
              { id: 'production', label: 'Công thức định lượng', desc: preset?.recipeLabel || 'Định mức trừ kho tự động', icon: Factory },
            ],
          },
        ],
      },
      {
        id: 'orders',
        label: 'Đơn hàng',
        icon: Receipt,
        columns: [
          {
            heading: 'Bán hàng & Ca',
            items: [
              { id: 'orders', label: preset?.ordersLabel || 'Hóa đơn bán hàng', desc: 'Tra cứu, in lại & đối soát đơn', icon: Receipt },
              { id: 'shifts', label: preset?.shiftsLabel || 'Mở / Chốt ca', desc: 'Kiểm két đầu ca & bàn giao', icon: Clock },
            ],
          },
        ],
      },
      {
        id: 'customers',
        label: 'Khách hàng',
        tabId: 'customers',
        icon: Users,
      },
      {
        id: 'hr',
        label: 'Nhân sự',
        icon: Users,
        columns: [
          {
            heading: 'Quản trị nhân sự',
            items: [
              { id: 'hr_staff', label: 'Nhân viên & Lịch ca', desc: 'Hồ sơ Gmail & phân ca tuần', icon: Users },
              { id: 'hr_payroll', label: 'Chấm công & Bảng lương', desc: 'Tính giờ làm, hoa hồng & chi lương', icon: Clock },
            ],
          },
        ],
      },
      {
        id: 'finance',
        label: 'Tài chính',
        icon: Wallet,
        columns: [
          {
            heading: 'Dòng tiền & Quỹ',
            items: [
              { id: 'cashbook', label: preset?.cashbookLabel || 'Sổ Thu – Chi', desc: 'Phiếu thu, phiếu chi & sổ quỹ', icon: Wallet },
              { id: 'expenses', label: 'Chi phí định kỳ & Lương', desc: 'Mặt bằng, điện nước & chi cố định', icon: CalendarClock },
            ],
          },
        ],
      },
      {
        id: 'report',
        label: 'Báo cáo',
        tabId: 'report',
        icon: TrendingUp,
      },
    ];

    return rawGroups
      .map((grp) => {
        if (grp.tabId) {
          return canAccessTab(grp.tabId) ? { ...grp, activeTabs: [grp.tabId] } : null;
        }
        const filteredCols = (grp.columns || [])
          .map((col) => ({
            ...col,
            items: (col.items || []).filter((it) => canAccessTab(it.id)),
          }))
          .filter((col) => col.items.length > 0);
        if (filteredCols.length === 0) return null;
        const activeTabs = filteredCols.flatMap((c) => c.items.map((i) => i.id));
        return { ...grp, columns: filteredCols, activeTabs };
      })
      .filter(Boolean);
  }, [preset, roleMode, rolePermissions, hiddenNavSet, navPrefs]);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (supportRef.current && !supportRef.current.contains(e.target)) setSupportOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
      if (navBarRef.current && !navBarRef.current.contains(e.target)) setOpenMenuId(null);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setSupportOpen(false);
        setProfileOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const handleNavigate = (nextTab) => {
    const normalized = nextTab === 'stockin' ? 'stock_in' : nextTab;
    setOpenMenuId(null);
    setMobileDrawerOpen(false);
    setSupportOpen(false);
    setProfileOpen(false);
    onSelectTab?.(normalized);
  };

  const openMegaMenu = (groupId) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenMenuId(groupId);
  };

  const scheduleCloseMegaMenu = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpenMenuId(null);
    }, 120);
  };

  const displayShopName =
    shopBrand?.shopName && shopBrand.shopName !== 'Cửa hàng của tôi'
      ? shopBrand.shopName
      : workspace?.shopName && workspace.shopName !== 'Cửa hàng của tôi'
      ? workspace.shopName
      : preset?.defaultShopName || 'File Đi Làm';

  const roleLabel =
    roleMode === 'owner'
      ? preset?.ownerTitle || 'Chủ cửa hàng'
      : roleMode === 'manager'
      ? 'Quản lý'
      : 'Thu ngân';

  const monthlyLimit = Number(limits?.monthlyOrders ?? 0);
  const monthlyUsed = Number(usage?.ordersCount ?? 0);
  const quotaPct = monthlyLimit > 0 ? Math.min(100, Math.round((monthlyUsed / monthlyLimit) * 100)) : 0;

  return (
    <div className="flex-shrink-0 z-40 bg-white">
      {/* Tier 1: Utility Bar */}
      <header className="h-12 border-b border-slate-200 bg-white px-4 flex items-center justify-between gap-3">
        {/* Left: Hamburger + Brand + POS Return */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Mở menu điều hướng"
            className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0 transition"
          >
            <Menu className="w-4 h-4" />
          </button>

          {isPosMode && (
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Quản lý</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-2 text-left hover:opacity-85 transition min-w-0"
            title="Về Trang chủ & Tổng quan"
          >
            <img
              src={shopBrand?.logoUrl || '/assets/logo.jpg'}
              alt={displayShopName}
              className="w-7 h-7 rounded-md object-cover border border-slate-200/80 shrink-0"
            />
            <span className="font-heading font-bold text-sm tracking-tight text-slate-900 truncate max-w-[150px] sm:max-w-[220px]">
              {displayShopName}
            </span>
          </button>

          {(launchContext?.title || preset?.name) && (
            <span className="hidden xl:inline text-xs font-medium text-slate-500 border-l border-slate-200 pl-2.5 truncate max-w-[180px]">
              {launchContext?.title || preset?.name}
            </span>
          )}
        </div>

        {/* Center: Master Search */}
        <MasterSearch
          products={products}
          orders={orders}
          cashbook={cashbook}
          stockIns={stockIns}
          shifts={shifts}
          auditLogs={auditLogs}
          navItems={navItems}
          preset={preset}
          onSelectTab={handleNavigate}
          onInspectOrder={onInspectOrder}
        />

        {/* Right: Upgrade + Support + Settings + Account */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {(!tier || tier === 'free') && !staffSession && (
            <button
              type="button"
              onClick={() => onOpenPricing?.()}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-[#059669] text-xs font-semibold transition whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Nâng cấp</span>
            </button>
          )}

          {/* Support Dropdown */}
          <div ref={supportRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setSupportOpen((v) => !v);
              }}
              aria-expanded={supportOpen}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                supportOpen
                  ? 'border-slate-300 bg-slate-50 text-slate-900'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="hidden md:inline">Hỗ trợ</span>
              <ChevronDown className="w-3 h-3 text-slate-400 hidden md:block shrink-0" />
            </button>

            {supportOpen && (
              <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenGuide?.();
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <span>Hướng dẫn nhanh</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
                <a
                  href="https://zalo.me/0938134576"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSupportOpen(false)}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>Zalo 0938 134 576</span>
                  <span className="text-[11px] font-semibold text-[#059669]">Trực tiếp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenFeedback?.();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Góp ý</span>
                </button>
              </div>
            )}
          </div>

          {/* Settings Icon (Owner only) */}
          {roleMode === 'owner' && (
            <button
              type="button"
              onClick={() => handleNavigate('settings')}
              title="Cài đặt & Thương hiệu"
              aria-label="Cài đặt"
              className={`relative w-8 h-8 rounded-lg border flex items-center justify-center transition shrink-0 ${
                tab === 'settings'
                  ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-4 h-4" />
              {versionInfo?.hasUpdate && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#059669] absolute top-1.5 right-1.5" />
              )}
            </button>
          )}

          {/* Account / Guest Dropdown */}
          {!user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onBackToPortal?.()}
                className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Về trang chủ</span>
              </button>
              <button
                type="button"
                onClick={() => onSignInGoogle?.()}
                className="h-8 px-3 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition"
              >
                <span>Đăng nhập Google</span>
              </button>
            </div>
          ) : (
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSupportOpen(false);
                  setProfileOpen((v) => !v);
                }}
                aria-expanded={profileOpen}
                className={`h-8 flex items-center gap-2 px-2 rounded-lg border transition whitespace-nowrap ${
                  profileOpen
                    ? 'border-slate-300 bg-slate-50'
                    : 'border-slate-200/80 bg-white hover:bg-slate-50'
                }`}
              >
                {user?.photoURL && !avatarError ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-emerald-100 text-[#059669] font-bold text-xs flex items-center justify-center shrink-0">
                    {(user?.displayName || user?.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="hidden md:flex items-center gap-1.5 text-left">
                  <span className="text-xs font-semibold text-slate-900 max-w-[120px] truncate">
                    {user?.displayName || 'Chủ cửa hàng'}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1">
                  <div className="px-2.5 py-2 border-b border-slate-100 space-y-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {user?.displayName || 'Chủ cửa hàng'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-semibold text-slate-800">{planSummary?.name || 'Gói Miễn phí'}</span>
                      {planSummary?.expiryLabel ? (
                        <span className="text-[11px] font-mono text-slate-500">{planSummary.expiryLabel}</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                          <span>{roleLabel}</span>
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>Đơn tháng này</span>
                        <span className="font-mono font-medium text-slate-700">
                          {monthlyUsed}
                          {monthlyLimit === -1 ? ' (Không giới hạn)' : ` / ${monthlyLimit.toLocaleString('vi-VN')}`}
                        </span>
                      </div>
                      {monthlyLimit > 0 && (
                        <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-sm transition-all bg-[#059669]"
                            style={{ width: `${quotaPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {!staffSession ? (
                    <div className="px-2 py-1.5">
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Ngành đang sử dụng
                      </label>
                      <SaaSSelect
                        size="md"
                        value={industryId}
                        accentColor={activeTheme?.primary || '#059669'}
                        onChange={(nextInd) => {
                          onSwitchIndustry?.(nextInd);
                          setProfileOpen(false);
                        }}
                        options={(planSummary?.allowedIndustries || []).map((ind) => ({
                          value: ind.id,
                          label: ind.name,
                        }))}
                      />
                    </div>
                  ) : (
                    <div className="px-2.5 py-1.5 text-[11px] text-slate-500">
                      Ngành shop: <strong className="text-slate-700">{preset?.name}</strong>
                    </div>
                  )}

                  <div className="border-t border-slate-100 pt-1 space-y-0.5">
                    {!staffSession && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          if (onOpenSubscription) onOpenSubscription();
                          else onOpenPricing?.();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#059669] hover:bg-emerald-50 text-left"
                      >
                        <CreditCard className="w-3.5 h-3.5 shrink-0" />
                        <span>Gói dịch vụ &amp; Thanh toán</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenFeedback?.();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Gửi góp ý</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut?.();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 text-left"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Tier 2: Clean Editorial Primary Nav Bar (Desktop lg+, hidden in POS mode) */}
      {!isPosMode && (
        <nav
          ref={navBarRef}
          aria-label="Điều hướng chính"
          className="hidden lg:flex h-11 border-b border-slate-200 bg-white px-4 items-center justify-between gap-3 relative"
        >
          <div className="flex items-center gap-1 h-full">
            {navGroups.map((grp) => {
              const isGroupActive = grp.activeTabs?.includes(tab);
              const isDropdownOpen = openMenuId === grp.id;
              const hasColumns = Boolean(grp.columns && grp.columns.length > 0);
              const Icon = grp.icon;

              if (!hasColumns) {
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => handleNavigate(grp.tabId)}
                    onMouseEnter={() => {
                      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
                      setOpenMenuId(null);
                    }}
                    className={`relative h-full px-3 inline-flex items-center gap-1.5 text-xs transition whitespace-nowrap ${
                      isGroupActive
                        ? 'text-[#059669] font-semibold'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${isGroupActive ? 'text-[#059669]' : 'text-slate-400'}`} />
                    <span>{grp.label}</span>
                    {isGroupActive && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#059669]" />
                    )}
                  </button>
                );
              }

              return (
                <div
                  key={grp.id}
                  className="relative h-full flex items-center"
                  onMouseEnter={() => openMegaMenu(grp.id)}
                  onMouseLeave={scheduleCloseMegaMenu}
                >
                  <button
                    type="button"
                    aria-expanded={isDropdownOpen}
                    onClick={() => setOpenMenuId((cur) => (cur === grp.id ? null : grp.id))}
                    className={`relative h-full px-3 inline-flex items-center gap-1.5 text-xs transition whitespace-nowrap ${
                      isGroupActive || isDropdownOpen
                        ? 'text-[#059669] font-semibold'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isGroupActive || isDropdownOpen ? 'text-[#059669]' : 'text-slate-400'
                      }`}
                    />
                    <span>{grp.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        isDropdownOpen ? 'rotate-180 text-[#059669]' : 'text-slate-400'
                      }`}
                    />
                    {isGroupActive && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#059669]" />
                    )}
                  </button>

                  {isDropdownOpen && (
                    <div
                      onMouseEnter={() => openMegaMenu(grp.id)}
                      onMouseLeave={scheduleCloseMegaMenu}
                      className={`absolute left-0 top-full pt-1 z-50 ${
                        grp.columns.length > 1 ? 'w-[460px]' : 'w-[270px]'
                      }`}
                    >
                      <div
                        className={`rounded-xl border border-slate-200 bg-white shadow-[0_14px_34px_-8px_rgba(15,23,42,0.16)] p-3 grid gap-4 ${
                          grp.columns.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                        }`}
                      >
                        {grp.columns.map((col) => (
                          <div key={col.heading} className="space-y-1">
                            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              {col.heading}
                            </div>
                            {col.items.map((item) => {
                              const ItemIcon = item.icon;
                              const itemActive = tab === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleNavigate(item.id)}
                                  className={`w-full flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                                    itemActive
                                      ? 'bg-emerald-50/80 text-[#059669]'
                                      : 'hover:bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <ItemIcon
                                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                                      itemActive ? 'text-[#059669]' : 'text-slate-400'
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <div
                                      className={`text-xs truncate ${
                                        itemActive ? 'font-semibold text-[#059669]' : 'font-semibold text-slate-800'
                                      }`}
                                    >
                                      {item.label}
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('pos')}
            className="h-8 px-3.5 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0 whitespace-nowrap"
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span>Bán hàng</span>
          </button>
        </nav>
      )}

      {/* Mobile Navigation Drawer (< lg) */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex justify-start bg-slate-900/40 animate-fade-in"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <aside
            aria-label="Menu di động"
            onClick={(e) => e.stopPropagation()}
            className="w-[290px] max-w-[85vw] h-full bg-white border-r border-slate-200 flex flex-col justify-between overflow-hidden shadow-2xl"
          >
            <div className="h-12 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={shopBrand?.logoUrl || '/assets/logo.jpg'}
                  alt={displayShopName}
                  className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0"
                />
                <span className="font-heading font-bold text-sm text-slate-900 truncate">
                  {displayShopName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Đóng menu"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
              <button
                type="button"
                onClick={() => handleNavigate('pos')}
                className="w-full h-10 px-3 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>Bán hàng (POS)</span>
              </button>

              {navGroups.map((grp) => {
                if (grp.tabId) {
                  const Icon = grp.icon;
                  const active = tab === grp.tabId;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => handleNavigate(grp.tabId)}
                      className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 transition ${
                        active
                          ? 'bg-emerald-50 text-[#059669] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#059669]' : 'text-slate-400'}`} />
                      <span className="truncate">{grp.label}</span>
                    </button>
                  );
                }
                const items = (grp.columns || []).flatMap((c) => c.items);
                return (
                  <div key={grp.id} className="space-y-1">
                    <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {grp.label}
                    </div>
                    {items.map((item) => {
                      const ItemIcon = item.icon;
                      const active = tab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.id)}
                          className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 transition ${
                            active
                              ? 'bg-emerald-50 text-[#059669] font-semibold'
                              : 'text-slate-700 hover:bg-slate-50 font-medium'
                          }`}
                        >
                          <ItemIcon className={`w-4 h-4 shrink-0 ${active ? 'text-[#059669]' : 'text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {roleMode === 'owner' && (
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleNavigate('settings')}
                    className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                      tab === 'settings'
                        ? 'bg-emerald-50 text-[#059669] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Settings className={`w-4 h-4 shrink-0 ${tab === 'settings' ? 'text-[#059669]' : 'text-slate-400'}`} />
                      <span className="truncate">Cài đặt &amp; Thương hiệu</span>
                    </span>
                    {versionInfo?.hasUpdate && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0" />
                    )}
                  </button>
                </div>
              )}

              {!user && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onBackToPortal?.();
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Về trang chủ</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 text-[11px] text-slate-500 space-y-0.5 tabular-nums shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span>Core Platform</span>
                <span className="font-mono text-slate-600">{versionInfo?.latestCoreVer || versionInfo?.currentCoreVer || 'v1.2.0'}</span>
              </div>
              {preset?.id !== 'core' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">{preset?.name || getIndustryPreset(industryId).name}</span>
                  <span className="font-mono text-slate-600 shrink-0">
                    {versionInfo?.latestIndVer || versionInfo?.currentIndVer || preset?.version || 'v1.0.0'}
                  </span>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
