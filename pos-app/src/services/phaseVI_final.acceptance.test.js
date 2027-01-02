import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import {
  PLAN_LIMITS,
  TRIAL_FAIR_USE_LIMITS,
  buildUsageMeters,
  computeHistoryCutoffMs,
  getEffectiveLimits,
  isWithinHistoryWindow,
  resolveTrialWindowState,
} from './quota.js';
import { evaluateStoreSetup } from './setupProgress.js';
import { isMedicalPharmacyIndustry, resolveIndustryPreset } from './industryPresets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function readPosFile(relPath) {
  return fs.readFileSync(path.join(POS_APP_ROOT, 'src', relPath), 'utf8');
}

async function loadStubbedModule(relPathFromSrc, { stateOverrides = null } = {}) {
  globalThis.__fdlPhaseVIHooks = { React, LucideAll, stateOverrides };
  const stubPlugin = {
    name: 'phase-vi-final-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'pvi' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'pvi' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'pvi' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'pvi' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'pvi' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'pvi' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'pvi' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'pvi' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'useState'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPhaseVIHooks.React;
            export default R;
            ${reexports}
            export function useState(init) {
              const overrides = globalThis.__fdlPhaseVIHooks?.stateOverrides;
              if (overrides && Object.prototype.hasOwnProperty.call(overrides, init)) {
                return R.useState(overrides[init]);
              }
              return R.useState(init);
            }
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'pvi' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'icons'
        );
        const lines = iconKeys.map(
          (k) => `export const ${k} = (props) => React.createElement('span', { 'data-icon': '${k}', className: props?.className });`
        );
        return { contents: `import React from 'react';\n${lines.join('\n')}`, loader: 'js' };
      });

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'pvi' }, () => ({
        contents: `
          export const db = { __mem: true };
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'pvi' }, () => ({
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
          export const orderBy = () => ({}); export const Timestamp = { fromMillis: (ms) => ({ toMillis: () => ms }) };
          export const arrayUnion = (...args) => args;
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

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'pvi' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {}, sheet_to_json: () => [] }; export const read = () => ({ SheetNames: [], Sheets: {} }); export const writeFile = () => {};',
        loader: 'js',
      }));

      build.onLoad({ filter: /^echarts-stub$/, namespace: 'pvi' }, () => ({
        contents: `
          export const graphic = { LinearGradient: function LinearGradient(_x0, _y0, _x1, _y1, stops) { this.stops = stops; } };
          export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {}, on: () => {}, off: () => {}, isDisposed: () => false });
          export const getInstanceByDom = () => null;
          export const registerMap = () => {};
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'pvi' }, () => ({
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
      delete globalThis.__fdlPhaseVIHooks;
    },
  };
}

describe('PLAN 020127 — PHASE VI Final Acceptance (VI.1–VI.29)', () => {
  it('VI.1 & VI.17: ExtraPages removes settings card secondary descriptions & password copy, and renders clean 7 usage meters without truncation or unlimited Free claims', async () => {
    const { mod: extraMod, cleanup } = await loadStubbedModule('pages/ExtraPages.jsx');
    try {
      const SimpleSettingsPage = extraMod.SimpleSettingsPage;
      const htmlHub = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'hub',
          tier: 'free',
          limits: PLAN_LIMITS.free,
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Tiệm Cà Phê Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.doesNotMatch(htmlHub, /Hồ sơ cá nhân, đổi mật khẩu và quản lý thiết bị/);
      assert.match(htmlHub, /Thiết lập tài khoản/);

      const htmlUsage = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'profile',
          tier: 'free',
          limits: PLAN_LIMITS.free,
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Tiệm Cà Phê Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
          productsCount: 50,
          monthlyOrdersCount: 120,
          staffCount: 1,
          devicesCount: 2,
          branchesCount: 1,
          warehousesCount: 1,
          proActionsCount: 5,
        })
      );
      assert.doesNotMatch(htmlUsage, /Không giới hạn ngày/);
      assert.match(htmlUsage, /Sản phẩm &amp; NVL/);
      assert.match(htmlUsage, /Đơn hàng \/ tháng/);
      assert.match(htmlUsage, /Nhân sự đăng nhập/);
      assert.match(htmlUsage, /Thiết bị đồng thời/);
      assert.match(htmlUsage, /Xuất Excel \/ tháng/);
    } finally {
      cleanup();
    }

    const meters = buildUsageMeters({ limits: PLAN_LIMITS.free, devicesCount: 2 });
    const devMeter = meters.find((m) => m.key === 'devices');
    assert.equal(devMeter.max, 4);
    assert.equal(devMeter.extraNote, 'Chủ tối đa 3 máy • Nhân viên 1 máy/tài khoản');
    const trialMeters = buildUsageMeters({ limits: TRIAL_FAIR_USE_LIMITS, devicesCount: 2 });
    assert.equal(trialMeters.find((m) => m.key === 'devices').max, 7);
  });

  it('VI.2 & VI.6: ReceiptModal respects open=false, WeightPricingPopover blocks cut_dose/dosage_label outside medical/pharmacy & App.jsx cleans mobile drawer on POS switch', async () => {
    const { mod: rmMod, cleanup: rmCleanup } = await loadStubbedModule('components/ReceiptModal.jsx');
    try {
      const ReceiptModal = rmMod.default;
      const closedHtml = renderToStaticMarkup(
        React.createElement(ReceiptModal, {
          open: false,
          docType: 'dosage_label',
          docData: { id: 'POS-1', items: [{ name: 'Paracetamol', qty: 1 }] },
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.equal(closedHtml, '');
    } finally {
      rmCleanup();
    }

    const { mod: wpMod, cleanup: wpCleanup } = await loadStubbedModule('modules/WeightPricingModule.jsx');
    try {
      const { WeightPricingPopover } = wpMod;
      const htmlFnb = renderToStaticMarkup(
        React.createElement(WeightPricingPopover, {
          open: true,
          initialMode: 'cut_dose',
          preset: resolveIndustryPreset('retail_fnb'),
          workspace: { industryId: 'retail_fnb', shopName: 'Tiệm Cà Phê & Bánh' },
          item: { id: 'PRD-1', name: 'Cà phê hạt', price: 250000, qty: 1 },
          product: { id: 'PRD-1', name: 'Cà phê hạt', price: 250000, unit: 'kg' },
          onClose: () => {},
          onApply: () => {},
        })
      );
      assert.doesNotMatch(htmlFnb, /Bán cắt liều/);
      assert.doesNotMatch(htmlFnb, /In Tem Liều dùng/);
      assert.doesNotMatch(htmlFnb, /In tem hướng dẫn liều dùng/);

      const htmlPharm = renderToStaticMarkup(
        React.createElement(WeightPricingPopover, {
          open: true,
          initialMode: 'cut_dose',
          preset: resolveIndustryPreset('pharmacy'),
          workspace: { industryId: 'pharmacy', shopName: 'Nhà thuốc An Tâm' },
          item: { id: 'PRD-2', name: 'Thuốc cảm', price: 5000, qty: 1 },
          product: { id: 'PRD-2', name: 'Thuốc cảm', price: 5000, unit: 'viên' },
          onClose: () => {},
          onApply: () => {},
        })
      );
      assert.match(htmlPharm, /Bán cắt liều/);
      assert.match(htmlPharm, /In Tem Liều dùng/);
      assert.doesNotMatch(htmlPharm, /In tem hướng dẫn liều dùng/);
    } finally {
      wpCleanup();
    }

    assert.equal(isMedicalPharmacyIndustry(resolveIndustryPreset('retail_fnb')), false);
    assert.equal(isMedicalPharmacyIndustry(resolveIndustryPreset('pharmacy')), true);
    assert.equal(isMedicalPharmacyIndustry(resolveIndustryPreset('medical_clinic')), true);

    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /const handleNavigateTab = \(nextTab, opts = \{\}\) => \{\s*setMobileNavOpen\(false\);/);
    assert.match(appSrc, /onGoPos=\{\(\) => \{\s*setMobileNavOpen\(false\);\s*handleNavigateTab\('pos'\);\s*\}\}/);
  });

  it('VI.3, VI.4, VI.5, VI.12, VI.13, VI.15, VI.16: DashboardPage 4-col KPIs, flush Support card, plain toggles, trial lifecycle & setupProgress address/phone recognition', async () => {
    // VI.16: setupProgress recognizes saved phone/address even with default shopName, but NOT province alone
    const stProvinceOnly = evaluateStoreSetup({
      workspace: { shopName: 'Cửa hàng của tôi', province: 'TP. Hồ Chí Minh' },
      products: [],
      orders: [],
      staffList: [],
    });
    assert.equal(stProvinceOnly.steps[0].done, false);

    const stWithAddress = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Cà Phê & Bánh', addressMeta: { address: '123 Lê Lợi' } },
      products: [],
      orders: [],
      staffList: [],
    });
    assert.equal(stWithAddress.steps[0].done, true);

    const stWithHotline = evaluateStoreSetup({
      workspace: { shopName: 'Cửa hàng của tôi', hotline: '0938134576' },
      products: [],
      orders: [],
      staffList: [],
    });
    assert.equal(stWithHotline.steps[0].done, true);

    const { mod: dashMod, cleanup } = await loadStubbedModule('pages/DashboardPage.jsx');
    try {
      const DashboardPage = dashMod.default;
      const now = Date.now();
      const dayMs = 86400000;
      const baseProps = {
        period: '7d',
        tier: 'free',
        limits: PLAN_LIMITS.free,
        onOpenPricing: () => {},
        workspace: { shopName: 'Tiệm Cà Phê Test' },
        products: [{ id: 'PRD-1', name: 'Cà phê sữa', price: 29000, cost: 10000 }],
        orders: [{ id: 'POS-1', total: 29000, dateStr: '02/01/2027', items: [{ id: 'PRD-1', qty: 1, price: 29000 }] }],
        cashbook: [],
      };

      // Skeleton VI.5
      const htmlSkeleton = renderToStaticMarkup(
        React.createElement(DashboardPage, { ...baseProps, isLoading: true })
      );
      assert.match(htmlSkeleton, /lg:grid-cols-\[minmax\(0,1fr\)_250px\] xl:grid-cols-\[minmax\(0,1fr\)_265px\]/);
      assert.match(htmlSkeleton, /grid-cols-2 lg:grid-cols-4/);

      // Early trial (day 2): NO quota bar even at high usage
      const htmlEarly = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          productsCount: 190,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 1 * dayMs },
        })
      );
      assert.doesNotMatch(htmlEarly, /data-tour="dash-quota"/);
      assert.match(htmlEarly, /Chuyên viên Hỗ trợ: Huỳnh Kiến Cẩm/);
      assert.match(htmlEarly, /lg:(?:min-)?h-\[86px\]/);
      assert.match(htmlEarly, /Chia đều tiền mặt bằng &amp; lương theo ngày/);
      assert.match(htmlEarly, /Tách tiền mua máy móc \/ sửa quán/);
      assert.doesNotMatch(htmlEarly, /Phân bổ chi phí cố định\/ngày/);
      assert.doesNotMatch(htmlEarly, /Tách Đầu tư &amp; Tài sản \(CAPEX\)/);
      assert.doesNotMatch(htmlEarly, /data-tour="quick-setup"[\s\S]*Cập nhật/);

      // Post-trial Free >= 80%: DashboardPage stays aligned; notice bar renders under TopNavBar in App.jsx
      const htmlPostWarning = renderToStaticMarkup(
        React.createElement(DashboardPage, {
          ...baseProps,
          productsCount: 180,
          activeEntitlement: { tier: 'free', trialStartedAt: now - 10 * dayMs },
        })
      );
      assert.doesNotMatch(htmlPostWarning, /data-tour="dash-quota"/);
      assert.doesNotMatch(htmlPostWarning, /[\u2190\u2192]/);
      const appSrcQuota = readPosFile('App.jsx');
      assert.match(appSrcQuota, /data-tour="dash-quota"/);
      assert.match(appSrcQuota, /Sắp đạt giới hạn/);
    } finally {
      cleanup();
    }

    const appSrc = readPosFile('App.jsx');
    const skelStart = appSrc.indexOf('aria-label="Đang tải không gian quản lý"');
    const skelEnd = appSrc.indexOf('isLocalHostDev', skelStart);
    assert.ok(skelStart >= 0 && skelEnd > skelStart);
    const skelBlock = appSrc.slice(skelStart, skelEnd);
    assert.match(skelBlock, /h-12/);
    assert.match(skelBlock, /lg:grid-cols-\[minmax\(0,1fr\)_250px\] xl:grid-cols-\[minmax\(0,1fr\)_265px\]/);
    assert.match(skelBlock, /grid-cols-2 lg:grid-cols-4/);
  });

  it('VI.7–VI.11 & VI.22–VI.25: PricingSection Checkout top bar, 2-row cycles, normalized summary table, plain Vietnamese comparison & add-ons, and Step 2 VietQR details', async () => {
    const { mod: pricingMod, cleanup } = await loadStubbedModule('components/PricingSection.jsx');
    try {
      const PricingSection = pricingMod.default;
      const htmlPlans = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          user: { uid: 'u1', email: 'owner@gmail.com' },
          workspace: { shopName: 'Shop VI' },
        })
      );
      assert.match(htmlPlans, /border-separate border-spacing-0/);
      assert.match(htmlPlans, /Lịch sử lưu trữ &amp; tra cứu 30 ngày gần nhất/);
      assert.match(htmlPlans, /Thời gian lưu trữ &amp; tra cứu lịch sử/);
      assert.match(htmlPlans, /Mở thêm 1 cửa hàng mới, quản lý chung doanh thu và đơn hàng\./);
      assert.match(htmlPlans, /Tách riêng tồn kho cho kho tổng, kho nguyên liệu hoặc từng chi nhánh\./);
      assert.match(htmlPlans, /Thêm người phụ trách coi ca, kiểm kho và xem báo cáo chi nhánh\./);
      assert.match(htmlPlans, /Thêm thu ngân hoặc nhân viên bán hàng dùng máy riêng\./);
      assert.doesNotMatch(htmlPlans, /\b(KDS|FEFO|Day Timeline|ĐVVC|NV|TK|CN)\b/);

      const htmlStep1 = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          initialPlanId: 'plus_6month',
          user: { uid: 'u1', email: 'owner@gmail.com' },
          workspace: { shopName: 'Shop VI' },
        })
      );
      assert.match(htmlStep1, /rounded-lg border border-slate-200 bg-slate-50/);
      assert.doesNotMatch(htmlStep1, /rounded-full[^"]*1\. Đơn hàng/);
      assert.match(htmlStep1, />Quay lại bảng giá</);
      assert.doesNotMatch(htmlStep1, /[\u2190\u2192]/);
      // No "+1 tháng" or ">Tặng<" in summary bonus rows
      assert.doesNotMatch(htmlStep1, />\+\d+ tháng</);
      assert.doesNotMatch(htmlStep1, />Tặng</);
      assert.match(htmlStep1, />—</);
    } finally {
      cleanup();
    }

    const pricingSrc = readPosFile('components/PricingSection.jsx');
    assert.doesNotMatch(pricingSrc, /Mở ứng dụng ngân hàng bất kỳ/);
    assert.match(pricingSrc, /BANK_OWNER/);
    assert.match(pricingSrc, /TPBank/);
  });

  it('VI.14, VI.18, VI.19, VI.26, VI.27, VI.28, VI.29: Unified AccountPopover on 3 portals, Help order + PWA hook, fixed-X Sidebar, no TopNavBar Hỗ trợ, clean KitchenPage Kanban', async () => {
    const { mod: popMod, cleanup: popCleanup } = await loadStubbedModule('components/AccountPopover.jsx', {
      stateOverrides: { false: true },
    });
    try {
      const AccountPopover = popMod.default;
      const htmlPop = renderToStaticMarkup(
        React.createElement(AccountPopover, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          displayName: 'Kiến Cẩm',
          cleanIdentity: 'owner@gmail.com',
          planSummary: {
            name: 'Miễn phí',
            topbarLabel: 'Dùng thử • Còn 4 ngày',
            trialState: { isTrialActive: true, phase: 'trial_early', trialDay: 4, daysLeft: 4 },
          },
          quotaSummary: {
            items: [
              { key: 'products', label: 'Sản phẩm & nguyên liệu', ratioText: '50 / 200', pct: 25 },
              { key: 'orders', label: 'Đơn bán trong tháng', ratioText: '10 / 1.500', pct: 1 },
            ],
          },
          activePortal: 'management',
          canEnterManagement: true,
          canAccessPos: true,
          canAccessKitchen: true,
          onOpenPricing: () => {},
          onOpenSettings: () => {},
          onOpenWhatsNew: () => {},
          onOpenFeedback: () => {},
          onInstallPwa: () => {},
          onSignOut: () => {},
        })
      );

      // VI.14: Plan label instead of Gmail in topbar trigger
      assert.match(htmlPop, /Dùng thử • Còn 4 ngày/);
      assert.doesNotMatch(htmlPop, /owner@gmail\.com/);
      // VI.12: trial_early hides 2-row quota summary
      assert.doesNotMatch(htmlPop, /Sản phẩm &amp; nguyên liệu/);
      // VI.18: Removed items
      assert.doesNotMatch(htmlPop, /Cá nhân hóa/);
      assert.doesNotMatch(htmlPop, /Hồ sơ &amp; Tài khoản/);
      // VI.19: Help menu order (4 items, no Tải xuống ứng dụng / Điều khoản & Bảo mật / Lịch sử cập nhật)
      const iBug = htmlPop.indexOf('Báo lỗi &amp; Góp ý');
      const iUltra = htmlPop.indexOf('UltraViewer');
      const iAny = htmlPop.indexOf('AnyDesk');
      const iZalo = htmlPop.indexOf('Nhắn Zalo hỗ trợ');
      assert.ok(iBug > 0 && iUltra > iBug && iAny > iUltra && iZalo > iAny);
      assert.doesNotMatch(htmlPop, /Tải xuống ứng dụng/);
      assert.doesNotMatch(htmlPop, /Cài App File Đi Làm/);
      assert.doesNotMatch(htmlPop, /Điều khoản &amp; Bảo mật/);
      assert.doesNotMatch(htmlPop, /Lịch sử cập nhật/);
    } finally {
      popCleanup();
    }

    // VI.26 & VI.27: TopNavBar & SidebarNav fixed X-axis + no Hỗ trợ button
    const { mod: topMod, cleanup: topCleanup } = await loadStubbedModule('components/TopNavBar.jsx');
    try {
      const TopNavBar = topMod.default;
      const topHtml = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          preset: resolveIndustryPreset('retail_fnb'),
          tab: 'dashboard',
          planSummary: { name: 'Miễn phí', topbarLabel: 'Gói Miễn phí 0đ' },
        })
      );
      assert.doesNotMatch(topHtml, />Hỗ trợ</);
      assert.doesNotMatch(topHtml, /owner@gmail\.com/);
      assert.match(topHtml, /Gói Miễn phí 0đ/);
      assert.match(topHtml, /Quán cà phê, trà sữa, nước ép, kem &amp; đồ uống mang đi/);
    } finally {
      topCleanup();
    }

    // VI.28 & VI.29: KitchenPage AccountPopover, unified subtitle, single dot Live, wide search, flat Kanban without duplicate status badge or pink/amber card headers
    const { mod: kitMod, cleanup: kitCleanup } = await loadStubbedModule('pages/KitchenPage.jsx');
    try {
      const KitchenPage = kitMod.default;
      const nowMs = Date.now();
      const kitHtml = renderToStaticMarkup(
        React.createElement(KitchenPage, {
          user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Kiến Cẩm' },
          preset: resolveIndustryPreset('retail_fnb'),
          planSummary: { name: 'Miễn phí', topbarLabel: 'Gói Miễn phí 0đ' },
          roleMode: 'owner',
          canEnterManagement: true,
          enableKitchenFlow: true,
          kitchenTickets: [
            {
              id: 'KTK-100001',
              tableName: 'Bàn 01',
              status: 'pending',
              createdAtMs: nowMs - 20 * 60000,
              updatedAtMs: nowMs - 20 * 60000,
              items: [{ id: 'PRD-1', name: 'Cà phê sữa', qty: 1, itemStatus: 'pending' }],
            },
          ],
        })
      );
      assert.match(kitHtml, /Quán cà phê, trà sữa, nước ép, kem &amp; đồ uống mang đi/);
      assert.doesNotMatch(kitHtml, /• Live/);
      assert.match(kitHtml, /w-60 sm:w-72/);
      assert.match(kitHtml, /aria-label="Tài khoản và điều hướng nhanh"/);
      assert.match(kitHtml, /aria-label="Hướng dẫn nhanh"/);
      assert.doesNotMatch(kitHtml, /bg-rose-50\/80/);
      assert.doesNotMatch(kitHtml, /bg-amber-50\/80/);
      assert.match(kitHtml, /border-l-2 border-l-rose-500/);
      assert.doesNotMatch(kitHtml, /KTK-100001[\s\S]{0,600}• Chờ làm/);
    } finally {
      kitCleanup();
    }

    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /beforeinstallprompt/);
    assert.match(appSrc, /__fdlDeferredPwaPrompt/);
    assert.match(appSrc, /__fdlTriggerPwaInstall/);
    const kitchenStart = appSrc.indexOf('<KitchenPage');
    const kitchenEnd = appSrc.indexOf('onOpenTour={() => handleOpenTour(\'kitchen\')}', kitchenStart);
    assert.ok(kitchenStart >= 0 && kitchenEnd > kitchenStart);
    const kitchenBlock = appSrc.slice(kitchenStart, kitchenEnd);
    assert.match(kitchenBlock, /planSummary=\{planSummary\}/);
    assert.match(kitchenBlock, /quotaSummary=\{quotaSummary\}/);
    assert.match(kitchenBlock, /onInstallPwa=\{handleInstallPwa\}/);
    assert.match(kitchenBlock, /activePendingKitchenCount=\{activePendingKitchenCount\}/);
  });

  it('VI.20 & VI.21: History retention window (30/90/365/-1) across quota.js, webapp_plans.py, App.jsx, OrdersPage, ReportsCatalogPage & /admin clean Ticket Drawer', async () => {
    const pyPlans = readRepoFile('functions/webapp_plans.py');
    const stdIdx = pyPlans.indexOf('_STANDARD_TIERS = {');
    assert.ok(stdIdx >= 0);
    const stdBlock = pyPlans.slice(stdIdx);
    assert.match(stdBlock, /"free":[\s\S]{0,600}"historyDaysLimit":\s*30/);
    assert.match(stdBlock, /"go":[\s\S]{0,600}"historyDaysLimit":\s*90/);
    assert.match(stdBlock, /"plus":[\s\S]{0,600}"historyDaysLimit":\s*365/);
    assert.match(stdBlock, /"pro":[\s\S]{0,600}"historyDaysLimit":\s*-1/);

    const nowMs = Date.UTC(2027, 0, 2, 12, 0, 0);
    const dayMs = 86400000;
    assert.equal(computeHistoryCutoffMs(PLAN_LIMITS.pro, nowMs), null);
    assert.equal(computeHistoryCutoffMs(PLAN_LIMITS.free, nowMs), nowMs - 30 * dayMs);
    assert.equal(isWithinHistoryWindow({ createdAtMs: nowMs - 40 * dayMs }, PLAN_LIMITS.free, nowMs), false);
    assert.equal(isWithinHistoryWindow({ createdAtMs: nowMs - 10 * dayMs }, PLAN_LIMITS.free, nowMs), true);
    assert.equal(isWithinHistoryWindow({ createdAtMs: nowMs - 400 * dayMs }, PLAN_LIMITS.pro, nowMs), true);

    const effectiveTrial = getEffectiveLimits('free', false, { tier: 'free', trialStartedAt: nowMs - 2 * dayMs }, { nowMs });
    assert.equal(effectiveTrial.historyDaysLimit, 365);

    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /getEffectiveLimits\(effectiveTier,\s*freeBetaMode,\s*activeEntitlement \|\| appEntitlement,\s*\{\s*workspace,\s*user,\s*\}\)/);
    assert.match(appSrc, /computeHistoryCutoffMs\(limits\)/);
    assert.match(appSrc, /isWorkspaceDemoCleared && historyCutoffMs !== null/);
    assert.match(appSrc, /subscribeWorkspaceSubcollection\(\s*wsId,\s*'orders'[\s\S]{0,1200}sinceMs/);

    const { mod: ordMod, cleanup: ordCleanup } = await loadStubbedModule('pages/OrdersPage.jsx');
    try {
      const OrdersPage = ordMod.default;
      const htmlOrd = renderToStaticMarkup(
        React.createElement(OrdersPage, {
          orders: [],
          products: [],
          limits: PLAN_LIMITS.free,
          onOpenPricing: () => {},
        })
      );
      assert.match(htmlOrd, /Đang hiển thị dữ liệu (?:<strong>)?30 ngày gần nhất/);
      assert.match(htmlOrd, /Nâng cấp để xem toàn bộ/);
    } finally {
      ordCleanup();
    }

    // VI.21: /admin Ticket Drawer cleanup & syntax check
    const adminHtml = readRepoFile('admin.html');
    const adminJs = readRepoFile('admin.js');
    assert.doesNotMatch(adminHtml, /id="waTicketShopContext"/);
    assert.match(adminHtml, /id="btnUpdateWaTicketStatus"[^>]*>Lưu</);
    assert.match(adminHtml, /white-space:\s*nowrap/);
    assert.match(adminJs, /wa-ticket-tech-details/);
    assert.doesNotThrow(() => {
      execFileSync(process.execPath, ['--check', path.join(REPO_ROOT, 'admin.js')], { stdio: 'pipe' });
      execFileSync(process.execPath, ['--check', path.join(REPO_ROOT, 'storefront.js')], { stdio: 'pipe' });
    });

    // Gate 2 regressions:
    // 1) ReceiptModal places `if (open === false || (!order && !docData)) return null;` AFTER all hooks (Rules of Hooks safe)
    const rmSrc = readPosFile('components/ReceiptModal.jsx');
    const openGuardIdx = rmSrc.indexOf('if (open === false || (!order && !docData)) return null;');
    const lastHookIdx = Math.max(
      rmSrc.lastIndexOf('useState('),
      rmSrc.lastIndexOf('useEffect('),
      rmSrc.lastIndexOf('useMemo('),
      rmSrc.lastIndexOf('useRef(')
    );
    assert.ok(openGuardIdx > 0 && lastHookIdx > 0 && openGuardIdx > lastHookIdx, 'ReceiptModal open===false guard must appear after all hooks');

    // 2) KitchenPage daily-cap <input> has zero non-search placeholder
    const kitSrc = readPosFile('pages/KitchenPage.jsx');
    const capSectionIdx = kitSrc.indexOf('Giới hạn SL bán/ngày');
    assert.ok(capSectionIdx > 0);
    const capInputBlock = kitSrc.slice(capSectionIdx, capSectionIdx + 900);
    assert.doesNotMatch(capInputBlock, /placeholder\s*=/);

    // 3) App.jsx non-clamped activeDevicesCount, resolvedShopName on <PosPage>, and sinceMs + open-debt/active-shipping merge
    assert.match(appSrc, /const activeDevicesCount = rawActiveDevicesCount;/);
    assert.doesNotMatch(appSrc, /Math\.min\(rawActiveDevicesCount,\s*Number\(limits\.maxDevices\)\)/);
    assert.match(appSrc, /<PosPage[\s\S]{0,400}resolvedShopName=\{resolvedShopName\}/);
    assert.match(appSrc, /filters:\s*\[\['debtAmount',\s*'>',\s*0\]\]/);
    assert.match(appSrc, /filters:\s*\[\['status',\s*'==',\s*'unpaid'\]\]/);
    assert.match(appSrc, /filters:\s*\[\['shippingStatus',\s*'in',\s*\['new',\s*'shipping'\]\]\]/);
    assert.match(appSrc, /filters:\s*\[\['type',\s*'==',\s*'debt'\]\]/);

    // 4) admin.js parseWaTicketMessageContent preserves nested brackets cleanly
    const vm = await import('node:vm');
    const parseMatch = adminJs.match(
      /function extractBracketTag[\s\S]*?function parseWaTicketMessageContent[\s\S]*?\r?\n  \}/
    );
    assert.ok(parseMatch, 'admin.js must define extractBracketTag and parseWaTicketMessageContent');
    const sandbox = {};
    vm.runInNewContext(`${parseMatch[0]}; this.__parse = parseWaTicketMessageContent;`, sandbox);
    const parsedNested = sandbox.__parse(
      'Khách báo lỗi\n[Lỗi kỹ thuật: HTTP 500 [JSON parse] tại /pos]\n[Ngữ cảnh: tab=[orders]]'
    );
    assert.equal(parsedNested.mainText, 'Khách báo lỗi');
    assert.deepEqual(Array.from(parsedNested.techErrors), ['HTTP 500 [JSON parse] tại /pos']);
    const parsedInline = sandbox.__parse(
      'Khách báo lỗi [Lỗi kỹ thuật: HTTP 500 [JSON parse] tại /pos] cần kiểm tra [Ngữ cảnh: tab=[orders]] gấp.'
    );
    assert.equal(parsedInline.mainText.replace(/\s+/g, ' '), 'Khách báo lỗi cần kiểm tra gấp.');
    assert.deepEqual(Array.from(parsedInline.techErrors), ['HTTP 500 [JSON parse] tại /pos']);
  });
});
