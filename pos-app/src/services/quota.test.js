import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveLimits,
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
  slugifyShopName,
  formatUserIdentity,
  PLAN_LIMITS,
} from './quota.js';
import { VN_PROVINCES } from './vnProvinces.js';
import { getIndustryPreset, getCodStatusInfo, getChannelDefaults, INDUSTRY_PRESETS } from './industryPresets.js';
import { getDefaultCatalogs, DEFAULT_SHIFT_CHECKLISTS } from './masterCatalogs.js';
import { getDemoDataset } from './demoData.js';
import { getBrandStorageKey, darkenHex, buildThemeCssVars } from './shopTheme.js';
import {
  isDemoRecordId,
  evaluateStoreSetup,
  evaluateHrSetup,
  evaluateBomSetup,
  evaluateCodSetup,
  buildBlankWorkspaceState,
} from './setupProgress.js';

describe('quota & POS calculation helpers', () => {
  it('applies unified Free limits without Beta override and enforces weekly order caps', () => {
    const free = getEffectiveLimits('free');
    assert.equal(free.maxProducts, 100);
    assert.equal(free.monthlyOrders, 300);
    assert.equal(free.weeklyOrders, 80);
    assert.equal(canCreateOrder(10, free, 79), true);
    assert.equal(canCreateOrder(10, free, 80), false);
    assert.equal(canCreateOrder(300, free, 10), false);
  });

  it('enforces safe cost-control caps on go, plus, lifetime & pro', () => {
    const go = getEffectiveLimits('go', false);
    assert.equal(canCreateProduct(299, go), true);
    assert.equal(canCreateProduct(300, go), false);
    assert.equal(canCreateOrder(1499, go), true);
    assert.equal(canCreateOrder(1500, go), false);
    assert.equal(go.maxStaff, 2);
    assert.equal(go.maxManagers, 0);
    assert.equal(canUseProAction(10, go), false);

    const plus = getEffectiveLimits('plus', false);
    assert.equal(canCreateProduct(999, plus), true);
    assert.equal(canCreateProduct(1000, plus), false);
    assert.equal(canCreateOrder(2499, plus), true);
    assert.equal(canCreateOrder(2500, plus), false);
    assert.equal(plus.maxStaff, 5);
    assert.equal(plus.maxManagers, 1);
    assert.equal(canUseProAction(19, plus), true);
    assert.equal(canUseProAction(20, plus), false);

    const lifePlus = getEffectiveLimits('lifetime_plus', false);
    assert.equal(canCreateProduct(999, lifePlus), true);
    assert.equal(canCreateOrder(2000, lifePlus), false);
    assert.equal(lifePlus.maxBranches, 1);
    assert.equal(lifePlus.maxStaff, 5);

    const lifetime = getEffectiveLimits('lifetime_pro', false);
    assert.equal(canCreateProduct(4999, lifetime), true);
    assert.equal(canCreateOrder(4999, lifetime), true);
    assert.equal(canCreateOrder(5000, lifetime), false);
    assert.equal(lifetime.maxBranches, 5);
    assert.equal(lifetime.maxStaff, 20);

    const pro = getEffectiveLimits('pro', false);
    assert.equal(canCreateProduct(4999, pro), true);
    assert.equal(canCreateOrder(9999, pro), true);
    assert.equal(canCreateOrder(10000, pro), false);
    assert.equal(pro.maxBranches, 5);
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

  it('enforces 4-tier Gmail staff/manager quotas, custom role permissions, and device sessions', () => {
    // Free: 0 staff
    assert.equal(canAssignStaffLogin([], '', 'staff', PLAN_LIMITS.free).ok, false);

    // Go: up to 2 staff, 0 managers
    assert.equal(canAssignStaffLogin([], '', 'staff', PLAN_LIMITS.go).ok, true);
    assert.equal(canAssignStaffLogin([], '', 'manager', PLAN_LIMITS.go).ok, false);
    const twoStaff = [
      { id: 'E1', loginEnabled: true, loginEmail: 'a@g.com', accessRole: 'staff' },
      { id: 'E2', loginEnabled: true, loginEmail: 'b@g.com', accessRole: 'staff' },
    ];
    assert.equal(canAssignStaffLogin(twoStaff, '', 'staff', PLAN_LIMITS.go).ok, false);

    // Plus: up to 5 total (1 manager + 4 staff)
    assert.equal(canAssignStaffLogin(twoStaff, '', 'manager', PLAN_LIMITS.plus).ok, true);
    const withOneMgr = [...twoStaff, { id: 'E3', loginEnabled: true, loginEmail: 'm@g.com', accessRole: 'manager' }];
    assert.equal(canAssignStaffLogin(withOneMgr, '', 'manager', PLAN_LIMITS.plus).ok, false);
    assert.equal(canAssignStaffLogin(withOneMgr, '', 'staff', PLAN_LIMITS.plus).ok, true);

    // Pro: up to 20 total, 5 managers
    assert.equal(canAssignStaffLogin(withOneMgr, '', 'manager', PLAN_LIMITS.pro).ok, true);

    // Custom role permissions
    assert.equal(hasPermission('owner', 'view_reports'), true);
    assert.equal(hasPermission('staff', 'manage_inventory'), false);
    assert.equal(hasPermission('staff', 'manage_inventory', { staff: { manage_inventory: true } }), true);

    // Device sessions: staff single-session, owner up to 2 devices, remote revoke
    const staffSessions = [
      { deviceId: 'D1', email: 'nv@g.com', lastActiveMs: 1000, revoked: false },
      { deviceId: 'D2', email: 'nv@g.com', lastActiveMs: 2000, revoked: false },
    ];
    assert.equal(evaluateDeviceSessions(staffSessions, 'D1', 'nv@g.com', 'staff', PLAN_LIMITS.go).allowed, false);
    assert.equal(evaluateDeviceSessions(staffSessions, 'D2', 'nv@g.com', 'staff', PLAN_LIMITS.go).allowed, true);

    const ownerSessions = [
      { deviceId: 'O1', email: 'chu@g.com', lastActiveMs: 1000, revoked: false },
      { deviceId: 'O2', email: 'chu@g.com', lastActiveMs: 2000, revoked: false },
    ];
    assert.equal(evaluateDeviceSessions(ownerSessions, 'O1', 'chu@g.com', 'owner', PLAN_LIMITS.go).allowed, true);
    assert.equal(evaluateDeviceSessions(ownerSessions, 'O1', 'chu@g.com', 'owner', PLAN_LIMITS.free).allowed, false);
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

  it('exports all 63 unique official Vietnamese provinces and municipalities', () => {
    assert.equal(VN_PROVINCES.length, 63);
    assert.equal(new Set(VN_PROVINCES).size, 63);
    assert.ok(VN_PROVINCES.includes('TP. Hồ Chí Minh'));
    assert.ok(VN_PROVINCES.includes('Hà Nội'));
    assert.ok(VN_PROVINCES.includes('Đà Nẵng'));
    assert.ok(VN_PROVINCES.includes('Hải Phòng'));
    assert.ok(VN_PROVINCES.includes('Cần Thơ'));
    assert.ok(VN_PROVINCES.includes('Yên Bái'));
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

  it('honors grandfathering lockedLimits when entitlement.grandfathering === true', () => {
    const grandfatheredEnt = {
      tier: 'plus',
      grandfathering: true,
      lockedLimits: {
        maxProducts: 1500,
        monthlyOrders: 3200,
        weeklyOrders: 900,
        maxStaff: 6,
        maxManagers: 2,
        maxBranches: 2,
        maxDevices: 8,
        monthlyProActions: 30,
      },
    };
    const limits = getEffectiveLimits('plus', false, grandfatheredEnt);
    assert.equal(limits.maxProducts, 1500);
    assert.equal(limits.monthlyOrders, 3200);
    assert.equal(limits.maxStaff, 6);
    assert.equal(limits.maxManagers, 2);
    assert.equal(limits.maxBranches, 2);

    // Without grandfathering flag, lockedLimits is ignored and standard PLAN_LIMITS apply
    const nonGrandfathered = getEffectiveLimits('plus', false, {
      tier: 'plus',
      grandfathering: false,
      lockedLimits: { maxProducts: 9999 },
    });
    assert.equal(nonGrandfathered.maxProducts, PLAN_LIMITS.plus.maxProducts);
  });

  it('accumulates extraBranches and extraStaff add-ons into effective limits and canAssignStaffLogin', () => {
    const entWithAddons = {
      tier: 'go',
      extraBranches: 2,
      extraStaff: 3,
    };
    const goWithAddons = getEffectiveLimits('go', false, entWithAddons);
    assert.equal(goWithAddons.maxBranches, 3); // 1 base + 2 extraBranches
    assert.equal(goWithAddons.maxStaff, 5); // 2 base + 3 extraStaff
    assert.equal(goWithAddons.maxManagers, 0); // Go base still 0 managers

    const fourStaff = [
      { id: 'E1', loginEnabled: true, loginEmail: 'a@g.com', accessRole: 'staff' },
      { id: 'E2', loginEnabled: true, loginEmail: 'b@g.com', accessRole: 'staff' },
      { id: 'E3', loginEnabled: true, loginPhone: '0901112223', accessRole: 'staff' },
      { id: 'E4', loginEnabled: true, authUid: 'uid-4', accessRole: 'staff' },
    ];
    assert.equal(canAssignStaffLogin(fourStaff, '', 'staff', goWithAddons).ok, true);
    const fiveStaff = [...fourStaff, { id: 'E5', loginEnabled: true, loginEmail: 'e@g.com', accessRole: 'staff' }];
    assert.equal(canAssignStaffLogin(fiveStaff, '', 'staff', goWithAddons).ok, false);
    assert.equal(canAssignStaffLogin(fourStaff, '', 'manager', goWithAddons).ok, false);

    // Unlimited (-1) values are never turned into positive finite numbers by add-ons
    const unlimitedBase = applyAddonsToLimits({ maxBranches: -1, maxStaff: -1, maxManagers: -1 }, { extraBranches: 2, extraStaff: 5 });
    assert.equal(unlimitedBase.maxBranches, -1);
    assert.equal(unlimitedBase.maxStaff, -1);
    assert.equal(canAssignStaffLogin(fiveStaff, '', 'manager', unlimitedBase).ok, true);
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
      lockedLimits: { maxStaff: 7, maxBranches: 2, maxProducts: 1800 },
      extraBranches: 2,
      extraStaff: 3,
    });
    assert.equal(gfCombo.maxBranches, 4);
    assert.equal(gfCombo.maxStaff, 10);
    assert.equal(gfCombo.maxProducts, 1800);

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
    assert.equal(darkenHex('invalid', 0.15), '#047857');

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
