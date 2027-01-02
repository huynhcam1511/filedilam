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
import * as XLSX from 'xlsx';

import {
  buildCarrierTrackingUrl,
  buildZaloOrderMessage,
  formatZaloPhone,
  parseEcommerceOrdersExcel,
} from './shippingExcel.js';
import { resolveIndustryPreset, INDUSTRY_CATEGORIES_L1 } from './industryPresets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

async function loadStubbedPosStore(docsState) {
  const stubPlugin = {
    name: 'stub-firebase-phaseX-test',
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
          export const getDoc = async (ref) => globalThis.__fdlPhaseXStoreHooks.getDoc(ref);
          export const setDoc = async (ref, data, opts) => globalThis.__fdlPhaseXStoreHooks.setDoc(ref, data, opts);
          export const getDocs = async (q) => globalThis.__fdlPhaseXStoreHooks.getDocs(q);
          export const addDoc = async () => ({ id: 'err-1' });
          export const deleteDoc = async () => {};
          export const increment = (n) => ({ __inc: n });
          export const limit = (n) => ({ __limit: n });
          export const onSnapshot = () => () => {};
          export const query = (col, ...constraints) => ({ col, constraints });
          export const where = (field, op, val) => ({ field, op, val });
          export const runTransaction = async (_db, fn) => globalThis.__fdlPhaseXStoreHooks.runTransaction(fn);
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

  globalThis.__fdlPhaseXStoreHooks = {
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
      delete globalThis.__fdlPhaseXStoreHooks;
    },
  };
}

async function loadStubbedComponent(relPathFromSrc) {
  globalThis.__fdlPhaseXCompHooks = { React };
  const stubPlugin = {
    name: 'stub-jsx-phaseX-test',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'px-jsx' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'px-jsx' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'px-jsx' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'px-jsx' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'px-jsx' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'px-jsx' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'px-jsx' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `const R = globalThis.__fdlPhaseXCompHooks.React; export default R;\n${reexports}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^firebase-stub$/, namespace: 'px-jsx' }, () => ({
        contents: `
          export const db = null;
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => {};
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'px-jsx' }, () => ({
        contents: `
          const noop = () => {};
          export const doc = noop;
          export const collection = noop;
          export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
          export const setDoc = async () => {};
          export const getDocs = async () => ({ empty: true, docs: [], forEach: noop });
          export const addDoc = async () => ({ id: 'stub' });
          export const deleteDoc = async () => {};
          export const onSnapshot = () => noop;
          export const query = (x) => x;
          export const where = () => ({});
          export const limit = () => ({});
          export const increment = (n) => n;
          export const serverTimestamp = () => ({});
          export const writeBatch = () => ({ set: noop, delete: noop, commit: async () => {} });
          export const runTransaction = async () => {};
          export const signInWithEmailAndPassword = async () => ({ user: null });
          export const createUserWithEmailAndPassword = async () => ({ user: null });
          export const updateProfile = async () => {};
          export const sendPasswordResetEmail = async () => {};
          export const verifyPasswordResetCode = async () => '';
          export const confirmPasswordReset = async () => {};
          export const signInWithPopup = async () => ({ user: null });
          export const signOut = async () => {};
          export const EmailAuthProvider = { credential: () => ({}) };
          export const reauthenticateWithCredential = async () => {};
          export const reauthenticateWithPopup = async () => {};
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^echarts-stub$/, namespace: 'px-jsx' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} };',
        loader: 'js',
      }));
      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'px-jsx' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {} }; export const writeFile = () => {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^lucide-stub$/, namespace: 'px-jsx' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const iconExports = iconKeys.map((k) => `export const ${k} = makeIcon('${k}');`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPhaseXCompHooks.React;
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
      delete globalThis.__fdlPhaseXCompHooks;
    },
  };
}

describe('Phase X & XI Black-Box Acceptance Suite', () => {
  it('X.1 — posStore payment gateway APIs, preferredOrderId collision safety, and firestore.rules lockdown', async () => {
    const docsState = new Map([
      ['webapp_workspaces/ws_x1/products/PRD-000001', { id: 'PRD-000001', name: 'Trà sữa', price: 35000, stock: 10 }],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    const origFetch = globalThis.fetch;
    const fetchCalls = [];
    globalThis.fetch = async (url, init = {}) => {
      fetchCalls.push({ url, method: init.method, headers: init.headers, body: init.body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, connected: true, provider: 'sepay' }),
      };
    };

    try {
      assert.equal(typeof mod.getPaymentGatewayConfig, 'function');
      assert.equal(typeof mod.savePaymentGatewayConfig, 'function');
      assert.equal(typeof mod.deletePaymentGatewayConfig, 'function');
      assert.equal(typeof mod.checkoutOrderTransaction, 'function');

      const mockUser = { uid: 'owner_1', getIdToken: async () => 'tok_abc' };
      await mod.getPaymentGatewayConfig(mockUser, 'ws_x1');
      await mod.savePaymentGatewayConfig(mockUser, 'ws_x1', { provider: 'sepay', enabled: true, apiKey: 'sk_live' });
      await mod.deletePaymentGatewayConfig(mockUser, 'ws_x1');

      assert.equal(fetchCalls.length, 3);
      assert.match(fetchCalls[0].url, /\/api\/payment-gateway\/config\?wsId=ws_x1$/);
      assert.equal(fetchCalls[0].method, 'GET');
      assert.equal(fetchCalls[0].headers.Authorization, 'Bearer tok_abc');
      assert.match(fetchCalls[1].url, /\/api\/payment-gateway\/config$/);
      assert.equal(fetchCalls[1].method, 'POST');
      assert.equal(JSON.parse(fetchCalls[1].body).wsId, 'ws_x1');
      assert.equal(fetchCalls[2].method, 'DELETE');
      await assert.rejects(() => mod.getPaymentGatewayConfig(mockUser, ''), /wsId/);

      const tx1 = await mod.checkoutOrderTransaction({
        user: mockUser,
        wsId: 'ws_x1',
        cartItems: [{ id: 'PRD-000001', name: 'Trà sữa', qty: 1, price: 35000, cost: 12000 }],
        totals: { subtotal: 35000, discount: 0, total: 35000, profit: 23000 },
        paymentMethod: 'vietqr',
        limits: { monthlyOrders: 1000, weeklyOrders: -1 },
        preferredOrderId: 'POS-778899',
        autoQrRef: 'FT998877',
        vietqrStatus: 'paid',
      });
      assert.equal(tx1, 'POS-778899');
      const savedOrder1 = docsState.get('webapp_workspaces/ws_x1/orders/POS-778899');
      assert.ok(savedOrder1);
      assert.equal(savedOrder1.qrBankRef, 'FT998877');
      assert.equal(savedOrder1.vietqrStatus, 'paid');

      // Collision guard: reusing POS-778899 must fall back to a fresh POS- ID instead of overwriting
      const tx2 = await mod.checkoutOrderTransaction({
        user: mockUser,
        wsId: 'ws_x1',
        cartItems: [{ id: 'PRD-000001', name: 'Trà sữa', qty: 1, price: 35000, cost: 12000 }],
        totals: { subtotal: 35000, discount: 0, total: 35000, profit: 23000 },
        paymentMethod: 'vietqr',
        limits: { monthlyOrders: 1000, weeklyOrders: -1 },
        preferredOrderId: 'POS-778899',
      });
      assert.notEqual(tx2, 'POS-778899');
      assert.match(tx2, /^POS-\d{6}$/);
      assert.equal(docsState.get('webapp_workspaces/ws_x1/orders/POS-778899').qrBankRef, 'FT998877');
    } finally {
      globalThis.fetch = origFetch;
      cleanup();
    }

    const rules = fs.readFileSync(path.join(REPO_ROOT, 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/payment_gateway_configs\/\{workspaceId\}\s*\{\s*allow read, write: if false;/);
    assert.match(rules, /match \/vietqr_webhook_dedup\/\{dedupId\}\s*\{\s*allow read, write: if false;/);
    assert.match(rules, /'vietqr_signals'/);
    assert.match(rules, /isValidVietqrSignalFields\(request\.resource\.data\)/);
    assert.match(rules, /\(!\('paymentGateway' in data\) \|\| \(/);
    assert.match(rules, /data\.paymentGateway\.webhookUrl\.size\(\) <= 400/);
  });

  it('X.2 & X.4 — XLSX round-trip import, Zalo formatting/tracking helpers, and OrdersPage wiring', () => {
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Order ID', 'Created Time', 'Seller SKU', 'Product Name', 'Quantity', 'Order Amount', 'Platform Fee', 'Settlement Amount', 'Order Status', 'Tracking ID', 'Shipping Provider', 'Recipient', 'Phone'],
      ['TT-880011', '30/12/2026', 'SKU-A', 'Áo polo', 2, 300000, 24000, 276000, 'Completed', 'VTP123456', 'Viettel Post', 'Anh Minh', '+84 938 134 576'],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet, 'Orders');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const readWb = XLSX.read(buf, { type: 'buffer' });
    const rawAoa = XLSX.utils.sheet_to_json(readWb.Sheets.Orders, { header: 1, defval: '' });

    const parsed = parseEcommerceOrdersExcel(rawAoa, {
      products: [{ id: 'PRD-000501', sku: 'SKU-A', name: 'Áo polo', price: 150000 }],
      existingOrders: [],
    });
    assert.equal(parsed.newOrders.length, 1);
    const ord = parsed.newOrders[0];
    assert.equal(ord.channel, 'TikTok Shop');
    assert.equal(ord.netRevenue, 276000);
    assert.equal(formatZaloPhone(ord.customerPhone), '0938134576');
    assert.equal(
      buildCarrierTrackingUrl(ord.carrier, ord.trackingCode),
      'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?id=VTP123456'
    );
    const msg = buildZaloOrderMessage({ ...ord, id: 'DH-880011' }, 'Shop Minh');
    assert.match(msg, /Shop Minh/);
    assert.match(msg, /DH-880011/);
    assert.match(msg, /VTP123456/);

    const ordersSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/OrdersPage.jsx'), 'utf8');
    assert.match(ordersSrc, /Nhập Excel sàn/);
    assert.match(ordersSrc, /parseEcommerceOrdersExcel\(/);
    assert.match(ordersSrc, /includeInPnl:\s*false/);
    assert.match(ordersSrc, /source:\s*'pos_order'/);
    assert.match(ordersSrc, /Gửi Zalo/);
    assert.match(ordersSrc, /https:\/\/zalo\.me\/\$\{phone\}/);
  });

  it('X.3 — ReceiptModal ESC/POS drawer kick raw binary bytes, InventoryPage barcode guard, PosPage scanner, ExtraPages setting', async () => {
    const { mod, cleanup } = await loadStubbedComponent('components/ReceiptModal.jsx');
    const origLs = globalThis.localStorage;
    globalThis.localStorage = createMemoryStorage();

    try {
      assert.deepEqual(mod.ESC_POS_CASH_DRAWER_KICK_BYTES, [0x1b, 0x70, 0x00, 0x19, 0xfa]);
      assert.equal(mod.ESC_POS_CASH_DRAWER_KICK, '\x1b\x70\x00\x19\xfa');

      const wsEnabled = { printConfig: { openCashDrawerOnCash: true } };
      const wsDisabled = { printConfig: { openCashDrawerOnCash: false } };

      const cases = [
        { name: 'cash + enabled + sales_receipt', order: { paymentMethod: 'cash' }, ws: wsEnabled, docType: 'sales_receipt', expected: true },
        { name: 'split with cash>0 + enabled + sales_receipt', order: { paymentMethod: 'split', splitCashAmount: 50000 }, ws: wsEnabled, docType: 'sales_receipt', expected: true },
        { name: 'split with cash=0 + enabled', order: { paymentMethod: 'split', splitCashAmount: 0 }, ws: wsEnabled, docType: 'sales_receipt', expected: false },
        { name: 'vietqr + enabled', order: { paymentMethod: 'vietqr' }, ws: wsEnabled, docType: 'sales_receipt', expected: false },
        { name: 'cash + disabled', order: { paymentMethod: 'cash' }, ws: wsDisabled, docType: 'sales_receipt', expected: false },
        { name: 'cash + enabled + provisional', order: { paymentMethod: 'cash' }, ws: wsEnabled, docType: 'provisional', expected: false },
        { name: 'cash + enabled + label', order: { paymentMethod: 'cash' }, ws: wsEnabled, docType: 'label', expected: false },
      ];
      for (const tc of cases) {
        assert.equal(mod.shouldKickCashDrawer(tc.order, tc.ws, tc.docType), tc.expected, tc.name);
      }

      globalThis.localStorage.setItem('fdl_pos_open_cash_drawer', '1');
      assert.equal(mod.shouldKickCashDrawer({ paymentMethod: 'cash' }, {}, 'sales_receipt'), true);
      assert.equal(mod.shouldKickCashDrawer({ paymentMethod: 'cash' }, wsDisabled, 'sales_receipt'), false);

      const withKick = mod.buildRawBtPayload('HOA DON\nTong: 50.000d', { kickDrawer: true });
      assert.ok(withKick.startsWith('rawbt:base64,'));
      const decodedWithKick = Array.from(Buffer.from(withKick.slice('rawbt:base64,'.length), 'base64'));
      assert.deepEqual(decodedWithKick.slice(-5), [0x1b, 0x70, 0x00, 0x19, 0xfa]);
      // Ensure 0xFA was NOT mangled into UTF-8 C3 BA
      assert.notDeepEqual(decodedWithKick.slice(-2), [0xc3, 0xba]);

      const withoutKick = mod.buildRawBtPayload('HOA DON\nTong: 50.000d', { kickDrawer: false });
      const decodedWithoutKick = Array.from(Buffer.from(withoutKick.slice('rawbt:base64,'.length), 'base64'));
      assert.notDeepEqual(decodedWithoutKick.slice(-5), [0x1b, 0x70, 0x00, 0x19, 0xfa]);
    } finally {
      globalThis.localStorage = origLs;
      cleanup();
    }

    const invSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/InventoryPage.jsx'), 'utf8');
    assert.match(invSrc, /'Mã vạch': p\.barcode \|\| ''/);
    const enterPreventCount = (invSrc.match(/if \(e\.key === 'Enter'\) e\.preventDefault\(\);/g) || []).length;
    assert.ok(enterPreventCount >= 2, 'Both Create and Edit barcode inputs must guard Enter');

    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    assert.match(posSrc, /window\.addEventListener\('keydown', onScannerKeyDown\)/);
    assert.match(posSrc, /now - lastTs <= 75/);
    assert.match(posSrc, /document\.querySelector\('\[role="dialog"\]'\)/);

    const extraSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/ExtraPages.jsx'), 'utf8');
    assert.match(extraSrc, /openCashDrawerOnCash/);
    assert.match(extraSrc, /Tự mở két tiền khi thu tiền mặt/);
    assert.match(extraSrc, /sec-pay-auto-vietqr/);
  });

  it('XI.1 & XI.2 — Unified LoginPage entrypoint, clean ?view=login redirects, and SidebarNav guest-only Về trang chủ', async () => {
    const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    assert.doesNotMatch(indexHtml, /fdlLoginModal/);
    assert.match(indexHtml, /topLoginBtn[\s\S]*doLogin\(\)/);
    assert.match(indexHtml, /id="fdlTrialGoogleBtn"/);
    assert.match(indexHtml, /function openLoginModal\(\)[\s\S]*?__FDL_OPEN_TRIAL__[\s\S]*?loginIntent:\s*true/);
    const notUserIdx = indexHtml.indexOf('if (!user)');
    const wantLoginIdx = indexHtml.indexOf('if (wantLogin)', notUserIdx);
    const urlIndustryIdx = indexHtml.indexOf('if (urlIndustry', notUserIdx);
    assert.ok(wantLoginIdx > notUserIdx && wantLoginIdx < urlIndustryIdx, 'wantLogin must be checked before urlIndustry');
    assert.match(indexHtml, /window\.__FDL_BACK_TO_HOME__\s*=[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)/);

    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    assert.match(appSrc, /const handleGuestToLogin = \(\) => \{[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)[\s\S]*?\?view=login/);
    assert.match(appSrc, /const handleBackToPortal = \(\) => \{[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)/);
    assert.match(appSrc, /const handleFullSignOut = async \(\) => \{[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)[\s\S]*?window\.location\.replace\([\s\S]*?\?view=login/);

    const { mod, cleanup } = await loadStubbedComponent('components/SidebarNav.jsx');
    try {
      const SidebarNav = mod.default;
      const preset = resolveIndustryPreset('retail_fnb');
      const guestHtml = renderToStaticMarkup(
        React.createElement(SidebarNav, {
          tab: 'dashboard',
          industryId: 'retail_fnb',
          preset,
          roleMode: 'owner',
          user: null,
        })
      );
      assert.match(guestHtml, /Về trang chủ/);

      const authedHtml = renderToStaticMarkup(
        React.createElement(SidebarNav, {
          tab: 'dashboard',
          industryId: 'retail_fnb',
          preset,
          roleMode: 'owner',
          user: { uid: 'u_1', email: 'shop@example.com' },
        })
      );
      assert.doesNotMatch(authedHtml, /Về trang chủ/);
    } finally {
      cleanup();
    }
  });

  it('PLAN_3012.md — marks X.1, X.2, X.3, X.4, XI.1, XI.2 as completed [x]', () => {
    const planMd = fs.readFileSync(path.join(REPO_ROOT, 'PLAN_3012.md'), 'utf8');
    for (const code of ['X.1', 'X.2', 'X.3', 'X.4', 'XI.1', 'XI.2']) {
      const escaped = code.replace('.', '\\.');
      assert.match(
        planMd,
        new RegExp(`- \\[x\\] \\*\\*${escaped}\\.`),
        `PLAN_3012.md must mark ${code} as [x]`
      );
    }
  });
});

function createIndexTrialDomHarness({ urlSearch = '', firebaseUser = null } = {}) {
  const elements = new Map();
  const docListeners = new Map();
  const winListeners = new Map();

  const makeClassList = (initial = []) => {
    const set = new Set(initial);
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) {
            set.delete(c);
            return false;
          }
          set.add(c);
          return true;
        }
        if (force) set.add(c);
        else set.delete(c);
        return Boolean(force);
      },
      contains: (c) => set.has(c),
    };
  };

  const makeEl = (id, tagName = 'div') => {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      id,
      tagName: tagName.toUpperCase(),
      style: {},
      dataset: {},
      value: '',
      type: 'text',
      checked: false,
      disabled: false,
      textContent: '',
      innerHTML: '',
      src: '',
      options: [],
      children: [],
      parentElement: null,
      scrollHeight: 0,
      clientHeight: 0,
      scrollTop: 0,
      width: 0,
      height: 0,
      getContext: () => ({
        clearRect: () => {},
        fillRect: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
      }),
      classList: makeClassList(),
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener: (ev, fn) => {
        if (!listeners.has(ev)) return;
        listeners.set(ev, listeners.get(ev).filter((f) => f !== fn));
      },
      dispatchEvent: (evObj) => {
        const list = listeners.get(evObj.type) || [];
        for (const fn of list) fn(evObj);
      },
      click: () => {
        const list = listeners.get('click') || [];
        for (const fn of list) {
          fn({ type: 'click', target: el, currentTarget: el, preventDefault: () => {} });
        }
      },
      focus: () => {},
      scrollIntoView: () => {},
      setSelectionRange: () => {},
      contains: () => false,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      closest: () => null,
      appendChild: (child) => {
        if (child && child.id && !elements.has(child.id)) elements.set(child.id, child);
        if (child && tagName === 'select') el.options.push(child);
        return child;
      },
      querySelector: () => makeEl(`${id}__child`, 'span'),
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    };
    return el;
  };

  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  const channelCards = [
    'Tại quầy',
    'Bán Online / Livestream / Sàn TMĐT',
    'Khách sỉ / Đại lý',
  ].map((ch, idx) => {
    const c = makeEl(`channelCard_${idx}`, 'button');
    c.setAttribute('data-channel', ch);
    if (idx === 0) c.classList.add('is-checked');
    return c;
  });
  const stepSegs = [1, 2, 3, 4].map((s) => {
    const el = makeEl(`stepSeg_${s}`, 'div');
    el.setAttribute('data-step-ind', String(s));
    return el;
  });

  const storageMap = new Map();
  const localStorageStub = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };

  const documentStub = {
    getElementById: (id) => getEl(id),
    createElement: (tag) => makeEl(`created_${tag}_${elements.size}`, tag),
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel === '#fdlTrialChannelList .fdl-channel-card') return channelCards;
      if (sel === '#fdlTrialModal .fdl-trial-step-seg') return stepSegs;
      return [];
    },
    addEventListener: (ev, fn) => {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    dispatchEvent: (evObj) => {
      const list = docListeners.get(evObj.type) || [];
      for (const fn of list) fn(evObj);
    },
    body: makeEl('body', 'body'),
    head: makeEl('head', 'head'),
    documentElement: makeEl('html', 'html'),
  };

  const catalogCode = fs.readFileSync(path.join(REPO_ROOT, 'shared-catalog.js'), 'utf8');
  const catalogCtx = { window: {} };
  vm.runInNewContext(catalogCode, catalogCtx, { filename: 'shared-catalog.js' });
  const sharedCatalog = JSON.parse(JSON.stringify(catalogCtx.window.FILEDILAM_SHARED_CATALOG));

  const replaceCalls = [];
  const windowStub = {
    FILEDILAM_SHARED_CATALOG: sharedCatalog,
    location: { search: urlSearch, hash: '', pathname: '/', assign: () => {}, replace: () => {} },
    history: {
      replaceState: (_state, _title, nextUrl) => {
        replaceCalls.push(nextUrl);
        const qIdx = String(nextUrl || '').indexOf('?');
        windowStub.location.search = qIdx >= 0 ? String(nextUrl).slice(qIdx) : '';
      },
    },
    innerHeight: 900,
    scrollY: 0,
    scrollTo: () => {},
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ overflowY: 'visible' }),
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    document: documentStub,
    localStorage: localStorageStub,
  };

  const authStub = {
    currentUser: firebaseUser,
    onAuthStateChanged: (cb) => cb(firebaseUser),
  };
  const firebaseStub = {
    apps: [{ name: '[DEFAULT]' }],
    auth: () => authStub,
    firestore: () => ({
      collection: () => ({
        doc: () => ({
          get: async () => ({ exists: false }),
        }),
      }),
    }),
  };

  const context = {
    window: windowStub,
    self: windowStub,
    document: documentStub,
    localStorage: localStorageStub,
    firebase: firebaseStub,
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    URL,
    URLSearchParams,
    Intl,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    Map,
    Set,
    Promise,
    Error,
    Number,
    String,
    Boolean,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    encodeURIComponent,
    decodeURIComponent,
  };

  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const scripts = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) scripts.push(m[1]);
  const mainScript = scripts.find((s) => s.includes('openTrialModal') && s.includes('mountWebApp'));
  assert.ok(mainScript, 'Main portal/wizard inline script must exist in index.html');
  vm.runInNewContext(mainScript, context, { filename: 'index.trial.inline.js' });

  return {
    window: windowStub,
    document: documentStub,
    localStorage: localStorageStub,
    replaceCalls,
    getEl,
    channelCards,
  };
}

describe('R1 & R2 Black-Box Acceptance Suite — Dùng thử miễn phí & Guest Registration Flow', () => {
  it('R1 — unifies Dùng thử miễn phí copy across index.html, storefront.js, LoginPage.jsx, and uses Mở xem in WhatsNewModal.jsx', async () => {
    const forbiddenTrialPhrases = [
      'Xem thử 0đ',
      'Bắt đầu miễn phí 0đ',
      'Dùng thử 0đ ngay',
      'Dùng thử miễn phí 0đ',
      'Khởi đầu miễn phí 0đ',
      '"Xem thử ngay"',
    ];

    const filesToCheck = [
      { rel: 'index.html', content: fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8') },
      { rel: 'storefront.js', content: fs.readFileSync(path.join(REPO_ROOT, 'storefront.js'), 'utf8') },
      {
        rel: 'pos-app/src/pages/LoginPage.jsx',
        content: fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/LoginPage.jsx'), 'utf8'),
      },
    ];

    for (const file of filesToCheck) {
      assert.ok(
        file.content.includes('Dùng thử miễn phí'),
        `${file.rel} must use unified copy "Dùng thử miễn phí"`
      );
      for (const bad of forbiddenTrialPhrases) {
        assert.equal(
          file.content.includes(bad),
          false,
          `${file.rel} must not contain legacy trial copy: ${bad}`
        );
      }
    }

    const whatsNewSrc = fs.readFileSync(
      path.join(POS_APP_ROOT, 'src/components/WhatsNewModal.jsx'),
      'utf8'
    );
    assert.ok(whatsNewSrc.includes('Mở xem'), 'WhatsNewModal.jsx must use "Mở xem"');
    assert.equal(whatsNewSrc.includes('Xem thử'), false, 'WhatsNewModal.jsx must not contain "Xem thử"');

    const { mod: loginMod, cleanup: cleanupLogin } = await loadStubbedComponent('pages/LoginPage.jsx');
    try {
      const loginHtml = renderToStaticMarkup(
        React.createElement(loginMod.default, { onEnterGuestTrial: () => {} })
      );
      assert.ok(loginHtml.includes('Dùng thử miễn phí'));
      assert.equal(loginHtml.includes('Xem thử 0đ'), false);
    } finally {
      cleanupLogin();
    }

    const { mod: wnMod, cleanup: cleanupWn } = await loadStubbedComponent('components/WhatsNewModal.jsx');
    try {
      const wnHtml = renderToStaticMarkup(
        React.createElement(wnMod.default, {
          open: true,
          version: 'v1.2.3',
          releaseInfo: {
            items: [{ id: 'it1', title: 'Bán hàng nhanh', targetTab: 'pos' }],
          },
          onAcknowledge: () => {},
          onTryFeature: () => {},
        })
      );
      assert.ok(wnHtml.includes('Mở xem'));
      assert.equal(wnHtml.includes('Xem thử'), false);
    } finally {
      cleanupWn();
    }
  });

  it('R2.1 & R2.2 — App.jsx wires handleGuestToTrial -> onOpenTrial; TopNavBar & PosPage render Đăng ký and Về trang chủ in !user mode', async () => {
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    assert.match(
      appSrc,
      /const handleGuestToTrial = \(\) => \{[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)[\s\S]*?localStorage\.removeItem\('fdl_needs_onboarding'\)[\s\S]*?window\.__FDL_OPEN_TRIAL__\(targetInd,\s*targetLabel\)/
    );
    assert.match(appSrc, /\/\?openTrial=1&industry=/);
    assert.match(appSrc, /<TopNavBar[\s\S]*?onOpenTrial=\{handleGuestToTrial\}/);
    assert.match(appSrc, /<PosPage[\s\S]*?onOpenTrial=\{handleGuestToTrial\}/);
    assert.match(
      appSrc,
      /const handleBackToPortal = \(\) => \{[\s\S]*?if \(!user\) \{[\s\S]*?localStorage\.removeItem\('fdl_needs_onboarding'\)[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)/
    );

    const topNavSrc = fs.readFileSync(
      path.join(POS_APP_ROOT, 'src/components/TopNavBar.jsx'),
      'utf8'
    );
    assert.match(topNavSrc, /onOpenTrial \? onOpenTrial\(\) : onSignInGoogle\?\.\(\)/);
    assert.match(topNavSrc, /localStorage\.removeItem\('fdl_launch_ctx'\)/);
    assert.match(topNavSrc, /localStorage\.removeItem\('fdl_needs_onboarding'\)/);

    const posPageSrc = fs.readFileSync(
      path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'),
      'utf8'
    );
    assert.match(posPageSrc, /onOpenTrial \? onOpenTrial\(\) : onSignInGoogle\?\.\(\)/);
    assert.match(posPageSrc, /localStorage\.removeItem\('fdl_launch_ctx'\)/);
    assert.match(posPageSrc, /localStorage\.removeItem\('fdl_needs_onboarding'\)/);

    const origLs = globalThis.localStorage;
    globalThis.localStorage = createMemoryStorage();
    const { mod: topNavMod, cleanup: cleanupTopNav } = await loadStubbedComponent('components/TopNavBar.jsx');
    const { mod: posMod, cleanup: cleanupPos } = await loadStubbedComponent('pages/PosPage.jsx');
    try {
      const preset = resolveIndustryPreset('retail_fnb');

      const topGuestHtml = renderToStaticMarkup(
        React.createElement(topNavMod.default, {
          user: null,
          preset,
          industryId: 'retail_fnb',
          tab: 'dashboard',
          onOpenTrial: () => {},
          onBackToPortal: () => {},
        })
      );
      assert.ok(topGuestHtml.includes('>Đăng ký<'), 'TopNavBar guest mode must render Đăng ký');
      assert.ok(topGuestHtml.includes('Về trang chủ'), 'TopNavBar guest mode must render Về trang chủ');
      assert.equal(topGuestHtml.includes('>Đăng nhập<'), false, 'TopNavBar guest mode must not show Đăng nhập CTA');

      const topAuthedHtml = renderToStaticMarkup(
        React.createElement(topNavMod.default, {
          user: { uid: 'owner_1', email: 'owner@example.com' },
          preset,
          industryId: 'retail_fnb',
          tab: 'dashboard',
          onOpenTrial: () => {},
        })
      );
      assert.equal(topAuthedHtml.includes('>Đăng ký<'), false, 'TopNavBar authed mode must not render guest Đăng ký');
      assert.equal(topAuthedHtml.includes('Về trang chủ'), false, 'TopNavBar authed mode must not render guest Về trang chủ');

      const posGuestHtml = renderToStaticMarkup(
        React.createElement(posMod.default, {
          user: null,
          preset,
          products: [],
          orders: [],
          partners: [],
          shifts: [],
          workspace: { shopName: 'Quán Test' },
          shopBrand: { shopName: 'Quán Test' },
          onOpenTrial: () => {},
          onBackToPortal: () => {},
        })
      );
      assert.ok(posGuestHtml.includes('>Đăng ký<'), 'PosPage guest mode must render Đăng ký');
      assert.ok(
        posGuestHtml.includes('aria-label="Về trang chủ"') &&
          posGuestHtml.includes('data-icon="ArrowLeft"') &&
          posGuestHtml.includes('<span class="hidden sm:inline">Về trang chủ</span>'),
        'PosPage guest mode must render mobile-accessible Về trang chủ button with ArrowLeft'
      );
      assert.equal(posGuestHtml.includes('>Đăng nhập<'), false, 'PosPage guest mode must not show Đăng nhập CTA');

      const posAuthedHtml = renderToStaticMarkup(
        React.createElement(posMod.default, {
          user: { uid: 'owner_1', email: 'owner@example.com' },
          preset,
          products: [],
          orders: [],
          partners: [],
          shifts: [],
          workspace: { shopName: 'Quán Test' },
          shopBrand: { shopName: 'Quán Test' },
        })
      );
      assert.equal(posAuthedHtml.includes('>Đăng ký<'), false, 'PosPage authed mode must not render guest Đăng ký');
      assert.equal(posAuthedHtml.includes('Về trang chủ'), false, 'PosPage authed mode must not render guest Về trang chủ');
    } finally {
      globalThis.localStorage = origLs;
      cleanupTopNav();
      cleanupPos();
    }
  });

  it('R2.3 — index.html handles ?openTrial=1, supports all 29 L1 industries + custom label, cleans ?industry= on finishAndMount, and closes #fdlTrialModal on __FDL_BACK_TO_HOME__', async () => {
    const flushPromises = () => new Promise((r) => setImmediate(r));

    // 1. ?openTrial=1&industry=garage&industryLabel=... normalizes landing shell & opens #fdlTrialModal
    const hOpen = createIndexTrialDomHarness({
      urlSearch: '?openTrial=1&industry=garage&industryLabel=Gara%20Tu%E1%BA%A5n%20Anh',
    });
    const modal = hOpen.getEl('fdlTrialModal');
    assert.equal(modal.classList.contains('is-open'), true, '?openTrial=1 must open #fdlTrialModal');
    assert.equal(hOpen.window.__FDL_TRIAL_WIZARD_ACTIVE__, true);
    assert.equal(hOpen.getEl('portalShell').style.display, 'block');
    assert.equal(hOpen.getEl('root').style.display, 'none');
    assert.equal(hOpen.getEl('guestSection').style.display, 'block');
    assert.equal(hOpen.getEl('portalSection').style.display, 'none');
    assert.equal(hOpen.getEl('topLoginBtn').style.display, 'inline-flex');
    assert.equal(hOpen.getEl('topRegisterBtn').style.display, 'inline-flex');
    assert.equal(hOpen.getEl('topUserBox').style.display, 'none');
    assert.ok(hOpen.replaceCalls.includes('/?industry=garage'), 'Must strip openTrial & industryLabel from URL');

    // Step 3 -> Step 4 summary preserves custom label & non-guest finishAndMount strips ?industry=
    hOpen.getEl('fdlTrialShopInput').value = 'Gara Tuấn Anh';
    hOpen.getEl('fdlStep3FinishBtn').click();
    await flushPromises();
    assert.match(hOpen.getEl('fdlSummaryIndustry').textContent, /Gara Tuấn Anh/);
    assert.equal(hOpen.getEl('fdlSummaryIndustry').textContent.startsWith('garage ('), false);

    hOpen.getEl('fdlFinishDashboardBtn').click();
    assert.equal(hOpen.replaceCalls[hOpen.replaceCalls.length - 1], '/');
    assert.equal(hOpen.getEl('root').style.display, 'block');

    // 2. All 29 L1 industries (plus legacy Step-2 keys) resolve to human-readable labels in INDUSTRY_LABELS
    assert.equal(INDUSTRY_CATEGORIES_L1.length, 29);
    const hAll = createIndexTrialDomHarness({ urlSearch: '' });
    for (const key of [...INDUSTRY_CATEGORIES_L1.map((c) => c.id), 'coffee_tea', 'ecom']) {
      hAll.window.__FDL_OPEN_TRIAL__(key, '');
      hAll.getEl('fdlTrialShopInput').value = `Shop ${key}`;
      hAll.getEl('fdlStep3FinishBtn').click();
      await flushPromises();
      const sumText = hAll.getEl('fdlSummaryIndustry').textContent;
      assert.equal(
        sumText.startsWith(`${key} (`) || sumText === key,
        false,
        `Industry "${key}" must map to human-readable label in INDUSTRY_LABELS, got "${sumText}"`
      );
    }

    // 3. Selecting a ready industry via Step-2 2-level picker overrides previous custom label; guest finishAndMount keeps ?industry=
    const hGuest = createIndexTrialDomHarness({ urlSearch: '' });
    hGuest.window.__FDL_OPEN_TRIAL__('custom', 'Ngành Tự Nhập');
    hGuest.getEl('fdlTrialTermsChk').checked = true;
    hGuest.getEl('fdlTrialGuestBtn').click();
    const l1Sel = hGuest.getEl('fdlTrialL1Select');
    l1Sel.value = 'retail_general';
    l1Sel.dispatchEvent({ type: 'change', target: l1Sel });
    hGuest.getEl('fdlTrialShopInput').value = 'Shop Hàng Trend';
    hGuest.getEl('fdlStep3FinishBtn').click();
    await flushPromises();
    assert.match(hGuest.getEl('fdlSummaryIndustry').textContent, /Shop bán lẻ tổng hợp/);
    assert.equal(hGuest.getEl('fdlSummaryIndustry').textContent.includes('Ngành Tự Nhập'), false);
    hGuest.getEl('fdlFinishPosBtn').click();
    assert.equal(hGuest.replaceCalls[hGuest.replaceCalls.length - 1], '/?industry=retail_general&mode=pos');

    // 4. __FDL_BACK_TO_HOME__() closes #fdlTrialModal and clears guest trial persistence
    hGuest.localStorage.setItem('fdl_launch_ctx', '{"industry":"fashion"}');
    hGuest.localStorage.setItem('fdl_needs_onboarding', '1');
    hGuest.getEl('fdlTrialModal').classList.add('is-open');
    hGuest.window.__FDL_TRIAL_WIZARD_ACTIVE__ = true;
    hGuest.window.__FDL_BACK_TO_HOME__();
    assert.equal(hGuest.getEl('fdlTrialModal').classList.contains('is-open'), false);
    assert.equal(hGuest.window.__FDL_TRIAL_WIZARD_ACTIVE__, false);
    assert.equal(hGuest.localStorage.getItem('fdl_launch_ctx'), null);
    assert.equal(hGuest.localStorage.getItem('fdl_needs_onboarding'), null);
    assert.equal(hGuest.replaceCalls[hGuest.replaceCalls.length - 1], '/');
  });
});
