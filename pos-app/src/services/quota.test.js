import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build as esbuildBundle } from 'esbuild';
import {
  getEffectiveLimits,
  getEffectiveMaxBranches,
  getEffectiveMaxWarehouses,
  getLocationKind,
  mergeGrandfatheredLimits,
  getTierDisplayName,
  applyAddonsToLimits,
  resolveEffectiveTier,
  canCreateProduct,
  canCreateOrder,
  canUseProAction,
  calculateCartTotals,
  normalizeVietQrName,
  buildVietQrUrl,
  loadPromotions,
  DEFAULT_PRINT_PAPER_SIZES_BY_TYPE,
  resolvePaperSizeForDocType,
  expandOrderItemsToLabels,
  matchesInitials,
  computeRecipeCost,
  computeRecipeRetailValue,
  computeStockDeductions,
  filterByPeriod,
  computeMaxAssemblableQty,
  validateProductionOrder,
  computeAttendanceHours,
  computeEmployeePayroll,
  syncStaffToSecurityMembers,
  hasPermission,
  canAssignStaffLogin,
  evaluateDeviceSessions,
  resolveIndustryEntitlement,
  summarizePeriodFinancials,
  computeStockInTotals,
  computeStockCancelReversal,
  slugifyShopName,
  formatUserIdentity,
  resolveWeekIsoInfo,
  formatOwnerCode,
  resolveMemberDisplayCode,
  PLAN_LIMITS,
  PLAN_PRICING,
  TRIAL_FAIR_USE_DAYS,
  TRIAL_FAIR_USE_LIMITS,
  resolveTrialWindowState,
  getProductQuotaMessage,
  getOrderQuotaMessage,
  MANAGEMENT_PORTAL_PERMS,
  DEFAULT_ROLE_PERMISSIONS,
  USAGE_WARNING_THRESHOLD_PCT,
  EXPIRY_WARNING_DAYS,
  buildUsageMeters,
  getPlanExpiryMeta,
  calculateSubscriptionMonths,
  computeHistoryCutoffMs,
  isWithinHistoryWindow,
} from './quota.js';
import { VN_PROVINCES } from './vnProvinces.js';
import {
  INDUSTRY_CATEGORIES_L1,
  getIndustryPreset,
  resolveIndustryPreset,
  normalizeIndustryId,
  LEGACY_INDUSTRY_ALIAS,
  BUSINESS_TYPES,
  getDefaultBusinessTypesForIndustry,
  resolveWorkspaceBusinessTypes,
  getCodStatusInfo,
  getChannelDefaults,
  INDUSTRY_PRESETS,
  isMedicalPharmacyIndustry,
} from './industryPresets.js';
import { getDefaultCatalogs, DEFAULT_SHIFT_CHECKLISTS, DEFAULT_CASHBOOK_CATEGORIES } from './masterCatalogs.js';
import { getDemoDataset, getExtraDemoCollections, SEEDED_INDUSTRY_KEYS } from './demoData.js';
import {
  getBrandStorageKey,
  getBrandPrefsKey,
  darkenHex,
  buildThemeCssVars,
  loadShopBrand,
  saveShopBrand,
  initBrandThemeSync,
  LAST_WS_STORAGE_KEY,
} from './shopTheme.js';
import {
  VN_ADMIN_LEVEL2,
  PROVINCE_SEARCH_ALIASES,
  getProvincesLevel2,
  searchProvincesLevel2,
  getWardsByProvince,
  searchWards,
  parseLegacyShippingAddress,
  extractAddressDetailFromFull,
} from './vnAddressData.js';
import { numberToVietnameseWords } from './vnNumberWords.js';
import {
  normalizeDateToYmd,
  isDateLocked,
  loadSecurityConfig,
  saveSecurityConfig,
  recordAuditLog,
  getPosLockModeStorageKey,
  getPosLockModeStorage,
  setPosLockModeStorage,
  getPasscodeLockoutStorageKey,
  loadPasscodeLockoutState,
  savePasscodeLockoutState,
  clearPasscodeLockoutState,
} from './auditLog.js';
import {
  isValidSixDigitPasscode,
  hashManagerPasscode,
  verifyManagerPasscode,
} from './crypto.js';
import {
  isDemoRecordId,
  evaluateStoreSetup,
  evaluateHrSetup,
  evaluateBomSetup,
  evaluateCodSetup,
  buildBlankWorkspaceState,
} from './setupProgress.js';

describe('quota & POS calculation helpers', () => {
  it('applies unified Free limits (XXI.1) without weekly cap and allows 1 staff + 3 owner devices', () => {
    const free = getEffectiveLimits('free');
    assert.equal(free.maxProducts, 200);
    assert.equal(free.monthlyOrders, 1500);
    assert.equal(free.weeklyOrders, -1);
    assert.equal(free.maxStaff, 1);
    assert.equal(free.maxOwnerDevices, 3);
    assert.equal(free.maxStaffDevices, 1);
    assert.equal(free.maxDevices, 4);
    assert.equal(free.historyDaysLimit, 30);
    assert.equal(free.monthlyProActions, 30);
    assert.equal(free.shiftsPayroll, true);
    assert.equal(free.autoBomDeduct, true);
    assert.equal(free.comboProduction, true);
    assert.equal(canUseProAction(29, free), true);
    assert.equal(canUseProAction(30, free), false);
    assert.equal(canCreateOrder(1499, free, 9999), true);
    assert.equal(canCreateOrder(1500, free, 10), false);
  });

  it('enforces safe cost-control caps on go (29k), plus (49k), lifetime & pro (99k)', () => {
    assert.equal(PLAN_PRICING.free, 0);
    assert.equal(PLAN_PRICING.go, 29000);
    assert.equal(PLAN_PRICING.plus, 49000);
    assert.equal(PLAN_PRICING.pro, 99000);
    assert.match(PLAN_LIMITS.plus.label, /49k/);
    assert.match(PLAN_LIMITS.starter.label, /49k/);
    const go = getEffectiveLimits('go', false);
    assert.equal(canCreateProduct(599, go), true);
    assert.equal(canCreateProduct(600, go), false);
    assert.equal(canCreateOrder(3999, go), true);
    assert.equal(canCreateOrder(4000, go), false);
    assert.equal(go.weeklyOrders, -1);
    assert.equal(go.maxStaff, 4);
    assert.equal(go.maxManagers, 0);
    assert.equal(go.maxOwnerDevices, 4);
    assert.equal(go.maxStaffDevices, 1);
    assert.equal(go.maxDevices, 8);
    assert.equal(go.maxBranches, 1);
    assert.equal(go.maxWarehouses, 1);
    assert.equal(canUseProAction(79, go), true);
    assert.equal(canUseProAction(80, go), false);

    const plus = getEffectiveLimits('plus', false);
    assert.equal(canCreateProduct(1999, plus), true);
    assert.equal(canCreateProduct(2000, plus), false);
    assert.equal(canCreateOrder(7999, plus), true);
    assert.equal(canCreateOrder(8000, plus), false);
    assert.equal(plus.weeklyOrders, -1);
    assert.equal(plus.maxStaff, 14);
    assert.equal(plus.maxManagers, 4);
    assert.equal(plus.maxBranches, 1);
    assert.equal(plus.maxWarehouses, 2);
    assert.equal(plus.maxOwnerDevices, 4);
    assert.equal(plus.maxStaffDevices, 1);
    assert.equal(plus.maxDevices, 18);
    assert.equal(plus.codReconcile, true);
    assert.equal(plus.customRoles, true);
    assert.equal(canUseProAction(199, plus), true);
    assert.equal(canUseProAction(200, plus), false);

    const lifePlus = getEffectiveLimits('lifetime_plus', false);
    assert.equal(canCreateProduct(1999, lifePlus), true);
    assert.equal(canCreateOrder(7999, lifePlus), true);
    assert.equal(canCreateOrder(8000, lifePlus), false);
    assert.equal(lifePlus.maxBranches, 1);
    assert.equal(lifePlus.maxWarehouses, 2);
    assert.equal(lifePlus.maxStaff, 14);
    assert.equal(lifePlus.maxManagers, 4);
    assert.equal(lifePlus.maxDevices, 18);

    const lifetime = getEffectiveLimits('lifetime_pro', false);
    assert.equal(canCreateProduct(4999, lifetime), true);
    assert.equal(canCreateOrder(19999, lifetime), true);
    assert.equal(canCreateOrder(20000, lifetime), false);
    assert.equal(lifetime.maxBranches, 5);
    assert.equal(lifetime.maxWarehouses, 5);
    assert.equal(lifetime.maxStaff, 38);
    assert.equal(lifetime.maxManagers, 8);
    assert.equal(lifetime.maxDevices, -1);

    const pro = getEffectiveLimits('pro', false);
    assert.equal(canCreateProduct(4999, pro), true);
    assert.equal(canCreateOrder(19999, pro), true);
    assert.equal(canCreateOrder(20000, pro), false);
    assert.equal(pro.maxBranches, 2);
    assert.equal(pro.maxWarehouses, 3);
    assert.equal(pro.maxOwnerDevices, 4);
    assert.equal(pro.maxStaffDevices, 1);
    assert.equal(pro.maxStaff, 38);
    assert.equal(pro.maxManagers, 8);
    assert.equal(pro.maxDevices, -1);
    assert.equal(pro.weeklyOrders, -1);
    assert.equal(pro.gpsLock, true);
    assert.equal(pro.auditLog, true);
    assert.equal(canUseProAction(5000, pro), true);
  });

  it('calculates cart totals safely with bounded discount', () => {
    const res = calculateCartTotals(
      [
        { price: 25000, qty: 2 },
        { price: 10000, qty: 1 },
      ],
      5000
    );
    assert.deepEqual(res, { subtotal: 60000, discount: 5000, total: 55000 });

    const capped = calculateCartTotals([{ price: 10000, qty: 1 }], 50000);
    assert.equal(capped.total, 0);
  });

  it('builds valid VietQR image URL', () => {
    const url = buildVietQrUrl({
      bankBin: '970422',
      accountNo: '0123456789',
      accountName: 'NGUYEN VAN A',
      amount: 55000,
      addInfo: 'POS-123456',
    });
    assert.ok(url.includes('https://img.vietqr.io/image/970422-0123456789-compact2.png'));
    assert.ok(url.includes('amount=55000'));
  });

  it('supports percent discount, surcharge, and Vietnamese initials matching', () => {
    const res = calculateCartTotals([{ price: 50000, qty: 2 }], 10, {
      discountType: 'percent',
      surcharge: 15000,
    });
    assert.deepEqual(res, { subtotal: 100000, discount: 10000, surcharge: 15000, total: 105000 });
    assert.equal(matchesInitials('Cà phê Sữa Đá (Ly L)', 'cpsd'), true);
    assert.equal(matchesInitials('Cà phê Sữa Đá (Ly L)', 'cfsd'), true);
    assert.equal(matchesInitials('Trà Đào Cam Sả', 'tdcs'), true);
    assert.equal(matchesInitials('Trà Đào Cam Sả', 'xyz'), false);
  });

  it('computes recipe cost and material stock deductions across multiple cart items', () => {
    const products = [
      { id: 'mat-cafe', cost: 200000, price: 300000, stock: 10 },
      { id: 'mat-sua', cost: 30000, price: 45000, stock: 20 },
      { id: 'sp-cf', cost: 0, price: 29000, stock: 50, recipe: [{ materialId: 'mat-cafe', qty: 0.02 }, { materialId: 'mat-sua', qty: 0.1 }] },
      { id: 'sp-prepacked', cost: 20000, price: 55000, stock: 12, deductMode: 'finished', recipe: [{ materialId: 'mat-cafe', qty: 0.1 }] },
      { id: 'sp-chai', cost: 5000, price: 15000, stock: 30 },
    ];
    assert.equal(computeRecipeCost(products[2].recipe, products), 7000);
    assert.equal(computeRecipeRetailValue(products[2].recipe, products), 10500);

    const byId = Object.fromEntries(products.map((p) => [p.id, p]));
    const ded = computeStockDeductions(
      [
        { id: 'sp-cf', qty: 3 },
        { id: 'sp-chai', qty: 2 },
        { id: 'sp-prepacked', qty: 4 },
      ],
      byId
    );
    assert.deepEqual(ded, {
      'mat-cafe': 0.06,
      'mat-sua': 0.30000000000000004,
      'sp-chai': 2,
      'sp-prepacked': 4,
    });

    // 0đ session redemptions must NEVER deduct product or BOM stock
    const dedWithRedeem = computeStockDeductions(
      [
        { id: 'sp-cf', qty: 1, price: 0, isSessionRedeem: true, sessionPackageId: 'PKG-100001' },
        { id: 'sp-chai', qty: 2 },
      ],
      byId
    );
    assert.deepEqual(dedWithRedeem, { 'sp-chai': 2 });
  });

  it('filters orders and cashbook accurately across today, 7d, and month', () => {
    const now = new Date(2026, 11, 23, 16, 30); // 23/12/2026
    const rows = [
      { id: '1', dateStr: '23/12/2026' },
      { id: '2', date: '2026-12-20' },
      { id: '3', dateStr: '10/12/2026' },
      { id: '4', createdAt: { seconds: Math.floor(new Date(2026, 10, 15).getTime() / 1000) } },
    ];
    assert.deepEqual(filterByPeriod(rows, 'today', now).map((r) => r.id), ['1']);
    assert.deepEqual(filterByPeriod(rows, '7d', now).map((r) => r.id), ['1', '2']);
    assert.deepEqual(filterByPeriod(rows, 'month', now).map((r) => r.id), ['1', '2', '3']);
    assert.deepEqual(filterByPeriod(rows, 'all', now).map((r) => r.id), ['1', '2', '3', '4']);
  });

  it('filters cross-year business months (12/2025 -> 01/2026 -> 02/2026) accurately', () => {
    const rows = [
      { id: 'd1', dateStr: '31/12/2025' },
      { id: 'j1', dateStr: '01/01/2026' },
      { id: 'f1', dateStr: '28/02/2026' },
    ];
    assert.deepEqual(filterByPeriod(rows, '2025-12').map((r) => r.id), ['d1']);
    assert.deepEqual(filterByPeriod(rows, '2026-01').map((r) => r.id), ['j1']);
    assert.deepEqual(filterByPeriod(rows, '2026-02').map((r) => r.id), ['f1']);
  });

  it('resolves effective tier with expiration check', () => {
    const now = new Date('2026-12-24T12:00:00Z').getTime();
    assert.equal(resolveEffectiveTier({ tier: 'plus', expiresAt: '2026-12-30T23:59:59Z' }, now), 'plus');
    assert.equal(resolveEffectiveTier({ tier: 'pro', expiresAt: '2026-12-20T23:59:59Z' }, now), 'free');
    assert.equal(resolveEffectiveTier({ tier: 'lifetime', expiresAt: '2020-01-01T00:00:00Z' }, now), 'lifetime');
  });

  it('configures ecom industry preset and evaluates COD status accurately', () => {
    const ecom = getIndustryPreset('ecom');
    assert.equal(ecom.id, 'ecom');
    assert.equal(ecom.enableShifts, true);
    assert.equal(ecom.enableChannel, true);
    assert.equal(ecom.enableShipping, true);
    assert.equal(ecom.enableRecipe, true);

    const fnb = getIndustryPreset('retail_fnb');
    assert.equal(fnb.enableShifts, true);
    assert.equal(fnb.enableShipping, false);

    assert.equal(getCodStatusInfo({ paymentMethod: 'cash' }, '2026-12-24').code, 'none');
    assert.equal(getCodStatusInfo({ paymentMethod: 'cod', expectedCodDate: '2026-12-26' }, '2026-12-24').code, 'pending');
    assert.equal(getCodStatusInfo({ paymentMethod: 'cod', expectedCodDate: '2026-12-20' }, '2026-12-24').code, 'overdue');
    assert.equal(getCodStatusInfo({ paymentMethod: 'cod', codStatus: 'received' }, '2026-12-24').code, 'received');
    assert.equal(getCodStatusInfo({ paymentMethod: 'cod', shippingStatus: 'returned' }, '2026-12-24').code, 'failed');
  });

  it('resolves default carrier and platform fee rate per channel', () => {
    const shopee = getChannelDefaults('Shopee');
    assert.equal(shopee.carrier, 'Shopee Express (SPX)');
    assert.equal(shopee.feeRate, 0.08);

    const tiktok = getChannelDefaults('TikTok Shop');
    assert.equal(tiktok.carrier, 'J&T Express');
    assert.equal(tiktok.feeRate, 0.07);

    const walkin = getChannelDefaults('Tại quầy');
    assert.equal(walkin.carrier, 'Nội bộ');
    assert.equal(walkin.feeRate, 0);
  });

  it('provides standardized master catalogs, shift checklists, and Công nợ KH & NCC sidebar label', () => {
    const cat = getDefaultCatalogs('retail_fnb', { accountNo: '0123456789', bankShort: 'VCB' });
    assert.ok(cat.paymentMethods.length >= 5);
    assert.ok(cat.salesChannels.length >= 6);
    assert.ok(cat.warehouses.length >= 1);
    assert.ok(cat.zaloTemplates.length >= 2);
    assert.equal(DEFAULT_SHIFT_CHECKLISTS.length, 5);

    Object.values(INDUSTRY_PRESETS).forEach((p) => {
      assert.equal(p.customersLabel, 'Công nợ KH & NCC');
    });
    assert.equal(INDUSTRY_PRESETS.retail_fnb.stockInLabel, 'Phiếu Nhập / Xuất kho');
    assert.equal(INDUSTRY_PRESETS.retail_fnb.shiftsLabel, 'Mở / Đóng Ca & Checklist');
  });

  it('computes max assemblable combo qty and blocks production when NVL is short', () => {
    const prods = [
      { id: 'MAT-1', name: 'Kẽm', unit: 'cây', stock: 20, isMaterial: true },
      { id: 'MAT-2', name: 'Nhung tím', unit: 'cuộn', stock: 10, isMaterial: true },
      {
        id: 'PRD-1',
        name: 'Bó hoa kẽm nhung',
        recipe: [
          { materialId: 'MAT-1', qty: 2 },
          { materialId: 'MAT-2', qty: 1 },
        ],
      },
    ];
    assert.equal(computeMaxAssemblableQty(prods[2].recipe, prods), 10);

    const blocked = validateProductionOrder(prods[2], 27, prods);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.maxQty, 10);
    assert.equal(blocked.shortages.length, 2);
    assert.equal(blocked.shortages[0].missing, 34);
    assert.equal(blocked.shortages[1].missing, 17);

    const allowed = validateProductionOrder(prods[2], 8, prods);
    assert.equal(allowed.ok, true);
    assert.equal(allowed.shortages.length, 0);
  });

  it('provides industry-specific demoData, catalogs, and terminology for all 11 industries', () => {
    const all11 = ['retail_fnb', 'ecom', 'fashion', 'grocery', 'construction', 'transport', 'rental', 'spa_salon', 'garage', 'wedding', 'interior'];
    all11.forEach((ind) => {
      const preset = getIndustryPreset(ind);
      assert.ok(preset.defaultShopName, `${ind} missing defaultShopName`);
      assert.ok(preset.orderTargetLabel, `${ind} missing orderTargetLabel`);

      const cat = getDefaultCatalogs(ind, {});
      assert.ok(cat.productCategories.length >= 4, `${ind} categories`);
      assert.ok(cat.salesChannels.length >= 3, `${ind} channels`);
      if (ind !== 'retail_fnb') {
        assert.equal(cat.salesChannels.includes('GrabFood / ShopeeFood'), false, `${ind} leaked GrabFood`);
      }

      const ds = getDemoDataset(ind);
      assert.ok(ds.products.length >= 10, `${ind} products (${ds.products.length})`);
      assert.ok(ds.orders.length >= 5, `${ind} orders`);
      assert.ok(ds.cashbook.length >= 4, `${ind} cashbook`);
      assert.ok(ds.stockIns.length >= 3, `${ind} stockIns (${ds.stockIns.length})`);
      assert.ok(ds.staff.length >= 3, `${ind} staff`);
      if (ind !== 'retail_fnb') {
        assert.equal(ds.products[0].name.includes('Cà Phê Sữa Đá'), false, `${ind} leaked F&B coffee`);
      }
      assert.ok(Array.isArray(ds.attendance) && ds.attendance.length >= 4, `${ind} attendance`);
    });
  });

  it('isolates shop brand storage keys per workspace/industry scope', () => {
    assert.notEqual(getBrandStorageKey('uid1_pos_ecom'), getBrandStorageKey('uid1_pos_fashion'));
    assert.equal(getBrandStorageKey('fashion'), 'fdl_shop_brand_v1_fashion');
  });

  it('computes real attendance hours, actual payroll from attendance, and syncs Gmail login staff', () => {
    assert.equal(computeAttendanceHours('06:54', '14:05'), 7.2);
    assert.equal(computeAttendanceHours('22:00', '02:30'), 4.5);
    assert.equal(computeAttendanceHours('08:00', ''), 0);

    const emp = {
      id: 'EMP-1',
      name: 'Nguyễn Thảo Vy',
      payPerShift: 200000,
      otRate: 40000,
      allowance: 500000,
      bonus: 100000,
      deduction: 50000,
      loginEnabled: true,
      loginEmail: 'Vy.Sale@gmail.com',
      accessRole: 'manager',
    };
    const att = [
      { id: 'ATD-1', staffId: 'EMP-1', staffName: 'Nguyễn Thảo Vy', date: '2026-02-26', checkIn: '08:00', checkOut: '14:00', hours: 6, otHours: 0 },
      { id: 'ATD-2', staffId: 'EMP-1', staffName: 'Nguyễn Thảo Vy', date: '2026-02-27', checkIn: '08:00', checkOut: '17:00', hours: 9, otHours: 1 },
      { id: 'ATD-3', staffId: 'EMP-1', staffName: 'Nguyễn Thảo Vy', date: '2026-01-15', checkIn: '08:00', checkOut: '14:00', hours: 6, otHours: 0 },
    ];
    const pay = computeEmployeePayroll(emp, att, { 'Sáng_T2': 'Nguyễn Thảo Vy' }, '2026-02');
    assert.equal(pay.actualShifts, 2);
    assert.equal(pay.scheduledShifts, 1);
    assert.equal(pay.totalHours, 15);
    assert.equal(pay.otHours, 1);
    assert.equal(pay.basePay, 400000);
    assert.equal(pay.otPay, 40000);
    assert.equal(pay.netPay, 990000);

    const synced = syncStaffToSecurityMembers(
      [emp, { id: 'EMP-2', name: 'Kho', loginEnabled: false, loginEmail: '' }],
      []
    );
    assert.equal(synced.length, 1);
    assert.equal(synced[0].email, 'vy.sale@gmail.com');
    assert.equal(synced[0].role, 'manager');
    assert.equal(synced[0].empId, 'EMP-1');
  });

  it('enforces 4-tier staff/manager quotas, custom role permissions, and per-account device sessions', () => {
    // Free: 1 staff, 0 managers
    assert.equal(canAssignStaffLogin([], '', 'staff', PLAN_LIMITS.free).ok, true);
    assert.equal(canAssignStaffLogin([], '', 'manager', PLAN_LIMITS.free).ok, false);
    const oneStaff = [{ id: 'E1', loginEnabled: true, loginEmail: 'a@g.com', accessRole: 'staff' }];
    const freeBlocked = canAssignStaffLogin(oneStaff, '', 'staff', PLAN_LIMITS.free);
    assert.equal(freeBlocked.ok, false);
    assert.match(freeBlocked.reason, /1 Nhân viên/);

    // Go: up to 4 staff, 0 managers
    assert.equal(canAssignStaffLogin(oneStaff, '', 'staff', PLAN_LIMITS.go).ok, true);
    assert.equal(canAssignStaffLogin([], '', 'manager', PLAN_LIMITS.go).ok, false);
    const fourStaff = [
      { id: 'E1', loginEnabled: true, loginEmail: 'a@g.com', accessRole: 'staff' },
      { id: 'E2', loginEnabled: true, loginEmail: 'b@g.com', accessRole: 'staff' },
      { id: 'E3', loginEnabled: true, loginEmail: 'c@g.com', accessRole: 'staff' },
      { id: 'E4', loginEnabled: true, loginEmail: 'd@g.com', accessRole: 'staff' },
    ];
    assert.equal(canAssignStaffLogin(fourStaff, '', 'staff', PLAN_LIMITS.go).ok, false);

    // Plus: up to 14 total (4 managers + 10 staff)
    assert.equal(canAssignStaffLogin(fourStaff.slice(0, 3), '', 'manager', PLAN_LIMITS.plus).ok, true);
    const withThreeMgrs = [
      ...fourStaff.slice(0, 3),
      { id: 'M1', loginEnabled: true, loginEmail: 'm1@g.com', accessRole: 'manager' },
      { id: 'M2', loginEnabled: true, loginEmail: 'm2@g.com', accessRole: 'manager' },
      { id: 'M3', loginEnabled: true, loginEmail: 'm3@g.com', accessRole: 'manager' },
    ];
    assert.equal(canAssignStaffLogin(withThreeMgrs, '', 'manager', PLAN_LIMITS.plus).ok, true);
    const withFourMgrs = [...withThreeMgrs, { id: 'M4', loginEnabled: true, loginEmail: 'm4@g.com', accessRole: 'manager' }];
    assert.equal(canAssignStaffLogin(withFourMgrs, '', 'manager', PLAN_LIMITS.plus).ok, false);
    assert.equal(canAssignStaffLogin(withFourMgrs, '', 'staff', PLAN_LIMITS.plus).ok, true);

    // Pro: up to 38 total, 8 managers
    assert.equal(canAssignStaffLogin(withFourMgrs, '', 'manager', PLAN_LIMITS.pro).ok, true);

    // Custom role permissions & X.14 granular RBAC defaults
    assert.equal(hasPermission('owner', 'view_reports'), true);
    assert.equal(hasPermission('owner', 'manage_roles'), true);
    assert.equal(hasPermission('owner', 'view_finance_reports'), true);
    assert.equal(hasPermission('owner', 'manage_payroll'), true);
    assert.equal(hasPermission('manager', 'view_dashboard'), true);
    assert.equal(hasPermission('manager', 'view_reports'), true);
    assert.equal(hasPermission('manager', 'manage_hr'), true);
    assert.equal(hasPermission('manager', 'manage_bookings'), true);
    assert.equal(hasPermission('manager', 'view_cashbook'), false);
    assert.equal(hasPermission('manager', 'view_finance_reports'), false);
    assert.equal(hasPermission('manager', 'manage_payroll'), false);
    assert.equal(hasPermission('manager', 'view_cost'), false);
    assert.equal(hasPermission('manager', 'manage_roles'), false);
    assert.equal(hasPermission('staff', 'view_dashboard'), false);
    assert.equal(hasPermission('staff', 'view_reports'), false);
    assert.equal(hasPermission('staff', 'manage_bookings'), true);
    assert.equal(hasPermission('staff', 'manage_inventory'), false);
    assert.equal(hasPermission('staff', 'manage_inventory', { staff: { manage_inventory: true } }), true);
    assert.equal(hasPermission('kitchen', 'view_kitchen'), true);
    assert.equal(hasPermission('kitchen', 'manage_pos'), false);
    for (const mgmtKey of MANAGEMENT_PORTAL_PERMS) {
      assert.equal(hasPermission('staff', mgmtKey), false, `staff default ${mgmtKey} must be false`);
      assert.equal(hasPermission('kitchen', mgmtKey), false, `kitchen default ${mgmtKey} must be false`);
    }

    // Device sessions: per-account concurrency (staff/manager 1 device, owner 3 on Free / 4 on Paid)
    const staffSessions = [
      { deviceId: 'D1', email: 'nv@g.com', lastActiveMs: 1000, revoked: false },
      { deviceId: 'D2', email: 'nv@g.com', lastActiveMs: 2000, revoked: false },
    ];
    assert.equal(evaluateDeviceSessions(staffSessions, 'D1', 'nv@g.com', 'staff', PLAN_LIMITS.go).allowed, false);
    assert.equal(evaluateDeviceSessions(staffSessions, 'D2', 'nv@g.com', 'staff', PLAN_LIMITS.go).allowed, true);
    assert.equal(evaluateDeviceSessions(staffSessions, 'D1', 'nv@g.com', 'manager', PLAN_LIMITS.pro).allowed, false);

    const ownerFourSessions = [
      { deviceId: 'O1', email: 'chu@g.com', lastActiveMs: 1000, revoked: false },
      { deviceId: 'O2', email: 'chu@g.com', lastActiveMs: 2000, revoked: false },
      { deviceId: 'O3', email: 'chu@g.com', lastActiveMs: 3000, revoked: false },
      { deviceId: 'O4', email: 'chu@g.com', lastActiveMs: 4000, revoked: false },
    ];
    // Free allows up to 3 owner devices (O4, O3, O2 allowed; oldest O1 kicked)
    assert.equal(evaluateDeviceSessions(ownerFourSessions, 'O2', 'chu@g.com', 'owner', PLAN_LIMITS.free).allowed, true);
    assert.equal(evaluateDeviceSessions(ownerFourSessions, 'O1', 'chu@g.com', 'owner', PLAN_LIMITS.free).allowed, false);
    // Paid tiers (Go/Plus/Pro) allow up to 4 owner devices simultaneously
    assert.equal(evaluateDeviceSessions(ownerFourSessions, 'O1', 'chu@g.com', 'owner', PLAN_LIMITS.go).allowed, true);
    assert.equal(
      evaluateDeviceSessions([{ deviceId: 'O1', email: 'chu@g.com', lastActiveMs: 3000, revoked: true }], 'O1', 'chu@g.com', 'owner', PLAN_LIMITS.pro).allowed,
      false
    );
  });

  it('resolves independent per-industry tier & expiry when 1 Gmail owns multiple industries', () => {
    const multiEnt = {
      tier: 'pro',
      expiresAt: '2026-12-30T00:00:00Z',
      industries: ['retail_fnb', 'rental'],
      industryPlans: {
        retail_fnb: { tier: 'pro', billingCycle: 'yearly', expiresAt: '2027-06-01T00:00:00Z' },
        rental: { tier: 'go', billingCycle: 'monthly', expiresAt: '2026-12-20T00:00:00Z' },
      },
    };
    const now = new Date('2026-12-25T00:00:00Z').getTime();
    const fnbEnt = resolveIndustryEntitlement(multiEnt, 'retail_fnb');
    const rentalEnt = resolveIndustryEntitlement(multiEnt, 'rental');
    const fallbackEnt = resolveIndustryEntitlement(multiEnt, 'core');

    assert.equal(resolveEffectiveTier(fnbEnt, now), 'pro');
    assert.equal(fnbEnt.billingCycle, 'yearly');
    assert.equal(resolveEffectiveTier(rentalEnt, now), 'free'); // rental expired on Dec 20
    assert.equal(resolveEffectiveTier(fallbackEnt, now), 'pro');
  });

  it('supports 20+ industries with valid presets and demo datasets', () => {
    const newIds = ['cosmetics', 'pharmacy', 'electronics', 'mom_baby', 'restaurant', 'hotel_homestay', 'clinic', 'workshop', 'central_kitchen'];
    newIds.forEach((id) => {
      const preset = getIndustryPreset(id);
      assert.equal(preset.id, id);
      const ds = getDemoDataset(id);
      assert.ok(Array.isArray(ds.products) && ds.products.length > 0, `Demo products missing for ${id}`);
    });
    assert.ok(Object.keys(INDUSTRY_PRESETS).length >= 21); // core + 20 industries
  });
});

describe('setupProgress & blank workspace helpers', () => {
  it('accurately distinguishes demoData.js IDs from newly created user records', () => {
    assert.equal(isDemoRecordId('PRD-100001', 'product'), true);
    assert.equal(isDemoRecordId('MAT-100002', 'product'), true);
    assert.equal(isDemoRecordId('SEM-100001', 'product'), true);
    assert.equal(isDemoRecordId('PRD-200001', 'product'), true);
    assert.equal(isDemoRecordId('PRD-201001', 'product'), true);
    assert.equal(isDemoRecordId('MAT-209013', 'product'), true);
    assert.equal(isDemoRecordId('sp-12', 'product'), true);
    assert.equal(isDemoRecordId('PRD-482910', 'product'), false);
    assert.equal(isDemoRecordId('PRD-234567', 'product'), false);
    assert.equal(isDemoRecordId('PRD-299999', 'product'), false);
    assert.equal(isDemoRecordId('MAT-241234', 'product'), false);

    assert.equal(isDemoRecordId('POS-810701', 'order'), true);
    assert.equal(isDemoRecordId('POS-820071', 'order'), true);
    assert.equal(isDemoRecordId('POS-910001', 'order'), true);
    assert.equal(isDemoRecordId('DH-910001', 'order'), true);
    assert.equal(isDemoRecordId('POS-482910', 'order'), false);
    assert.equal(isDemoRecordId('DH-482910', 'order'), false);

    assert.equal(isDemoRecordId('EMP-100001', 'staff'), true);
    assert.equal(isDemoRecordId('EMP-200003', 'staff'), true);
    assert.equal(isDemoRecordId('EMP-512345', 'staff'), false);

    assert.equal(isDemoRecordId('TXN-200101', 'cashbook'), true);
    assert.equal(isDemoRecordId('DEB-500101', 'cashbook'), true);
    assert.equal(isDemoRecordId('SUP-700101', 'cashbook'), true);
    assert.equal(isDemoRecordId('TXN-300001', 'cashbook'), true);
    assert.equal(isDemoRecordId('DEB-510001', 'cashbook'), true);
    assert.equal(isDemoRecordId('SUP-710001', 'cashbook'), true);
    assert.equal(isDemoRecordId('TXN-610001', 'cashbook'), true);
    assert.equal(isDemoRecordId('TXN-482910', 'cashbook'), false);

    assert.equal(isDemoRecordId('ATD-600101', 'attendance'), true);
    assert.equal(isDemoRecordId('ATD-610701', 'attendance'), true);
    assert.equal(isDemoRecordId('ATD-910001', 'attendance'), true);
    assert.equal(isDemoRecordId('ATD-482910', 'attendance'), false);
    assert.equal(isDemoRecordId('', 'product'), false);
  });

  it('evaluates 5-step Store Setup without false positives from demo data', () => {
    const demoFnb = getDemoDataset('retail_fnb');
    const initial = evaluateStoreSetup({
      workspace: { shopName: 'Cửa hàng của tôi' },
      shopBrand: { name: 'Tiệm Cà Phê & Bánh Mì' },
      products: demoFnb.products,
      staffList: demoFnb.staff,
      orders: demoFnb.orders,
      securityConfig: {},
    });
    assert.equal(initial.total, 5);
    assert.equal(initial.completed, 0);
    assert.equal(initial.steps.every((s) => s.done === false), true);

    // Adding only a MAT- material should not complete first_product
    const withMaterialOnly = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Trà Mây', province: 'TP. Hồ Chí Minh', bankBin: '970422', accountNo: '0123456789' },
      products: [...demoFnb.products, { id: 'MAT-450001', name: 'Đường cát', isMaterial: true }],
      staffList: [...demoFnb.staff, { id: 'EMP-450002', name: 'Lan' }],
      orders: [...demoFnb.orders, { id: 'POS-450003', total: 45000 }],
    });
    assert.equal(withMaterialOnly.steps[0].done, true);
    assert.equal(withMaterialOnly.steps[1].done, true);
    assert.equal(withMaterialOnly.steps[2].done, false);
    assert.equal(withMaterialOnly.steps[3].done, true);
    assert.equal(withMaterialOnly.steps[4].done, true);
    assert.equal(withMaterialOnly.completed, 4);

    // Adding real sellable product + email securityConfig completes all 5
    const complete = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Trà Mây', trialSetup: { completed: true } },
      shopBrand: { name: 'Tiệm Trà Mây' },
      products: [{ id: 'PRD-450001', name: 'Trà Sữa Ô Long', price: 35000 }],
      staffList: [],
      securityConfig: { staffMembers: [{ email: 'nv@gmail.com', role: 'staff' }] },
      orders: [{ id: 'POS-450003', total: 35000 }],
    });
    // Missing bankBin/accountNo here -> 4/5; add vietqr -> 5/5
    assert.equal(complete.completed, 4);
    const full = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Trà Mây', province: 'Hà Nội', bankBin: '970422', accountNo: '999888777' },
      products: [{ id: 'PRD-450001', name: 'Trà Sữa Ô Long', price: 35000 }],
      staffList: [{ id: 'EMP-450002', name: 'Lan' }],
      orders: [{ id: 'POS-450003', total: 35000 }],
    });
    assert.equal(full.completed, 5);

    // VI.16: Keeping default shop name with phone or address completes store_info,
    // while province or trialSetup alone does NOT.
    const withPhoneOnly = evaluateStoreSetup({
      workspace: { shopName: 'Cửa hàng của tôi', phone: '0938134576' },
    });
    assert.equal(withPhoneOnly.steps[0].done, true);

    const withAddressOnly = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Cà Phê & Bánh Mì' },
      shopBrand: { name: 'Cửa hàng của tôi', address: '123 Lê Lợi' },
    });
    assert.equal(withAddressOnly.steps[0].done, true);

    const withProvinceAndTrialSetupOnly = evaluateStoreSetup({
      workspace: {
        shopName: 'Cửa hàng của tôi',
        province: 'TP. Hồ Chí Minh',
        trialSetup: { completed: true },
      },
    });
    assert.equal(withProvinceAndTrialSetupOnly.steps[0].done, false);
  });

  it('evaluates 4-step HR Setup accurately across demo and real records', () => {
    const demo = getDemoDataset('retail_fnb');
    const demoRes = evaluateHrSetup({
      staffList: demo.staff,
      rosterByWeek: { default: demo.roster },
      attendance: demo.attendance,
      cashbook: demo.cashbook,
    });
    assert.equal(demoRes.total, 4);
    assert.equal(demoRes.completed, 0);

    const realRes = evaluateHrSetup({
      staffList: [{ id: 'EMP-555001', name: 'Trần Minh' }],
      rosterByWeek: { default: demo.roster, 'week_2026-12-21': { 'Sáng_T2': 'Trần Minh' } },
      attendance: [{ id: 'ATD-555001', staffId: 'EMP-555001' }],
      cashbook: [{ id: 'TXN-555001', type: 'out', expenseGroup: 'Nhân viên', title: 'Chi lương T12' }],
    });
    assert.equal(realRes.completed, 4);
    assert.equal(realRes.steps.every((s) => s.done), true);
  });

  it('evaluates 3-step BOM Setup and requires attach_bom before test_bom_sale', () => {
    const demo = getDemoDataset('retail_fnb');
    const demoBom = evaluateBomSetup({ products: demo.products, orders: demo.orders });
    assert.equal(demoBom.total, 3);
    assert.equal(demoBom.completed, 0);

    // Real order alone without BOM product does not mark test_bom_sale complete
    const noBomOrder = evaluateBomSetup({
      products: [{ id: 'MAT-555001', name: 'Cà phê hạt', isMaterial: true }],
      orders: [{ id: 'POS-555001', items: [{ id: 'PRD-555099', qty: 1 }] }],
    });
    assert.equal(noBomOrder.steps[0].done, true);
    assert.equal(noBomOrder.steps[1].done, false);
    assert.equal(noBomOrder.steps[2].done, false);

    const fullBom = evaluateBomSetup({
      products: [
        { id: 'MAT-555001', name: 'Cà phê hạt', isMaterial: true },
        { id: 'PRD-555002', name: 'Espresso', recipe: [{ materialId: 'MAT-555001', qty: 0.02 }] },
      ],
      orders: [{ id: 'POS-555001', items: [{ id: 'PRD-555002', qty: 1 }] }],
    });
    assert.equal(fullBom.completed, 3);
  });

  it('evaluates 3-step COD Setup accurately for ecom/shipping workflows', () => {
    const demoEcom = getDemoDataset('ecom');
    const demoCod = evaluateCodSetup({
      workspace: {},
      catalogs: {},
      orders: demoEcom.orders,
      cashbook: demoEcom.cashbook,
    });
    assert.equal(demoCod.total, 3);
    assert.equal(demoCod.completed, 0);

    const partialCod = evaluateCodSetup({
      workspace: { onboardingChannels: ['Shopee', 'TikTok Shop'] },
      catalogs: {},
      orders: [{ id: 'DH-555001', channel: 'Shopee', trackingCode: 'SPX12345', paymentMethod: 'cod', codStatus: 'pending' }],
      cashbook: [],
    });
    assert.equal(partialCod.completed, 2);
    assert.equal(partialCod.steps[2].done, false);

    const fullCod = evaluateCodSetup({
      workspace: {},
      catalogs: { salesChannels: ['Shopee'] },
      orders: [{ id: 'DH-555001', channel: 'Shopee', trackingCode: 'SPX12345', paymentMethod: 'cod', codStatus: 'received' }],
      cashbook: [],
    });
    assert.equal(fullCod.completed, 3);
  });

  it('builds a clean blank workspace state with preserved onboarding metadata', () => {
    const blank = buildBlankWorkspaceState({
      shopName: 'Xưởng Bánh Hoa Cúc',
      industryId: 'ecom',
      salutation: 'Chị',
      province: 'Đà Nẵng',
      channels: ['Shopee', 'TikTok Shop'],
    });
    assert.equal(blank.demoCleared, true);
    assert.deepEqual(blank.products, []);
    assert.deepEqual(blank.orders, []);
    assert.deepEqual(blank.cashbook, []);
    assert.deepEqual(blank.shifts, []);
    assert.deepEqual(blank.stockIns, []);
    assert.deepEqual(blank.partners, []);
    assert.deepEqual(blank.staffList, []);
    assert.deepEqual(blank.rosterByWeek, {});
    assert.deepEqual(blank.attendance, []);
    assert.deepEqual(blank.recurringExpenses, []);
    assert.equal(blank.workspacePatch.demoCleared, true);
    assert.equal(blank.workspacePatch.shopName, 'Xưởng Bánh Hoa Cúc');
    assert.equal(blank.workspacePatch.name, 'Xưởng Bánh Hoa Cúc');
    assert.equal(blank.workspacePatch.industry, 'ecom');
    assert.equal(blank.workspacePatch.province, 'Đà Nẵng');
    assert.equal(blank.workspacePatch.salutation, 'Chị');
    assert.deepEqual(blank.workspacePatch.onboardingChannels, ['Shopee', 'TikTok Shop']);
    assert.equal(blank.workspacePatch.onboardingCompleted, true);

    const fallback = buildBlankWorkspaceState();
    assert.equal(fallback.workspacePatch.shopName, 'Cửa hàng của tôi');
    assert.equal(fallback.workspacePatch.industry, 'retail_fnb');
  });
});

describe('Phase 3 foundation helpers (PnL flag, multi-type payroll, stock-in totals, VN provinces)', () => {
  it('excludes cashbook entries with includeInPnl: false while keeping undefined and true', () => {
    const res = summarizePeriodFinancials({
      orders: [{ id: 'POS-1', total: 100000, dateStr: '20/12/2026', paymentMethod: 'cash' }],
      cashbook: [
        { id: 'TXN-1', type: 'in', amount: 50000, dateStr: '20/12/2026' }, // legacy undefined -> included
        { id: 'TXN-2', type: 'in', amount: 30000, dateStr: '20/12/2026', includeInPnl: true }, // included
        { id: 'TXN-3', type: 'in', amount: 200000, dateStr: '20/12/2026', includeInPnl: false }, // excluded (e.g. capital injection)
        { id: 'TXN-4', type: 'out', amount: 20000, dateStr: '20/12/2026' }, // legacy undefined -> included
        { id: 'TXN-5', type: 'out', amount: 15000, dateStr: '20/12/2026', includeInPnl: true }, // included
        { id: 'TXN-6', type: 'out', amount: 500000, dateStr: '20/12/2026', includeInPnl: false }, // excluded (e.g. owner withdrawal)
      ],
      products: [],
      period: 'all',
    });

    assert.equal(res.extraIn, 80000);
    assert.equal(res.extraInCount, 2);
    assert.equal(res.totalOut, 35000);
    assert.equal(res.outCount, 2);
    assert.equal(res.totalIn, 180000);
    assert.equal(res.netCashflow, 145000);
  });

  it('computes payroll across shift, hourly, monthly salary types and order commission', () => {
    const att = [
      { id: 'ATD-1', staffId: 'EMP-1', staffName: 'Trần An', date: '2026-12-05', hours: 8, otHours: 1 },
      { id: 'ATD-2', staffId: 'EMP-1', staffName: 'Trần An', date: '2026-12-06', hours: 6.5, otHours: 0 },
    ];
    const orders = [
      { id: 'POS-1', staffId: 'EMP-1', total: 1000000, date: '2026-12-05' },
      { id: 'POS-2', cashierName: 'Trần An', total: 500000, date: '2026-12-06' },
      { id: 'POS-3', staffId: 'EMP-1', total: 300000, date: '2026-12-07', status: 'refunded' }, // excluded
      { id: 'POS-4', staffId: 'EMP-1', total: 400000, date: '2026-11-15' }, // wrong month
    ];

    // Shift-based (default when salaryType omitted)
    const shiftPay = computeEmployeePayroll(
      { id: 'EMP-1', name: 'Trần An', payPerShift: 250000, otRate: 50000, commissionRate: 2 },
      att,
      {},
      '2026-12',
      orders
    );
    assert.equal(shiftPay.salaryType, 'shift');
    assert.equal(shiftPay.basePay, 500000);
    assert.equal(shiftPay.otPay, 50000);
    assert.equal(shiftPay.attributedSales, 1500000);
    assert.equal(shiftPay.commissionPay, 30000);
    assert.equal(shiftPay.netPay, 580000);

    // Hourly-based
    const hourlyPay = computeEmployeePayroll(
      { id: 'EMP-1', name: 'Trần An', salaryType: 'hourly', hourlyRate: 40000, otRate: 60000, commissionRate: 5 },
      att,
      {},
      '2026-12',
      orders
    );
    assert.equal(hourlyPay.salaryType, 'hourly');
    assert.equal(hourlyPay.totalHours, 14.5);
    assert.equal(hourlyPay.basePay, 580000);
    assert.equal(hourlyPay.commissionPay, 75000);
    assert.equal(hourlyPay.netPay, 715000);

    // Monthly-based with fallback salesVolume when no orders matched
    const monthlyPay = computeEmployeePayroll(
      { id: 'EMP-2', name: 'Lê Bình', salaryType: 'monthly', monthlySalary: 8000000, allowance: 500000, commissionRate: 1, salesVolume: 10000000 },
      [],
      {},
      '2026-12',
      orders
    );
    assert.equal(monthlyPay.salaryType, 'monthly');
    assert.equal(monthlyPay.basePay, 8000000);
    assert.equal(monthlyPay.attributedSales, 10000000);
    assert.equal(monthlyPay.commissionPay, 100000);
    assert.equal(monthlyPay.netPay, 8600000);
  });

  it('computes stock-in totals across cash, full debt, and partial payment', () => {
    const cash = computeStockInTotals({ qty: 10, unitCost: 50000, discount: 20000, importFee: 30000, payMode: 'cash' });
    assert.deepEqual(cash, {
      grossAmount: 500000,
      discount: 20000,
      importFee: 30000,
      netPayable: 510000,
      paidAmount: 510000,
      debtAmount: 0,
    });

    const fullDebt = computeStockInTotals({ qty: 10, unitCost: 50000, discount: 20000, importFee: 30000, payMode: 'debt' });
    assert.deepEqual(fullDebt, {
      grossAmount: 500000,
      discount: 20000,
      importFee: 30000,
      netPayable: 510000,
      paidAmount: 0,
      debtAmount: 510000,
    });

    const partial = computeStockInTotals({ qty: 10, unitCost: 50000, discount: 20000, importFee: 30000, paidAmount: 200000, payMode: 'debt' });
    assert.deepEqual(partial, {
      grossAmount: 500000,
      discount: 20000,
      importFee: 30000,
      netPayable: 510000,
      paidAmount: 200000,
      debtAmount: 310000,
    });
  });

  it('exports all 34 unique official 2-tier Vietnamese provinces and municipalities', () => {
    assert.equal(VN_PROVINCES.length, 34);
    assert.equal(new Set(VN_PROVINCES).size, 34);
    assert.ok(VN_PROVINCES.includes('TP. Hồ Chí Minh'));
    assert.ok(VN_PROVINCES.includes('Hà Nội'));
    assert.ok(VN_PROVINCES.includes('Đà Nẵng'));
    assert.ok(VN_PROVINCES.includes('Hải Phòng'));
    assert.ok(VN_PROVINCES.includes('Cần Thơ'));
    assert.ok(VN_PROVINCES.includes('Huế'));
  });
});

describe('Phase 4 trial wizard slug & blank store helpers', () => {
  it('slugifies Vietnamese shop names with đ/Đ, accents, special chars, and empty fallback', () => {
    assert.equal(slugifyShopName('Tiệm Cà Phê Đá'), 'tiem-ca-phe-da');
    assert.equal(slugifyShopName('ĐỒ GỖ MỸ NGHỆ & NỘI THẤT 24/7'), 'do-go-my-nghe-noi-that-24-7');
    assert.equal(slugifyShopName('   Shop   Hoa   Tươi -- Q.1!   '), 'shop-hoa-tuoi-q-1');
    assert.equal(slugifyShopName('Đà Nẵng Coffee & Bakery'), 'da-nang-coffee-bakery');
    assert.equal(slugifyShopName(''), 'cua-hang-cua-toi');
    assert.equal(slugifyShopName('   --- !!! ---  '), 'cua-hang-cua-toi');
    assert.equal(slugifyShopName(null), 'cua-hang-cua-toi');
  });

  it('initializes blank workspace metadata and empty collections cleanly via buildBlankWorkspaceState', () => {
    const shopName = 'Tiệm Bánh Mì Phố Cổ';
    const blank = buildBlankWorkspaceState({
      shopName,
      industryId: 'retail_fnb',
      salutation: 'Anh',
      province: 'Hà Nội',
      channels: ['Tại quầy (POS)', 'ShopeeFood'],
    });
    assert.equal(slugifyShopName(blank.workspacePatch.shopName), 'tiem-banh-mi-pho-co');
    assert.equal(blank.demoCleared, true);
    assert.equal(blank.products.length, 0);
    assert.equal(blank.orders.length, 0);
    assert.equal(blank.cashbook.length, 0);
    assert.equal(blank.shifts.length, 0);
    assert.equal(blank.stockIns.length, 0);
    assert.equal(blank.partners.length, 0);
    assert.equal(blank.staffList.length, 0);
    assert.deepEqual(blank.rosterByWeek, {});
    assert.equal(blank.attendance.length, 0);
    assert.equal(blank.recurringExpenses.length, 0);
    assert.equal(blank.workspacePatch.onboardingCompleted, true);
    assert.equal(blank.workspacePatch.salutation, 'Anh');
    assert.equal(blank.workspacePatch.province, 'Hà Nội');
    assert.deepEqual(blank.workspacePatch.onboardingChannels, ['Tại quầy (POS)', 'ShopeeFood']);

    const storeProgress = evaluateStoreSetup({
      workspace: blank.workspacePatch,
      shopBrand: { name: blank.workspacePatch.shopName, province: blank.workspacePatch.province },
      products: blank.products,
      staffList: blank.staffList,
      orders: blank.orders,
    });
    assert.equal(storeProgress.completed, 1);
    assert.equal(storeProgress.steps[0].done, true);
    assert.equal(storeProgress.steps.slice(1).every((s) => s.done === false), true);
  });
});

describe('formatUserIdentity helper', () => {
  it('strips @phone.filedilam.vn case-insensitively and preserves real emails/text', () => {
    assert.equal(formatUserIdentity('0938134576@phone.filedilam.vn'), '0938134576');
    assert.equal(formatUserIdentity('0938134576@PHONE.FILEDILAM.VN'), '0938134576');
    assert.equal(formatUserIdentity('  +84938134576@Phone.FileDiLam.Vn  '), '+84938134576');
    assert.equal(formatUserIdentity('ten@gmail.com'), 'ten@gmail.com');
    assert.equal(formatUserIdentity('  Owner.Shop@Gmail.Com  '), 'Owner.Shop@Gmail.Com');
    assert.equal(formatUserIdentity('0938134576'), '0938134576');
    assert.equal(formatUserIdentity('Chủ cửa hàng'), 'Chủ cửa hàng');
    assert.equal(formatUserIdentity(''), '');
    assert.equal(formatUserIdentity('   '), '');
    assert.equal(formatUserIdentity(null), '');
    assert.equal(formatUserIdentity(undefined), '');
    assert.equal(formatUserIdentity('@phone.filedilam.vn'), '');
  });
});

describe('Vietnamese tier display names, grandfathering & add-on quotas', () => {
  it('maps internal tier keys to 100% Vietnamese display names', () => {
    assert.equal(getTierDisplayName('free'), 'Miễn phí');
    assert.equal(getTierDisplayName('go'), 'Cơ bản');
    assert.equal(getTierDisplayName('plus'), 'Nâng cao');
    assert.equal(getTierDisplayName('starter'), 'Nâng cao');
    assert.equal(getTierDisplayName('pro'), 'Chuyên nghiệp');
    assert.equal(getTierDisplayName('lifetime_plus'), 'Nâng cao Trọn đời');
    assert.equal(getTierDisplayName('lifetime_pro'), 'Chuyên nghiệp Trọn đời');
    assert.equal(getTierDisplayName('lifetime'), 'Chuyên nghiệp Trọn đời');
    assert.equal(getTierDisplayName('PRO'), 'Chuyên nghiệp');
    assert.equal(getTierDisplayName(''), 'Miễn phí');
  });

  it('honors grandfathering lockedLimits with upward Math.max and unlimited -1 merge', () => {
    const grandfatheredEnt = {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: {
        maxProducts: 2500,
        monthlyOrders: 9500,
        weeklyOrders: 700, // older lower limit -> stays/merges with -1 unlimited
        maxStaff: 5, // older lower limit -> automatically upgraded to 10
        maxManagers: 1, // older lower limit -> automatically upgraded to 2
        maxBranches: 2, // higher grandfathered limit -> kept as 2
        maxDevices: 6, // older lower limit -> automatically upgraded to 14
        monthlyProActions: 250, // higher grandfathered limit -> kept as 250
      },
    };
    const limits = getEffectiveLimits('plus', false, grandfatheredEnt);
    assert.equal(limits.maxProducts, 2500);
    assert.equal(limits.monthlyOrders, 9500);
    assert.equal(limits.weeklyOrders, -1);
    assert.equal(limits.maxStaff, 14);
    assert.equal(limits.maxManagers, 4);
    assert.equal(limits.maxBranches, 2);
    assert.equal(limits.maxDevices, 18);
    assert.equal(limits.monthlyProActions, 250);

    // Pro grandfathered subscriber with stale finite limits upgrades to -1 unlimited & 38 staff
    const proGrandfathered = getEffectiveLimits('pro', false, {
      tier: 'pro',
      grandfathering: true,
      lockedLimits: {
        maxProducts: 5000,
        monthlyOrders: 10000,
        weeklyOrders: 2800,
        maxStaff: 20,
        maxManagers: 5,
        maxBranches: 5,
        maxDevices: 12,
      },
    });
    assert.equal(proGrandfathered.maxStaff, 38);
    assert.equal(proGrandfathered.maxManagers, 8);
    assert.equal(proGrandfathered.weeklyOrders, -1);
    assert.equal(proGrandfathered.maxDevices, -1);
    assert.equal(proGrandfathered.maxBranches, 5); // grandfathered 5 branches preserved

    // Without grandfathering flag, lockedLimits is ignored and standard PLAN_LIMITS apply
    const nonGrandfathered = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: false,
      lockedLimits: { maxProducts: 9999 },
    });
    assert.equal(nonGrandfathered.maxProducts, PLAN_LIMITS.plus.maxProducts);
  });

  it('accumulates extraBranches, extraManagers and extraStaff add-ons into effective limits and canAssignStaffLogin', () => {
    const entWithAddons = {
      tier: 'go',
      extraBranches: 2,
      extraStaff: 3,
    };
    const goWithAddons = getEffectiveLimits('go', false, entWithAddons);
    assert.equal(goWithAddons.maxBranches, 3); // 1 base + 2 extraBranches
    assert.equal(goWithAddons.maxStaff, 7); // 4 base + 3 extraStaff
    assert.equal(goWithAddons.maxManagers, 0); // Go base still 0 managers

    const goWithManagerAddon = getEffectiveLimits('go', false, {
      tier: 'go',
      extraManagers: 2,
      extraStaff: 1,
    });
    assert.equal(goWithManagerAddon.maxManagers, 2);
    assert.equal(goWithManagerAddon.maxStaff, 7); // 4 base + 1 extraStaff + 2 extraManagers

    const sevenStaff = [
      { id: 'E1', loginEnabled: true, loginEmail: 'a@g.com', accessRole: 'staff' },
      { id: 'E2', loginEnabled: true, loginEmail: 'b@g.com', accessRole: 'staff' },
      { id: 'E3', loginEnabled: true, loginPhone: '0901112223', accessRole: 'staff' },
      { id: 'E4', loginEnabled: true, authUid: 'uid-4', accessRole: 'staff' },
      { id: 'E5', loginEnabled: true, loginEmail: 'e5@g.com', accessRole: 'staff' },
      { id: 'E6', loginEnabled: true, loginEmail: 'e6@g.com', accessRole: 'staff' },
      { id: 'E7', loginEnabled: true, loginEmail: 'e7@g.com', accessRole: 'staff' },
    ];
    assert.equal(canAssignStaffLogin(sevenStaff.slice(0, 6), '', 'staff', goWithAddons).ok, true);
    assert.equal(canAssignStaffLogin(sevenStaff, '', 'staff', goWithAddons).ok, false);
    assert.equal(canAssignStaffLogin(sevenStaff.slice(0, 6), '', 'manager', goWithAddons).ok, false);
    assert.equal(canAssignStaffLogin(sevenStaff.slice(0, 6), '', 'manager', goWithManagerAddon).ok, true);

    // Unlimited (-1) values are never turned into positive finite numbers by add-ons
    const unlimitedBase = applyAddonsToLimits({ maxBranches: -1, maxStaff: -1, maxManagers: -1 }, { extraBranches: 2, extraManagers: 1, extraStaff: 5 });
    assert.equal(unlimitedBase.maxBranches, -1);
    assert.equal(unlimitedBase.maxManagers, -1);
    assert.equal(unlimitedBase.maxStaff, -1);
    assert.equal(canAssignStaffLogin(sevenStaff, '', 'manager', unlimitedBase).ok, true);
  });

  it('handles identity domain spoofing, unknown tiers, and expired grandfathering safely', () => {
    assert.equal(formatUserIdentity('my.phone@gmail.com'), 'my.phone@gmail.com');
    assert.equal(formatUserIdentity('user@phone.filedilam.vn.evil.com'), 'user@phone.filedilam.vn.evil.com');
    assert.equal(formatUserIdentity('0938134576@PHONE.FILEDILAM.VN   '), '0938134576');
    assert.equal(getTierDisplayName('unknown_legacy_tier'), 'Miễn phí');
    assert.equal(getTierDisplayName(null), 'Miễn phí');

    // Grandfathering + add-ons combined with finite and -1 unlimited ceilings
    const gfCombo = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: { maxStaff: 7, maxBranches: 2, maxProducts: 2800 },
      extraBranches: 2,
      extraStaff: 3,
    });
    assert.equal(gfCombo.maxBranches, 4);
    assert.equal(gfCombo.maxStaff, 17); // max(14, 7) + 3 extraStaff
    assert.equal(gfCombo.maxProducts, 2800);

    const gfUnlim = getEffectiveLimits('pro', false, {
      tier: 'pro',
      grandfathering: true,
      lockedLimits: { maxStaff: -1, maxBranches: -1 },
      extraBranches: 4,
      extraStaff: 6,
    });
    assert.equal(gfUnlim.maxBranches, -1);
    assert.equal(gfUnlim.maxStaff, -1);

    // Regression: expired Pro entitlement resolves to 'free' and MUST NOT keep Pro lockedLimits
    const expiredProEnt = {
      tier: 'pro',
      expiresAt: '2025-01-01T00:00:00Z',
      grandfathering: true,
      lockedLimits: { ...PLAN_LIMITS.pro },
    };
    const resolvedTier = resolveEffectiveTier(expiredProEnt, new Date('2026-12-26T00:00:00Z').getTime());
    assert.equal(resolvedTier, 'free');
    const freeLimits = getEffectiveLimits(resolvedTier, false, expiredProEnt);
    assert.equal(freeLimits.maxProducts, PLAN_LIMITS.free.maxProducts);
    assert.equal(freeLimits.monthlyOrders, PLAN_LIMITS.free.monthlyOrders);
    assert.equal(freeLimits.maxStaff, PLAN_LIMITS.free.maxStaff);
  });
});

describe('M1 helpers: normalizeVietQrName, buildVietQrUrl, loadPromotions & theme CSS vars', () => {
  it('normalizes Vietnamese account names to uppercase ASCII without accents', () => {
    assert.equal(normalizeVietQrName('hUYNH kIEN cẢM'), 'HUYNH KIEN CAM');
    assert.equal(normalizeVietQrName('Đặng Thị Phương Thảo'), 'DANG THI PHUONG THAO');
    assert.equal(normalizeVietQrName('đinh   văn   a!!'), 'DINH VAN A');
    assert.equal(normalizeVietQrName('  Nguyễn Văn B  '), 'NGUYEN VAN B');
    assert.equal(normalizeVietQrName('huynh kien ', { trim: false }), 'HUYNH KIEN ');
    assert.equal(normalizeVietQrName('huynh   kien   ', { trim: false }), 'HUYNH KIEN ');
    assert.equal(normalizeVietQrName(''), '');
    assert.equal(normalizeVietQrName(null), '');
  });

  it('normalizes accountName inside buildVietQrUrl', () => {
    const url = buildVietQrUrl({
      bankBin: '970422',
      accountNo: '0123456789',
      accountName: 'Huỳnh Kiến Cảm',
      amount: 120000,
      addInfo: 'TT POS-123456',
    });
    assert.ok(url.includes('accountName=HUYNH+KIEN+CAM'));
  });

  it('returns empty array from loadPromotions when workspace.promotions is explicitly []', () => {
    const res = loadPromotions('ws_empty_promo', { promotions: [] });
    assert.deepEqual(res, []);

    const custom = [{ id: 'PRM-999999', label: 'VIP (-5%)', type: 'percent', val: 5, active: true }];
    assert.deepEqual(loadPromotions('ws_custom_promo', { promotions: custom }), custom);
  });

  it('builds dynamic CSS vars and darkens hex colors safely', () => {
    assert.equal(darkenHex('#059669', 0.15), '#048059');
    assert.equal(darkenHex('#abc', 0.2), '#8896a3');
    assert.equal(darkenHex('invalid', 0.15), '#1e293b');

    const vars = buildThemeCssVars('indigo', 'rose');
    assert.equal(vars['--fdl-primary'], '#4f46e5');
    assert.equal(vars['--fdl-primary-hover'], darkenHex('#4f46e5', 0.15));
    assert.equal(vars['--fdl-secondary'], '#e11d48');
    assert.ok(vars['--fdl-primary-soft']);
    assert.ok(vars['--fdl-primary-border']);
    assert.ok(vars['--fdl-primary-text']);
    assert.ok(vars['--fdl-secondary-soft']);
    assert.ok(vars['--fdl-secondary-text']);
  });
});

describe('Milestone 1 Foundation: vnNumberWords, vnAddressData, date lock & shopTheme/security defaults', () => {
  it('converts amounts to grammatically accurate Vietnamese words', () => {
    assert.equal(numberToVietnameseWords(0), 'Không đồng');
    assert.equal(numberToVietnameseWords(1), 'Một đồng');
    assert.equal(numberToVietnameseWords(5), 'Năm đồng');
    assert.equal(numberToVietnameseWords(10), 'Mười đồng');
    assert.equal(numberToVietnameseWords(11), 'Mười một đồng');
    assert.equal(numberToVietnameseWords(14), 'Mười bốn đồng');
    assert.equal(numberToVietnameseWords(15), 'Mười lăm đồng');
    assert.equal(numberToVietnameseWords(20), 'Hai mươi đồng');
    assert.equal(numberToVietnameseWords(21), 'Hai mươi mốt đồng');
    assert.equal(numberToVietnameseWords(25), 'Hai mươi lăm đồng');
    assert.equal(numberToVietnameseWords(100), 'Một trăm đồng');
    assert.equal(numberToVietnameseWords(101), 'Một trăm linh một đồng');
    assert.equal(numberToVietnameseWords(105), 'Một trăm linh năm đồng');
    assert.equal(numberToVietnameseWords(115), 'Một trăm mười lăm đồng');
    assert.equal(numberToVietnameseWords(121), 'Một trăm hai mươi mốt đồng');
    assert.equal(numberToVietnameseWords(125), 'Một trăm hai mươi lăm đồng');
    assert.equal(numberToVietnameseWords(1000), 'Một nghìn đồng');
    assert.equal(numberToVietnameseWords(1005), 'Một nghìn không trăm linh năm đồng');
    assert.equal(numberToVietnameseWords(1050), 'Một nghìn không trăm năm mươi đồng');
    assert.equal(numberToVietnameseWords(1500), 'Một nghìn năm trăm đồng');
    assert.equal(numberToVietnameseWords(1000000), 'Một triệu đồng');
    assert.equal(numberToVietnameseWords(1000001), 'Một triệu không trăm linh một đồng');
    assert.equal(numberToVietnameseWords(2050000), 'Hai triệu không trăm năm mươi nghìn đồng');
    assert.equal(numberToVietnameseWords(1000000000), 'Một tỷ đồng');
    assert.equal(numberToVietnameseWords(1000000000000), 'Một nghìn tỷ đồng');
    assert.equal(numberToVietnameseWords(-125000), 'Âm một trăm hai mươi lăm nghìn đồng');
  });

  it('provides complete offline 2-level Vietnam address dataset with 34 provinces & 3,321 wards', () => {
    const provinces = getProvincesLevel2();
    assert.equal(VN_ADMIN_LEVEL2.length, 34);
    assert.equal(provinces.length, 34);
    const totalWards = VN_ADMIN_LEVEL2.reduce((sum, p) => sum + (p.wards?.length || 0), 0);
    assert.equal(totalWards, 3321);
    VN_PROVINCES.forEach((p) => {
      assert.ok(provinces.includes(p), `Missing province in level 2 dataset: ${p}`);
      assert.ok(getWardsByProvince(p).length >= 5, `Expected wards for ${p}`);
    });

    assert.ok(getWardsByProvince('TP. Hà Nội').includes('Phường Hoàn Kiếm'));
    assert.ok(getWardsByProvince('Hồ Chí Minh').includes('Phường Sài Gòn'));
    assert.ok(getWardsByProvince('TP. Hồ Chí Minh').includes('Phường An Đông'));
    assert.ok(getWardsByProvince('Bình Dương').length > 0, 'Old province Bình Dương must map to TP. Hồ Chí Minh');
    assert.ok(getWardsByProvince('Thừa Thiên Huế').length > 0, 'Old province Thừa Thiên Huế must map to Huế');
    assert.deepEqual(getWardsByProvince('Không tồn tại'), []);

    const hcmSearch = searchWards('TP. Hồ Chí Minh', 'an dong');
    assert.ok(hcmSearch.includes('Phường An Đông'));
    const hnSearch = searchWards('Hà Nội', 'hoan kiem');
    assert.ok(hnSearch.includes('Phường Hoàn Kiếm'));
    assert.equal(searchWards('Đà Nẵng', '').length, getWardsByProvince('Đà Nẵng').length);
  });

  it('normalizes dd/mm/yyyy, YYYY-MM-DD, ISO, Date and Firestore Timestamps and enforces lockBeforeDate', () => {
    assert.equal(normalizeDateToYmd('25/12/2026'), '2026-12-25');
    assert.equal(normalizeDateToYmd('5/1/2026'), '2026-01-05');
    assert.equal(normalizeDateToYmd('25/12/2026 14:30:00'), '2026-12-25');
    assert.equal(normalizeDateToYmd('2026-12-25'), '2026-12-25');
    assert.equal(normalizeDateToYmd('2026-12-25T10:15:30.000Z'), '2026-12-25');
    assert.equal(normalizeDateToYmd(new Date(2026, 11, 25)), '2026-12-25');
    assert.equal(
      normalizeDateToYmd({ seconds: Math.floor(new Date(2026, 11, 20, 12, 0, 0).getTime() / 1000) }),
      '2026-12-20'
    );
    assert.equal(normalizeDateToYmd({ toDate: () => new Date(2026, 11, 21) }), '2026-12-21');
    assert.equal(normalizeDateToYmd('31/02/2026'), '');
    assert.equal(normalizeDateToYmd(''), '');
    assert.equal(normalizeDateToYmd(null), '');

    const cfgDisabled = { lockBeforeEnabled: false, lockBeforeDate: '2026-12-20' };
    assert.equal(isDateLocked('19/12/2026', cfgDisabled), false);

    const cfgEnabled = { lockBeforeEnabled: true, lockBeforeDate: '2026-12-20' };
    assert.equal(isDateLocked('19/12/2026', cfgEnabled), true);
    assert.equal(isDateLocked('2026-12-19T23:59:00Z', cfgEnabled), true);
    assert.equal(isDateLocked({ toDate: () => new Date(2026, 11, 15) }, cfgEnabled), true);
    assert.equal(isDateLocked('20/12/2026', cfgEnabled), false);
    assert.equal(isDateLocked('21/12/2026', cfgEnabled), false);
    assert.equal(isDateLocked('', cfgEnabled), false);
  });

  it('persists new shopTheme fields (province, ward, receiptWifi) and securityConfig flags', () => {
    const prevStorage = globalThis.localStorage;
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    try {
      const defaults = loadShopBrand('ws_m1_test');
      assert.equal(defaults.province, '');
      assert.equal(defaults.ward, '');
      assert.equal(defaults.receiptWifi, '');

      saveShopBrand(
        {
          shopName: 'Tiệm Trà M1',
          province: 'TP. Hồ Chí Minh',
          ward: 'Phường Bến Nghé',
          receiptWifi: 'TraM1_5G / 88888888',
        },
        'ws_m1_test'
      );
      const loaded = loadShopBrand('ws_m1_test');
      assert.equal(loaded.shopName, 'Tiệm Trà M1');
      assert.equal(loaded.province, 'TP. Hồ Chí Minh');
      assert.equal(loaded.ward, 'Phường Bến Nghé');
      assert.equal(loaded.receiptWifi, 'TraM1_5G / 88888888');

      const secDefaults = loadSecurityConfig('ws_m1_test', 'owner@gmail.com');
      assert.equal(secDefaults.lockBeforeEnabled, false);
      assert.equal(secDefaults.lockBeforeDate, '');
      assert.equal(secDefaults.requirePwdOnExcelExport, false);
      assert.equal(secDefaults.requirePwdOnPosToAdmin, false);

      saveSecurityConfig('ws_m1_test', {
        ...secDefaults,
        lockBeforeEnabled: true,
        lockBeforeDate: '20/12/2026',
        requirePwdOnExcelExport: true,
        requirePwdOnPosToAdmin: true,
      });
      const secLoaded = loadSecurityConfig('ws_m1_test');
      assert.equal(secLoaded.lockBeforeEnabled, true);
      assert.equal(secLoaded.lockBeforeDate, '2026-12-20');
      assert.equal(secLoaded.requirePwdOnExcelExport, true);
      assert.equal(secLoaded.requirePwdOnPosToAdmin, true);
    } finally {
      if (prevStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = prevStorage;
    }
  });

  it('locks down boundary edge cases for vnNumberWords, vnAddressData, and auditLog date locks', () => {
    // vnNumberWords: 1050000, floats/rounding, huge numbers, invalid/empty/string inputs
    assert.equal(numberToVietnameseWords(1050000), 'Một triệu không trăm năm mươi nghìn đồng');
    assert.equal(numberToVietnameseWords(1000000005), 'Một tỷ không trăm linh năm đồng');
    assert.equal(numberToVietnameseWords(0.4), 'Không đồng');
    assert.equal(numberToVietnameseWords(0.5), 'Một đồng');
    assert.equal(numberToVietnameseWords(-0.4), 'Không đồng');
    assert.equal(numberToVietnameseWords(1234.56), 'Một nghìn hai trăm ba mươi lăm đồng');
    assert.equal(numberToVietnameseWords(999.9), 'Một nghìn đồng');
    assert.equal(
      numberToVietnameseWords(Number.MAX_SAFE_INTEGER),
      'Chín triệu không trăm linh bảy nghìn một trăm chín mươi chín tỷ hai trăm năm mươi bốn triệu bảy trăm bốn mươi nghìn chín trăm chín mươi mốt đồng'
    );
    assert.equal(numberToVietnameseWords(NaN), 'Không đồng');
    assert.equal(numberToVietnameseWords(Infinity), 'Không đồng');
    assert.equal(numberToVietnameseWords(-Infinity), 'Không đồng');
    assert.equal(numberToVietnameseWords(''), 'Không đồng');
    assert.equal(numberToVietnameseWords('   '), 'Không đồng');
    assert.equal(numberToVietnameseWords('1050000'), 'Một triệu không trăm năm mươi nghìn đồng');
    assert.equal(numberToVietnameseWords('1,050,000'), 'Không đồng');
    assert.equal(numberToVietnameseWords('abc'), 'Không đồng');
    assert.equal(numberToVietnameseWords(null), 'Không đồng');
    assert.equal(numberToVietnameseWords(undefined), 'Không đồng');

    // vnAddressData: non-empty unique wards for all 63 provinces, mutation isolation, unknown province
    for (const p of getProvincesLevel2()) {
      const wards = getWardsByProvince(p);
      assert.ok(wards.length > 0, `Expected non-empty wards for ${p}`);
      assert.ok(wards.every((w) => typeof w === 'string' && w.trim().length > 0), `Expected non-blank ward names for ${p}`);
      assert.equal(new Set(wards).size, wards.length, `Expected unique ward names for ${p}`);
    }
    const copy = getWardsByProvince('TP. Hồ Chí Minh');
    const origLen = copy.length;
    copy.push('Phường Giả');
    assert.equal(getWardsByProvince('TP. Hồ Chí Minh').length, origLen);
    assert.deepEqual(searchWards('Không tồn tại', 'ben'), []);
    assert.ok(searchWards('TP. Hà Nội', 'dong anh').includes('Xã Đông Anh'));
    assert.ok(searchWards('Đắk Lắk', 'buon ma thuot').includes('Phường Buôn Ma Thuột'));

    // auditLog: leap-year & invalid calendar dates, Timestamp variants, exact lock boundary
    assert.equal(normalizeDateToYmd('29/02/2024'), '2024-02-29');
    assert.equal(normalizeDateToYmd('29/02/2026'), '');
    assert.equal(normalizeDateToYmd('99/99/2026'), '');
    assert.equal(normalizeDateToYmd('00/01/2026'), '');
    assert.equal(normalizeDateToYmd('31/04/2026'), '');
    assert.equal(normalizeDateToYmd('2026-02-31'), '');
    assert.equal(normalizeDateToYmd('2026-99-99'), '');
    assert.equal(normalizeDateToYmd(new Date('invalid')), '');
    assert.equal(normalizeDateToYmd({ seconds: NaN }), '');
    assert.equal(normalizeDateToYmd({ toDate: () => new Date('invalid') }), '');
    assert.equal(
      normalizeDateToYmd({ _seconds: Math.floor(new Date(2026, 11, 20, 12, 0, 0).getTime() / 1000) }),
      '2026-12-20'
    );

    const lockCfg = { lockBeforeEnabled: true, lockBeforeDate: '2026-12-20' };
    assert.equal(isDateLocked('2026-12-20', lockCfg), false);
    assert.equal(isDateLocked('2026-12-20T00:00:00Z', lockCfg), false);
    assert.equal(isDateLocked(new Date(2026, 11, 20), lockCfg), false);
    assert.equal(isDateLocked({ toDate: () => new Date(2026, 11, 20) }, lockCfg), false);
    assert.equal(isDateLocked('31/02/2026', lockCfg), false);
    assert.equal(isDateLocked('19/12/2026', { lockBeforeEnabled: true, lockBeforeDate: '20/12/2026' }), true);

    // Gate 2 regression: slash YYYY/MM/DD calendar validation, dd/mm/yyyyT... boundary, and same-ms LOG-XXXXXX uniqueness
    assert.equal(normalizeDateToYmd('2026/02/31'), '');
    assert.equal(normalizeDateToYmd('2026/12/25'), '2026-12-25');
    assert.equal(normalizeDateToYmd('25/12/2026T23:59:59'), '2026-12-25');

    const prevDateNow = Date.now;
    const prevStorage = globalThis.localStorage;
    const logStore = new Map();
    globalThis.localStorage = {
      getItem: (k) => (logStore.has(k) ? logStore.get(k) : null),
      setItem: (k, v) => logStore.set(k, String(v)),
      removeItem: (k) => logStore.delete(k),
    };
    Date.now = () => 1735326948123;
    try {
      const e1 = recordAuditLog('ws_log_uniq', { summary: 'A' }).entry;
      const e2 = recordAuditLog('ws_log_uniq', { summary: 'B' }).entry;
      const e3 = recordAuditLog('ws_log_uniq', { summary: 'C' }).entry;
      assert.match(e1.id, /^LOG-\d{6}$/);
      assert.match(e2.id, /^LOG-\d{6}$/);
      assert.match(e3.id, /^LOG-\d{6}$/);
      assert.equal(new Set([e1.id, e2.id, e3.id]).size, 3);
    } finally {
      Date.now = prevDateNow;
      if (prevStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = prevStorage;
    }
  });
});

describe('M1b Foundation: Hybrid Industry + BusinessTypes Engine, Catalogs & Zero-Flash Theme Sync', () => {
  it('resolves legacy industry aliases cleanly and never drops existing presets', () => {
    assert.equal(LEGACY_INDUSTRY_ALIAS.fnb, 'retail_fnb');
    assert.equal(LEGACY_INDUSTRY_ALIAS.cafe, 'coffee_tea');
    assert.equal(LEGACY_INDUSTRY_ALIAS.coffee, 'coffee_tea');
    assert.equal(LEGACY_INDUSTRY_ALIAS.camera_rental, 'rental');
    assert.equal(LEGACY_INDUSTRY_ALIAS.wedding_rental, 'wedding');
    assert.equal(LEGACY_INDUSTRY_ALIAS.cleaning, 'spa_salon');
    assert.equal(LEGACY_INDUSTRY_ALIAS.real_estate, 'construction');

    assert.equal(normalizeIndustryId('CAFE'), 'coffee_tea');
    assert.equal(resolveIndustryPreset('cafe').id, 'coffee_tea');
    assert.equal(resolveIndustryPreset('fnb').id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('camera_rental').id, 'rental');
    assert.equal(resolveIndustryPreset('unknown_xyz').id, 'retail_fnb');
    assert.ok(resolveIndustryPreset('retail_fnb').shortDesc);
  });

  it('infers default businessTypes per industry and respects workspace overrides', () => {
    assert.ok(BUSINESS_TYPES.commerce && BUSINESS_TYPES.production && BUSINESS_TYPES.service);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('retail_fnb'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('cafe'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('grocery'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('fashion'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('spa_salon'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('wedding_rental'), ['commerce', 'production', 'service']);
    assert.deepEqual(getDefaultBusinessTypesForIndustry('construction'), ['commerce', 'production', 'service']);

    // Workspace with explicit businessTypes keeps custom override
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industryId: 'grocery', businessTypes: ['commerce', 'service'] }),
      ['commerce', 'service']
    );
    // Legacy workspace without businessTypes defaults to all 3 hybrid business types (V.1)
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industry: 'spa_salon' }),
      ['commerce', 'production', 'service']
    );
  });

  it('ensures internal sales channels only (zero GrabFood/ShopeeFood vaporware) and booking_deposit G1 category', () => {
    Object.keys(INDUSTRY_PRESETS).forEach((ind) => {
      const cat = getDefaultCatalogs(ind, {});
      assert.equal(cat.salesChannels.some((ch) => /GrabFood|ShopeeFood|Xanh SM/i.test(ch)), false, `${ind} has vaporware channel`);
    });
    const depositCat = DEFAULT_CASHBOOK_CATEGORIES.find((c) => c.key === 'booking_deposit');
    assert.ok(depositCat);
    assert.equal(depositCat.pnlGroup, 'G1');
    assert.equal(depositCat.includeInPnl, true);

    const extraDemo = getExtraDemoCollections('spa_salon');
    assert.ok(extraDemo.bookings.length >= 1);
    assert.equal(isDemoRecordId('BOK-910001', 'booking'), true);
    assert.equal(isDemoRecordId('BOK-482910', 'booking'), false);
  });

  it('synchronizes saved brand theme onto documentElement immediately via initBrandThemeSync', () => {
    const prevStorage = globalThis.localStorage;
    const prevDocument = globalThis.document;
    const store = new Map();
    const styleProps = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    globalThis.document = {
      documentElement: {
        style: {
          setProperty: (k, v) => styleProps.set(k, v),
        },
      },
    };
    try {
      store.set(LAST_WS_STORAGE_KEY, 'ws_red_123');
      store.set(getBrandPrefsKey('ws_red_123'), JSON.stringify({ themeId: 'crimson', secondaryThemeId: 'slate' }));
      const applied = initBrandThemeSync();
      assert.ok(applied);
      assert.equal(styleProps.get('--fdl-primary'), '#dc2626');
      assert.equal(styleProps.get('--fdl-secondary'), '#475569');
    } finally {
      if (prevStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = prevStorage;
      if (prevDocument === undefined) delete globalThis.document;
      else globalThis.document = prevDocument;
    }
  });
});

describe('Batch 1 Gate 2 Regression Probes: Quotas, Migration, P&L, Payroll & RBAC', () => {
  it('enforces exact Plus (49k) and Pro (99k) order, staff, manager, addon, and grandfathering boundaries', () => {
    const plus = getEffectiveLimits('plus', false);
    assert.equal(canCreateOrder(7999, plus, 9999), true);
    assert.equal(canCreateOrder(8000, plus, 899), false);
    assert.equal(canCreateOrder(8001, plus, 899), false);

    // Plus: 4 managers + 10 staff = 14 total
    const plusAtCapacity = [
      { id: 'M1', loginEnabled: true, loginEmail: 'm1@g.com', accessRole: 'manager' },
      { id: 'M2', loginEnabled: true, loginEmail: 'm2@g.com', accessRole: 'manager' },
      { id: 'M3', loginEnabled: true, loginEmail: 'm3@g.com', accessRole: 'manager' },
      { id: 'M4', loginEnabled: true, loginEmail: 'm4@g.com', accessRole: 'manager' },
      ...Array.from({ length: 10 }, (_, i) => ({
        id: `S${i + 1}`,
        loginEnabled: true,
        loginEmail: `s${i + 1}@g.com`,
        accessRole: 'staff',
      })),
    ];
    assert.equal(canAssignStaffLogin(plusAtCapacity, '', 'staff', plus).ok, false);
    assert.equal(canAssignStaffLogin(plusAtCapacity, '', 'manager', plus).ok, false);
    // Removing 1 manager leaves 13 total, 3 managers -> both manager and staff allowed
    assert.equal(canAssignStaffLogin(plusAtCapacity.slice(1), '', 'manager', plus).ok, true);
    assert.equal(canAssignStaffLogin(plusAtCapacity.slice(1), '', 'staff', plus).ok, true);
    // 4 managers + 0 staff -> 5th manager blocked, staff allowed
    assert.equal(canAssignStaffLogin(plusAtCapacity.slice(0, 4), '', 'manager', plus).ok, false);
    assert.equal(canAssignStaffLogin(plusAtCapacity.slice(0, 4), '', 'staff', plus).ok, true);
    // Editing existing 14th staff keeps slot open
    assert.equal(canAssignStaffLogin(plusAtCapacity, 'S10', 'staff', plus).ok, true);

    // Plus distinct single-device staff accounts allowed; staff 2nd device blocked
    const plus8Sessions = Array.from({ length: 8 }, (_, i) => ({
      deviceId: `PD-${i + 1}`,
      email: `puser${i + 1}@g.com`,
      lastActiveMs: 1000 + i,
      revoked: false,
    }));
    assert.equal(evaluateDeviceSessions(plus8Sessions, 'PD-1', 'puser1@g.com', 'staff', plus).allowed, true);
    assert.equal(evaluateDeviceSessions(plus8Sessions, 'PD-8', 'puser8@g.com', 'staff', plus).allowed, true);

    // Pro: 8 managers + 30 staff = 38 total, unlimited (-1) devices, addon_staff > 38
    const pro = getEffectiveLimits('pro', false);
    assert.equal(pro.maxDevices, -1);
    const proAtCapacity = [
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `PM${i + 1}`,
        loginEnabled: true,
        loginEmail: `pm${i + 1}@g.com`,
        accessRole: 'manager',
      })),
      ...Array.from({ length: 30 }, (_, i) => ({
        id: `PS${i + 1}`,
        loginEnabled: true,
        loginEmail: `ps${i + 1}@g.com`,
        accessRole: 'staff',
      })),
    ];
    assert.equal(canAssignStaffLogin(proAtCapacity, '', 'staff', pro).ok, false);
    assert.equal(canAssignStaffLogin(proAtCapacity, '', 'manager', pro).ok, false);

    const proWithAddon = getEffectiveLimits('pro', false, { tier: 'pro', extraStaff: 3 });
    assert.equal(proWithAddon.maxStaff, 41);
    assert.equal(canAssignStaffLogin(proAtCapacity, '', 'staff', proWithAddon).ok, true);
    // Manager ceiling remains 8 even when addon_staff adds staff capacity
    assert.equal(canAssignStaffLogin(proAtCapacity, '', 'manager', proWithAddon).ok, false);

    const proManySessions = Array.from({ length: 15 }, (_, i) => ({
      deviceId: `PRO-${i + 1}`,
      email: `pro${i + 1}@g.com`,
      lastActiveMs: 2000 + i,
      revoked: false,
    }));
    assert.equal(evaluateDeviceSessions(proManySessions, 'PRO-1', 'pro1@g.com', 'staff', pro).allowed, true);
    assert.equal(evaluateDeviceSessions(proManySessions, 'PRO-15', 'pro15@g.com', 'staff', pro).allowed, true);

    // Grandfathered legacy lockedLimits on Plus & Pro + unlimited (-1) monthlyOrders
    const gfPlus = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: { maxStaff: 5, maxManagers: 1, monthlyOrders: 2500, maxDevices: 6 },
    });
    assert.equal(gfPlus.maxStaff, 14);
    assert.equal(gfPlus.maxManagers, 4);
    assert.equal(gfPlus.monthlyOrders, 8000);
    assert.equal(gfPlus.maxDevices, 18);

    const gfPlusUnlimOrders = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: { monthlyOrders: -1, maxStaff: 5 },
    });
    assert.equal(gfPlusUnlimOrders.monthlyOrders, -1);
    assert.equal(gfPlusUnlimOrders.maxStaff, 14);
    assert.equal(canCreateOrder(50000, gfPlusUnlimOrders, 899), true);

    const gfPro = getEffectiveLimits('pro', false, {
      tier: 'pro',
      grandfathering: true,
      lockedLimits: { maxStaff: 20, monthlyOrders: -1 },
    });
    assert.equal(gfPro.maxStaff, 38);
    assert.equal(gfPro.monthlyOrders, -1);
    assert.equal(canCreateOrder(99999, gfPro, 99999), true);
  });

  it('migrates unknown/null/empty/legacy industryId values and resolves workspace businessTypes', () => {
    assert.equal(normalizeIndustryId(undefined), 'retail_fnb');
    assert.equal(normalizeIndustryId(null), 'retail_fnb');
    assert.equal(normalizeIndustryId(''), 'retail_fnb');
    assert.equal(normalizeIndustryId('fnb'), 'retail_fnb');
    assert.equal(normalizeIndustryId('cafe'), 'coffee_tea');
    assert.equal(normalizeIndustryId('camera_rental'), 'rental');
    assert.equal(normalizeIndustryId('wedding_rental'), 'wedding');
    assert.equal(normalizeIndustryId('real_estate'), 'construction');

    assert.equal(resolveIndustryPreset(undefined).id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('').id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('unknown_legacy').id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('fnb').id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('cafe').id, 'coffee_tea');
    assert.equal(resolveIndustryPreset('camera_rental').id, 'rental');
    assert.equal(resolveIndustryPreset('wedding_rental').id, 'wedding');
    assert.equal(resolveIndustryPreset('real_estate').id, 'construction');

    for (const legacyInd of [undefined, '', 'unknown_legacy', 'fnb', 'cafe', 'camera_rental', 'wedding_rental', 'real_estate']) {
      const inferred = resolveWorkspaceBusinessTypes({ industryId: legacyInd });
      assert.ok(Array.isArray(inferred) && inferred.length > 0, `Expected non-empty businessTypes for ${String(legacyInd)}`);
      assert.ok(inferred.every((t) => ['commerce', 'production', 'service'].includes(t)));
    }
    assert.deepEqual(resolveWorkspaceBusinessTypes({ industry: 'fnb' }), ['commerce', 'production', 'service']);
    assert.deepEqual(resolveWorkspaceBusinessTypes({ industry: 'camera_rental' }), ['commerce', 'production', 'service']);
    assert.deepEqual(resolveWorkspaceBusinessTypes({ industry: 'wedding_rental' }), ['commerce', 'production', 'service']);
    assert.deepEqual(resolveWorkspaceBusinessTypes({ industry: 'real_estate' }), ['commerce', 'production', 'service']);

    // Explicit businessTypes override industry defaults; empty/invalid falls back to defaults
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industryId: 'retail_fnb', businessTypes: ['service'] }),
      ['service']
    );
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industryId: 'cafe', businessTypes: [] }),
      ['commerce', 'production', 'service']
    );
    assert.deepEqual(
      resolveWorkspaceBusinessTypes({ industryId: 'camera_rental', businessTypes: ['invalid_mode'] }),
      ['commerce', 'production', 'service']
    );

    const blankCustom = buildBlankWorkspaceState({
      shopName: 'Studio Thuê Máy',
      industryId: 'camera_rental',
      businessTypes: ['service'],
    });
    assert.equal(blankCustom.workspacePatch.industryId, 'rental');
    assert.deepEqual(blankCustom.workspacePatch.businessTypes, ['service']);
  });

  it('guards cart bounds, date range boundaries, cashbook P&L anti-double-counting, and RBAC keys', () => {
    // calculateCartTotals boundary clamping
    const clampedCart = calculateCartTotals(
      [{ price: 20000, qty: 2, itemDiscount: 99999 }],
      150,
      { discountType: 'percent', surcharge: -5000 }
    );
    assert.deepEqual(clampedCart, { subtotal: 0, discount: 0, surcharge: 0, total: 0 });

    const pct150 = calculateCartTotals([{ price: 50000, qty: 1 }], 150, {
      discountType: 'percent',
      surcharge: 10000,
    });
    assert.deepEqual(pct150, { subtotal: 50000, discount: 50000, surcharge: 10000, total: 10000 });

    // filterByPeriod exact day & custom range boundaries
    const now = new Date(2026, 11, 27, 15, 0, 0);
    const datedItems = [
      { id: 'd0', dateStr: '27/12/2026' },
      { id: 'd6', dateStr: '21/12/2026' },
      { id: 'd7', dateStr: '20/12/2026' },
      { id: 'future', dateStr: '28/12/2026' },
      { id: 'endTs', createdAt: { seconds: Math.floor(new Date(2026, 11, 27, 23, 59, 59).getTime() / 1000) } },
    ];
    assert.deepEqual(filterByPeriod(datedItems, '7d', now).map((x) => x.id), ['d0', 'd6', 'endTs']);
    assert.deepEqual(
      filterByPeriod(datedItems, 'custom:2026-12-20..2026-12-27', now).map((x) => x.id),
      ['d0', 'd6', 'd7', 'endTs']
    );

    // summarizePeriodFinancials: pos_order cashbook (includeInPnl: false) not double-counted; refunded excluded
    const fin = summarizePeriodFinancials({
      orders: [
        { id: 'POS-1', total: 300000, paymentMethod: 'split', splitCashAmount: 100000, splitQrAmount: 200000, dateStr: '27/12/2026', items: [{ id: 'P1', price: 300000, qty: 1 }] },
        { id: 'POS-2', total: 150000, paymentMethod: 'cash', status: 'refunded', dateStr: '27/12/2026', items: [{ id: 'P1', price: 150000, qty: 1 }] },
      ],
      cashbook: [
        { id: 'TXN-1', type: 'in', source: 'pos_order', includeInPnl: false, amount: 300000, dateStr: '27/12/2026' },
        { id: 'TXN-2', type: 'out', includeInPnl: true, amount: 50000, dateStr: '27/12/2026' },
        { id: 'TXN-3', type: 'out', includeInPnl: false, amount: 100000, dateStr: '27/12/2026' },
      ],
      products: [{ id: 'P1', cost: 120000, price: 300000 }],
      period: 'all',
    });
    assert.equal(fin.orderCount, 1);
    assert.equal(fin.orderTotal, 300000);
    assert.equal(fin.cashOrders, 100000);
    assert.equal(fin.qrOrders, 200000);
    assert.equal(fin.extraIn, 0);
    assert.equal(fin.totalOut, 50000);
    assert.equal(fin.totalIn, 300000);
    assert.equal(fin.netCashflow, 250000);

    // hasPermission (X.14): manager allows operational reports & HR, blocks sensitive cashbook/finance/payroll by default
    assert.equal(hasPermission('manager', 'view_cashbook'), false);
    assert.equal(hasPermission('manager', 'view_finance_reports'), false);
    assert.equal(hasPermission('manager', 'manage_payroll'), false);
    assert.equal(hasPermission('manager', 'view_dashboard'), true);
    assert.equal(hasPermission('manager', 'manage_hr'), true);
    assert.equal(hasPermission('manager', 'view_reports'), true);
    assert.equal(hasPermission('staff', 'view_cashbook'), false);
    assert.equal(hasPermission('staff', 'view_finance_reports'), false);
    assert.equal(hasPermission('staff', 'manage_payroll'), false);
    assert.equal(hasPermission('staff', 'view_dashboard'), false);
    assert.equal(hasPermission('staff', 'manage_hr'), false);
    assert.equal(hasPermission('staff', 'view_reports'), false);
    assert.equal(DEFAULT_ROLE_PERMISSIONS.kitchen.view_kitchen, true);
    assert.ok(MANAGEMENT_PORTAL_PERMS.includes('view_dashboard'));
    assert.ok(MANAGEMENT_PORTAL_PERMS.includes('view_finance_reports'));
    assert.ok(MANAGEMENT_PORTAL_PERMS.includes('manage_payroll'));
    assert.equal(
      hasPermission('ROL-100001', 'view_cashbook', { 'ROL-100001': { view_cashbook: true, manage_hr: false } }),
      true
    );
    assert.equal(
      hasPermission('ROL-100001', 'manage_hr', { 'ROL-100001': { view_cashbook: true, manage_hr: false } }),
      false
    );
  });
});

describe('M6: Warehouse quotas, location kind & add-on/grandfathering merge', () => {
  it('defines maxWarehouses across all tiers in PLAN_LIMITS (1 on free/go, 2 on plus, 3 on pro, 5 on legacy lifetime)', () => {
    assert.equal(PLAN_LIMITS.free.maxWarehouses, 1);
    assert.equal(PLAN_LIMITS.go.maxWarehouses, 1);
    assert.equal(PLAN_LIMITS.plus.maxWarehouses, 2);
    assert.equal(PLAN_LIMITS.starter.maxWarehouses, 2);
    assert.equal(PLAN_LIMITS.lifetime_plus.maxWarehouses, 2);
    assert.equal(PLAN_LIMITS.pro.maxWarehouses, 3);
    assert.equal(PLAN_LIMITS.pro.maxBranches, 2);
    assert.equal(PLAN_LIMITS.lifetime.maxWarehouses, 5);
    assert.equal(PLAN_LIMITS.lifetime_pro.maxWarehouses, 5);
  });

  it('computes getEffectiveMaxWarehouses with clamping and fallback', () => {
    assert.equal(getEffectiveMaxWarehouses('free', 0), 1);
    assert.equal(getEffectiveMaxWarehouses('go', 2), 3);
    assert.equal(getEffectiveMaxWarehouses('plus', 1), 3);
    assert.equal(getEffectiveMaxWarehouses('pro', 3), 6);
    assert.equal(getEffectiveMaxWarehouses('lifetime_pro', 2), 7);
    assert.equal(getEffectiveMaxWarehouses('go', -5), 1);
    assert.equal(getEffectiveMaxWarehouses('go', 'invalid'), 1);
    assert.equal(getEffectiveMaxWarehouses('go', null), 1);
    assert.equal(getEffectiveMaxWarehouses('unknown_tier', 2), 3);
    assert.equal(getEffectiveMaxBranches('go', -2), 1);
  });

  it('classifies locations via getLocationKind (explicit kind, CN-/BR- prefix, default warehouse)', () => {
    assert.equal(getLocationKind({ id: 'KHO-01', kind: 'branch' }), 'branch');
    assert.equal(getLocationKind({ id: 'CN-01', kind: 'warehouse' }), 'warehouse');
    assert.equal(getLocationKind({ id: 'CN-100001' }), 'branch');
    assert.equal(getLocationKind({ id: 'cn-200002' }), 'branch');
    assert.equal(getLocationKind({ id: 'BR-001' }), 'branch');
    assert.equal(getLocationKind({ id: 'br-south' }), 'branch');
    assert.equal(getLocationKind({ id: 'KHO-100001' }), 'warehouse');
    assert.equal(getLocationKind({ id: 'WH-01' }), 'warehouse');
    assert.equal(getLocationKind({}), 'warehouse');
    assert.equal(getLocationKind(null), 'warehouse');
  });

  it('applies extraWarehouses add-ons, -1 unlimited preservation, and grandfathered limits merge', () => {
    const goAddons = applyAddonsToLimits(PLAN_LIMITS.go, { extraBranches: 2, extraWarehouses: 3 });
    assert.equal(goAddons.maxBranches, 3);
    assert.equal(goAddons.maxWarehouses, 4);

    const clampedAddons = applyAddonsToLimits(PLAN_LIMITS.go, { extraWarehouses: -4, extraBranches: 'bad' });
    assert.equal(clampedAddons.maxWarehouses, 1);
    assert.equal(clampedAddons.maxBranches, 1);

    const unlimAddons = applyAddonsToLimits(
      { ...PLAN_LIMITS.pro, maxBranches: -1, maxWarehouses: -1 },
      { extraBranches: 2, extraWarehouses: 4 }
    );
    assert.equal(unlimAddons.maxBranches, -1);
    assert.equal(unlimAddons.maxWarehouses, -1);

    const gfHigher = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: { maxWarehouses: 3, maxBranches: 2 },
      extraWarehouses: 2,
    });
    assert.equal(gfHigher.maxWarehouses, 5);
    assert.equal(gfHigher.maxBranches, 2);

    const gfProUpgrade = mergeGrandfatheredLimits(PLAN_LIMITS.pro, { maxWarehouses: 2 });
    assert.equal(gfProUpgrade.maxWarehouses, 3);
    const gfLifetimeUpgrade = mergeGrandfatheredLimits(PLAN_LIMITS.lifetime_pro, { maxWarehouses: 2 });
    assert.equal(gfLifetimeUpgrade.maxWarehouses, 5);

    const gfUnlim = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: { maxWarehouses: -1 },
      extraWarehouses: 3,
    });
    assert.equal(gfUnlim.maxWarehouses, -1);
  });
});

describe('M6: SidebarNav permissions, groups, routing & enableShifts gating', async () => {
  const sidebarPath = fileURLToPath(new URL('../components/SidebarNav.jsx', import.meta.url));
  const bundled = await esbuildBundle({
    entryPoints: [sidebarPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const sidebarMod = await import(
    `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
  );
  const { PERM_BY_TAB, buildSidebarGroups, resolveActiveRouteId, canAccessNavTab, getPageTitleByTab } = sidebarMod;

  it('keeps pos out of sidebar sales group while preserving pos always permission', () => {
    assert.equal(PERM_BY_TAB.pos, 'always');
    const groups = buildSidebarGroups({
      preset: { id: 'retail_fnb', enableShifts: true, hasBom: true },
      industryId: 'retail_fnb',
      roleMode: 'owner',
    });
    const allSidebarTabIds = groups.flatMap((g) => g.items.map((it) => it.id));
    assert.equal(allSidebarTabIds.includes('pos'), false);

    const salesGroup = groups.find((g) => g.id === 'sales');
    assert.ok(salesGroup);
    assert.deepEqual(
      salesGroup.items.map((i) => i.id),
      ['orders', 'bookings', 'promotions']
    );
  });

  it('maps and resolves all 10 new tab IDs across PERM_BY_TAB, groups, titles & RBAC', () => {
    const newTabs = [
      { id: 'customer_groups', perm: 'manage_customers', group: 'customers' },
      { id: 'customer_loyalty', perm: 'manage_customers', group: 'customers' },
      { id: 'product_categories', perm: 'manage_inventory', group: 'goods' },
      { id: 'product_options', perm: 'manage_inventory', group: 'goods' },
      { id: 'product_combos', perm: 'manage_inventory', group: 'goods' },
      { id: 'product_price_books', perm: 'manage_inventory', group: 'goods' },
      { id: 'hr_roster', perm: 'manage_hr', group: 'hr' },
      { id: 'shifts_checklist', perm: 'manage_hr', group: 'hr' },
      { id: 'shifts_eod', perm: 'manage_hr', group: 'hr' },
      { id: 'hr_attendance', perm: 'manage_hr', group: 'hr' },
    ];

    const ownerGroups = buildSidebarGroups({
      preset: { id: 'retail_fnb', enableShifts: true, hasBom: true },
      industryId: 'retail_fnb',
      roleMode: 'owner',
    });

    for (const spec of newTabs) {
      assert.equal(PERM_BY_TAB[spec.id], spec.perm);
      assert.equal(resolveActiveRouteId({ tab: spec.id }), spec.id);
      const title = getPageTitleByTab({ tab: spec.id });
      assert.ok(title && title !== 'Trang chủ & Việc hôm nay', `Missing dedicated title for ${spec.id}`);
      const grp = ownerGroups.find((g) => g.id === spec.group);
      assert.ok(grp && grp.items.some((it) => it.id === spec.id), `${spec.id} missing in group ${spec.group}`);
      assert.equal(canAccessNavTab(spec.id, { roleMode: 'owner', preset: { id: 'retail_fnb', enableShifts: true } }), true);
      const expectedDefaultStaff = spec.perm === 'manage_customers';
      assert.equal(
        canAccessNavTab(spec.id, { roleMode: 'staff', preset: { id: 'retail_fnb', enableShifts: true } }),
        expectedDefaultStaff
      );
      assert.equal(
        canAccessNavTab(spec.id, {
          roleMode: 'staff',
          preset: { id: 'retail_fnb', enableShifts: true },
          rolePermissions: { staff: { [spec.perm]: false } },
        }),
        false
      );
      assert.equal(
        canAccessNavTab(spec.id, {
          roleMode: 'staff',
          preset: { id: 'retail_fnb', enableShifts: true },
          rolePermissions: { staff: { [spec.perm]: true } },
        }),
        true
      );
    }
  });

  it('hides shifts, shifts_checklist, and shifts_eod when enableShifts === false unless customized', () => {
    const noShiftCtx = {
      preset: { id: 'rental', enableShifts: false },
      industryId: 'rental',
      roleMode: 'owner',
      navPrefs: { customized: false },
    };
    assert.equal(canAccessNavTab('shifts', noShiftCtx), false);
    assert.equal(canAccessNavTab('shifts_checklist', noShiftCtx), false);
    assert.equal(canAccessNavTab('shifts_eod', noShiftCtx), false);
    assert.equal(canAccessNavTab('hr_roster', noShiftCtx), true);
    assert.equal(canAccessNavTab('hr_attendance', noShiftCtx), true);

    const noShiftGroups = buildSidebarGroups(noShiftCtx);
    const hrIds = noShiftGroups.find((g) => g.id === 'hr')?.items.map((i) => i.id) || [];
    assert.equal(hrIds.includes('shifts'), false);
    assert.equal(hrIds.includes('shifts_checklist'), false);
    assert.equal(hrIds.includes('shifts_eod'), false);
    assert.equal(hrIds.includes('hr_roster'), true);
    assert.equal(hrIds.includes('hr_attendance'), true);

    const customizedCtx = { ...noShiftCtx, navPrefs: { customized: true } };
    assert.equal(canAccessNavTab('shifts', customizedCtx), true);
    assert.equal(canAccessNavTab('shifts_checklist', customizedCtx), true);
    assert.equal(canAccessNavTab('shifts_eod', customizedCtx), true);
  });
});

describe('Phase IV M2: shopCode, CORE_VERSION v2.1.0 & pickNewerSemver', async () => {
  const posStorePath = fileURLToPath(new URL('./posStore.js', import.meta.url));
  const memDocs = new Map();
  const mockDb = { __isMockDb: true };

  const firestoreMockSrc = `
    const store = globalThis.__FDL_TEST_MEM_DOCS__;
    export function doc(_db, ...segments) {
      return { path: segments.join('/'), id: segments[segments.length - 1] };
    }
    export function collection(_db, ...segments) {
      return { path: segments.join('/') };
    }
    export async function getDoc(ref) {
      const val = store.get(ref.path);
      return {
        id: ref.id,
        exists: () => val !== undefined,
        data: () => (val ? { ...val } : undefined),
      };
    }
    export async function getDocs() { return { empty: true, docs: [], forEach: () => {} }; }
    export function query(ref) { return ref; }
    export function where() { return {}; }
    export function limit() { return {}; }
    export async function setDoc(ref, data, opts = {}) {
      const prev = store.get(ref.path);
      if (opts && opts.merge && prev) {
        store.set(ref.path, { ...prev, ...data });
      } else {
        store.set(ref.path, { ...data });
      }
    }
    export async function deleteDoc(ref) { store.delete(ref.path); }
    export async function addDoc() { return { id: 'mock' }; }
    export function increment(n) { return { __inc: n }; }
    export function onSnapshot() { return () => {}; }
    export async function runTransaction(_db, fn) {
      const tx = {
        async get(ref) {
          const val = store.get(ref.path);
          return {
            id: ref.id,
            exists: () => val !== undefined,
            data: () => (val ? { ...val } : undefined),
          };
        },
        set(ref, data, opts = {}) {
          const prev = store.get(ref.path);
          if (opts && opts.merge && prev) {
            store.set(ref.path, { ...prev, ...data });
          } else {
            store.set(ref.path, { ...data });
          }
        },
        update(ref, patch) {
          const prev = store.get(ref.path) || {};
          const next = { ...prev };
          for (const [k, v] of Object.entries(patch || {})) {
            if (v && typeof v === 'object' && typeof v.__inc === 'number') {
              next[k] = (Number(prev[k]) || 0) + v.__inc;
            } else {
              next[k] = v;
            }
          }
          store.set(ref.path, next);
        },
      };
      return await fn(tx);
    }
    export function serverTimestamp() { return { __serverTimestamp: true }; }
    export const Timestamp = { fromMillis(ms) { return { __tsMs: ms, toMillis: () => ms }; } };
    export function orderBy(field, dir) { return { __orderBy: [field, dir] }; }
    export function writeBatch() { return { set() {}, delete() {}, async commit() {} }; }
  `;

  globalThis.__FDL_TEST_MEM_DOCS__ = memDocs;
  globalThis.__FDL_TEST_MOCK_DB__ = mockDb;

  const bundledPosStore = await esbuildBundle({
    entryPoints: [posStorePath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'mock-firebase-for-m2',
        setup(build) {
          build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: 'firebase/firestore',
            namespace: 'mock-fs',
          }));
          build.onLoad({ filter: /.*/, namespace: 'mock-fs' }, () => ({
            contents: firestoreMockSrc,
            loader: 'js',
          }));
          build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({
            path: '../firebase',
            namespace: 'mock-fb',
          }));
          build.onLoad({ filter: /.*/, namespace: 'mock-fb' }, () => ({
            contents: 'export const db = globalThis.__FDL_TEST_MOCK_DB__;',
            loader: 'js',
          }));
        },
      },
    ],
  });

  const posStoreMod = await import(
    `data:text/javascript;base64,${Buffer.from(bundledPosStore.outputFiles[0].text).toString('base64')}`
  );
  const {
    SHOP_CODE_ALPHABET,
    isValidShopCode,
    generateShopCode,
    ensureWorkspaceShopCode,
    regenerateWorkspaceShopCode,
    syncShopCodeMetadata,
    resolveShopCodeOrSlug,
    CORE_VERSION,
    DEFAULT_VERSIONS,
    pickNewerSemver,
    getVtpConfig,
    saveVtpConfig,
    deleteVtpConfig,
    refreshVtpStores,
    pushOrderToVtp,
    syncVtpOrders,
    getGhnConfig,
    saveGhnConfig,
    deleteGhnConfig,
    refreshGhnStores,
    pushOrderToGhn,
    syncGhnOrders,
    getGhtkConfig,
    saveGhtkConfig,
    deleteGhtkConfig,
    refreshGhtkStores,
    pushOrderToGhtk,
    syncGhtkOrders,
    DEFAULT_NOTIFICATION_SETTINGS,
    playPosSuccessChime,
    submitWeeklyFeedback,
    submitSupportRequest,
    formatDailyOrderCode,
    getNextDailyOrderCode,
    checkoutOrderTransaction,
    cancelStockInTransaction,
  } = posStoreMod;

  it('validates 10-char [A-Za-z0-9] shop codes and generates unbiased random codes', () => {
    assert.equal(SHOP_CODE_ALPHABET.length, 62);
    assert.equal(/^[A-Za-z0-9]{62}$/.test(SHOP_CODE_ALPHABET), true);

    assert.equal(isValidShopCode('k9Xm2pQ8vR'), true);
    assert.equal(isValidShopCode('  AbCdEf1234  '), true);
    assert.equal(isValidShopCode('short9char'), true); // 10 chars
    assert.equal(isValidShopCode('tooShort9'), false);
    assert.equal(isValidShopCode('tooLong1234'), false);
    assert.equal(isValidShopCode('bad-char12'), false);
    assert.equal(isValidShopCode('bad_char12'), false);
    assert.equal(isValidShopCode(''), false);
    assert.equal(isValidShopCode(null), false);
    assert.equal(isValidShopCode(1234567890), false);

    const samples = new Set();
    for (let i = 0; i < 50; i += 1) {
      const code = generateShopCode();
      assert.equal(code.length, 10);
      assert.equal(/^[A-Za-z0-9]{10}$/.test(code), true);
      assert.equal(isValidShopCode(code), true);
      samples.add(code);
    }
    assert.equal(samples.size, 50);
  });

  it('upgrades CORE_VERSION and DEFAULT_VERSIONS to match package.json and prevents stale semver downgrades', async () => {
    const fs = await import('node:fs');
    const pkg = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8'));
    const pkgCoreVersion = `v${String(pkg.version || '').replace(/^v/i, '')}`;
    assert.equal(CORE_VERSION, pkgCoreVersion);
    assert.equal(DEFAULT_VERSIONS.coreVersion, pkgCoreVersion);

    assert.equal(pickNewerSemver('v1.2.0', 'v2.1.0'), 'v2.1.0');
    assert.equal(pickNewerSemver('v2.0.0', 'v2.1.0'), 'v2.1.0');
    assert.equal(pickNewerSemver('v2.1.0', 'v2.1.0'), 'v2.1.0');
    assert.equal(pickNewerSemver('v2.1.1', 'v2.1.0'), 'v2.1.1');
    assert.equal(pickNewerSemver('v2.2.0', 'v2.1.0'), 'v2.2.0');
    assert.equal(pickNewerSemver('v10.0.0', 'v2.1.0'), 'v10.0.0');
    assert.equal(pickNewerSemver('', pkgCoreVersion), pkgCoreVersion);
    assert.equal(pickNewerSemver(null, pkgCoreVersion), pkgCoreVersion);
  });

  it('manages shop_codes lifecycle: claim, bounds, rotation, metadata sync & resolution', async () => {
    memDocs.clear();
    const owner = { uid: 'uid_owner_1' };
    const wsId = 'uid_owner_1_pos_spa_salon';

    // Claim candidate code from OnboardingModal + create workspace doc before shop_codes doc
    const claimed = await ensureWorkspaceShopCode(owner, wsId, {
      shopCode: 'AbC123xYz9',
      shopName: '',
      tagline: 'T'.repeat(250),
      logoUrl: 'data:image/png;base64,' + 'A'.repeat(390001),
      industry: 'spa_salon',
      businessTypes: ['service', 'commerce', 'INVALID', 'service'],
    });
    assert.equal(claimed, 'AbC123xYz9');

    const wsDoc = memDocs.get(`webapp_workspaces/${wsId}`);
    assert.equal(wsDoc.ownerUid, owner.uid);
    assert.equal(wsDoc.shopCode, 'AbC123xYz9');

    const codeDoc = memDocs.get('shop_codes/AbC123xYz9');
    assert.equal(codeDoc.code, 'AbC123xYz9');
    assert.equal(codeDoc.wsId, wsId);
    assert.equal(codeDoc.shopName, 'Cửa hàng của tôi');
    assert.equal(codeDoc.tagline.length, 200);
    assert.equal(codeDoc.logoUrl, '');
    assert.deepEqual(codeDoc.businessTypes, ['service', 'commerce']);

    // Resolving valid code returns metadata
    const resolved = await resolveShopCodeOrSlug({ shopCode: 'AbC123xYz9' });
    assert.equal(resolved.found, true);
    assert.equal(resolved.kind, 'code');
    assert.equal(resolved.wsId, wsId);
    assert.equal(resolved.industry, 'spa_salon');

    // Sync metadata respects shopName fallback and omits >390k logoUrl
    await syncShopCodeMetadata(owner, wsId, 'AbC123xYz9', {
      shopName: 'Spa Hoa Lan',
      logoUrl: 'data:image/png;base64,shortlogo',
    });
    assert.equal(memDocs.get('shop_codes/AbC123xYz9').shopName, 'Spa Hoa Lan');
    assert.equal(memDocs.get('shop_codes/AbC123xYz9').logoUrl, 'data:image/png;base64,shortlogo');

    await syncShopCodeMetadata(owner, wsId, 'AbC123xYz9', {
      shopName: '   ',
      logoUrl: 'B'.repeat(390005),
    });
    assert.equal(memDocs.get('shop_codes/AbC123xYz9').shopName, 'Cửa hàng của tôi');
    assert.equal(memDocs.get('shop_codes/AbC123xYz9').logoUrl, 'data:image/png;base64,shortlogo');

    // Sanitize relative logoUrl to '' while preserving https:// and data:image/
    await syncShopCodeMetadata(owner, wsId, 'AbC123xYz9', {
      logoUrl: 'https://cdn.example.com/logo.png',
    });
    assert.equal(memDocs.get('shop_codes/AbC123xYz9').logoUrl, 'https://cdn.example.com/logo.png');

    await syncShopCodeMetadata(owner, wsId, 'AbC123xYz9', {
      logoUrl: '/assets/logo.jpg',
    });
    assert.equal(memDocs.get('shop_codes/AbC123xYz9').logoUrl, '');

    const relativeCreateCode = await ensureWorkspaceShopCode(owner, 'uid_owner_1_pos_fashion', {
      shopName: 'Shop Thời Trang',
      logoUrl: '/assets/logo.jpg',
      industry: 'fashion',
    });
    assert.equal(isValidShopCode(relativeCreateCode), true);
    assert.equal(memDocs.get(`shop_codes/${relativeCreateCode}`).logoUrl, '');

    // Rotate code: creates new code, updates workspace, deletes old code
    const rotated = await regenerateWorkspaceShopCode(owner, wsId, 'AbC123xYz9', {
      shopName: 'Spa Hoa Lan Mới',
    });
    assert.equal(isValidShopCode(rotated), true);
    assert.notEqual(rotated, 'AbC123xYz9');
    assert.equal(memDocs.get('shop_codes/AbC123xYz9'), undefined);
    assert.equal(memDocs.get(`webapp_workspaces/${wsId}`).shopCode, rotated);

    const expiredOld = await resolveShopCodeOrSlug({ shopCode: 'AbC123xYz9' });
    assert.deepEqual(expiredOld, { found: false, kind: 'code', expired: true });

    // Legacy slug fallback
    memDocs.set('shop_slugs/tiem-tra-may', { slug: 'tiem-tra-may', wsId: 'uid_2_pos', shopName: 'Tiệm Trà Mây' });
    const slugRes = await resolveShopCodeOrSlug({ shopSlug: 'tiem-tra-may' });
    assert.deepEqual(slugRes, { found: true, kind: 'slug', slug: 'tiem-tra-may', wsId: 'uid_2_pos', shopName: 'Tiệm Trà Mây' });
  });

  it('exposes all 6 VTP client helpers with Bearer auth and error handling', async () => {
    const calls = [];
    const origFetch = globalThis.fetch;
    const mockUser = { uid: 'u1', getIdToken: async () => 'tok_123' };
    globalThis.fetch = async (url, opts) => {
      calls.push({ url, opts });
      if (url.includes('/vtp/push-order') && opts?.body?.includes('FAIL')) {
        return {
          ok: false,
          status: 409,
          json: async () => ({ ok: false, error: 'ORDER_ALREADY_PUSHED', message: 'Đơn đã đẩy rồi' }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, url, method: opts.method }),
      };
    };

    try {
      const cfg = await getVtpConfig(mockUser, 'ws 1');
      assert.equal(cfg.ok, true);
      assert.equal(calls[0].url, '/api/vtp/config?wsId=ws%201');
      assert.equal(calls[0].opts.method, 'GET');
      assert.equal(calls[0].opts.headers.Authorization, 'Bearer tok_123');

      await saveVtpConfig(mockUser, 'ws_1', { token: 'vtp_tok', defaultServiceCode: 'LCOD' });
      assert.equal(calls[1].url, '/api/vtp/config');
      assert.equal(calls[1].opts.method, 'POST');
      assert.deepEqual(JSON.parse(calls[1].opts.body), { token: 'vtp_tok', defaultServiceCode: 'LCOD', wsId: 'ws_1' });

      await deleteVtpConfig(mockUser, 'ws_1');
      assert.equal(calls[2].url, '/api/vtp/config?wsId=ws_1');
      assert.equal(calls[2].opts.method, 'DELETE');

      await refreshVtpStores(mockUser, 'ws_1');
      assert.equal(calls[3].url, '/api/vtp/stores');
      assert.equal(calls[3].opts.method, 'POST');

      await pushOrderToVtp(mockUser, 'ws_1', { orderId: 'POS-100001', serviceCode: 'NCOD' });
      assert.equal(calls[4].url, '/api/vtp/push-order');
      assert.deepEqual(JSON.parse(calls[4].opts.body), { orderId: 'POS-100001', serviceCode: 'NCOD', wsId: 'ws_1' });

      await syncVtpOrders(mockUser, 'ws_1', ['POS-100001']);
      assert.equal(calls[5].url, '/api/vtp/sync-orders');
      assert.deepEqual(JSON.parse(calls[5].opts.body), { wsId: 'ws_1', orderIds: ['POS-100001'] });

      await assert.rejects(
        () => pushOrderToVtp(mockUser, 'ws_1', { orderId: 'FAIL' }),
        (err) => err.status === 409 && err.code === 'ORDER_ALREADY_PUSHED' && err.message === 'Đơn đã đẩy rồi'
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('exposes GHN/GHTK client helpers, notification defaults, weekly feedback & support callback in posStore', async () => {
    assert.deepEqual(DEFAULT_NOTIFICATION_SETTINGS, {
      lowStockAlert: true,
      codDebtDueAlert: true,
      shiftDiffAlert: true,
      posPaymentSound: true,
      dailySummaryEmail: false,
      planRenewalEmail: true,
      emailRecipientRoles: { owner: true, manager: false },
    });
    assert.equal(playPosSuccessChime(), false); // Safe no-op in Node/headless without window AudioContext

    const calls = [];
    const origFetch = globalThis.fetch;
    const mockUser = { uid: 'uid_m2_test_1', email: 'shop@gmail.com', getIdToken: async () => 'tok_m2' };
    globalThis.fetch = async (url, opts) => {
      calls.push({ url, opts });
      if (url.includes('/webapp/support-request') && opts?.body?.includes('0999999999')) {
        return { ok: false, status: 404, text: async () => '<!doctype html><html>Not Found</html>' };
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, id: 'REQ-1' }),
        json: async () => ({ ok: true, url, method: opts.method }),
      };
    };

    try {
      await getGhnConfig(mockUser, 'ws_1');
      await saveGhnConfig(mockUser, 'ws_1', { token: 'ghn_t', shopId: 123 });
      await deleteGhnConfig(mockUser, 'ws_1');
      await refreshGhnStores(mockUser, 'ws_1');
      await pushOrderToGhn(mockUser, 'ws_1', { orderId: 'POS-1' });
      await syncGhnOrders(mockUser, 'ws_1', ['POS-1']);

      await getGhtkConfig(mockUser, 'ws_1');
      await saveGhtkConfig(mockUser, 'ws_1', { token: 'ghtk_t' });
      await deleteGhtkConfig(mockUser, 'ws_1');
      await refreshGhtkStores(mockUser, 'ws_1');
      await pushOrderToGhtk(mockUser, 'ws_1', { orderId: 'POS-2' });
      await syncGhtkOrders(mockUser, 'ws_1', ['POS-2']);

      assert.equal(calls[0].url, '/api/ghn/config?wsId=ws_1');
      assert.equal(calls[4].url, '/api/ghn/push-order');
      assert.equal(calls[6].url, '/api/ghtk/config?wsId=ws_1');
      assert.equal(calls[10].url, '/api/ghtk/push-order');

      // Weekly feedback: omits rating when null, uses unique doc ID, skips email when dismissed
      memDocs.clear();
      const fbRes = await submitWeeklyFeedback(mockUser, {
        weekKey: '2026-W53',
        weekLabel: '53/2026',
        sentiment: 'satisfied',
        reasons: ['Dễ sử dụng', 'Tốc độ nhanh'],
        note: 'Rất tốt',
        rating: null,
        dismissed: false,
        roleMode: 'owner',
        wsId: 'ws_1',
        shopName: 'Tiệm ABC',
        shopCode: 'AbC123xYz9',
        memberCode: 'OWN-123456',
      });
      assert.equal(fbRes.ok, true);
      const savedFb = memDocs.get(`webapp_feedback/${fbRes.id}`);
      assert.equal(savedFb.feedbackType, 'weekly');
      assert.equal(savedFb.weekKey, '2026-W53');
      assert.equal(savedFb.sentiment, 'satisfied');
      assert.equal('rating' in savedFb, false);
      assert.equal(calls.some((c) => c.url === '/api/webapp/feedback'), true);

      const fetchCountBeforeDismiss = calls.length;
      const dismissedRes = await submitWeeklyFeedback(mockUser, {
        weekKey: '2026-W53',
        weekLabel: '53/2026',
        dismissed: true,
        roleMode: 'staff',
      });
      assert.equal(dismissedRes.dismissed, true);
      assert.equal(memDocs.get(`webapp_feedback/${dismissedRes.id}`).sentiment, 'skipped');
      assert.equal(calls.length, fetchCountBeforeDismiss);

      // Support request validation & non-JSON 404 resilience
      await assert.rejects(() => submitSupportRequest({ phone: '123' }), /định dạng/i);
      const supOk = await submitSupportRequest({ phone: '+84 938 134 576', source: 'login_page' });
      assert.equal(supOk.ok, true);
      assert.deepEqual(JSON.parse(calls[calls.length - 1].opts.body), {
        phone: '0938134576',
        name: '',
        note: '',
        source: 'login_page',
      });
      await assert.rejects(
        () => submitSupportRequest({ phone: '0999999999', source: 'signup_modal' }),
        /0938\.134\.576/
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('persists 2-level shipping fields in checkoutOrderTransaction and handles cancelStockInTransaction fallback + reversal', async () => {
    memDocs.clear();
    const user = { uid: 'uid_owner_tx', displayName: 'Chủ Shop', email: 'owner@gmail.com' };
    const wsId = 'uid_owner_tx_pos_ecom';
    memDocs.set(`webapp_workspaces/${wsId}/products/PRD-100001`, {
      id: 'PRD-100001',
      name: 'Áo thun',
      stock: 10,
      deductMode: 'finished',
    });

    const orderId = await checkoutOrderTransaction({
      user,
      wsId,
      cartItems: [{ id: 'PRD-100001', name: 'Áo thun', price: 150000, qty: 2 }],
      totals: { subtotal: 300000, discount: 0, surcharge: 0, total: 300000 },
      limits: { monthlyOrders: 1000, weeklyOrders: -1 },
      paymentMethod: 'cod',
      orderMode: 'delivery',
      channel: 'Tại quầy',
      carrier: 'GHTK',
      shippingProvince: 'TP. Hồ Chí Minh',
      shippingWard: 'Phường Bến Nghé',
      shippingAddressDetail: '123 Nguyễn Huệ',
      shippingAddress: '',
    });
    assert.match(orderId, /^POS-\d{6}$/);
    const savedOrder = memDocs.get(`webapp_workspaces/${wsId}/orders/${orderId}`);
    assert.equal(savedOrder.shippingProvince, 'TP. Hồ Chí Minh');
    assert.equal(savedOrder.shippingWard, 'Phường Bến Nghé');
    assert.equal(savedOrder.shippingAddressDetail, '123 Nguyễn Huệ');
    assert.equal(savedOrder.shippingAddress, '123 Nguyễn Huệ, Phường Bến Nghé, TP. Hồ Chí Minh');
    assert.equal(savedOrder.channel, 'Tại quầy');
    assert.equal(memDocs.get(`webapp_workspaces/${wsId}/products/PRD-100001`).stock, 8);

    // 1) Missing stock_ins doc (e.g. demo slip EXP-420003) returns not_found_fallback without throwing
    const fallbackRes = await cancelStockInTransaction({
      user,
      wsId,
      record: { id: 'EXP-420003', slipType: 'XUAT', productId: 'PRD-100001', qty: 2 },
    });
    assert.deepEqual(fallbackRes, { ok: true, mode: 'not_found_fallback' });

    // 2) Existing stock_ins doc performs idempotent reversal and returns firestore mode
    memDocs.set(`webapp_workspaces/${wsId}/stock_ins/EXP-900001`, {
      id: 'EXP-900001',
      slipType: 'XUAT',
      productId: 'PRD-100001',
      qty: 3,
      deltaQty: -3,
      status: 'active',
      stockRestored: false,
    });
    const fsRes = await cancelStockInTransaction({
      user,
      wsId,
      record: { id: 'EXP-900001', slipType: 'XUAT', productId: 'PRD-100001', qty: 3 },
    });
    assert.deepEqual(fsRes, { ok: true, mode: 'firestore' });
    assert.equal(memDocs.get(`webapp_workspaces/${wsId}/stock_ins/EXP-900001`).status, 'cancelled');
    assert.equal(memDocs.get(`webapp_workspaces/${wsId}/stock_ins/EXP-900001`).stockRestored, true);
    assert.equal(memDocs.get(`webapp_workspaces/${wsId}/products/PRD-100001`).stock, 11);

    await assert.rejects(
      () => cancelStockInTransaction({ user, wsId, record: { id: 'EXP-900001' } }),
      /ALREADY_CANCELLED/
    );
  });

  it('persists sessionPackages grant/redeem and ticket fields atomically in checkoutOrderTransaction', async () => {
    memDocs.clear();
    const user = { uid: 'uid_spa_tx', displayName: 'Chủ Spa', email: 'spa@gmail.com' };
    const wsId = 'uid_spa_tx_pos_spa_salon';
    memDocs.set(`webapp_workspaces/${wsId}/products/PRD-SPA-PKG`, {
      id: 'PRD-SPA-PKG',
      name: 'Liệu trình Chăm sóc da 5 buổi',
      stock: 10,
      sessionCount: 5,
      sessionValidityDays: 90,
      deductMode: 'finished',
    });

    let grantOutcome = null;
    const grantOrderId = await checkoutOrderTransaction({
      user,
      wsId,
      cartItems: [{ id: 'PRD-SPA-PKG', name: 'Liệu trình Chăm sóc da 5 buổi', price: 1500000, qty: 1 }],
      totals: { subtotal: 1500000, discount: 0, surcharge: 0, total: 1500000 },
      limits: { monthlyOrders: 1000, weeklyOrders: -1 },
      paymentMethod: 'vietqr',
      customerName: 'Chị Hương',
      customerPhone: '0901222333',
      ticketStatus: 'received',
      returnDate: '31/12/2026',
      returnTime: '17:30',
      conditionNotes: 'Da nhạy cảm, dùng serum dịu nhẹ',
      onResult: (res) => {
        grantOutcome = res;
      },
    });
    assert.equal(typeof grantOrderId, 'string');
    assert.match(grantOrderId, /^POS-\d{6}$/);
    assert.ok(grantOutcome && grantOutcome.customerId.startsWith('CUS-'));
    assert.equal(grantOutcome.sessionPackageSummary.length, 1);
    assert.equal(grantOutcome.sessionPackageSummary[0].action, 'grant');
    assert.equal(grantOutcome.sessionPackageSummary[0].totalSessions, 5);

    const grantOrder = memDocs.get(`webapp_workspaces/${wsId}/orders/${grantOrderId}`);
    assert.equal(grantOrder.customerId, grantOutcome.customerId);
    assert.equal(grantOrder.ticketStatus, 'received');
    assert.equal(grantOrder.returnDate, '31/12/2026');
    assert.equal(grantOrder.returnTime, '17:30');
    assert.equal(grantOrder.conditionNotes, 'Da nhạy cảm, dùng serum dịu nhẹ');
    assert.equal(grantOrder.sessionPackageSummary.length, 1);

    const createdPartner = memDocs.get(`webapp_workspaces/${wsId}/partners/${grantOutcome.customerId}`);
    assert.ok(createdPartner);
    assert.equal(createdPartner.sessionPackages.length, 1);
    const pkgId = createdPartner.sessionPackages[0].id;

    // 0đ redeem deducts 1 session without deducting product stock
    let redeemOutcome = null;
    const redeemOrderId = await checkoutOrderTransaction({
      user,
      wsId,
      customerId: grantOutcome.customerId,
      customerName: 'Chị Hương',
      customerPhone: '0901222333',
      cartItems: [
        {
          id: 'PRD-SPA-PKG',
          name: 'Sử dụng buổi: Liệu trình Chăm sóc da 5 buổi',
          price: 0,
          qty: 1,
          isSessionRedeem: true,
          sessionPackageId: pkgId,
        },
      ],
      totals: { subtotal: 0, discount: 0, surcharge: 0, total: 0 },
      limits: { monthlyOrders: 1000, weeklyOrders: -1 },
      paymentMethod: 'cash',
      onResult: (res) => {
        redeemOutcome = res;
      },
    });
    assert.match(redeemOrderId, /^POS-\d{6}$/);
    assert.equal(memDocs.get(`webapp_workspaces/${wsId}/products/PRD-SPA-PKG`).stock, 9);
    const updatedPartner = memDocs.get(`webapp_workspaces/${wsId}/partners/${grantOutcome.customerId}`);
    assert.equal(updatedPartner.sessionPackages[0].usedSessions, 1);
    assert.equal(redeemOutcome.sessionPackageSummary[0].remainingSessions, 4);

    // Over-redeeming beyond remaining sessions throws SESSION_PACKAGE_EXHAUSTED
    await assert.rejects(
      () =>
        checkoutOrderTransaction({
          user,
          wsId,
          customerId: grantOutcome.customerId,
          cartItems: [
            {
              id: 'PRD-SPA-PKG',
              price: 0,
              qty: 5,
              isSessionRedeem: true,
              sessionPackageId: pkgId,
            },
          ],
          totals: { subtotal: 0, discount: 0, surcharge: 0, total: 0 },
          limits: { monthlyOrders: 1000, weeklyOrders: -1 },
          paymentMethod: 'cash',
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );
  });

  it('XXI.5: generates sequential daily order IDs (POS-YYMMDD001), probes collisions, and persists terminal/service fields', async () => {
    const d = new Date(2026, 11, 31, 9, 15, 0); // 2026-12-31
    assert.equal(formatDailyOrderCode(d, 1), 'POS-261231001');
    assert.equal(formatDailyOrderCode(d, 42, 'DH'), 'DH-261231042');
    assert.equal(formatDailyOrderCode(d, 1005), 'POS-2612311005');

    const next1 = getNextDailyOrderCode([], d);
    assert.equal(next1, 'POS-261231001');

    const next3 = getNextDailyOrderCode(
      [
        { id: 'POS-261230999' }, // previous day ignored
        { id: 'POS-261231001' },
        { id: 'POS-261231002' },
        { id: 'DH-261231050' }, // other prefix ignored
      ],
      d,
      'POS'
    );
    assert.equal(next3, 'POS-261231003');

    // Transaction test with sequential preferredOrderId, collision probing, and terminal/service metadata
    memDocs.clear();
    const user = { uid: 'uid_seq_tx', displayName: 'Thu ngân Lan', email: 'lan@gmail.com' };
    const wsId = 'uid_seq_tx_pos_retail_fnb';
    memDocs.set(`webapp_workspaces/${wsId}/products/PRD-100001`, {
      id: 'PRD-100001',
      name: 'Cà phê sữa',
      stock: 50,
      deductMode: 'finished',
    });
    // Pre-populate POS-261231001 and POS-261231002 to simulate concurrent POS terminals
    memDocs.set(`webapp_workspaces/${wsId}/orders/POS-261231001`, { id: 'POS-261231001' });
    memDocs.set(`webapp_workspaces/${wsId}/orders/POS-261231002`, { id: 'POS-261231002' });

    const securedId = await checkoutOrderTransaction({
      user,
      wsId,
      cartItems: [{ id: 'PRD-100001', name: 'Cà phê sữa', price: 29000, qty: 1 }],
      totals: { subtotal: 29000, discount: 0, surcharge: 0, total: 29000 },
      limits: { monthlyOrders: 1500, weeklyOrders: -1 },
      paymentMethod: 'cash',
      preferredOrderId: 'POS-261231001',
      terminalId: 'pos02',
      branchCode: 'CN-01',
      serviceMode: 'takeaway',
      pagerNumber: '18',
    });
    assert.equal(securedId, 'POS-261231003');
    const saved = memDocs.get(`webapp_workspaces/${wsId}/orders/POS-261231003`);
    assert.equal(saved.id, 'POS-261231003');
    assert.equal(saved.terminalId, 'POS02');
    assert.equal(saved.branchCode, 'CN-01');
    assert.equal(saved.serviceMode, 'takeaway');
    assert.equal(saved.pagerNumber, '18');

    // Legacy fallback when preferredOrderId is omitted stays POS-\d{6}
    const legacyId = await checkoutOrderTransaction({
      user,
      wsId,
      cartItems: [{ id: 'PRD-100001', name: 'Cà phê sữa', price: 29000, qty: 1 }],
      totals: { subtotal: 29000, discount: 0, surcharge: 0, total: 29000 },
      limits: { monthlyOrders: 1500, weeklyOrders: -1 },
      paymentMethod: 'cash',
    });
    assert.match(legacyId, /^POS-\d{6}$/);
  });
});

describe('Phase IV M3: SidebarNav SX/DV gating across industries & v2.1.0 defaults', async () => {
  const fs = await import('node:fs');
  const sidebarPath = fileURLToPath(new URL('../components/SidebarNav.jsx', import.meta.url));
  const pricingPath = fileURLToPath(new URL('../components/PricingSection.jsx', import.meta.url));
  const bundled = await esbuildBundle({
    entryPoints: [sidebarPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const sidebarMod = await import(
    `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
  );
  const {
    buildSidebarGroups,
    canAccessNavTab,
    getPageTitleByTab,
    getProductOptionsLabel,
    FEATURE_NEW_BADGES_BY_VERSION,
    getNewFeatureBadgeSet,
  } = sidebarMod;

  const hasSidebarItem = (groups, itemId) =>
    groups.some((g) => g.items.some((it) => it.id === itemId));

  it('gates bookings (DV) and materials/production (SX) strictly by explicit businessTypes across all industries', () => {
    const targetIds = Array.from(
      new Set(['retail_fnb', 'restaurant', 'spa_salon', 'fashion', ...Object.keys(INDUSTRY_PRESETS)])
    );

    for (const indId of targetIds) {
      const preset = resolveIndustryPreset(indId);

      // 1. Commerce-only: neither bookings nor materials/production
      const tmOnlyCtx = { preset, industryId: indId, businessTypes: ['commerce'], roleMode: 'owner' };
      const tmGroups = buildSidebarGroups(tmOnlyCtx);
      assert.equal(hasSidebarItem(tmGroups, 'bookings'), false, `${indId} TM-only should hide bookings`);
      assert.equal(hasSidebarItem(tmGroups, 'materials'), false, `${indId} TM-only should hide materials`);
      assert.equal(canAccessNavTab('bookings', tmOnlyCtx), false, `${indId} TM-only canAccessNavTab(bookings)`);
      assert.equal(canAccessNavTab('materials', tmOnlyCtx), false, `${indId} TM-only canAccessNavTab(materials)`);
      assert.equal(canAccessNavTab('production', tmOnlyCtx), false, `${indId} TM-only canAccessNavTab(production)`);

      // 2. Commerce + Production (SX): materials shown, bookings hidden
      const sxCtx = { preset, industryId: indId, businessTypes: ['commerce', 'production'], roleMode: 'owner' };
      const sxGroups = buildSidebarGroups(sxCtx);
      assert.equal(hasSidebarItem(sxGroups, 'bookings'), false, `${indId} SX should hide bookings`);
      assert.equal(hasSidebarItem(sxGroups, 'materials'), true, `${indId} SX should show materials`);
      assert.equal(canAccessNavTab('bookings', sxCtx), false);
      assert.equal(canAccessNavTab('materials', sxCtx), true);
      assert.equal(canAccessNavTab('production', sxCtx), true);

      // 3. Commerce + Service (DV): bookings shown, materials hidden
      const dvCtx = { preset, industryId: indId, businessTypes: ['commerce', 'service'], roleMode: 'owner' };
      const dvGroups = buildSidebarGroups(dvCtx);
      assert.equal(hasSidebarItem(dvGroups, 'bookings'), true, `${indId} DV should show bookings`);
      assert.equal(hasSidebarItem(dvGroups, 'materials'), false, `${indId} DV should hide materials`);
      assert.equal(canAccessNavTab('bookings', dvCtx), true);
      assert.equal(canAccessNavTab('materials', dvCtx), false);
      assert.equal(canAccessNavTab('production', dvCtx), false);

      // 4. All 3 business types: both shown
      const allCtx = {
        preset,
        industryId: indId,
        businessTypes: ['commerce', 'production', 'service'],
        roleMode: 'owner',
      };
      const allGroups = buildSidebarGroups(allCtx);
      assert.equal(hasSidebarItem(allGroups, 'bookings'), true);
      assert.equal(hasSidebarItem(allGroups, 'materials'), true);
      assert.equal(canAccessNavTab('bookings', allCtx), true);
      assert.equal(canAccessNavTab('materials', allCtx), true);
      assert.equal(canAccessNavTab('production', allCtx), true);
    }
  });

  it('preserves backward compatibility when businessTypes is omitted for F&B and hasBom industries', () => {
    for (const fnbInd of ['retail_fnb', 'restaurant', 'coffee_tea', 'central_kitchen']) {
      const preset = resolveIndustryPreset(fnbInd);
      const omittedCtx = { preset, industryId: fnbInd, roleMode: 'owner' };
      const groups = buildSidebarGroups(omittedCtx);
      assert.equal(hasSidebarItem(groups, 'bookings'), true, `${fnbInd} omitted should keep bookings`);
      assert.equal(canAccessNavTab('bookings', omittedCtx), true);
      assert.equal(hasSidebarItem(groups, 'materials'), Boolean(preset.hasBom));
      assert.equal(canAccessNavTab('materials', omittedCtx), Boolean(preset.hasBom));
    }

    const fashionPreset = resolveIndustryPreset('fashion');
    const fashionOmitted = { preset: fashionPreset, industryId: 'fashion', roleMode: 'owner' };
    assert.equal(hasSidebarItem(buildSidebarGroups(fashionOmitted), 'bookings'), true);
    assert.equal(hasSidebarItem(buildSidebarGroups(fashionOmitted), 'materials'), true);

    const spaPreset = resolveIndustryPreset('spa_salon');
    const spaOmitted = { preset: spaPreset, industryId: 'spa_salon', roleMode: 'owner' };
    assert.equal(hasSidebarItem(buildSidebarGroups(spaOmitted), 'bookings'), true);
    assert.equal(hasSidebarItem(buildSidebarGroups(spaOmitted), 'materials'), Boolean(spaPreset.hasBom));
  });

  it('uses current semver / v2.1.0 defaults in SidebarNav, PricingSection, and package.json', async () => {
    const pkg = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8'));
    const pkgCoreVersion = `v${String(pkg.version || '').replace(/^v/i, '')}`;
    const { CORE_VERSION: appCoreVersion } = await import('./appVersion.js');
    const sidebarSrc = fs.readFileSync(sidebarPath, 'utf8');
    const pricingSrc = fs.readFileSync(pricingPath, 'utf8');
    assert.equal(appCoreVersion, pkgCoreVersion);
    assert.equal(sidebarSrc.includes("'v2.1.0'") || sidebarSrc.includes(`'${pkgCoreVersion}'`), true);
    assert.equal(sidebarSrc.includes("'v1.2.0'"), false);
    assert.equal(pricingSrc.includes("coreVersion = 'v2.1.0'") || pricingSrc.includes(`coreVersion = '${pkgCoreVersion}'`), true);
    assert.equal(pricingSrc.includes("industryVersion = 'v2.1.0'") || pricingSrc.includes(`industryVersion = '${pkgCoreVersion}'`), true);
    assert.equal(pricingSrc.includes("coreVersion || 'v2.1.0'") || pricingSrc.includes(`coreVersion || '${pkgCoreVersion}'`), true);
    assert.equal(pricingSrc.includes("industryVersion || 'v2.1.0'") || pricingSrc.includes(`industryVersion || '${pkgCoreVersion}'`), true);
    assert.equal(pricingSrc.includes("'v1.2.0'"), false);
  });

  it('dynamically switches product_options label between F&B and non-F&B industries', () => {
    for (const fnbInd of ['retail_fnb', 'restaurant', 'coffee_tea', 'central_kitchen']) {
      assert.equal(getProductOptionsLabel(fnbInd), 'Size & Topping');
      const groups = buildSidebarGroups({ industryId: fnbInd, preset: { id: fnbInd }, roleMode: 'owner' });
      const optItem = groups.find((g) => g.id === 'goods')?.items.find((it) => it.id === 'product_options');
      assert.equal(optItem?.label, 'Size & Topping');
      assert.equal(getPageTitleByTab({ tab: 'product_options', industryId: fnbInd }), 'Size & Topping');
    }

    for (const nonFnbInd of ['ecom', 'fashion', 'grocery', 'spa_salon']) {
      assert.equal(getProductOptionsLabel(nonFnbInd), 'Biến thể & Tùy chọn');
      const groups = buildSidebarGroups({ industryId: nonFnbInd, preset: { id: nonFnbInd }, roleMode: 'owner' });
      const optItem = groups.find((g) => g.id === 'goods')?.items.find((it) => it.id === 'product_options');
      assert.equal(optItem?.label, 'Biến thể & Tùy chọn');
      assert.equal(getPageTitleByTab({ tab: 'product_options', industryId: nonFnbInd }), 'Biến thể & Tùy chọn');
    }
  });

  it('returns version-driven Mới badges for v2.1.0 and drops them on newer versions', () => {
    assert.deepEqual(FEATURE_NEW_BADGES_BY_VERSION, { 'v2.1.0': ['orders', 'settings'] });
    const v21Badges = getNewFeatureBadgeSet('v2.1.0');
    assert.equal(v21Badges.has('orders'), true);
    assert.equal(v21Badges.has('settings'), true);
    assert.equal(v21Badges.has('inventory'), false);

    const v22Badges = getNewFeatureBadgeSet('v2.2.0');
    assert.equal(v22Badges.size, 0);
    assert.equal(v22Badges.has('orders'), false);
    assert.equal(v22Badges.has('settings'), false);

    const v20Badges = getNewFeatureBadgeSet('v2.0.0');
    assert.equal(v20Badges.size, 0);
  });

  it('provides dedicated SpotlightTour steps for settings_shipping', async () => {
    const tourPath = fileURLToPath(new URL('../components/SpotlightTour.jsx', import.meta.url));
    const tourBundled = await esbuildBundle({
      entryPoints: [tourPath],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
    });
    const tourMod = await import(
      `data:text/javascript;base64,${Buffer.from(tourBundled.outputFiles[0].text).toString('base64')}`
    );
    const steps = tourMod.getTourStepsForContext('settings_shipping', 'owner');
    assert.equal(Array.isArray(steps), true);
    assert.ok(steps.length >= 3);
    assert.ok(steps.some((s) => /token/i.test(s.title) || /token/i.test(s.desc)));
    assert.ok(steps.some((s) => /kho lấy hàng/i.test(s.title) || /kho lấy hàng/i.test(s.desc)));
    assert.ok(steps.some((s) => /webhook/i.test(s.title) || /webhook/i.test(s.desc)));
  });

  it('searches Vietnamese provinces accent-insensitively and via merged/colloquial aliases', () => {
    assert.equal(PROVINCE_SEARCH_ALIASES['sai gon'], 'TP. Hồ Chí Minh');
    assert.equal(PROVINCE_SEARCH_ALIASES['da lat'], 'Lâm Đồng');
    assert.equal(searchProvincesLevel2('').length, 34);
    assert.ok(searchProvincesLevel2('sai gon').includes('TP. Hồ Chí Minh'));
    assert.ok(searchProvincesLevel2('thu duc').includes('TP. Hồ Chí Minh'));
    assert.ok(searchProvincesLevel2('da lat').includes('Lâm Đồng'));
    assert.ok(searchProvincesLevel2('nha trang').includes('Khánh Hòa'));
    assert.ok(searchProvincesLevel2('vung tau').includes('TP. Hồ Chí Minh'));
    assert.ok(searchProvincesLevel2('ha tay').includes('Hà Nội'));
    assert.ok(searchProvincesLevel2('hue').includes('Huế'));
    assert.ok(searchProvincesLevel2('binh duong').includes('TP. Hồ Chí Minh'));
    assert.ok(searchProvincesLevel2('ho chi minh').includes('TP. Hồ Chí Minh'));
  });

  it('resolves ISO week info and deterministic OWN-XXXXXX / EMP-XXXXXX member codes', () => {
    const w53 = resolveWeekIsoInfo(new Date(2026, 11, 28));
    assert.deepEqual(w53, {
      weekKey: '2026-W53',
      weekNumber: 53,
      year: 2026,
      weekLabel: '53/2026',
    });

    const w1 = resolveWeekIsoInfo(new Date(2026, 0, 1));
    assert.equal(w1.weekKey, '2026-W01');
    assert.equal(w1.weekNumber, 1);
    assert.equal(w1.year, 2026);
    assert.equal(w1.weekLabel, '1/2026');

    assert.equal(formatOwnerCode(''), '');
    assert.equal(formatOwnerCode(null), '');
    const own1 = formatOwnerCode('firebase_uid_abc_123');
    const own2 = formatOwnerCode('firebase_uid_abc_123');
    const ownOther = formatOwnerCode('firebase_uid_xyz_999');
    assert.match(own1, /^OWN-\d{6}$/);
    assert.equal(own1, own2);
    assert.notEqual(own1, ownOther);

    assert.equal(resolveMemberDisplayCode({ roleMode: 'owner', uid: 'firebase_uid_abc_123' }), own1);
    assert.equal(
      resolveMemberDisplayCode({ roleMode: 'manager', uid: 'u2', staffRecord: { id: 'EMP-100001' } }),
      'EMP-100001'
    );
    assert.equal(
      resolveMemberDisplayCode({ roleMode: 'staff', uid: 'u3', staffRecord: { id: 'EMP-100002' } }),
      'EMP-100002'
    );
    assert.equal(resolveMemberDisplayCode({ roleMode: 'staff', uid: 'u3', staffRecord: null }), '');
  });

  it('reverses stock quantities accurately when cancelling NHAP, XUAT, and KIEM_KE slips and excludes cancelled rows from PnL', () => {
    assert.equal(computeStockCancelReversal({ slipType: 'NHAP', qty: 10, deltaQty: 10 }, 25), 15);
    assert.equal(computeStockCancelReversal({ slipType: 'NHAP', qty: 10 }, 6), 0);
    assert.equal(computeStockCancelReversal({ slipType: 'XUAT', qty: 4, deltaQty: -4 }, 12), 16);
    assert.equal(computeStockCancelReversal({ slipType: 'XUAT', qty: 5 }, 10), 15);
    assert.equal(computeStockCancelReversal({ slipType: 'KIEM_KE', diffQty: 3, deltaQty: 3 }, 20), 17);
    assert.equal(computeStockCancelReversal({ slipType: 'KIEM_KE', diffQty: -4, deltaQty: -4 }, 10), 14);

    const todayIso = new Date().toISOString().slice(0, 10);
    const fin = summarizePeriodFinancials({
      orders: [
        { id: 'POS-1', date: todayIso, total: 200000, status: 'paid', items: [] },
        { id: 'POS-2', date: todayIso, total: 500000, status: 'paid', shippingStatus: 'cancelled', items: [] },
      ],
      cashbook: [
        { id: 'TXN-1', date: todayIso, type: 'out', amount: 50000, includeInPnl: true, status: 'active' },
        { id: 'TXN-2', date: todayIso, type: 'out', amount: 90000, includeInPnl: true, status: 'cancelled' },
      ],
      products: [],
      period: '7d',
    });
    assert.equal(fin.orderTotal, 200000);
    assert.equal(fin.totalOut, 50000);
    assert.equal(fin.netCashflow, 150000);
  });
});

describe('Phase XVII & XVIII M1 helpers (legacy address parser, loadPromotions filter, paper size resolver)', () => {
  it('parses 2-level and legacy 3-level Vietnamese shipping addresses cleanly', () => {
    assert.deepEqual(
      parseLegacyShippingAddress('123 Nguyễn Huệ, Phường Bến Nghé, TP. Hồ Chí Minh'),
      {
        shippingProvince: 'TP. Hồ Chí Minh',
        shippingWard: 'Phường Bến Nghé',
        shippingAddressDetail: '123 Nguyễn Huệ',
      }
    );

    assert.deepEqual(
      parseLegacyShippingAddress('45 Lê Văn Sỹ, Phường 1 (Quận 3), Sài Gòn'),
      {
        shippingProvince: 'TP. Hồ Chí Minh',
        shippingWard: 'Phường 1 (Quận 3)',
        shippingAddressDetail: '45 Lê Văn Sỹ',
      }
    );

    assert.deepEqual(
      parseLegacyShippingAddress('123 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM'),
      {
        shippingProvince: 'TP. Hồ Chí Minh',
        shippingWard: 'Phường Bến Nghé',
        shippingAddressDetail: '123 Nguyễn Huệ',
      }
    );

    assert.deepEqual(
      parseLegacyShippingAddress('Phường Bến Nghé, TP. Hồ Chí Minh'),
      {
        shippingProvince: 'TP. Hồ Chí Minh',
        shippingWard: 'Phường Bến Nghé',
        shippingAddressDetail: '',
      }
    );

    assert.deepEqual(
      parseLegacyShippingAddress('Số 8 Tràng Tiền, Hà Nội'),
      {
        shippingProvince: 'Hà Nội',
        shippingWard: '',
        shippingAddressDetail: 'Số 8 Tràng Tiền',
      }
    );

    assert.deepEqual(
      parseLegacyShippingAddress('Số 5 đường ABC'),
      {
        shippingProvince: '',
        shippingWard: '',
        shippingAddressDetail: 'Số 5 đường ABC',
      }
    );

    assert.equal(
      extractAddressDetailFromFull('123 Nguyễn Huệ, Lầu 2, Phường Bến Nghé, TP. Hồ Chí Minh', 'Phường Bến Nghé', 'TP. Hồ Chí Minh'),
      '123 Nguyễn Huệ, Lầu 2'
    );
    assert.equal(
      extractAddressDetailFromFull('Phường Bến Nghé, TP. Hồ Chí Minh', 'Phường Bến Nghé', 'TP. Hồ Chí Minh'),
      ''
    );
  });

  it('excludes cancelled promotions by default in loadPromotions and includes them when requested', () => {
    const promos = [
      { id: 'PRM-1', label: 'Đang chạy', active: true },
      { id: 'PRM-2', label: 'Tạm tắt', active: false },
      { id: 'PRM-3', label: 'Đã hủy', active: false, status: 'cancelled' },
    ];
    assert.deepEqual(
      loadPromotions('ws_promo_filter', { promotions: promos }).map((p) => p.id),
      ['PRM-1', 'PRM-2']
    );
    assert.deepEqual(
      loadPromotions('ws_promo_filter', { promotions: promos }, { includeCancelled: true }).map((p) => p.id),
      ['PRM-1', 'PRM-2', 'PRM-3']
    );

    const origLs = globalThis.localStorage;
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    };
    try {
      store.set('fdl_pos_promotions_ws_ls_promo', JSON.stringify(promos));
      assert.deepEqual(
        loadPromotions('ws_ls_promo', null).map((p) => p.id),
        ['PRM-1', 'PRM-2']
      );
      assert.deepEqual(
        loadPromotions('ws_ls_promo', null, { includeCancelled: true }).map((p) => p.id),
        ['PRM-1', 'PRM-2', 'PRM-3']
      );
    } finally {
      globalThis.localStorage = origLs;
    }
  });

  it('resolves per-document-type print paper sizes with proper precedence and backward-compatible fallbacks', () => {
    assert.equal(DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.sales_receipt, 'K80');
    assert.equal(DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.delivery, 'A6');
    assert.equal(DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.cash_in, 'A5');

    const origLs = globalThis.localStorage;
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    };
    try {
      store.set('fdl_pos_print_paper_sizes_by_type', JSON.stringify({ delivery: 'A5', cash_in: 'K80' }));
      const ws = {
        printPaperSize: 'K58',
        printPaperSizesByType: { sales_receipt: 'A4', delivery: 'K80' },
      };

      // 1. explicitOverride wins
      assert.equal(resolvePaperSizeForDocType('sales_receipt', ws, 'K58'), 'K58');
      // 2. workspace.printPaperSizesByType wins over localStorage and defaults
      assert.equal(resolvePaperSizeForDocType('sales_receipt', ws, ''), 'A4');
      assert.equal(resolvePaperSizeForDocType('delivery', ws, ''), 'K80');
      // 3. localStorage wins over defaults when workspace has no override for docType
      assert.equal(resolvePaperSizeForDocType('cash_in', ws, ''), 'K80');
      // 4. DEFAULT_PRINT_PAPER_SIZES_BY_TYPE wins when neither ws nor localStorage has docType
      assert.equal(resolvePaperSizeForDocType('stock_in', ws, ''), 'A5');
      // 5. Legacy printPaperSize fallback for unknown docType, then K80
      assert.equal(resolvePaperSizeForDocType('unknown_doc', ws, ''), 'K58');
      assert.equal(resolvePaperSizeForDocType('unknown_doc', null, ''), 'K80');

      store.clear();
      assert.equal(resolvePaperSizeForDocType('delivery', {}, ''), 'A6');
    } finally {
      globalThis.localStorage = origLs;
    }
  });
});

describe('Phase XVI.3, XXVII & VII.1: 29 L1 6-month demo datasets, demo ID matching & preset/catalog resolution', () => {
  it('generates 6-month demo records across 8 Cores for all 29 L1 groups with valid isDemoRecordId prefixes', () => {
    assert.equal(INDUSTRY_CATEGORIES_L1.length, 29);

    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      const ds = getDemoDataset(l1.id);
      const extra = getExtraDemoCollections(l1.id);

      const coreCollections = [
        ['products', 'product', ds.products, 15],
        ['orders', 'order', ds.orders, 150],
        ['cashbook', 'cashbook', ds.cashbook, 35],
        ['partners', 'partner', extra.partners, 15],
        ['stockIns', 'stockIn', ds.stockIns, 12],
        ['staff', 'staff', ds.staff, 3],
        ['shifts', 'shift', ds.shifts, 18],
        ['attendance', 'attendance', ds.attendance, 6],
        ['bookings', 'booking', extra.bookings, 3],
        ['combos', 'combo', extra.combos, 3],
        ['promotions', 'promotion', extra.promotions, 4],
      ];

      let totalCoreRecords = 0;
      for (const [label, kind, rows, minExpected] of coreCollections) {
        assert.ok(Array.isArray(rows) && rows.length >= minExpected, `${l1.id} ${label} count (${rows?.length})`);
        totalCoreRecords += rows.length;
        for (const row of rows) {
          assert.ok(row?.id, `${l1.id} ${label} row missing id`);
          assert.equal(
            isDemoRecordId(row.id, kind),
            true,
            `${l1.id} ${label} id "${row.id}" failed isDemoRecordId(..., '${kind}')`
          );
        }
      }

      assert.ok(
        totalCoreRecords >= 250 && totalCoreRecords <= 330,
        `${l1.id} 8-Core 6-month demo record count expected 250..330, got ${totalCoreRecords}`
      );
    }

    for (const priorityId of ['retail_fnb', 'restaurant']) {
      const ds = getDemoDataset(priorityId);
      const extra = getExtraDemoCollections(priorityId);
      assert.ok(ds.products.length >= 25 && ds.products.length <= 40, `${priorityId} products 25..40`);
      assert.ok(ds.products.some((p) => Boolean(p.isMaterial) || String(p.id).startsWith('MAT-')), `${priorityId} has MAT- materials`);
      assert.ok(ds.products.some((p) => Boolean(p.isSemiFinished) && Array.isArray(p.recipe) && p.recipe.length > 0), `${priorityId} has SEM- BOM`);
      assert.equal(ds.orders.length, 150, `${priorityId} 6-month orders === 150`);
      assert.ok(ds.orders.some((o) => Number(o.platformFee || 0) > 0), `${priorityId} has platformFee > 0 order`);
      assert.equal(ds.cashbook.length, 35, `${priorityId} 6-month cashbook === 35`);
      const outCategories = ds.cashbook.filter((c) => c.type === 'out').map((c) => String(c.category || '').toLowerCase());
      assert.ok(outCategories.some((c) => c.includes('nhập hàng')), `${priorityId} has Nhập hàng expense`);
      assert.ok(outCategories.some((c) => c.includes('lương') || c.includes('nhân viên')), `${priorityId} has Lương expense`);
      assert.ok(outCategories.some((c) => c.includes('mặt bằng') || c.includes('thuê')), `${priorityId} has Mặt bằng expense`);
      assert.ok(
        outCategories.some((c) => c.includes('phí sàn') || c.includes('chiết khấu kênh') || c.includes('shopee') || c.includes('tiktok')),
        `${priorityId} has Phí sàn expense`
      );
      assert.ok(outCategories.some((c) => !c.includes('nhập hàng') && !c.includes('lương') && !c.includes('nhân viên') && !c.includes('mặt bằng') && !c.includes('thuê') && !c.includes('phí sàn') && !c.includes('chiết khấu kênh')), `${priorityId} has Khác expense`);
      assert.ok(extra.partners.length >= 15 && extra.partners.length <= 25, `${priorityId} partners 15..25`);
      assert.ok(extra.partners.some((p) => String(p.id).startsWith('SUP-910')), `${priorityId} has SUP-910xxx supplier`);
      assert.equal(ds.stockIns.length, 12, `${priorityId} 6-month stockIns === 12`);
      assert.equal(ds.shifts.length, 18, `${priorityId} 6-month shifts === 18`);
      const hrCount = ds.staff.length + ds.shifts.length + ds.attendance.length;
      assert.ok(hrCount >= 24 && hrCount <= 32, `${priorityId} 6-month HR+shifts 24..32, got ${hrCount}`);
      assert.ok(ds.shifts.some((s) => s.status === 'open'), `${priorityId} has an open shift`);
      const marketingCount = extra.bookings.length + extra.combos.length + extra.promotions.length;
      assert.ok(marketingCount >= 6 && marketingCount <= 12, `${priorityId} bookings+combos+promotions 6..12, got ${marketingCount}`);
    }

    // All 29 L1 keys seeded directly in SEED_CATALOG_27 + demo partners & ticket/session seeds
    assert.equal(SEEDED_INDUSTRY_KEYS.length, 29);
    assert.equal(isDemoRecordId('CUS-910001', 'partner'), true);
    assert.equal(isDemoRecordId('SUP-910001', 'partner'), true);
    assert.equal(isDemoRecordId('CUS-482910', 'partner'), false);
    assert.equal(isDemoRecordId('SUP-482910', 'partner'), false);
    assert.equal(isDemoRecordId('PRM-910001', 'promotion'), true);
    assert.equal(isDemoRecordId('PRM-100001', 'promotion'), true);
    assert.equal(isDemoRecordId('PRM-482910', 'promotion'), false);
    assert.equal(isDemoRecordId('CMB-910001', 'combo'), true);
    assert.equal(isDemoRecordId('CMB-482910', 'combo'), false);
    assert.equal(isDemoRecordId('EMP-100004', 'staff'), true);
    assert.equal(isDemoRecordId('EMP-200004', 'staff'), true);

    const laundryDs = getDemoDataset('laundry_cleaning');
    assert.ok(laundryDs.orders.some((o) => o.ticketStatus && o.returnDate && o.conditionNotes));
    const eduExtra = getExtraDemoCollections('education_tutoring');
    assert.ok(eduExtra.partners.some((p) => Array.isArray(p.sessionPackages) && p.sessionPackages.length > 0));
  });

  it('resolves presets (including IND-XXXXXX codes) and default catalogs cleanly for all 29 L1 groups and custom industries', () => {
    assert.equal(resolveIndustryPreset('IND-594820').id, 'restaurant');
    assert.equal(resolveIndustryPreset('IND-482910').id, 'retail_fnb');
    assert.equal(resolveIndustryPreset('ind-594820').id, 'restaurant');

    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      const preset = resolveIndustryPreset(l1.id);
      assert.equal(preset.id, l1.id);
      assert.equal(resolveIndustryPreset(l1.indCode).id, l1.id, `${l1.indCode} should resolve to ${l1.id}`);
      assert.equal(preset.enableRecipe, true);
      assert.equal(preset.enableShifts, true);
      assert.equal(preset.hasBom, true);
      assert.ok(preset.defaultShopName);
      assert.ok(preset.posLabel);

      const catalogs = getDefaultCatalogs(l1.id, { accountNo: '0123456789', bankShort: 'VCB' });
      assert.ok(Array.isArray(catalogs.productCategories) && catalogs.productCategories.length >= 3, `${l1.id} productCategories`);
      assert.ok(Array.isArray(catalogs.salesChannels) && catalogs.salesChannels.length >= 3, `${l1.id} salesChannels`);
      assert.ok(Array.isArray(catalogs.paymentMethods) && catalogs.paymentMethods.length >= 4, `${l1.id} paymentMethods`);
      assert.ok(Array.isArray(catalogs.warehouses) && catalogs.warehouses.length >= 1, `${l1.id} warehouses`);
    }

    const customOnly = resolveIndustryPreset('custom', '  Tiệm Sửa Đồng Hồ Cổ  ');
    assert.equal(customOnly.name, 'Tiệm Sửa Đồng Hồ Cổ');
    assert.equal(customOnly.defaultShopName, 'Tiệm Sửa Đồng Hồ Cổ');
    assert.equal(customOnly.isCustom, true);
    assert.equal(customOnly.customIndustryName, 'Tiệm Sửa Đồng Hồ Cổ');
    const customCatalogs = getDefaultCatalogs('custom', {});
    assert.ok(Array.isArray(customCatalogs.productCategories) && customCatalogs.productCategories.length >= 3);
    assert.ok(Array.isArray(customCatalogs.salesChannels) && customCatalogs.salesChannels.length >= 3);

    const l1WithCustom = resolveIndustryPreset('fashion', 'Boutique Áo Dài Thiết Kế');
    assert.equal(l1WithCustom.id, 'fashion');
    assert.equal(l1WithCustom.name, 'Boutique Áo Dài Thiết Kế');
    assert.equal(l1WithCustom.isCustom, true);
    assert.equal(l1WithCustom.customIndustryName, 'Boutique Áo Dài Thiết Kế');
  });
});

describe('PHASE XXI: 7 Usage Meters, 80% Warning Threshold, Expiry Meta & 2-Tier Bonus Months', () => {
  it('exports exact threshold constants and builds all 7 usage meters with 80%/100% status', () => {
    assert.equal(USAGE_WARNING_THRESHOLD_PCT, 80);
    assert.equal(EXPIRY_WARNING_DAYS, 7);

    const meters = buildUsageMeters({
      limits: PLAN_LIMITS.free,
      productsCount: 160, // 80% of 200 -> isWarning: true
      monthlyOrdersCount: 1500, // 100% of 1500 -> isExhausted: true
      staffCount: 0,
      devicesCount: 2,
      branchesCount: 1,
      warehousesCount: 1,
      proActionsCount: 24, // 80% of 30 -> isWarning: true
      entitlement: { extraStaff: 1, extraBranches: 2, extraWarehouses: 1 },
    });

    assert.deepEqual(
      meters.map((m) => m.key),
      ['products', 'orders', 'staff', 'devices', 'branches', 'warehouses', 'exports']
    );
    assert.equal(meters[0].label, 'Sản phẩm & NVL');
    assert.equal(meters[0].pct, 80);
    assert.equal(meters[0].isWarning, true);
    assert.equal(meters[0].isExhausted, false);

    assert.equal(meters[1].pct, 100);
    assert.equal(meters[1].isWarning, false);
    assert.equal(meters[1].isExhausted, true);

    assert.equal(meters[2].extraNote, '+1 đã mua thêm');
    assert.equal(meters[3].extraNote, 'Chủ tối đa 3 máy • Nhân viên 1 máy/tài khoản');
    assert.equal(meters[4].extraNote, '+2 đã mua thêm');
    assert.equal(meters[5].extraNote, '+1 đã mua thêm');

    assert.equal(meters[6].pct, 80);
    assert.equal(meters[6].isWarning, true);

    // Exact 80% boundary check: 159/200 (79.5%) must NOT warn, 160/200 (80.0%) MUST warn
    const boundaryBelow = buildUsageMeters({
      limits: PLAN_LIMITS.free,
      productsCount: 159,
    });
    assert.equal(boundaryBelow[0].isWarning, false);
    assert.equal(boundaryBelow[0].isExhausted, false);

    const boundaryAt = buildUsageMeters({
      limits: PLAN_LIMITS.free,
      productsCount: 160,
    });
    assert.equal(boundaryAt[0].isWarning, true);
    assert.equal(boundaryAt[0].isExhausted, false);

    const proMeters = buildUsageMeters({
      limits: PLAN_LIMITS.pro,
      productsCount: 100,
      monthlyOrdersCount: 500,
      staffCount: 10,
      devicesCount: 20,
      branchesCount: 1,
      warehousesCount: 1,
      proActionsCount: 999,
    });
    assert.equal(proMeters[3].pct, 15);
    assert.equal(proMeters[3].isWarning, false);
    assert.equal(proMeters[3].isExhausted, false);
    assert.equal(proMeters[6].pct, 15);
    assert.equal(proMeters[6].isExhausted, false);
  });

  it('computes getPlanExpiryMeta across lifetime, unlimited, ok, warn (<=7d), danger (<=3d), and expired', () => {
    const nowMs = new Date('2026-12-29T00:00:00Z').getTime();

    assert.equal(getPlanExpiryMeta('lifetime_pro', {}, nowMs).kind, 'lifetime');
    assert.equal(getPlanExpiryMeta('free', {}, nowMs).kind, 'unlimited');
    assert.equal(getPlanExpiryMeta('free', {}, nowMs).label, 'Đang sử dụng');
    assert.notEqual(getPlanExpiryMeta('free', {}, nowMs).label, 'Không giới hạn ngày');
    assert.equal(getPlanExpiryMeta('free', {}, nowMs).isExpiringSoon, false);

    const okMeta = getPlanExpiryMeta('go', { expiresAt: '2027-01-20T00:00:00Z' }, nowMs);
    assert.equal(okMeta.kind, 'ok');
    assert.equal(okMeta.daysLeft, 22);
    assert.equal(okMeta.isExpiringSoon, false);

    const warnMeta = getPlanExpiryMeta('plus', { expiresAt: { seconds: Math.floor((nowMs + 5 * 86400000) / 1000) } }, nowMs);
    assert.equal(warnMeta.kind, 'warn');
    assert.equal(warnMeta.daysLeft, 5);
    assert.equal(warnMeta.isExpiringSoon, true);

    const dangerMeta = getPlanExpiryMeta('pro', { expiresAt: new Date(nowMs + 2 * 86400000).toISOString() }, nowMs);
    assert.equal(dangerMeta.kind, 'danger');
    assert.equal(dangerMeta.daysLeft, 2);
    assert.equal(dangerMeta.isExpiringSoon, true);

    const expiredMeta = getPlanExpiryMeta('go', { expiresAt: '2026-12-20T00:00:00Z' }, nowMs);
    assert.equal(expiredMeta.kind, 'expired');
    assert.equal(expiredMeta.daysLeft, 0);
    assert.equal(expiredMeta.isExpiringSoon, true);
  });

  it('calculates 2-tier subscription bonus months accurately (3m/6m/12m x first-time vs repeat vs disabled)', () => {
    // First-time paid order with default +1 month bonus
    assert.deepEqual(calculateSubscriptionMonths({ cycleId: '3month', isFirstPaidOrder: true, firstTimeBonusMonths: 1 }), {
      paidMonths: 3,
      cycleBonusMonths: 0,
      firstTimeBonusMonths: 1,
      totalMonths: 4,
      durationDays: 120,
    });
    assert.deepEqual(calculateSubscriptionMonths({ cycleId: '6month', isFirstPaidOrder: true, firstTimeBonusMonths: 1 }), {
      paidMonths: 6,
      cycleBonusMonths: 1,
      firstTimeBonusMonths: 1,
      totalMonths: 8,
      durationDays: 240,
    });
    assert.deepEqual(calculateSubscriptionMonths({ cycleId: 'yearly', isFirstPaidOrder: true, firstTimeBonusMonths: 1 }), {
      paidMonths: 12,
      cycleBonusMonths: 2,
      firstTimeBonusMonths: 1,
      totalMonths: 15,
      durationDays: 450,
    });

    // Repeat renewal -> no firstTimeBonusMonths
    assert.deepEqual(calculateSubscriptionMonths({ cycleId: '6month', isFirstPaidOrder: false, firstTimeBonusMonths: 1 }), {
      paidMonths: 6,
      cycleBonusMonths: 1,
      firstTimeBonusMonths: 0,
      totalMonths: 7,
      durationDays: 210,
    });

    // Admin disabled first-time bonus (0)
    assert.deepEqual(calculateSubscriptionMonths({ cycleId: '12month', isFirstPaidOrder: true, firstTimeBonusMonths: 0 }), {
      paidMonths: 12,
      cycleBonusMonths: 2,
      firstTimeBonusMonths: 0,
      totalMonths: 14,
      durationDays: 420,
    });
  });

  it('handles buildUsageMeters and getPlanExpiryMeta exact boundary values (0%, 79%, 80%, 100%, -1, daysLeft=0/1/3/7/8)', () => {
    const m0 = buildUsageMeters({ limits: PLAN_LIMITS.free, productsCount: 0, monthlyOrdersCount: -5 });
    assert.equal(m0[0].pct, 0);
    assert.equal(m0[0].isWarning, false);
    assert.equal(m0[0].isExhausted, false);
    assert.equal(m0[1].used, 0);
    assert.equal(m0[1].pct, 0);

    const m79 = buildUsageMeters({ limits: PLAN_LIMITS.free, productsCount: 158 }); // 79% of 200
    assert.equal(m79[0].pct, 79);
    assert.equal(m79[0].isWarning, false);
    assert.equal(m79[0].isExhausted, false);

    const m99 = buildUsageMeters({ limits: PLAN_LIMITS.free, productsCount: 198 }); // 99% of 200
    assert.equal(m99[0].pct, 99);
    assert.equal(m99[0].isWarning, true);
    assert.equal(m99[0].isExhausted, false);

    const mOver = buildUsageMeters({ limits: { ...PLAN_LIMITS.free, maxStaff: 0 }, productsCount: 250, staffCount: 1 });
    assert.equal(mOver[0].pct, 100);
    assert.equal(mOver[0].isWarning, false);
    assert.equal(mOver[0].isExhausted, true);
    assert.equal(mOver[2].pct, 100);
    assert.equal(mOver[2].isExhausted, true);

    const nowMs = new Date('2026-12-29T00:00:00Z').getTime();
    const atZero = getPlanExpiryMeta('go', { expiresAt: new Date(nowMs).toISOString() }, nowMs);
    assert.equal(atZero.kind, 'expired');
    assert.equal(atZero.daysLeft, 0);
    assert.equal(atZero.isExpiringSoon, true);

    const atOne = getPlanExpiryMeta('go', { expiresAt: new Date(nowMs + 86400000).toISOString() }, nowMs);
    assert.equal(atOne.kind, 'danger');
    assert.equal(atOne.daysLeft, 1);
    assert.equal(atOne.isExpiringSoon, true);

    const atThree = getPlanExpiryMeta('go', { expiresAt: new Date(nowMs + 3 * 86400000).toISOString() }, nowMs);
    assert.equal(atThree.kind, 'danger');
    assert.equal(atThree.daysLeft, 3);
    assert.equal(atThree.isExpiringSoon, true);

    const atSeven = getPlanExpiryMeta('plus', { expiresAt: new Date(nowMs + 7 * 86400000).toISOString() }, nowMs);
    assert.equal(atSeven.kind, 'warn');
    assert.equal(atSeven.daysLeft, 7);
    assert.equal(atSeven.isExpiringSoon, true);

    const atEight = getPlanExpiryMeta('plus', { expiresAt: new Date(nowMs + 8 * 86400000).toISOString() }, nowMs);
    assert.equal(atEight.kind, 'ok');
    assert.equal(atEight.daysLeft, 8);
    assert.equal(atEight.isExpiringSoon, false);
  });

  it('isolates per-account device concurrency between owner (3 Free / 4 Paid) and staff/manager (1 across all tiers)', () => {
    const mixedSessions = [
      { deviceId: 'O1', email: 'owner@shop.vn', lastActiveMs: 1000, revoked: false },
      { deviceId: 'O2', email: 'owner@shop.vn', lastActiveMs: 2000, revoked: false },
      { deviceId: 'O3', email: 'owner@shop.vn', lastActiveMs: 3000, revoked: false },
      { deviceId: 'O4', email: 'owner@shop.vn', lastActiveMs: 4000, revoked: false },
      { deviceId: 'S1', email: 'staff@shop.vn', lastActiveMs: 5000, revoked: false },
      { deviceId: 'S2', email: 'staff@shop.vn', lastActiveMs: 6000, revoked: false },
    ];
    // Free: owner 3 max (O1 kicked, O2..O4 allowed), staff 1 max (S1 kicked, S2 allowed)
    assert.equal(evaluateDeviceSessions(mixedSessions, 'O1', 'owner@shop.vn', 'owner', PLAN_LIMITS.free).allowed, false);
    assert.equal(evaluateDeviceSessions(mixedSessions, 'O2', 'owner@shop.vn', 'owner', PLAN_LIMITS.free).allowed, true);
    assert.equal(evaluateDeviceSessions(mixedSessions, 'S1', 'staff@shop.vn', 'staff', PLAN_LIMITS.free).allowed, false);
    assert.equal(evaluateDeviceSessions(mixedSessions, 'S2', 'staff@shop.vn', 'staff', PLAN_LIMITS.free).allowed, true);

    // Go / Plus / Pro: owner 4 max (O1..O4 all allowed), staff/manager still 1 max
    for (const tierLimits of [PLAN_LIMITS.go, PLAN_LIMITS.plus, PLAN_LIMITS.pro]) {
      assert.equal(evaluateDeviceSessions(mixedSessions, 'O1', 'owner@shop.vn', 'owner', tierLimits).allowed, true);
      assert.equal(evaluateDeviceSessions(mixedSessions, 'S1', 'staff@shop.vn', 'staff', tierLimits).allowed, false);
      assert.equal(evaluateDeviceSessions(mixedSessions, 'S1', 'staff@shop.vn', 'manager', tierLimits).allowed, false);
      assert.equal(evaluateDeviceSessions(mixedSessions, 'S2', 'staff@shop.vn', 'manager', tierLimits).allowed, true);
    }
  });
});

describe('M1b (PHASE XXXI–XXXVI): label expansion, passcode hashing, security config & posStore helpers', () => {
  it('supports 50x30 and 40x30 label paper sizes case-insensitively while keeping receipt sizes uppercase', () => {
    assert.equal(DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.label, '50x30');
    assert.equal(resolvePaperSizeForDocType('label', {}, ''), '50x30');
    assert.equal(resolvePaperSizeForDocType('label', {}, '50X30'), '50x30');
    assert.equal(resolvePaperSizeForDocType('label', {}, '40X30'), '40x30');
    assert.equal(resolvePaperSizeForDocType('label', { printPaperSizesByType: { label: '40X30' } }, ''), '40x30');
    assert.equal(resolvePaperSizeForDocType('sales_receipt', {}, 'k80'), 'K80');
    assert.equal(resolvePaperSizeForDocType('cash_in', {}, 'a5'), 'A5');
  });

  it('expands multi-qty items, comboItems, modifiers, retail fields, and edge cases into 1/N..N/N labels', () => {
    assert.deepEqual(expandOrderItemsToLabels(null), []);
    assert.deepEqual(expandOrderItemsToLabels({ id: 'POS-1', items: [] }), []);

    const order = {
      id: 'POS-123456',
      sttLabel: '#08',
      timeStr: '14:25',
      channel: 'GrabFood',
      items: [
        {
          id: 'PRD-100001',
          name: 'Trà Sữa Ô Long',
          qty: 2,
          price: 35000,
          note: 'Size L, 50% đường, Ít đá, Trân châu trắng, Không lấy ống hút',
        },
        {
          id: 'CMB-100001',
          name: 'Combo Sáng',
          qty: 1,
          price: 59000,
          comboItems: [
            { id: 'PRD-100002', name: 'Bạc Xỉu', qty: 1, size: 'M', sugar: '70% đường', ice: 'Đá riêng', toppings: ['Kem cheese'] },
            { id: 'PRD-100003', name: 'Bánh Croissant', qty: 0, sku: 'SKU-CR01', price: 25000, expiryDate: '30/12/2026' },
          ],
        },
      ],
    };

    const labels = expandOrderItemsToLabels(order);
    assert.equal(labels.length, 4);
    assert.equal(labels[0].index, 1);
    assert.equal(labels[0].totalLabels, 4);
    assert.equal(labels[0].orderId, 'POS-123456');
    assert.equal(labels[0].sttLabel, '#08');
    assert.equal(labels[0].timeLabel, '14:25');
    assert.equal(labels[0].channelOrTable, 'GrabFood');
    assert.equal(labels[0].name, 'Trà Sữa Ô Long');
    assert.equal(labels[0].size, 'Size L');
    assert.equal(labels[0].sugar, '50% đường');
    assert.equal(labels[0].ice, 'Ít đá');
    assert.equal(labels[0].toppings, 'Trân châu trắng');
    assert.equal(labels[0].note, 'Không lấy ống hút');

    assert.equal(labels[1].index, 2);
    assert.equal(labels[1].totalLabels, 4);

    assert.equal(labels[2].index, 3);
    assert.equal(labels[2].name, 'Bạc Xỉu');
    assert.equal(labels[2].size, 'M');
    assert.equal(labels[2].toppings, 'Kem cheese');

    assert.equal(labels[3].index, 4);
    assert.equal(labels[3].totalLabels, 4);
    assert.equal(labels[3].name, 'Bánh Croissant');
    assert.equal(labels[3].sku, 'SKU-CR01');
    assert.equal(labels[3].price, 25000);
    assert.equal(labels[3].expiryDate, '30/12/2026');

    // Regression checks: percentage ice never misclassified as sugar, and qty: Infinity safely bounded
    const iceOnlyLabels = expandOrderItemsToLabels({
      id: 'POS-REG1',
      items: [
        { id: 'PRD-1', name: 'Trà Đào', qty: 1, note: 'Size L, 70% đá' },
        { id: 'PRD-2', name: 'Hồng Trà', qty: 1, note: '50% đá, ít ngọt' },
        { id: 'PRD-3', name: 'Cà Phê Đá', qty: Infinity },
        { id: 'PRD-4', name: 'Trà Chanh', qty: 9999 },
      ],
    });
    assert.equal(iceOnlyLabels[0].size, 'Size L');
    assert.equal(iceOnlyLabels[0].sugar, '');
    assert.equal(iceOnlyLabels[0].ice, '70% đá');
    assert.equal(iceOnlyLabels[1].sugar, 'ít ngọt');
    assert.equal(iceOnlyLabels[1].ice, '50% đá');
    assert.equal(iceOnlyLabels.filter((l) => l.name === 'Cà Phê Đá').length, 1);
    assert.equal(iceOnlyLabels.filter((l) => l.name === 'Trà Chanh').length, 500);
  });

  it('validates, hashes with wsId salt, and constant-time verifies 6-digit manager passcodes', async () => {
    assert.equal(isValidSixDigitPasscode('123456'), true);
    assert.equal(isValidSixDigitPasscode('000000'), true);
    assert.equal(isValidSixDigitPasscode('12345'), false);
    assert.equal(isValidSixDigitPasscode('1234567'), false);
    assert.equal(isValidSixDigitPasscode('12a456'), false);
    assert.equal(isValidSixDigitPasscode(' 123456'), false);
    assert.equal(isValidSixDigitPasscode(''), false);

    const h1 = await hashManagerPasscode('246810', 'ws_alpha');
    const h2 = await hashManagerPasscode('246810', 'ws_beta');
    assert.match(h1, /^[0-9a-f]{64}$/);
    assert.notEqual(h1, h2);

    assert.equal(await verifyManagerPasscode('246810', 'ws_alpha', h1), true);
    assert.equal(await verifyManagerPasscode('246810', 'ws_beta', h1), false);
    assert.equal(await verifyManagerPasscode('999999', 'ws_alpha', h1), false);
    assert.equal(await verifyManagerPasscode('bad', 'ws_alpha', h1), false);
    assert.equal(await verifyManagerPasscode('246810', 'ws_alpha', 'short'), false);
  });

  it('persists managerPasscodeHash, posLockIdleMinutes (including 0), posLockMode & lockout state in auditLog.js', () => {
    const origLs = globalThis.localStorage;
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    try {
      const def = loadSecurityConfig('ws_sec_1', 'owner@shop.vn');
      assert.equal(def.managerPasscodeHash, '');
      assert.equal(def.posLockIdleMinutes, 15);
      assert.equal(def.requirePwdOnPosToAdmin, false);

      saveSecurityConfig('ws_sec_1', {
        ownerEmail: 'owner@shop.vn',
        requirePwdOnPosToAdmin: true,
        managerPasscodeHash: 'A'.repeat(64),
        posLockIdleMinutes: 0,
      });
      const loaded = loadSecurityConfig('ws_sec_1');
      assert.equal(loaded.requirePwdOnPosToAdmin, true);
      assert.equal(loaded.managerPasscodeHash, 'a'.repeat(64));
      assert.equal(loaded.posLockIdleMinutes, 0);

      assert.equal(getPosLockModeStorageKey('ws_sec_1'), 'fdl_pos_lock_mode_ws_sec_1');
      assert.equal(getPosLockModeStorage('ws_sec_1'), false);
      setPosLockModeStorage('ws_sec_1', true);
      assert.equal(getPosLockModeStorage('ws_sec_1'), true);
      setPosLockModeStorage('ws_sec_1', false);
      assert.equal(getPosLockModeStorage('ws_sec_1'), false);

      assert.equal(getPasscodeLockoutStorageKey('ws_sec_1'), 'fdl_passcode_lockout_ws_sec_1');
      savePasscodeLockoutState('ws_sec_1', { attempts: 5, cooldownUntilMs: 20000 });
      assert.deepEqual(loadPasscodeLockoutState('ws_sec_1', 10000), { attempts: 5, cooldownUntilMs: 20000 });
      assert.deepEqual(loadPasscodeLockoutState('ws_sec_1', 25000), { attempts: 0, cooldownUntilMs: 0 });
      clearPasscodeLockoutState('ws_sec_1');
      assert.deepEqual(loadPasscodeLockoutState('ws_sec_1', 10000), { attempts: 0, cooldownUntilMs: 0 });
    } finally {
      globalThis.localStorage = origLs;
    }
  });

  it('tracks local daily telemetry (<=15 meta keys), verified email, weekly feedback persistence, and non-faking Food App APIs in posStore.js', async () => {
    const writes = [];
    const docsState = new Map();
    const fetchCalls = [];
    const origFetch = globalThis.fetch;

    const stubPlugin = {
      name: 'stub-firebase-for-posstore-test',
      setup(build) {
        build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({
          path: 'stub-firebase',
          namespace: 'stub-fb',
        }));
        build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
          path: 'stub-firestore',
          namespace: 'stub-fs',
        }));
        build.onLoad({ filter: /.*/, namespace: 'stub-fb' }, () => ({
          contents: 'export const db = {}; export const auth = {};',
          loader: 'js',
        }));
        build.onLoad({ filter: /.*/, namespace: 'stub-fs' }, () => ({
          contents: `
            const h = globalThis.__fdlPosStoreTestHooks;
            export const doc = (_db, ...segs) => ({ path: segs.join('/') });
            export const collection = (_db, ...segs) => ({ path: segs.join('/') });
            export const getDoc = async (ref) => h.getDoc(ref);
            export const setDoc = async (ref, data, opts) => h.setDoc(ref, data, opts);
            export const getDocs = async () => ({ empty: true, docs: [], forEach: () => {} });
            export const addDoc = async () => ({ id: 'err-1' });
            export const deleteDoc = async () => {};
            export const increment = (n) => ({ __inc: n });
            export const limit = (n) => ({ __limit: n });
            export const onSnapshot = (q, onData) => {
              if (h.onSnapshot) h.onSnapshot(q, onData);
              return () => {};
            };
            export const query = (col, ...constraints) => ({ col, constraints });
            export const runTransaction = async () => {};
            export const serverTimestamp = () => ({ __ts: true });
            export const Timestamp = { fromMillis: (ms) => ({ __tsMs: ms, toMillis: () => ms }) };
            export const orderBy = (field, dir) => ({ __orderBy: [field, dir] });
            export const where = (f, op, v) => ({ __where: [f, op, v] });
            export const writeBatch = () => ({ set: () => {}, delete: () => {}, commit: async () => {} });
          `,
          loader: 'js',
        }));
      },
    };

    globalThis.__fdlPosStoreTestHooks = {
      getDoc: async (ref) => {
        const val = docsState.get(ref.path);
        return {
          exists: () => val !== undefined,
          data: () => val,
        };
      },
      setDoc: async (ref, data, opts) => {
        writes.push({ path: ref.path, data, opts });
        const prev = docsState.get(ref.path) || {};
        if (opts?.merge) {
          const next = { ...prev, ...data };
          if (prev.meta && data.meta) {
            next.meta = { ...prev.meta, ...data.meta };
          }
          docsState.set(ref.path, next);
        } else {
          docsState.set(ref.path, data);
        }
      },
    };

    globalThis.fetch = async (url, opts) => {
      fetchCalls.push({ url, opts });
      if (String(url).includes('/api/foodapp/sync-orders')) {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            ok: false,
            error: 'FOODAPP_NOT_CONNECTED',
            message: 'Chưa cấu hình API đối tác GrabFood / ShopeeFood.',
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, connected: false }),
      };
    };

    try {
      const posStorePath = fileURLToPath(new URL('./posStore.js', import.meta.url));
      const bundled = await esbuildBundle({
        entryPoints: [posStorePath],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        plugins: [stubPlugin],
      });
      const mod = await import(
        `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
      );

      const d = new Date(2026, 11, 29, 0, 15, 0);
      assert.equal(mod.getLocalTodayKey(d), '2026-12-29');

      const user = {
        uid: 'uid_google_1',
        email: 'ChuTiem@Gmail.com',
        emailVerified: true,
        displayName: 'Chủ Tiệm',
        getIdToken: async () => 'tok-123',
      };

      // 1st sign-in today
      await mod.trackSignInTelemetry(user);
      const telDoc1 = docsState.get('webapp_telemetry/uid_google_1_pos');
      assert.ok(telDoc1);
      assert.equal(telDoc1.meta.dailySessionsDate, mod.getLocalTodayKey());
      assert.equal(telDoc1.meta.dailySessionsCount, 1);
      assert.equal(telDoc1.meta.linkedEmail, 'chutiem@gmail.com');
      assert.equal(telDoc1.meta.linkedEmailVerified, true);
      assert.equal(telDoc1.meta.linkedEmailVerifiedFor, 'chutiem@gmail.com');
      assert.equal('emailVerified' in telDoc1.meta, false);
      assert.ok(Object.keys(telDoc1.meta).length <= 15);

      // 2nd sign-in same day increments dailySessionsCount
      await mod.trackSignInTelemetry(user);
      const telDoc2 = docsState.get('webapp_telemetry/uid_google_1_pos');
      assert.equal(telDoc2.meta.dailySessionsCount, 2);

      // Submit weekly feedback persists both telemetry and owner workspace
      await mod.submitWeeklyFeedback(user, {
        weekKey: '2026-W53',
        weekLabel: '53/2026',
        dismissed: true,
        wsId: 'ws_owner_1',
        roleMode: 'owner',
      });
      const telDoc3 = docsState.get('webapp_telemetry/uid_google_1_pos');
      assert.equal(telDoc3.meta.weeklyFeedbackDoneWeek, '2026-W53');
      assert.equal(telDoc3.meta.weeklyFeedbackStatus, 'skipped');
      assert.ok(Object.keys(telDoc3.meta).length <= 15);
      const wsDoc = docsState.get('webapp_workspaces/ws_owner_1');
      assert.deepEqual(wsDoc.weeklyFeedbackDoneWeeks, { '2026-W53': 'skipped' });
      assert.equal(await mod.fetchWeeklyFeedbackTelemetryDoneWeek('uid_google_1'), '2026-W53');
      assert.equal(await mod.fetchWeeklyFeedbackTelemetryDoneWeek('missing_uid'), '');

      // SpotlightTour seen flag persists per-account in webapp_telemetry without exceeding 15 meta keys
      assert.deepEqual(await mod.fetchUserTelemetryFlags('uid_google_1'), {
        weeklyFeedbackDoneWeek: '2026-W53',
        spotlightTourSeen: false,
      });
      assert.equal(await mod.markSpotlightTourSeenTelemetry('uid_google_1'), true);
      assert.deepEqual(await mod.fetchUserTelemetryFlags('uid_google_1'), {
        weeklyFeedbackDoneWeek: '2026-W53',
        spotlightTourSeen: true,
      });
      assert.ok(Object.keys(docsState.get('webapp_telemetry/uid_google_1_pos').meta).length <= 15);

      // Food App helpers pass ID token and never fake success on 400
      const cfgRes = await mod.getFoodAppConfig(user, 'ws_owner_1');
      assert.equal(cfgRes.ok, true);
      assert.equal(fetchCalls[0].opts.headers.Authorization, 'Bearer tok-123');
      await assert.rejects(
        () => mod.syncFoodAppOrders(user, 'ws_owner_1', { provider: 'grabfood' }),
        /Chưa cấu hình API đối tác GrabFood/
      );

      // VI.20: subscribeWorkspaceSubcollection applies where('createdAt', '>=', Timestamp.fromMillis(sinceMs)) + orderBy + limit(500)
      const capturedQueries = [];
      globalThis.__fdlPosStoreTestHooks.onSnapshot = (q) => capturedQueries.push(q);
      mod.subscribeWorkspaceSubcollection('ws_hist_1', 'orders', () => {}, () => {});
      mod.subscribeWorkspaceSubcollection('ws_hist_1', 'orders', () => {}, () => {}, { sinceMs: 1700000000000 });
      assert.equal(capturedQueries.length, 2);
      assert.deepEqual(capturedQueries[0].constraints, [{ __limit: 500 }]);
      assert.deepEqual(capturedQueries[1].constraints, [
        { __where: ['createdAt', '>=', { __tsMs: 1700000000000, toMillis: capturedQueries[1].constraints[0].__where[2].toMillis }] },
        { __orderBy: ['createdAt', 'desc'] },
        { __limit: 500 },
      ]);
    } finally {
      delete globalThis.__fdlPosStoreTestHooks;
      globalThis.fetch = origFetch;
    }
  });

  it('Gate 2 regression: locks down expandOrderItemsToLabels boundary qty/note/combo/retail & passcode tamper resistance', async () => {
    // qty: 0, negative qty, decimal qty, missing note, combo qty multiplication, retail SKU/barcode/price/HSD
    const edgeOrder = {
      id: 'POS-900001',
      orderMode: 'delivery',
      items: [
        { id: 'PRD-1', name: 'Cà phê sữa', qty: 0, price: 29000 },
        { id: 'PRD-2', name: 'Trà đào', qty: -4, price: 32000, note: undefined },
        { id: 'PRD-3', name: 'Matcha Latte', qty: 2.6, price: 45000, note: 'Size L, 50% đường, Ít đá' },
        {
          id: 'CMB-1',
          name: 'Combo Đôi',
          qty: 2,
          price: 99000,
          comboItems: [
            { id: 'PRD-4', name: 'Sữa tươi trân châu', qty: 2, size: 'L', toppings: ['Trân châu đen'] },
            { barcode: '8931234567890', name: 'Bánh quy bơ', qty: 0, price: 18000, hsd: '2027-01-15' },
          ],
        },
      ],
    };
    const labels = expandOrderItemsToLabels(edgeOrder);
    // 1 (qty 0->1) + 1 (qty -4->1) + 3 (qty 2.6->3) + (2*2=4) + (2*1=2) = 11
    assert.equal(labels.length, 11);
    assert.equal(labels[0].index, 1);
    assert.equal(labels[0].totalLabels, 11);
    assert.equal(labels[0].channelOrTable, 'Giao hàng');
    assert.equal(labels[0].note, '');
    assert.equal(labels[1].name, 'Trà đào');
    assert.equal(labels[1].note, '');
    assert.equal(labels[2].size, 'Size L');
    assert.equal(labels[2].sugar, '50% đường');
    assert.equal(labels[2].ice, 'Ít đá');
    assert.equal(labels[9].name, 'Bánh quy bơ');
    assert.equal(labels[9].sku, '8931234567890');
    assert.equal(labels[9].price, 18000);
    assert.equal(labels[9].expiryDate, '2027-01-15');
    assert.equal(labels[10].index, 11);
    assert.equal(labels[10].totalLabels, 11);

    // Passcode constant-time verification rejects uppercase-vs-tampered hex, empty/non-6-digit, and cross-wsId
    const hash = await hashManagerPasscode('007007', 'ws_lock_1');
    assert.equal(await verifyManagerPasscode('007007', 'ws_lock_1', hash.toUpperCase()), true);
    assert.equal(await verifyManagerPasscode('007007', 'ws_lock_2', hash), false);
    assert.equal(await verifyManagerPasscode('00700', 'ws_lock_1', hash), false);
    assert.equal(await verifyManagerPasscode('007007', 'ws_lock_1', ''), false);
  });

  it('XIX.2 & VI.12/VI.20: enforces 7-day Fair Use trial (1-4, 5-7, 8+), historyDaysLimit windows & isMedicalPharmacyIndustry', () => {
    assert.equal(TRIAL_FAIR_USE_DAYS, 7);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxProducts, 2000);
    assert.equal(TRIAL_FAIR_USE_LIMITS.monthlyOrders, 5000);
    assert.equal(TRIAL_FAIR_USE_LIMITS.weeklyOrders, -1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxStaff, 4);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxManagers, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.monthlyProActions, 200);
    assert.equal(TRIAL_FAIR_USE_LIMITS.historyDaysLimit, 365);
    assert.equal(TRIAL_FAIR_USE_LIMITS.codReconcile, true);
    assert.equal(TRIAL_FAIR_USE_LIMITS.customRoles, true);
    // Anti-abuse locks remain unchanged
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxBranches, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxWarehouses, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxOwnerDevices, 3);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxStaffDevices, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.gpsLock, false);
    assert.equal(TRIAL_FAIR_USE_LIMITS.auditLog, false);

    // historyDaysLimit across all tiers
    assert.equal(PLAN_LIMITS.free.historyDaysLimit, 30);
    assert.equal(PLAN_LIMITS.go.historyDaysLimit, 90);
    assert.equal(PLAN_LIMITS.plus.historyDaysLimit, 365);
    assert.equal(PLAN_LIMITS.starter.historyDaysLimit, 365);
    assert.equal(PLAN_LIMITS.lifetime_plus.historyDaysLimit, 365);
    assert.equal(PLAN_LIMITS.pro.historyDaysLimit, -1);
    assert.equal(PLAN_LIMITS.lifetime.historyDaysLimit, -1);
    assert.equal(PLAN_LIMITS.lifetime_pro.historyDaysLimit, -1);

    const day1Start = new Date('2026-12-01T00:00:00Z').getTime();
    const day3Now = day1Start + 2 * 86400000 + 3600000;
    const day5Now = day1Start + 4 * 86400000;
    const day7Now = day1Start + 6 * 86400000;
    const day8Now = day1Start + 7 * 86400000;

    // Missing timestamps stay deterministic free
    assert.deepEqual(
      resolveTrialWindowState({ tier: 'free', nowMs: day3Now }),
      { isTrialActive: false, phase: 'free', trialDay: null, daysLeft: 0, trialStartMs: null }
    );

    // Days 1-4 -> trial_early
    const early = resolveTrialWindowState({
      tier: 'free',
      workspace: { createdAt: new Date(day1Start).toISOString() },
      nowMs: day3Now,
    });
    assert.equal(early.isTrialActive, true);
    assert.equal(early.phase, 'trial_early');
    assert.equal(early.trialDay, 3);
    assert.equal(early.daysLeft, 5);

    const earlyLimits = getEffectiveLimits('free', false, null, {
      workspace: { createdAt: new Date(day1Start).toISOString() },
      nowMs: day3Now,
    });
    assert.equal(earlyLimits.maxProducts, 2000);
    assert.equal(earlyLimits.monthlyOrders, 5000);
    assert.equal(earlyLimits.maxStaff, 4);
    assert.equal(earlyLimits.maxManagers, 1);
    assert.equal(earlyLimits.monthlyProActions, 200);
    assert.equal(earlyLimits.historyDaysLimit, 365);
    assert.equal(earlyLimits.codReconcile, true);
    assert.equal(earlyLimits.customRoles, true);
    assert.equal(earlyLimits.maxBranches, 1);
    assert.equal(earlyLimits.maxWarehouses, 1);
    assert.equal(earlyLimits.maxOwnerDevices, 3);
    assert.equal(earlyLimits.gpsLock, false);

    // Days 5-7 -> trial_warning (still Fair Use active)
    const warn5 = resolveTrialWindowState({
      tier: 'free',
      user: { metadata: { creationTime: new Date(day1Start).toUTCString() } },
      nowMs: day5Now,
    });
    assert.equal(warn5.isTrialActive, true);
    assert.equal(warn5.phase, 'trial_warning');
    assert.equal(warn5.trialDay, 5);
    assert.equal(warn5.daysLeft, 3);

    const warn7 = resolveTrialWindowState({
      tier: 'free',
      entitlement: { tier: 'free', trialStartedAt: day1Start },
      nowMs: day7Now,
    });
    assert.equal(warn7.isTrialActive, true);
    assert.equal(warn7.phase, 'trial_warning');
    assert.equal(warn7.trialDay, 7);
    assert.equal(warn7.daysLeft, 1);

    // Prior paid expiration NEVER re-enters trial
    const expiredPaidState = resolveTrialWindowState({
      tier: 'free',
      entitlement: {
        tier: 'pro',
        expiresAt: new Date(day1Start + 5 * 86400000).toISOString(),
        trialStartedAt: day1Start,
      },
      nowMs: day5Now,
    });
    assert.equal(expiredPaidState.isTrialActive, false);
    assert.equal(expiredPaidState.phase, 'free');

    // Paid tier -> phase: 'paid'
    assert.equal(resolveTrialWindowState({ tier: 'plus', nowMs: day3Now }).phase, 'paid');

    // Day 8+ -> reverts to PLAN_LIMITS.free; blocks new products >= 200 (350/200) while allowing orders < 1500
    const day8State = resolveTrialWindowState({
      tier: 'free',
      workspace: { createdAt: day1Start },
      nowMs: day8Now,
    });
    assert.equal(day8State.isTrialActive, false);
    assert.equal(day8State.phase, 'free');

    const day8Limits = getEffectiveLimits('free', false, null, {
      workspace: { createdAt: day1Start },
      nowMs: day8Now,
    });
    assert.equal(day8Limits.maxProducts, 200);
    assert.equal(day8Limits.monthlyOrders, 1500);
    assert.equal(day8Limits.maxStaff, 1);
    assert.equal(day8Limits.maxManagers, 0);
    assert.equal(day8Limits.maxDevices, 4);
    assert.equal(day8Limits.historyDaysLimit, 30);
    assert.equal(canCreateProduct(350, day8Limits), false);
    assert.match(getProductQuotaMessage(350, day8Limits), /Đã hết hạn mức thêm sản phẩm \(350\/200\)/);
    assert.equal(canCreateOrder(1499, day8Limits), true);
    assert.equal(getOrderQuotaMessage(1499, day8Limits), '');
    assert.equal(canCreateOrder(1800, day8Limits), false);
    assert.match(getOrderQuotaMessage(1800, day8Limits), /Hóa đơn tháng này đã đạt hạn mức \(1\.800\/1\.500\)/);

    // computeHistoryCutoffMs & isWithinHistoryWindow
    const refNow = new Date('2026-12-31T12:00:00Z').getTime();
    assert.equal(computeHistoryCutoffMs(PLAN_LIMITS.pro, refNow), null);
    assert.equal(computeHistoryCutoffMs(PLAN_LIMITS.free, refNow), refNow - 30 * 86400000);
    assert.equal(computeHistoryCutoffMs(PLAN_LIMITS.go, refNow), refNow - 90 * 86400000);
    assert.equal(computeHistoryCutoffMs(PLAN_LIMITS.plus, refNow), refNow - 365 * 86400000);

    assert.equal(isWithinHistoryWindow({ createdAtMs: refNow - 10 * 86400000 }, PLAN_LIMITS.free, refNow), true);
    assert.equal(isWithinHistoryWindow({ createdAtMs: refNow - 31 * 86400000 }, PLAN_LIMITS.free, refNow), false);
    assert.equal(isWithinHistoryWindow({ createdAt: { seconds: Math.floor((refNow - 31 * 86400000) / 1000) } }, PLAN_LIMITS.free, refNow), false);
    assert.equal(isWithinHistoryWindow({ dateStr: '15/12/2026' }, PLAN_LIMITS.free, refNow), true);
    assert.equal(isWithinHistoryWindow({ dateStr: '15/10/2026' }, PLAN_LIMITS.free, refNow), false);
    assert.equal(isWithinHistoryWindow({ dateStr: '15/10/2026' }, PLAN_LIMITS.pro, refNow), true);
    assert.equal(isWithinHistoryWindow({ id: 'no-date' }, PLAN_LIMITS.free, refNow), true);

    // VI.6: isMedicalPharmacyIndustry helper
    for (const id of [
      'pharmacy',
      'retail_pharmacy',
      'medical_clinic',
      'clinic',
      'general_clinic',
      'vet_clinic',
      'dental_clinic',
      'dermatology_clinic',
      'optometry_clinic',
      'IND-417935',
      'IND-863420',
    ]) {
      assert.equal(isMedicalPharmacyIndustry(id), true, `expected true for ${id}`);
      assert.equal(isMedicalPharmacyIndustry(resolveIndustryPreset(id)), true, `expected true for preset ${id}`);
    }
    for (const id of ['medical_device_shop', 'waxing_laser_clinic', 'retail_fnb', 'fashion', 'spa_salon']) {
      assert.equal(isMedicalPharmacyIndustry(id), false, `expected false for ${id}`);
      assert.equal(isMedicalPharmacyIndustry(resolveIndustryPreset(id)), false, `expected false for preset ${id}`);
    }
    assert.equal(isMedicalPharmacyIndustry(null), false);
    assert.equal(isMedicalPharmacyIndustry(''), false);
  });
});
