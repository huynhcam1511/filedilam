import { getDefaultBusinessTypesForIndustry, normalizeIndustryId, VALID_BUSINESS_TYPE_IDS } from './industryPresets.js';

const DEMO_PRODUCT_PATTERNS = [
  /^(PRD|MAT|SEM)-1000\d{2}$/,
  /^(PRD|MAT|SEM)-2[0-2]\d0\d{2}$/,
  /^(PRD|MAT|SEM)-910\d{3}$/,
  /^sp-\d+$/i,
];

const DEMO_ORDER_PATTERNS = [
  /^POS-810\d{3}$/,
  /^POS-8[23]\d{4}$/,
  /^POS-910\d{3}$/,
  /^DH-910\d{3}$/,
];

const DEMO_STAFF_PATTERNS = [
  /^EMP-[12]0000[1-9]$/,
];

const DEMO_CASHBOOK_PATTERNS = [
  /^(TXN|DEB|SUP)-(2001\d{2}|910\d{3})$/,
  /^TXN-(300\d{3}|61\d{4})$/,
  /^DEB-(5001\d{2}|510\d{3}|61\d{4})$/,
  /^SUP-(7001\d{2}|71\d{4})$/,
];

const DEMO_STOCK_IN_PATTERNS = [
  /^(STK|EXP|MFG)-(400\d{3}|41\d{4}|42\d{4}|500\d{3})$/,
];

const DEMO_SHIFT_PATTERNS = [
  /^SHF-(300\d{3}|31\d{4}|910\d{3})$/,
];

const DEMO_ATTENDANCE_PATTERNS = [
  /^ATD-(100\d{3}|200\d{3}|600\d{3}|61\d{4}|910\d{3})$/,
];

const DEMO_BOOKING_PATTERNS = [
  /^BOK-910\d{3}$/,
];

const DEMO_PARTNER_PATTERNS = [
  /^(CUS|SUP)-910\d{3}$/i,
];

const DEMO_PROMO_PATTERNS = [
  /^(PRM)-(10000[1-4]|910\d{3})$/,
];

const DEMO_COMBO_PATTERNS = [
  /^CMB-910\d{3}$/,
];

const DEMO_MODULE_PATTERNS = [
  /^(MFG|TRF|LOT|SER|WRT|PKG|CONT|UTL|TRP|PST|DLV|EXG|RO|VEH|ROM|ADJ|WB|RNT|LAB|LND)-91\d{4}$/,
];

const PATTERN_BY_KIND = {
  product: DEMO_PRODUCT_PATTERNS,
  order: DEMO_ORDER_PATTERNS,
  staff: DEMO_STAFF_PATTERNS,
  cashbook: DEMO_CASHBOOK_PATTERNS,
  stockIn: DEMO_STOCK_IN_PATTERNS,
  shift: DEMO_SHIFT_PATTERNS,
  attendance: DEMO_ATTENDANCE_PATTERNS,
  booking: DEMO_BOOKING_PATTERNS,
  partner: DEMO_PARTNER_PATTERNS,
  promotion: DEMO_PROMO_PATTERNS,
  combo: DEMO_COMBO_PATTERNS,
  module: DEMO_MODULE_PATTERNS,
};

export function isDemoRecordId(id, kind) {
  const raw = String(id || '').trim();
  if (!raw) return false;
  if (kind && PATTERN_BY_KIND[kind]) {
    return PATTERN_BY_KIND[kind].some((re) => re.test(raw));
  }
  return Object.values(PATTERN_BY_KIND).some((patterns) =>
    patterns.some((re) => re.test(raw))
  );
}

export function isSoftDeletedRecord(record) {
  if (!record || typeof record !== 'object') return false;
  return (
    record.active === false ||
    record.status === 'cancelled' ||
    Boolean(record.deletedAt || record.deletedAtMs)
  );
}

export function isDemoRecord(record, kind, legacyIdSet = null) {
  if (!record || typeof record !== 'object') return false;
  if (record.isDemo === false) return false;
  if (record.isDemo === true) return true;
  const id = String(record.id || '').trim();
  if (!id) return false;
  if (legacyIdSet && typeof legacyIdSet.has === 'function' && legacyIdSet.has(id)) {
    return true;
  }
  return isDemoRecordId(id, kind);
}

function isDefaultShopName(name) {
  const clean = String(name || '').trim();
  if (!clean) return true;
  const lower = clean.toLowerCase().replace(/\s+/g, ' ');
  if (lower === 'cửa hàng của tôi') return true;
  if (lower.startsWith('tiệm cà phê & bánh')) return true;
  return false;
}

export function evaluatePosPasscodeSetup(securityConfig) {
  const hash = String(securityConfig?.managerPasscodeHash || '').trim();
  return {
    configured: Boolean(hash),
    length: 6,
  };
}

export function evaluateStoreSetup({
  workspace,
  shopBrand,
  products = [],
  staffList = [],
  orders = [],
  securityConfig,
} = {}) {
  const resolvedSecurityConfig = securityConfig || workspace?.securityConfig;
  const passcodeConfigured = evaluatePosPasscodeSetup(resolvedSecurityConfig).configured;
  const resolvedShopName = String(
    shopBrand?.shopName ||
      shopBrand?.name ||
      workspace?.shopName ||
      workspace?.name ||
      ''
  ).trim();

  const hasPhoneOrAddress = Boolean(
    String(
      shopBrand?.phone ||
        workspace?.phone ||
        workspace?.hotline ||
        ''
    ).trim() ||
      String(
        shopBrand?.address ||
          workspace?.addressMeta?.address ||
          workspace?.address ||
          ''
      ).trim()
  );

  const storeInfoDone = !isDefaultShopName(resolvedShopName) || hasPhoneOrAddress;
  const vietqrDone = Boolean(
    workspace?.bankBin && String(workspace?.accountNo || '').trim()
  );
  const firstProductDone = (products || []).some(
    (p) =>
      p &&
      !isSoftDeletedRecord(p) &&
      !isDemoRecord(p, 'product') &&
      !p.isMaterial &&
      !p.isSemiFinished
  );
  const staffAccessDone =
    (staffList || []).some(
      (s) => s && !isSoftDeletedRecord(s) && !isDemoRecord(s, 'staff')
    ) ||
    (Array.isArray(resolvedSecurityConfig?.staffMembers) &&
      resolvedSecurityConfig.staffMembers.some(
        (m) => m && m.active !== false && String(m.email || '').includes('@')
      ));
  const firstOrderDone = (orders || []).some(
    (o) => o && !isSoftDeletedRecord(o) && !isDemoRecord(o, 'order')
  );

  const steps = [
    {
      id: 'store_info',
      number: 1,
      title: 'Thông tin cửa hàng',
      done: storeInfoDone,
      actionLabel: 'Cập nhật',
      targetTab: 'settings',
      settingsSubTab: 'profile',
    },
    {
      id: 'vietqr',
      number: 2,
      title: 'Tài khoản VietQR',
      done: vietqrDone,
      actionLabel: 'Cài đặt QR',
      targetTab: 'settings',
      settingsSubTab: 'payment',
    },
    {
      id: 'first_product',
      number: 3,
      title: 'Sản phẩm đầu tiên',
      done: firstProductDone,
      actionLabel: 'Thêm sản phẩm',
      targetTab: 'inventory',
    },
    {
      id: 'staff_access',
      number: 4,
      title: 'Nhân sự & phân quyền',
      done: staffAccessDone,
      actionLabel: 'Thêm nhân sự',
      targetTab: 'hr_staff',
    },
    {
      id: 'first_order',
      number: 5,
      title: 'Đơn hàng đầu tiên',
      done: firstOrderDone,
      actionLabel: 'Lên đơn ngay',
      targetTab: 'pos',
    },
  ];

  return {
    completed: steps.filter((s) => s.done).length,
    total: 5,
    steps,
    passcodeConfigured,
  };
}

export function evaluateHrSetup({
  staffList = [],
  rosterByWeek = {},
  attendance = [],
  cashbook = [],
} = {}) {
  const addStaffDone = (staffList || []).some(
    (s) => s && !isSoftDeletedRecord(s) && !isDemoRecord(s, 'staff')
  );

  const weekRosterDone = Object.entries(rosterByWeek || {}).some(
    ([weekKey, weekMap]) =>
      weekKey !== 'default' &&
      weekMap &&
      typeof weekMap === 'object' &&
      Object.values(weekMap).some((v) => String(v || '').trim().length > 0)
  );

  const attendanceDone = (attendance || []).some(
    (a) => a && !isSoftDeletedRecord(a) && !isDemoRecord(a, 'attendance')
  );

  const payrollDone = (cashbook || []).some(
    (c) =>
      c &&
      !isSoftDeletedRecord(c) &&
      !isDemoRecord(c, 'cashbook') &&
      c.type === 'out' &&
      (c.expenseGroup === 'Nhân viên' ||
        c.expenseGroup === 'Lương nhân viên' ||
        String(c.title || '').toLowerCase().includes('lương'))
  );

  const steps = [
    {
      id: 'add_staff',
      number: 1,
      title: 'Thêm hồ sơ nhân viên',
      done: addStaffDone,
      actionLabel: 'Thêm nhân viên',
      targetTab: 'hr_staff',
    },
    {
      id: 'week_roster',
      number: 2,
      title: 'Xếp lịch ca tuần',
      done: weekRosterDone,
      actionLabel: 'Xếp lịch ca',
      targetTab: 'hr_staff',
    },
    {
      id: 'attendance',
      number: 3,
      title: 'Ghi nhận chấm công',
      done: attendanceDone,
      actionLabel: 'Chấm công',
      targetTab: 'hr_payroll',
    },
    {
      id: 'payroll',
      number: 4,
      title: 'Chốt & chi bảng lương',
      done: payrollDone,
      actionLabel: 'Tính lương',
      targetTab: 'hr_payroll',
    },
  ];

  return {
    completed: steps.filter((s) => s.done).length,
    total: 4,
    steps,
  };
}

export function evaluateBomSetup({ products = [], orders = [] } = {}) {
  const addMaterialDone = (products || []).some(
    (p) =>
      p &&
      !isSoftDeletedRecord(p) &&
      !isDemoRecord(p, 'product') &&
      (p.isMaterial || String(p.id || '').startsWith('MAT-'))
  );

  const bomProducts = (products || []).filter(
    (p) =>
      p &&
      !isSoftDeletedRecord(p) &&
      !isDemoRecord(p, 'product') &&
      Array.isArray(p.recipe) &&
      p.recipe.length > 0
  );
  const attachBomDone = bomProducts.length > 0;
  const bomProductIds = new Set(bomProducts.map((p) => p.id));

  const nonDemoOrders = (orders || []).filter(
    (o) => o && !isSoftDeletedRecord(o) && !isDemoRecord(o, 'order')
  );
  const testBomSaleDone =
    attachBomDone &&
    (nonDemoOrders.some(
      (o) =>
        Array.isArray(o.items) && o.items.some((it) => bomProductIds.has(it?.id))
    ) ||
      nonDemoOrders.length > 0);

  const steps = [
    {
      id: 'add_material',
      number: 1,
      title: 'Nhập nguyên vật liệu',
      done: addMaterialDone,
      actionLabel: 'Thêm nguyên liệu',
      targetTab: 'materials',
    },
    {
      id: 'attach_bom',
      number: 2,
      title: 'Gắn định lượng vào món',
      done: attachBomDone,
      actionLabel: 'Gắn định lượng',
      targetTab: 'production',
    },
    {
      id: 'test_bom_sale',
      number: 3,
      title: 'Bán thử để tự trừ kho',
      done: testBomSaleDone,
      actionLabel: 'Bán thử ngay',
      targetTab: 'pos',
    },
  ];

  return {
    completed: steps.filter((s) => s.done).length,
    total: 3,
    steps,
  };
}

export function evaluateCodSetup({
  workspace,
  catalogs,
  orders = [],
  cashbook = [],
} = {}) {
  const enableChannelsDone = Boolean(
    (catalogs?.salesChannels && catalogs.salesChannels.length > 0) ||
      (workspace?.masterCatalogs?.salesChannels &&
        workspace.masterCatalogs.salesChannels.length > 0) ||
      (workspace?.onboardingChannels && workspace.onboardingChannels.length > 0)
  );

  const onlineOrderDone = (orders || []).some(
    (o) =>
      o &&
      !isSoftDeletedRecord(o) &&
      !isDemoRecord(o, 'order') &&
      Boolean(
        String(o.trackingCode || '').trim() ||
          String(o.shippingCarrier || o.carrier || '').trim() ||
          o.paymentMethod === 'cod' ||
          String(o.channel || '').trim()
      )
  );

  const codReconcileDone =
    (orders || []).some(
      (o) =>
        o &&
        !isSoftDeletedRecord(o) &&
        !isDemoRecord(o, 'order') &&
        o.codStatus === 'received'
    ) ||
    (cashbook || []).some(
      (c) =>
        c &&
        !isSoftDeletedRecord(c) &&
        !isDemoRecord(c, 'cashbook') &&
        c.type === 'in' &&
        (String(c.category || '').toLowerCase().includes('cod') ||
          String(c.title || '').toLowerCase().includes('cod'))
    );

  const steps = [
    {
      id: 'enable_channels',
      number: 1,
      title: 'Bật kênh bán & ĐVVC',
      done: enableChannelsDone,
      actionLabel: 'Cấu hình kênh',
      targetTab: 'settings',
      settingsSubTab: 'catalogs',
    },
    {
      id: 'online_order',
      number: 2,
      title: 'Lên đơn Online kèm mã vận đơn',
      done: onlineOrderDone,
      actionLabel: 'Lên đơn Online',
      targetTab: 'orders',
    },
    {
      id: 'cod_reconcile',
      number: 3,
      title: 'Đối soát tiền COD về quỹ',
      done: codReconcileDone,
      actionLabel: 'Đối soát COD',
      targetTab: 'orders',
    },
  ];

  return {
    completed: steps.filter((s) => s.done).length,
    total: 3,
    steps,
  };
}

export function buildBlankWorkspaceState({
  shopName = '',
  industryId = 'retail_fnb',
  businessTypes = null,
  salutation = '',
  province = '',
  channels = [],
} = {}) {
  const cleanName = String(shopName || '').trim() || 'Cửa hàng của tôi';
  const cleanChannels = Array.isArray(channels) ? channels.filter(Boolean) : [];
  const normInd = normalizeIndustryId(industryId || 'retail_fnb');
  const resolvedTypes = Array.isArray(businessTypes) && businessTypes.length > 0
    ? Array.from(new Set(businessTypes.map((t) => String(t || '').trim().toLowerCase()).filter((t) => VALID_BUSINESS_TYPE_IDS.includes(t))))
    : getDefaultBusinessTypesForIndustry(normInd);
  return {
    demoCleared: true,
    products: [],
    orders: [],
    cashbook: [],
    shifts: [],
    stockIns: [],
    partners: [],
    staffList: [],
    rosterByWeek: {},
    attendance: [],
    recurringExpenses: [],
    bookings: [],
    workspacePatch: {
      demoCleared: true,
      shopName: cleanName,
      name: cleanName,
      industry: normInd,
      industryId: normInd,
      businessTypes: resolvedTypes.length > 0 ? resolvedTypes : ['commerce'],
      province: String(province || '').trim(),
      salutation: String(salutation || '').trim(),
      onboardingChannels: cleanChannels,
      onboardingCompleted: true,
    },
  };
}
