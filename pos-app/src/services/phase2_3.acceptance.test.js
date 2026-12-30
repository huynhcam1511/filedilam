import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import { resolveIndustryPreset, INDUSTRY_CATEGORIES_L1 } from './industryPresets.js';
import { getDemoDataset, getExtraDemoCollections } from './demoData.js';
import { isDemoRecordId } from './setupProgress.js';
import { PLAN_LIMITS, getTierDisplayName } from './quota.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');
const DASHBOARD_PATH = path.join(POS_APP_ROOT, 'src/pages/DashboardPage.jsx');
const INDEX_HTML_PATH = path.join(REPO_ROOT, 'index.html');
const POS_REDIRECT_HTML_PATH = path.join(REPO_ROOT, 'pos/index.html');
const ADMIN_HTML_PATH = path.join(REPO_ROOT, 'admin.html');
const ADMIN_JS_PATH = path.join(REPO_ROOT, 'admin.js');
const SHARED_CATALOG_PATH = path.join(REPO_ROOT, 'shared-catalog.js');

const require = createRequire(import.meta.url);

async function loadDashboardComponent({ initialChartTab = 'revenue' } = {}) {
  const capturedCharts = [];
  globalThis.__fdlDashboardTestHooks = {
    React,
    initialChartTab,
    onChartRender: (props) => {
      capturedCharts.push(props);
    },
  };

  const stubPlugin = {
    name: 'dashboard-acceptance-stubs',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'dash-stub' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'dash-stub' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'dash-stub' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'dash-stub' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'dash-stub' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'dash-stub' }));
      build.onResolve({ filter: /^\.\.\/components\/EChartBox$/ }, () => ({
        path: 'echartbox-stub',
        namespace: 'dash-stub',
      }));

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'dash-stub' }, () => ({
        contents: 'export const db = null; export const auth = null;',
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'dash-stub' }, () => ({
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
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'dash-stub' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {} }; export const writeFile = () => {};',
        loader: 'js',
      }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'dash-stub' }, () => {
        const reactKeys = Object.keys(React).filter((k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'useState');
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlDashboardTestHooks.React;
            export default R;
            ${reexports}
            export function useState(init) {
              const forceChartTab = globalThis.__fdlDashboardTestHooks?.initialChartTab;
              if (init === 'revenue' && forceChartTab && forceChartTab !== 'revenue') {
                return R.useState(forceChartTab);
              }
              return R.useState(init);
            }
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^echarts-stub$/, namespace: 'dash-stub' }, () => ({
        contents: `
          export const graphic = {
            LinearGradient: function LinearGradient(x0, y0, x1, y1, stops) {
              this.stops = stops;
            },
          };
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'dash-stub' }, () => {
        const iconKeys = Object.keys(LucideAll).filter((k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default');
        const iconExports = iconKeys.map((k) => `export const ${k} = makeIcon('${k}');`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlDashboardTestHooks.React;
            const makeIcon = (name) => function StubIcon(props) {
              return R.createElement('span', { 'data-icon': name, className: props?.className });
            };
            ${iconExports}
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^echartbox-stub$/, namespace: 'dash-stub' }, () => ({
        contents: `
          const R = globalThis.__fdlDashboardTestHooks.React;
          export default function EChartBoxStub(props) {
            globalThis.__fdlDashboardTestHooks.onChartRender(props);
            return R.createElement('div', { 'data-echart-stub': '1', className: props?.className });
          }
        `,
        loader: 'js',
      }));
    },
  };

  const result = await esbuildBuild({
    entryPoints: [DASHBOARD_PATH],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [stubPlugin],
  });

  const code = result.outputFiles[0].text;
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  return {
    DashboardPage: mod.default,
    capturedCharts,
    cleanup: () => {
      delete globalThis.__fdlDashboardTestHooks;
    },
  };
}

function extractInlineScripts(html) {
  const scripts = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    scripts.push(m[1]);
  }
  return scripts;
}

function createIndexDomHarness({ firebaseValue = undefined } = {}) {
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
      options: [],
      children: [],
      parentElement: null,
      scrollHeight: 0,
      clientHeight: 0,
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

  const loginTriggerEls = [makeEl('extraLoginTrigger1', 'button'), makeEl('extraLoginTrigger2', 'button')];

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
      if (sel === '[data-login-trigger="1"]') return loginTriggerEls;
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

  const windowStub = {
    location: { search: '', hash: '', pathname: '/', assign: () => {}, replace: () => {} },
    history: { replaceState: () => {} },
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

  const context = {
    window: windowStub,
    self: windowStub,
    document: documentStub,
    localStorage: localStorageStub,
    firebase: firebaseValue,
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

  const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const scripts = extractInlineScripts(html);
  const mainScript = scripts.find((s) => s.includes('openLoginModal') && s.includes('fdlLoginModal'));
  assert.ok(mainScript, 'Main login script must exist in index.html');
  vm.runInNewContext(mainScript, context, { filename: 'index.inline.js' });

  return {
    window: windowStub,
    document: documentStub,
    getEl,
    loginTriggerEls,
  };
}

describe('PHASE II & PHASE III Black-Box Acceptance Suite', () => {
  describe('II.1, II.2, II.5 & VII.3 — DashboardPage layout, Khởi tạo nhanh -> Hạn mức sử dụng, Passcode setup row, Support card & Expense Pie Charts', () => {
    it('places Khởi tạo nhanh at top of <aside> above Chuyên viên hỗ trợ trực tiếp, shows 6-digit passcode setup row only when unconfigured for owner, and removes progress bar/counter dot/bottom CTA', async () => {
      const { DashboardPage, cleanup } = await loadDashboardComponent();
      try {
        const demoFnb = getDemoDataset('retail_fnb');
        const html = renderToStaticMarkup(
          React.createElement(DashboardPage, {
            tier: 'free',
            limits: PLAN_LIMITS.free,
            products: [...demoFnb.products, { id: 'PRD-450001', name: 'Cà phê Muối Đặc Biệt', price: 39000 }],
            orders: [...demoFnb.orders, { id: 'POS-450001', total: 39000, dateStr: '30/12/2026', paymentMethod: 'cash' }],
            cashbook: demoFnb.cashbook,
            stockIns: demoFnb.stockIns,
            shifts: demoFnb.shifts,
            staffList: demoFnb.staff,
            workspace: { shopName: 'Cửa hàng của tôi' },
            shopBrand: { name: 'Tiệm Cà Phê & Bánh Mì' },
          })
        );

        const idxToday = html.indexOf('Kết quả hôm nay');
        const idxTodo = html.indexOf('Cần xử lý');
        const idxAside = html.indexOf('<aside');
        const idxQuickSetup = html.indexOf('data-tour="quick-setup"');
        const idxSupport = html.indexOf('Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm');
        const idxAsideClose = html.indexOf('</aside>');
        const idxChart = html.indexOf('Biểu đồ Doanh thu thuần');

        assert.ok(idxToday >= 0 && idxTodo > idxToday, 'Row 1 left column renders Kết quả hôm nay then Cần xử lý');
        assert.ok(idxAside > idxTodo, 'Row 1 <aside> follows left column');
        assert.ok(
          idxQuickSetup > idxAside && idxSupport > idxQuickSetup && idxAsideClose > idxSupport,
          'Khởi tạo nhanh must appear at top of <aside> directly above Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm'
        );
        assert.ok(idxChart > idxAsideClose, 'Row 2 Biểu đồ Doanh thu thuần must be separated below Row 1 </aside>');

        // II.5: Old support card header/subtitle removed; direct specialist + Zalo + phone preserved
        assert.doesNotMatch(html, /Hỗ trợ triển khai 1-1/);
        assert.doesNotMatch(html, /Cài đặt menu, máy in &amp; sổ sách cửa hàng/);
        assert.match(html, /https:\/\/zalo\.me\/0938134576/);
        assert.match(html, /0938\.134\.576/);

        const idxQuickSetupEnd = html.indexOf('</section>', idxQuickSetup);
        assert.ok(idxQuickSetupEnd > idxQuickSetup && idxQuickSetupEnd < idxSupport);
        const quickSetupCard = html.slice(idxQuickSetup, idxQuickSetupEnd);
        assert.match(quickSetupCard, />Khởi tạo nhanh</);
        // 2 completed steps: first_product + first_order (still 5 steps total)
        assert.match(
          quickSetupCard,
          /<span class="text-\[var\(--fdl-primary-text\)\] font-semibold">2<\/span><span class="text-slate-400 font-normal">\/5<\/span>/,
          'Counter must style completed count in brand accent and /total in muted slate-400'
        );
        assert.doesNotMatch(
          quickSetupCard,
          /h-2 w-full rounded-sm bg-slate-100/,
          'Khởi tạo nhanh must remove the horizontal progress bar'
        );
        const quickSetupHeader = quickSetupCard.slice(0, quickSetupCard.indexOf('<div class="space-y-1">'));
        assert.doesNotMatch(
          quickSetupHeader,
          /w-1\.5 h-1\.5 rounded-full/,
          'Khởi tạo nhanh header must remove the status dot next to the 2/5 counter'
        );
        assert.doesNotMatch(
          quickSetupCard,
          /data-tour="usage-quota"/,
          'Hạn mức sử dụng must not render before 5/5 completion'
        );
        // VII.3: 5 setup steps + 1 optional 6-digit POS passcode setup row when owner & !passcodeConfigured
        assert.match(quickSetupCard, /Bảo mật Quầy POS: Thiết lập Mật khẩu 6 số/);
        const buttonMatches = quickSetupCard.match(/<button\b/g) || [];
        assert.equal(
          buttonMatches.length,
          6,
          'Khởi tạo nhanh should have 5 interactive step rows + 1 POS passcode setup row when unconfigured for owner'
        );

        // When 6-digit passcode is configured, Khởi tạo nhanh hides the extra passcode row (5 step rows only)
        const htmlConfigured = renderToStaticMarkup(
          React.createElement(DashboardPage, {
            tier: 'free',
            limits: PLAN_LIMITS.free,
            products: [...demoFnb.products, { id: 'PRD-450001', name: 'Cà phê Muối Đặc Biệt', price: 39000 }],
            orders: [...demoFnb.orders, { id: 'POS-450001', total: 39000, dateStr: '30/12/2026', paymentMethod: 'cash' }],
            cashbook: demoFnb.cashbook,
            stockIns: demoFnb.stockIns,
            shifts: demoFnb.shifts,
            staffList: demoFnb.staff,
            workspace: {
              shopName: 'Cửa hàng của tôi',
              securityConfig: { managerPasscodeHash: 'a'.repeat(64) },
            },
            shopBrand: { name: 'Tiệm Cà Phê & Bánh Mì' },
          })
        );
        const idxQs2 = htmlConfigured.indexOf('data-tour="quick-setup"');
        const qsConfigured = htmlConfigured.slice(idxQs2, htmlConfigured.indexOf('</section>', idxQs2));
        assert.doesNotMatch(qsConfigured, /Bảo mật Quầy POS: Thiết lập Mật khẩu 6 số/);
        assert.equal((qsConfigured.match(/<button\b/g) || []).length, 5);
      } finally {
        cleanup();
      }
    });

    it('auto-switches to Hạn mức sử dụng with all 7 buildUsageMeters when 5/5 setup steps complete', async () => {
      const { DashboardPage, cleanup } = await loadDashboardComponent();
      try {
        const html = renderToStaticMarkup(
          React.createElement(DashboardPage, {
            tier: 'plus',
            limits: PLAN_LIMITS.plus,
            activeEntitlement: { tier: 'plus' },
            productsCount: 1600, // 80% warning of 2000
            monthlyOrdersCount: 8000, // 100% exhausted of 8000
            staffCount: 4,
            devicesCount: 2,
            branchesCount: 1,
            warehousesCount: 1,
            proActionsCount: 50,
            workspace: {
              shopName: 'Quán Trà Sữa Hạnh Phúc',
              province: 'TP. Hồ Chí Minh',
              bankBin: '970422',
              accountNo: '0123456789',
            },
            shopBrand: { name: 'Quán Trà Sữa Hạnh Phúc' },
            products: [{ id: 'PRD-555001', name: 'Trà Sữa Truyền Thống', price: 32000 }],
            staffList: [{ id: 'EMP-555001', name: 'Nguyễn Thu Ngân', loginEnabled: true }],
            orders: [{ id: 'POS-555001', total: 32000, dateStr: '30/12/2026', paymentMethod: 'vietqr' }],
          })
        );

        const idxAside = html.indexOf('<aside');
        const idxQuota = html.indexOf('data-tour="usage-quota"');
        const idxSupport = html.indexOf('Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm');
        assert.ok(
          idxQuota > idxAside && idxSupport > idxQuota,
          'Hạn mức sử dụng renders at top of <aside> above Chuyên viên hỗ trợ trực tiếp: Huỳnh Kiến Cẩm'
        );
        assert.doesNotMatch(html, /data-tour="quick-setup"/, 'Khởi tạo nhanh must disappear when 5/5 steps complete');

        const quotaCard = html.slice(idxQuota, idxSupport);
        assert.match(quotaCard, />Hạn mức sử dụng</);
        assert.ok(quotaCard.includes(getTierDisplayName('plus')), 'Plan tier display name must appear in Hạn mức sử dụng header');

        const expectedMeterLabels = [
          'Sản phẩm &amp; NVL',
          'Đơn hàng / tháng',
          'Nhân sự đăng nhập',
          'Thiết bị đồng thời',
          'Chi nhánh',
          'Kho hàng',
          'Xuất Excel / tháng',
        ];
        for (const label of expectedMeterLabels) {
          assert.ok(quotaCard.includes(label), `Missing usage meter label "${label}" in Hạn mức sử dụng card`);
        }
        assert.match(quotaCard, /bg-amber-500/, '80% usage meter should render amber warning bar');
        assert.match(quotaCard, /bg-rose-500/, '100% usage meter should render rose exhausted bar');
        assert.match(quotaCard, /Xem chi tiết &amp; Nâng cấp gói/, 'Must include footer upgrade/detail button');
        assert.doesNotMatch(quotaCard, /[\u2190\u2192]/, 'Footer link must not contain Unicode arrows');
      } finally {
        cleanup();
      }
    });

    it('configures both buildExpensePieOption donuts with bottom horizontal legend (<=24 chars truncated, full in tooltip), center [50%,40%], radius [40%,62%], and inside labels', async () => {
      const { DashboardPage, capturedCharts, cleanup } = await loadDashboardComponent({
        initialChartTab: 'expenses',
      });
      try {
        const longExpenseName = 'Chi phí vận chuyển bao bì đóng gói đặc biệt tháng 12';
        renderToStaticMarkup(
          React.createElement(DashboardPage, {
            period: 'all',
            products: [{ id: 'PRD-555001', name: 'Cà phê', price: 30000 }],
            orders: [
              { id: 'POS-555001', total: 100000, platformFee: 22000, dateStr: '30/12/2026', paymentMethod: 'cash' },
            ],
            cashbook: [
              { id: 'TXN-555001', type: 'out', amount: 300000, category: 'Nhập hàng nguyên liệu', dateStr: '30/12/2026' },
              { id: 'TXN-555002', type: 'out', amount: 200000, category: 'Lương nhân viên', dateStr: '30/12/2026' },
              { id: 'TXN-555003', type: 'out', amount: 150000, category: 'Mặt bằng cửa hàng', dateStr: '30/12/2026' },
              { id: 'TXN-555004', type: 'out', amount: 80000, category: longExpenseName, dateStr: '30/12/2026' },
            ],
          })
        );

        assert.equal(capturedCharts.length, 2, 'Expenses tab must render 2 pie charts (group + detail)');
        for (const chart of capturedCharts) {
          const opt = chart.option;
          assert.equal(opt.legend.orient, 'horizontal');
          assert.equal(opt.legend.bottom, 0);
          assert.equal(opt.legend.left, 'center');

          const formattedLong = opt.legend.formatter(longExpenseName);
          assert.ok(formattedLong.length <= 24, `Legend formatter must truncate to <=24 chars, got ${formattedLong.length}`);
          assert.ok(formattedLong.endsWith('...'));
          assert.equal(opt.legend.formatter('Ngắn gọn'), 'Ngắn gọn');

          const tooltipHtml = opt.tooltip.formatter({ name: longExpenseName, value: 80000, percent: 12 });
          assert.ok(tooltipHtml.includes(longExpenseName), 'Tooltip must preserve full untruncated name');
          assert.ok(tooltipHtml.includes('12%'));

          const series = opt.series[0];
          assert.equal(series.type, 'pie');
          assert.deepEqual(series.center, ['50%', '40%']);
          assert.deepEqual(series.radius, ['40%', '62%']);
          assert.equal(series.label.position, 'inside');
          assert.equal(series.label.show, true);
          assert.equal(series.labelLine.show, false);
          assert.equal(series.label.formatter({ percent: 14.6 }), '15%');
          assert.equal(series.label.formatter({ percent: 4.9 }), '');
        }
      } finally {
        cleanup();
      }
    });
  });

  describe('II.4 — index.html login modal z-index, inline script syntax & Firebase-unavailable resilience', () => {
    it('compiles all inline <script> blocks cleanly via vm.Script and maintains modal z-index hierarchy', () => {
      const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
      const scripts = extractInlineScripts(html);
      assert.ok(scripts.length >= 4, `Expected multiple inline scripts in index.html, got ${scripts.length}`);
      scripts.forEach((src, idx) => {
        assert.doesNotThrow(() => new vm.Script(src, { filename: `index.inline.${idx}.js` }));
      });

      const scrollMatch = html.match(/#fdlScrollProgress\s*\{([^}]*)\}/i);
      const trialModalMatch = html.match(/\.fdl-trial-modal\s*\{([^}]*)\}/i);
      const loginModalMatch = html.match(/#fdlLoginModal\s*\{([^}]*)\}/i);
      assert.ok(scrollMatch && trialModalMatch && loginModalMatch, 'Expected scroll progress, trial modal, and login modal CSS blocks');

      const zScroll = Number((scrollMatch[1].match(/z-index\s*:\s*(\d+)/i) || [])[1]);
      const zTrial = Number((trialModalMatch[1].match(/z-index\s*:\s*(\d+)/i) || [])[1]);
      const zLogin = Number((loginModalMatch[1].match(/z-index\s*:\s*(\d+)/i) || [])[1]);

      assert.ok(zLogin > zTrial, `#fdlLoginModal z-index (${zLogin}) must exceed #fdlTrialModal (${zTrial})`);
      assert.ok(zTrial > zScroll, `#fdlTrialModal z-index (${zTrial}) must exceed #fdlScrollProgress (${zScroll})`);
      assert.match(scrollMatch[1], /pointer-events\s*:\s*none/i, '#fdlScrollProgress must not intercept clicks');

      // Ensure Firebase readiness guards exist
      assert.match(html, /firebase\.apps\s*&&\s*firebase\.apps\.length\s*>\s*0/);
      assert.match(html, /function\s+ensureFbClients\s*\(\)/);
    });

    it('binds #topLoginBtn and #fdlTrialToLoginBtn cleanly even when Firebase is unavailable or apps is empty', () => {
      for (const firebaseValue of [undefined, { apps: [] }]) {
        const harness = createIndexDomHarness({ firebaseValue });
        const topLoginBtn = harness.getEl('topLoginBtn');
        const trialToLoginBtn = harness.getEl('fdlTrialToLoginBtn');
        const trialModal = harness.getEl('fdlTrialModal');
        const loginModal = harness.getEl('fdlLoginModal');
        const loginIdInput = harness.getEl('fdlLoginIdentifier');
        const loginPassInput = harness.getEl('fdlLoginPassword');
        const loginSubmitBtn = harness.getEl('fdlLoginSubmitBtn');
        const loginError = harness.getEl('fdlLoginError');

        // 1. Clicking #topLoginBtn opens #fdlLoginModal and locks body/html scroll
        topLoginBtn.click();
        assert.equal(loginModal.classList.contains('is-open'), true, '#topLoginBtn must open #fdlLoginModal');
        assert.equal(harness.document.documentElement.style.overflow, 'hidden');
        assert.equal(harness.document.body.style.overflow, 'hidden');

        // 2. Submitting form without Firebase shows graceful inline error without throwing
        loginIdInput.value = '0938134576';
        loginPassInput.value = '123456';
        assert.doesNotThrow(() => loginSubmitBtn.click());
        assert.equal(loginError.classList.contains('is-visible'), true);
        assert.match(loginError.textContent, /Hệ thống đang kết nối lại dịch vụ đăng nhập/);

        // 3. Pressing Escape closes #fdlLoginModal and restores scroll overflow
        harness.document.dispatchEvent({ type: 'keydown', key: 'Escape' });
        assert.equal(loginModal.classList.contains('is-open'), false);
        assert.equal(harness.document.documentElement.style.overflow, '');
        assert.equal(harness.document.body.style.overflow, '');

        // 4. Switching from #fdlTrialModal via #fdlTrialToLoginBtn closes trial modal and opens login modal
        trialModal.classList.add('is-open');
        harness.window.__FDL_TRIAL_WIZARD_ACTIVE__ = true;
        trialToLoginBtn.click();
        assert.equal(trialModal.classList.contains('is-open'), false, '#fdlTrialToLoginBtn must close #fdlTrialModal');
        assert.equal(loginModal.classList.contains('is-open'), true, '#fdlTrialToLoginBtn must open #fdlLoginModal');
        assert.equal(harness.window.__FDL_TRIAL_WIZARD_ACTIVE__, false);
      }
    });
  });

  describe('III.1 & III.3 — /admin white root cards, #waOrgSubModeWrap removal, node --check, & 29 L1 structured featureRecords', () => {
    it('passes node --check admin.js and enforces clean white root cards without #waOrgSubModeWrap', () => {
      assert.doesNotThrow(() => {
        execFileSync(process.execPath, ['--check', ADMIN_JS_PATH], { cwd: REPO_ROOT, stdio: 'pipe' });
      }, 'admin.js must pass node --check');

      const adminHtml = fs.readFileSync(ADMIN_HTML_PATH, 'utf8');
      const rootCssMatch = adminHtml.match(/^\s*\.wa-org-card\.is-root\s*\{([^}]*)\}/im);
      assert.ok(rootCssMatch, 'admin.html must define .wa-org-card.is-root');
      assert.match(rootCssMatch[1], /background\s*:\s*#ffffff/i);
      assert.match(rootCssMatch[1], /border\s*:\s*1px\s+solid\s+#e2e8f0/i);
      assert.doesNotMatch(rootCssMatch[1], /gradient|#bbf7d0/i);
      assert.doesNotMatch(adminHtml, /\.wa-org-card\.is-root::before/i);
      assert.doesNotMatch(adminHtml, /waOrgSubModeWrap/);
    });

    it('exposes structured featureRecords with moduleId and status across all 29 L1 industries in shared-catalog.js', () => {
      const code = fs.readFileSync(SHARED_CATALOG_PATH, 'utf8');
      const ctx = { window: {} };
      vm.runInNewContext(code, ctx, { filename: 'shared-catalog.js' });
      const catalog = ctx.window.FILEDILAM_SHARED_CATALOG;

      assert.equal(catalog.industries.length, 29);
      for (const l1 of INDUSTRY_CATEGORIES_L1) {
        const entry = catalog.industries.find((x) => x.id === l1.id && x.indCode === l1.indCode);
        assert.ok(entry, `shared-catalog.js missing ${l1.id} (${l1.indCode})`);
        assert.ok(Array.isArray(entry.featureRecords) && entry.featureRecords.length >= 8);
        for (const rec of entry.featureRecords) {
          assert.ok(typeof rec.moduleId === 'string' && rec.moduleId.length > 0);
          assert.ok(rec.status === 'done' || rec.status === 'plan');
        }
      }
    });
  });

  describe('III.2 — /pos/ redirect preservation, IND- resolution, and 150–200 record 8-Core datasets', () => {
    it('preserves window.location.search and window.location.hash in pos/index.html', () => {
      const html = fs.readFileSync(POS_REDIRECT_HTML_PATH, 'utf8');
      assert.match(html, /window\.location\.search/);
      assert.match(html, /window\.location\.hash/);
      assert.match(html, /window\.location\.replace\(['"]\/['"]\s*\+\s*\(window\.location\.search/);
    });

    it('resolves IND-482910 -> retail_fnb and IND-594820 -> restaurant and seeds 150–200 8-Core records with all 5 expense groups and isDemoRecordId coverage', () => {
      assert.equal(resolveIndustryPreset('IND-482910').id, 'retail_fnb');
      assert.equal(resolveIndustryPreset('IND-594820').id, 'restaurant');

      for (const id of ['retail_fnb', 'restaurant']) {
        const ds = getDemoDataset(id);
        const extra = getExtraDemoCollections(id);

        const groups = [
          ['product', ds.products],
          ['order', ds.orders],
          ['cashbook', ds.cashbook],
          ['partner', extra.partners],
          ['stockIn', ds.stockIns],
          ['staff', ds.staff],
          ['shift', ds.shifts],
          ['attendance', ds.attendance],
          ['booking', extra.bookings],
          ['combo', extra.combos],
          ['promotion', extra.promotions],
        ];

        let total = 0;
        for (const [kind, rows] of groups) {
          assert.ok(Array.isArray(rows) && rows.length > 0, `${id} ${kind} must be non-empty`);
          total += rows.length;
          for (const row of rows) {
            assert.equal(isDemoRecordId(row.id, kind), true, `${id} ${kind} id ${row.id} must pass isDemoRecordId`);
          }
        }
        assert.ok(total >= 150 && total <= 200, `${id} total seeded records must be 150..200, got ${total}`);

        // Verify SUP-910xxx, PRM-910xxx, CMB-910xxx explicitly exist and pass isDemoRecordId
        assert.ok(extra.partners.some((p) => /^SUP-910\d{3}$/.test(p.id) && isDemoRecordId(p.id, 'partner')));
        assert.ok(extra.promotions.some((p) => /^PRM-910\d{3}$/.test(p.id) && isDemoRecordId(p.id, 'promotion')));
        assert.ok(extra.combos.some((c) => /^CMB-910\d{3}$/.test(c.id) && isDemoRecordId(c.id, 'combo')));

        // Verify all 5 expense groups are populated across out cashbook + platformFee orders
        const outEntries = ds.cashbook.filter((c) => c.type === 'out');
        const cats = outEntries.map((c) => `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''}`.toLowerCase());
        assert.ok(cats.some((t) => t.includes('nhập hàng') || t.includes('ncc')));
        assert.ok(cats.some((t) => t.includes('lương') || t.includes('nhân viên')));
        assert.ok(cats.some((t) => t.includes('mặt bằng') || t.includes('thuê')));
        assert.ok(
          cats.some((t) => t.includes('phí sàn') || t.includes('chiết khấu kênh') || t.includes('shopee') || t.includes('tiktok')) ||
            ds.orders.some((o) => Number(o.platformFee || 0) > 0)
        );
        assert.ok(
          cats.some(
            (t) =>
              !t.includes('nhập hàng') &&
              !t.includes('ncc') &&
              !t.includes('lương') &&
              !t.includes('nhân viên') &&
              !t.includes('mặt bằng') &&
              !t.includes('thuê') &&
              !t.includes('phí sàn') &&
              !t.includes('chiết khấu kênh')
          )
        );
      }
    });
  });
});
