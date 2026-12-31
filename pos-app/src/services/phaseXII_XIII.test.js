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

import { SECURITY_NAV_LABELS } from './auditLog.js';
import {
  DEMO_ATTENDANCE,
  DEMO_CASHBOOK,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_SHIFTS,
  DEMO_STAFF,
  DEMO_STOCK_INS,
  ECOM_DEMO_CASHBOOK,
  ECOM_DEMO_ORDERS,
  ECOM_DEMO_PRODUCTS,
  ECOM_DEMO_STOCK_INS,
  getDemoDataset,
  getExtraDemoCollections,
} from './demoData.js';
import { DEFAULT_PROMOTIONS } from './quota.js';
import {
  evaluateBomSetup,
  evaluateCodSetup,
  evaluateHrSetup,
  evaluateStoreSetup,
  isDemoRecord,
  isSoftDeletedRecord,
} from './setupProgress.js';
import {
  addOrMergeLot,
  deductLotsFefo,
  deductVariantStock,
  formatExpiryDmy,
  generateVariantMatrix,
  getExpiryAlertMeta,
  getNearestExpiryLot,
  normalizeExpiryIso,
  restoreVariantStock,
  reverseLotAllocations,
  sortLotsFefo,
  sumVariantStocks,
} from './inventoryLots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

function createMemoryFirestore(initialDocs = {}) {
  const docs = new Map();
  for (const [k, v] of Object.entries(initialDocs)) {
    docs.set(k, JSON.parse(JSON.stringify(v)));
  }
  const txUpdates = [];
  const txSets = [];
  const setDocCalls = [];
  const deleteDocCalls = [];
  let throwOnDeleteDoc = false;

  const applyIncrementValue = (prevObj, nextObj) => {
    const out = { ...(prevObj || {}) };
    for (const [k, v] of Object.entries(nextObj || {})) {
      if (v && typeof v === 'object' && v.__inc !== undefined) {
        out[k] = (Number(out[k]) || 0) + Number(v.__inc);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const makeSnap = (pathKey) => {
    const data = docs.get(pathKey);
    const id = pathKey.split('/').pop() || '';
    return {
      id,
      exists: () => docs.has(pathKey),
      data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
    };
  };

  return {
    docs,
    txUpdates,
    txSets,
    setDoc: setDocCalls,
    deleteDoc: deleteDocCalls,
    get throwOnDeleteDoc() {
      return throwOnDeleteDoc;
    },
    set throwOnDeleteDoc(v) {
      throwOnDeleteDoc = Boolean(v);
    },
    runTransactionImpl: async (_db, fn) => {
      const tx = {
        get: async (ref) => makeSnap(ref?.path || ''),
        set: (ref, data, opts) => {
          const pathKey = ref?.path || '';
          txSets.push({ path: pathKey, data, opts });
          const prev = opts?.merge ? docs.get(pathKey) : {};
          docs.set(pathKey, applyIncrementValue(prev, data));
        },
        update: (ref, data) => {
          const pathKey = ref?.path || '';
          txUpdates.push({ path: pathKey, data });
          const prev = docs.get(pathKey) || {};
          docs.set(pathKey, applyIncrementValue(prev, data));
        },
        delete: (ref) => {
          const pathKey = ref?.path || '';
          if (throwOnDeleteDoc) {
            throw new Error('UNEXPECTED_DELETE_DOC:' + pathKey);
          }
          deleteDocCalls.push({ ref });
          docs.delete(pathKey);
        },
      };
      return fn(tx);
    },
  };
}

async function loadModuleWithStubs(relPathFromSrc, { firestoreCalls = null } = {}) {
  globalThis.__fdlPhase12Hooks = {
    React,
    firestoreCalls,
  };

  const stubPlugin = {
    name: 'phase12-13-stubs',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p12' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p12' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p12' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p12' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p12' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p12' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'p12' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPhase12Hooks.React;
            export default R;
            ${reexports}
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p12' }, () => ({
        contents: `
          export const db = { __stub: true };
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p12' }, () => ({
        contents: `
          const noop = () => {};
          const hooks = () => globalThis.__fdlPhase12Hooks || {};
          export const getApps = () => [];
          export const initializeApp = () => ({});
          export const getFirestore = () => ({});
          export const initializeFirestore = () => ({});
          export const memoryLocalCache = () => ({});
          export const doc = (...parts) => ({ path: parts.slice(1).join('/') });
          export const collection = (...parts) => ({ path: parts.slice(1).join('/') });
          export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
          export const setDoc = async (ref, data, opts) => {
            hooks().firestoreCalls?.setDoc?.push({ ref, data, opts });
          };
          export const updateDoc = async (ref, data) => {
            hooks().firestoreCalls?.updateDoc?.push({ ref, data });
          };
          export const getDocs = async () => ({ empty: true, docs: [], forEach: noop });
          export const addDoc = async () => ({ id: 'stub' });
          export const deleteDoc = async (ref) => {
            if (hooks().firestoreCalls?.throwOnDeleteDoc) {
              throw new Error('UNEXPECTED_DELETE_DOC:' + (ref?.path || ''));
            }
            hooks().firestoreCalls?.deleteDoc?.push({ ref });
          };
          export const onSnapshot = () => noop;
          export const query = (x) => x;
          export const where = () => ({});
          export const orderBy = () => ({});
          export const limit = () => ({});
          export const arrayUnion = (...args) => args;
          export const increment = (n) => ({ __inc: Number(n) || 0 });
          export const serverTimestamp = () => ({ __serverTimestamp: true });
          export const writeBatch = () => ({ set: noop, delete: noop, commit: async () => {} });
          export const runTransaction = async (dbArg, fn) => {
            const fc = hooks().firestoreCalls;
            if (fc?.runTransactionImpl) {
              return fc.runTransactionImpl(dbArg, fn);
            }
            return fn({
              get: async () => ({ exists: () => false, data: () => ({}) }),
              set: noop,
              update: noop,
              delete: noop,
            });
          };
          export const getAuth = () => ({ currentUser: null });
          export const setPersistence = async () => {};
          export const browserLocalPersistence = {};
          export const browserSessionPersistence = {};
          export const onAuthStateChanged = () => noop;
          export const EmailAuthProvider = { credential: noop };
          export const linkWithCredential = async () => {};
          export const linkWithPopup = async () => ({ user: null });
          export const reauthenticateWithCredential = async () => {};
          export const reauthenticateWithPopup = async () => ({ user: null });
          export const updatePassword = async () => {};
          export const updateProfile = async () => {};
          export const sendEmailVerification = async () => {};
          export const signInWithEmailAndPassword = async () => ({ user: null });
          export const signInWithPopup = async () => ({ user: null });
          export const signOut = async () => {};
          export const GoogleAuthProvider = function GoogleAuthProvider() {};
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p12' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} }; export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });',
        loader: 'js',
      }));

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p12' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {} }; export const writeFile = () => {};',
        loader: 'js',
      }));

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p12' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const iconExports = iconKeys.map((k) => `export const ${k} = makeIcon('${k}');`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPhase12Hooks.React;
            const makeIcon = (name) => function StubIcon(props) {
              return R.createElement('span', { 'data-icon': name, className: props?.className });
            };
            ${iconExports}
          `,
          loader: 'js',
        };
      });
    },
  };

  const entry = path.join(POS_APP_ROOT, 'src', relPathFromSrc);
  const result = await esbuildBuild({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPhase12Hooks;
    },
  };
}

describe('Phase XI.3 — Unified Owner Account & Dynamic Passcode Hint', () => {
  it('XI.3a — ManagerPasscodeModal renders dynamic SECURITY_NAV_LABELS hint in verify mode with SVG ChevronRight and no Unicode arrows', async () => {
    assert.equal(SECURITY_NAV_LABELS.settingsLabel, 'Thiết lập');
    assert.equal(SECURITY_NAV_LABELS.securityLabel, 'Bảo mật & Khóa sổ');

    const { mod, cleanup } = await loadModuleWithStubs('components/ManagerPasscodeModal.jsx');
    try {
      const ManagerPasscodeModal = mod.default;
      const html = renderToStaticMarkup(
        React.createElement(ManagerPasscodeModal, {
          open: true,
          initialMode: 'verify',
          wsId: 'ws_xi3',
          managerPasscodeHash: 'hash_placeholder',
          roleMode: 'owner',
          user: { uid: 'u1', email: '0909111222@phone.filedilam.vn' },
        })
      );
      const decoded = html.replace(/&amp;/g, '&');
      assert.ok(decoded.includes(SECURITY_NAV_LABELS.settingsLabel));
      assert.ok(decoded.includes(SECURITY_NAV_LABELS.securityLabel));
      assert.match(decoded, /data-icon="ChevronRight"/);
      assert.doesNotMatch(decoded, /[←→]/);
    } finally {
      cleanup();
    }
  });

  it('XI.3b — AccountPage exposes 1-tap Google link for phone owners, password setup for Google-only owners, and exact conflict error messages', async () => {
    const { mod, cleanup } = await loadModuleWithStubs('pages/AccountPage.jsx');
    try {
      const AccountPage = mod.default;

      // Phone-auth owner sees 1-tap Google linking UI
      const phoneOwnerHtml = renderToStaticMarkup(
        React.createElement(AccountPage, {
          user: {
            uid: 'u_phone',
            email: '0909111222@phone.filedilam.vn',
            providerData: [{ providerId: 'password' }],
          },
          wsId: 'ws_xi3',
          workspace: { shopName: 'Tiệm XI.3', ownerName: 'Chủ Shop' },
          roleMode: 'owner',
          activeSessions: [],
        })
      );
      assert.match(phoneOwnerHtml, /Liên kết đăng nhập Google/);

      // Google-only owner sees password setup CTA
      const googleOwnerHtml = renderToStaticMarkup(
        React.createElement(AccountPage, {
          user: {
            uid: 'u_google',
            email: 'owner@gmail.com',
            providerData: [{ providerId: 'google.com' }],
          },
          wsId: 'ws_xi3',
          workspace: { shopName: 'Tiệm XI.3' },
          roleMode: 'owner',
          activeSessions: [],
        })
      );
      assert.match(googleOwnerHtml, /Gắn SĐT &amp; Mật khẩu|Gắn SĐT & Mật khẩu/);
    } finally {
      cleanup();
    }

    // Verify AccountPage's mapAccountApiError contract directly via isolated function extraction
    const accountSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/AccountPage.jsx'), 'utf8');
    const fnMatch = accountSrc.match(/function mapAccountApiError\(errCode\)\s*\{[\s\S]*?\n\}/);
    assert.ok(fnMatch, 'AccountPage.jsx must define mapAccountApiError');
    const mapFn = vm.runInNewContext(`(${fnMatch[0]})`);

    const expectedGmailConflict =
      'Gmail này đã liên kết với một tài khoản khác hoặc đã có tài khoản Google riêng. Vui lòng dùng Gmail khác hoặc đăng nhập bằng tài khoản kia.';
    assert.equal(mapFn('EMAIL_ALREADY_LINKED'), expectedGmailConflict);
    assert.equal(mapFn('LINKED_EMAIL_ALREADY_IN_USE'), expectedGmailConflict);
    assert.equal(mapFn('ALIAS_CONFLICT'), expectedGmailConflict);
    assert.equal(
      mapFn('PHONE_ALREADY_IN_USE'),
      'Số điện thoại này đã được dùng cho một tài khoản khác.'
    );
    assert.ok(accountSrc.includes(expectedGmailConflict));
  });
});

describe('Phase XII.1 — Explicit isDemo Boolean & Setup Progress Exclusion', () => {
  it('XII.1a — All static & generated seed datasets and DEFAULT_PROMOTIONS carry isDemo: true', () => {
    const checkAllIsDemoTrue = (arr, label) => {
      assert.ok(Array.isArray(arr) && arr.length > 0, `${label} must be non-empty array`);
      for (const item of arr) {
        assert.equal(item.isDemo, true, `${label} item ${item?.id} must have isDemo: true`);
      }
    };

    checkAllIsDemoTrue(DEMO_PRODUCTS, 'DEMO_PRODUCTS');
    checkAllIsDemoTrue(DEMO_STAFF, 'DEMO_STAFF');
    checkAllIsDemoTrue(DEMO_ATTENDANCE, 'DEMO_ATTENDANCE');
    checkAllIsDemoTrue(DEMO_CASHBOOK, 'DEMO_CASHBOOK');
    checkAllIsDemoTrue(DEMO_ORDERS, 'DEMO_ORDERS');
    checkAllIsDemoTrue(DEMO_SHIFTS, 'DEMO_SHIFTS');
    checkAllIsDemoTrue(DEMO_STOCK_INS, 'DEMO_STOCK_INS');
    checkAllIsDemoTrue(ECOM_DEMO_PRODUCTS, 'ECOM_DEMO_PRODUCTS');
    checkAllIsDemoTrue(ECOM_DEMO_ORDERS, 'ECOM_DEMO_ORDERS');
    checkAllIsDemoTrue(ECOM_DEMO_CASHBOOK, 'ECOM_DEMO_CASHBOOK');
    checkAllIsDemoTrue(ECOM_DEMO_STOCK_INS, 'ECOM_DEMO_STOCK_INS');
    checkAllIsDemoTrue(DEFAULT_PROMOTIONS, 'DEFAULT_PROMOTIONS');

    const ds = getDemoDataset('fashion');
    checkAllIsDemoTrue(ds.products, 'dataset.products');
    checkAllIsDemoTrue(ds.staff, 'dataset.staff');
    checkAllIsDemoTrue(ds.attendance, 'dataset.attendance');
    checkAllIsDemoTrue(ds.cashbook, 'dataset.cashbook');
    checkAllIsDemoTrue(ds.orders, 'dataset.orders');
    checkAllIsDemoTrue(ds.shifts, 'dataset.shifts');
    checkAllIsDemoTrue(ds.stockIns, 'dataset.stockIns');

    const extra = getExtraDemoCollections('retail_fnb');
    for (const key of [
      'bookings',
      'partners',
      'productCategories',
      'optionGroups',
      'combos',
      'promotions',
      'priceBooks',
      'customerGroups',
      'cashbookCategories',
    ]) {
      checkAllIsDemoTrue(extra[key], `extra.${key}`);
    }
    assert.equal(extra.loyaltyConfig?.isDemo, true);
  });

  it('XII.1b — isDemoRecord strictly respects explicit isDemo boolean over ID patterns and legacyIdSet', () => {
    const legacyIds = new Set(['PRD-200001', 'POS-810001']);

    // Explicit false MUST NEVER be treated as demo even if ID matches legacy regex & legacyIdSet
    assert.equal(isDemoRecord({ id: 'PRD-200001', isDemo: false }, 'product', legacyIds), false);
    assert.equal(isDemoRecord({ id: 'POS-810001', isDemo: false }, 'order', legacyIds), false);
    assert.equal(isDemoRecord({ id: 'EMP-100001', isDemo: false }, 'staff'), false);

    // Explicit true MUST ALWAYS be treated as demo even with custom non-demo ID
    assert.equal(isDemoRecord({ id: 'PRD-555555', isDemo: true }, 'product'), true);
    assert.equal(isDemoRecord({ id: 'CUSTOM-1', isDemo: true }, 'order'), true);

    // Undefined falls back to legacyIdSet / isDemoRecordId
    assert.equal(isDemoRecord({ id: 'PRD-200001' }, 'product', legacyIds), true);
    assert.equal(isDemoRecord({ id: 'PRD-555555' }, 'product'), false);
  });

  it('XII.1c — evaluateStoreSetup, evaluateHrSetup, evaluateBomSetup, evaluateCodSetup exclude demo & soft-deleted records', () => {
    const demoAndDeletedProducts = [
      { id: 'PRD-100001', name: 'Demo', isDemo: true },
      { id: 'MAT-100001', name: 'Demo Mat', isMaterial: true, isDemo: true },
      { id: 'PRD-555001', name: 'Deleted Real', isDemo: false, active: false, status: 'cancelled' },
      {
        id: 'MAT-555002',
        name: 'Deleted Mat',
        isMaterial: true,
        isDemo: false,
        deletedAtMs: 1700000000000,
      },
      {
        id: 'PRD-555003',
        name: 'Deleted BOM',
        isDemo: false,
        status: 'cancelled',
        recipe: [{ materialId: 'MAT-555002', qty: 1 }],
      },
    ];
    const demoAndDeletedStaff = [
      { id: 'EMP-100001', name: 'Demo Staff', isDemo: true },
      { id: 'EMP-555001', name: 'Archived Staff', isDemo: false, active: false },
    ];
    const demoAndDeletedOrders = [
      { id: 'POS-810001', isDemo: true, codStatus: 'received', trackingCode: 'VTP1' },
      {
        id: 'POS-555001',
        isDemo: false,
        status: 'cancelled',
        codStatus: 'received',
        trackingCode: 'VTP2',
      },
    ];
    const demoAndDeletedCashbook = [
      { id: 'TXN-200101', type: 'out', title: 'Chi lương', isDemo: true },
      { id: 'TXN-555001', type: 'in', title: 'Thu COD', isDemo: false, active: false },
    ];
    const demoAndDeletedAttendance = [
      { id: 'ATD-100001', isDemo: true },
      { id: 'ATD-555001', isDemo: false, deletedAt: '2026-12-30' },
    ];

    const store = evaluateStoreSetup({
      workspace: { shopName: 'Cửa hàng của tôi' },
      products: demoAndDeletedProducts,
      staffList: demoAndDeletedStaff,
      orders: demoAndDeletedOrders,
    });
    assert.equal(store.completed, 0);

    const hr = evaluateHrSetup({
      staffList: demoAndDeletedStaff,
      attendance: demoAndDeletedAttendance,
      cashbook: demoAndDeletedCashbook,
      rosterByWeek: {},
    });
    assert.equal(hr.completed, 0);

    const bom = evaluateBomSetup({
      products: demoAndDeletedProducts,
      orders: demoAndDeletedOrders,
    });
    assert.equal(bom.completed, 0);

    const cod = evaluateCodSetup({
      workspace: {},
      catalogs: { salesChannels: [] },
      orders: demoAndDeletedOrders,
      cashbook: demoAndDeletedCashbook,
    });
    assert.equal(cod.completed, 0);

    // Active real records (even with legacy-like ID PRD-200001) DO count
    const realStore = evaluateStoreSetup({
      workspace: { shopName: 'Quán Mới', phone: '0909000111', bankBin: '970415', accountNo: '123456' },
      products: [{ id: 'PRD-200001', name: 'Món thật', isDemo: false }],
      staffList: [{ id: 'EMP-100001', name: 'NV thật', isDemo: false }],
      orders: [{ id: 'POS-810001', isDemo: false, total: 50000 }],
    });
    assert.equal(realStore.completed, 5);
  });
});

describe('Phase XII.2 — 100% Soft Delete Across Operational Flows', () => {
  it('XII.2a — isSoftDeletedRecord detects active:false, status:cancelled, deletedAt, and deletedAtMs', () => {
    assert.equal(isSoftDeletedRecord({ id: 'PRD-1', active: true, status: 'active' }), false);
    assert.equal(isSoftDeletedRecord(null), false);
    assert.equal(isSoftDeletedRecord({ id: 'PRD-1', active: false }), true);
    assert.equal(isSoftDeletedRecord({ id: 'PRD-1', status: 'cancelled' }), true);
    assert.equal(isSoftDeletedRecord({ id: 'PRD-1', deletedAt: '2026-12-30T10:00:00Z' }), true);
    assert.equal(isSoftDeletedRecord({ id: 'PRD-1', deletedAt: { seconds: 1798665000 } }), true);
    assert.equal(isSoftDeletedRecord({ id: 'PRD-1', deletedAtMs: 1798665000000 }), true);
  });

  it('XII.2b — deleteWorkspaceSubdoc soft-archives locally & in Firestore without calling deleteDoc', async () => {
    const origLs = globalThis.localStorage;
    globalThis.localStorage = createMemoryStorage();
    const firestoreCalls = { setDoc: [], deleteDoc: [], throwOnDeleteDoc: true };
    const { mod, cleanup } = await loadModuleWithStubs('services/posStore.js', { firestoreCalls });

    try {
      const wsId = 'ws_soft_del';
      const { deleteWorkspaceSubdoc, saveDemoSubcollection, loadDemoSubcollection } = mod;

      // 1. Demo / local mode preserves record with active:false, status:'cancelled', deletedAtMs
      saveDemoSubcollection(wsId, 'products', [
        { id: 'PRD-777001', name: 'Cà phê muối', price: 35000, active: true, isDemo: false },
        { id: 'PRD-777002', name: 'Trà đào', price: 35000, active: true, isDemo: false },
      ]);

      await deleteWorkspaceSubdoc(wsId, 'products', 'PRD-777001', { isDemoMode: true });
      const stored = loadDemoSubcollection(wsId, 'products', []);
      assert.equal(stored.length, 2, 'Soft delete must keep record in storage');
      const archived = stored.find((x) => x.id === 'PRD-777001');
      assert.equal(archived.active, false);
      assert.equal(archived.status, 'cancelled');
      assert.ok(typeof archived.deletedAtMs === 'number' && archived.deletedAtMs > 0);
      assert.equal(isSoftDeletedRecord(archived), true);

      const intact = stored.find((x) => x.id === 'PRD-777002');
      assert.equal(intact.active, true);

      // 2. Authenticated Firestore mode must use setDoc merge:true and NEVER call deleteDoc
      await deleteWorkspaceSubdoc(wsId, 'products', 'PRD-777001', { isDemoMode: false });
      assert.equal(firestoreCalls.deleteDoc.length, 0);
      assert.equal(firestoreCalls.setDoc.length, 1);
      const write = firestoreCalls.setDoc[0];
      assert.equal(write.ref.path, `webapp_workspaces/${wsId}/products/PRD-777001`);
      assert.equal(write.data.active, false);
      assert.equal(write.data.status, 'cancelled');
      assert.ok(write.data.deletedAt);
      assert.deepEqual(write.opts, { merge: true });
    } finally {
      globalThis.localStorage = origLs;
      cleanup();
    }
  });
});

describe('Phase XIII.1 — FnB Cluster (Split/Merge Tables, Kitchen Ticket Print, KitchenPage)', () => {
  it('XIII.1a — splitOrderTableItems validates bounds, splits items accurately, and preserves modifiers/notes', async () => {
    const { mod, cleanup } = await loadModuleWithStubs('services/kitchenTickets.js');
    try {
      const { splitOrderTableItems } = mod;

      assert.equal(splitOrderTableItems(null, {}).canSplit, false);
      assert.equal(splitOrderTableItems({ id: 'INV-1', cart: [] }, {}).canSplit, false);

      const sourceInv = {
        id: 'INV-1',
        tableName: 'Bàn 05',
        channel: 'Tại bàn',
        sentToKitchen: true,
        kitchenTicketId: 'KTK-111111',
        cart: [
          {
            cartKey: 'PRD-100001::L::ít_đá',
            id: 'PRD-100001',
            name: 'Cà phê Sữa Đá',
            variantName: 'Size L',
            optionSummary: '70% đường • Ít đá',
            note: 'Ít ngọt',
            price: 29000,
            qty: 3,
            itemDiscount: 3000,
          },
          {
            cartKey: 'PRD-100004',
            id: 'PRD-100004',
            name: 'Bánh Mì Thịt Nguội',
            price: 25000,
            qty: 1,
          },
        ],
      };

      // Reject 0 selection & full-empty split
      assert.equal(splitOrderTableItems(sourceInv, {}, 2).canSplit, false);
      assert.equal(
        splitOrderTableItems(
          sourceInv,
          { 'PRD-100001::L::ít_đá': 3, 'PRD-100004': 1 },
          2
        ).canSplit,
        false
      );

      // Valid split (clamping 99 -> 3 for item 1, keeping item 2 on source)
      const res = splitOrderTableItems(sourceInv, { 'PRD-100001::L::ít_đá': 2 }, 2);
      assert.equal(res.canSplit, true);
      assert.equal(res.movedQty, 2);
      assert.equal(res.updatedSource.cart.length, 2);
      assert.equal(res.updatedSource.cart[0].qty, 1);
      assert.equal(res.updatedSource.cart[0].itemDiscount, 1000);
      assert.equal(res.newTargetInvoice.tableName, 'Bàn 05 (Tách)');
      assert.equal(res.newTargetInvoice.sentToKitchen, false);
      assert.equal(res.newTargetInvoice.kitchenTicketId, '');
      assert.equal(res.newTargetInvoice.cart.length, 1);
      assert.equal(res.newTargetInvoice.cart[0].qty, 2);
      assert.equal(res.newTargetInvoice.cart[0].itemDiscount, 2000);
      assert.equal(res.newTargetInvoice.cart[0].variantName, 'Size L');
      assert.equal(res.newTargetInvoice.cart[0].optionSummary, '70% đường • Ít đá');
      assert.equal(res.newTargetInvoice.cart[0].note, 'Ít ngọt');
    } finally {
      cleanup();
    }
  });

  it('XIII.1b — mergeOrderTables aggregates matching lines, keeps distinct notes separate, and merges metadata', async () => {
    const { mod, cleanup } = await loadModuleWithStubs('services/kitchenTickets.js');
    try {
      const { mergeOrderTables } = mod;

      const invA = {
        id: 'INV-A',
        tableName: 'Bàn 01',
        orderNote: 'Khách VIP',
        depositApplied: 50000,
        surcharge: 5000,
        sentToKitchen: true,
        cart: [
          { cartKey: 'PRD-1', id: 'PRD-1', name: 'Trà Đào', price: 35000, qty: 2, note: '' },
        ],
      };
      const invB = {
        id: 'INV-B',
        tableName: 'Bàn 02',
        orderNote: 'Ít đá',
        depositApplied: 20000,
        surcharge: 0,
        customerId: 'CUS-999001',
        customerName: 'Anh Nam',
        cart: [
          { cartKey: 'PRD-1', id: 'PRD-1', name: 'Trà Đào', price: 35000, qty: 1, note: '' },
          { cartKey: 'PRD-1', id: 'PRD-1', name: 'Trà Đào', price: 35000, qty: 1, note: 'Không sả' },
        ],
      };

      assert.equal(mergeOrderTables([invA], ['INV-A'], 'INV-A').canMerge, false);

      const merged = mergeOrderTables([invA, invB], ['INV-B'], 'INV-A');
      assert.equal(merged.canMerge, true);
      assert.deepEqual(merged.closedIds, ['INV-B']);
      assert.equal(merged.mergedInvoice.cart.length, 2);
      assert.equal(merged.mergedInvoice.cart[0].qty, 3);
      assert.equal(merged.mergedInvoice.cart[1].qty, 1);
      assert.equal(merged.mergedInvoice.cart[1].note, 'Không sả');
      assert.equal(merged.mergedInvoice.depositApplied, 70000);
      assert.equal(merged.mergedInvoice.surcharge, 5000);
      assert.equal(merged.mergedInvoice.orderNote, 'Khách VIP • Ít đá');
      assert.equal(merged.mergedInvoice.customerId, 'CUS-999001');
      assert.equal(merged.mergedInvoice.sentToKitchen, true);
    } finally {
      cleanup();
    }
  });

  it('XIII.1c — buildKitchenTicketPayload & ReceiptModal kitchen_ticket produce KTK- IDs and contain ZERO prices', async () => {
    const { mod: ktMod, cleanup: ktCleanup } = await loadModuleWithStubs('services/kitchenTickets.js');
    const { mod: rmMod, cleanup: rmCleanup } = await loadModuleWithStubs('components/ReceiptModal.jsx');

    try {
      const { buildKitchenTicketPayload } = ktMod;
      const ReceiptModal = rmMod.default;
      const { buildEscPosText, resolvePrintDocType } = rmMod;

      const ticket = buildKitchenTicketPayload({
        invoice: {
          id: 'INV-55',
          tableName: 'Bàn 08',
          channel: 'Tại bàn',
          orderNote: 'Ra cùng lúc',
          cart: [
            {
              cartKey: 'PRD-100001',
              id: 'PRD-100001',
              name: 'Cà phê Sữa Đá',
              variantName: 'Size L',
              optionSummary: 'Ít đá + Trân châu',
              note: 'Ít ngọt',
              price: 29000,
              qty: 2,
              itemDiscount: 5000,
            },
            {
              cartKey: 'PRD-100004',
              id: 'PRD-100004',
              name: 'Bánh Mì Thịt Nguội',
              price: 25000,
              qty: 1,
            },
          ],
        },
        cashierName: 'Minh Anh',
      });

      assert.match(ticket.id, /^KTK-\d{6}$/);
      assert.equal(ticket.isDemo, false);
      assert.equal(ticket.active, true);
      assert.equal(ticket.tableName, 'Bàn 08');
      assert.equal(ticket.station, 'all');
      assert.equal(ticket.items.length, 2);

      // Zero price fields on payload
      for (const forbidden of ['price', 'total', 'subtotal', 'discount', 'surcharge']) {
        assert.equal(ticket[forbidden], undefined, `Ticket payload must not expose ${forbidden}`);
        for (const it of ticket.items) {
          assert.equal(it[forbidden], undefined, `Ticket item must not expose ${forbidden}`);
        }
      }

      assert.equal(resolvePrintDocType('kitchen_ticket', null, ticket), 'kitchen_ticket');
      assert.equal(resolvePrintDocType(undefined, null, { id: 'KTK-123456' }), 'kitchen_ticket');

      const escPos = buildEscPosText(null, { shopName: 'Tiệm Cà Phê Test' }, 'Tiệm Cà Phê Test', 32, {
        docType: 'kitchen_ticket',
        docData: ticket,
      });
      assert.match(escPos, /PHIEU BEP \/ PHA CHE/);
      assert.match(escPos, /Bàn 08/);
      assert.match(escPos, /2 x Cà phê Sữa Đá/);
      assert.match(escPos, /1 x Bánh Mì Thịt Nguội/);
      assert.doesNotMatch(escPos, /29\.000|25\.000|58\.000|83\.000|Tong tien|Thanh tien|Don gia/i);

      const modalHtml = renderToStaticMarkup(
        React.createElement(ReceiptModal, {
          open: true,
          docType: 'kitchen_ticket',
          docData: ticket,
          workspace: { shopName: 'Tiệm Cà Phê Test' },
        })
      );
      assert.match(modalHtml, /PHIẾU BẾP \/ PHA CHẾ/);
      assert.match(modalHtml, /Bàn 08/);
      assert.match(modalHtml, /Cà phê Sữa Đá/);
      assert.doesNotMatch(modalHtml, /29\.000|25\.000|58\.000|Tổng tiền|Thành tiền|Đơn giá/);
    } finally {
      ktCleanup();
      rmCleanup();
    }
  });

  it('XIII.1d — KitchenPage renders active tickets and excludes soft-deleted tickets from active board', async () => {
    const { mod, cleanup } = await loadModuleWithStubs('pages/KitchenPage.jsx');
    try {
      const KitchenPage = mod.default;
      const html = renderToStaticMarkup(
        React.createElement(KitchenPage, {
          workspace: { shopName: 'Bếp Trung Tâm' },
          kitchenTickets: [
            {
              id: 'KTK-100001',
              tableName: 'Bàn 03',
              status: 'pending',
              active: true,
              items: [{ id: 'PRD-1', name: 'Phở Bò Tái', qty: 2, station: 'kitchen', itemStatus: 'pending' }],
              createdAtMs: Date.now() - 120000,
            },
            {
              id: 'KTK-100002',
              tableName: 'Bàn 99 (Hủy)',
              status: 'cancelled',
              active: false,
              items: [{ id: 'PRD-2', name: 'Món Đã Hủy', qty: 1, station: 'kitchen' }],
              createdAtMs: Date.now() - 60000,
            },
          ],
        })
      );
      assert.match(html, /Bàn 03/);
      assert.match(html, /Phở Bò Tái/);
      assert.doesNotMatch(html, /Bàn 99 \(Hủy\)/);
      assert.doesNotMatch(html, /Món Đã Hủy/);
    } finally {
      cleanup();
    }
  });
});

describe('Phase XIII.2 — Inventory Lots (FEFO) & Size/Color Variant Matrix', () => {
  it('XIII.2a — Expiry date normalization, formatting, and alert classification', () => {
    assert.equal(normalizeExpiryIso('05/01/2027'), '2027-01-05');
    assert.equal(normalizeExpiryIso('2027-1-5'), '2027-01-05');
    assert.equal(normalizeExpiryIso('2027-01-05T14:30:00Z'), '2027-01-05');
    assert.equal(normalizeExpiryIso('31/02/2026'), '');
    assert.equal(normalizeExpiryIso(''), '');

    assert.equal(formatExpiryDmy('2027-01-05'), '05/01/2027');
    assert.equal(formatExpiryDmy('invalid'), '');

    assert.equal(getExpiryAlertMeta('', '2026-12-30').level, 'none');
    assert.equal(getExpiryAlertMeta('2026-12-25', '2026-12-30').level, 'expired');
    assert.equal(getExpiryAlertMeta('2026-12-25', '2026-12-30').daysLeft, -5);

    const todayMeta = getExpiryAlertMeta('2026-12-30', '2026-12-30');
    assert.equal(todayMeta.level, 'expiring_soon');
    assert.equal(todayMeta.daysLeft, 0);

    const soonMeta = getExpiryAlertMeta('2027-01-15', '2026-12-30', 30);
    assert.equal(soonMeta.level, 'expiring_soon');
    assert.equal(soonMeta.daysLeft, 16);

    const okMeta = getExpiryAlertMeta('2027-06-01', '2026-12-30', 30);
    assert.equal(okMeta.level, 'ok');
    assert.ok(okMeta.daysLeft > 30);
  });

  it('XIII.2b — sortLotsFefo, addOrMergeLot, deductLotsFefo, reverseLotAllocations, and getNearestExpiryLot', () => {
    let lots = [];
    lots = addOrMergeLot(lots, {
      lotCode: 'LOT-LATE',
      expiryDate: '2027-06-01',
      qty: 10,
      cost: 20000,
      stockInId: 'STK-100002',
    });
    lots = addOrMergeLot(lots, {
      lotCode: 'LOT-EARLY',
      expiryDate: '15/01/2027',
      qty: 4,
      cost: 19000,
      stockInId: 'STK-100001',
    });
    lots = addOrMergeLot(lots, {
      lotCode: 'LOT-EARLY',
      expiryDate: '2027-01-15',
      qty: 2,
      cost: 19500,
      stockInId: 'STK-100003',
    });

    assert.equal(lots.length, 2, 'Matching lotCode + expiryDate should merge');
    assert.equal(lots[0].lotCode, 'LOT-EARLY', 'Earliest expiry must sort first (FEFO)');
    assert.equal(lots[0].qty, 6);
    assert.equal(getNearestExpiryLot(lots)?.lotCode, 'LOT-EARLY');

    // Deduct 8 -> takes all 6 from LOT-EARLY, then 2 from LOT-LATE
    const d1 = deductLotsFefo(lots, 8);
    assert.equal(d1.remainingUncovered, 0);
    assert.deepEqual(
      d1.lotAllocations.map((a) => ({ code: a.lotCode, qty: a.qty })),
      [
        { code: 'LOT-EARLY', qty: 6 },
        { code: 'LOT-LATE', qty: 2 },
      ]
    );
    assert.equal(d1.nextLots.find((l) => l.lotCode === 'LOT-EARLY').qty, 0);
    assert.equal(d1.nextLots.find((l) => l.lotCode === 'LOT-LATE').qty, 8);

    // Deduct more than available -> reports remainingUncovered
    const d2 = deductLotsFefo(d1.nextLots, 12);
    assert.equal(d2.remainingUncovered, 4);
    assert.equal(d2.lotAllocations.length, 1);
    assert.equal(d2.lotAllocations[0].qty, 8);

    // Reverse original allocations restores exact quantities
    const restored = reverseLotAllocations(d1.nextLots, d1.lotAllocations);
    assert.equal(restored.find((l) => l.lotCode === 'LOT-EARLY').qty, 6);
    assert.equal(restored.find((l) => l.lotCode === 'LOT-LATE').qty, 10);

    // sortLotsFefo ignores soft-deleted or 0-qty lots and puts empty expiry last
    const sorted = sortLotsFefo([
      { id: 'L1', lotCode: 'NO-EXP', expiryDate: '', qty: 5, active: true },
      { id: 'L2', lotCode: 'CANCELLED', expiryDate: '2026-01-01', qty: 5, status: 'cancelled' },
      { id: 'L3', lotCode: 'SOON', expiryDate: '2027-02-01', qty: 3, active: true },
    ]);
    assert.deepEqual(
      sorted.map((l) => l.lotCode),
      ['SOON', 'NO-EXP']
    );
  });

  it('XIII.2c — generateVariantMatrix preserves existing stock/SKU/barcode and stock helpers deduct/restore accurately', () => {
    const existing = [
      {
        id: 'VAR-100001',
        name: 'M / Trắng',
        size: 'M',
        color: 'Trắng',
        sku: 'AO-M-TRANG-OLD',
        barcode: '893000000001',
        price: 199000,
        cost: 95000,
        stock: 14,
        active: true,
      },
      {
        id: 'VAR-100002',
        name: 'L / Đen',
        size: 'L',
        color: 'Đen',
        sku: 'AO-L-DEN',
        barcode: '893000000002',
        price: 210000,
        cost: 100000,
        stock: 5,
        active: false,
      },
    ];

    const matrix = generateVariantMatrix({
      sizes: 'M, L',
      colors: ['Trắng', 'Đen'],
      basePrice: 180000,
      baseCost: 85000,
      baseSku: 'AO',
      existingVariants: existing,
    });

    assert.equal(matrix.length, 4);
    const mTrang = matrix.find((v) => v.size === 'M' && v.color === 'Trắng');
    assert.equal(mTrang.id, 'VAR-100001');
    assert.equal(mTrang.sku, 'AO-M-TRANG-OLD');
    assert.equal(mTrang.barcode, '893000000001');
    assert.equal(mTrang.price, 199000);
    assert.equal(mTrang.stock, 14);

    const mDen = matrix.find((v) => v.size === 'M' && v.color === 'Đen');
    assert.match(mDen.id, /^VAR-\d{6}$/);
    assert.equal(mDen.price, 180000);
    assert.equal(mDen.cost, 85000);
    assert.equal(mDen.stock, 0);

    // Inactive variant L / Đen preserves active: false and is excluded from sumVariantStocks
    const lDen = matrix.find((v) => v.size === 'L' && v.color === 'Đen');
    assert.equal(lDen.active, false);
    assert.equal(sumVariantStocks(matrix), 14);

    const afterDeduct = deductVariantStock(matrix, 'VAR-100001', 4);
    assert.equal(afterDeduct.find((v) => v.id === 'VAR-100001').stock, 10);
    assert.equal(sumVariantStocks(afterDeduct), 10);

    // Clamp at 0
    const clamped = deductVariantStock(afterDeduct, 'M / Trắng', 99);
    assert.equal(clamped.find((v) => v.id === 'VAR-100001').stock, 0);

    const restored = restoreVariantStock(afterDeduct, 'VAR-100001', 3);
    assert.equal(restored.find((v) => v.id === 'VAR-100001').stock, 13);
  });

  it('XIII.2d — demoData.js seeds realistic FEFO lots on expiry industries and Size x Color variants on fashion/textile with synced stock & isDemo: true', () => {
    for (const expiryInd of ['pharmacy', 'grocery', 'beauty_cosmetics']) {
      const ds = getDemoDataset(expiryInd);
      const lotProducts = ds.products.filter((p) => Array.isArray(p.lots) && p.lots.length > 0);
      assert.ok(lotProducts.length >= 2, `${expiryInd} should seed multiple products with FEFO lots`);
      for (const prod of lotProducts) {
        assert.equal(prod.isDemo, true);
        assert.equal(prod.trackExpiry, true);
        for (const lot of prod.lots) {
          assert.match(String(lot.id || ''), /^LOT-\d{6}$/);
          assert.ok(normalizeExpiryIso(lot.expiryDate), `Invalid expiryDate on ${expiryInd} ${prod.id}`);
          assert.ok(Number(lot.qty) > 0);
        }
      }
    }

    for (const fashionInd of ['fashion', 'textile_garment']) {
      const ds = getDemoDataset(fashionInd);
      const varProducts = ds.products.filter((p) => Array.isArray(p.variants) && p.variants.length > 0);
      assert.ok(varProducts.length >= 2, `${fashionInd} should seed multiple products with Size x Color variants`);
      for (const prod of varProducts) {
        assert.equal(prod.isDemo, true);
        assert.ok(prod.variants.some((v) => v.size && v.color), `${fashionInd} variant must include size & color`);
        assert.equal(
          prod.stock,
          sumVariantStocks(prod.variants),
          `${fashionInd} ${prod.id} parent stock must equal sumVariantStocks(variants)`
        );
      }
    }
  });

  it('XIII.2e — ReceiptModal buildEscPosText prints Size/Color & HSD on sales_receipt/label while keeping kitchen_ticket price-free', async () => {
    const { mod, cleanup } = await loadModuleWithStubs('components/ReceiptModal.jsx');
    try {
      const { buildEscPosText } = mod;
      const sampleOrder = {
        id: 'POS-991001',
        createdAt: '2026-12-30T10:15:00Z',
        items: [
          {
            id: 'PRD-880001',
            name: 'Áo Polo Cotton Cao Cấp',
            variantId: 'VAR-100001',
            variantName: 'M / Trắng',
            size: 'M',
            color: 'Trắng',
            sku: 'POLO-M-TRANG',
            price: 250000,
            qty: 1,
            lotAllocations: [{ lotId: 'LOT-1', lotCode: 'LO-01', expiryDate: '2027-08-15', qty: 1 }],
          },
        ],
        subtotal: 250000,
        discount: 0,
        surcharge: 0,
        total: 250000,
        paymentMethod: 'cash',
      };

      const salesText = buildEscPosText(sampleOrder, { shopName: 'Shop Thời Trang' }, 'Shop Thời Trang', 32, {
        docType: 'sales_receipt',
      });
      assert.match(salesText, /HOA DON THANH TOAN/);
      assert.match(salesText, /Áo Polo Cotton Cao Cấp/);
      assert.match(salesText, /M \/ Trắng/);
      assert.match(salesText, /250\.000d/);

      const labelText = buildEscPosText(sampleOrder, { shopName: 'Shop Thời Trang' }, 'Shop Thời Trang', 32, {
        docType: 'label',
      });
      assert.match(labelText, /Áo Polo Cotton Cao Cấp/);
      assert.match(labelText, /M \/ Trắng/);
      assert.match(labelText, /HSD: 15\/08\/2027/);

      const kitchenText = buildEscPosText(
        null,
        { shopName: 'Bếp Test' },
        'Bếp Test',
        32,
        {
          docType: 'kitchen_ticket',
          docData: {
            id: 'KTK-991001',
            tableName: 'Bàn 10',
            items: [
              { name: 'Trà Sữa Ô Long', variantName: 'Size L', optionSummary: 'Ít đá', qty: 2, note: 'Ít đường' },
            ],
          },
        }
      );
      assert.match(kitchenText, /PHIEU BEP \/ PHA CHE/);
      assert.doesNotMatch(kitchenText, /250\.000|Tong tien|Thanh tien|Don gia/i);
    } finally {
      cleanup();
    }
  });

  it('XIII.2f — posStore transactions atomically deduct/restore FEFO lots & Size/Color variants in one product update and persist item metadata', async () => {
    const wsId = 'ws_m4_tx';
    const user = { uid: 'owner_m4', displayName: 'Chủ Shop' };
    const prodId = 'PRD-880010';
    const stockInId = 'STK-880010';

    const fsMock = createMemoryFirestore({
      [`webapp_workspaces/${wsId}/products/${prodId}`]: {
        id: prodId,
        name: 'Sữa Tắm Thảo Mộc',
        price: 150000,
        cost: 80000,
        stock: 15,
        trackExpiry: true,
        isDemo: false,
        variants: [
          { id: 'VAR-01', name: 'M / Trắng', size: 'M', color: 'Trắng', stock: 10, active: true },
          { id: 'VAR-02', name: 'L / Đen', size: 'L', color: 'Đen', stock: 5, active: true },
        ],
        lots: [
          { id: 'LOT-01', lotCode: 'LO-EARLY', expiryDate: '2027-01-15', qty: 3, cost: 80000, stockInId: 'STK-001', active: true },
          { id: 'LOT-02', lotCode: 'LO-LATE', expiryDate: '2027-09-20', qty: 12, cost: 80000, stockInId: 'STK-002', active: true },
        ],
      },
      [`webapp_workspaces/${wsId}/stock_ins/${stockInId}`]: {
        id: stockInId,
        slipType: 'NHAP',
        productId: prodId,
        qty: 12,
        lotCode: 'LO-LATE',
        expiryDate: '2027-09-20',
        status: 'active',
        stockRestored: false,
      },
    });
    fsMock.throwOnDeleteDoc = true;

    const { mod, cleanup } = await loadModuleWithStubs('services/posStore.js', { firestoreCalls: fsMock });
    try {
      const {
        checkoutOrderTransaction,
        deleteOrderTransaction,
        updateOrderShippingStatus,
        cancelStockInTransaction,
      } = mod;

      let cbOutcome = null;
      const limits = { monthlyOrders: 1500, weeklyOrders: -1 };
      const returnedOrderId = await checkoutOrderTransaction({
        user,
        wsId,
        preferredOrderId: 'POS-880010',
        cartItems: [
          {
            id: prodId,
            name: 'Sữa Tắm Thảo Mộc',
            price: 150000,
            qty: 5,
            variantId: 'VAR-01',
            variantName: 'M / Trắng',
            size: 'M',
            color: 'Trắng',
          },
        ],
        totals: { subtotal: 750000, discount: 0, surcharge: 0, total: 750000 },
        paymentMethod: 'cash',
        limits,
        onResult: (res) => {
          cbOutcome = res;
        },
      });

      assert.equal(returnedOrderId, 'POS-880010');
      assert.equal(cbOutcome?.orderId, 'POS-880010');

      const prodUpdatesOnCheckout = fsMock.txUpdates.filter(
        (u) => u.path === `webapp_workspaces/${wsId}/products/${prodId}`
      );
      assert.equal(prodUpdatesOnCheckout.length, 1, 'checkoutOrderTransaction must perform exactly 1 tx.update on product doc');

      const prodAfterCheckout = fsMock.docs.get(`webapp_workspaces/${wsId}/products/${prodId}`);
      assert.equal(prodAfterCheckout.stock, 10);
      assert.equal(prodAfterCheckout.variants.find((v) => v.id === 'VAR-01').stock, 5);
      assert.equal(prodAfterCheckout.lots.find((l) => l.lotCode === 'LO-EARLY').qty, 0);
      assert.equal(prodAfterCheckout.lots.find((l) => l.lotCode === 'LO-LATE').qty, 10);

      const savedOrder = fsMock.docs.get(`webapp_workspaces/${wsId}/orders/POS-880010`);
      assert.equal(savedOrder.isDemo, false);
      assert.equal(savedOrder.items[0].variantId, 'VAR-01');
      assert.equal(savedOrder.items[0].variantName, 'M / Trắng');
      assert.equal(savedOrder.items[0].size, 'M');
      assert.equal(savedOrder.items[0].color, 'Trắng');
      assert.deepEqual(
        savedOrder.items[0].lotAllocations.map((a) => ({ code: a.lotCode, qty: a.qty })),
        [
          { code: 'LO-EARLY', qty: 3 },
          { code: 'LO-LATE', qty: 2 },
        ]
      );

      await updateOrderShippingStatus(wsId, savedOrder, 'cancelled');
      const prodAfterShipCancel = fsMock.docs.get(`webapp_workspaces/${wsId}/products/${prodId}`);
      assert.equal(prodAfterShipCancel.stock, 15);
      assert.equal(prodAfterShipCancel.variants.find((v) => v.id === 'VAR-01').stock, 10);
      assert.equal(prodAfterShipCancel.lots.find((l) => l.lotCode === 'LO-EARLY').qty, 3);
      assert.equal(prodAfterShipCancel.lots.find((l) => l.lotCode === 'LO-LATE').qty, 12);

      await checkoutOrderTransaction({
        user,
        wsId,
        preferredOrderId: 'POS-880011',
        cartItems: [
          {
            id: prodId,
            name: 'Sữa Tắm Thảo Mộc',
            price: 150000,
            qty: 2,
            variantId: 'VAR-02',
            variantName: 'L / Đen',
            size: 'L',
            color: 'Đen',
          },
        ],
        totals: { subtotal: 300000, discount: 0, surcharge: 0, total: 300000 },
        paymentMethod: 'cash',
        limits,
      });
      const order2 = fsMock.docs.get(`webapp_workspaces/${wsId}/orders/POS-880011`);
      await deleteOrderTransaction({ wsId, order: order2 });
      const order2AfterDel = fsMock.docs.get(`webapp_workspaces/${wsId}/orders/POS-880011`);
      assert.equal(order2AfterDel.status, 'cancelled');
      assert.ok(order2AfterDel.deletedAt);
      const prodAfterOrderDel = fsMock.docs.get(`webapp_workspaces/${wsId}/products/${prodId}`);
      assert.equal(prodAfterOrderDel.stock, 15);
      assert.equal(prodAfterOrderDel.variants.find((v) => v.id === 'VAR-02').stock, 5);
      assert.equal(prodAfterOrderDel.lots.find((l) => l.lotCode === 'LO-EARLY').qty, 3);

      await cancelStockInTransaction({
        user,
        wsId,
        record: { id: stockInId, productId: prodId, slipType: 'NHAP', qty: 12, lotCode: 'LO-LATE', expiryDate: '2027-09-20' },
      });
      const prodAfterStockCancel = fsMock.docs.get(`webapp_workspaces/${wsId}/products/${prodId}`);
      assert.equal(prodAfterStockCancel.stock, 3);
      assert.equal(prodAfterStockCancel.lots.find((l) => l.lotCode === 'LO-LATE').qty, 0);
      const slipAfterCancel = fsMock.docs.get(`webapp_workspaces/${wsId}/stock_ins/${stockInId}`);
      assert.equal(slipAfterCancel.status, 'cancelled');
      assert.ok(slipAfterCancel.deletedAt);
    } finally {
      cleanup();
    }
  });
});
