import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
import { resolveIndustryPreset } from './industryPresets.js';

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
        contents: 'export const db = null; export const auth = null; export const googleProvider = {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'px-jsx' }, () => ({
        contents: 'const noop = () => {}; export const doc = noop; export const onSnapshot = () => noop;',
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
    assert.match(indexHtml, /fdlTrialToLoginBtn/);
    assert.match(indexHtml, /function openLoginModal\(\)[\s\S]*?localStorage\.removeItem\('fdl_launch_ctx'\)[\s\S]*?\/?\?view=login[\s\S]*?mountWebApp\(\{\s*appId:\s*'pos',\s*initialTab:\s*'pos'\s*\}\)/);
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
