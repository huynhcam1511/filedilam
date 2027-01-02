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
  PLAN_LIMITS,
  parseItemDate,
} from './quota.js';
import {
  INDUSTRY_CATEGORIES_L1,
  resolveIndustryPosFeatures,
  resolveIndustryPreset,
} from './industryPresets.js';
import {
  getDemoDataset,
  getExtraDemoCollections,
} from './demoData.js';
import { isDemoRecordId } from './setupProgress.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function readPosFile(relPath) {
  return fs.readFileSync(path.join(POS_APP_ROOT, 'src', relPath), 'utf8');
}

function loadSharedCatalog() {
  const code = readRepoFile('shared-catalog.js');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx, { filename: 'shared-catalog.js' });
  return JSON.parse(JSON.stringify(ctx.window.FILEDILAM_SHARED_CATALOG));
}

async function loadStubbedModule(relPathFromSrc, { stateOverrides = null, useStateHook = null } = {}) {
  globalThis.__fdlPhase7Hooks = {
    React,
    LucideAll,
    stateOverrides,
    useStateHook,
  };

  const stubPlugin = {
    name: 'phase7-acceptance-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p7' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p7' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p7' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p7' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p7' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p7' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'p7' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'p7' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'useState'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPhase7Hooks.React;
            export default R;
            ${reexports}
            export function useState(init) {
              const h = globalThis.__fdlPhase7Hooks;
              if (typeof h?.useStateHook === 'function') {
                return h.useStateHook(init, R.useState);
              }
              const overrides = h?.stateOverrides;
              if (overrides && Object.prototype.hasOwnProperty.call(overrides, init)) {
                return R.useState(overrides[init]);
              }
              return R.useState(init);
            }
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p7' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'icons'
        );
        const lines = iconKeys.map(
          (k) => `export const ${k} = (props) => React.createElement('span', { 'data-icon': '${k}', className: props?.className });`
        );
        return { contents: `import React from 'react';\n${lines.join('\n')}`, loader: 'js' };
      });

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p7' }, () => ({
        contents: `
          export const db = { __mem: true };
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p7' }, () => ({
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

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p7' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {}, sheet_to_json: () => [] }; export const read = () => ({ SheetNames: [], Sheets: {} }); export const writeFile = () => {};',
        loader: 'js',
      }));

      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p7' }, () => ({
        contents: 'export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {}, on: () => {}, off: () => {} }); export const registerMap = () => {}; export const getMap = () => null;',
        loader: 'js',
      }));

      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'p7' }, () => ({
        contents: 'export const toString = async () => "<svg />"; export const toDataURL = async () => "data:image/png;base64,AA=="; export default { toString, toDataURL };',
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
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}_${Math.random()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPhase7Hooks;
    },
  };
}

function createAdminInboxHarness(ticketsDocs = [], feedbackDocs = []) {
  const adminJs = readRepoFile('admin.js');
  const elements = new Map();
  const makeEl = (id, tag = 'div') => {
    const classes = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const el = {
      id,
      tagName: tag.toUpperCase(),
      style: { display: '' },
      value: '',
      checked: false,
      innerHTML: '',
      textContent: '',
      title: '',
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, force) => {
          const on = force === undefined ? !classes.has(c) : Boolean(force);
          if (on) classes.add(c);
          else classes.delete(c);
          return on;
        },
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      click: () => (listeners.get('click') || []).forEach((fn) => fn({ preventDefault: () => {}, target: el })),
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      appendChild: () => {},
      focus: () => {},
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  // Pre-create key tabs & panels
  ['btnWaInboxTabTickets', 'btnWaInboxTabFeedback', 'waTicketTabPanel', 'waWeeklyFeedbackTabPanel'].forEach((id) =>
    getEl(id)
  );
  getEl('waWeeklyFeedbackTabPanel').style.display = 'none';

  const makeSnap = (rows) => ({
    size: rows.length,
    empty: rows.length === 0,
    docs: rows.map((r) => ({ id: r.id, data: () => r })),
    forEach: (cb) => rows.forEach((r) => cb({ id: r.id, data: () => r })),
  });

  const makeQuery = (colName) => {
    const rows = colName === 'webapp_support_tickets' ? ticketsDocs : colName === 'webapp_feedback' ? feedbackDocs : [];
    const qObj = {
      orderBy: () => qObj,
      limit: () => qObj,
      where: () => qObj,
      get: async () => makeSnap(rows),
      onSnapshot: (onNext) => {
        onNext(makeSnap(rows));
        return () => {};
      },
    };
    return qObj;
  };

  const docStub = {
    getElementById: (id) => getEl(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    createElement: (tag) => makeEl(`c_${tag}_${elements.size}`, tag),
    body: makeEl('body', 'body'),
    documentElement: makeEl('html', 'html'),
  };

  const windowStub = {
    FILEDILAM_SHARED_CATALOG: loadSharedCatalog(),
    document: docStub,
    location: { search: '', hash: '', pathname: '/admin.html' },
    addEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  const ctx = {
    window: windowStub,
    document: docStub,
    localStorage: windowStub.localStorage,
    firebase: {
      auth: () => ({ onAuthStateChanged: () => {} }),
      firestore: () => ({
        collection: (name) => makeQuery(name),
      }),
    },
    URL,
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
  };

  // Expose loadWebAppFeedbackTab & switchFeedbackInboxSubTab for deterministic VM probing
  const instrumented = adminJs.replace(
    'window.loadWebAppOrdersTab = loadWebAppOrdersTab;',
    'window.__fdlTestHooks = { loadWebAppFeedbackTab, switchFeedbackInboxSubTab };\n  window.loadWebAppOrdersTab = loadWebAppOrdersTab;'
  );
  vm.runInNewContext(instrumented, ctx, { filename: 'admin.js' });
  return { getEl, hooks: windowStub.__fdlTestHooks };
}

describe('PHASE VII Acceptance Suite (VII.1–VII.8)', () => {
  it('VII.1: 6-month (2-quarter) demo dataset, 6-digit POS-82/83 IDs, 7x4 heatmap, 30/60/90d cohort, isDemo: true & gated history banner', async () => {
    for (const key of ['retail_fnb', 'restaurant', 'retail_general', 'spa_salon']) {
      const ds = getDemoDataset(key);
      assert.equal(ds.orders.length, 150, `${key} must generate 150 orders`);
      assert.equal(ds.cashbook.length, 35, `${key} must generate 35 cashbook entries`);
      assert.equal(ds.shifts.length, 18, `${key} must generate 18 shifts`);
      assert.equal(ds.stockIns.length, 12, `${key} must generate 12 stockIns`);

      const monthsSet = new Set();
      const weekdaysSet = new Set();
      const slotBuckets = new Set();

      for (const ord of ds.orders) {
        assert.match(ord.id, /^POS-8[23]\d{4}$/, `${key} order ID ${ord.id} must stay strict 6-digit POS-82/83xxxx`);
        assert.equal(isDemoRecordId(ord.id, 'order'), true);
        assert.equal(ord.isDemo, true, `${key} order ${ord.id} must mark isDemo: true`);

        const dt = parseItemDate(ord);
        assert.ok(dt instanceof Date && !Number.isNaN(dt.getTime()), `Invalid date on ${ord.id}`);
        monthsSet.add(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
        weekdaysSet.add(dt.getDay());
        const hr = Number(String(ord.timeStr || '').split(':')[0] || dt.getHours());
        if (hr < 11) slotBuckets.add('sang');
        else if (hr < 14) slotBuckets.add('trua');
        else if (hr < 18) slotBuckets.add('chieu');
        else slotBuckets.add('toi');
      }

      assert.equal(monthsSet.size, 6, `${key} orders must span 6 calendar months (got ${monthsSet.size})`);
      assert.equal(weekdaysSet.size, 7, `${key} orders must span all 7 weekdays`);
      assert.equal(slotBuckets.size, 4, `${key} orders must cover all 4 time slots (Sáng/Trưa/Chiều/Tối)`);

      for (const col of [ds.products, ds.cashbook, ds.shifts, ds.stockIns]) {
        assert.equal(col.every((r) => r.isDemo === true), true, `${key} all seeded collections must carry isDemo: true`);
      }
      assert.ok(ds.cashbook.some((c) => String(c.id).startsWith('DEB-')), `${key} cashbook must include DEB- records`);
    }

    // Cohort 30/60/90d check via biMetrics
    const { mod: biMod, cleanup: biCleanup } = await loadStubbedModule('utils/biMetrics.js');
    try {
      const fnbDs = getDemoDataset('retail_fnb');
      const biData = biMod.buildAllBiData({
        orders: fnbDs.orders,
        cashbook: fnbDs.cashbook,
        shifts: fnbDs.shifts,
        products: fnbDs.products,
        stockIns: fnbDs.stockIns,
        periodSelection: 'all',
      });
      assert.ok(biData.cohortData.cohorts.length >= 4, 'Cohort table must span multiple monthly cohorts');
      assert.ok(
        biData.cohortData.cohorts.some((c) => c.r30 > 0 || c.r60 > 0 || c.r90 > 0),
        'Must compute non-zero repeat retention across 30/60/90d windows'
      );
    } finally {
      biCleanup();
    }

    // OrdersPage & ReportsCatalogPage history window banner gated on shouldEnforceHistoryWindow
    const { mod: ordMod, cleanup: ordCleanup } = await loadStubbedModule('pages/OrdersPage.jsx');
    const { mod: repMod, cleanup: repCleanup } = await loadStubbedModule('pages/ReportsCatalogPage.jsx');
    try {
      const OrdersPage = ordMod.default;
      const ReportsCatalogPage = repMod.default;
      const demoHtmlOrd = renderToStaticMarkup(
        React.createElement(OrdersPage, {
          orders: [],
          products: [],
          limits: PLAN_LIMITS.free,
          isDemoMode: true,
          workspace: { demoCleared: false },
        })
      );
      assert.doesNotMatch(demoHtmlOrd, /Đang hiển thị dữ liệu (?:<strong>)?30 ngày gần nhất/);

      const demoHtmlRep = renderToStaticMarkup(
        React.createElement(ReportsCatalogPage, {
          orders: [],
          products: [],
          cashbook: [],
          shifts: [],
          limits: PLAN_LIMITS.free,
          isDemoMode: true,
          workspace: { demoCleared: false },
        })
      );
      assert.doesNotMatch(demoHtmlRep, /Đang hiển thị dữ liệu (?:<strong>)?30 ngày gần nhất/);

      const clearedHtmlOrd = renderToStaticMarkup(
        React.createElement(OrdersPage, {
          orders: [],
          products: [],
          limits: PLAN_LIMITS.free,
          isDemoMode: false,
          workspace: { demoCleared: true },
        })
      );
      assert.match(clearedHtmlOrd, /Đang hiển thị dữ liệu (?:<strong>)?30 ngày gần nhất/);
    } finally {
      ordCleanup();
      repCleanup();
    }
  });

  it('VII.2: removes 7-tab report strip, renders 6 distinct BI payloads & enforces dual Plan+Role lock across both BI and Legacy views', async () => {
    const repSrc = readPosFile('pages/ReportsCatalogPage.jsx');
    assert.equal(repSrc.includes('data-tour="report-tabs"'), false, 'ReportsCatalogPage must remove <nav data-tour="report-tabs">');
    assert.equal(repSrc.includes('[data-tour="report-tabs"]'), false, 'reportTourSteps must not point to deleted report-tabs');
    assert.match(repSrc, /selector:\s*'\[data-tour="report-filters"\]'/);

    const { mod: biMod, cleanup: biCleanup } = await loadStubbedModule('utils/biMetrics.js');
    const { mod: buildersMod, cleanup: bCleanup } = await loadStubbedModule('components/charts/biChartBuilders.js');
    try {
      const fnbDs = getDemoDataset('retail_fnb');
      const biData = biMod.buildAllBiData({
        orders: fnbDs.orders,
        cashbook: fnbDs.cashbook,
        shifts: fnbDs.shifts,
        products: fnbDs.products,
        stockIns: fnbDs.stockIns,
        periodSelection: 'all',
      });
      const chartIdsByTab = {};
      for (const tabId of ['report_revenue', 'report_products', 'report_inventory', 'report_promotions', 'report_finance', 'report_staff']) {
        const payload = buildersMod.buildBiPagePayload(tabId, biData);
        assert.equal(payload.kpis.length, 4, `${tabId} must return 4 KPIs`);
        assert.equal(payload.charts.length, 6, `${tabId} must return 6 charts`);
        chartIdsByTab[tabId] = payload.charts.map((c) => c.id);
      }
      assert.notDeepEqual(chartIdsByTab.report_products, chartIdsByTab.report_inventory);
      assert.notDeepEqual(chartIdsByTab.report_finance, chartIdsByTab.report_staff);
    } finally {
      bCleanup();
      biCleanup();
    }

    // Lock across BOTH viewMode='bi' AND viewMode='legacy'
    for (const viewModeOverride of ['bi', 'legacy']) {
      const { mod: repMod, cleanup } = await loadStubbedModule('pages/ReportsCatalogPage.jsx', {
        stateOverrides: { bi: viewModeOverride },
      });
      try {
        const ReportsCatalogPage = repMod.default;
        const baseProps = {
          products: [],
          orders: [],
          cashbook: [],
          shifts: [],
          onOpenPricing: () => {},
        };

        // 4 operational reports unlocked on Free
        for (const openTab of ['report_revenue', 'report_products', 'report_inventory', 'report_promotions']) {
          const html = renderToStaticMarkup(
            React.createElement(ReportsCatalogPage, {
              ...baseProps,
              activeReportTab: openTab,
              tier: 'free',
              limits: PLAN_LIMITS.free,
            })
          );
          assert.doesNotMatch(html, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/, `${openTab} (${viewModeOverride}) must stay unlocked on Free`);
        }

        // report_finance & report_staff locked on Free (plan lock)
        for (const lockedTab of ['report_finance', 'report_staff']) {
          const htmlPlan = renderToStaticMarkup(
            React.createElement(ReportsCatalogPage, {
              ...baseProps,
              activeReportTab: lockedTab,
              tier: 'free',
              limits: PLAN_LIMITS.free,
            })
          );
          assert.match(htmlPlan, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/, `${lockedTab} (${viewModeOverride}) must lock on Free`);

          // Pro manager without permission -> permission lock without Upgrade CTA
          const htmlPerm = renderToStaticMarkup(
            React.createElement(ReportsCatalogPage, {
              ...baseProps,
              activeReportTab: lockedTab,
              tier: 'pro',
              limits: PLAN_LIMITS.pro,
              roleMode: 'manager',
              rolePermissions: {
                manager: { view_reports: true, view_finance_reports: false, view_staff_reports: false, manage_hr: false },
              },
            })
          );
          assert.match(htmlPerm, /Chủ tiệm cấp quyền xem báo cáo này/);
          assert.doesNotMatch(htmlPerm, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/);
        }
      } finally {
        cleanup();
      }
    }
  });

  it('VII.3: POS 3-step right panel, clean hold tabs, BookingPickerButton edge cases, VAT checkbox, đ|% toggle & Buffet gating', async () => {
    const posSrc = readPosFile('pages/PosPage.jsx');
    // Remove Bảng giá kênh & RestaurantPosExtras drawer
    assert.equal(posSrc.includes('Bảng giá kênh'), false);
    assert.equal(posSrc.includes('RestaurantPosExtras'), false);
    // Over-deposit clamp & duplicate BOK guard
    assert.match(posSrc, /const amountDue = useMemo\(\s*\(\) => Math\.max\(0, totals\.total - loyaltySummary\.pointsDiscountAmount - depositApplied - tradeInCreditVal\)/);
    assert.match(posSrc, /Mã Booking này đang được áp dụng ở một đơn giữ khác/);
    // tableName not leaked into Bán thường when !canUseTableMode & non-table placeholders ('Mang về', 'Tại quầy') ignored
    assert.match(posSrc, /const resolvedBookingTable = isRealBookingTable && canUseTableMode \? bTableRaw : ''/);
    assert.match(posSrc, /const isRealTableName = Boolean\([\s\S]{0,180}mang\\s\*về\|tại\\s\*quầy/);
    assert.match(posSrc, /const isRealBookingTable = Boolean\([\s\S]{0,180}mang\\s\*về\|tại\\s\*quầy/);

    // Render Step 1 (default 'cart'), Step 2 ('customer'), Step 3 ('payment')
    const basePosProps = {
      user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
      wsId: 'u1_pos_retail_fnb',
      industryId: 'retail_fnb',
      preset: resolveIndustryPreset('retail_fnb'),
      workspace: { shopName: 'Quán Trà Sữa Test', bankBin: '970423', accountNo: '59215112002', accountName: '' },
      products: [{ id: 'PRD-100001', name: 'Trà sữa trân châu', category: 'Đồ uống', price: 30000, stock: 50, active: true }],
      categories: ['Đồ uống'],
      tier: 'plus',
      limits: PLAN_LIMITS.plus,
      enableKitchenFlow: true,
      roleMode: 'owner',
    };

    {
      const { mod: posMod, cleanup } = await loadStubbedModule('pages/PosPage.jsx');
      try {
        const htmlStep1 = renderToStaticMarkup(React.createElement(posMod.default, basePosProps));
        assert.match(htmlStep1, />1\. Món</);
        assert.match(htmlStep1, />2\. Khách</);
        assert.match(htmlStep1, />3\. Thanh toán</);
        assert.doesNotMatch(htmlStep1, /Bảng giá kênh/);
        assert.match(htmlStep1, />Báo Bếp \/ Bar</);
        assert.match(htmlStep1, />Thao tác</);
      } finally {
        cleanup();
      }
    }

    {
      const { mod: posMod, cleanup } = await loadStubbedModule('pages/PosPage.jsx', {
        stateOverrides: { cart: 'customer' },
      });
      try {
        const htmlStep2 = renderToStaticMarkup(React.createElement(posMod.default, basePosProps));
        assert.match(htmlStep2, /Xuất hóa đơn VAT/);
        assert.match(htmlStep2, /Nhập mã Booking/);
        assert.match(htmlStep2, /Ghi chú đơn hàng/);
        assert.match(htmlStep2, /Số thẻ \/ Pager/);
      } finally {
        cleanup();
      }
    }

    // spa_salon Step 2: Bán thường hides Chọn giường / Sơ đồ giường while keeping KTV thực hiện; Theo giường shows both
    {
      const prevLs = globalThis.localStorage;
      const { mod: posMod, cleanup } = await loadStubbedModule('pages/PosPage.jsx', {
        stateOverrides: { cart: 'customer' },
      });
      const spaProps = {
        ...basePosProps,
        wsId: 'u1_pos_spa_salon',
        industryId: 'spa_salon',
        preset: resolveIndustryPreset('spa_salon'),
        workspace: { ...basePosProps.workspace, industryId: 'spa_salon', posFeatureToggles: { enableSpotMap: true } },
        staffList: [{ id: 'EMP-100001', name: 'KTV Vy', role: 'KTV', active: true }],
      };
      try {
        globalThis.localStorage = { getItem: () => 'standard', setItem: () => {}, removeItem: () => {} };
        const htmlSpaStd = renderToStaticMarkup(React.createElement(posMod.default, spaProps));
        assert.doesNotMatch(htmlSpaStd, />Chọn giường</);
        assert.doesNotMatch(htmlSpaStd, />Sơ đồ giường</);
        assert.match(htmlSpaStd, />KTV thực hiện</);

        globalThis.localStorage = { getItem: () => 'table', setItem: () => {}, removeItem: () => {} };
        const htmlSpaTable = renderToStaticMarkup(React.createElement(posMod.default, spaProps));
        assert.match(htmlSpaTable, />Chọn giường</);
        assert.match(htmlSpaTable, />Sơ đồ giường</);
        assert.match(htmlSpaTable, />KTV thực hiện</);
      } finally {
        globalThis.localStorage = prevLs;
        cleanup();
      }
    }

    {
      const { mod: posMod, cleanup } = await loadStubbedModule('pages/PosPage.jsx', {
        stateOverrides: { cart: 'payment' },
      });
      try {
        const htmlStep3 = renderToStaticMarkup(React.createElement(posMod.default, basePosProps));
        assert.match(htmlStep3, />đ</);
        assert.match(htmlStep3, />%</);
        assert.doesNotMatch(htmlStep3, />Đổi</);
        assert.match(htmlStep3, /Chia bill nhóm/);
        assert.match(htmlStep3, /In tạm tính/);
        assert.match(htmlStep3, /Xác nhận thanh toán/);
        assert.doesNotMatch(htmlStep3, /Số vé Buffet/);
      } finally {
        cleanup();
      }
    }

    // BookingPickerButton disables BOK already in usedBookingIds & right-aligns popover
    {
      const { mod: fnbMod, cleanup } = await loadStubbedModule('modules/fnb/FnbPosBarPanel.jsx', {
        useStateHook: (init, realUseState) => (init === false ? [true, () => {}] : realUseState(init)),
      });
      try {
        const htmlPicker = renderToStaticMarkup(
          React.createElement(fnbMod.BookingPickerButton, {
            bookings: [
              { id: 'BOK-910001', bookingCode: 'BOK-910001', customerName: 'Chị Lan', depositAmount: 500000, status: 'confirmed' },
              { id: 'BOK-910002', bookingCode: 'BOK-910002', customerName: 'Anh Minh', depositAmount: 100000, status: 'confirmed' },
            ],
            usedBookingIds: ['BOK-910001'],
          })
        );
        assert.match(htmlPicker, /left-0/);
        assert.match(htmlPicker, /Đang áp dụng ở đơn khác/);
        assert.match(htmlPicker, /disabled=""/);
      } finally {
        cleanup();
      }
    }
  });

  it('VII.4: default readyForOnboarding === false in shared-catalog.js, zero retail_fnb fallbacks in admin.js & IndustryPicker filtering', async () => {
    const catalog = loadSharedCatalog();
    assert.equal(catalog.industries.length, 29);
    assert.equal(catalog.industries.every((ind) => ind.readyForOnboarding === false), true);

    const adminJs = readRepoFile('admin.js');
    assert.equal(/readyForOnboarding\s*=\s*base\.id\s*===\s*'retail_fnb'/.test(adminJs), false);
    assert.equal(/ind\.id\s*===\s*'retail_fnb'\s*\)\s*:\s*false/.test(adminJs), false);
    assert.doesNotMatch(adminJs, /readyForOnboarding[\s\S]{0,120}===\s*['"]retail_fnb['"]/);

    const { mod: pickerMod, cleanup } = await loadStubbedModule('components/IndustryPicker.jsx');
    const prevWin = globalThis.window;
    try {
      const IndustryPicker = pickerMod.default;
      globalThis.window = { FILEDILAM_SHARED_CATALOG: catalog };
      const htmlDefaultClosed = renderToStaticMarkup(
        React.createElement(IndustryPicker, {
          value: '',
          visibleIndustryIds: null,
          onChange: () => {},
        })
      );
      assert.doesNotMatch(htmlDefaultClosed, /Cà phê, Trà sữa/);
      assert.match(htmlDefaultClosed, /Ngành khác \(tự nhập\)/);

      // Opting in specific industries renders ONLY those
      const optedCatalog = JSON.parse(JSON.stringify(catalog));
      optedCatalog.industries.find((i) => i.id === 'retail_fnb').readyForOnboarding = true;
      globalThis.window = { FILEDILAM_SHARED_CATALOG: optedCatalog };
      const htmlOpted = renderToStaticMarkup(
        React.createElement(IndustryPicker, {
          value: '',
          visibleIndustryIds: null,
          onChange: () => {},
        })
      );
      assert.match(htmlOpted, /Cà phê, Trà sữa/);
      assert.doesNotMatch(htmlOpted, /Quán ăn &amp; Nhà hàng/);
    } finally {
      globalThis.window = prevWin;
      cleanup();
    }
  });

  it('VII.5: /admin 2-tab Feedback Inbox, live counts, stripped [Ngữ cảnh:], intact emails & non-duplicated Góp ý riêng', async () => {
    const adminHtml = readRepoFile('admin.html');
    assert.match(adminHtml, /id="btnWaInboxTabTickets"[\s\S]{0,260}id="waTabTicketCount"/);
    assert.match(adminHtml, /id="btnWaInboxTabFeedback"[\s\S]{0,260}id="waTabFeedbackCount"/);
    assert.match(adminHtml, /word-break:\s*normal;\s*overflow-wrap:\s*break-word/);

    // Ensure filter controls are scoped strictly inside their respective tab panel
    const ticketPanelIdx = adminHtml.indexOf('id="waTicketTabPanel"');
    const feedbackPanelIdx = adminHtml.indexOf('id="waWeeklyFeedbackTabPanel"');
    const ticketSearchIdx = adminHtml.indexOf('id="waTicketSearchInput"');
    const showSkippedIdx = adminHtml.indexOf('id="waShowSkippedFeedback"');
    assert.ok(ticketSearchIdx > ticketPanelIdx && ticketSearchIdx < feedbackPanelIdx);
    assert.ok(showSkippedIdx > feedbackPanelIdx);

    const harness = createAdminInboxHarness(
      [
        {
          id: 'TCK-100001',
          shopName: 'Quán Cà Phê Cam',
          contactEmail: 'huynhkiencam151102@gmail.com',
          contactPhone: '0938134576',
          status: 'Mới tiếp nhận',
          unreadByAdmin: true,
          lastMessageAtMs: Date.UTC(2027, 0, 2, 10, 0),
          subject: '[Góp ý] Máy in',
          messages: [
            {
              senderRole: 'user',
              text: '[Ngữ cảnh: tab=pos | ver=v2.2.0] Không in được bill K80',
              createdAtMs: Date.UTC(2027, 0, 2, 10, 0),
            },
          ],
        },
      ],
      [
        {
          id: 'FB-1',
          feedbackType: 'weekly',
          weekLabel: '2027-W01',
          sentiment: 'satisfied',
          reasons: ['Dễ dùng', 'Nhanh'],
          note: 'Hài lòng: Dễ dùng, Nhanh',
          shopName: 'Shop A',
          status: 'new',
        },
        {
          id: 'FB-2',
          feedbackType: 'weekly',
          weekLabel: '2027-W01',
          sentiment: 'unsatisfied',
          reasons: ['Thiếu báo cáo'],
          note: 'Cần thêm xuất tem 40x30',
          shopName: 'Shop B',
          status: 'new',
        },
      ]
    );

    await harness.hooks.loadWebAppFeedbackTab();

    // Live counts populated on both tabs immediately on load
    assert.equal(harness.getEl('waTabTicketCount').textContent, '1');
    assert.equal(harness.getEl('waTabFeedbackCount').textContent, '2');

    // Ticket preview strips [Ngữ cảnh: ...] and keeps intact email + word-break:normal
    const ticketsHtml = harness.getEl('waTicketsBody').innerHTML;
    assert.doesNotMatch(ticketsHtml, /\[Ngữ cảnh:/);
    assert.match(ticketsHtml, /Không in được bill K80/);
    assert.match(ticketsHtml, /huynhkiencam151102@gmail\.com/);
    assert.match(ticketsHtml, /word-break:normal; overflow-wrap:break-word/);

    // Weekly feedback renders reason tags and separates custom note cleanly (— when duplicate)
    const fbHtml = harness.getEl('waFeedbackBody').innerHTML;
    assert.match(fbHtml, /wa-fb-reason-tag/);
    assert.match(fbHtml, /Dễ dùng/);
    assert.match(fbHtml, />—<\/td>/);
    assert.match(fbHtml, /Cần thêm xuất tem 40x30/);

    // Tab switching toggles visibility cleanly
    harness.hooks.switchFeedbackInboxSubTab('feedback');
    assert.equal(harness.getEl('waTicketTabPanel').style.display, 'none');
    assert.equal(harness.getEl('waWeeklyFeedbackTabPanel').style.display, '');
  });

  it('VII.6: normalized posFeatures across all 29 IND- presets, shared-catalog.js & item-level fnbModifiers / weightScale guards', () => {
    const catalog = loadSharedCatalog();
    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      const catInd = catalog.industries.find((x) => x.id === l1.id);
      assert.ok(catInd && catInd.posFeatures && typeof catInd.posFeatures === 'object', `${l1.id} missing posFeatures in shared-catalog.js`);
      for (const k of ['weightScale', 'fnbModifiers', 'tableServiceMode', 'sampleImage', 'lineDetailCollapsed']) {
        assert.equal(typeof catInd.posFeatures[k], 'boolean', `${l1.id}.posFeatures.${k} must be boolean`);
      }
      const resolved = resolveIndustryPosFeatures(resolveIndustryPreset(l1.id), null);
      assert.deepEqual(resolved.posFeatures, catInd.posFeatures, `${l1.id} posFeatures mismatch between industryPresets & shared-catalog`);
    }

    assert.equal(resolveIndustryPosFeatures(resolveIndustryPreset('spa_salon'), null).weightScale, false);
    assert.equal(resolveIndustryPosFeatures(resolveIndustryPreset('retail_fnb'), null).fnbModifiers, true);
    assert.equal(resolveIndustryPosFeatures(resolveIndustryPreset('restaurant'), null).fnbModifiers, false);
    assert.equal(resolveIndustryPosFeatures(resolveIndustryPreset('flower_gift'), null).sampleImage, true);
    assert.equal(resolveIndustryPosFeatures(resolveIndustryPreset('seafood_fresh'), null).weightScale, true);

    const posSrc = readPosFile('pages/PosPage.jsx');
    assert.match(posSrc, /posFeatures\.weightScale === true && !it\.isComboItem && !it\.isCombo/);
    assert.match(posSrc, /const isItemFnbModifierEligible = \(itemOrProd\) =>/);
    assert.match(posSrc, /posFeatures\.fnbModifiers === true/);
    assert.match(posSrc, /đồ ăn\|bánh\|xôi\|mì\|cơm\|phở\|bún\|lẩu\|nướng\|combo\|đóng chai/);
  });

  it('VII.7: Sidebar omits table_map/kitchen, PosPage drops quick mode & embeds TableMapPage with Thực đơn, App redirects table_map, ExtraPages exposes table areas', async () => {
    // 1. SidebarNav omits table_map & kitchen
    const { mod: sideMod, cleanup: sideCleanup } = await loadStubbedModule('components/SidebarNav.jsx');
    try {
      const htmlSidebar = renderToStaticMarkup(
        React.createElement(sideMod.default, {
          activeTab: 'dashboard',
          onSelect: () => {},
          industry: 'restaurant',
          preset: resolveIndustryPreset('restaurant'),
          enabledModules: ['table_kds_qr', 'pos', 'orders'],
          enableKitchenFlow: true,
          roleMode: 'owner',
        })
      );
      assert.doesNotMatch(htmlSidebar, /Sơ đồ bàn/);
      assert.doesNotMatch(htmlSidebar, /Bếp \/ Bar/);
    } finally {
      sideCleanup();
    }

    // 2. PosPage omits 'quick', hides table selector in 'standard', embeds TableMapPage with 'Thực đơn' in 'table'
    const prevLs = globalThis.localStorage;
    const { mod: posMod, cleanup: posCleanup } = await loadStubbedModule('pages/PosPage.jsx');
    try {
      const PosPage = posMod.default;
      const baseProps = {
        user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
        products: [{ id: 'PRD-1', name: 'Sản phẩm A', price: 25000, stock: 20, active: true }],
        categories: ['Tất cả'],
        tier: 'plus',
        limits: PLAN_LIMITS.plus,
        roleMode: 'owner',
      };

      globalThis.localStorage = { getItem: () => 'standard', setItem: () => {}, removeItem: () => {} };
      const htmlStdFnb = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          wsId: 'u1_fnb',
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.doesNotMatch(htmlStdFnb, /Bán nhanh/);
      assert.doesNotMatch(htmlStdFnb, /Chọn bàn \/ Mang về/);

      globalThis.localStorage = { getItem: () => 'table', setItem: () => {}, removeItem: () => {} };
      const htmlTableFnb = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          wsId: 'u1_fnb',
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(htmlTableFnb, />Theo bàn</);
      assert.match(htmlTableFnb, />Sơ đồ bàn</);
      assert.match(htmlTableFnb, />Thực đơn</);
      assert.doesNotMatch(htmlTableFnb, /Quay lại POS/);

      const htmlHotel = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          wsId: 'u1_hotel',
          industryId: 'hotel_homestay',
          preset: resolveIndustryPreset('hotel_homestay'),
        })
      );
      assert.match(htmlHotel, />Theo phòng</);
      assert.match(htmlHotel, />Sơ đồ phòng</);

      const htmlSpa = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          wsId: 'u1_spa',
          industryId: 'spa_salon',
          preset: resolveIndustryPreset('spa_salon'),
        })
      );
      assert.match(htmlSpa, />Theo giường</);
      assert.match(htmlSpa, />Sơ đồ giường</);
    } finally {
      globalThis.localStorage = prevLs;
      posCleanup();
    }

    // 3. App.jsx auto-redirects table_map -> pos with initialPosMode="table"
    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /if\s*\(tab === 'table_map'\)\s*\{\s*setInitialPosMode\('table'\);\s*setTab\('pos'\);/);
    assert.match(appSrc, /if\s*\(nextTab === 'table_map'\)\s*\{[\s\S]{0,120}setInitialPosMode\('table'\)/);

    // 4. ExtraPages.jsx renders sec-orders-table-areas for tableServiceMode industries (e.g. hotel_homestay)
    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedModule('pages/ExtraPages.jsx');
    try {
      const htmlSettings = renderToStaticMarkup(
        React.createElement(extraMod.SimpleSettingsPage, {
          user: { uid: 'u1', displayName: 'Chủ' },
          workspace: { industryId: 'hotel_homestay', shopName: 'Homestay Đà Lạt' },
          industryId: 'hotel_homestay',
          initialTab: 'orders_shifts',
          tier: 'plus',
          limits: PLAN_LIMITS.plus,
          roleMode: 'owner',
        })
      );
      assert.match(htmlSettings, /id="sec-orders-table-areas"/);
      assert.match(htmlSettings, /Khu vực &amp; Danh sách phòng/);
    } finally {
      extraCleanup();
    }
  });

  it('VII.8: VietQR omits Chủ tài khoản placeholder, non-truncated product price, ReceiptModal catalogs forwarding & quickPrintOnCheckout', async () => {
    // 1. PosPage actual VietQR branch (paymentMethod: 'vietqr' + non-empty cart -> renders QR image + bank/STK, zero 'Chủ tài khoản') & Product Card Price
    {
      const { mod: posMod, cleanup } = await loadStubbedModule('pages/PosPage.jsx', {
        useStateHook: (init, realUseState) => {
          if (init === 'cart') return realUseState('payment');
          if (typeof init === 'function') {
            const val = init();
            if (Array.isArray(val) && val[0] && Array.isArray(val[0].cart) && 'paymentMethod' in val[0]) {
              return realUseState([
                {
                  ...val[0],
                  paymentMethod: 'vietqr',
                  cart: [{ id: 'PRD-1', name: 'Trà đào', price: 30000, qty: 1 }],
                },
              ]);
            }
            return realUseState(val);
          }
          return realUseState(init);
        },
      });
      try {
        const htmlPay = renderToStaticMarkup(
          React.createElement(posMod.default, {
            user: { uid: 'u1', displayName: 'Chủ' },
            wsId: 'u1_pos_retail_fnb',
            industryId: 'retail_fnb',
            preset: resolveIndustryPreset('retail_fnb'),
            workspace: {
              shopName: 'Quán Test',
              bankBin: '970423',
              accountNo: '59215112002',
              accountName: '',
            },
            products: [{ id: 'PRD-1', name: 'Trà đào', category: 'Đồ uống', price: 30000, stock: 10, active: true }],
            categories: ['Đồ uống'],
            tier: 'plus',
            limits: PLAN_LIMITS.plus,
            roleMode: 'owner',
          })
        );
        assert.match(htmlPay, /alt="VietQR"/, 'PosPage must render the actual VietQR block when paymentMethod === vietqr and amountDue > 0');
        assert.match(htmlPay, /59215112002/);
        assert.match(htmlPay, /Nội dung CK:/);
        assert.doesNotMatch(htmlPay, /Chủ tài khoản/);
        assert.match(htmlPay, /whitespace-nowrap shrink-0[^>]*>30\.000 đ/);
        assert.doesNotMatch(htmlPay, /truncate[^>]*>30\.000 đ/);
      } finally {
        cleanup();
      }
    }

    // 2. ReceiptModal cleanup, L2 IND-482910 cup_sticker gating & catalogs.warehouses resolution
    {
      const { mod: rmMod, cleanup } = await loadStubbedModule('components/ReceiptModal.jsx');
      try {
        const ReceiptModal = rmMod.default;
        const orderSample = {
          id: 'POS-270102999',
          branchId: 'KHO-100001',
          items: [{ id: 'PRD-1', name: 'Cà phê muối', qty: 1, price: 35000 }],
          total: 35000,
          paymentMethod: 'cash',
        };
        const htmlFnbL2 = renderToStaticMarkup(
          React.createElement(ReceiptModal, {
            open: true,
            onClose: () => {},
            docType: 'sales_receipt',
            order: orderSample,
            preset: resolveIndustryPreset('coffee_tea'),
            workspace: {
              shopName: 'Quán Cà Phê Mây',
              industryId: 'coffee_tea',
              warehouses: [{ id: 'KHO-100001', name: 'Chi nhánh Quận 1' }],
            },
          })
        );
        assert.match(htmlFnbL2, />Tem ly 35×25</);
        assert.doesNotMatch(htmlFnbL2, />In tem</);
        assert.doesNotMatch(htmlFnbL2, />Lưu mặc định</);
        assert.match(htmlFnbL2, />POS-270102999</);
        assert.match(htmlFnbL2, /CN\/Shop:<\/span>\s*<span[^>]*>Chi nhánh Quận 1/);
        assert.doesNotMatch(htmlFnbL2, /KHO-100001/);

        // When activeBranchId='KHO-100001' and warehouse name is supplied via catalogs.warehouses, ReceiptModal resolves human-readable name
        const htmlCatalogsWh = renderToStaticMarkup(
          React.createElement(ReceiptModal, {
            open: true,
            onClose: () => {},
            docType: 'sales_receipt',
            order: {
              id: 'POS-270102998',
              items: [{ id: 'PRD-1', name: 'Cà phê muối', qty: 1, price: 35000 }],
              total: 35000,
              paymentMethod: 'cash',
            },
            preset: resolveIndustryPreset('coffee_tea'),
            workspace: {
              shopName: 'Quán Cà Phê Mây',
              industryId: 'coffee_tea',
              activeBranchId: 'KHO-100001',
            },
            catalogs: {
              warehouses: [{ id: 'KHO-100001', name: 'Kho chính cửa hàng' }],
            },
          })
        );
        assert.match(htmlCatalogsWh, /CN\/Shop:<\/span>\s*<span[^>]*>Kho chính cửa hàng/);
        assert.doesNotMatch(htmlCatalogsWh, /KHO-100001/);

        const htmlRestaurant = renderToStaticMarkup(
          React.createElement(ReceiptModal, {
            open: true,
            onClose: () => {},
            docType: 'sales_receipt',
            order: orderSample,
            preset: resolveIndustryPreset('restaurant'),
            workspace: { shopName: 'Nhà Hàng Biển Đông', industryId: 'restaurant' },
          })
        );
        assert.doesNotMatch(htmlRestaurant, />Tem ly 35×25</);
      } finally {
        cleanup();
      }
    }

    // Verify App.jsx forwards catalogs={masterCatalogs} to PosPage & OrdersPage, and both forward catalogs={catalogs} to ReceiptModal
    const appSrc = readPosFile('App.jsx');
    const ordersSrc = readPosFile('pages/OrdersPage.jsx');
    assert.match(appSrc, /<PosPage[\s\S]{0,1200}catalogs=\{masterCatalogs\}/);
    assert.match(appSrc, /<OrdersPage[\s\S]{0,1200}catalogs=\{masterCatalogs\}/);
    assert.match(ordersSrc, /<ReceiptModal[\s\S]{0,400}catalogs=\{catalogs\}/);
    const posSrc = readPosFile('pages/PosPage.jsx');
    assert.match(posSrc, /<ReceiptModal[\s\S]{0,400}catalogs=\{catalogs\}/);

    // 3. quickPrintOnCheckout toggle in ExtraPages & autoPrintOnOpen gating in PosPage
    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedModule('pages/ExtraPages.jsx');
    try {
      const htmlPrintSettings = renderToStaticMarkup(
        React.createElement(extraMod.SimpleSettingsPage, {
          user: { uid: 'u1', displayName: 'Chủ' },
          workspace: { industryId: 'retail_fnb', printConfig: { quickPrintOnCheckout: true } },
          industryId: 'retail_fnb',
          initialTab: 'print',
          tier: 'plus',
          limits: PLAN_LIMITS.plus,
          roleMode: 'owner',
        })
      );
      assert.match(htmlPrintSettings, /In nhanh 1 chạm ngay khi thu tiền/);
    } finally {
      extraCleanup();
    }

    assert.match(posSrc, /const quickPrintOnCheckout = Boolean\(workspace\?\.printConfig\?\.quickPrintOnCheckout\)/);
    assert.match(posSrc, /const shouldAutoPrintNow =\s*quickPrintOnCheckout \|\|[\s\S]{0,700}setLastOrderAutoPrint\(true\)/);
  });
});
