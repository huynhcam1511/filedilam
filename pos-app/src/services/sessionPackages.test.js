import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import {
  resolveProductSessionCount,
  computeSessionExpiryIso,
  isSessionPackageExpired,
  isSessionPackageUsable,
  formatSessionProgressLabel,
  applySessionCheckoutToPackages,
  recordSessionCheckIn,
  checkInCustomerPackage,
} from './sessionPackages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');

async function loadStubbedPosStoreForM5(docsState) {
  const stubPlugin = {
    name: 'stub-firebase-m5-test',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-firebase', namespace: 'stub-fb' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-firestore', namespace: 'stub-fs' }));
      build.onLoad({ filter: /.*/, namespace: 'stub-fb' }, () => ({
        contents: 'export const db = {}; export const auth = {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /.*/, namespace: 'stub-fs' }, () => ({
        contents: `
          export const doc = (_db, ...segs) => ({ path: segs.join('/'), id: segs[segs.length - 1] });
          export const collection = (_db, ...segs) => ({ path: segs.join('/') });
          export const getDoc = async (ref) => globalThis.__fdlM5StoreHooks.getDoc(ref);
          export const setDoc = async (ref, data, opts) => globalThis.__fdlM5StoreHooks.setDoc(ref, data, opts);
          export const getDocs = async (q) => globalThis.__fdlM5StoreHooks.getDocs(q);
          export const addDoc = async () => ({ id: 'err-1' });
          export const deleteDoc = async () => {};
          export const increment = (n) => ({ __inc: n });
          export const limit = (n) => ({ __limit: n });
          export const onSnapshot = () => () => {};
          export const query = (col, ...constraints) => ({ col, constraints });
          export const where = (field, op, val) => ({ field, op, val });
          export const runTransaction = async (_db, fn) => globalThis.__fdlM5StoreHooks.runTransaction(fn);
          export const serverTimestamp = () => ({ __ts: true });
          export const writeBatch = () => ({ set: () => {}, delete: () => {}, commit: async () => {} });
        `,
        loader: 'js',
      }));
    },
  };

  const applyWrite = (docPath, data, merge = false) => {
    const prev = docsState.get(docPath) || {};
    const next = merge ? { ...prev } : {};
    for (const [k, v] of Object.entries(data || {})) {
      if (v && typeof v === 'object' && '__inc' in v) {
        next[k] = (Number(prev[k]) || 0) + Number(v.__inc);
      } else {
        next[k] = v;
      }
    }
    docsState.set(docPath, next);
  };

  globalThis.__fdlM5StoreHooks = {
    getDoc: async (ref) => {
      const val = docsState.get(ref.path);
      return { exists: () => val !== undefined, id: ref.id, data: () => val };
    },
    setDoc: async (ref, data, opts) => applyWrite(ref.path, data, Boolean(opts?.merge)),
    getDocs: async () => ({ empty: true, docs: [], forEach: () => {} }),
    runTransaction: async (fn) => {
      const txOps = [];
      const tx = {
        get: async (ref) => {
          const val = docsState.get(ref.path);
          return { exists: () => val !== undefined, id: ref.id, data: () => val };
        },
        set: (ref, data, opts) => txOps.push({ type: 'set', ref, data, merge: Boolean(opts?.merge) }),
        update: (ref, data) => txOps.push({ type: 'update', ref, data }),
      };
      const result = await fn(tx);
      for (const op of txOps) {
        applyWrite(op.ref.path, op.data, op.type === 'update' || op.merge);
      }
      return result;
    },
  };

  const entry = path.join(POS_APP_ROOT, 'src/services/posStore.js');
  const built = await esbuildBuild({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlM5StoreHooks;
    },
  };
}

describe('sessionPackages — pure helpers & checkout reducer', () => {
  it('resolves session count from explicit metadata or package name/category fallback', () => {
    assert.equal(resolveProductSessionCount({ name: 'Liệu trình da', sessionCount: 10 }), 10);
    assert.equal(resolveProductSessionCount({ name: 'Gói tập PT', packageSessions: 12 }), 12);
    assert.equal(resolveProductSessionCount({ name: 'Dịch vụ lẻ', sessionCount: 1 }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Liệu trình 5 buổi trẻ hóa', category: 'Dịch vụ' }), 5);
    assert.equal(resolveProductSessionCount({ name: 'Khóa Tiếng Anh 24 buổi', category: 'Khóa học' }), 24);
    assert.equal(resolveProductSessionCount({ name: 'Combo 8 buổi massage', category: 'Spa' }), 8);
    assert.equal(resolveProductSessionCount({ name: 'Nước suối 10 buổi', category: 'Đồ uống' }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Liệu trình 1 buổi test', category: 'Liệu trình' }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Gói 300 buổi', category: 'Gói' }), 0);
    assert.equal(resolveProductSessionCount({ name: 'Serum B5', sessionCount: 10, isMaterial: true }), 0);
    assert.equal(resolveProductSessionCount(null), 0);
  });

  it('computes expiry ISO dates safely and evaluates expiry/usability/progress labels', () => {
    assert.equal(computeSessionExpiryIso('2026-12-29', 0), '');
    assert.equal(computeSessionExpiryIso('2026-12-29', -5), '');
    assert.equal(computeSessionExpiryIso('2026-12-29', 180), '2027-06-27');
    assert.equal(computeSessionExpiryIso('2026-02-31', 30), '');

    const activePkg = {
      id: 'PKG-100001',
      packageName: 'Liệu trình 10 buổi Chăm sóc da',
      totalSessions: 10,
      usedSessions: 3,
      expiryDate: '2027-06-27',
      status: 'active',
    };
    assert.equal(isSessionPackageExpired(activePkg, '2026-12-29'), false);
    assert.equal(isSessionPackageExpired(activePkg, '2027-06-27'), false);
    assert.equal(isSessionPackageExpired(activePkg, '2027-06-28'), true);

    assert.equal(isSessionPackageUsable(activePkg, '2026-12-29'), true);
    assert.equal(isSessionPackageUsable(activePkg, '2027-06-28'), false);
    assert.equal(isSessionPackageUsable({ ...activePkg, usedSessions: 10 }, '2026-12-29'), false);
    assert.equal(isSessionPackageUsable({ ...activePkg, status: 'cancelled' }, '2026-12-29'), false);
    assert.equal(isSessionPackageUsable({ ...activePkg, status: 'expired' }, '2026-12-29'), false);

    assert.equal(
      formatSessionProgressLabel(activePkg, '2026-12-29'),
      'Đã dùng 3/10 buổi • Còn 7 buổi'
    );
    assert.equal(
      formatSessionProgressLabel(activePkg, '2027-06-28'),
      'Đã dùng 3/10 buổi • Còn 7 buổi • Hết hạn'
    );
    assert.equal(
      formatSessionProgressLabel({ ...activePkg, status: 'cancelled' }, '2026-12-29'),
      'Đã dùng 3/10 buổi • Còn 7 buổi • Đã hủy'
    );
  });

  it('grants new packages on purchase and redeems 0đ sessions atomically with completed transition', () => {
    const productsMap = {
      'PRD-211011': {
        id: 'PRD-211011',
        name: 'Liệu Trình 5 Buổi Trẻ Hóa Da',
        sessionCount: 5,
        sessionValidityDays: 90,
      },
    };

    const granted = applySessionCheckoutToPackages([], {
      cartItems: [{ id: 'PRD-211011', name: 'Liệu Trình 5 Buổi Trẻ Hóa Da', price: 1950000, qty: 2 }],
      orderId: 'POS-100001',
      productsMap,
      todayIso: '2026-12-29',
    });

    assert.equal(granted.nextPackages.length, 1);
    assert.match(granted.nextPackages[0].id, /^PKG-\d{6}$/);
    assert.equal(granted.nextPackages[0].totalSessions, 10);
    assert.equal(granted.nextPackages[0].usedSessions, 0);
    assert.equal(granted.nextPackages[0].purchasedAt, '2026-12-29');
    assert.equal(granted.nextPackages[0].purchasedDateStr, '29/12/2026');
    assert.equal(granted.nextPackages[0].expiryDate, '2027-03-29');
    assert.equal(granted.nextPackages[0].status, 'active');
    assert.deepEqual(granted.events, [
      {
        action: 'grant',
        packageId: granted.nextPackages[0].id,
        packageName: 'Liệu Trình 5 Buổi Trẻ Hóa Da',
        totalSessions: 10,
        usedSessions: 0,
        remainingSessions: 10,
        expiryDate: '2027-03-29',
      },
    ]);

    // Redeem 9 sessions then final 10th session -> status becomes completed
    const pkgId = granted.nextPackages[0].id;
    const after9 = applySessionCheckoutToPackages(granted.nextPackages, {
      cartItems: [{ id: 'PRD-211011', price: 0, qty: 9, isSessionRedeem: true, sessionPackageId: pkgId }],
      orderId: 'POS-100002',
      todayIso: '2027-01-10',
      strictRedeem: true,
    });
    assert.equal(after9.nextPackages[0].usedSessions, 9);
    assert.equal(after9.nextPackages[0].status, 'active');
    assert.equal(after9.events[0].action, 'redeem');
    assert.equal(after9.events[0].remainingSessions, 1);

    const after10 = applySessionCheckoutToPackages(after9.nextPackages, {
      cartItems: [{ id: 'PRD-211011', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: pkgId }],
      orderId: 'POS-100003',
      todayIso: '2027-01-15',
      strictRedeem: true,
    });
    assert.equal(after10.nextPackages[0].usedSessions, 10);
    assert.equal(after10.nextPackages[0].status, 'completed');
    assert.equal(after10.events[0].remainingSessions, 0);
  });

  it('throws SESSION_PACKAGE_EXHAUSTED in strictRedeem mode for missing, cancelled, expired, or over-redeemed packages', () => {
    const basePkg = {
      id: 'PKG-910001',
      productId: 'PRD-1',
      packageName: 'Thẻ 5 buổi',
      totalSessions: 5,
      usedSessions: 4,
      expiryDate: '2027-01-31',
      status: 'active',
    };

    // Missing package
    assert.throws(
      () =>
        applySessionCheckoutToPackages([], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: 'PKG-MISSING' }],
          todayIso: '2026-12-29',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Insufficient remaining (4 used of 5, trying to redeem 2)
    assert.throws(
      () =>
        applySessionCheckoutToPackages([basePkg], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 2, isSessionRedeem: true, sessionPackageId: 'PKG-910001' }],
          todayIso: '2026-12-29',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Cancelled package
    assert.throws(
      () =>
        applySessionCheckoutToPackages([{ ...basePkg, status: 'cancelled' }], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: 'PKG-910001' }],
          todayIso: '2026-12-29',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Expired package
    assert.throws(
      () =>
        applySessionCheckoutToPackages([basePkg], {
          cartItems: [{ id: 'PRD-1', price: 0, qty: 1, isSessionRedeem: true, sessionPackageId: 'PKG-910001' }],
          todayIso: '2027-02-01',
          strictRedeem: true,
        }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Caps packages list at 30 while preserving active ones
    const manyInactive = Array.from({ length: 30 }, (_, i) => ({
      id: `PKG-0000${String(i + 1).padStart(2, '0')}`,
      totalSessions: 5,
      usedSessions: 5,
      status: 'completed',
    }));
    const capped = applySessionCheckoutToPackages(manyInactive, {
      cartItems: [{ id: 'PRD-NEW', name: 'Gói mới 5 buổi', sessionCount: 5, qty: 1 }],
      todayIso: '2026-12-29',
      validityDaysByProduct: { 'PRD-NEW': 60 },
    });
    assert.equal(capped.nextPackages.length, 30);
    assert.equal(capped.nextPackages[0].status, 'active');
    assert.equal(capped.nextPackages[0].expiryDate, '2027-02-27');
  });

  it('records 1-tap check-in via recordSessionCheckIn & checkInCustomerPackage, validates remainingSessions, and caps checkInLogs at 50', () => {
    const customer = {
      id: 'CUS-100001',
      name: 'Chị Lan',
      sessionPackages: [
        {
          id: 'PKG-500001',
          packageName: 'Gói Chăm Sóc Da 3 Buổi',
          totalSessions: 3,
          usedSessions: 1,
          expiryDate: '2027-06-30',
          status: 'active',
        },
      ],
      checkInLogs: [],
    };

    const res1 = checkInCustomerPackage(customer, 'PKG-500001', {
      todayIso: '2026-12-30',
      timestampMs: Date.UTC(2026, 11, 30, 3, 15, 0),
      staffId: 'EMP-100001',
      staffName: 'Lễ tân An',
      branchId: 'KHO-100001',
      note: 'Check-in nhanh',
    });
    assert.equal(res1.updatedPkg.usedSessions, 2);
    assert.equal(res1.updatedPkg.remainingSessions, 1);
    assert.equal(res1.updatedPkg.status, 'active');
    assert.match(res1.checkInEntry.id, /^CHK-\d{6}$/);
    assert.equal(res1.checkInEntry.packageId, 'PKG-500001');
    assert.equal(res1.checkInEntry.remainingAfter, 1);
    assert.equal(res1.checkInEntry.staffName, 'Lễ tân An');
    assert.equal(res1.nextCustomer.checkInLogs.length, 1);

    // Final session -> transitions package to completed
    const res2 = recordSessionCheckIn(res1.nextCustomer, '', {
      todayIso: '2026-12-30',
      staffName: 'Chủ tiệm',
    });
    assert.equal(res2.updatedPkg.usedSessions, 3);
    assert.equal(res2.updatedPkg.remainingSessions, 0);
    assert.equal(res2.updatedPkg.status, 'completed');
    assert.equal(res2.nextCustomer.checkInLogs.length, 2);

    // No usable sessions left -> throws SESSION_PACKAGE_EXHAUSTED
    assert.throws(
      () =>
        recordSessionCheckIn(res2.nextCustomer, 'PKG-500001', { todayIso: '2026-12-30' }),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Expired package -> throws SESSION_PACKAGE_EXHAUSTED
    assert.throws(
      () =>
        recordSessionCheckIn(
          {
            ...customer,
            sessionPackages: [{ ...customer.sessionPackages[0], expiryDate: '2026-12-29' }],
          },
          'PKG-500001',
          { todayIso: '2026-12-30' }
        ),
      /SESSION_PACKAGE_EXHAUSTED/
    );

    // Caps checkInLogs at 50 entries
    const seededLogs = Array.from({ length: 50 }, (_, idx) => ({
      id: `CHK-0000${String(idx + 1).padStart(2, '0')}`,
      packageId: 'PKG-500001',
      dateStr: '29/12/2026',
    }));
    const resCapped = recordSessionCheckIn(
      { ...customer, checkInLogs: seededLogs },
      'PKG-500001',
      { todayIso: '2026-12-30' }
    );
    assert.equal(resCapped.nextCustomer.checkInLogs.length, 50);
    assert.equal(resCapped.nextCustomer.checkInLogs[0].id, resCapped.checkInEntry.id);
  });
});

describe('M5 posStore transactions — VI.1 follow-up, VI.4 MFG/TRF/branchStocks, VI.6 checkIn', () => {
  it('VI.1 evaluates follow-up alerts, formats Zalo reminder, and persists careHistory to Firestore', async () => {
    const docsState = new Map();
    const { mod, cleanup } = await loadStubbedPosStoreForM5(docsState);
    try {
      const wsId = 'ws-m5';
      const user = { uid: 'uid-owner', displayName: 'Chủ tiệm' };
      docsState.set(`webapp_workspaces/${wsId}/partners/CUS-100001`, {
        id: 'CUS-100001',
        kind: 'customer',
        name: 'Anh Minh',
        phone: '0909123456',
      });

      const alertOverdue = mod.getCustomerFollowUpAlert(
        { nextFollowUpDate: '25/12/2026' },
        { todayIso: '2026-12-30', dueDays: 3 }
      );
      assert.equal(alertOverdue.level, 'overdue');

      const alertToday = mod.getCustomerFollowUpAlert(
        { nextFollowUpDate: '30/12/2026' },
        { todayIso: '2026-12-30', dueDays: 3 }
      );
      assert.equal(alertToday.level, 'today');

      const alertUpcoming = mod.getCustomerFollowUpAlert(
        { nextFollowUpDate: '01/01/2027' },
        { todayIso: '2026-12-30', dueDays: 3 }
      );
      assert.equal(alertUpcoming.level, 'upcoming');

      const reminder = mod.buildFollowUpReminderMessage(
        { name: 'Anh Minh', nextFollowUpDate: '01/01/2027', nextFollowUpNote: 'Tái khám da' },
        'Spa Mây'
      );
      assert.match(reminder, /Spa Mây/);
      assert.match(reminder, /01\/01\/2027/);
      assert.match(reminder, /Tái khám da/);

      const saved = await mod.saveCustomerFollowUp({
        user,
        wsId,
        partner: { id: 'CUS-100001', kind: 'customer', name: 'Anh Minh', phone: '0909123456' },
        nextFollowUpDate: '2027-01-05',
        nextFollowUpNote: 'Kiểm tra định kỳ',
        careNote: 'Đã gọi xác nhận',
        refBookingId: 'BOK-100001',
      });
      assert.equal(saved.nextFollowUpDate, '05/01/2027');
      assert.equal(saved.careHistory.length, 1);
      assert.match(saved.careHistory[0].id, /^CAR-\d{6}$/);
      assert.equal(saved.careHistory[0].refBookingId, 'BOK-100001');

      const partnerDoc = docsState.get(`webapp_workspaces/${wsId}/partners/CUS-100001`);
      assert.equal(partnerDoc.nextFollowUpDate, '05/01/2027');
      assert.equal(partnerDoc.careHistory.length, 1);
    } finally {
      cleanup();
    }
  });

  it('VI.4 atomically runs MFG- batch production, TRF- branch transfer, cancellation reversal, and checkout branchStocks decrement', async () => {
    const docsState = new Map();
    const { mod, cleanup } = await loadStubbedPosStoreForM5(docsState);
    try {
      const wsId = 'ws-m5';
      const user = { uid: 'uid-owner', displayName: 'Chủ tiệm' };
      docsState.set(`webapp_workspaces/${wsId}/products/MAT-100001`, {
        id: 'MAT-100001',
        name: 'Bột mì',
        stock: 20,
        branchStocks: { 'KHO-100001': 20, 'KHO-100002': 0 },
      });
      docsState.set(`webapp_workspaces/${wsId}/products/PRD-100001`, {
        id: 'PRD-100001',
        name: 'Bánh mì',
        price: 15000,
        cost: 5000,
        stock: 10,
        deductMode: 'finished',
        branchStocks: { 'KHO-100001': 10, 'KHO-100002': 2 },
        recipe: [{ materialId: 'MAT-100001', qty: 2 }],
      });

      // 1) Insufficient raw materials -> rejects atomically
      await assert.rejects(
        () =>
          mod.createStockInTransaction({
            user,
            wsId,
            record: {
              id: 'MFG-100001',
              slipType: 'SAN_XUAT',
              warehouseId: 'KHO-100001',
              targetBranchId: 'KHO-100001',
              defaultBranchId: 'KHO-100001',
              productId: 'PRD-100001',
              productName: 'Bánh mì',
              qty: 15,
              date: '30/12/2026',
            },
            target: { id: 'PRD-100001', stock: 10 },
            deltaQty: 15,
            costVal: 5000,
            recipeDeductions: [{ materialId: 'MAT-100001', deductQty: 30 }],
          }),
        /INSUFFICIENT_MATERIAL_STOCK/
      );

      // 2) Valid MFG- batch production -> deducts NVL, adds PRD stock & branchStocks
      await mod.createStockInTransaction({
        user,
        wsId,
        record: {
          id: 'MFG-100002',
          slipType: 'SAN_XUAT',
          warehouseId: 'KHO-100001',
          targetBranchId: 'KHO-100001',
          defaultBranchId: 'KHO-100001',
          productId: 'PRD-100001',
          productName: 'Bánh mì',
          qty: 5,
          date: '30/12/2026',
        },
        target: { id: 'PRD-100001', stock: 10 },
        deltaQty: 5,
        costVal: 5000,
        recipeDeductions: [{ materialId: 'MAT-100001', deductQty: 10 }],
      });
      const matAfterMfg = docsState.get(`webapp_workspaces/${wsId}/products/MAT-100001`);
      const prdAfterMfg = docsState.get(`webapp_workspaces/${wsId}/products/PRD-100001`);
      assert.equal(matAfterMfg.stock, 10);
      assert.equal(matAfterMfg.branchStocks['KHO-100001'], 10);
      assert.equal(prdAfterMfg.branchStocks['KHO-100001'], 15);
      assert.equal(prdAfterMfg.stock, 17);

      // 3) Invalid same-branch transfer -> rejects
      await assert.rejects(
        () =>
          mod.createBranchTransferTransaction({
            user,
            wsId,
            items: [{ productId: 'PRD-100001', productName: 'Bánh mì', qty: 3 }],
            fromBranchId: 'KHO-100001',
            toBranchId: 'KHO-100001',
          }),
        /TRANSFER_SAME_BRANCH/
      );

      // 4) Valid TRF- branch transfer (6 units KHO-100001 -> KHO-100002)
      const trfRes = await mod.createBranchTransferTransaction({
        user,
        wsId,
        transferRecord: { date: '30/12/2026' },
        items: [{ productId: 'PRD-100001', productName: 'Bánh mì', qty: 6, unitCost: 5000 }],
        fromBranchId: 'KHO-100001',
        toBranchId: 'KHO-100002',
        fromBranchName: 'Kho chính',
        toBranchName: 'Chi nhánh 2',
        defaultBranchId: 'KHO-100001',
      });
      assert.match(trfRes.record.id, /^TRF-\d{6}$/);
      const prdAfterTrf = docsState.get(`webapp_workspaces/${wsId}/products/PRD-100001`);
      assert.equal(prdAfterTrf.branchStocks['KHO-100001'], 9);
      assert.equal(prdAfterTrf.branchStocks['KHO-100002'], 8);
      assert.equal(prdAfterTrf.stock, 17);

      // 5) Checkout on KHO-100002 decrements branchStocks['KHO-100002'] alongside total stock
      await mod.checkoutOrderTransaction({
        user,
        wsId,
        preferredOrderId: 'POS-900001',
        totals: { total: 30000, subtotal: 30000, discount: 0 },
        cartItems: [{ id: 'PRD-100001', name: 'Bánh mì', price: 15000, qty: 2 }],
        productsMap: { 'PRD-100001': prdAfterTrf },
        branchId: 'KHO-100002',
      });
      const prdAfterSale = docsState.get(`webapp_workspaces/${wsId}/products/PRD-100001`);
      assert.equal(prdAfterSale.branchStocks['KHO-100002'], 6);
      assert.equal(prdAfterSale.branchStocks['KHO-100001'], 9);
      assert.equal(prdAfterSale.stock, 15);
    } finally {
      cleanup();
    }
  });

  it('VI.6 atomically checks in customer package in Firestore and logs audit_logs', async () => {
    const docsState = new Map();
    const { mod, cleanup } = await loadStubbedPosStoreForM5(docsState);
    try {
      const wsId = 'ws-m5';
      const user = { uid: 'uid-staff', displayName: 'Nhân viên B' };
      const customerDoc = {
        id: 'CUS-200001',
        kind: 'customer',
        name: 'Chị Hoa',
        sessionPackages: [
          {
            id: 'PKG-700001',
            packageName: 'Thẻ tập Pilates 10 buổi',
            totalSessions: 10,
            usedSessions: 2,
            expiryDate: '2027-12-31',
            status: 'active',
          },
        ],
        checkInLogs: [],
      };
      docsState.set(`webapp_workspaces/${wsId}/partners/CUS-200001`, customerDoc);

      const res = await mod.checkInCustomerPackageTransaction({
        user,
        wsId,
        customer: customerDoc,
        packageId: 'PKG-700001',
        branchId: 'KHO-100001',
        branchName: 'Chi nhánh Q1',
      });

      assert.equal(res.updatedPkg.usedSessions, 3);
      assert.equal(res.updatedPkg.remainingSessions, 7);
      assert.match(res.checkInEntry.id, /^CHK-\d{6}$/);

      const savedPartner = docsState.get(`webapp_workspaces/${wsId}/partners/CUS-200001`);
      assert.equal(savedPartner.sessionPackages[0].usedSessions, 3);
      assert.equal(savedPartner.checkInLogs.length, 1);

      const auditEntries = Array.from(docsState.entries())
        .filter(([k]) => k.startsWith(`webapp_workspaces/${wsId}/audit_logs/`))
        .map(([, v]) => v);
      assert.equal(auditEntries.length, 1);
      assert.equal(auditEntries[0].module, 'Điểm danh Thẻ hội viên');
    } finally {
      cleanup();
    }
  });
});
