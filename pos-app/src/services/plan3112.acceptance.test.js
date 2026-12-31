import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import {
  allocateSerials,
  computeOrderDeliveryProgress,
  lookupWarrantyRecords,
  restoreSerials,
} from './inventoryLots.js';
import {
  INDUSTRY_PRESETS,
  resolveIndustryPreset,
} from './industryPresets.js';
import {
  hashManagerPasscode,
  verifyManagerPasscode,
} from './crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

function loadSharedCatalog() {
  const code = fs.readFileSync(path.join(REPO_ROOT, 'shared-catalog.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx, { filename: 'shared-catalog.js' });
  return JSON.parse(JSON.stringify(ctx.window.FILEDILAM_SHARED_CATALOG));
}

async function loadStubbedPosStore(docsState = new Map()) {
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

  globalThis.__fdlPlan3112StoreHooks = {
    getDoc: async (ref) => {
      const val = docsState.get(ref.path);
      return { exists: () => val !== undefined, id: ref.id, data: () => val };
    },
    setDoc: async (ref, data, opts) => applyWrite(ref.path, data, Boolean(opts?.merge)),
    deleteDoc: async (ref) => {
      docsState.delete(ref.path);
    },
    getDocs: async (q) => {
      const colPath = q?.col?.path || '';
      const constraints = Array.isArray(q?.constraints) ? q.constraints : [];
      const matches = [];
      for (const [p, val] of docsState.entries()) {
        if (!colPath || !p.startsWith(`${colPath}/`)) continue;
        const ok = constraints.every((c) => {
          if (!c || !c.field) return true;
          if (c.op === '==') return val?.[c.field] === c.val;
          return true;
        });
        if (ok) {
          const id = p.split('/').pop();
          matches.push({ id, data: () => val, ref: { path: p, id } });
        }
      }
      return {
        empty: matches.length === 0,
        docs: matches,
        forEach: (cb) => matches.forEach(cb),
      };
    },
    runTransaction: async (fn) => {
      const txOps = [];
      const tx = {
        get: async (ref) => {
          const val = docsState.get(ref.path);
          return { exists: () => val !== undefined, id: ref.id, data: () => val };
        },
        set: (ref, data, opts) => txOps.push({ type: 'set', ref, data, merge: Boolean(opts?.merge) }),
        update: (ref, data) => txOps.push({ type: 'update', ref, data }),
        delete: (ref) => txOps.push({ type: 'delete', ref }),
      };
      const result = await fn(tx);
      for (const op of txOps) {
        if (op.type === 'delete') docsState.delete(op.ref.path);
        else applyWrite(op.ref.path, op.data, op.type === 'update' || op.merge);
      }
      return result;
    },
    writeBatch: () => {
      const ops = [];
      return {
        set: (ref, data, opts) => ops.push(() => applyWrite(ref.path, data, Boolean(opts?.merge))),
        delete: (ref) => ops.push(() => docsState.delete(ref.path)),
        commit: async () => {
          for (const op of ops) op();
        },
      };
    },
  };

  const stubPlugin = {
    name: 'plan3112-posstore-stub',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-fb', namespace: 'p3112s' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-fs', namespace: 'p3112s' }));
      build.onLoad({ filter: /^stub-fb$/, namespace: 'p3112s' }, () => ({
        contents: 'export const db = { __mem: true }; export const auth = null;',
        loader: 'js',
      }));
      build.onLoad({ filter: /^stub-fs$/, namespace: 'p3112s' }, () => ({
        contents: `
          const h = () => globalThis.__fdlPlan3112StoreHooks;
          export const doc = (_db, ...segs) => ({ path: segs.join('/'), id: segs[segs.length - 1] });
          export const collection = (_db, ...segs) => ({ path: segs.join('/') });
          export const getDoc = async (ref) => h().getDoc(ref);
          export const setDoc = async (ref, data, opts) => h().setDoc(ref, data, opts);
          export const getDocs = async (q) => h().getDocs(q);
          export const addDoc = async () => ({ id: 'err-1' });
          export const deleteDoc = async (ref) => h().deleteDoc(ref);
          export const increment = (n) => ({ __inc: Number(n) || 0 });
          export const limit = (n) => ({ __limit: n });
          export const orderBy = (f, d) => ({ __orderBy: f, dir: d });
          export const onSnapshot = () => () => {};
          export const query = (col, ...constraints) => ({ col, constraints });
          export const where = (field, op, val) => ({ field, op, val });
          export const runTransaction = async (_db, fn) => h().runTransaction(fn);
          export const serverTimestamp = () => ({ __ts: true });
          export const writeBatch = () => h().writeBatch();
        `,
        loader: 'js',
      }));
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
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPlan3112StoreHooks;
    },
  };
}

async function loadStubbedComponent(relPathFromSrc) {
  globalThis.__fdlPlan3112CompHooks = { React, LucideAll };
  const stubPlugin = {
    name: 'plan3112-comp-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p3112c' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p3112c' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p3112c' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p3112c' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p3112c' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p3112c' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'p3112c' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `const R = globalThis.__fdlPlan3112CompHooks.React; export default R;\n${reexports}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p3112c' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'icons'
        );
        const lines = iconKeys.map(
          (k) => `export const ${k} = (props) => React.createElement('span', { 'data-icon': '${k}', className: props?.className });`
        );
        return {
          contents: `import React from 'react';\n${lines.join('\n')}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p3112c' }, () => ({
        contents: `
          export const db = null;
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p3112c' }, () => ({
        contents: `
          const noop = () => {};
          export const getApps = () => [];
          export const initializeApp = () => ({});
          export const getFirestore = () => ({});
          export const initializeFirestore = () => ({});
          export const memoryLocalCache = () => ({});
          export const doc = noop; export const collection = noop;
          export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
          export const setDoc = async () => {}; export const updateDoc = async () => {};
          export const getDocs = async () => ({ empty: true, docs: [], forEach: noop });
          export const addDoc = async () => ({ id: 'stub' });
          export const deleteDoc = async () => {}; export const onSnapshot = () => noop;
          export const query = (x) => x; export const where = () => ({}); export const limit = () => ({});
          export const orderBy = () => ({}); export const arrayUnion = (...args) => args;
          export const increment = (n) => n; export const serverTimestamp = () => ({});
          export const writeBatch = () => ({ set: noop, delete: noop, commit: async () => {} });
          export const runTransaction = async () => {};
          export const getAuth = () => ({ currentUser: null });
          export const setPersistence = async () => {};
          export const browserLocalPersistence = {};
          export const browserSessionPersistence = {};
          export const onAuthStateChanged = () => noop;
          export const signInWithEmailAndPassword = async () => ({ user: null });
          export const signInWithPopup = async () => ({ user: null });
          export const signOut = async () => {};
          export const EmailAuthProvider = { credential: noop };
          export const linkWithCredential = async () => {};
          export const linkWithPopup = async () => ({ user: null });
          export const reauthenticateWithCredential = async () => {};
          export const reauthenticateWithPopup = async () => ({ user: null });
          export const updatePassword = async () => {};
          export const updateProfile = async () => {};
          export const sendEmailVerification = async () => {};
          export const GoogleAuthProvider = function GoogleAuthProvider() {};
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p3112c' }, () => ({
        contents: 'export const utils = {}; export const writeFile = () => {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p3112c' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} }; export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });',
        loader: 'js',
      }));
    },
  };

  const entry = path.join(POS_APP_ROOT, 'src', relPathFromSrc);
  const built = await esbuildBuild({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPlan3112CompHooks;
    },
  };
}

describe('PLAN 3112 Acceptance Suite (PHASE II -> PHASE VIII)', () => {
  it('PHASE II (II.1 & II.2): computeRentalAvailability returns Còn X/Y & getDeadlineAlertMeta classifies Trễ hạn / Sắp đến hạn / normal', async () => {
    const { mod, cleanup } = await loadStubbedPosStore();
    try {
      const products = [
        { id: 'PRD-100001', name: 'Váy cưới đuôi cá', stock: 5 },
        { id: 'PRD-100002', name: 'Máy ảnh Sony A7 IV', stock: 3 },
      ];
      const orders = [
        {
          id: 'POS-810001',
          ticketStatus: 'received',
          customerName: 'Cô dâu Lan',
          returnDate: '2026-12-31',
          items: [{ id: 'PRD-100001', qty: 2 }],
        },
        {
          id: 'POS-810002',
          ticketStatus: 'ready',
          customerName: 'Studio Minh',
          returnDate: '2026-12-31',
          items: [{ id: 'PRD-100001', qty: 1 }],
        },
        {
          id: 'POS-810003',
          ticketStatus: 'returned',
          items: [{ id: 'PRD-100001', qty: 1 }],
        },
        {
          id: 'POS-810004',
          ticketStatus: 'received',
          status: 'cancelled',
          items: [{ id: 'PRD-100002', qty: 2 }],
        },
        {
          id: 'POS-810005',
          ticketStatus: 'processing',
          isDemo: false,
          active: false,
          items: [{ id: 'PRD-100002', qty: 1 }],
        },
      ];

      const avail = mod.computeRentalAvailability(products, orders);
      assert.equal(avail.byProductId['PRD-100001'].totalOwned, 5);
      assert.equal(avail.byProductId['PRD-100001'].rentedQty, 3);
      assert.equal(avail.byProductId['PRD-100001'].availableQty, 2);
      assert.equal(avail.byProductId['PRD-100001'].holders.length, 2);
      assert.equal(avail.byProductId['PRD-100002'].availableQty, 3);

      const refNow = new Date(2026, 11, 30, 12, 0, 0).getTime(); // 30/12/2026 12:00
      const overdue = mod.getDeadlineAlertMeta('2026-12-29', '18:00', refNow);
      assert.equal(overdue.level, 'overdue');
      assert.equal(overdue.label, 'Trễ hạn');

      const dueSoon = mod.getDeadlineAlertMeta('2026-12-31', '10:00', refNow);
      assert.equal(dueSoon.level, 'due_soon');
      assert.equal(dueSoon.label, 'Sắp đến hạn');

      const normal = mod.getDeadlineAlertMeta('2027-01-05', '09:00', refNow);
      assert.equal(normal.level, 'normal');
      assert.equal(normal.label, '');
    } finally {
      cleanup();
    }
  });

  it('PHASE III & IV: LoginPage UI copy/layout & unified GMAIL_LINKED_TO_OTHER_UID message in LoginPage.jsx and App.jsx', async () => {
    const { mod, cleanup } = await loadStubbedComponent('pages/LoginPage.jsx');
    try {
      const LoginPage = mod.default;
      const html = renderToStaticMarkup(
        React.createElement(LoginPage, {
          onEnterGuestTrial: () => {},
          onBackToHome: () => {},
        })
      );
      assert.match(html, /Đăng nhập với Google/);
      assert.match(html, />Đăng nhập<\/button>/);
      assert.doesNotMatch(html, /Đăng nhập vào Quầy Thu tiền \(POS\)/);
      assert.match(html, /Dùng thử miễn phí/);
      assert.match(html, /Về trang chủ File Đi Làm/);
      assert.match(html, /Cần hỗ trợ\?/);
      assert.match(html, /Nhắn Zalo 0938\.134\.576/);
      assert.match(html, /max-w-\[1200px\]/);
      assert.match(html, /max-w-\[420px\]/);
      assert.doesNotMatch(html, /max-w-\[482px\]/);
      assert.doesNotMatch(html, /id="main-login-support-phone"/);
      assert.doesNotMatch(html, /Nhập SĐT để CSKH gọi lại/);
      assert.doesNotMatch(html, /Hỗ trợ:\s*0938\.134\.576/);
    } finally {
      cleanup();
    }

    const expectedMsg =
      'Gmail này đang liên kết với một tài khoản SĐT — vui lòng đăng nhập bằng SĐT đó (hoặc vào Tài khoản của tôi để Liên kết Google).';
    const loginSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/LoginPage.jsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    const loginConflictBlock = loginSrc.match(/GMAIL_LINKED_TO_OTHER_UID[\s\S]{0,400}/)?.[0] || '';
    const appConflictBlock = appSrc.match(/GMAIL_LINKED_TO_OTHER_UID[\s\S]{0,400}/)?.[0] || '';
    assert.ok(loginConflictBlock.includes(expectedMsg), 'LoginPage.jsx GMAIL_LINKED_TO_OTHER_UID block must use updated message');
    assert.ok(appConflictBlock.includes(expectedMsg), 'App.jsx GMAIL_LINKED_TO_OTHER_UID block must use updated message');
    assert.equal(
      loginConflictBlock.includes('hãy đăng nhập Google để vào đúng shop'),
      false,
      'LoginPage.jsx GMAIL_LINKED_TO_OTHER_UID block must not contain reversed message'
    );
  });

  it('PHASE V: shared-catalog.js has 29/29 readyForOnboarding, 34 provinces, preserves ecom, and removes MACRO_GROUPS/shop_slugs', async () => {
    const catalog = loadSharedCatalog();
    assert.equal(catalog.industries.length, 29);
    assert.equal(
      catalog.industries.every((ind) => ind.readyForOnboarding === true),
      true,
      'All 29/29 L1 industries in shared-catalog.js must have readyForOnboarding: true'
    );
    assert.ok(Array.isArray(catalog.provinces));
    assert.equal(catalog.provinces.length, 34);

    assert.ok(INDUSTRY_PRESETS.ecom, 'INDUSTRY_PRESETS.ecom must remain defined for legacy workspaces');
    assert.equal(resolveIndustryPreset('ecom').id, 'retail_general');

    const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    const onboardingSrc = fs.readFileSync(
      path.join(POS_APP_ROOT, 'src/components/OnboardingModal.jsx'),
      'utf8'
    );
    assert.equal(indexHtml.includes('MACRO_GROUPS'), false);
    assert.equal(indexHtml.includes('shop_slugs'), false);
    assert.equal(indexHtml.includes('fdl-btype-card'), false);
    assert.equal(onboardingSrc.includes('MACRO_GROUPS'), false);
    assert.equal(onboardingSrc.includes('shop_slugs'), false);

    // Ensure posStore.js preserves {uid}_pos_ecom
    const docsState = new Map([
      [
        'webapp_workspaces/uid_ecom_owner_pos_ecom',
        {
          ownerUid: 'uid_ecom_owner',
          appId: 'pos',
          industry: 'ecom',
          industryId: 'ecom',
          shopName: 'Kho Sỉ Cũ',
          demoCleared: true,
        },
      ],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const wsId = await storeMod.ensureWorkspaceAndSeed(
        { uid: 'uid_ecom_owner', email: 'old@gmail.com', displayName: 'Old Owner' },
        'retail_general',
        { explicitIndustry: true }
      );
      assert.equal(wsId, 'uid_ecom_owner_pos_ecom');
    } finally {
      cleanup();
    }
  });

  it('PHASE VI & VII: inventoryLots, posStore, ReceiptModal & 29/29 green coverage in shared-catalog.js', async () => {
    // 1. inventoryLots.js: allocateSerials, restoreSerials, lookupWarrantyRecords, computeOrderDeliveryProgress
    const initialSerials = [
      { code: 'IMEI-001', status: 'in_stock', warrantyMonths: 12 },
      { code: 'IMEI-002', status: 'in_stock', warrantyMonths: 12 },
    ];
    const alloc = allocateSerials(initialSerials, ['IMEI-001'], {
      status: 'sold',
      orderId: 'POS-910001',
      soldAtIso: '2026-12-30',
      warrantyMonths: 12,
      customerPhone: '0938134576',
      customerName: 'Anh Hải',
      strict: true,
    });
    assert.equal(alloc.allocatedSerials.length, 1);
    assert.equal(alloc.warrantyExpiresAt, '2027-12-30');
    assert.equal(alloc.nextSerials[0].status, 'sold');

    const warrantyHits = lookupWarrantyRecords({
      products: [{ id: 'PRD-PHONE', name: 'iPhone 16', serials: alloc.nextSerials }],
      orders: [],
      query: 'IMEI-001',
      todayIso: '2027-01-01',
    });
    assert.equal(warrantyHits.length, 1);
    assert.equal(warrantyHits[0].isActiveWarranty, true);

    const restored = restoreSerials(alloc.nextSerials, { orderId: 'POS-910001' });
    assert.deepEqual(restored.restoredCodes, ['IMEI-001']);
    assert.equal(restored.nextSerials[0].status, 'in_stock');

    const delivProgress = computeOrderDeliveryProgress({
      items: [{ id: 'PRD-MAT', name: 'Thép hộp', qty: 10 }],
      deliveryBatches: [{ id: 'DLV-1', items: [{ productId: 'PRD-MAT', qty: 4 }] }],
    });
    assert.equal(delivProgress.totalOrdered, 10);
    assert.equal(delivProgress.totalDelivered, 4);
    assert.equal(delivProgress.totalRemaining, 6);
    assert.equal(delivProgress.isFullyDelivered, false);

    // 2. posStore.js: Phase VI & VII helpers & transactions
    const docsState = new Map([
      [
        'webapp_workspaces/ws-p3112/orders/POS-920001',
        {
          id: 'POS-920001',
          total: 5000000,
          paidAmount: 1000000,
          debtAmount: 4000000,
          status: 'unpaid',
          progressStage: 'deposit',
          contractMilestones: [
            { id: 'MS-1', name: 'Đặt cọc', amount: 1000000, status: 'paid', paidAmount: 1000000 },
            { id: 'MS-2', name: 'Nghiệm thu', amount: 4000000, status: 'pending', paidAmount: 0 },
          ],
        },
      ],
      [
        'webapp_workspaces/ws-p3112/orders/POS-920002',
        { id: 'POS-920002', total: 1500000, status: 'paid' },
      ],
    ]);
    const { mod: storeMod, cleanup: storeCleanup } = await loadStubbedPosStore(docsState);
    try {
      assert.deepEqual(storeMod.GOLD_PURITY_OPTIONS, ['9999', '999', '750', '610', '18K', '14K']);
      assert.equal(storeMod.computeLaundryLineTotal(3.5, 20000), 70000);

      const meter = storeMod.computeUtilityMeterReading({
        electricStart: 100,
        electricEnd: 150,
        electricRate: 3500,
        waterStart: 20,
        waterEnd: 28,
        waterRate: 15000,
        monthKey: '2026-12',
      });
      assert.equal(meter.valid, true);
      assert.equal(meter.electricUsage, 50);
      assert.equal(meter.waterUsage, 8);
      assert.equal(meter.totalAmount, 295000);

      const invalidMeter = storeMod.computeUtilityMeterReading({
        electricStart: 200,
        electricEnd: 150,
        electricRate: 3500,
      });
      assert.equal(invalidMeter.valid, false);

      const maintAlerts = storeMod.getVehicleMaintenanceAlerts(
        [
          {
            id: 'CUS-1',
            name: 'Anh Hùng',
            vehicles: [
              {
                id: 'VEH-1',
                plate: '59A1-12345',
                nextServiceDate: '29/12/2026',
              },
            ],
          },
        ],
        { todayIso: '2026-12-30' },
        7
      );
      assert.equal(maintAlerts.length, 1);
      assert.equal(maintAlerts[0].vehicle.plate, '59A1-12345');
      assert.equal(maintAlerts[0].alert.level, 'overdue');

      assert.throws(
        () =>
          storeMod.validateOrderPayloadSize({
            items: Array.from({ length: 20 }, (_, i) => ({
              id: `PRD-${i}`,
              sampleImageUrl: 'data:image/jpeg;base64,' + 'X'.repeat(50000),
            })),
          }),
        /ORDER_PAYLOAD_TOO_LARGE/
      );

      const msRes = await storeMod.recordContractMilestonePayment({
        user: { uid: 'u1', displayName: 'Chủ shop' },
        wsId: 'ws-p3112',
        order: docsState.get('webapp_workspaces/ws-p3112/orders/POS-920001'),
        milestoneId: 'MS-2',
        paymentMethod: 'cash',
        isDemoMode: false,
      });
      assert.equal(msRes.order.status, 'paid');
      assert.equal(msRes.order.debtAmount, 0);
      assert.match(msRes.txnEntry.id, /^TXN-\d{6}$/);

      const tripRes = await storeMod.createTripManifestTransaction({
        user: { uid: 'u1', displayName: 'Điều phối' },
        wsId: 'ws-p3112',
        driverName: 'Tài xế Nam',
        vehiclePlate: '51C-88899',
        routeName: 'SG - Bình Dương',
        orderIds: ['POS-920002'],
        tripExpenses: { fuel: 300000, toll: 50000, other: 20000 },
        isDemoMode: false,
      });
      assert.match(tripRes.tripManifestId, /^TRP-\d{6}$/);
      assert.equal(tripRes.totalExpenses, 370000);
      assert.match(tripRes.txnEntry.id, /^TXN-\d{6}$/);
      assert.equal(
        docsState.get('webapp_workspaces/ws-p3112/orders/POS-920002').tripManifestId,
        tripRes.tripManifestId
      );
    } finally {
      storeCleanup();
    }

    // 3. ReceiptModal.jsx: serial/warranty, gift card, utility meter, gold weight/purity/craftFee
    const { mod: rmMod, cleanup: rmCleanup } = await loadStubbedComponent('components/ReceiptModal.jsx');
    try {
      const { DocumentPrintPreview, buildEscPosText } = rmMod;
      const orderPayload = {
        id: 'POS-930001',
        customerName: 'Chị Ngọc',
        customerPhone: '0938134576',
        giftCardNote: 'Chúc mừng tân gia!',
        sampleImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
        utilityMeterReading: {
          monthKey: '2026-12',
          electricStart: 10,
          electricEnd: 30,
          electricUsage: 20,
          electricRate: 3500,
          electricAmount: 70000,
          waterStart: 5,
          waterEnd: 9,
          waterUsage: 4,
          waterRate: 15000,
          waterAmount: 60000,
          totalAmount: 130000,
        },
        items: [
          {
            id: 'PRD-GOLD',
            name: 'Nhẫn trơn 9999',
            qty: 1,
            price: 8500000,
            goldPurity: '9999',
            goldWeightChi: 1.5,
            craftFee: 250000,
            selectedSerials: ['SN-GOLD-01'],
            warrantyMonths: 24,
            warrantyExpiresAt: '2028-12-30',
          },
        ],
        total: 8630000,
        paymentMethod: 'vietqr',
      };

      const htmlA4 = renderToStaticMarkup(
        React.createElement(DocumentPrintPreview, {
          docType: 'sales_receipt',
          order: orderPayload,
          paperSize: 'A4',
          shopBrand: { shopName: 'Tiệm Vàng & Nhà Trọ Test' },
          workspace: { shopName: 'Tiệm Vàng & Nhà Trọ Test' },
        })
      );
      assert.match(htmlA4, /SN-GOLD-01/);
      assert.match(htmlA4, /Bảo hành 24 tháng/);
      assert.match(htmlA4, /Chúc mừng tân gia!/);
      assert.match(htmlA4, /Chốt chỉ số Điện – Nước/);
      assert.match(htmlA4, /Tuổi vàng: 9999/);
      assert.match(htmlA4, /Trọng lượng: 1\.5 chỉ/);
      assert.match(htmlA4, /Tiền công: 250\.000đ/);

      const esc = buildEscPosText(orderPayload, { shopName: 'Tiệm Test' }, 'Tiệm Test', 32, {
        docType: 'sales_receipt',
      });
      assert.match(esc, /Serial\/IMEI: SN-GOLD-01/);
      assert.match(esc, /CHOT CHI SO DIEN - NUOC/);
      assert.match(esc, /THIEP CHUC \/ LOI NHAN/);
      assert.match(esc, /Tuoi vang: 9999/);
      assert.match(esc, /TL: 1\.5 chi/);
      assert.match(esc, /Tien cong: 250\.000d/);
    } finally {
      rmCleanup();
    }

    // 4. shared-catalog.js: 29/29 readyForOnboarding, hasDemoSeed, all Phase VI/VII toggles done & 23 Core 6 active
    const catalog = loadSharedCatalog();
    assert.equal(catalog.industries.length, 29);
    const phaseSixSevenToggleSlugs = new Set([
      'the_lieu_trinh_hoi_vien',
      'phieu_nhan_hen_tra',
      'phieu_thue_dat_coc',
      'in_tach_tem_tung_ly_combo_50x30',
      'in_tem_ma_vach_tem_gia_50x30',
      'dong_bo_don_food_app_grab_shopee',
      'man_hinh_bep_bar',
      'tach_gop_ban_phieu_bep',
      'quan_ly_so_lo_hsd',
      'quan_ly_size_mau_bien_the',
      'dong_bo_don_san_tmdt_shopee_tiktok',
      'imei_serial_bao_hanh',
      'chot_chi_so_dien_nuoc',
      'bien_so_xe_nhac_bao_duong',
      'nhac_lich_lay_do_giat_theo_can',
      'quan_ly_hop_dong_tien_do',
      'anh_mau_thanh_pham_thiep_chuc',
      'giao_hang_nhieu_dot_bang_ke',
      'bang_ke_chuyen_xe',
      'quan_ly_trong_luong_tuoi_vang',
      'lenh_san_xuat_theo_me_chia_cn',
      'ho_so_tai_kham_nhac_lich_hen',
      'diem_danh_check_in_the_hoi_vien',
    ]);
    for (const ind of catalog.industries) {
      assert.equal(ind.readyForOnboarding, true, `${ind.id} must have readyForOnboarding: true`);
      assert.equal(ind.hasDemoSeed, true, `${ind.id} must have hasDemoSeed: true`);
      assert.ok(
        ind.featureToggles
          .filter((t) => phaseSixSevenToggleSlugs.has(t.id))
          .every((t) => t.status === 'done'),
        `${ind.id} must have all Phase VI/VII featureToggles marked done`
      );
      assert.ok(
        ind.featureRecords
          .filter((r) => r.kind === 'core' || r.kind === 'seed')
          .every((r) => r.status === 'done'),
        `${ind.id} must have all core & seed featureRecords marked done`
      );
    }
    const core6 = catalog.coreModules.filter((m) => m.group === 'Core 6 • Module Công tắc (Hút từ IND)');
    const phaseSixSevenCore6 = core6.filter((m) => phaseSixSevenToggleSlugs.has(m.id.replace(/^toggle_/, '')));
    assert.equal(phaseSixSevenCore6.length, 23);
    assert.ok(
      phaseSixSevenCore6.every((m) => m.active === true),
      'All 23 Phase VI/VII Core 6 auto-absorbed toggle modules must be active: true'
    );
  });

  it('PHASE VIII: crypto.js demo fallback salt, App.jsx non-intrusive popups, PosPage.jsx pos-manager-btn, inline account drawer & shift roles', async () => {
    // VIII.2: verifyManagerPasscode supports 'demo' fallback salt when wsId has hydrated
    const demoHash = await hashManagerPasscode('246810', 'demo');
    assert.equal(await verifyManagerPasscode('246810', 'uid123_pos_retail_fnb', demoHash), true);
    assert.equal(await verifyManagerPasscode('000000', 'uid123_pos_retail_fnb', demoHash), false);

    // VIII.1: WhatsNewModal does not auto-open & WeeklyFeedbackModal is decoupled from rawAckCoreVer
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    assert.equal(
      /setWhatsNewOpen\s*\(\s*true\s*\)/.test(appSrc),
      false,
      'WhatsNewModal must not auto-open via setWhatsNewOpen(true)'
    );
    assert.equal(
      appSrc.includes('rawAckCoreVer !== versionInfo.latestCoreVer'),
      false,
      'WeeklyFeedbackModal auto-trigger must be decoupled from rawAckCoreVer'
    );

    // VIII.1 - VIII.3: PosPage.jsx has data-tour="pos-manager-btn", inline account SideDrawer, shiftLeadId & cashierStaffId
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    assert.ok(posSrc.includes('data-tour="pos-manager-btn"'));
    assert.ok(posSrc.includes("selector: '[data-tour=\"pos-manager-btn\"]'"));
    assert.ok(posSrc.includes('openInlineAccountDrawer()'));
    assert.ok(posSrc.includes('id="pos-acct-name"'));
    assert.ok(posSrc.includes('id="pos-acct-phone"'));
    assert.ok(posSrc.includes('id="pos-acct-email"'));
    assert.ok(posSrc.includes('shiftLeadId'));
    assert.ok(posSrc.includes('cashierStaffId'));
    assert.match(posSrc, /Trưởng ca/);
    assert.match(posSrc, /Thu ngân/);
  });
});
