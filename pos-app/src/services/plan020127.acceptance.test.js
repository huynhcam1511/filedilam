import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import {
  PLAN_LIMITS,
  PLAN_PRICING,
  applyAddonsToLimits,
} from './quota.js';
import { resolveIndustryPreset } from './industryPresets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function readPosFile(relPath) {
  return fs.readFileSync(path.join(POS_APP_ROOT, 'src', relPath), 'utf8');
}

async function loadStubbedModule(relPathFromSrc, { captureCharts = null, stateOverrides = null } = {}) {
  globalThis.__fdlPlan0201Hooks = {
    React,
    LucideAll,
    captureCharts,
    stateOverrides,
  };

  const stubPlugin = {
    name: 'plan020127-comp-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p0201' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p0201' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p0201' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p0201' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p0201' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p0201' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'p0201' }));
      if (captureCharts) {
        build.onResolve({ filter: /^\.\.\/components\/EChartBox$/ }, () => ({
          path: 'echartbox-stub',
          namespace: 'p0201',
        }));
      }

      build.onLoad({ filter: /^react-stub$/, namespace: 'p0201' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'useState'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPlan0201Hooks.React;
            export default R;
            ${reexports}
            export function useState(init) {
              const overrides = globalThis.__fdlPlan0201Hooks?.stateOverrides;
              if (overrides && Object.prototype.hasOwnProperty.call(overrides, init)) {
                return R.useState(overrides[init]);
              }
              return R.useState(init);
            }
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p0201' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'icons'
        );
        const lines = iconKeys.map(
          (k) => `export const ${k} = (props) => React.createElement('span', { 'data-icon': '${k}', className: props?.className });`
        );
        return { contents: `import React from 'react';\n${lines.join('\n')}`, loader: 'js' };
      });

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p0201' }, () => ({
        contents: `
          export const db = { __mem: true };
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p0201' }, () => ({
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

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p0201' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {}, sheet_to_json: () => [] }; export const read = () => ({ SheetNames: [], Sheets: {} }); export const writeFile = () => {};',
        loader: 'js',
      }));

      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p0201' }, () => ({
        contents: `
          export const graphic = { LinearGradient: function LinearGradient(_x0, _y0, _x1, _y1, stops) { this.stops = stops; } };
          export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {}, on: () => {}, off: () => {}, isDisposed: () => false });
          export const getInstanceByDom = () => null;
          export const registerMap = () => {};
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'p0201' }, () => ({
        contents: 'export default { toDataURL: async () => "data:image/png;base64," }; export const toDataURL = async () => "data:image/png;base64,";',
        loader: 'js',
      }));

      if (captureCharts) {
        build.onLoad({ filter: /^echartbox-stub$/, namespace: 'p0201' }, () => ({
          contents: `
            const R = globalThis.__fdlPlan0201Hooks.React;
            export default function EChartBoxStub(props) {
              globalThis.__fdlPlan0201Hooks.captureCharts.push(props);
              return R.createElement('div', { 'data-echart-stub': '1', className: props?.className });
            }
          `,
          loader: 'js',
        }));
      }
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
      delete globalThis.__fdlPlan0201Hooks;
    },
  };
}

// =========================================================================
// PHASE I — Topbar, Sidebar, AccountPopover & Dashboard (I.1–I.9)
// =========================================================================
describe('PLAN 020127 — PHASE I: Shell, AccountPopover & Dashboard (I.1–I.9)', () => {
  it('I.2, I.7, I.9: syncs TopNavBar [☰ MENU] & SidebarNav compact state, removes Sidebar Thiết lập & Settings Lịch sử cập nhật, and renders unified AccountPopover', async () => {
    const { mod: topMod, cleanup: topCleanup } = await loadStubbedModule('components/TopNavBar.jsx');
    try {
      const TopNavBar = topMod.default;
      const collapsedHtml = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          preset: resolveIndustryPreset('retail_fnb'),
          tab: 'dashboard',
          roleMode: 'owner',
          enableKitchenFlow: true,
          sidebarCollapsed: true,
          sidebarHoverExpanded: false,
        })
      );
      assert.match(collapsedHtml, /w-14/);
      assert.match(collapsedHtml, /opacity-0 w-0">MENU</);

      const hoverExpandedHtml = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          preset: resolveIndustryPreset('retail_fnb'),
          tab: 'dashboard',
          roleMode: 'owner',
          enableKitchenFlow: true,
          sidebarCollapsed: true,
          sidebarHoverExpanded: true,
        })
      );
      assert.match(hoverExpandedHtml, /w-56/);
      assert.match(hoverExpandedHtml, /opacity-100">MENU</);
      assert.doesNotMatch(hoverExpandedHtml, />Hỗ trợ</);
    } finally {
      topCleanup();
    }

    const { mod: sideMod, cleanup: sideCleanup } = await loadStubbedModule('components/SidebarNav.jsx');
    try {
      const SidebarNav = sideMod.default;
      const compactHtml = renderToStaticMarkup(
        React.createElement(SidebarNav, {
          tab: 'dashboard',
          collapsed: true,
          roleMode: 'owner',
          user: { uid: 'u1', email: 'owner@gmail.com' },
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(compactHtml, /w-14 z-40/);
      assert.match(compactHtml, /pl-\[14px\] pr-2\.5/);
      assert.match(compactHtml, /duration-300/);
      assert.doesNotMatch(compactHtml, />Thiết lập</);
    } finally {
      sideCleanup();
    }

    // I.7, VI.18, VI.19: AccountPopover renders open state cleanly with Header, 2-row Quota Summary, 3-Portal Pill, Cài đặt, Trợ giúp (no Cá nhân hóa / Hồ sơ & Tài khoản)
    const { mod: popMod, cleanup: popCleanup } = await loadStubbedModule('components/AccountPopover.jsx', {
      stateOverrides: { false: true },
    });
    try {
      const AccountPopover = popMod.default;
      const popHtml = renderToStaticMarkup(
        React.createElement(AccountPopover, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          displayName: 'Kiến Cẩm',
          cleanIdentity: 'owner@gmail.com',
          avatarInitials: 'KC',
          planSummary: { name: 'Miễn phí' },
          quotaSummary: {
            label: 'Sản phẩm & nguyên liệu',
            ratioText: '50 / 200',
            pct: 25,
            items: [
              { key: 'products', label: 'Sản phẩm & nguyên liệu', ratioText: '50 / 200', pct: 25 },
              { key: 'orders', label: 'Đơn bán trong tháng', ratioText: '0 / 1.500', pct: 0 },
            ],
          },
          roleMode: 'owner',
          roleLabel: 'Chủ tiệm',
          activePortal: 'management',
          canEnterManagement: true,
          canAccessPos: true,
          canAccessKitchen: true,
          onOpenPricing: () => {},
          onOpenWhatsNew: () => {},
          onSignOut: () => {},
        })
      );
      assert.match(popHtml, /Gói Miễn phí • Chủ tiệm/);
      assert.match(popHtml, /Sản phẩm &amp; nguyên liệu/);
      assert.match(popHtml, /50 \/ 200/);
      assert.match(popHtml, /Đơn bán trong tháng/);
      assert.match(popHtml, /0 \/ 1\.500/);
      assert.match(popHtml, /Quản lý/);
      assert.match(popHtml, /POS/);
      assert.match(popHtml, /Bếp/);
      assert.doesNotMatch(popHtml, /Đang mở/);
      assert.match(popHtml, /Nâng cấp gói/);
      assert.doesNotMatch(popHtml, /Cá nhân hóa/);
      assert.doesNotMatch(popHtml, /Hồ sơ &amp; Tài khoản/);
      assert.match(popHtml, />Cài đặt</);
      assert.match(popHtml, /Trợ giúp/);
      assert.doesNotMatch(popHtml, /Tải xuống ứng dụng/);
      assert.match(popHtml, /UltraViewer/);
      assert.match(popHtml, /AnyDesk/);
      assert.doesNotMatch(popHtml, /Lịch sử cập nhật/);
      assert.doesNotMatch(popHtml, /Điều khoản &amp; Bảo mật/);
      assert.match(popHtml, /Đăng xuất/);
    } finally {
      popCleanup();
    }

    // I.9 & VI.1: ExtraPages Settings Hub removes Lịch sử cập nhật card and password copy
    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedModule('pages/ExtraPages.jsx');
    try {
      const SimpleSettingsPage = extraMod.SimpleSettingsPage;
      const hubHtml = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'hub',
          tier: 'free',
          limits: PLAN_LIMITS.free,
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Shop Hub Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.doesNotMatch(hubHtml, /Lịch sử cập nhật/);
      assert.doesNotMatch(hubHtml, /Theo dõi phiên bản mới của Core/);
      assert.doesNotMatch(hubHtml, /Hồ sơ cá nhân, đổi mật khẩu và quản lý thiết bị/);
    } finally {
      extraCleanup();
    }
  });

  it('Gate 2 Shard 1 regression: PosPage/App skipLegacyPwd single-prompt portal wiring & !user Guest compact Settings button on TopNavBar + PosPage', async () => {
    const { mod: topMod, cleanup: topCleanup } = await loadStubbedModule('components/TopNavBar.jsx');
    try {
      const TopNavBar = topMod.default;
      const guestTopHtml = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          user: null,
          preset: resolveIndustryPreset('retail_fnb'),
          tab: 'dashboard',
          roleMode: 'owner',
        })
      );
      assert.match(guestTopHtml, /aria-label="Cài đặt"[^>]*title="Cài đặt"/);
      assert.match(guestTopHtml, />Đăng ký</);
    } finally {
      topCleanup();
    }

    const { mod: posMod, cleanup: posCleanup } = await loadStubbedModule('pages/PosPage.jsx');
    try {
      const PosPage = posMod.default;
      const guestPosHtml = renderToStaticMarkup(
        React.createElement(PosPage, {
          user: null,
          wsId: 'demo',
          products: [],
          categories: [],
          tier: 'free',
          limits: PLAN_LIMITS.free,
          roleMode: 'owner',
          onGoSettings: () => {},
        })
      );
      assert.match(guestPosHtml, /aria-label="Cài đặt"[^>]*title="Cài đặt"/);
      assert.match(guestPosHtml, />Đăng ký</);
    } finally {
      posCleanup();
    }

    const posSrc = readPosFile('pages/PosPage.jsx');
    assert.match(posSrc, /onGoManagement=\{\(\) => \(onExitPos \? onExitPos\(\) : onSwitchTab\?\.\('dashboard'\)\)\}/);
    assert.match(posSrc, /onGoKitchen=\{\(\) => \(onGoKitchen \? onGoKitchen\(\) : onSwitchTab\?\.\('kitchen'\)\)\}/);

    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /const openSubscriptionFullscreen = \(planId = '', opts = \{\}\) =>/);
    assert.match(appSrc, /skipLegacyPwd:\s*Boolean\(opts\?\.skipLegacyPwd\)/);
    assert.match(appSrc, /onOpenPricing=\{\(planId\) => openSubscriptionFullscreen\(planId,\s*\{\s*skipLegacyPwd:\s*true\s*\}\)\}/);
  });

  it('I.1, I.3, I.4, I.5, I.6, I.7, I.8: DashboardPage single-line support, 5-KPI col-span, Treemap %, Waterfall dash+markLine, trial_warning & liveFeed filters', async () => {
    const capturedCharts = [];
    const { mod: dashMod, cleanup } = await loadStubbedModule('pages/DashboardPage.jsx', {
      captureCharts: capturedCharts,
    });
    try {
      const DashboardPage = dashMod.default;
      const now = Date.now();
      const dayMs = 86400000;
      const baseProps = {
        period: 'all',
        tier: 'free',
        limits: PLAN_LIMITS.free,
        onOpenPricing: () => {},
        workspace: {
          shopName: 'Quán Trà Sữa Test',
          province: 'TP. Hồ Chí Minh',
          bankBin: '970422',
          accountNo: '0123456789',
        },
        products: [
          { id: 'PRD-100001', name: 'Trà sữa', category: 'Đồ uống', price: 35000, cost: 12000 },
          { id: 'PRD-100002', name: 'Bánh flan', category: 'Tráng miệng', price: 20000, cost: 8000 },
        ],
        staffList: [
          { id: 'EMP-100001', name: 'NV 1', loginEnabled: true },
          { id: 'EMP-100002', name: 'NV 2', loginEnabled: true },
        ],
        orders: [
          {
            id: 'POS-100001',
            total: 90000,
            dateStr: '30/12/2026',
            timeStr: '09:15',
            paymentMethod: 'cash',
            items: [
              { id: 'PRD-100001', name: 'Trà sữa', qty: 2, price: 35000 },
              { id: 'PRD-100002', name: 'Bánh flan', qty: 1, price: 20000 },
            ],
          },
        ],
        cashbook: [
          { id: 'TXN-100001', type: 'out', amount: 50000, category: 'Mua đá', dateStr: '30/12/2026', timeStr: '10:00' },
        ],
        stockIns: [
          { id: 'STK-100001', total: 120000, supplierName: 'NCC Sữa', dateStr: '30/12/2026', timeStr: '08:30' },
        ],
      };

      // 1. Early trial with < 80% usage: Hạn mức sử dụng card hidden (I.7)
      const htmlEarly = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 2 * dayMs },
        })
      );
      assert.doesNotMatch(htmlEarly, /data-tour="dash-quota"/);

      // 2. Trial warning (days 5-7 of 7-day trial): single-line quota bar, over-limit hint, Nâng cấp CTA (I.6 + VI.12)
      capturedCharts.length = 0;
      const htmlWarning = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          staffCount: 2,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 5 * dayMs },
        })
      );

      // I.1 & VI.4
      assert.match(htmlWarning, /class="[^"]*text-\[11px\] font-semibold[^"]*whitespace-nowrap[^"]*">\s*Chuyên viên Hỗ trợ: Huỳnh Kiến Cẩm/);
      // I.3 & VI.3: unified 4-col KPI grids with clean financial metrics
      assert.match(htmlWarning, /grid-cols-2 lg:grid-cols-4/);
      assert.match(htmlWarning, /Thực thu|Giá vốn/);
      assert.doesNotMatch(htmlWarning, /md:grid-cols-3 xl:grid-cols-5/);
      // VI.12: Dashboard right column no longer embeds dash-quota (moved under TopNavBar in App.jsx)
      assert.doesNotMatch(htmlWarning, /data-tour="dash-quota"/);
      const appSrcQuota = readPosFile('App.jsx');
      assert.match(appSrcQuota, /data-tour="dash-quota"/);
      assert.match(appSrcQuota, /Dùng thử còn \$\{trialState\.daysLeft\} ngày/);
      // I.8 & VI.4: liveFeed quick filters + 2-row compact + semantic amount tones
      assert.match(htmlWarning, />Tất cả</);
      assert.match(htmlWarning, />Bán</);
      assert.match(htmlWarning, />Chi</);
      assert.match(htmlWarning, />Kho</);
      assert.match(htmlWarning, /text-emerald-700/);
      assert.match(htmlWarning, /vừa bán đơn/);

      // I.4 & I.5: Waterfall & Treemap chart options
      const wfChart = capturedCharts.find((c) => c.option?.series?.some((s) => s.stack === 'waterfall'));
      const tmChart = capturedCharts.find((c) => c.option?.series?.[0]?.type === 'treemap');
      assert.ok(wfChart && tmChart);
      const wfBar = wfChart.option.series.find((s) => s.name === 'Dòng tiền Lãi/Lỗ');
      assert.equal(wfBar.data[3].value, '-', 'Zero payrollAndRent step must render as "-" with markLine');
      assert.ok(wfBar.markLine?.data?.length >= 5);
      assert.equal(wfBar.data[5].label.show, true);
      assert.match(tmChart.option.series[0].label.formatter({ name: 'Đồ uống', value: 24000 }), /\(\d+%\)/);
    } finally {
      cleanup();
    }
  });
});

// =========================================================================
// PHASE II — Pricing, Quotas, 4 Add-ons & 2-Step Checkout (II.1–II.4)
// =========================================================================
describe('PLAN 020127 — PHASE II: Quotas, 4 Add-ons & 2-Step Checkout (II.1–II.4)', () => {
  it('II.1 & II.2: enforces updated PLAN_LIMITS, extraManagers add-on math, tier cards, 4 add-on cards & II.3 sticky comparison table', async () => {
    const quotaExpectations = [
      ['free', { maxStaff: 1, maxManagers: 0, maxBranches: 1, maxWarehouses: 1 }],
      ['go', { maxStaff: 4, maxManagers: 0, maxBranches: 1, maxWarehouses: 1 }],
      ['plus', { maxStaff: 14, maxManagers: 4, maxBranches: 1, maxWarehouses: 2 }],
      ['pro', { maxStaff: 38, maxManagers: 8, maxBranches: 2, maxWarehouses: 3 }],
    ];
    for (const [tierKey, expected] of quotaExpectations) {
      for (const [prop, val] of Object.entries(expected)) {
        assert.equal(PLAN_LIMITS[tierKey][prop], val, `${tierKey}.${prop} must equal ${val}`);
      }
    }

    assert.equal(PLAN_PRICING.free, 0);
    assert.equal(PLAN_PRICING.go, 29000);
    assert.equal(PLAN_PRICING.plus, 49000);
    assert.equal(PLAN_PRICING.pro, 99000);

    const pricingSrcCheck = readPosFile('components/PricingSection.jsx');
    assert.match(pricingSrcCheck, /addon_branch:\s*\{\s*'3month':\s*87000,\s*'6month':\s*174000,\s*yearly:\s*348000\s*\}/);
    assert.match(pricingSrcCheck, /addon_warehouse:\s*\{\s*'3month':\s*57000,\s*'6month':\s*114000,\s*yearly:\s*228000\s*\}/);
    assert.match(pricingSrcCheck, /addon_manager:\s*\{\s*'3month':\s*45000,\s*'6month':\s*90000,\s*yearly:\s*180000\s*\}/);
    assert.match(pricingSrcCheck, /addon_staff:\s*\{\s*'3month':\s*27000,\s*'6month':\s*54000,\s*yearly:\s*108000\s*\}/);

    const boosted = applyAddonsToLimits(PLAN_LIMITS.go, {
      extraBranches: 1,
      extraWarehouses: 2,
      extraManagers: 1,
      extraStaff: 3,
    });
    assert.equal(boosted.maxBranches, 2);
    assert.equal(boosted.maxWarehouses, 3);
    assert.equal(boosted.maxManagers, 1);
    assert.equal(boosted.maxStaff, 8); // 4 base + 3 extraStaff + 1 extraManager

    const { mod: pricingMod, cleanup } = await loadStubbedModule('components/PricingSection.jsx');
    try {
      const PricingSection = pricingMod.default;
      const html = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          user: { uid: 'u1', email: 'shop@gmail.com' },
          workspace: { shopName: 'Shop Pricing' },
        })
      );

      assert.doesNotMatch(html, /Gói hiện tại: Miễn phí/);
      assert.match(html, /Đang dùng/);
      assert.doesNotMatch(html, /1 Chủ \+/);
      assert.match(html, /Đăng ký gói Cơ bản/);
      assert.match(html, /Đăng ký gói Nâng cao/);
      assert.match(html, /Đăng ký gói Chuyên nghiệp/);
      assert.match(html, /Tất cả quyền lợi của gói Miễn phí, cùng với:/);
      assert.match(html, /4 Quản lý \+ 10 Nhân viên • 1 Chi nhánh • 2 Kho/);
      assert.match(html, /8 Quản lý \+ 30 Nhân viên • 2 Chi nhánh • 3 Kho/);

      // II.2: 4 Add-on cards
      assert.match(html, /\+29k\/tháng/);
      assert.match(html, /\+19k\/tháng/);
      assert.match(html, /\+15k\/tháng/);
      assert.match(html, /\+9k\/tháng/);

      // II.3 & VI.20 & VI.22 & VI.23: Sticky comparison wrapper & plain Vietnamese rows
      assert.match(html, /overflow-x-auto lg:overflow-visible/);
      assert.match(html, /border-separate border-spacing-0/);
      assert.doesNotMatch(html, /max-h-\[72vh\] overflow-auto/);
      assert.match(html, /Màn hình bếp \/ pha chế &amp; Đặt món qua mã QR/);
      assert.match(html, /Lịch hẹn theo giờ &amp; Thẻ liệu trình nhiều buổi/);
      assert.match(html, /Quản lý lô, hạn sử dụng &amp; Phiếu bảo hành/);
      assert.match(html, /Chuyển hàng giữa các kho &amp; chi nhánh/);
      assert.match(html, /Thời gian lưu trữ &amp; tra cứu lịch sử/);
    } finally {
      cleanup();
    }
  });

  it('II.4: AnimatedNumber bounds integer rounding, PricingSection Step 1 Order & Step 2 Payment split', async () => {
    const animSrc = readPosFile('components/AnimatedNumber.jsx');
    assert.match(animSrc, /Math\.max\(minBound,\s*Math\.min\(maxBound,\s*nextVal\)\)/);
    assert.match(animSrc, /if \(isIntegerTarget\)\s*\{\s*nextVal = Math\.round\(nextVal\);/);

    const { mod: pricingMod, cleanup } = await loadStubbedModule('components/PricingSection.jsx');
    try {
      const PricingSection = pricingMod.default;
      const htmlStep1 = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          initialPlanId: 'plus_6month',
          user: { uid: 'u1', email: 'owner@gmail.com' },
          workspace: { shopName: 'Shop Checkout' },
        })
      );

      // Single Quay lại bảng giá button
      assert.equal((htmlStep1.match(/Quay lại bảng giá/g) || []).length, 1);
      assert.match(htmlStep1, /1\. Đơn hàng/);
      assert.match(htmlStep1, /2\. Thanh toán/);
      assert.match(htmlStep1, />Số tháng</);
      assert.match(htmlStep1, /id="fdl-checkout-invoice-email"/);
      assert.doesNotMatch(htmlStep1, /id="fdl-checkout-invoice-email"[^>]*readonly/i);
      assert.doesNotMatch(htmlStep1, /Ngành áp dụng/);
      assert.match(htmlStep1, />Tiếp tục thanh toán</);
      assert.doesNotMatch(htmlStep1, /Tự động mở khóa sau 3–10 giây/);
    } finally {
      cleanup();
    }

    const pricingSrc = readPosFile('components/PricingSection.jsx');
    assert.match(pricingSrc, /function formatVnd\(n\)\s*\{\s*return `\$\{Math\.round\(Number\(n\) \|\| 0\)\.toLocaleString\('vi-VN'\)\}đ`;\s*\}/);
    assert.match(pricingSrc, /Chuyển khoản thủ công/);
    assert.match(pricingSrc, /Quay lại đơn hàng/);
  });
});

// =========================================================================
// PHASE III — /ecom, /admin & 100% Google Sign-In Unification (III.1–III.4)
// =========================================================================
describe('PLAN 020127 — PHASE III: /ecom, /admin & 100% Google Sign-In (III.1–III.4)', () => {
  it('III.1: storefront.js prevents stale price / hidden product flash before Firestore loads', () => {
    const sf = readRepoFile('storefront.js');
    assert.match(sf, /var isFirestoreProductsLoaded = false;/);
    assert.match(sf, /if \(!isFirestoreProductsLoaded\)[\s\S]{0,200}product-card-skeleton/);
    assert.match(sf, /function isProductHidden\(product\)[\s\S]{0,220}product\.hidden === true[\s\S]{0,120}product\.is_hidden === true/);
  });

  it('III.2 & III.4: admin.js deduplicates phone/email contact strings and manages 2-state 29-industry visibility', () => {
    const adminJs = readRepoFile('admin.js');
    assert.doesNotThrow(() => {
      execFileSync(process.execPath, ['--check', path.join(REPO_ROOT, 'admin.js')], { stdio: 'pipe' });
    });

    // Extract formatAdminUserIdentity + formatUniqueContactParts and verify deduplication
    const fnMatch = adminJs.match(/function formatAdminUserIdentity[\s\S]*?\r?\n\}\r?\nfunction formatUniqueContactParts[\s\S]*?\r?\n\}/);
    assert.ok(fnMatch, 'admin.js must define formatUniqueContactParts');
    const ctx = {};
    vm.runInNewContext(`${fnMatch[0]}; this.__fn = formatUniqueContactParts;`, ctx);
    assert.equal(ctx.__fn('0938134576@phone.filedilam.vn', '0938134576'), '0938134576');
    assert.equal(ctx.__fn('owner@gmail.com', '0938134576'), 'owner@gmail.com • 0938134576');

    assert.match(adminJs, /btn-wa-ind-visibility/);
    assert.match(adminJs, /Đang mở/);
    assert.match(adminJs, /Đang ẩn/);
    assert.match(adminJs, /#34d399/);
    assert.match(adminJs, /rgba\(252, 211, 77, 0\.8\)/);
    assert.match(adminJs, /visibleIndustryIds/);
  });

  it('III.3 & III.4: LoginPage supports 2-step Gmail/Password + Google Sign-In, HrPages & IndustryPicker enforce visibleIndustryIds filtering', async () => {
    // LoginPage: 2-step Gmail -> Password + Google Sign-In + Reset Password (no SĐT)
    const { mod: loginMod, cleanup: loginCleanup } = await loadStubbedModule('pages/LoginPage.jsx');
    try {
      const LoginPage = loginMod.default;
      const html = renderToStaticMarkup(React.createElement(LoginPage, {}));
      assert.match(html, /Tiếp tục với Google/);
      assert.match(html, /id="login-email"/);
      assert.doesNotMatch(html, /Nhập SĐT/);
      const loginSrc = readPosFile('pages/LoginPage.jsx');
      assert.match(loginSrc, /verifyPasswordResetCode/);
      assert.match(loginSrc, /confirmPasswordReset/);
      assert.match(loginSrc, /Quên mật khẩu\?/);
    } finally {
      loginCleanup();
    }

    // HrPages: passwordless Gmail invite (no Mật khẩu khởi tạo)
    const hrSrc = readPosFile('pages/HrPages.jsx');
    assert.doesNotMatch(hrSrc, /Mật khẩu khởi tạo/);
    assert.doesNotMatch(hrSrc, /needsInitialPassword/);
    assert.match(hrSrc, /Vui lòng nhập Gmail hợp lệ của nhân viên/);

    // App.jsx: auto-claims pending staff invite on Google Sign-In
    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /\/api\/webapp\/accept-staff-invite/);

    // IndustryPicker: respects visibleIndustryIds while keeping custom option
    const { mod: ipMod, cleanup: ipCleanup } = await loadStubbedModule('components/IndustryPicker.jsx');
    try {
      const IndustryPicker = ipMod.default;
      const htmlFiltered = renderToStaticMarkup(
        React.createElement(IndustryPicker, {
          value: 'retail_fnb',
          visibleIndustryIds: ['retail_fnb', 'retail_general'],
        })
      );
      assert.match(htmlFiltered, /Cà phê, Trà sữa/);
      assert.doesNotMatch(htmlFiltered, /Cưới hỏi, Studio/);
      assert.match(htmlFiltered, /Ngành khác \(tự nhập\)/);
    } finally {
      ipCleanup();
    }
  });
});

// =========================================================================
// PHASE IV — Power BI Storytelling Reports (IV.1–IV.8)
// =========================================================================
describe('PLAN 020127 — PHASE IV: Power BI Metrics, Freemium Gating, 7 Tabs & Cross-Filtering (IV.1–IV.8)', () => {
  const sampleProducts = [
    { id: 'PRD-1', name: 'Cà phê muối', category: 'Đồ uống', price: 35000, cost: 10000, stock: 50, minStock: 10 },
    { id: 'PRD-2', name: 'Bánh sừng bò', category: 'Bánh ngọt', price: 45000, cost: 20000, stock: 0, minStock: 5 },
  ];
  const sampleOrders = [
    {
      id: 'POS-1',
      total: 115000,
      subtotal: 115000,
      paidAmount: 115000,
      paymentMethod: 'vietqr',
      channel: 'Tại quầy',
      customerId: 'CUST-1',
      customerName: 'Chị Lan',
      dateStr: '15/12/2026',
      timeStr: '09:30',
      items: [
        { id: 'PRD-1', name: 'Cà phê muối', qty: 2, price: 35000 },
        { id: 'PRD-2', name: 'Bánh sừng bò', qty: 1, price: 45000 },
      ],
    },
    {
      id: 'POS-2',
      total: 70000,
      subtotal: 70000,
      paidAmount: 70000,
      paymentMethod: 'cash',
      channel: 'Bán Online',
      customerId: 'CUST-1',
      customerName: 'Chị Lan',
      dateStr: '28/12/2026',
      timeStr: '14:20',
      items: [{ id: 'PRD-1', name: 'Cà phê muối', qty: 2, price: 35000 }],
    },
    {
      id: 'POS-3',
      total: 45000,
      subtotal: 45000,
      status: 'cancelled',
      dateStr: '29/12/2026',
      items: [{ id: 'PRD-2', name: 'Bánh sừng bò', qty: 1, price: 45000 }],
    },
  ];
  const sampleCashbook = [
    { id: 'TXN-1', type: 'out', amount: 30000, category: 'Mặt bằng', isRecurring: true, dateStr: '01/12/2026' },
    { id: 'TXN-2', type: 'out', amount: 20000, category: 'Lương nhân viên', dateStr: '15/12/2026' },
  ];
  const sampleShifts = [
    { id: 'SHF-1', staffName: 'Thu ngân A', openingCash: 500000, cashSales: 70000, diff: -5000, dateStr: '28/12/2026' },
  ];

  it('IV.1: biMetrics computes accurate Gross/Net Margin, AOV, UPT, GMROI, DIO, Break-even, Shrinkage, Cohort & Goal Seek + cross-filtering', async () => {
    const { mod: biMod, cleanup } = await loadStubbedModule('utils/biMetrics.js');
    try {
      const {
        buildAllBiData,
        computeCohortAndRetention,
        computePeriodCoreMetrics,
        filterBiRecords,
      } = biMod;
      const costMap = { 'PRD-1': 10000, 'PRD-2': 20000 };
      const anchor = new Date(2026, 11, 29);
      const core = computePeriodCoreMetrics({
        orders: sampleOrders,
        cashbook: sampleCashbook,
        shifts: sampleShifts,
        products: sampleProducts,
        costMap,
        periodKey: '2026-12',
        anchorDate: anchor,
        daysInPeriod: 30,
      });

      assert.equal(core.validOrderCount, 2);
      assert.equal(core.netRevenue, 185000);
      assert.equal(core.cogs, 60000); // (2*10k + 1*20k) + (2*10k)
      assert.equal(core.grossProfit, 125000);
      assert.equal(core.operatingCosts, 50000);
      assert.equal(core.netProfit, 75000);
      assert.equal(Math.round(core.grossMarginPct * 10) / 10, 67.6);
      assert.equal(core.aov, 92500);
      assert.equal(core.upt, 2.5);
      assert.ok(core.gmroi > 0);
      assert.ok(core.dio > 0);
      assert.ok(core.breakEvenRevenue > 0);
      assert.ok(core.shrinkagePct > 0);

      const cohort = computeCohortAndRetention(sampleOrders, anchor);
      assert.equal(cohort.returningCustomers, 1);
      assert.equal(cohort.cohorts[0].r30, 100);

      const scopedOnline = filterBiRecords({
        orders: sampleOrders,
        products: sampleProducts,
        crossFilter: { type: 'channel', value: 'Bán Online' },
      });
      assert.equal(scopedOnline.orders.length, 1);
      assert.equal(scopedOnline.orders[0].id, 'POS-2');

      const biAll = buildAllBiData({
        orders: sampleOrders,
        cashbook: sampleCashbook,
        shifts: sampleShifts,
        products: sampleProducts,
        periodSelection: 'month',
        goalNetProfit: 15000000,
      });
      assert.ok(biAll.forecastData.goalSeek.requiredMonthlyRevenue > 0);
      assert.ok(biAll.forecastData.goalSeek.requiredDailyOrders >= 1);
      assert.equal(biAll.stockAlerts.outOfStock, 1);
      assert.equal(biAll.descriptiveStats.length, 4);
    } finally {
      cleanup();
    }
  });

  it('IV.1–IV.8 & VII.2: enforces single-tier Sidebar BI navigation, 6 distinct BI payloads, and dual Plan+Role locking', async () => {
    const { mod: biMod, cleanup: biCleanup } = await loadStubbedModule('utils/biMetrics.js');
    const { buildAllBiData } = biMod;
    const { mod: repMod, cleanup } = await loadStubbedModule('pages/ReportsCatalogPage.jsx');
    try {
      const ReportsCatalogPage = repMod.default;
      const baseProps = {
        products: sampleProducts,
        orders: sampleOrders,
        cashbook: sampleCashbook,
        shifts: sampleShifts,
        onOpenPricing: () => {},
      };

      // VII.2: 7-tab strip removed; report_revenue, report_products, report_inventory, report_promotions unlocked on Free
      for (const openTab of ['report_revenue', 'report_products', 'report_inventory', 'report_promotions']) {
        const htmlOpen = renderToStaticMarkup(
          React.createElement(ReportsCatalogPage, {
            ...baseProps,
            activeReportTab: openTab,
            tier: 'free',
            limits: PLAN_LIMITS.free,
          })
        );
        assert.doesNotMatch(htmlOpen, /data-tour="report-tabs"/, `${openTab} must remove 7-tab BI strip`);
        assert.doesNotMatch(htmlOpen, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/, `${openTab} must be unlocked on Free`);
      }

      // VII.2: report_finance & report_staff locked on Free (plan lock)
      for (const lockedTab of ['report_finance', 'report_staff']) {
        const htmlFreeLocked = renderToStaticMarkup(
          React.createElement(ReportsCatalogPage, {
            ...baseProps,
            activeReportTab: lockedTab,
            tier: 'free',
            limits: PLAN_LIMITS.free,
          })
        );
        assert.match(htmlFreeLocked, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/, `${lockedTab} must be locked on Free`);
        assert.match(htmlFreeLocked, /blur-sm pointer-events-none select-none/);

        // Role permission lock on Pro manager lacking finance/staff permission (no Upgrade CTA)
        const htmlPermLocked = renderToStaticMarkup(
          React.createElement(ReportsCatalogPage, {
            ...baseProps,
            activeReportTab: lockedTab,
            tier: 'pro',
            limits: PLAN_LIMITS.pro,
            roleMode: 'manager',
            rolePermissions: {
              manager: {
                view_reports: true,
                view_finance_reports: false,
                view_staff_reports: false,
                manage_hr: false,
              },
            },
          })
        );
        assert.match(htmlPermLocked, /Chủ tiệm cấp quyền xem báo cáo này/);
        assert.doesNotMatch(htmlPermLocked, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/);
      }

      // Plus tier (owner): report_staff unlocked with 6 distinct BI charts + tables & zero English jargon
      const htmlPlusStaff = renderToStaticMarkup(
        React.createElement(ReportsCatalogPage, {
          ...baseProps,
          activeReportTab: 'report_staff',
          tier: 'plus',
          limits: PLAN_LIMITS.plus,
          roleMode: 'owner',
        })
      );
      assert.doesNotMatch(htmlPlusStaff, /Mở khóa từ gói Nâng cao \(49k\/tháng\)/);
      assert.match(htmlPlusStaff, /Bảng Chấm công, Doanh số &amp; Hoa hồng Nhân viên/);
      assert.doesNotMatch(htmlPlusStaff, /\b(GMROI|DIO|MAPE|RFM|AOV|UPT|Cohort)\b/);
    } finally {
      cleanup();
      biCleanup();
    }

    // Verify all 6 Sidebar 1-to-1 BI views in biChartBuilders produce 4 KPIs & 6 charts with plain Vietnamese labels
    const { mod: buildersMod, cleanup: bCleanup } = await loadStubbedModule('components/charts/biChartBuilders.js');
    try {
      const biData = buildAllBiData({
        orders: sampleOrders,
        cashbook: sampleCashbook,
        shifts: sampleShifts,
        products: sampleProducts,
        periodSelection: 'month',
      });
      for (const tabId of ['report_revenue', 'report_products', 'report_inventory', 'report_promotions', 'report_finance', 'report_staff']) {
        const payload = buildersMod.buildBiPagePayload(tabId, biData);
        assert.equal(payload.kpis.length, 4, `${tabId} must return 4 KPIs`);
        assert.equal(payload.charts.length, 6, `${tabId} must return 6 charts`);
        const serializedTitles = JSON.stringify(payload.charts.map((c) => `${c.title} ${c.subtitle}`));
        assert.doesNotMatch(serializedTitles, /\b(GMROI|DIO|MAPE|RFM|AOV|UPT|Cohort)\b/);
      }
    } finally {
      bCleanup();
    }
  });
});

// =========================================================================
// PHASE V — Cost Guard & Firestore limit() Tightening (V.2–V.3)
// =========================================================================
describe('PLAN 020127 — PHASE V: Cost Guard & Firestore limit() Tightening (V.2–V.3)', () => {
  it('V.2 & V.3: passes audit:cost & audit:ui with 0 unbounded query warnings and explicit limit() across posStore, App & admin.js', () => {
    const costOut = execFileSync(process.execPath, [path.join(POS_APP_ROOT, 'scripts/audit-cost.mjs')], {
      cwd: POS_APP_ROOT,
      encoding: 'utf8',
    });
    assert.match(costOut, /Cost Guard PASS/);
    assert.doesNotMatch(costOut, /chưa có limit\(\)/);

    const uiOut = execFileSync(process.execPath, [path.join(POS_APP_ROOT, 'scripts/audit-ui.mjs')], {
      cwd: POS_APP_ROOT,
      encoding: 'utf8',
    });
    assert.match(uiOut, /UI Audit PASS: 0 vi phạm/);

    const posStoreSrc = readPosFile('services/posStore.js');
    const clearFnStart = posStoreSrc.indexOf('export async function clearWorkspaceDemoData');
    assert.ok(clearFnStart >= 0);
    const clearFnBlock = posStoreSrc.slice(clearFnStart, clearFnStart + 5000);
    assert.match(clearFnBlock, /limit\(400\)/);
    const subFnStart = posStoreSrc.indexOf('export function subscribeWorkspaceSubcollection');
    assert.ok(subFnStart >= 0);
    const subFnBlock = posStoreSrc.slice(subFnStart, subFnStart + 1400);
    assert.match(subFnBlock, /limit\(safeLimit\)/);
    assert.match(subFnBlock, /const safeLimit = Number\.isFinite\(rawLimit\) && rawLimit > 0 \? Math\.floor\(rawLimit\) : 500;/);

    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /subscribeWorkspaceSubcollection\(\s*wsId,\s*'orders'/);
    assert.match(appSrc, /subscribeWorkspaceSubcollection\(\s*wsId,\s*'cashbook'/);
    assert.match(appSrc, /collection\(db,\s*'webapp_workspaces',\s*wsId,\s*'products'\)[\s\S]{0,120}limit\(5000\)/);
    assert.match(appSrc, /collection\(db,\s*'webapp_workspaces',\s*wsId,\s*'partners'\)[\s\S]{0,120}limit\(2000\)/);
    assert.match(appSrc, /collection\(db,\s*'webapp_workspaces',\s*wsId,\s*'sessions'\)[\s\S]{0,120}limit\(100\)/);

    const adminJs = readRepoFile('admin.js');
    assert.match(adminJs, /db\.collection\('orders'\)\.orderBy\('created_at',\s*'desc'\)\.limit\(500\)\.get\(\)/);
    assert.match(adminJs, /db\.collection\('webapp_telemetry'\)\.where\('appId',\s*'==',\s*appId\)\.limit\(300\)\.get\(\)/);
  });
});
