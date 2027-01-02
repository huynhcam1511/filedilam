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
  CORE_12_MODULES,
  getDefaultBusinessTypesForIndustry,
  getModuleDisplayLabel,
  normalizeIndustryId,
  resolveIndustryPreset,
  resolveWorkspaceEnabledModules,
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
  table_map: 'always',
  serial_warranty: 'manage_serial_warranty',
  fleet_consignment: 'manage_fleet_consignment',
  rental_contracts: 'manage_rental_contracts',
  rental_schedule: 'manage_rental_contracts',
  post_production: 'manage_rental_contracts',
  utility_billing: 'manage_utility_billing',
  customers: 'manage_customers',
  customer_groups: 'manage_customers',
  customer_loyalty: 'manage_customers',
  service_packages: 'manage_service_packages',
  promotions: 'manage_promotions',
  inventory: 'manage_inventory',
  product_categories: 'manage_inventory',
  product_options: 'manage_inventory',
  variants_matrix: 'manage_variants_matrix',
  product_combos: 'manage_inventory',
  product_price_books: 'manage_inventory',
  lowstock: 'manage_inventory',
  stock_in: 'manage_inventory',
  stock_out: 'manage_inventory',
  stock_audit: 'manage_inventory',
  stock_history: 'manage_inventory',
  materials: 'manage_inventory',
  production: 'manage_inventory',
  production_orders: 'manage_production',
  branch_transfer: 'manage_branch_transfer',
  lot_expiry: 'manage_lot_expiry',
  loss_adjustments: 'manage_inventory',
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

const ROUTE_TO_MODULE_ID = {
  production_orders: 'production_orders',
  branch_transfer: 'branch_transfer',
  variants_matrix: 'variants_matrix',
  lot_expiry: 'lot_expiry',
  serial_warranty: 'serial_warranty',
  service_packages: 'service_packages',
  table_map: 'table_kds_qr',
  loss_adjustments: 'weight_pricing',
  fleet_consignment: 'fleet_consignment',
  rental_contracts: 'rental_deposit',
  rental_schedule: 'rental_deposit',
  post_production: 'rental_deposit',
  utility_billing: 'utility_billing',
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

const CORE_12_BY_ID = Object.fromEntries(CORE_12_MODULES.map((m) => [m.id, m]));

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
    enabledModules,
    workspace,
  } = {}
) {
  if (roleMode === 'kitchen') return tabId === 'kitchen';
  if (tabId !== 'dashboard' && hiddenNavSet?.has?.(tabId)) return false;
  if (tabId === 'settings') return roleMode === 'owner';
  if (roleMode === 'staff' && (tabId === 'report' || tabId === 'report_list' || tabId === 'reports' || tabId.startsWith('report_'))) {
    return false;
  }

  const normInd = normalizeIndustryId(industryId || preset?.id || 'retail_fnb');
  const resolvedModules = Array.isArray(enabledModules)
    ? enabledModules
    : workspace !== undefined && workspace !== null
    ? resolveWorkspaceEnabledModules(preset, workspace)
    : null;

  const requiredModuleId = ROUTE_TO_MODULE_ID[tabId];
  if (requiredModuleId && Array.isArray(resolvedModules)) {
    if (!resolvedModules.includes(requiredModuleId)) return false;
  }

  if (tabId === 'kitchen' && !enableKitchenFlow) {
    return false;
  }

  const hasExplicitTypes = Array.isArray(businessTypes) && businessTypes.length > 0;
  const activeTypes = hasExplicitTypes
    ? businessTypes
    : getDefaultBusinessTypesForIndustry(industryId || preset?.id || 'retail_fnb');
  const showBookings = hybridMode
    ? true
    : activeTypes.includes('service') ||
      (!hasExplicitTypes && FNB_BOOKING_INDUSTRIES.has(normInd)) ||
      (Array.isArray(resolvedModules) && resolvedModules.includes('bookings_timeline'));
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
  const resolvedPreset = {
    ...resolveIndustryPreset(industryId || preset?.id || 'retail_fnb'),
    ...(preset && typeof preset === 'object' ? preset : {}),
  };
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
    bookings: getModuleDisplayLabel('bookings_timeline', resolvedPreset) || 'Đặt lịch & Lịch hẹn',
    table_map: getModuleDisplayLabel('table_kds_qr', resolvedPreset) || 'Sơ đồ bàn & QR Menu',
    serial_warranty: getModuleDisplayLabel('serial_warranty', resolvedPreset) || 'Bảo hành & Sửa chữa',
    fleet_consignment: getModuleDisplayLabel('fleet_consignment', resolvedPreset) || 'Chuyến xe & Đối soát',
    rental_contracts: getModuleDisplayLabel('rental_deposit', resolvedPreset) || 'Hợp đồng & Cho thuê',
    rental_schedule: 'Lịch đồ đang thuê',
    post_production: 'Hậu kỳ & Trả Album',
    utility_billing: getModuleDisplayLabel('utility_billing', resolvedPreset) || 'Phòng & Chốt Điện – Nước',
    customers: 'Danh sách khách hàng',
    customer_groups: 'Nhóm khách hàng',
    customer_loyalty: 'Thẻ thành viên & Tích điểm',
    service_packages: getModuleDisplayLabel('service_packages', resolvedPreset) || 'Thẻ liệu trình & Gói buổi',
    promotions: 'Khuyến mãi & Giảm giá',
    inventory: 'Tất cả mặt hàng',
    product_categories: 'Danh mục',
    product_options: productOptionsTitle,
    variants_matrix: getModuleDisplayLabel('variants_matrix', resolvedPreset) || 'Biến thể & Quy đổi',
    product_combos: 'Combo',
    product_price_books: 'Bảng giá / Thực đơn',
    lowstock: 'Tồn kho & Sắp hết hàng',
    stock_in: 'Nhập kho',
    stock_out: 'Xuất kho',
    stock_audit: 'Kiểm kê kho',
    stock_history: 'Lịch sử kho',
    materials: 'Nguyên vật liệu & BOM',
    production_orders: getModuleDisplayLabel('production_orders', resolvedPreset) || 'Lệnh sản xuất',
    branch_transfer: getModuleDisplayLabel('branch_transfer', resolvedPreset) || 'Chuyển kho & Chia CN',
    lot_expiry: getModuleDisplayLabel('lot_expiry', resolvedPreset) || 'Lô hàng & Hạn sử dụng',
    loss_adjustments: getModuleDisplayLabel('weight_pricing', resolvedPreset) || 'Cân ký, Định lượng & Hao hụt',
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
  enabledModules,
  workspace,
} = {}) {
  const hasExplicitTypes = Array.isArray(businessTypes) && businessTypes.length > 0;
  const activeTypes = hasExplicitTypes
    ? businessTypes
    : getDefaultBusinessTypesForIndustry(industryId || preset?.id || 'retail_fnb');
  const normInd = normalizeIndustryId(industryId || preset?.id || 'retail_fnb');
  const resolvedPreset = {
    ...resolveIndustryPreset(industryId || preset?.id || 'retail_fnb'),
    ...(preset && typeof preset === 'object' ? preset : {}),
  };
  const resolvedModules = Array.isArray(enabledModules)
    ? enabledModules
    : workspace !== undefined && workspace !== null
    ? resolveWorkspaceEnabledModules(resolvedPreset, workspace)
    : null;
  const hasModule = (modId) =>
    Boolean(CORE_12_BY_ID[modId]) && Array.isArray(resolvedModules) && resolvedModules.includes(modId);

  const showBookings = hybridMode
    ? true
    : activeTypes.includes('service') ||
      (!hasExplicitTypes && FNB_BOOKING_INDUSTRIES.has(normInd)) ||
      hasModule('bookings_timeline');
  const showMaterials = hybridMode ? true : activeTypes.includes('production') || (!hasExplicitTypes && Boolean(preset?.hasBom));
  const resolvedKitchenEnabled = Boolean(enableKitchenFlow);

  const accessCtx = {
    hiddenNavSet,
    preset: resolvedPreset,
    navPrefs,
    roleMode,
    rolePermissions,
    businessTypes: hasExplicitTypes ? businessTypes : undefined,
    industryId: normInd,
    hybridMode,
    enableKitchenFlow: resolvedKitchenEnabled,
    enabledModules: resolvedModules,
    workspace,
  };

  const modLabel = (modId) => getModuleDisplayLabel(modId, resolvedPreset);
  const isWeddingInd = normInd === 'wedding' || resolvedPreset?.l1Id === 'wedding';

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
        ...(hasModule('table_kds_qr')
          ? [{ id: 'table_map', label: modLabel('table_kds_qr'), icon: Receipt }]
          : []),
        ...(resolvedKitchenEnabled
          ? [{ id: 'kitchen', label: 'Màn hình bếp / Bar', icon: ChefHat }]
          : []),
        ...(showBookings
          ? [
              {
                id: 'bookings',
                label: hasModule('bookings_timeline') ? modLabel('bookings_timeline') : 'Đặt lịch & Lịch hẹn',
                icon: CalendarCheck2,
              },
            ]
          : []),
        ...(hasModule('serial_warranty')
          ? [{ id: 'serial_warranty', label: modLabel('serial_warranty'), icon: ShieldCheck }]
          : []),
        ...(hasModule('fleet_consignment')
          ? [{ id: 'fleet_consignment', label: modLabel('fleet_consignment'), icon: Receipt }]
          : []),
        ...(hasModule('rental_deposit')
          ? [
              { id: 'rental_contracts', label: modLabel('rental_deposit'), icon: Receipt },
              { id: 'rental_schedule', label: 'Lịch đồ đang thuê', icon: CalendarDays },
              ...(isWeddingInd
                ? [{ id: 'post_production', label: 'Hậu kỳ & Trả Album', icon: Layers }]
                : []),
            ]
          : []),
        ...(hasModule('utility_billing')
          ? [{ id: 'utility_billing', label: modLabel('utility_billing'), icon: Receipt }]
          : []),
        { id: 'promotions', label: 'Khuyến mãi & Giảm giá', icon: Tag },
      ],
    },
    {
      id: 'customers',
      label: 'Khách hàng',
      icon: Users,
      items: [
        { id: 'customers', label: 'Danh sách khách hàng', icon: Users },
        ...(hasModule('service_packages')
          ? [{ id: 'service_packages', label: modLabel('service_packages'), icon: Award }]
          : []),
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
        ...(hasModule('variants_matrix')
          ? [{ id: 'variants_matrix', label: modLabel('variants_matrix'), icon: SlidersHorizontal }]
          : []),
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
        ...(hasModule('production_orders')
          ? [{ id: 'production_orders', label: modLabel('production_orders'), icon: Boxes }]
          : []),
        ...(hasModule('branch_transfer')
          ? [{ id: 'branch_transfer', label: modLabel('branch_transfer'), icon: ArrowUpFromLine }]
          : []),
        ...(hasModule('lot_expiry')
          ? [{ id: 'lot_expiry', label: modLabel('lot_expiry'), icon: CalendarClock }]
          : []),
        ...(hasModule('weight_pricing')
          ? [{ id: 'loss_adjustments', label: modLabel('weight_pricing'), icon: PackageMinus }]
          : []),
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
  enabledModules,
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
  hoverExpanded: controlledHoverExpanded,
  onHoverExpandedChange,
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
        enabledModules: Array.isArray(enabledModules)
          ? enabledModules
          : resolveWorkspaceEnabledModules(preset, workspace),
        workspace,
      }),
    [preset, industryId, businessTypes, hiddenNavSet, navPrefs, roleMode, rolePermissions, hybridMode, enableKitchenFlow, enabledModules, workspace]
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

  const [localHoverExpanded, setLocalHoverExpanded] = useState(false);
  const isControlledHover = typeof onHoverExpandedChange === 'function';
  const hoverExpanded = isControlledHover ? Boolean(controlledHoverExpanded) : localHoverExpanded;
  const setHoverExpanded = (nextVal) => {
    const resolved = typeof nextVal === 'function' ? nextVal(hoverExpanded) : Boolean(nextVal);
    if (isControlledHover) onHoverExpandedChange(resolved);
    else setLocalHoverExpanded(resolved);
  };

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
              className={`group h-9 rounded-lg flex items-center text-xs transition ${
                compact
                  ? 'w-10 mx-auto px-0 justify-center'
                  : 'w-full px-2.5 justify-between gap-2'
              } ${
                (isSingleItem || compact) && hasActiveChild
                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-bold'
                  : hasActiveChild
                  ? 'text-slate-900 font-semibold bg-slate-50/80'
                  : 'text-slate-800 font-semibold hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span
                className={`flex items-center min-w-0 ${
                  compact ? 'justify-center' : 'gap-2.5 flex-1'
                }`}
              >
                <GroupIcon
                  strokeWidth={1.6}
                  className={`w-4 h-4 shrink-0 ${
                    hasActiveChild ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                  }`}
                />
                {!compact && (
                  <span className="text-left whitespace-nowrap overflow-hidden flex-1 truncate transition-opacity duration-200">
                    {grp.label}
                  </span>
                )}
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

  const renderBottomSettingsAndFooter = (compact = false) => {
    const industryName =
      String(workspace?.customIndustryName || '').trim() ||
      preset?.shortName ||
      preset?.name ||
      preset?.label ||
      '';
    const indCode = preset?.indCode ? `${preset.indCode} • ` : '';
    const hasFooterInfo = !compact && Boolean(industryName);
    if (!hasFooterInfo && user) return null;

    return (
      <div className="shrink-0 bg-white border-t border-slate-100">
        <div className="px-1.5 py-1.5 space-y-1">
          {hasFooterInfo && (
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
          )}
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
              className={`h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center transition ${
                compact ? 'w-10 mx-auto px-0 justify-center' : 'w-full px-2.5 gap-2.5'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              {!compact && (
                <span className="whitespace-nowrap overflow-hidden truncate">
                  Về trang chủ
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Left Sidebar Accordion + Icon Rail with Hover Slide-Out */}
      <aside
        aria-label="Thanh điều hướng chính"
        className={`hidden lg:block relative shrink-0 h-full bg-white select-none transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          collapsed ? 'w-14 z-40' : 'w-56 z-30'
        }`}
      >
        <div
          onMouseEnter={() => {
            if (collapsed) setHoverExpanded(true);
          }}
          onMouseLeave={() => setHoverExpanded(false)}
          className={`h-full flex flex-col bg-white border-r border-slate-200 overflow-hidden transition-[width,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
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
