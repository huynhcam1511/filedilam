import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  Boxes,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Factory,
  FileBarChart2,
  LayoutDashboard,
  Package,
  PackageMinus,
  Receipt,
  RotateCcw,
  Settings,
  ShoppingCart,
  Tag,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { getIndustryPreset } from '../services/industryPresets';
import { hasPermission } from '../services/quota';

const SIDEBAR_COLLAPSED_KEY = 'fdl_sidebar_collapsed';

export const PERM_BY_TAB = {
  dashboard: 'view_cashbook',
  report: 'view_reports',
  report_list: 'view_reports',
  pos: 'always',
  orders: 'always',
  orders_cod: 'always',
  orders_returns: 'always',
  shifts: 'always',
  inventory: 'manage_inventory',
  lowstock: 'manage_inventory',
  promotions: 'manage_inventory',
  stock_in: 'manage_inventory',
  materials: 'manage_inventory',
  production: 'manage_inventory',
  suppliers: 'manage_inventory',
  cashbook: 'view_cashbook',
  expenses: 'view_reports',
  customers: 'always',
  hr_staff: 'manage_hr',
  hr_payroll: 'manage_hr',
};

export function canAccessNavTab(
  tabId,
  { hiddenNavSet, preset, navPrefs, roleMode = 'owner', rolePermissions } = {}
) {
  if (tabId !== 'dashboard' && hiddenNavSet?.has?.(tabId)) return false;
  if (tabId === 'shifts' && preset?.enableShifts === false && !navPrefs?.customized) return false;
  if (tabId === 'production' && preset?.enableRecipe === false) return false;
  if (roleMode === 'owner') return true;
  const perm = PERM_BY_TAB[tabId] || 'always';
  if (perm === 'always') return true;
  if (tabId === 'dashboard' && roleMode === 'manager') return true;
  return hasPermission(roleMode, perm, rolePermissions);
}

export function resolveActiveRouteId({
  tab,
  ordersPreset = 'all',
  customersInitialKind = 'customer',
  settingsInitialTab = 'brand',
} = {}) {
  if (tab === 'orders') {
    if (ordersPreset === 'cod') return 'orders_cod';
    if (ordersPreset === 'returns') return 'orders_returns';
    return 'orders';
  }
  if (tab === 'customers') {
    return customersInitialKind === 'supplier' ? 'suppliers' : 'customers';
  }
  if (tab === 'promotions') {
    return 'promotions';
  }
  if (tab === 'settings' && settingsInitialTab === 'promos') {
    return 'promotions';
  }
  return tab || 'dashboard';
}

export function getPageTitleByTab({
  tab,
  ordersPreset = 'all',
  customersInitialKind = 'customer',
  settingsInitialTab = 'brand',
  preset,
} = {}) {
  const routeId = resolveActiveRouteId({
    tab,
    ordersPreset,
    customersInitialKind,
    settingsInitialTab,
  });
  const titles = {
    dashboard: 'Trang chủ & Việc hôm nay',
    pos: 'Bán hàng (POS)',
    inventory: 'Sản phẩm & Combo',
    lowstock: 'Sắp hết hàng',
    promotions: 'Khuyến mãi & Giảm giá',
    stock_in: preset?.stockInLabel || 'Nhập – Xuất – Kiểm kho',
    materials: 'Nguyên vật liệu',
    production: 'Công thức định lượng',
    suppliers: 'Nhà cung cấp & Nợ NCC',
    orders: preset?.ordersLabel || 'Danh sách đơn hàng',
    orders_cod: 'Vận đơn & Đối soát COD',
    orders_returns: 'Trả hàng / Đơn hoàn',
    shifts: preset?.shiftsLabel || 'Mở / Chốt ca',
    customers: 'Danh sách khách hàng',
    hr_staff: 'Nhân viên & Lịch ca',
    hr_payroll: 'Chấm công & Bảng lương',
    cashbook: preset?.cashbookLabel || 'Sổ Thu – Chi',
    expenses: 'Chi phí định kỳ & Lương',
    report: 'Tổng quan Lời / Lỗ',
    report_list: 'Danh sách báo cáo',
    settings: 'Cài đặt cửa hàng',
    account: 'Tài khoản của tôi',
  };
  return titles[routeId] || 'Trang chủ & Việc hôm nay';
}

export function buildSidebarGroups({
  preset,
  hiddenNavSet,
  navPrefs,
  roleMode = 'owner',
  rolePermissions,
} = {}) {
  const accessCtx = { hiddenNavSet, preset, navPrefs, roleMode, rolePermissions };
  const rawGroups = [
    {
      id: 'overview',
      label: 'Tổng quan',
      icon: LayoutDashboard,
      items: [{ id: 'dashboard', label: 'Trang chủ & Việc hôm nay', icon: LayoutDashboard }],
    },
    {
      id: 'goods',
      label: 'Hàng hóa',
      icon: Package,
      items: [
        { id: 'inventory', label: 'Sản phẩm & Combo', icon: Package },
        { id: 'lowstock', label: 'Sắp hết hàng', icon: PackageMinus },
        { id: 'promotions', label: 'Khuyến mãi & Giảm giá', icon: Tag },
        { id: 'stock_in', label: 'Nhập – Xuất – Kiểm kho', icon: ArrowDownToLine },
        { id: 'materials', label: 'Nguyên vật liệu', icon: Boxes },
        { id: 'production', label: 'Công thức định lượng', icon: Factory },
        { id: 'suppliers', label: 'Nhà cung cấp', icon: Building2 },
      ],
    },
    {
      id: 'orders',
      label: 'Đơn hàng',
      icon: Receipt,
      items: [
        { id: 'orders', label: preset?.ordersLabel || 'Danh sách đơn hàng', icon: Receipt },
        ...(preset?.enableShipping
          ? [{ id: 'orders_cod', label: 'Vận đơn & Đối soát COD', icon: Truck }]
          : []),
        ...(preset?.enableShipping || preset?.enableChannel
          ? [{ id: 'orders_returns', label: 'Trả hàng / Đơn hoàn', icon: RotateCcw }]
          : []),
        { id: 'shifts', label: preset?.shiftsLabel || 'Mở / Chốt ca', icon: Clock },
      ],
    },
    {
      id: 'customers',
      label: 'Khách hàng',
      icon: Users,
      items: [
        { id: 'customers', label: 'Danh sách khách hàng', icon: Users },
        { id: 'suppliers', label: 'Nhà cung cấp & Nợ NCC', icon: Building2 },
      ],
    },
    {
      id: 'hr',
      label: 'Nhân sự',
      icon: Users,
      items: [
        { id: 'hr_staff', label: 'Nhân viên & Lịch ca', icon: Users },
        { id: 'hr_payroll', label: 'Chấm công & Bảng lương', icon: Clock },
      ],
    },
    {
      id: 'finance',
      label: 'Tài chính',
      icon: Wallet,
      items: [
        { id: 'cashbook', label: preset?.cashbookLabel || 'Sổ Thu – Chi', icon: Wallet },
        { id: 'expenses', label: 'Chi phí định kỳ & Lương', icon: CalendarClock },
      ],
    },
    {
      id: 'report',
      label: 'Báo cáo',
      icon: TrendingUp,
      items: [
        { id: 'report', label: 'Tổng quan Lời / Lỗ', icon: TrendingUp },
        { id: 'report_list', label: 'Danh sách báo cáo', icon: FileBarChart2 },
      ],
    },
  ];

  return rawGroups
    .map((grp) => ({
      ...grp,
      items: grp.items.filter((it) => canAccessNavTab(it.id, accessCtx)),
    }))
    .filter((grp) => grp.items.length > 0);
}

export default function SidebarNav({
  user,
  workspace,
  shopBrand,
  preset,
  industryId,
  tab,
  ordersPreset = 'all',
  customersInitialKind = 'customer',
  settingsInitialTab = 'brand',
  onSelectTab,
  roleMode = 'owner',
  rolePermissions,
  hiddenNavSet,
  navPrefs,
  versionInfo,
  mobileOpen = false,
  onCloseMobile,
  onBackToPortal,
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const groups = useMemo(
    () =>
      buildSidebarGroups({
        preset,
        hiddenNavSet,
        navPrefs,
        roleMode,
        rolePermissions,
      }),
    [preset, hiddenNavSet, navPrefs, roleMode, rolePermissions]
  );

  const activeRouteId = useMemo(
    () =>
      resolveActiveRouteId({
        tab,
        ordersPreset,
        customersInitialKind,
        settingsInitialTab,
      }),
    [tab, ordersPreset, customersInitialKind, settingsInitialTab]
  );

  const preferredSupplierGroupRef = useRef('customers');

  const [openGroupId, setOpenGroupId] = useState(() => {
    const match = groups.find((g) => g.items.some((it) => it.id === activeRouteId));
    return match?.id || 'overview';
  });

  useEffect(() => {
    const matching = groups.filter((g) => g.items.some((it) => it.id === activeRouteId));
    if (matching.length === 0) return;
    if (activeRouteId === 'suppliers') {
      const pref = matching.find((g) => g.id === preferredSupplierGroupRef.current);
      if (pref) {
        setOpenGroupId(pref.id);
        return;
      }
      const cust = matching.find((g) => g.id === 'customers');
      setOpenGroupId((cust || matching[0]).id);
      return;
    }
    setOpenGroupId(matching[0].id);
  }, [activeRouteId, groups]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  if (tab === 'pos') return null;

  const canPos = canAccessNavTab('pos', {
    hiddenNavSet,
    preset,
    navPrefs,
    roleMode,
    rolePermissions,
  });

  const displayShopName =
    shopBrand?.shopName && shopBrand.shopName !== 'Cửa hàng của tôi'
      ? shopBrand.shopName
      : workspace?.shopName && workspace.shopName !== 'Cửa hàng của tôi'
      ? workspace.shopName
      : preset?.defaultShopName || 'File Đi Làm';

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const handleNavigate = (nextTab, sourceGroupId = null) => {
    if (nextTab === 'suppliers' && sourceGroupId) {
      preferredSupplierGroupRef.current = sourceGroupId;
    }
    const normalized = nextTab === 'stockin' ? 'stock_in' : nextTab;
    onCloseMobile?.();
    onSelectTab?.(normalized);
  };

  const renderAccordionList = (isCompact) => (
    <nav aria-label="Điều hướng phân hệ" className="space-y-1">
      {groups.map((grp) => {
        const GroupIcon = grp.icon;
        const isGroupOpen = openGroupId === grp.id;
        const hasActiveChild = grp.items.some((it) => it.id === activeRouteId);

        if (isCompact) {
          return (
            <button
              key={grp.id}
              type="button"
              title={grp.label}
              onClick={() => {
                setOpenGroupId(grp.id);
                if (grp.items[0]) handleNavigate(grp.items[0].id, grp.id);
              }}
              className={`relative w-full h-10 rounded-lg flex items-center justify-center transition ${
                hasActiveChild
                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <GroupIcon className="w-4 h-4 shrink-0" />
              {hasActiveChild && (
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] absolute top-1.5 right-1.5" />
              )}
            </button>
          );
        }

        return (
          <div key={grp.id} className="space-y-0.5">
            <button
              type="button"
              aria-expanded={isGroupOpen}
              onClick={() => setOpenGroupId((cur) => (cur === grp.id ? null : grp.id))}
              className={`w-full h-9 px-2 rounded-lg flex items-center justify-between gap-2 text-xs transition ${
                hasActiveChild
                  ? 'text-slate-900 font-semibold bg-slate-50/80'
                  : 'text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <GroupIcon
                  className={`w-4 h-4 shrink-0 ${
                    hasActiveChild ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{grp.label}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {hasActiveChild && !isGroupOpen && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-150 ${
                    isGroupOpen ? 'rotate-180 text-slate-700' : ''
                  }`}
                />
              </span>
            </button>

            {isGroupOpen && (
              <div className="pl-2 space-y-0.5 py-0.5">
                {grp.items.map((item) => {
                  const ItemIcon = item.icon;
                  const isItemActive =
                    activeRouteId === item.id &&
                    (item.id !== 'suppliers' ||
                      !groups.some((g) => g.id === openGroupId && g.id !== grp.id && g.items.some((x) => x.id === 'suppliers')));
                  return (
                    <button
                      key={`${grp.id}:${item.id}`}
                      type="button"
                      aria-current={isItemActive ? 'page' : undefined}
                      onClick={() => handleNavigate(item.id, grp.id)}
                      className={`w-full h-8 px-2 rounded-lg flex items-center gap-2 text-xs transition text-left ${
                        isItemActive
                          ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                      }`}
                    >
                      <ItemIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isItemActive ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Left Sidebar Accordion */}
      <aside
        aria-label="Thanh điều hướng chính"
        className={`hidden lg:flex flex-col h-full shrink-0 border-r border-slate-200 bg-white select-none transition-[width] duration-200 ${
          collapsed ? 'w-16' : 'w-56'
        }`}
      >
        {/* Top Brand Row (matches h-12 Topbar) */}
        <div
          className={`h-12 border-b border-slate-200 flex items-center shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3'
          }`}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition"
              title="Về Trang chủ & Tổng quan"
            >
              <img
                src={shopBrand?.logoUrl || '/assets/logo.jpg'}
                alt={displayShopName}
                className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0"
              />
              <span className="font-semibold text-xs text-slate-900 truncate">
                {displayShopName}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleCollapse}
            title={collapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
            aria-label={collapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
            className="w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
          >
            {collapsed ? (
              <ChevronRight className="w-3.5 h-3.5" />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Pinned POS CTA + 7 Single-Open Accordion Groups */}
        <div className="flex-1 min-h-0 overflow-y-auto px-1.5 py-2 space-y-3">
          {canPos && (
            <button
              type="button"
              onClick={() => handleNavigate('pos')}
              title="Bán hàng (POS)"
              className={`w-full rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 transition ${
                collapsed ? 'h-10 px-0' : 'h-9 px-3'
              }`}
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">Bán hàng (POS)</span>}
            </button>
          )}

          {renderAccordionList(collapsed)}
        </div>

        {/* Footer Version / Guest Return */}
        {!collapsed && (
          <div className="px-3 py-2.5 border-t border-slate-200 bg-slate-50/50 text-[11px] font-light text-slate-900 space-y-1 shrink-0">
            {!user && (
              <button
                type="button"
                onClick={() => onBackToPortal?.()}
                className="w-full h-8 px-2.5 mb-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-2 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">Về trang chủ</span>
              </button>
            )}
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span>Core</span>
              <span className="font-mono font-normal text-slate-900 tabular-nums">
                {versionInfo?.latestCoreVer || versionInfo?.currentCoreVer || 'v1.2.0'}
              </span>
            </div>
            {preset?.id !== 'core' && (
              <div className="flex items-center justify-between gap-2 tabular-nums">
                <span className="truncate">{preset?.name || getIndustryPreset(industryId).name}</span>
                <span className="font-mono font-normal text-slate-900 tabular-nums shrink-0">
                  {versionInfo?.latestIndVer || versionInfo?.currentIndVer || preset?.version || 'v1.0.0'}
                </span>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Mobile Navigation Slide-Over Drawer (< lg) */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex justify-start bg-slate-900/40 animate-fade-in"
          onClick={() => onCloseMobile?.()}
        >
          <aside
            aria-label="Menu di động"
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-white border-r border-slate-200 flex flex-col justify-between overflow-hidden shadow-2xl"
          >
            <div className="h-12 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={shopBrand?.logoUrl || '/assets/logo.jpg'}
                  alt={displayShopName}
                  className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0"
                />
                <span className="font-semibold text-sm text-slate-900 truncate">
                  {displayShopName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onCloseMobile?.()}
                aria-label="Đóng menu"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-2 py-3 space-y-3">
              {canPos && (
                <button
                  type="button"
                  onClick={() => handleNavigate('pos')}
                  className="w-full h-10 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
                >
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span>Bán hàng (POS)</span>
                </button>
              )}

              {renderAccordionList(false)}

              {roleMode === 'owner' && (
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleNavigate('settings')}
                    className={`w-full px-2 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                      tab === 'settings'
                        ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Settings
                        className={`w-4 h-4 shrink-0 ${
                          tab === 'settings' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">Cài đặt cửa hàng</span>
                    </span>
                    {versionInfo?.hasUpdate && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                    )}
                  </button>
                </div>
              )}

              {!user && (
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile?.();
                      onBackToPortal?.();
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Về trang chủ</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 text-[11px] font-light text-slate-900 space-y-0.5 tabular-nums shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span>Core Platform</span>
                <span className="font-mono font-normal text-slate-900 tabular-nums">
                  {versionInfo?.latestCoreVer || versionInfo?.currentCoreVer || 'v1.2.0'}
                </span>
              </div>
              {preset?.id !== 'core' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">{preset?.name || getIndustryPreset(industryId).name}</span>
                  <span className="font-mono font-normal text-slate-900 tabular-nums shrink-0">
                    {versionInfo?.latestIndVer || versionInfo?.currentIndVer || preset?.version || 'v1.0.0'}
                  </span>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
