import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Award,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ChefHat,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileBarChart2,
  FolderTree,
  History,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  Package,
  PackageMinus,
  Receipt,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Tags,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  getDefaultBusinessTypesForIndustry,
  normalizeIndustryId,
} from '../services/industryPresets';
import { hasPermission } from '../services/quota';
import { isGenericOrOtherPresetShopName } from '../services/shopTheme';

export const PERM_BY_TAB = {
  chat_center: 'always',
  dashboard: 'view_dashboard',
  report: 'view_reports',
  report_list: 'view_reports',
  reports: 'view_reports',
  report_revenue: 'view_reports',
  report_products: 'view_reports',
  report_inventory: 'view_reports',
  report_finance: 'view_finance_reports',
  report_promotions: 'view_reports',
  report_staff: 'view_reports',
  pos: 'always',
  orders: 'always',
  orders_cod: 'always',
  orders_returns: 'always',
  kitchen: 'view_kitchen',
  bookings: 'manage_bookings',
  customers: 'manage_customers',
  customer_groups: 'manage_customers',
  customer_loyalty: 'manage_customers',
  promotions: 'manage_promotions',
  inventory: 'manage_inventory',
  product_categories: 'manage_inventory',
  product_options: 'manage_inventory',
  product_combos: 'manage_inventory',
  product_price_books: 'manage_inventory',
  lowstock: 'manage_inventory',
  stock_in: 'manage_inventory',
  stock_out: 'manage_inventory',
  stock_audit: 'manage_inventory',
  stock_history: 'manage_inventory',
  materials: 'manage_inventory',
  production: 'manage_inventory',
  suppliers: 'manage_inventory',
  hr_staff: 'manage_hr',
  hr_roles: 'manage_roles',
  hr_roster: 'manage_hr',
  shifts: 'manage_hr',
  shifts_checklist: 'manage_hr',
  shifts_eod: 'manage_hr',
  hr_attendance: 'manage_hr',
  hr_payroll: 'manage_payroll',
  cashbook: 'view_cashbook',
  cashbook_categories: 'view_cashbook',
  expenses: 'view_cashbook',
};

const FNB_BOOKING_INDUSTRIES = new Set([
  'retail_fnb',
  'restaurant',
  'coffee_tea',
  'central_kitchen',
]);

export const FNB_OPTION_INDUSTRIES = new Set([
  'retail_fnb',
  'restaurant',
  'coffee_tea',
  'central_kitchen',
]);

export function getProductOptionsLabel(industryId, preset) {
  const norm = normalizeIndustryId(industryId || preset?.id || 'retail_fnb');
  return FNB_OPTION_INDUSTRIES.has(norm) ? 'Size & Topping' : 'Biến thể & Tùy chọn';
}

export const FEATURE_NEW_BADGES_BY_VERSION = {
  'v2.1.0': ['orders', 'settings'],
};

export function getNewFeatureBadgeSet(currentVersion = 'v2.1.0') {
  const cleanVer = String(currentVersion || 'v2.1.0').trim() || 'v2.1.0';
  const normalizedVer = cleanVer.startsWith('v') || cleanVer.startsWith('V')
    ? `v${cleanVer.slice(1)}`
    : `v${cleanVer}`;
  const items = FEATURE_NEW_BADGES_BY_VERSION[normalizedVer];
  return new Set(Array.isArray(items) ? items : []);
}

export function canAccessNavTab(
  tabId,
  {
    hiddenNavSet,
    preset,
    navPrefs,
    roleMode = 'owner',
    rolePermissions,
    businessTypes,
    industryId,
    hybridMode = false,
    enableKitchenFlow,
  } = {}
) {
  if (roleMode === 'kitchen') return tabId === 'kitchen';
  if (tabId !== 'dashboard' && hiddenNavSet?.has?.(tabId)) return false;
  if (tabId === 'settings') return roleMode === 'owner';
  if (roleMode === 'staff' && (tabId === 'report' || tabId === 'report_list' || tabId === 'reports' || tabId.startsWith('report_'))) {
    return false;
  }

  const normInd = normalizeIndustryId(industryId || preset?.id || 'retail_fnb');
  if (tabId === 'kitchen' && !enableKitchenFlow) {
    return false;
  }

  const hasExplicitTypes = Array.isArray(businessTypes) && businessTypes.length > 0;
  const activeTypes = hasExplicitTypes
    ? businessTypes
    : getDefaultBusinessTypesForIndustry(industryId || preset?.id || 'retail_fnb');
  const showBookings = hybridMode ? true : activeTypes.includes('service') || (!hasExplicitTypes && FNB_BOOKING_INDUSTRIES.has(normInd));
  const showMaterials = hybridMode ? true : activeTypes.includes('production') || (!hasExplicitTypes && Boolean(preset?.hasBom));

  if (tabId === 'bookings' && !showBookings) {
    return false;
  }
  if ((tabId === 'materials' || tabId === 'production') && !showMaterials) {
    return false;
  }
  if ((tabId === 'shifts' || tabId === 'shifts_checklist' || tabId === 'shifts_eod') && preset?.enableShifts === false && !navPrefs?.customized) return false;

  if (roleMode === 'owner') return true;
  const perm = PERM_BY_TAB[tabId] || 'always';
  if (perm === 'always') return true;
  return hasPermission(roleMode, perm, rolePermissions);
}

export function resolveActiveRouteId({
  tab,
  ordersPreset = 'all',
  customersInitialKind = 'customer',
  settingsInitialTab = 'hub',
} = {}) {
  if (tab === 'report' || tab === 'report_list' || tab === 'reports') {
    return 'report_revenue';
  }
  if (tab === 'orders') {
    return 'orders';
  }
  if (tab === 'customers') {
    return customersInitialKind === 'supplier' ? 'suppliers' : 'customers';
  }
  if (tab === 'suppliers') {
    return 'suppliers';
  }
  if (tab === 'production') {
    return 'stock_in';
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
  settingsInitialTab = 'hub',
  preset,
  industryId,
} = {}) {
  const routeId = resolveActiveRouteId({
    tab,
    ordersPreset,
    customersInitialKind,
    settingsInitialTab,
  });
  const productOptionsTitle = getProductOptionsLabel(industryId, preset);
  const titles = {
    dashboard: 'Trang chủ & Việc hôm nay',
    report_revenue: 'Báo cáo doanh thu',
    report_products: 'Báo cáo mặt hàng',
    report_inventory: 'Báo cáo kho hàng',
    report_finance: 'Báo cáo tài chính',
    report_promotions: 'Báo cáo khuyến mãi',
    report_staff: 'Báo cáo nhân viên',
    pos: 'Quầy Thu ngân (POS)',
    orders: preset?.ordersLabel || 'Hóa đơn & Vận đơn',
    kitchen: 'Màn hình bếp / Bar',
    bookings: 'Đặt lịch & Lịch hẹn',
    customers: 'Danh sách khách hàng',
    customer_groups: 'Nhóm khách hàng',
    customer_loyalty: 'Thẻ thành viên & Tích điểm',
    promotions: 'Khuyến mãi & Giảm giá',
    inventory: 'Tất cả mặt hàng',
    product_categories: 'Danh mục',
    product_options: productOptionsTitle,
    product_combos: 'Combo',
    product_price_books: 'Bảng giá / Thực đơn',
    lowstock: 'Tồn kho & Sắp hết hàng',
    stock_in: 'Nhập kho',
    stock_out: 'Xuất kho',
    stock_audit: 'Kiểm kê kho',
    stock_history: 'Lịch sử kho',
    materials: 'Nguyên vật liệu & BOM',
    suppliers: 'Nhà cung cấp',
    hr_staff: 'Danh sách nhân viên',
    hr_roles: 'Vai trò & Phân quyền',
    hr_roster: 'Lịch làm việc & OT',
    shifts: preset?.shiftsLabel || 'Bàn giao Két ca',
    shifts_checklist: 'Checklist ca làm',
    shifts_eod: 'Chốt ngày & Kiểm đếm',
    hr_attendance: 'Chấm công',
    hr_payroll: 'Bảng lương tháng',
    cashbook: 'Danh sách phiếu (Sổ quỹ)',
    cashbook_categories: 'Loại phiếu Thu – Chi',
    expenses: 'Chi phí định kỳ & Cố định',
    settings: 'Thiết lập cửa hàng',
    account: 'Tài khoản của tôi',
  };
  return titles[routeId] || 'Trang chủ & Việc hôm nay';
}

export function buildSidebarGroups({
  preset,
  industryId,
  businessTypes,
  hiddenNavSet,
  navPrefs,
  roleMode = 'owner',
  rolePermissions,
  hybridMode = false,
  enableKitchenFlow,
} = {}) {
  const hasExplicitTypes = Array.isArray(businessTypes) && businessTypes.length > 0;
  const activeTypes = hasExplicitTypes
    ? businessTypes
    : getDefaultBusinessTypesForIndustry(industryId || preset?.id || 'retail_fnb');
  const normInd = normalizeIndustryId(industryId || preset?.id || 'retail_fnb');
  const showBookings = hybridMode ? true : activeTypes.includes('service') || (!hasExplicitTypes && FNB_BOOKING_INDUSTRIES.has(normInd));
  const showMaterials = hybridMode ? true : activeTypes.includes('production') || (!hasExplicitTypes && Boolean(preset?.hasBom));
  const resolvedKitchenEnabled = Boolean(enableKitchenFlow);

  const accessCtx = {
    hiddenNavSet,
    preset,
    navPrefs,
    roleMode,
    rolePermissions,
    businessTypes: hasExplicitTypes ? businessTypes : undefined,
    industryId: normInd,
    hybridMode,
    enableKitchenFlow: resolvedKitchenEnabled,
  };

  const rawGroups = [
    {
      id: 'assistant',
      label: 'Chat & Trợ lý',
      icon: MessageSquareText,
      items: [{ id: 'chat_center', label: 'Chat & Trợ lý', icon: MessageSquareText }],
    },
    {
      id: 'overview',
      label: 'Tổng quan',
      icon: LayoutDashboard,
      items: [{ id: 'dashboard', label: 'Trang chủ', icon: LayoutDashboard }],
    },
    {
      id: 'report',
      label: 'Báo cáo',
      icon: TrendingUp,
      items: [
        { id: 'report_revenue', label: 'Báo cáo doanh thu', icon: TrendingUp },
        { id: 'report_products', label: 'Báo cáo mặt hàng', icon: BarChart3 },
        { id: 'report_inventory', label: 'Báo cáo kho hàng', icon: Boxes },
        { id: 'report_finance', label: 'Báo cáo tài chính', icon: FileBarChart2 },
        { id: 'report_promotions', label: 'Báo cáo khuyến mãi', icon: Tag },
        { id: 'report_staff', label: 'Báo cáo nhân viên', icon: UserCheck },
      ],
    },
    {
      id: 'sales',
      label: 'Bán hàng & Vận đơn',
      icon: Receipt,
      items: [
        { id: 'orders', label: 'Hóa đơn & Vận đơn', icon: Receipt },
        ...(resolvedKitchenEnabled
          ? [{ id: 'kitchen', label: 'Màn hình bếp / Bar', icon: ChefHat }]
          : []),
        ...(showBookings ? [{ id: 'bookings', label: 'Đặt lịch & Lịch hẹn', icon: CalendarCheck2 }] : []),
        { id: 'promotions', label: 'Khuyến mãi & Giảm giá', icon: Tag },
      ],
    },
    {
      id: 'customers',
      label: 'Khách hàng',
      icon: Users,
      items: [
        { id: 'customers', label: 'Danh sách khách hàng', icon: Users },
        { id: 'customer_groups', label: 'Nhóm khách hàng', icon: Tags },
        { id: 'customer_loyalty', label: 'Thẻ thành viên & Tích điểm', icon: Award },
      ],
    },
    {
      id: 'goods',
      label: 'Hàng hóa',
      icon: Package,
      items: [
        { id: 'inventory', label: 'Tất cả mặt hàng', icon: Package },
        { id: 'product_categories', label: 'Danh mục', icon: FolderTree },
        { id: 'product_options', label: getProductOptionsLabel(normInd, preset), icon: SlidersHorizontal },
        { id: 'product_combos', label: 'Combo', icon: Layers },
        { id: 'product_price_books', label: 'Bảng giá / Thực đơn', icon: BookOpen },
      ],
    },
    {
      id: 'warehouse',
      label: 'Kho hàng',
      icon: Boxes,
      items: [
        { id: 'lowstock', label: 'Tồn kho & Sắp hết hàng', icon: PackageMinus },
        { id: 'stock_in', label: 'Nhập kho', icon: ArrowDownToLine },
        { id: 'stock_out', label: 'Xuất kho', icon: ArrowUpFromLine },
        { id: 'stock_audit', label: 'Kiểm kê kho', icon: ClipboardCheck },
        { id: 'stock_history', label: 'Lịch sử kho', icon: History },
        ...(showMaterials ? [{ id: 'materials', label: 'Nguyên vật liệu & BOM', icon: Boxes }] : []),
        { id: 'suppliers', label: 'Nhà cung cấp', icon: Building2 },
      ],
    },
    {
      id: 'hr',
      label: 'Nhân sự',
      icon: Users,
      items: [
        { id: 'hr_staff', label: 'Danh sách nhân viên', icon: Users },
        { id: 'hr_roster', label: 'Lịch làm việc & OT', icon: CalendarDays },
        { id: 'shifts', label: 'Bàn giao Két ca', icon: Clock },
        { id: 'shifts_checklist', label: 'Checklist ca làm', icon: ListChecks },
        { id: 'shifts_eod', label: 'Chốt ngày & Kiểm đếm', icon: ClipboardCheck },
        { id: 'hr_attendance', label: 'Chấm công', icon: UserCheck },
        { id: 'hr_payroll', label: 'Bảng lương tháng', icon: CalendarClock },
      ],
    },
    {
      id: 'finance',
      label: 'Tài chính',
      icon: Wallet,
      items: [
        { id: 'cashbook', label: 'Danh sách phiếu', icon: Wallet },
        { id: 'cashbook_categories', label: 'Loại phiếu Thu – Chi', icon: Tags },
        { id: 'expenses', label: 'Chi phí định kỳ & Cố định', icon: CalendarClock },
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
  businessTypes,
  hybridMode = false,
  enableKitchenFlow,
  tab,
  ordersPreset = 'all',
  customersInitialKind = 'customer',
  settingsInitialTab = 'hub',
  onSelectTab,
  roleMode = 'owner',
  rolePermissions,
  hiddenNavSet,
  navPrefs,
  versionInfo,
  collapsed = false,
  mobileOpen = false,
  onCloseMobile,
  onBackToPortal,
}) {
  const groups = useMemo(
    () =>
      buildSidebarGroups({
        preset,
        industryId,
        businessTypes,
        hiddenNavSet,
        navPrefs,
        roleMode,
        rolePermissions,
        hybridMode,
        enableKitchenFlow,
      }),
    [preset, industryId, businessTypes, hiddenNavSet, navPrefs, roleMode, rolePermissions, hybridMode, enableKitchenFlow]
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

  const [hoverExpanded, setHoverExpanded] = useState(false);

  useEffect(() => {
    if (!collapsed) setHoverExpanded(false);
  }, [collapsed]);

  const [openGroups, setOpenGroups] = useState(() => {
    const match = groups.find((g) => g.items.some((it) => it.id === activeRouteId));
    return match ? [match.id] : ['overview'];
  });

  const prevRouteRef = useRef(activeRouteId);
  useEffect(() => {
    if (prevRouteRef.current === activeRouteId) return;
    prevRouteRef.current = activeRouteId;
    if (activeRouteId === 'settings' || activeRouteId === 'account') return;
    const match = groups.find((g) => g.items.some((it) => it.id === activeRouteId));
    if (match) {
      setOpenGroups((prev) => (prev.includes(match.id) ? prev : [...prev, match.id]));
    }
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

  const activeInd = industryId || preset?.id || 'retail_fnb';
  const rawBrandName = String(shopBrand?.shopName || '').trim();
  const rawWsName = String(workspace?.shopName || workspace?.name || '').trim();
  const customBrandName =
    rawBrandName && !isGenericOrOtherPresetShopName(rawBrandName, activeInd) ? rawBrandName : '';
  const customWsName =
    rawWsName && !isGenericOrOtherPresetShopName(rawWsName, activeInd) ? rawWsName : '';
  const displayShopName =
    customBrandName ||
    customWsName ||
    preset?.defaultShopName ||
    'Cửa hàng của tôi';

  const handleToggleGroup = (groupId) => {
    setOpenGroups((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
    );
  };

  const handleNavigate = (nextTab, sourceGroupId = null) => {
    const normalized = nextTab === 'stockin' ? 'stock_in' : nextTab;
    if (sourceGroupId) {
      setOpenGroups((prev) => (prev.includes(sourceGroupId) ? prev : [...prev, sourceGroupId]));
    }
    onCloseMobile?.();
    if (normalized === 'settings') {
      onSelectTab?.('settings', { settingsSubTab: 'hub' });
      return;
    }
    onSelectTab?.(normalized);
  };

  const openGroupSet = new Set(openGroups);
  const versionLabel = versionInfo?.latestCoreVer || versionInfo?.currentCoreVer || 'v2.1.0';
  const badgeSet = getNewFeatureBadgeSet(versionLabel);
  const showSettingsBtn = roleMode === 'owner';
  const isRailCompact = Boolean(collapsed && !hoverExpanded);

  const renderAccordionList = (compact = false) => (
    <nav aria-label="Điều hướng phân hệ" className="space-y-1">
      {groups.map((grp) => {
        const GroupIcon = grp.icon;
        const isSingleItem = grp.items.length === 1;
        const isGroupOpen = openGroupSet.has(grp.id);
        const hasActiveChild = grp.items.some((it) => it.id === activeRouteId);

        return (
          <div key={grp.id} className="space-y-0.5">
            <button
              type="button"
              title={compact ? grp.label : undefined}
              aria-label={compact ? grp.label : undefined}
              aria-expanded={isSingleItem || compact ? undefined : isGroupOpen}
              aria-current={isSingleItem && hasActiveChild ? 'page' : undefined}
              onClick={() => {
                if (isSingleItem) {
                  handleNavigate(grp.items[0].id, grp.id);
                } else if (compact) {
                  setHoverExpanded(true);
                  setOpenGroups((prev) => (prev.includes(grp.id) ? prev : [...prev, grp.id]));
                } else {
                  handleToggleGroup(grp.id);
                }
              }}
              className={`group w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs transition ${
                (isSingleItem || compact) && hasActiveChild
                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-bold'
                  : hasActiveChild
                  ? 'text-slate-900 font-semibold bg-slate-50/80'
                  : 'text-slate-800 font-semibold hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0 flex-1">
                <GroupIcon
                  strokeWidth={1.6}
                  className={`w-4 h-4 shrink-0 ${
                    hasActiveChild ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                  }`}
                />
                <span
                  className={`text-left whitespace-nowrap overflow-hidden transition-all duration-200 ${
                    compact ? 'w-0 opacity-0' : 'flex-1 opacity-100 truncate'
                  }`}
                >
                  {grp.label}
                </span>
              </span>
              {!isSingleItem && !compact && (
                <span className="flex items-center gap-1.5 shrink-0">
                  {hasActiveChild && !isGroupOpen && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 transition-all duration-150 ${
                      isGroupOpen
                        ? 'rotate-180 opacity-0 group-hover:opacity-100 text-slate-700'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                  />
                </span>
              )}
            </button>

            {!isSingleItem && !compact && (
              <div
                aria-hidden={!isGroupOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isGroupOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 invisible'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="pl-6 space-y-0.5 py-0.5">
                    {grp.items.map((item) => {
                      const isItemActive = activeRouteId === item.id;
                      return (
                        <button
                          key={`${grp.id}:${item.id}`}
                          type="button"
                          tabIndex={isGroupOpen ? 0 : -1}
                          aria-current={isItemActive ? 'page' : undefined}
                          onClick={() => handleNavigate(item.id, grp.id)}
                          className={`w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-xs transition text-left ${
                            isItemActive
                              ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-medium'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-normal'
                          }`}
                        >
                          <span className="truncate whitespace-nowrap">{item.label}</span>
                          {badgeSet.has(item.id) && (
                            <span className="text-[11px] font-medium text-[var(--fdl-primary-text)] shrink-0">
                              Mới
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  const renderBottomSettingsAndFooter = (compact = false) => (
    <div className="shrink-0 bg-white border-t border-slate-100">
      {(showSettingsBtn || !user) && (
        <div className="px-1.5 py-1.5 space-y-1">
          {showSettingsBtn && (
            <button
              type="button"
              title={compact ? 'Thiết lập' : undefined}
              aria-label={compact ? 'Thiết lập' : undefined}
              onClick={() => handleNavigate('settings')}
              aria-current={tab === 'settings' ? 'page' : undefined}
              className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2 text-xs transition ${
                tab === 'settings'
                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-bold'
                  : 'text-slate-800 hover:bg-slate-50 hover:text-slate-900 font-semibold'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0 flex-1">
                <Settings
                  strokeWidth={1.6}
                  className={`w-4 h-4 shrink-0 ${
                    tab === 'settings' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                  }`}
                />
                <span
                  className={`text-left whitespace-nowrap overflow-hidden transition-all duration-200 ${
                    compact ? 'w-0 opacity-0' : 'flex-1 opacity-100 truncate'
                  }`}
                >
                  Thiết lập
                </span>
              </span>
              {!compact && versionInfo?.hasUpdate && (
                <span
                  aria-label="Có bản cập nhật mới"
                  title="Có bản cập nhật mới"
                  className="w-2 h-2 rounded-full bg-[var(--fdl-primary)] shrink-0"
                />
              )}
            </button>
          )}
          {!compact && (() => {
            const industryName =
              String(workspace?.customIndustryName || '').trim() ||
              preset?.shortName ||
              preset?.name ||
              preset?.label ||
              '';
            const indCode = preset?.indCode ? `${preset.indCode} • ` : '';
            return industryName ? (
              <div
                title={`${indCode}${industryName} • ${versionLabel}`}
                className="px-2 pt-0.5 pb-1 flex items-center justify-between gap-2 text-[11px] whitespace-nowrap overflow-hidden"
              >
                <span className="font-normal text-slate-500 truncate min-w-0">
                  {industryName}
                </span>
                <span className="font-light text-slate-400 tabular-nums shrink-0">
                  {versionLabel}
                </span>
              </div>
            ) : null;
          })()}
          {!user && (
            <button
              type="button"
              title={compact ? 'Về trang chủ' : undefined}
              aria-label={compact ? 'Về trang chủ' : undefined}
              onClick={() => {
                onCloseMobile?.();
                if (typeof document !== 'undefined') {
                  document.documentElement.classList.remove('fdl-app-locked');
                  document.body.classList.remove('fdl-app-locked');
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
              className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-2.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span
                className={`whitespace-nowrap overflow-hidden transition-all duration-200 ${
                  compact ? 'w-0 opacity-0' : 'truncate opacity-100'
                }`}
              >
                Về trang chủ
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Left Sidebar Accordion + Icon Rail with Hover Slide-Out */}
      <aside
        aria-label="Thanh điều hướng chính"
        className={`hidden lg:block relative shrink-0 h-full bg-white select-none transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          collapsed ? 'w-14 z-40' : 'w-56 z-30'
        }`}
      >
        <div
          onMouseEnter={() => {
            if (collapsed) setHoverExpanded(true);
          }}
          onMouseLeave={() => setHoverExpanded(false)}
          className={`h-full flex flex-col bg-white border-r border-slate-200 overflow-hidden transition-[width,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isRailCompact
              ? 'w-14'
              : collapsed
              ? 'w-56 absolute left-0 top-0 bottom-0 z-40 shadow-lg'
              : 'w-56'
          }`}
        >
          <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll px-1.5 py-2 space-y-2">
            {renderAccordionList(isRailCompact)}
          </div>
          {renderBottomSettingsAndFooter(isRailCompact)}
        </div>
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

            <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll px-2 py-3 space-y-3">
              {renderAccordionList(false)}
            </div>
            {renderBottomSettingsAndFooter(false)}
          </aside>
        </div>
      )}
    </>
  );
}
