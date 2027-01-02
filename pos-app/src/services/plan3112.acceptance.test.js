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
  getServiceSpotLabels,
  isSpaBeautyIndustry,
  resolveIndustryPreset,
} from './industryPresets.js';
import {
  DEFAULT_ROLE_PERMISSIONS,
  MANAGEMENT_PORTAL_PERMS,
  PLAN_LIMITS,
  PLAN_PRICING,
  TRIAL_FAIR_USE_DAYS,
  TRIAL_FAIR_USE_LIMITS,
  canCreateOrder,
  canCreateProduct,
  getEffectiveLimits,
  hasPermission,
  resolveTrialWindowState,
} from './quota.js';
import {
  buildQrSvgDataUrl,
  buildQrSvgString,
  generateQrMatrix,
} from './qrSvg.js';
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
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'p3112c' }));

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
          export const createUserWithEmailAndPassword = async () => ({ user: null });
          export const sendPasswordResetEmail = async () => {};
          export const verifyPasswordResetCode = async () => '';
          export const confirmPasswordReset = async () => {};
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
      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'p3112c' }, () => ({
        contents: 'export default { toDataURL: async () => "data:image/png;base64," }; export const toDataURL = async () => "data:image/png;base64,";',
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
      assert.match(html, /Tiếp tục với Google/);
      assert.match(html, /Đăng nhập File Đi Làm/);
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

    const expectedAppMsg =
      'Gmail này đang liên kết với một tài khoản SĐT — vui lòng đăng nhập bằng SĐT đó (hoặc vào Tài khoản của tôi để Liên kết Google).';
    const expectedLoginMsg =
      'Gmail này đang liên kết với một tài khoản khác. Vui lòng liên hệ hỗ trợ 0938.134.576.';
    const loginSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/LoginPage.jsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    const loginConflictBlock = loginSrc.match(/GMAIL_LINKED_TO_OTHER_UID[\s\S]{0,400}/)?.[0] || '';
    const appConflictBlock = appSrc.match(/GMAIL_LINKED_TO_OTHER_UID[\s\S]{0,400}/)?.[0] || '';
    assert.ok(loginConflictBlock.includes(expectedLoginMsg), 'LoginPage.jsx GMAIL_LINKED_TO_OTHER_UID block must use updated message');
    assert.ok(appConflictBlock.includes(expectedAppMsg), 'App.jsx GMAIL_LINKED_TO_OTHER_UID block must use updated message');
    assert.equal(
      loginConflictBlock.includes('hãy đăng nhập Google để vào đúng shop'),
      false,
      'LoginPage.jsx GMAIL_LINKED_TO_OTHER_UID block must not contain reversed message'
    );
  });

  it('PHASE V & VII.4: shared-catalog.js defaults 29/29 readyForOnboarding to false, exports 34 provinces, preserves ecom, and removes MACRO_GROUPS/shop_slugs', async () => {
    const catalog = loadSharedCatalog();
    assert.equal(catalog.industries.length, 29);
    assert.equal(
      catalog.industries.every((ind) => ind.readyForOnboarding === false),
      true,
      'All 29/29 L1 industries in generated shared-catalog.js must default readyForOnboarding: false (VII.4)'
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
      assert.equal(ind.readyForOnboarding, false, `${ind.id} must default readyForOnboarding: false (VII.4)`);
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
    const appWithoutExplicitWhatsNewClick = appSrc.replace(
      /onOpenWhatsNew=\{\(\) => setWhatsNewOpen\(true\)\}/g,
      ''
    );
    assert.equal(
      /setWhatsNewOpen\s*\(\s*true\s*\)/.test(appWithoutExplicitWhatsNewClick),
      false,
      'WhatsNewModal must not auto-open via setWhatsNewOpen(true) outside explicit onOpenWhatsNew click'
    );
    assert.equal(
      appSrc.includes('rawAckCoreVer !== versionInfo.latestCoreVer'),
      false,
      'WeeklyFeedbackModal auto-trigger must be decoupled from rawAckCoreVer'
    );

    // VIII.1 - VIII.3 & VI.18: PosPage.jsx retires inline account drawer in favor of AccountPopover (without Hồ sơ & Tài khoản), keeps pos-manager-btn & shift roles
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    const popSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/AccountPopover.jsx'), 'utf8');
    const tourSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/SpotlightTour.jsx'), 'utf8');
    assert.ok(posSrc.includes('data-tour="pos-manager-btn"'));
    assert.ok(tourSrc.includes('[data-tour="pos-manager-btn"]'));
    assert.equal(posSrc.includes('openInlineAccountDrawer'), false);
    assert.equal(popSrc.includes('Hồ sơ & Tài khoản'), false);
    assert.ok(posSrc.includes('shiftLeadId'));
    assert.ok(posSrc.includes('cashierStaffId'));
    assert.match(posSrc, /Trưởng ca/);
    assert.match(posSrc, /Thu ngân/);
  });

  it('PHASE X (X.4, X.5, X.12-POS, X.14, X.17): PosPage layout cleanup, Spa bed localization, and role portal guards', async () => {
    assert.equal(isSpaBeautyIndustry('spa_salon'), true);
    assert.equal(isSpaBeautyIndustry('retail_fnb'), false);
    assert.equal(INDUSTRY_PRESETS.spa_salon.enableKitchenFlow, false);

    const spaLabels = getServiceSpotLabels(resolveIndustryPreset('spa_salon'));
    assert.equal(spaLabels.spotNoun, 'Giường');
    assert.equal(spaLabels.mapLabel, 'Sơ đồ giường');
    assert.equal(spaLabels.emptyLabel, 'Chọn giường / Tại tiệm');

    const fnbLabels = getServiceSpotLabels(resolveIndustryPreset('retail_fnb'));
    assert.equal(fnbLabels.spotNoun, 'Bàn');
    assert.equal(fnbLabels.mapLabel, 'Sơ đồ bàn');

    const { mod: posMod, cleanup } = await loadStubbedComponent('pages/PosPage.jsx');
    try {
      const PosPage = posMod.default;
      const baseProps = {
        user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
        wsId: 'u1_pos_retail_fnb',
        products: [
          { id: 'PRD-100001', name: 'Cà phê sữa đá', category: 'Cà phê', price: 29000, stock: 50, active: true },
        ],
        categories: ['Cà phê'],
        tier: 'plus',
        limits: PLAN_LIMITS.plus,
        enableKitchenFlow: true,
        onExitPos: () => {},
        onGoKitchen: () => {},
      };

      // 1. F&B Owner: standard mode hides Chọn bàn / Mang về & Tách / Gộp bàn (moved to 'table' mode & ⋯ Thao tác per VII.3/VII.7); shows Quản lý
      const htmlFnbOwner = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
          roleMode: 'owner',
          rolePermissions: DEFAULT_ROLE_PERMISSIONS,
        })
      );
      assert.match(htmlFnbOwner, /data-tour="pos-manager-btn"/);
      assert.doesNotMatch(htmlFnbOwner, />Sơ đồ bàn</);
      assert.doesNotMatch(htmlFnbOwner, />Chọn bàn \/ Mang về</);
      assert.doesNotMatch(htmlFnbOwner, />Gửi bếp</);
      assert.doesNotMatch(htmlFnbOwner, />In bếp</);

      // Hold tabs moved into cart column (NOT inside top header); XI.1 removed FilterDropdowns from top header; XXII.7 removed standalone Bếp / Bar button from top header
      const firstHeaderClose = htmlFnbOwner.indexOf('</header>');
      assert.ok(firstHeaderClose > 0);
      const topHeaderHtml = htmlFnbOwner.slice(0, firstHeaderClose);
      assert.doesNotMatch(topHeaderHtml, />Bếp \/ Bar</);
      assert.doesNotMatch(topHeaderHtml, /data-tour="pos-hold"/);
      assert.match(htmlFnbOwner.slice(firstHeaderClose), /data-tour="pos-hold"/);
      assert.match(topHeaderHtml, /data-tour="pos-search"/);
      assert.doesNotMatch(topHeaderHtml, />Tất cả</);
      assert.doesNotMatch(topHeaderHtml, />Bảng giá mặc định</);

      // 2. F&B Staff (default): hides Bếp / Bar AND hides Quản lý
      const htmlFnbStaff = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
          roleMode: 'staff',
          rolePermissions: DEFAULT_ROLE_PERMISSIONS,
        })
      );
      assert.doesNotMatch(htmlFnbStaff, />Bếp \/ Bar</);
      assert.doesNotMatch(htmlFnbStaff, /data-tour="pos-manager-btn"/);

      // 3. Spa Owner: hides Bếp / Bar, renders 3rd mode 'Theo giường' & embeds TableMapPage with Sơ đồ giường when posMode='table'
      const prevLs = globalThis.localStorage;
      globalThis.localStorage = { getItem: (k) => (k === 'fdl_pos_mode' ? 'table' : null), setItem: () => {}, removeItem: () => {} };
      try {
        const htmlSpaOwner = renderToStaticMarkup(
          React.createElement(PosPage, {
            ...baseProps,
            wsId: 'u1_pos_spa_salon',
            industryId: 'spa_salon',
            preset: resolveIndustryPreset('spa_salon'),
            workspace: {
              industryId: 'spa_salon',
              posFeatureToggles: { enableSpotMap: true },
            },
            roleMode: 'owner',
            rolePermissions: DEFAULT_ROLE_PERMISSIONS,
          })
        );
        assert.doesNotMatch(htmlSpaOwner, />Bếp \/ Bar</);
        assert.match(htmlSpaOwner, />Theo giường</);
        assert.match(htmlSpaOwner, /Sơ đồ giường/);
      } finally {
        globalThis.localStorage = prevLs;
      }
    } finally {
      cleanup();
    }

    // Source-level structural contracts for X.5, VII.3/VII.7 & X.12-POS
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    assert.equal(posSrc.includes('setViewMode'), false, 'PosPage must remove Grid/List viewMode toggle');
    assert.equal(posSrc.includes('Đã xác thực Email'), false, 'X.12-POS must remove email verify status button');
    assert.equal(posSrc.includes('Kiểm tra lại trạng thái xác thực'), false);
    assert.equal(posSrc.includes('Gửi xác thực'), false);
    const holdCalls = posSrc.match(/renderHoldOrderTabs\(\)/g) || [];
    assert.ok(holdCalls.length >= 2, 'renderHoldOrderTabs() must be rendered in standard/table and delivery Cart headers');
    assert.match(posSrc, /data-tour="pos-hold"/);

    // Gate 2 regression (X.4): checkout keeps sales_receipt in lastOrder and chains kitchen ticket via queuedKitchenPrint on ReceiptModal.onClose
    assert.match(posSrc, /const \[queuedKitchenPrint, setQueuedKitchenPrint\] = useState\(null\)/);
    assert.match(posSrc, /setQueuedKitchenPrint\(autoTicket\)/);
    assert.match(posSrc, /if \(queuedKitchenPrint && lastOrderDocType !== 'kitchen_ticket'\)/);
    assert.match(posSrc, /setLastOrderDocType\('kitchen_ticket'\)/);
  });

  it('PHASE X (X.14, X.16): KitchenPage hides Quầy POS & Quản lý for kitchen role and speaks Vietnamese TTS on new tickets', async () => {
    const { mod: kitMod, cleanup } = await loadStubbedComponent('pages/KitchenPage.jsx');
    try {
      const KitchenPage = kitMod.default;
      const htmlKitchenRole = renderToStaticMarkup(
        React.createElement(KitchenPage, {
          roleMode: 'kitchen',
          canEnterManagement: false,
          onGoPos: () => {},
          onExitKitchenToManagement: () => {},
          kitchenTickets: [],
        })
      );
      assert.doesNotMatch(htmlKitchenRole, />Quầy POS</);
      assert.doesNotMatch(htmlKitchenRole, />Quản lý</);

      const htmlOwnerRole = renderToStaticMarkup(
        React.createElement(KitchenPage, {
          roleMode: 'owner',
          canEnterManagement: true,
          onGoPos: () => {},
          onExitKitchenToManagement: () => {},
          kitchenTickets: [],
        })
      );
      assert.match(htmlOwnerRole, />Quầy POS</);
      assert.match(htmlOwnerRole, />Quản lý</);
    } finally {
      cleanup();
    }

    const kitSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/KitchenPage.jsx'), 'utf8');
    assert.match(kitSrc, /window\.speechSynthesis/);
    assert.match(kitSrc, /SpeechSynthesisUtterance/);
    assert.match(kitSrc, /vi-VN/);
    assert.match(kitSrc, /Có đơn mới/);

    // SidebarNav X.14 mapping & guards
    const { mod: sideMod, cleanup: sideCleanup } = await loadStubbedComponent('components/SidebarNav.jsx');
    try {
      const { PERM_BY_TAB, canAccessNavTab } = sideMod;
      assert.equal(PERM_BY_TAB.dashboard, 'view_dashboard');
      assert.equal(PERM_BY_TAB.report_finance, 'view_finance_reports');
      assert.equal(PERM_BY_TAB.hr_payroll, 'manage_payroll');
      assert.equal(canAccessNavTab('kitchen', { roleMode: 'kitchen' }), true);
      assert.equal(canAccessNavTab('pos', { roleMode: 'kitchen' }), false);
      assert.equal(canAccessNavTab('dashboard', { roleMode: 'kitchen' }), false);
      assert.equal(canAccessNavTab('report_revenue', { roleMode: 'staff', rolePermissions: { staff: { view_reports: true } } }), false);
      assert.equal(hasPermission('manager', 'view_dashboard'), true);
      assert.equal(hasPermission('manager', 'view_finance_reports'), false);
      assert.equal(hasPermission('manager', 'manage_payroll'), false);
      assert.equal(hasPermission('manager', 'view_cashbook'), false);
      assert.ok(MANAGEMENT_PORTAL_PERMS.includes('view_dashboard'));
    } finally {
      sideCleanup();
    }
  });

  it('PHASE X (X.7, X.8, X.9, X.10, X.11): PricingSection 49k Plus, sticky comparison, clean checkout & thin scrollbars', async () => {
    assert.equal(PLAN_PRICING.plus, 49000);
    assert.equal(PLAN_PRICING.go, 29000);
    assert.equal(PLAN_PRICING.pro, 99000);

    const { mod: pricingMod, cleanup } = await loadStubbedComponent('components/PricingSection.jsx');
    try {
      const PricingSection = pricingMod.default;
      const html = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          user: { uid: 'u1', email: 'shop@gmail.com' },
          workspace: { shopName: 'Tiệm Cà Phê Test' },
        })
      );
      assert.match(html, /49\.000đ/);
      assert.doesNotMatch(html, /69\.000đ/);
      assert.match(html, /Bắt đầu gọn nhẹ cho tiệm mới mở/);
      assert.match(html, /Bán hàng &amp; kiểm kho ổn định mỗi ngày/);
      assert.match(html, /Bán đa kênh, giao hàng &amp; phân quyền nhân viên/);
      assert.match(html, /Dành cho Chuỗi hệ thống &amp; Đội ngũ vận hành lớn/);
      assert.doesNotMatch(html, /Mở đủ 8 phân hệ lõi ở mọi gói/);
      assert.match(html, /overflow-x-auto lg:overflow-visible/);
    } finally {
      cleanup();
    }

    const pricingSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/PricingSection.jsx'), 'utf8');
    assert.equal(pricingSrc.includes("label: 'Chỉ mua thêm'"), false);
    assert.equal(pricingSrc.includes('Khám phá kho mẫu /ecom'), false);
    assert.equal(pricingSrc.includes('Gửi email xác thực'), false);
    assert.equal(pricingSrc.includes('Chưa xác thực Email'), false);
    assert.match(pricingSrc, /Mở rộng linh hoạt theo nhu cầu/);
    assert.match(pricingSrc, /Email nhận hóa đơn/);
    assert.doesNotMatch(pricingSrc, /Tự động mở khóa sau 3–10 giây/);

    const cssSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/index.css'), 'utf8');
    assert.match(cssSrc, /\.fdl-thin-scroll[\s\S]*?scrollbar-width:\s*thin/);
    assert.doesNotMatch(cssSrc, /@supports\s*\(-moz-appearance:\s*none\)/);

    const adminJs = fs.readFileSync(path.join(REPO_ROOT, 'admin.js'), 'utf8');
    assert.match(adminJs, /Number\(baseItem\.plusPrice \|\| 0\) === 69000/);
    const agentsMd = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
    assert.match(agentsMd, /Plus \(`49k\/tháng`/);
  });

  it('PHASE X Wave 2 (X.8, X.10, X.12-FE, X.13, X.14-Shell, X.15-FE, X.17-Settings): ExtraPages, IndustryPicker, App shell, Auth UI, Passcode OTP & index.html', async () => {
    // 1. X.17-Settings: IndustryPicker disabled=true renders read-only summary without interactive search/switching
    const { mod: ipMod, cleanup: ipCleanup } = await loadStubbedComponent('components/IndustryPicker.jsx');
    try {
      const IndustryPicker = ipMod.default;
      const disabledHtml = renderToStaticMarkup(
        React.createElement(IndustryPicker, {
          value: 'retail_fnb',
          disabled: true,
        })
      );
      assert.doesNotMatch(disabledHtml, /<input[^>]+placeholder=/i);
      assert.match(disabledHtml, /Cà phê|F&amp;B|Đồ uống|Ngành nghề/i);
    } finally {
      ipCleanup();
    }

    // 2. X.8-ExtraPages & X.17-Settings: Subscription layout (no subView tabs), Settings Hub account copy, Spa Bếp/Bar hiding, isIndustryLocked
    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedComponent('pages/ExtraPages.jsx');
    try {
      const SimpleSettingsPage = extraMod.SimpleSettingsPage;
      assert.equal(typeof SimpleSettingsPage, 'function');
      const subHtml = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'subscription',
          tier: 'plus',
          limits: PLAN_LIMITS.plus,
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Tiệm Trà Sữa Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.doesNotMatch(subHtml, /Điều hướng nhanh gói dịch vụ/);
      assert.match(subHtml, /49\.000đ/);
      assert.match(subHtml, />Gói hiện tại</);
      assert.match(subHtml, />Chi nhánh \/ Kho</);
      assert.match(subHtml, />Ngành hàng</);
      assert.match(subHtml, />Hạn sử dụng</);
      assert.match(subHtml, />Lịch sử mua hàng</);
    } finally {
      extraCleanup();
    }

    const extraSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/ExtraPages.jsx'), 'utf8');
    assert.equal(extraSrc.includes('Điều hướng nhanh gói dịch vụ'), false);
    assert.equal(extraSrc.includes('Hồ sơ cá nhân, đổi mật khẩu và quản lý thiết bị'), false);
    assert.match(extraSrc, /isIndustryLocked/);
    assert.match(extraSrc, /posLockEnabled/);
    assert.match(extraSrc, /\/api\/webapp\/send-passcode-otp/);

    // 3. X.15-FE: ManagerPasscodeModal 2-step Gmail OTP flow & App.jsx opt-in Passcode + role shell guards
    const passcodeSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/ManagerPasscodeModal.jsx'), 'utf8');
    assert.match(passcodeSrc, /\/api\/webapp\/send-passcode-otp/);
    assert.match(passcodeSrc, /\/api\/webapp\/verify-passcode-otp/);
    assert.match(passcodeSrc, /otpConfirmEmail/);
    assert.match(passcodeSrc, /otpMaskedEmail/);

    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    assert.equal(/setPosPasscodeHintOpen\s*\(\s*true\s*\)/.test(appSrc), false, 'X.15 must not auto-open Passcode hint modal');
    assert.equal(appSrc.includes('Xác thực Gmail'), false, 'X.12 must remove Xác thực Gmail from App.jsx');
    assert.match(appSrc, /Đăng nhập để quản lý Hồ sơ cá nhân/);
    assert.match(appSrc, /effectiveSecurityConfig\?\.posLockEnabled === true/);
    assert.match(appSrc, /if\s*\(persistedRole === 'kitchen'\)\s*\{\s*return 'kitchen';/);
    assert.match(appSrc, /if\s*\(persistedRole === 'staff'\)\s*\{\s*return 'pos';/);
    assert.match(appSrc, /MANAGEMENT_PORTAL_PERMS\.some/);
    assert.match(appSrc, /canEnterManagement=\{canEnterManagement\}/);
    // Gate 2 regression (X.15): postLoginRedirectedRef prevents re-redirecting Owner to POS on Passcode settings change
    assert.match(appSrc, /const postLoginRedirectedRef = useRef\(''\)/);
    assert.match(appSrc, /if \(postLoginRedirectedRef\.current === hydrationKey\) return;/);

    // Gate 2 regression (X.15): DashboardPage must not render unsolicited Passcode setup prompt
    const dashSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/DashboardPage.jsx'), 'utf8');
    assert.equal(dashSrc.includes('Bảo mật Quầy POS: Thiết lập Mật khẩu 6 số'), false);

    // 4. X.12-FE: Email-first Auth & Verification UI removal across LoginPage, TopNavBar, AccountPage, HrPages
    const loginSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/LoginPage.jsx'), 'utf8');
    assert.equal(loginSrc.includes('unverifiedEmailNotice'), false);
    assert.equal(loginSrc.includes('emailVerified === false'), false);

    const topNavSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/TopNavBar.jsx'), 'utf8');
    assert.equal(topNavSrc.includes('Chưa xác thực Email'), false);
    assert.equal(topNavSrc.includes('Đã xác thực Email'), false);

    const accountSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/AccountPage.jsx'), 'utf8');
    assert.equal(accountSrc.includes('Gửi xác thực'), false);
    assert.equal(accountSrc.includes('devVerifyLink'), false);
    assert.match(accountSrc, /Liên kết đăng nhập Google|Liên kết Google/);

    const hrSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/HrPages.jsx'), 'utf8');
    assert.match(hrSrc, /cleanLoginEmailInput/);
    assert.match(hrSrc, /isLegacyPhoneStaffLogin/);

    // 5. X.10-index, III.3, X.13: index.html 49k Plus, pure value-first meta description & unified Google Trial Step 1
    const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    assert.match(indexHtml, /price:\s*'49\.000đ'/);
    assert.doesNotMatch(indexHtml, /price:\s*'69\.000đ'/);
    assert.equal(indexHtml.includes('nâng cấp chỉ từ 29.000đ/tháng'), false);
    assert.doesNotMatch(indexHtml, /id="fdlTrialEmail"/);
    assert.match(indexHtml, /id="fdlTrialGoogleBtn"/);
  });
});

describe('PLAN 3112 Acceptance Suite (XIV.8, XVII.4, XVIII–XXII & R2)', () => {
  it('XIV.8 & XXII.3: PricingSection checkout hides 3-plan switcher, zero input placeholders, mobile swipe hint & ExtraPages single back + no duplicate ? on mobile', async () => {
    const { mod: pricingMod, cleanup: pricingCleanup } = await loadStubbedComponent('components/PricingSection.jsx');
    try {
      const PricingSection = pricingMod.default;
      const htmlStep1 = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'plus',
          entitlement: { tier: 'plus', billingCycle: '6month' },
          user: { uid: 'u1', email: '0938134576@phone.filedilam.vn' },
          workspace: { shopName: 'Tiệm Pricing Test' },
        })
      );
      assert.match(htmlStep1, /Vuốt ngang để xem 4 gói/);
      assert.match(htmlStep1, /w-\[150px\] sm:w-\[36%\]/);
      assert.match(htmlStep1, /justify-start sm:justify-end[^>]*min-w-0/);

      const htmlCheckout = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          initialPlanId: 'plus_6month',
          user: { uid: 'u1', email: '0938134576@phone.filedilam.vn' },
          workspace: { shopName: 'Tiệm Checkout Test' },
        })
      );
      assert.match(htmlCheckout, /Gói Nâng cao/);
      assert.match(htmlCheckout, /Quay lại bảng giá/);
      // Focused checkout hides 3-plan switcher when selectedTierObj is set
      assert.doesNotMatch(htmlCheckout, />Chọn gói dịch vụ</);
      assert.doesNotMatch(htmlCheckout, />29k\/th</);
      // Zero placeholder on email/phone inputs
      assert.doesNotMatch(htmlCheckout, /<input[^>]+placeholder=/i);
    } finally {
      pricingCleanup();
    }

    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedComponent('pages/ExtraPages.jsx');
    try {
      const SimpleSettingsPage = extraMod.SimpleSettingsPage;
      const htmlSubCheckout = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'subscription',
          initialUpgradePlan: 'plus_6month',
          tier: 'free',
          limits: PLAN_LIMITS.free,
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Tiệm Checkout Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.doesNotMatch(htmlSubCheckout, />Quay lại thiết lập cửa hàng</);
      assert.match(htmlSubCheckout, />Quay lại bảng giá</);
      // During checkout, Spoke header is hidden so no duplicate ? button renders
      assert.doesNotMatch(htmlSubCheckout, /aria-label="Hướng dẫn nhanh"/);

      const htmlSubPlans = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'subscription',
          tier: 'free',
          limits: PLAN_LIMITS.free,
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Tiệm Plans Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(htmlSubPlans, /aria-label="Hướng dẫn nhanh"[^>]*class="hidden lg:inline-flex/);
    } finally {
      extraCleanup();
    }
  });

  it('XVII.4: admin.js Core 6 uses balanced 3-column sub-grid (wa-core6-subgrid / wa-core6-subcol)', () => {
    const adminJs = fs.readFileSync(path.join(REPO_ROOT, 'admin.js'), 'utf8');
    assert.match(adminJs, /minmax\(540px,\s*3fr\)/);
    assert.match(adminJs, /class="wa-core6-subgrid"/);
    assert.match(adminJs, /class="wa-core6-subcol"/);
    assert.match(adminJs, /const colCount = 3;/);
  });

  it('XVIII.1–9: SpotlightTour covers all 9 areas with real selectors, clean completion UI, zero forbidden legacy terms, and PosPage integration', async () => {
    const { mod: tourMod, cleanup } = await loadStubbedComponent('components/SpotlightTour.jsx');
    try {
      const SpotlightTour = tourMod.default;
      const { getTourStepsForContext } = tourMod;

      const htmlSingle = renderToStaticMarkup(
        React.createElement(SpotlightTour, {
          open: true,
          steps: [{ selector: 'main', title: 'Tổng quan nhanh', desc: 'Bấm vào từng mục để xử lý.' }],
        })
      );
      assert.doesNotMatch(htmlSingle, /Bước 1\/1/);
      assert.doesNotMatch(htmlSingle, /data-icon="Check"/);
      assert.match(htmlSingle, />Hoàn tất</);

      const contexts = [
        ['welcome', 'owner'],
        ['welcome', 'manager'],
        ['welcome', 'staff'],
        ['pos', 'owner'],
        ['pos', 'staff'],
        ['kitchen', 'owner'],
        ['orders', 'owner'],
        ['inventory', 'owner'],
        ['product_categories', 'owner'],
        ['product_options', 'owner'],
        ['product_combos', 'owner'],
        ['product_price_books', 'owner'],
        ['materials', 'owner'],
        ['lowstock', 'owner'],
        ['stock_in', 'owner'],
        ['suppliers', 'owner'],
        ['customers', 'owner'],
        ['promotions', 'owner'],
        ['bookings', 'owner'],
        ['hr_staff', 'owner'],
        ['hr_roles', 'owner'],
        ['hr_roster', 'owner'],
        ['shifts', 'owner'],
        ['hr_attendance', 'owner'],
        ['hr_payroll', 'owner'],
        ['cashbook', 'owner'],
        ['report_revenue', 'owner'],
        ['report_finance', 'manager'],
        ['settings_hub', 'owner'],
        ['settings_profile', 'owner'],
        ['settings_brand', 'owner'],
        ['settings_orders_shifts', 'owner'],
        ['settings_payment', 'owner'],
        ['settings_print', 'owner'],
        ['settings_security', 'owner'],
        ['settings_shipping', 'owner'],
      ];

      for (const [ctx, role] of contexts) {
        const steps = getTourStepsForContext(ctx, role);
        assert.ok(Array.isArray(steps) && steps.length >= 1, `Context ${ctx}/${role} must have >= 1 step`);
        for (const st of steps) {
          assert.ok(String(st.selector || '').trim().length > 0, `Step in ${ctx} must have concrete selector`);
          assert.ok(String(st.title || '').trim().length > 0);
          assert.ok(String(st.desc || '').trim().length > 0);
        }
        const blob = JSON.stringify(steps);
        assert.equal(blob.includes('TM/SX/DV'), false, `${ctx} must not mention TM/SX/DV`);
        assert.equal(blob.includes('xác thực Gmail'), false, `${ctx} must not mention xác thực Gmail`);
        assert.equal(blob.includes('lưu tự động hoặc qua nút Lưu'), false, `${ctx} must not mention legacy auto-save phrase`);
        assert.equal(/bắt buộc Passcode/i.test(blob), false, `${ctx} must not claim Passcode is mandatory`);
      }

      // Verify PosPage imports & invokes getTourStepsForContext('pos', roleMode)
      const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
      assert.match(posSrc, /getTourStepsForContext/);
      assert.match(posSrc, /getTourStepsForContext\('pos',\s*roleMode\)/);

      // Verify concrete data-tour anchors exist across target pages
      const pageAnchors = [
        ['pages/DashboardPage.jsx', ['data-tour="dash-kpis"', 'data-tour="dash-charts"', 'data-tour="dash-activity"']],
        ['pages/PosPage.jsx', ['data-tour="pos-search"', 'data-tour="pos-grid"', 'data-tour="pos-hold"', 'data-tour="pos-modes"', 'data-tour="pos-shift-btn"', 'data-tour="pos-checkout-btn"']],
        ['pages/KitchenPage.jsx', ['data-tour="kitchen-shift"', 'data-tour="kitchen-view-toggle"', 'data-tour="kitchen-board"', 'data-tour="kitchen-sound"']],
        ['pages/OrdersPage.jsx', ['data-tour="orders-toolbar"', 'data-tour="orders-list"']],
        ['pages/InventoryPage.jsx', ['data-tour="inv-toolbar"', 'data-tour="inv-add-btn"', 'data-tour="inv-list"']],
        ['pages/CoreOperationsPages.jsx', ['data-tour="stock-toolbar"', 'data-tour="stock-list"']],
        ['pages/PromotionsPage.jsx', ['data-tour="promo-toolbar"', 'data-tour="promo-add-btn"', 'data-tour="promo-list"']],
        ['pages/BookingsPage.jsx', ['data-tour="bookings-toolbar"', 'data-tour="bookings-list"']],
        ['pages/HrPages.jsx', ['data-tour="hr-toolbar"', 'data-tour="hr-list"']],
        ['pages/CashbookPage.jsx', ['data-tour="cashbook-toolbar"', 'data-tour="cashbook-list"']],
        ['pages/ExtraPages.jsx', ['data-tour="customers-toolbar"', 'data-tour="customers-list"', 'data-tour="settings-hub"', 'id="sec-print-paper"', 'id="sec-sec-pos-lock"']],
      ];
      for (const [rel, needles] of pageAnchors) {
        const src = fs.readFileSync(path.join(POS_APP_ROOT, 'src', rel), 'utf8');
        for (const needle of needles) {
          assert.ok(src.includes(needle), `${rel} must contain anchor ${needle}`);
        }
      }
    } finally {
      cleanup();
    }
  });

  it('XIX.1–2: Fair Use 14-day trial quota & DashboardPage 3-phase quota card visibility', async () => {
    assert.equal(TRIAL_FAIR_USE_DAYS, 7);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxProducts, 2000);
    assert.equal(TRIAL_FAIR_USE_LIMITS.monthlyOrders, 5000);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxStaff, 4);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxManagers, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.monthlyProActions, 200);
    assert.equal(TRIAL_FAIR_USE_LIMITS.codReconcile, true);
    assert.equal(TRIAL_FAIR_USE_LIMITS.customRoles, true);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxBranches, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.maxWarehouses, 1);
    assert.equal(TRIAL_FAIR_USE_LIMITS.historyDaysLimit, 365);

    const dayMs = 86400000;
    const startMs = Date.UTC(2026, 11, 1, 0, 0, 0);
    const ent = { tier: 'free', trialStartedAt: startMs };

    const stDay3 = resolveTrialWindowState({ tier: 'free', entitlement: ent, nowMs: startMs + 2 * dayMs });
    assert.equal(stDay3.isTrialActive, true);
    assert.equal(stDay3.phase, 'trial_early');
    assert.equal(stDay3.trialDay, 3);
    assert.equal(stDay3.daysLeft, 5);

    const stDay5 = resolveTrialWindowState({ tier: 'free', entitlement: ent, nowMs: startMs + 4 * dayMs });
    assert.equal(stDay5.isTrialActive, true);
    assert.equal(stDay5.phase, 'trial_warning');
    assert.equal(stDay5.trialDay, 5);
    assert.equal(stDay5.daysLeft, 3);

    const stDay8 = resolveTrialWindowState({ tier: 'free', entitlement: ent, nowMs: startMs + 7 * dayMs });
    assert.equal(stDay8.isTrialActive, false);
    assert.equal(stDay8.phase, 'free');

    const fairLimits = getEffectiveLimits('free', false, ent, { nowMs: startMs + 2 * dayMs });
    assert.equal(fairLimits.maxProducts, 2000);
    assert.equal(fairLimits.monthlyOrders, 5000);

    const postLimits = getEffectiveLimits('free', false, ent, { nowMs: startMs + 7 * dayMs });
    assert.equal(postLimits.maxProducts, 200);
    assert.equal(postLimits.monthlyOrders, 1500);
    // Day 15+: adding new product blocked at 350/200, while sales orders still allowed below 1500
    assert.equal(canCreateProduct(350, postLimits), false);
    assert.equal(canCreateOrder(120, postLimits), true);

    const { mod: dashMod, cleanup: dashCleanup } = await loadStubbedComponent('pages/DashboardPage.jsx');
    try {
      const DashboardPage = dashMod.default;
      const now = Date.now();
      const baseProps = {
        tier: 'free',
        limits: TRIAL_FAIR_USE_LIMITS,
        roleMode: 'owner',
        products: [{ id: 'PRD-1', name: 'Trà sữa', price: 30000, cost: 10000, stock: 20 }],
        orders: [{ id: 'POS-1', total: 30000, dateStr: '31/12/2026', items: [{ id: 'PRD-1', qty: 1, price: 30000 }] }],
        cashbook: [],
        workspace: { shopName: 'Tiệm Trial Test', bankBin: '970423', accountNo: '123456', accountName: 'TEST' },
        preset: resolveIndustryPreset('retail_fnb'),
        onOpenPricing: () => {},
        productsCount: 50,
        monthlyOrdersCount: 100,
        staffCount: 1,
        branchesCount: 1,
        warehousesCount: 1,
      };

      // Days 1-9 (<80% Fair Use): quota card hidden
      const htmlEarlyLow = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 2 * dayMs },
        })
      );
      assert.doesNotMatch(htmlEarlyLow, /Hạn mức sử dụng/);
      assert.doesNotMatch(htmlEarlyLow, /Thời hạn dùng thử &amp; Hạn mức/);

      // Days 1-4 (trial_early): quota bar completely hidden regardless of usage (VI.12)
      const htmlEarlyHigh = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          productsCount: 1700,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 2 * dayMs },
        })
      );
      assert.doesNotMatch(htmlEarlyHigh, /data-tour="dash-quota"/);
      assert.doesNotMatch(htmlEarlyHigh, /Hạn mức sử dụng/);

      // Days 5-7 (trial_warning): notice bar renders under TopNavBar in App.jsx rather than DashboardPage right rail
      const htmlWarning = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          productsCount: 450,
          staffCount: 4,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 5 * dayMs },
        })
      );
      assert.doesNotMatch(htmlWarning, /data-tour="dash-quota"/);
      const appSrcQuota = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
      assert.match(appSrcQuota, /data-tour="dash-quota"/);
      assert.match(appSrcQuota, /Dùng thử còn \$\{trialState\.daysLeft\} ngày/);
      assert.match(appSrcQuota, />\s*Nâng cấp gói\s*</);
    } finally {
      dashCleanup();
    }
  });

  it('XX.1–2: ReceiptModal service mode, Branch/POS01/Cashier, offline qrSvg & PublicFeedbackView', async () => {
    const qrMatrix = generateQrMatrix('https://filedilam.vn/?feedback=1&s=TEST&o=POS-261231001');
    assert.ok(qrMatrix.size >= 21);
    const n = qrMatrix.size;
    const readFormatBits = (coords) =>
      coords.reduce((acc, [r, c]) => (acc << 1) | (qrMatrix.modules[r][c] ? 1 : 0), 0);
    const copy1Bits = readFormatBits([
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ]);
    const copy2Bits = readFormatBits([
      [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
      [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
    ]);
    assert.equal(copy1Bits, copy2Bits, 'ISO 18004 format strips (top-left vs split TR/BL) must be identical');
    const unmaskedFmt = copy1Bits ^ 0x5412;
    assert.equal((unmaskedFmt >> 13) & 0b11, 0b00, 'Format info EC level must be M (00)');
    assert.equal((unmaskedFmt >> 10) & 0b111, qrMatrix.mask, 'Format info mask ID must match selected mask');
    const svgStr = buildQrSvgString('https://filedilam.vn/?feedback=1&s=TEST&o=POS-261231001');
    assert.match(svgStr, /^<svg[^>]+role="img"/);
    const dataUrl = buildQrSvgDataUrl('https://filedilam.vn/?feedback=1&s=TEST&o=POS-261231001');
    assert.match(dataUrl, /^data:image\/svg\+xml;utf8,/);

    const { mod: rmMod, cleanup: rmCleanup } = await loadStubbedComponent('components/ReceiptModal.jsx');
    try {
      const { DocumentPrintPreview, buildEscPosText } = rmMod;
      const orderWithFeedback = {
        id: 'POS-261231001',
        serviceMode: 'dine_in',
        tableName: 'Bàn 05',
        pagerNumber: '12',
        branchCode: 'CN-01',
        terminalId: 'POS02',
        cashierName: 'Thu ngân Lan',
        customerName: 'Anh Minh',
        items: [{ id: 'PRD-1', name: 'Trà đào', qty: 1, price: 35000 }],
        total: 35000,
        paymentMethod: 'cash',
      };

      const htmlWithQr = renderToStaticMarkup(
        React.createElement(DocumentPrintPreview, {
          docType: 'sales_receipt',
          order: orderWithFeedback,
          paperSize: 'K80',
          shopBrand: { shopName: 'Tiệm QR Test' },
          workspace: {
            shopName: 'Tiệm QR Test',
            shopCode: 'SHOPTEST',
            printConfig: { invoiceToggles: { showFeedbackQr: true } },
          },
        })
      );
      assert.match(htmlWithQr, /Tại chỗ/);
      assert.match(htmlWithQr, /Bàn 05/);
      assert.match(htmlWithQr, /Thẻ #12/);
      assert.match(htmlWithQr, /CN\/Shop:<\/span>\s*<span[^>]*>Tiệm QR Test/);
      assert.doesNotMatch(htmlWithQr, /CN\/Shop:<\/span>\s*<span[^>]*>CN-01/);
      assert.match(htmlWithQr, /Máy:<\/span>\s*<span[^>]*>POS02/);
      assert.match(htmlWithQr, /Thu ngân:<\/span>\s*<span[^>]*>Thu ngân Lan/);
      assert.match(htmlWithQr, /Phản hồi khách hàng — Quét mã QR bên dưới/);
      assert.match(htmlWithQr, /data:image\/svg\+xml;utf8,/);
      assert.match(htmlWithQr, /\?feedback=1&amp;s=SHOPTEST&amp;o=POS-261231001/);

      const htmlNoQr = renderToStaticMarkup(
        React.createElement(DocumentPrintPreview, {
          docType: 'sales_receipt',
          order: { ...orderWithFeedback, serviceMode: 'takeaway', tableName: 'Mang về', pagerNumber: '' },
          paperSize: 'K58',
          shopBrand: { shopName: 'Tiệm QR Test' },
          workspace: {
            shopName: 'Tiệm QR Test',
            shopCode: 'SHOPTEST',
            printConfig: { invoiceToggles: { showFeedbackQr: false } },
          },
        })
      );
      assert.match(htmlNoQr, /Mang về/);
      assert.doesNotMatch(htmlNoQr, /Phản hồi khách hàng — Quét mã QR bên dưới/);

      const esc = buildEscPosText(orderWithFeedback, { shopName: 'Tiệm QR Test', shopCode: 'SHOPTEST' }, 'Tiệm QR Test', 32, {
        docType: 'sales_receipt',
      });
      assert.match(esc, /CN\/Shop: Tiệm QR Test .* May: POS02/);
      assert.doesNotMatch(esc, /CN\/Shop: CN-01/);
      assert.match(esc, /Thu ngan: Thu ngân Lan/);
    } finally {
      rmCleanup();
    }

    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedComponent('pages/ExtraPages.jsx');
    try {
      const PublicFeedbackView = extraMod.PublicFeedbackView;
      assert.equal(typeof PublicFeedbackView, 'function');
      const htmlFb = renderToStaticMarkup(
        React.createElement(PublicFeedbackView, {
          shopCode: 'SHOPTEST',
          orderId: 'POS-261231001',
          onBackToHome: () => {},
        })
      );
      assert.match(htmlFb, /Đánh giá trải nghiệm mua hàng/);
      assert.doesNotMatch(htmlFb, /<input[^>]+placeholder=/i);
    } finally {
      extraCleanup();
    }
  });

  it('XXI.1–6: Sequential POS-YYMMDD001 + collision probe, pagerNumber, ReportsCatalogPage order_distribution & KitchenPage Kanban/OOS/Overdue/Bell', async () => {
    // XXI.5 Data: sequential daily order code & collision probe in checkoutOrderTransaction
    const docsState = new Map([
      ['webapp_workspaces/ws-seq/orders/POS-261231001', { id: 'POS-261231001', total: 20000 }],
      ['webapp_workspaces/ws-seq/products/PRD-1', { id: 'PRD-1', name: 'Cà phê', price: 29000, stock: 20 }],
    ]);
    const { mod: storeMod, cleanup: storeCleanup } = await loadStubbedPosStore(docsState);
    try {
      const fixedDate = new Date(2026, 11, 31, 9, 30, 0);
      assert.equal(storeMod.formatDailyOrderCode(fixedDate, 1, 'POS'), 'POS-261231001');
      assert.equal(
        storeMod.getNextDailyOrderCode(
          [{ id: 'POS-261231001' }, { id: 'POS-261231004' }, { id: 'POS-261230009' }],
          fixedDate,
          'POS'
        ),
        'POS-261231005'
      );

      // Concurrent collision test: preferredOrderId POS-261231001 already exists -> probes POS-261231002
      const txOrderId = await storeMod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Chủ tiệm' },
        wsId: 'ws-seq',
        cartItems: [{ id: 'PRD-1', name: 'Cà phê', price: 29000, qty: 1 }],
        totals: { subtotal: 29000, discount: 0, surcharge: 0, total: 29000 },
        paymentMethod: 'cash',
        limits: PLAN_LIMITS.plus,
        preferredOrderId: 'POS-261231001',
        terminalId: 'POS02',
        branchCode: 'CN-01',
        serviceMode: 'takeaway',
        pagerNumber: '09',
      });
      assert.equal(txOrderId, 'POS-261231002');
      const saved = docsState.get('webapp_workspaces/ws-seq/orders/POS-261231002');
      assert.equal(saved.terminalId, 'POS02');
      assert.equal(saved.branchCode, 'CN-01');
      assert.equal(saved.serviceMode, 'takeaway');
      assert.equal(saved.pagerNumber, '09');
    } finally {
      storeCleanup();
    }

    // XXI.1, XXI.2, XXI.3, XXI.5 POS UI: centered search, pagerNumber, hold tab re-numbering, quick/delivery hold tabs on right
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    assert.match(posSrc, /getNextDailyOrderCode/);
    assert.match(posSrc, /pagerNumber/);
    assert.match(posSrc, /Hóa đơn \$\{idx \+ 1\}/);
    assert.match(posSrc, /xl:grid-cols-3/);

    // XXI.4 ReportsCatalogPage: order_distribution plain Vietnamese 4 charts & zero academic jargon
    const repSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/ReportsCatalogPage.jsx'), 'utf8');
    assert.match(repSrc, /value:\s*'order_distribution',\s*label:\s*'Phân tích Sức mua & Độ ổn định đơn'/);
    assert.match(repSrc, /Sức mua mỗi ngày/);
    assert.match(repSrc, /Độ ổn định đơn hàng/);
    assert.match(repSrc, /Khách hay mua tầm giá nào\?/);
    assert.match(repSrc, /Tệp khách đều hay có đơn đột biến\?/);
    assert.equal(repSrc.includes('UCL'), false);
    assert.equal(repSrc.includes('LCL'), false);
    assert.equal(repSrc.includes('Cpk'), false);
    assert.equal(repSrc.includes('Giấy xác suất chuẩn'), false);
    assert.equal(repSrc.includes('x̄'), false);

    // XXI.6 KitchenPage: 2-col Kanban + Xong món strip + Báo hết món + Quá 15p + Bell
    const { mod: kitMod, cleanup: kitCleanup } = await loadStubbedComponent('pages/KitchenPage.jsx');
    try {
      const KitchenPage = kitMod.default;
      const nowMs = Date.now();
      const htmlKanban = renderToStaticMarkup(
        React.createElement(KitchenPage, {
          roleMode: 'owner',
          canEnterManagement: true,
          products: [{ id: 'PRD-1', name: 'Phở bò', price: 45000, isOutOfStock: true }],
          kitchenTickets: [
            {
              id: 'KTK-100001',
              tableName: 'Bàn 01',
              status: 'pending',
              createdAtMs: nowMs - 20 * 60000, // overdue > 15m
              updatedAtMs: nowMs - 20 * 60000,
              items: [{ id: 'PRD-1', name: 'Phở bò', qty: 1, itemStatus: 'pending' }],
            },
            {
              id: 'KTK-100002',
              tableName: 'Bàn 02',
              status: 'preparing',
              createdAtMs: nowMs - 3 * 60000,
              updatedAtMs: nowMs - 3 * 60000,
              items: [{ id: 'PRD-2', name: 'Trà đào', qty: 2, itemStatus: 'pending' }],
            },
            {
              id: 'KTK-100003',
              tableName: 'Bàn 03',
              status: 'ready',
              createdAtMs: nowMs - 2 * 60000,
              updatedAtMs: nowMs - 2 * 60000,
              items: [{ id: 'PRD-3', name: 'Cà phê', qty: 1, itemStatus: 'ready' }],
            },
          ],
        })
      );
      assert.match(htmlKanban, />Chờ làm</);
      assert.match(htmlKanban, />Đang làm</);
      assert.match(htmlKanban, /Xong món — Chờ ra bàn \(1\)/);
      assert.match(htmlKanban, /Báo hết món/);
      assert.match(htmlKanban, /Quá 15p/);
      assert.match(htmlKanban, /aria-label="Gọi bưng món"/);
    } finally {
      kitCleanup();
    }
  });

  it('XXII.1–7 & R2: Mobile 3-screen POS, symmetric Avatar, TopNavBar [☰ MENU], SidebarNav w-14 Icon-Rail, shortened labels, MobileBottomBar fix, App role landing & pb-20', async () => {
    // XXII.1 & XXII.2 & XXII.4 PosPage mobile 3-screen & symmetric avatar
    const { mod: posMod, cleanup: posCleanup } = await loadStubbedComponent('pages/PosPage.jsx');
    try {
      const PosPage = posMod.default;
      const htmlPos = renderToStaticMarkup(
        React.createElement(PosPage, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          wsId: 'u1_pos_retail_fnb',
          products: [{ id: 'PRD-1', name: 'Bạc xỉu', category: 'Cà phê', price: 32000, stock: 10, active: true }],
          categories: ['Cà phê'],
          tier: 'plus',
          limits: PLAN_LIMITS.plus,
          roleMode: 'owner',
          rolePermissions: DEFAULT_ROLE_PERMISSIONS,
          enableKitchenFlow: true,
        })
      );
      assert.match(htmlPos, /aria-label="Tìm hàng hóa"/);
      assert.match(htmlPos, /Xem đơn \(0\)/);
      // Symmetric Avatar initials circle (w-8 h-8 rounded-full) visible on all viewports
      assert.match(htmlPos, /w-8 h-8 rounded-full[^>]*>KC</);
    } finally {
      posCleanup();
    }
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    const popoverSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/AccountPopover.jsx'), 'utf8');
    assert.match(posSrc, /const \[mobileStep, setMobileStep\] = useState\('main'\)/);
    assert.match(posSrc, /setMobileStep\('cart'\)/);
    assert.match(posSrc, /setMobileStep\('pay'\)/);
    assert.match(posSrc, /<AccountPopover/);
    assert.match(popoverSrc, /Chuyển cổng làm việc/);

    // XXII.4, XXII.6, XXII.7 TopNavBar [☰ MENU], symmetric Avatar, 3-portal switcher via AccountPopover
    const { mod: topMod, cleanup: topCleanup } = await loadStubbedComponent('components/TopNavBar.jsx');
    try {
      const TopNavBar = topMod.default;
      const htmlTopExpanded = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Minh Anh' },
          preset: resolveIndustryPreset('retail_fnb'),
          tab: 'dashboard',
          roleMode: 'owner',
          enableKitchenFlow: true,
          sidebarCollapsed: false,
        })
      );
      assert.match(htmlTopExpanded, />MENU</);
      assert.match(htmlTopExpanded, /w-8 h-8 rounded-full[^>]*>MA</);

      const htmlTopCollapsed = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Minh Anh' },
          preset: resolveIndustryPreset('retail_fnb'),
          tab: 'dashboard',
          roleMode: 'owner',
          enableKitchenFlow: true,
          sidebarCollapsed: true,
        })
      );
      assert.match(htmlTopCollapsed, /opacity-0 w-0">MENU</);
      assert.match(htmlTopCollapsed, /w-14/);
    } finally {
      topCleanup();
    }
    const topSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/TopNavBar.jsx'), 'utf8');
    assert.match(topSrc, /<AccountPopover/);
    assert.match(popoverSrc, /Quản lý/);
    assert.match(popoverSrc, /POS/);
    assert.match(popoverSrc, /Bếp/);

    // XXII.6 SidebarNav w-14 Icon-Rail + floating hover slide-out
    const { mod: sideMod, cleanup: sideCleanup } = await loadStubbedComponent('components/SidebarNav.jsx');
    try {
      const SidebarNav = sideMod.default;
      const htmlCollapsed = renderToStaticMarkup(
        React.createElement(SidebarNav, {
          tab: 'dashboard',
          collapsed: true,
          roleMode: 'owner',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(htmlCollapsed, /w-14 z-40/);
    } finally {
      sideCleanup();
    }
    const sideSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/SidebarNav.jsx'), 'utf8');
    assert.match(sideSrc, /w-56 absolute left-0 top-0 bottom-0 z-40 shadow-lg/);

    // XXII.5 Shortened toolbar labels (Bảng kê, Nhập, Xuất while keeping Xuất hủy)
    const ordersSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/OrdersPage.jsx'), 'utf8');
    const invSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/InventoryPage.jsx'), 'utf8');
    const repSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/ReportsCatalogPage.jsx'), 'utf8');
    const extraSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/ExtraPages.jsx'), 'utf8');
    assert.match(ordersSrc, /<span>Bảng kê<\/span>/);
    assert.match(ordersSrc, /<span>Nhập<\/span>/);
    assert.match(ordersSrc, /<span>Xuất<\/span>/);
    assert.match(invSrc, /<span>Nhập<\/span>/);
    assert.match(invSrc, /<span>Xuất<\/span>/);
    assert.match(invSrc, /Xuất hủy/);
    assert.match(repSrc, /<span>Xuất<\/span>/);
    assert.match(extraSrc, /<span>Xuất<\/span>/);

    // R2 MobileBottomBar canAccessNavTab arg fix (staff without view_reports/inventory vs manager with orders/inventory)
    const { mod: mobMod, cleanup: mobCleanup } = await loadStubbedComponent('components/MobileBottomBar.jsx');
    try {
      const MobileBottomBar = mobMod.default;
      const htmlStaffBar = renderToStaticMarkup(
        React.createElement(MobileBottomBar, {
          tab: 'dashboard',
          roleMode: 'staff',
          rolePermissions: DEFAULT_ROLE_PERMISSIONS,
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(htmlStaffBar, />Đơn hàng</);
      assert.doesNotMatch(htmlStaffBar, />Hàng hóa</);

      const htmlMgrBar = renderToStaticMarkup(
        React.createElement(MobileBottomBar, {
          tab: 'dashboard',
          roleMode: 'manager',
          rolePermissions: DEFAULT_ROLE_PERMISSIONS,
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(htmlMgrBar, />Đơn hàng</);
      assert.match(htmlMgrBar, />Hàng hóa</);
    } finally {
      mobCleanup();
    }

    // XXII.7 & R2 App.jsx role-based default landing (manager -> dashboard, staff -> pos, kitchen -> kitchen), MobileBottomBar hidden on kitchen, pb-20 lg:pb-0
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    assert.match(appSrc, /pb-20 lg:pb-0/);
    assert.match(appSrc, /pb-20 lg:pb-3/);
    assert.match(appSrc, /PublicFeedbackView/);
    assert.match(appSrc, /tab !== 'pos' && tab !== 'kitchen'/);
    assert.match(appSrc, /if \(persistedRole === 'kitchen'\)\s*\{\s*return 'kitchen';/);
    assert.match(appSrc, /if \(persistedRole === 'staff'\)\s*\{\s*return 'pos';/);
    assert.doesNotMatch(appSrc, /persistedRole === 'manager'[\s\S]{0,60}return 'pos'/);

    // R2 SideDrawer safe-area padding & sm:sticky sm:top-0 on list pages + AccountPage
    const drawerSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/components/SideDrawer.jsx'), 'utf8');
    assert.match(drawerSrc, /pb-\[calc\(0\.75rem\+env\(safe-area-inset-bottom\)\)\] sm:pb-3/);
    for (const rel of [
      'pages/OrdersPage.jsx',
      'pages/InventoryPage.jsx',
      'pages/CoreOperationsPages.jsx',
      'pages/CashbookPage.jsx',
      'pages/HrPages.jsx',
      'pages/BookingsPage.jsx',
      'pages/PromotionsPage.jsx',
      'pages/KitchenPage.jsx',
      'pages/AccountPage.jsx',
    ]) {
      const src = fs.readFileSync(path.join(POS_APP_ROOT, 'src', rel), 'utf8');
      assert.match(src, /sm:sticky sm:top-0/, `${rel} must use sm:sticky sm:top-0 on mobile toolbars`);
    }
  });
});
