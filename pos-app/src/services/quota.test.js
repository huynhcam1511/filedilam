import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveLimits,
  resolveEffectiveTier,
  canCreateProduct,
  canCreateOrder,
  canUseProAction,
  calculateCartTotals,
  buildVietQrUrl,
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
  PLAN_LIMITS,
} from './quota.js';
import { getIndustryPreset, getCodStatusInfo, getChannelDefaults, INDUSTRY_PRESETS } from './industryPresets.js';
import { getDefaultCatalogs, DEFAULT_SHIFT_CHECKLISTS } from './masterCatalogs.js';
import { getDemoDataset } from './demoData.js';
import { getBrandStorageKey } from './shopTheme.js';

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
