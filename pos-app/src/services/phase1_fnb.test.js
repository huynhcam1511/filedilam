import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import {
  resolveFnbServiceBadge,
  getNextDailyPagerNumber,
  computeEffectiveProductAvailability,
  computeChannelAdjustedPrice,
  computeFoodAppCommission,
  buildShiftEditorialBreakdown,
} from './fnbHelpers.js';
import { computeStockDeductions } from './quota.js';
import {
  getDemoDataset,
  getExtraDemoCollections,
} from './demoData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');

function createMemoryLocalStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(String(k), String(v));
    },
    removeItem: (k) => {
      store.delete(String(k));
    },
    clear: () => store.clear(),
  };
}

async function loadStubbedService(relPath, docsState = new Map()) {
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

  globalThis.__fdlPhase1FnbStoreHooks = {
    getDoc: async (ref) => {
      const val = docsState.get(ref.path);
      return { exists: () => val !== undefined, id: ref.id, data: () => val };
    },
    setDoc: async (ref, data, opts) => applyWrite(ref.path, data, Boolean(opts?.merge)),
    deleteDoc: async (ref) => {
      docsState.delete(ref.path);
    },
    getDocs: async (q) => {
      const colPath = q?.col?.path || q?.path || '';
      const constraints = Array.isArray(q?.constraints) ? q.constraints : [];
      const matches = [];
      for (const [p, val] of docsState.entries()) {
        if (!colPath || !p.startsWith(`${colPath}/`)) continue;
        const rel = p.slice(colPath.length + 1);
        if (rel.includes('/')) continue;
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
    name: 'phase1-fnb-posstore-stub',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-fb', namespace: 'pfnb1' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-fs', namespace: 'pfnb1' }));
      build.onLoad({ filter: /^stub-fb$/, namespace: 'pfnb1' }, () => ({
        contents: 'export const db = { __mem: true }; export const auth = null;',
        loader: 'js',
      }));
      build.onLoad({ filter: /^stub-fs$/, namespace: 'pfnb1' }, () => ({
        contents: `
          const h = () => globalThis.__fdlPhase1FnbStoreHooks;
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

  const entry = path.join(POS_APP_ROOT, relPath);
  const built = await esbuildBuild({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}_${Math.random()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPhase1FnbStoreHooks;
    },
  };
}

async function loadStubbedPosStore(docsState = new Map()) {
  return loadStubbedService('src/services/posStore.js', docsState);
}

async function loadStubbedModule(relPathFromSrc) {
  globalThis.__fdlPhase1FnbCompHooks = { React, LucideAll };
  const stubPlugin = {
    name: 'phase1-fnb-comp-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'pfnb1c' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'pfnb1c' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'pfnb1c' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'pfnb1c' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'pfnb1c' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'pfnb1c' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'pfnb1c' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'pfnb1c' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys
          .map((k) =>
            k === 'useState'
              ? 'export const useState = (...args) => R.useState(...args);'
              : `export const ${k} = R.${k};`
          )
          .join('\n');
        return {
          contents: `const R = globalThis.__fdlPhase1FnbCompHooks.React; export default R;\n${reexports}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^lucide-stub$/, namespace: 'pfnb1c' }, () => {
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
      build.onLoad({ filter: /^firebase-stub$/, namespace: 'pfnb1c' }, () => ({
        contents: `
          export const db = { __mem: true };
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'pfnb1c' }, () => ({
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
      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'pfnb1c' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {}, sheet_to_json: () => [] }; export const read = () => ({ SheetNames: [], Sheets: {} }); export const writeFile = () => {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^echarts-stub$/, namespace: 'pfnb1c' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} }; export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });',
        loader: 'js',
      }));
      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'pfnb1c' }, () => ({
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
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}_${Math.random()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPhase1FnbCompHooks;
    },
  };
}

describe('PHASE 1 F&B Helpers (SPEC §4.1)', () => {
  it('resolveFnbServiceBadge distinguishes all 4 F&B service origins', () => {
    const cases = [
      {
        ticket: { channel: 'QR Tự gọi', tableName: 'Bàn 04' },
        expectedType: 'qr_menu',
        expectedLabel: 'QR Tự gọi (Bàn 04)',
      },
      {
        ticket: { source: 'qr_menu', tableName: 'QR Bàn 02' },
        expectedType: 'qr_menu',
        expectedLabel: 'QR Tự gọi',
      },
      {
        ticket: { channel: 'GrabFood', tableName: 'GrabFood #GF-12' },
        expectedType: 'delivery_app',
        expectedLabel: 'GrabFood',
      },
      {
        ticket: { channel: 'ShopeeFood' },
        expectedType: 'delivery_app',
        expectedLabel: 'ShopeeFood',
      },
      {
        ticket: { channel: 'Xanh SM' },
        expectedType: 'delivery_app',
        expectedLabel: 'Xanh SM',
      },
      {
        ticket: { channel: 'Mang về', tableName: 'Mang về (#3)' },
        expectedType: 'takeaway',
        expectedLabel: 'Mang về (#03)',
      },
      {
        ticket: { channel: 'Tại quầy', pagerNumber: '7', items: [{ name: 'Trà đào' }] },
        expectedType: 'takeaway',
        expectedLabel: 'Mang về (#07)',
      },
      {
        ticket: { channel: 'Tại bàn', tableName: 'Bàn 08' },
        expectedType: 'dine_in',
        expectedLabel: 'Tại bàn (Bàn 08)',
      },
    ];

    for (const c of cases) {
      const badge = resolveFnbServiceBadge(c.ticket);
      assert.equal(badge.type, c.expectedType);
      assert.equal(badge.label, c.expectedLabel);
      assert.ok(badge.tone);
    }
  });

  it('getNextDailyPagerNumber increments daily (#01, #02...) and resets on new day', () => {
    const todayIso = '2027-01-02';
    assert.equal(getNextDailyPagerNumber([], [], todayIso), '01');

    const orders = [
      { id: 'POS-1', date: '2027-01-01', pagerNumber: '19', active: true },
      { id: 'POS-2', date: todayIso, pagerNumber: '02', active: true },
      { id: 'POS-3', date: todayIso, pagerNumber: '09', status: 'cancelled' },
    ];
    const tickets = [
      { id: 'KTK-100001', createdAtMs: new Date('2027-01-02T08:15:00').getTime(), tableName: 'Mang về (#04)', active: true },
      { id: 'KTK-100002', createdAtMs: new Date('2027-01-02T09:00:00').getTime(), items: [{ pagerNumber: '05' }], active: true },
    ];
    assert.equal(getNextDailyPagerNumber(orders, tickets, todayIso), '06');
    assert.equal(getNextDailyPagerNumber(orders, tickets, '2027-01-03'), '01');
  });

  it('computeEffectiveProductAvailability handles day rollover reset, dailyCap auto-lock & off_online', () => {
    const today = '2027-01-02';

    const cappedToday = computeEffectiveProductAvailability(
      { dailyCap: 40, dailySoldCount: 40, dailySoldDate: today, availabilityStatus: 'available' },
      today
    );
    assert.equal(cappedToday.availabilityStatus, 'out_of_stock');
    assert.equal(cappedToday.isOutOfStock, true);
    assert.equal(cappedToday.isCapReached, true);
    assert.equal(cappedToday.remainingCap, 0);

    const rolledOver = computeEffectiveProductAvailability(
      { dailyCap: 40, dailySoldCount: 40, dailySoldDate: '2027-01-01', availabilityStatus: 'available' },
      today
    );
    assert.equal(rolledOver.availabilityStatus, 'available');
    assert.equal(rolledOver.dailySoldCount, 0);
    assert.equal(rolledOver.isCapReached, false);
    assert.equal(rolledOver.remainingCap, 40);

    const offOnline = computeEffectiveProductAvailability(
      { dailyCap: 40, dailySoldCount: 5, dailySoldDate: today, availabilityStatus: 'off_online' },
      today
    );
    assert.equal(offOnline.availabilityStatus, 'off_online');
    assert.equal(offOnline.isOffOnline, true);
    assert.equal(offOnline.isOutOfStock, false);
    assert.equal(offOnline.remainingCap, 35);
  });

  it('computeChannelAdjustedPrice & computeFoodAppCommission resolve custom prices, +25% markup & net revenue', () => {
    assert.equal(computeChannelAdjustedPrice(35000, null, 'PRD-1'), 35000);
    assert.equal(
      computeChannelAdjustedPrice(35000, { prices: { 'PRD-1': 44000 }, adjustPercent: 25 }, 'PRD-1'),
      44000
    );
    assert.equal(
      computeChannelAdjustedPrice(35000, { items: [{ productId: 'PRD-2', price: 45000 }], adjustPercent: 25 }, 'PRD-2'),
      45000
    );
    assert.equal(
      computeChannelAdjustedPrice(32000, { adjustPercent: 25 }, 'PRD-3'),
      40000
    );

    const comm = computeFoodAppCommission(100000, 25);
    assert.deepEqual(comm, {
      gross: 100000,
      commissionPct: 25,
      platformFee: 25000,
      netRevenue: 75000,
    });
  });

  it('buildShiftEditorialBreakdown computes 5 KPIs, 4 tabs, 3 breakdowns & anti-leakage audit alerts', () => {
    const shift = {
      id: 'SHF-100001',
      date: '2027-01-02',
      openedAtStr: '2027-01-02 07:00',
      closedAtStr: '2027-01-02 15:00',
      status: 'closed',
      openingCash: 500000,
      closingCash: 585000,
    };
    const products = [
      { id: 'PRD-1', name: 'Cà phê Sữa Đá', category: 'Cà phê' },
      { id: 'PRD-2', name: 'Trà Đào Cam Sả', category: 'Trà trái cây' },
    ];
    const orders = [
      {
        id: 'POS-270102001',
        shiftId: 'SHF-100001',
        date: '2027-01-02',
        paymentMethod: 'cash',
        subtotal: 58000,
        discount: 0,
        total: 58000,
        paidAmount: 58000,
        items: [{ id: 'PRD-1', name: 'Cà phê Sữa Đá', qty: 2, price: 29000 }],
      },
      {
        id: 'POS-270102002',
        shiftId: 'SHF-100001',
        date: '2027-01-02',
        channel: 'GrabFood',
        paymentMethod: 'vietqr',
        subtotal: 100000,
        discount: 0,
        total: 100000,
        netRevenue: 75000,
        items: [{ id: 'PRD-2', name: 'Trà Đào Cam Sả', qty: 2, price: 50000 }],
      },
      {
        id: 'POS-270102003',
        shiftId: 'SHF-100001',
        date: '2027-01-02',
        paymentMethod: 'split',
        splitCashAmount: 60000,
        splitQrAmount: 40000,
        subtotal: 150000,
        discount: 50000,
        total: 100000,
        items: [{ id: 'PRD-2', name: 'Trà Đào Cam Sả', qty: 3, price: 50000 }],
      },
      {
        id: 'POS-270102004',
        shiftId: 'SHF-100001',
        date: '2027-01-02',
        paymentMethod: 'debt',
        status: 'unpaid',
        debtAmount: 45000,
        paidAmount: 0,
        subtotal: 45000,
        discount: 0,
        total: 45000,
        customerName: 'Anh Nam',
        items: [{ id: 'PRD-1', name: 'Cà phê Sữa Đá', qty: 1, price: 45000 }],
      },
      {
        id: 'POS-270102005',
        shiftId: 'SHF-100001',
        date: '2027-01-02',
        status: 'cancelled',
        total: 35000,
        note: 'Khách đổi ý',
        items: [{ id: 'PRD-2', name: 'Trà Đào Cam Sả', qty: 1, price: 35000 }],
      },
      {
        id: 'POS-999999',
        shiftId: 'SHF-OTHER',
        date: '2027-01-02',
        paymentMethod: 'cash',
        total: 999000,
        items: [{ id: 'PRD-1', name: 'Cà phê Sữa Đá', qty: 10, price: 99900 }],
      },
    ];
    const cashbook = [
      { id: 'TXN-1', shiftId: 'SHF-100001', type: 'out', amount: 30000, title: 'Mua đá viên' },
    ];
    const auditLogs = [
      {
        id: 'LOG-1',
        shiftId: 'SHF-100001',
        action: 'DELETE_AFTER_BAR',
        summary: 'Xóa 1 Trà Đào sau khi báo Bar',
        actorName: 'Thu ngân A',
        timeStr: '09:15',
      },
      {
        id: 'LOG-2',
        shiftId: 'SHF-100001',
        action: 'OPEN_CASH_DRAWER',
        summary: 'Đổi tiền lẻ',
        actorName: 'Thu ngân A',
        timeStr: '10:20',
      },
      {
        id: 'LOG-100001',
        ts: '2027-01-02T03:00:00.000Z',
        timeStr: '02/01/2027 10:00:00',
        action: 'DELETE_AFTER_BAR',
        module: 'POS',
        summary: 'Xóa ly sau khi báo Bar (recordAuditLog shape)',
        meta: { shiftId: 'SHF-100001' },
      },
    ];

    const res = buildShiftEditorialBreakdown(shift, { orders, cashbook, products, auditLogs });

    // 5 KPI metrics
    assert.equal(res.kpis.totalRevenue, 303000);
    assert.equal(res.kpis.cashCollected, 118000); // 58k + 60k split cash
    assert.equal(res.kpis.bankAndAppCollected, 115000); // 75k GrabFood net + 40k split QR
    assert.equal(res.kpis.cashOut, 30000);
    assert.equal(res.kpis.expectedCash, 588000); // 500k + 118k - 30k
    assert.equal(res.kpis.cashDiff, -3000); // 585k - 588k

    // 4 tabs
    assert.equal(res.ordersInShift.length, 4);
    assert.equal(res.cashbookInShift.length, 1);
    assert.equal(res.debtsInShift.length, 1);
    assert.equal(res.debtsInShift[0].amount, 45000);

    // Alerts include DELETE_AFTER_BAR (including real recordAuditLog meta.shiftId + ts shape), OPEN_CASH_DRAWER, ORDER_CANCELLED, HIGH_DISCOUNT, UNPAID_ORDER
    const alertTypes = new Set(res.auditAlertsInShift.map((a) => a.type));
    assert.ok(alertTypes.has('DELETE_AFTER_BAR'));
    assert.ok(alertTypes.has('OPEN_CASH_DRAWER'));
    assert.ok(alertTypes.has('ORDER_CANCELLED'));
    assert.ok(alertTypes.has('HIGH_DISCOUNT'));
    assert.ok(alertTypes.has('UNPAID_ORDER'));
    assert.ok(
      res.auditAlertsInShift.some((a) => a.id === 'LOG-100001' && a.type === 'DELETE_AFTER_BAR'),
      'Expected auditAlertsInShift to capture real recordAuditLog shape with meta.shiftId & ts'
    );

    // 3 breakdown tables
    assert.equal(res.byCategory.length, 2);
    assert.equal(res.byPaymentMethod.length, 4);
    assert.equal(res.topProducts[0].id, 'PRD-2');
  });
});

describe('PHASE 1 Multi-Level BOM & Firestore Transactions (SPEC §4.2–§4.3 & §4.5)', () => {
  it('computeStockDeductions applies Size L/XL multipliers, unit conversionFactor (kg->g, Lít->ml) & Topping BOM', () => {
    const productDocsMap = {
      'PRD-100001': {
        id: 'PRD-100001',
        sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 },
        recipe: [
          { materialId: 'MAT-COFFEE', qty: 25, bomUnit: 'g', conversionFactor: 1000 },
          { materialId: 'SEM-TEA', qty: 200, bomUnit: 'ml', conversionFactor: 1000 },
          { materialId: 'MAT-CUP', qty: 1, bomUnit: 'Cái', conversionFactor: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } },
        ],
        toppingBomMap: {
          top_boba: { materialId: 'SEM-BOBA', bomQty: 40, bomUnit: 'g', conversionFactor: 1000 },
        },
      },
      'PRD-PLAIN': {
        id: 'PRD-PLAIN',
        recipe: [{ materialId: 'MAT-SUGAR', qty: 10, conversionFactor: 1000 }],
      },
    };

    const deductions = computeStockDeductions(
      [
        {
          id: 'PRD-100001',
          qty: 2,
          fnbModifiers: {
            size: 'L',
            toppings: [
              { id: 'top_boba', name: 'Trân châu đen', qty: 2 },
              { id: 'top_cheese', name: 'Kem cheese', qty: 1, materialId: 'SEM-CHEESE', bomQty: 50, conversionFactor: 1000 },
            ],
          },
        },
        {
          id: 'PRD-100001',
          qty: 1,
          fnbModifiers: { size: 'XL' },
        },
        {
          id: 'PRD-PLAIN',
          qty: 3,
        },
        {
          id: 'PRD-100001',
          qty: 1,
          isSessionRedeem: true,
        },
      ],
      productDocsMap
    );

    // Coffee: 2 * (0.025 * 1.3) + 1 * (0.025 * 1.5) = 0.065 + 0.0375 = 0.1025 kg
    assert.ok(Math.abs(deductions['MAT-COFFEE'] - 0.1025) < 1e-9);
    // Tea: 2 * (0.2 * 1.3) + 1 * (0.2 * 1.5) = 0.52 + 0.3 = 0.82 Lít
    assert.ok(Math.abs(deductions['SEM-TEA'] - 0.82) < 1e-9);
    // Cup: sizeMultipliers L=1, XL=1 -> 2 + 1 = 3
    assert.equal(deductions['MAT-CUP'], 3);
    // Boba topping: 40/1000 * 2 toppings * 2 cups = 0.16 kg
    assert.ok(Math.abs(deductions['SEM-BOBA'] - 0.16) < 1e-9);
    // Cheese topping: 50/1000 * 1 * 2 = 0.10
    assert.ok(Math.abs(deductions['SEM-CHEESE'] - 0.1) < 1e-9);
    // Non-F&B plain item stays 1x -> 3 * 0.01 = 0.03
    assert.ok(Math.abs(deductions['MAT-SUGAR'] - 0.03) < 1e-9);
  });

  it('checkoutOrderTransaction & deleteOrderTransaction deduct/reverse multi-level BOM, preserve F&B fields & auto-lock dailyCap', async () => {
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = createMemoryLocalStorage();

    const wsId = 'ws-fnb-1';
    const todayIso = new Date().toISOString().slice(0, 10);
    const docsState = new Map([
      [`webapp_usage/u1_pos_${todayIso.slice(0, 7)}`, { ordersCount: 0, weeklyOrdersCount: 0, proActionsCount: 0 }],
      [`webapp_workspaces/${wsId}`, { industryId: 'retail_fnb' }],
      [
        `webapp_workspaces/${wsId}/products/PRD-100001`,
        {
          id: 'PRD-100001',
          name: 'Trà Đào Cam Sả',
          price: 35000,
          stock: 30,
          dailyCap: 10,
          dailySoldCount: 9,
          dailySoldDate: '2020-01-01', // stale date -> resets to 0 on todayIso before adding 10 -> hits cap 10
          availabilityStatus: 'available',
          sizeBomMultipliers: { M: 1, L: 1.3, XL: 1.5 },
          recipe: [
            { materialId: 'SEM-100001', qty: 250, bomUnit: 'ml', conversionFactor: 1000 },
            { materialId: 'MAT-CUP', qty: 1, sizeMultipliers: { M: 1, L: 1, XL: 1 } },
          ],
          toppingBomMap: {
            top_boba: { materialId: 'SEM-BOBA', bomQty: 40, conversionFactor: 1000 },
          },
        },
      ],
      [`webapp_workspaces/${wsId}/products/SEM-100001`, { id: 'SEM-100001', stock: 10 }],
      [`webapp_workspaces/${wsId}/products/MAT-CUP`, { id: 'MAT-CUP', stock: 100 }],
      [`webapp_workspaces/${wsId}/products/SEM-BOBA`, { id: 'SEM-BOBA', stock: 5 }],
    ]);

    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const orderId = await mod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Cashier 1' },
        wsId,
        cartItems: [
          {
            id: 'PRD-100001',
            name: 'Trà Đào Cam Sả',
            price: 44000,
            qty: 10,
            addedAtStr: '09:30',
            roundNumber: 2,
            fnbModifiers: {
              size: 'L',
              sizeDelta: 6000,
              sugar: '70%',
              ice: 'Ít đá',
              toppings: [{ id: 'top_boba', name: 'Trân châu đen', qty: 1, price: 8000 }],
              note: 'Ít sả',
            },
          },
        ],
        totals: { subtotal: 440000, discount: 0, surcharge: 0, total: 440000 },
        paymentMethod: 'vietqr',
        limits: { monthlyOrders: 5000, weeklyOrders: -1 },
        channel: 'GrabFood',
        serviceMode: 'takeaway',
        pagerNumber: '08',
        platformOrderId: 'GF-8899',
        platformCommissionPct: 25,
        netRevenue: 330000,
        priceBookId: 'PRB-910002',
        priceBookName: 'GrabFood (+25% bù sàn)',
      });

      const savedOrder = docsState.get(`webapp_workspaces/${wsId}/orders/${orderId}`);
      assert.ok(savedOrder);
      assert.equal(savedOrder.pagerNumber, '08');
      assert.equal(savedOrder.platformOrderId, 'GF-8899');
      assert.equal(savedOrder.platformCommissionPct, 25);
      assert.equal(savedOrder.netRevenue, 330000);
      assert.equal(savedOrder.items[0].addedAtStr, '09:30');
      assert.equal(savedOrder.items[0].roundNumber, 2);
      assert.deepEqual(savedOrder.items[0].fnbModifiers.toppings[0], {
        id: 'top_boba',
        name: 'Trân châu đen',
        qty: 1,
        price: 8000,
      });

      // BOM deductions: SEM-100001 = 10 - (0.25 * 1.3 * 10) = 6.75; MAT-CUP = 90; SEM-BOBA = 5 - 0.4 = 4.6
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/SEM-100001`).stock, 6.75);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/MAT-CUP`).stock, 90);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/SEM-BOBA`).stock, 4.6);

      // dailyCap auto-lock: stale 2020-01-01 reset -> 10 >= 10 -> locked
      const prodAfter = docsState.get(`webapp_workspaces/${wsId}/products/PRD-100001`);
      assert.equal(prodAfter.dailySoldCount, 10);
      assert.equal(prodAfter.dailySoldDate, todayIso);
      assert.equal(prodAfter.isOutOfStock, true);
      assert.equal(prodAfter.availabilityStatus, 'out_of_stock');

      // Reverse order and verify full multi-level BOM stock restoration
      await mod.deleteOrderTransaction({ wsId, order: savedOrder, isDemoMode: false });
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/SEM-100001`).stock, 10);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/MAT-CUP`).stock, 100);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/SEM-BOBA`).stock, 5);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/orders/${orderId}`).status, 'cancelled');
    } finally {
      cleanup();
      globalThis.localStorage = prevStorage;
    }
  });

  it('saveProductionOrderTransaction applies yieldConversionFactor & createLossAdjustmentTransaction records eod_waste', async () => {
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = createMemoryLocalStorage();

    const wsId = 'ws-fnb-2';
    const docsState = new Map([
      [`webapp_workspaces/${wsId}/products/SEM-TEA`, { id: 'SEM-TEA', name: 'Trà nền ủ sẵn', stock: 2 }],
      [`webapp_workspaces/${wsId}/products/MAT-TEA`, { id: 'MAT-TEA', name: 'Trà lá', stock: 8, cost: 165000 }],
    ]);

    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const mfgRes = await mod.saveProductionOrderTransaction({
        user: { uid: 'u1', displayName: 'Barista 1' },
        wsId,
        order: {
          productId: 'SEM-TEA',
          productName: 'Trà nền ủ sẵn',
          unit: 'Nồi',
          outputUnit: 'Lít',
          qty: 1,
          yieldConversionFactor: 10,
          status: 'completed',
          materials: [{ materialId: 'MAT-TEA', materialName: 'Trà lá', qtyNeeded: 0.8, unitCost: 165000 }],
          laborCost: 50000,
          overheadCost: 20000,
        },
        isDemoMode: false,
      });

      assert.match(mfgRes.order.id, /^MFG-\d{6}$/);
      assert.equal(mfgRes.order.producedStockQty, 10);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/SEM-TEA`).stock, 12);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/MAT-TEA`).stock, 7.2);

      const adjRes = await mod.createLossAdjustmentTransaction({
        user: { uid: 'u1', displayName: 'Barista 1' },
        wsId,
        adjustment: {
          entryType: 'eod_waste',
          productId: 'SEM-TEA',
          productName: 'Trà nền ủ sẵn',
          qty: 1.5,
          unitCost: 20000,
          reason: 'Hủy mẻ trà nền dư cuối ngày',
        },
        isDemoMode: false,
      });

      assert.match(adjRes.adjustment.id, /^ADJ-\d{6}$/);
      assert.equal(adjRes.adjustment.entryType, 'eod_waste');
      assert.equal(adjRes.adjustment.costImpact, 30000);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/products/SEM-TEA`).stock, 10.5);
    } finally {
      cleanup();
      globalThis.localStorage = prevStorage;
    }
  });
});

describe('PHASE 1 Kitchen Tickets Schema Sanitization (SPEC §4.4 & firestore.rules)', () => {
  it('sanitizeKitchenTicketPayload & buildKitchenTicketPayload strip unallowlisted fields & prices', async () => {
    const { mod, cleanup } = await loadStubbedService('src/services/kitchenTickets.js');
    try {
      const {
        ALLOWED_KITCHEN_TICKET_FIELDS,
        sanitizeKitchenTicketPayload,
        buildKitchenTicketPayload,
      } = mod;
      const allowedSet = new Set(ALLOWED_KITCHEN_TICKET_FIELDS);

      const sanitized = sanitizeKitchenTicketPayload({
        id: 'KTK-123456',
        status: 'pending',
        channel: 'QR Tự gọi',
        source: 'qr_menu',
        _stationSplits: ['bar'],
        _visibleItems: [{ name: 'A' }],
        total: 50000,
        items: [
          { cartKey: 'k1', id: 'PRD-1', name: 'Trà đào', qty: 1, price: 35000, total: 35000, discount: 5000 },
        ],
      });
      for (const key of Object.keys(sanitized)) {
        assert.ok(allowedSet.has(key), `Unexpected top-level key ${key}`);
      }
      assert.equal('source' in sanitized, false);
      assert.equal('_stationSplits' in sanitized, false);
      assert.equal('_visibleItems' in sanitized, false);
      assert.equal('total' in sanitized, false);
      assert.equal('price' in sanitized.items[0], false);
      assert.equal('discount' in sanitized.items[0], false);

      const built = buildKitchenTicketPayload({
        invoice: {
          id: 'INV-1',
          source: 'qr_menu',
          pagerNumber: '03',
          roundNumber: 2,
          cart: [
            {
              cartKey: 'c1',
              id: 'PRD-1',
              name: 'Trà Sữa Trân Châu',
              qty: 2,
              price: 39000,
              addedAtStr: '10:59',
              fnbModifiers: {
                size: 'L',
                sugar: '70%',
                ice: 'Ít đá',
                toppings: [{ id: 'top_boba', name: 'Trân châu đen', qty: 2 }],
              },
            },
          ],
        },
        channel: 'Mang về',
        pagerNumber: '03',
        cashierName: 'Thu ngân Lan',
      });

      for (const key of Object.keys(built)) {
        assert.ok(allowedSet.has(key), `Unexpected built key ${key}`);
      }
      assert.equal(built.tableName, 'Mang về (#03)');
      assert.equal(built.items[0].variantName, 'Size L');
      assert.equal(built.items[0].optionSummary, 'Đường 70% • Ít đá • Trân châu đen x2');
      assert.equal(built.items[0].addedAtStr, '10:59');
      assert.equal(built.items[0].roundNumber, 2);
      assert.equal(built.items[0].pagerNumber, '03');
      assert.equal('price' in built.items[0], false);
    } finally {
      cleanup();
    }
  });
});

describe('PHASE 1 retail_fnb Demo Dataset (SPEC §6)', () => {
  it('seeds multi-level BOM, dailyCap, PRB-, PKG-, MFG-, ADJ-, BOK- tableName, freeDrinkPoints & strict isDemo: true', () => {
    const dataset = getDemoDataset('retail_fnb');
    const extras = getExtraDemoCollections('retail_fnb');

    // Multi-level BOM & dailyCap
    const multiBomDrink = dataset.products.find(
      (p) =>
        p.sizeBomMultipliers &&
        Array.isArray(p.recipe) &&
        p.recipe.some((r) => Number(r.conversionFactor) === 1000) &&
        p.toppingBomMap
    );
    assert.ok(multiBomDrink, 'Expected retail_fnb drink with sizeBomMultipliers, conversionFactor 1000, and toppingBomMap');
    assert.ok(dataset.products.some((p) => Number(p.dailyCap) > 0), 'Expected dailyCap on retail_fnb drinks');

    // Channel PriceBooks
    const prbIds = extras.priceBooks.map((pb) => pb.id);
    assert.ok(prbIds.every((id) => /^PRB-/.test(id)));
    assert.ok(extras.priceBooks.some((pb) => pb.channel === 'GrabFood' && Number(pb.adjustPercent) === 25));

    // Prepaid 10-cup product + customer PKG-
    const prepaidProd = dataset.products.find((p) => /Thẻ trả trước 10 ly/i.test(p.name));
    assert.ok(prepaidProd && prepaidProd.sessionCount === 10);
    const pkgCustomer = extras.partners.find((p) => Array.isArray(p.sessionPackages) && p.sessionPackages.length > 0);
    assert.ok(pkgCustomer && /^PKG-/.test(pkgCustomer.sessionPackages[0].id));

    // MFG- semi-finished batch & ADJ- eod_waste
    const mfg = extras.production_orders.find((m) => /^MFG-/.test(m.id) && Number(m.yieldConversionFactor) === 10);
    assert.ok(mfg, 'Expected MFG- semi-finished batch with yieldConversionFactor 10');
    const adj = extras.loss_adjustments.find((a) => /^ADJ-/.test(a.id) && a.entryType === 'eod_waste');
    assert.ok(adj, 'Expected ADJ- record with entryType eod_waste');

    // BOK- with tableName & loyalty freeDrinkPoints
    assert.ok(extras.bookings.every((b) => /^BOK-/.test(b.id) && Boolean(b.tableName)));
    assert.equal(extras.loyaltyConfig.freeDrinkPoints, 100);
    assert.equal(extras.loyaltyConfig.isDemo, true);

    // Strictly isDemo: true across all seeded records
    const collectionsToCheck = [
      dataset.products,
      dataset.orders,
      dataset.cashbook,
      dataset.shifts,
      extras.bookings,
      extras.partners,
      extras.priceBooks,
      extras.production_orders,
      extras.loss_adjustments,
    ];
    for (const col of collectionsToCheck) {
      for (const rec of col) {
        assert.equal(rec.isDemo, true, `Expected isDemo: true on ${rec.id}`);
      }
    }
  });
});

describe('PHASE 1 Integrated M2/M3/M4 Contracts (SPEC §4.5–§4.7 & §6)', () => {
  it('ReceiptModal: buildCupStickerForReceipt & expandCupStickers parse optionSummary fallback, Ly 1/2, addedAtStr & #pagerNumber', async () => {
    const { mod, cleanup } = await loadStubbedModule('components/ReceiptModal.jsx');
    try {
      const { buildCupStickerForReceipt, expandCupStickers } = mod;

      // Single sticker from ticket item with optionSummary fallback (no fnbModifiers object)
      const fallbackSticker = buildCupStickerForReceipt(
        {
          name: 'Trà Sữa Trân Châu',
          variantName: 'Size L',
          optionSummary: 'Đường 70% • Ít đá • Trân châu đen x2',
          addedAtStr: '10:59',
          note: 'Ít sả',
          tableName: 'Mang về (#07)',
        },
        1,
        2,
        '09:00',
        '07'
      );
      assert.equal(fallbackSticker.title, 'Trà Sữa Trân Châu');
      assert.equal(fallbackSticker.size, 'L');
      assert.equal(fallbackSticker.sugar, '70%');
      assert.equal(fallbackSticker.ice, 'Ít đá');
      assert.equal(fallbackSticker.toppingsText, 'Trân châu đen x2');
      assert.equal(fallbackSticker.cupIndexLabel, 'Ly 1/2');
      assert.equal(fallbackSticker.timeStr, '10:59');
      assert.equal(fallbackSticker.pagerNumber, '07');

      // Expand multi-cup order / ticket into individual cup stickers (skipping isSessionRedeem)
      const expanded = expandCupStickers({
        pagerNumber: '#08',
        tableName: 'Mang về (#08)',
        timeStr: '11:05',
        items: [
          {
            name: 'Trà Đào Cam Sả',
            qty: 2,
            addedAtStr: '11:06',
            optionSummary: 'Size XL • Đường 50% • Đá riêng • Thạch dừa',
          },
          {
            name: 'Đổi thẻ 10 ly',
            qty: 1,
            isSessionRedeem: true,
          },
        ],
      });
      assert.equal(expanded.length, 2);
      assert.equal(expanded[0].cupIndexLabel, 'Ly 1/2');
      assert.equal(expanded[1].cupIndexLabel, 'Ly 2/2');
      assert.equal(expanded[0].size, 'XL');
      assert.equal(expanded[0].sugar, '50%');
      assert.equal(expanded[0].ice, 'Đá riêng');
      assert.equal(expanded[0].toppingsText, 'Thạch dừa');
      assert.equal(expanded[0].timeStr, '11:06');
      assert.equal(expanded[0].pagerNumber, '08');

      // Also verify cup_sticker SSR markup surfaces #pagerNumber and Ly 1/2
      const ReceiptModal = mod.default;
      const html = renderToStaticMarkup(
        React.createElement(ReceiptModal, {
          open: true,
          onClose: () => {},
          docType: 'cup_sticker',
          paperSize: '35x25',
          docData: {
            id: 'POS-270102008',
            pagerNumber: '08',
            tableName: 'Mang về (#08)',
            timeStr: '11:06',
            items: [
              {
                name: 'Trà Đào Cam Sả',
                qty: 2,
                addedAtStr: '11:06',
                optionSummary: 'Size L • Đường 70% • Ít đá • Trân châu đen',
              },
            ],
          },
        })
      );
      assert.match(html, /Ly 1\/2/);
      assert.match(html, /#08/);
      assert.match(html, /11:06/);
    } finally {
      cleanup();
    }
  });

  it('modules/fnb/ SSR renders FnbPosBarPanel, BookingPickerButton, ShiftDetailEditorialDrawer & FnbBatchWastePanel cleanly', async () => {
    // 1. FnbPosBarPanel (consolidated VII.3 Step 1 bar) & BookingPickerButton (Step 2)
    {
      const { mod, cleanup } = await loadStubbedModule('modules/fnb/FnbPosBarPanel.jsx');
      try {
        const { FnbPosBarPanel, BookingPickerButton } = mod;
        const barProps = {
          showKitchenBar: true,
          showSplitMerge: true,
          canPrintCupStickers: true,
          onSendBarRound: () => {},
          onPrintCupStickers: () => {},
          onOpenCashDrawer: () => {},
          onOpenSplitMerge: () => {},
          onOpenSplitBill: () => {},
          onToggleRedeemFreeDrink: () => {},
          onRedeemPrepaidCup: () => {},
          canSendBar: true,
          roundCount: 2,
          loyaltyConfig: { enabled: true, freeDrinkPoints: 100, freeDrinkMaxValue: 45000 },
          availablePoints: 150,
          prepaidPackages: [{ id: 'PKG-910001', remainingSessions: 8, status: 'active' }],
        };
        const htmlClosed = renderToStaticMarkup(React.createElement(FnbPosBarPanel, barProps));
        assert.match(htmlClosed, /Báo Bếp \/ Bar/);
        assert.match(htmlClosed, />Thao tác</);
        assert.doesNotMatch(htmlClosed, /GrabFood/);

        const origUseState = React.useState;
        let stateCall = 0;
        React.useState = (init) => {
          stateCall += 1;
          return stateCall === 1 ? [true, () => {}] : origUseState(init);
        };
        try {
          const htmlOpen = renderToStaticMarkup(React.createElement(FnbPosBarPanel, barProps));
          assert.match(htmlOpen, /Tách \/ Gộp bàn/);
          assert.match(htmlOpen, /In tem ly/);
          assert.match(htmlOpen, /Chia bill/);
          assert.match(htmlOpen, /Đổi ly 0đ/);
          assert.match(htmlOpen, /Dùng thẻ 10 ly \(0đ\)/);
          assert.match(htmlOpen, /Mở két/);

          // Also verify real PKG- shape without remainingSessions (totalSessions: 10, usedSessions: 2 -> 8 remaining)
          stateCall = 0;
          const pkgFallbackHtml = renderToStaticMarkup(
            React.createElement(FnbPosBarPanel, {
              onRedeemPrepaidCup: () => {},
              prepaidPackages: [
                { id: 'PKG-100001', name: 'Thẻ 10 ly', totalSessions: 10, usedSessions: 2, status: 'active' },
              ],
            })
          );
          assert.match(pkgFallbackHtml, /Dùng thẻ 10 ly \(0đ\)[^<]*Còn[^<]*8/);
        } finally {
          React.useState = origUseState;
        }

        const bookingHtml = renderToStaticMarkup(
          React.createElement(BookingPickerButton, {
            bookings: [
              { id: 'BOK-910001', customerName: 'Chị Lan', tableName: 'Bàn 04', depositAmount: 200000, status: 'confirmed' },
            ],
          })
        );
        assert.match(bookingHtml, /Nhập mã Booking/);
      } finally {
        cleanup();
      }
    }

    // 2. ShiftDetailEditorialDrawer (default tab + alerts tab via auditLogs)
    {
      const { mod, cleanup } = await loadStubbedModule('modules/fnb/ShiftDetailEditorialDrawer.jsx');
      try {
        const ShiftDetailEditorialDrawer = mod.default;
        const baseProps = {
          open: true,
          onClose: () => {},
          shift: {
            id: 'SHF-100001',
            staffName: 'Thu ngân Mai',
            openedAtStr: '2027-01-02 07:00',
            closedAtStr: '2027-01-02 15:00',
            status: 'closed',
            openingCash: 500000,
            closingCash: 585000,
          },
          products: [
            { id: 'PRD-1', name: 'Cà phê Sữa Đá', category: 'Cà phê' },
            { id: 'PRD-2', name: 'Trà Đào Cam Sả', category: 'Trà trái cây' },
          ],
          orders: [
            {
              id: 'POS-270102001',
              shiftId: 'SHF-100001',
              date: '2027-01-02',
              paymentMethod: 'cash',
              total: 58000,
              paidAmount: 58000,
              items: [{ id: 'PRD-1', name: 'Cà phê Sữa Đá', qty: 2, price: 29000 }],
            },
            {
              id: 'POS-270102002',
              shiftId: 'SHF-100001',
              date: '2027-01-02',
              channel: 'GrabFood',
              paymentMethod: 'vietqr',
              total: 100000,
              netRevenue: 75000,
              items: [{ id: 'PRD-2', name: 'Trà Đào Cam Sả', qty: 2, price: 50000 }],
            },
          ],
          cashbook: [
            { id: 'TXN-1', shiftId: 'SHF-100001', type: 'out', amount: 30000, title: 'Mua đá viên' },
          ],
          auditLogs: [
            {
              id: 'LOG-1',
              shiftId: 'SHF-100001',
              action: 'DELETE_AFTER_BAR',
              summary: 'Xóa 1 Trà Đào sau báo Bar',
              actorName: 'Thu ngân Mai',
              timeStr: '09:15',
            },
            {
              id: 'LOG-2',
              shiftId: 'SHF-100001',
              action: 'OPEN_CASH_DRAWER',
              summary: 'Đổi tiền lẻ',
              actorName: 'Thu ngân Mai',
              timeStr: '10:20',
            },
          ],
        };

        const html = renderToStaticMarkup(React.createElement(ShiftDetailEditorialDrawer, baseProps));
        // 5 KPIs
        assert.match(html, /Doanh thu ca/);
        assert.match(html, /Thực thu tiền mặt/);
        assert.match(html, /Chuyển khoản \/ App/);
        assert.match(html, /Chi trong ca/);
        assert.match(html, /Chênh lệch két/);
        // 4 Tabs
        assert.match(html, /Đơn trong ca/);
        assert.match(html, /Thu – Chi/);
        assert.match(html, /Công nợ/);
        assert.match(html, /Cần kiểm tra/);
        assert.match(html, /\(2\)/); // 2 audit alerts count on Cần kiểm tra tab
        // 3 Breakdowns
        assert.match(html, /Nhóm món/);
        assert.match(html, /Phương thức/);
        assert.match(html, /Top món/);

        // Force initial activeTab='alerts' by inspecting component source + mocked useState
        const origUseState = React.useState;
        React.useState = (init) => (init === 'orders' ? ['alerts', () => {}] : origUseState(init));
        try {
          const alertsHtml = renderToStaticMarkup(React.createElement(ShiftDetailEditorialDrawer, baseProps));
          assert.match(alertsHtml, /Xóa món sau khi đã báo Bar/);
          assert.match(alertsHtml, /Mở két ngoài giao dịch/);
        } finally {
          React.useState = origUseState;
        }
      } finally {
        cleanup();
      }
    }

    // 3. FnbBatchWastePanel
    {
      const { mod, cleanup } = await loadStubbedModule('modules/fnb/FnbBatchWastePanel.jsx');
      try {
        const FnbBatchWastePanel = mod.default;
        const props = {
          products: [
            { id: 'SEM-100001', name: 'Trà sữa nền ủ sẵn', unit: 'ml', stock: 5000, cost: 20, isSemiFinished: true },
            { id: 'MAT-100001', name: 'Trà lá', unit: 'kg', stock: 8, cost: 165000, isMaterial: true },
          ],
          productionOrders: [
            { id: 'MFG-910001', productName: 'Trà sữa nền ủ sẵn', qty: 1, producedStockQty: 10000, outputUnit: 'ml', status: 'completed' },
          ],
          lossAdjustments: [
            { id: 'ADJ-910001', entryType: 'eod_waste', productName: 'Trà sữa nền ủ sẵn', qty: 1500, unit: 'ml', costImpact: 30000, reason: 'Hủy mẻ trà dư cuối ngày' },
          ],
        };
        const batchHtml = renderToStaticMarkup(React.createElement(FnbBatchWastePanel, props));
        assert.match(batchHtml, /Nấu mẻ Bán thành phẩm \(MFG-\)/);
        assert.match(batchHtml, /Hao hụt cuối ngày \(ADJ-\)/);
        assert.match(batchHtml, /Mẫu: 1 Nồi Trà sữa 10L/);
        assert.match(batchHtml, /Mẫu: 1 Mẻ Trân châu 2kg/);

        const origUseState = React.useState;
        React.useState = (init) => (init === 'batch' ? ['waste', () => {}] : origUseState(init));
        try {
          const wasteHtml = renderToStaticMarkup(React.createElement(FnbBatchWastePanel, props));
          assert.match(wasteHtml, /Hủy mẻ trà \/ trân châu dư cuối ngày/);
          assert.match(wasteHtml, /ADJ-910001/);
        } finally {
          React.useState = origUseState;
        }
      } finally {
        cleanup();
      }
    }
  });

  it('static/contract invariants hold across TableKdsQrModule.jsx, App.jsx, KitchenPage.jsx & PosPage.jsx', () => {
    const readSrc = (rel) => fs.readFileSync(path.join(POS_APP_ROOT, 'src', rel), 'utf8');

    // 1. TableKdsQrModule.jsx & App.jsx: ZERO source='qr_menu'/source:'qr_menu', TableKdsQrModule uses channel: 'QR Tự gọi'
    const tableModSrc = readSrc('modules/TableKdsQrModule.jsx');
    const appSrc = readSrc('App.jsx');
    for (const [name, src] of [
      ['TableKdsQrModule.jsx', tableModSrc],
      ['App.jsx', appSrc],
    ]) {
      assert.equal(
        /source\s*[:=]\s*['"]qr_menu['"]/.test(src),
        false,
        `${name} must NOT write source: 'qr_menu' to kitchen_tickets`
      );
    }
    assert.match(tableModSrc, /channel:\s*['"]QR Tự gọi['"]/, `TableKdsQrModule.jsx must use channel: 'QR Tự gọi'`);

    // 2. KitchenPage.jsx: strips _stationSplits alongside _visibleItems & uses resolveFnbServiceBadge
    const kitchenSrc = readSrc('pages/KitchenPage.jsx');
    assert.match(kitchenSrc, /_visibleItems:\s*_omit,\s*_stationSplits:\s*_omitSplits/);
    const stripMatches = kitchenSrc.match(/_stationSplits:\s*_omitSplits/g) || [];
    assert.ok(stripMatches.length >= 3, 'Expected _stationSplits stripped in all Firestore kitchen write paths');
    assert.match(kitchenSrc, /resolveFnbServiceBadge\(/);

    // 3. PosPage.jsx: placeholderLines.length === 4, ordered markers, openFnbModifier, mutual exclusion
    const posSrc = readSrc('pages/PosPage.jsx');
    const placeholderLines = posSrc.split('\n').filter((line) => line.includes('placeholder='));
    assert.equal(placeholderLines.length, 4, `Expected 4 placeholder= lines in PosPage.jsx, got ${placeholderLines.length}`);

    const idxStep1 = posSrc.indexOf('Step 1: Bottom Freeze Totals + Proceed CTA');
    const idxStep3 = posSrc.indexOf('Step 3: Back Bar');
    const idxDelivery = posSrc.indexOf("posMode === 'delivery'", idxStep3);
    assert.ok(idxStep1 > 0 && idxStep3 > idxStep1 && idxDelivery > idxStep3, 'PosPage ordered markers violated');

    assert.match(posSrc, /openFnbModifier:\s*true/);
    assert.match(posSrc, /opts\?\.openFnbModifier\s*===\s*true/);
    assert.match(
      posSrc,
      /const handleToggleRedeemFreeDrink[\s\S]*redeemFreeDrink:\s*nextFree[\s\S]*\.\.\.\(nextFree\s*\?\s*\{\s*redeemPoints:\s*false\s*\}\s*:\s*\{\}\)/
    );
    assert.match(posSrc, /redeemFreeDrink:\s*false/);
  });
});

describe('PHASE 1 Gate 2 Orthogonal Regression Probes', () => {
  it('BUG-1: dailyCap auto-lock on Day 1 must automatically reset on Day 2 (next ISO date)', async () => {
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = createMemoryLocalStorage();

    const wsId = 'ws-fnb-cap-rollover';
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const tomorrow = new Date(now.getTime() + 86400000);
    const tomorrowIso = tomorrow.toISOString().slice(0, 10);

    const docsState = new Map([
      [`webapp_usage/u1_pos_${todayIso.slice(0, 7)}`, { ordersCount: 0, weeklyOrdersCount: 0, proActionsCount: 0 }],
      [`webapp_workspaces/${wsId}`, { industryId: 'retail_fnb' }],
      [
        `webapp_workspaces/${wsId}/products/PRD-CAP1`,
        {
          id: 'PRD-CAP1',
          name: 'Trà Ô Long Nhài',
          price: 38000,
          stock: 50,
          dailyCap: 5,
          dailySoldCount: 4,
          dailySoldDate: todayIso,
          availabilityStatus: 'available',
          isOutOfStock: false,
        },
      ],
    ]);

    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Thu ngân' },
        wsId,
        cartItems: [{ id: 'PRD-CAP1', name: 'Trà Ô Long Nhài', price: 38000, qty: 2 }],
        totals: { subtotal: 76000, discount: 0, surcharge: 0, total: 76000 },
        paymentMethod: 'cash',
        limits: { monthlyOrders: 5000, weeklyOrders: -1 },
      });

      const prodAfterDay1 = docsState.get(`webapp_workspaces/${wsId}/products/PRD-CAP1`);
      const avDay1 = computeEffectiveProductAvailability(prodAfterDay1, todayIso);
      assert.equal(avDay1.dailySoldCount, 6);
      assert.equal(avDay1.isCapReached, true);
      assert.equal(avDay1.isOutOfStock, true);
      assert.equal(avDay1.availabilityStatus, 'out_of_stock');

      // Day 2: daily cap should reset automatically so the drink is available again
      const avDay2 = computeEffectiveProductAvailability(prodAfterDay1, tomorrowIso);
      assert.equal(avDay2.dailySoldCount, 0);
      assert.equal(avDay2.isCapReached, false);
      assert.equal(avDay2.remainingCap, 5);
      assert.equal(avDay2.isOutOfStock, false);
      assert.equal(avDay2.availabilityStatus, 'available');
    } finally {
      cleanup();
      globalThis.localStorage = prevStorage;
    }
  });

  it('BUG-2: ReceiptModal expandCupStickers parses numeric createdAtMs and extracts #pagerNumber from tableName on ticket reprint', async () => {
    const { mod, cleanup } = await loadStubbedModule('components/ReceiptModal.jsx');
    try {
      const { expandCupStickers } = mod;
      const ticketFromOrderLog = {
        id: 'KTK-100001',
        tableName: 'Mang về (#08)',
        channel: 'Mang về',
        status: 'pending',
        createdAtMs: new Date(2027, 0, 2, 8, 15, 0).getTime(),
        items: [
          {
            cartKey: 'c1',
            id: 'PRD-1',
            name: 'Trà Đào Cam Sả',
            qty: 2,
            variantName: 'Size L',
            optionSummary: 'Đường 70% • Ít đá • Trân châu đen',
          },
        ],
      };

      const stickers = expandCupStickers(ticketFromOrderLog);
      assert.equal(stickers.length, 2);
      assert.equal(stickers[0].timeStr, '08:15');
      assert.equal(stickers[0].pagerNumber, '08');
      assert.equal(stickers[0].cupIndexLabel, 'Ly 1/2');
      assert.equal(stickers[1].cupIndexLabel, 'Ly 2/2');
    } finally {
      cleanup();
    }
  });

  it('BUG-3: Booking-to-Table preserves tableName in both PosPage (from BookingsPage) and TableKdsQrModule handleSeatParty (to App.jsx)', () => {
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    const bookingEffectMatch = posSrc.match(
      /const effectiveBookingPrefill = prefillBookingOrder \|\| pendingBookingOrder;[\s\S]*?setPosMode\(resolvedTableName && canUseTableMode \? 'table' : 'standard'\);/
    );
    assert.ok(bookingEffectMatch, 'Expected effectiveBookingPrefill hydration effect in PosPage.jsx');
    assert.match(
      bookingEffectMatch[0],
      /tableName/,
      'PosPage effectiveBookingPrefill patch must copy tableName from BookingsPage'
    );

    const tableModSrc = fs.readFileSync(
      path.join(POS_APP_ROOT, 'src/modules/TableKdsQrModule.jsx'),
      'utf8'
    );
    const seatPartyMatch = tableModSrc.match(/const handleSeatParty = async \(party\) => \{[\s\S]*?setSelectedTable\(null\);/);
    assert.ok(seatPartyMatch, 'Expected handleSeatParty in TableKdsQrModule.jsx');
    assert.match(
      seatPartyMatch[0],
      /onConvertBookingToTable\(\s*\{[\s\S]*?tableName\s*:/,
      'handleSeatParty must pass tableName on bkPayload to App.jsx onConvertBookingToTable'
    );
  });

  it('BUG-4: PosPage removes legacy Bảng giá kênh selector cleanly (VII.3)', () => {
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    assert.equal(posSrc.includes('Bảng giá kênh'), false, 'PosPage must remove Bảng giá kênh selector per VII.3');
    assert.equal(/const handleSelectPriceBook\s*=/.test(posSrc), false, 'PosPage must remove obsolete handleSelectPriceBook');
  });

  it('BUG-5: modules/fnb/ inputs use iPad/Mobile-safe font sizing (text-base lg:text-xs) to prevent iPadOS Safari zoom', () => {
    for (const rel of [
      'src/modules/fnb/FnbPosBarPanel.jsx',
      'src/modules/fnb/FnbBatchWastePanel.jsx',
    ]) {
      const src = fs.readFileSync(path.join(POS_APP_ROOT, rel), 'utf8');
      const inputMatches = [...src.matchAll(/<input\b[\s\S]*?\/>/g)];
      for (const m of inputMatches) {
        const tag = m[0];
        if (/type=["']checkbox["']/.test(tag)) continue;
        assert.match(
          tag,
          /text-base\s+lg:text-xs/,
          `${rel} input missing "text-base lg:text-xs": ${tag.replace(/\s+/g, ' ').slice(0, 120)}`
        );
      }
    }
  });
});
