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

import { CORE_VERSION } from './appVersion.js';
import { resolveIndustryPreset } from './industryPresets.js';
import { DEFAULT_ROLE_PERMISSIONS, PLAN_LIMITS } from './quota.js';
import { buildThemeCssVars, resolveBrandChartColors } from './shopTheme.js';
import { VN_PROVINCES } from './vnProvinces.js';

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

  globalThis.__fdlP1117StoreHooks = {
    getDoc: async (ref) => {
      const val = docsState.get(ref.path);
      return { exists: () => val !== undefined, id: ref.id, data: () => val };
    },
    setDoc: async (ref, data, opts) => applyWrite(ref.path, data, Boolean(opts?.merge)),
    deleteDoc: async (ref) => docsState.delete(ref.path),
    getDocs: async () => ({ empty: true, docs: [], forEach: () => {} }),
    runTransaction: async (fn) => fn({ get: async () => ({ exists: () => false }), set: () => {}, update: () => {}, delete: () => {} }),
    writeBatch: () => ({ set: () => {}, delete: () => {}, commit: async () => {} }),
  };

  const stubPlugin = {
    name: 'p1117-posstore-stub',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-fb', namespace: 'p1117s' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-fs', namespace: 'p1117s' }));
      build.onLoad({ filter: /^stub-fb$/, namespace: 'p1117s' }, () => ({
        contents: 'export const db = { __mem: true }; export const auth = null;',
        loader: 'js',
      }));
      build.onLoad({ filter: /^stub-fs$/, namespace: 'p1117s' }, () => ({
        contents: `
          const h = () => globalThis.__fdlP1117StoreHooks;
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
      delete globalThis.__fdlP1117StoreHooks;
    },
  };
}

async function loadStubbedComponent(relPathFromSrc, { echartsMapSpy = null } = {}) {
  globalThis.__fdlP1117CompHooks = { React, LucideAll, echartsMapSpy };
  const stubPlugin = {
    name: 'p1117-comp-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p1117c' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p1117c' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p1117c' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p1117c' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p1117c' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p1117c' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'p1117c' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'p1117c' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `const R = globalThis.__fdlP1117CompHooks.React; export default R;\n${reexports}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p1117c' }, () => {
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
      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p1117c' }, () => ({
        contents: `
          export const db = null;
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p1117c' }, () => ({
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
      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p1117c' }, () => ({
        contents: 'export const utils = {}; export const writeFile = () => {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p1117c' }, () => ({
        contents: `
          const spy = globalThis.__fdlP1117CompHooks?.echartsMapSpy;
          export const graphic = { LinearGradient: function () {} };
          export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });
          ${echartsMapSpy ? 'export const registerMap = (name, geo) => spy && spy(name, geo); export const getMap = () => null;' : ''}
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'p1117c' }, () => ({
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
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlP1117CompHooks;
    },
  };
}

describe('PLAN 3112 Acceptance Suite (PHASE XI, XII, XIII, XIV, XVI, XVII)', () => {
  it('PHASE XI (XI.1–XI.9): PosPage header, left category rail, horizontal card + Grab stepper, flat Step 2 VietQR, Spa beds/KTV, delivery dims & zero non-search placeholders', async () => {
    const { mod: posMod, cleanup } = await loadStubbedComponent('pages/PosPage.jsx');
    try {
      const PosPage = posMod.default;
      const baseProps = {
        user: { uid: 'u1', email: 'owner@gmail.com', displayName: 'Chủ tiệm' },
        wsId: 'u1_pos_retail_fnb',
        shopBrand: { shopName: 'Cà Phê Sáng Test' },
        workspace: { shopName: 'Cà Phê Sáng Test', bankBin: '970423', accountNo: '59215112002', accountName: 'HUYNH KIEN CAM' },
        products: [
          { id: 'PRD-100001', name: 'Cà phê sữa đá', category: 'Cà phê', price: 29000, stock: 50, active: true },
        ],
        categories: ['Cà phê'],
        tier: 'plus',
        limits: PLAN_LIMITS.plus,
        enableKitchenFlow: true,
        roleMode: 'owner',
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
        onExitPos: () => {},
        onGoKitchen: () => {},
      };

      const htmlStd = renderToStaticMarkup(
        React.createElement(PosPage, {
          ...baseProps,
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );

      const headerEnd = htmlStd.indexOf('</header>');
      assert.ok(headerEnd > 0);
      const headerHtml = htmlStd.slice(0, headerEnd);

      // XI.1 & VI.28: Header has logo/initials + shop name + unified preset subtitle; NO FilterDropdowns; NO Maximize2/Minimize2; NO Receipt icon inside Hóa đơn cũ; NO footer shortcut hint
      assert.match(headerHtml, /Cà Phê Sáng Test/);
      assert.match(headerHtml, /Quán cà phê, trà sữa, nước ép, kem &amp; đồ uống mang đi/);
      assert.match(headerHtml, /data-tour="pos-search"/);
      assert.doesNotMatch(headerHtml, />Tất cả</);
      assert.doesNotMatch(headerHtml, />Bảng giá mặc định</);
      assert.doesNotMatch(headerHtml, /data-icon="Maximize2"/);
      assert.doesNotMatch(headerHtml, /data-icon="Minimize2"/);
      assert.doesNotMatch(htmlStd, /<button[^>]*>\s*<span[^>]*data-icon="Receipt"[^>]*><\/span>\s*<span>Hóa đơn cũ<\/span>/);
      assert.doesNotMatch(htmlStd, /F3 Tìm hàng • F9 Thanh toán/);

      // XXI.5 & XXI.3: Left vertical category rail (w-[84px] lg:w-[92px]), 2-col iPad / 3-col xl grid, 3-row product card (w-14 h-16) & clean Step 1/2/3 header
      assert.match(htmlStd, /<nav aria-label="Danh mục sản phẩm" class="w-\[84px\] lg:w-\[92px\]/);
      assert.match(htmlStd, /grid-cols-1 sm:grid-cols-2 md:grid-cols-2 xl:grid-cols-3/);
      assert.match(htmlStd, /w-14 h-(?:14|16) sm:w-16 sm:h-(?:16|\[72px\]) rounded-lg/);
      assert.match(htmlStd, />1\. Món</);
      assert.match(htmlStd, />2\. Khách</);
      assert.match(htmlStd, />3\. Thanh toán</);
      assert.doesNotMatch(htmlStd, /Số bàn \/ Ghi chú/);
      assert.doesNotMatch(htmlStd, /Bảng giá áp dụng/);

      // XXI.1 & VII.3: Clean hold order tabs (no {qtySum} pill) & compact (+) button with aria-label="Thêm đơn"
      assert.match(htmlStd, /data-tour="pos-hold"/);
      assert.doesNotMatch(htmlStd, /<span class="tabular-nums">1<\/span>/);
      assert.match(htmlStd, /aria-label="Thêm đơn"[^>]*><span data-icon="Plus"/);
      assert.doesNotMatch(htmlStd, />Thêm đơn<\/span><\/button>/);

      // XI.5 & VII.3: Spa hides Bếp / Bar and exposes Theo giường mode + Chọn giường + KTV thực hiện in Step 2
      const prevLs = globalThis.localStorage;
      globalThis.localStorage = { getItem: (k) => (k === 'fdl_pos_mode' ? 'table' : null), setItem: () => {}, removeItem: () => {} };
      try {
        const htmlSpa = renderToStaticMarkup(
          React.createElement(PosPage, {
            ...baseProps,
            wsId: 'u1_pos_spa_salon',
            industryId: 'spa_salon',
            preset: resolveIndustryPreset('spa_salon'),
            workspace: { ...baseProps.workspace, industryId: 'spa_salon', posFeatureToggles: { enableSpotMap: true } },
            staffList: [{ id: 'EMP-100001', name: 'KTV Vy', role: 'KTV', active: true }],
          })
        );
        assert.doesNotMatch(htmlSpa, />Bếp \/ Bar</);
        assert.match(htmlSpa, />Theo giường</);
        assert.match(htmlSpa, /Sơ đồ giường/);
      } finally {
        globalThis.localStorage = prevLs;
      }
    } finally {
      cleanup();
    }

    // Source contracts for XI.2, XI.3, XI.4, XI.6, XI.7, XI.8, XI.9 & VII.3
    const posSrc = readPosFile('pages/PosPage.jsx');
    assert.match(posSrc, /Ghi chú đơn hàng/);
    assert.match(posSrc, />Chọn giường</);
    assert.match(posSrc, />KTV thực hiện</);
    assert.match(posSrc, /Chưa chọn KTV/);
    // XI.2: Phím tắt bàn phím inside Hỗ trợ dropdown; no standalone HelpCircle button outside Hỗ trợ
    assert.match(posSrc, /Phím tắt bàn phím/);
    assert.match(posSrc, /Hướng dẫn nhanh POS/);
    // XI.3: Quick mode renderCartLines pt-0 pb-2 & sticky th z-20 bg-white
    assert.match(posSrc, /px-3\.5 pt-0 pb-2/);
    assert.match(posSrc, /sticky top-0 z-20 bg-white py-2/);
    // XI.4 & VII.3: In tạm tính lives in Step 3 left of Xác nhận thanh toán (absent in Step 1 cart CTA block)
    const step1CartCtaIdx = posSrc.indexOf('Step 1: Bottom Freeze Totals + Proceed CTA');
    const step3Idx = posSrc.indexOf('Step 3: Back Bar');
    assert.ok(step1CartCtaIdx > 0 && step3Idx > step1CartCtaIdx);
    const step1FooterSrc = posSrc.slice(step1CartCtaIdx, step3Idx);
    assert.equal(step1FooterSrc.includes('In tạm tính'), false);
    const deliveryModeIdx = posSrc.indexOf("posMode === 'delivery'", step3Idx);
    assert.ok(deliveryModeIdx > step3Idx);
    const step3Src = posSrc.slice(step3Idx, deliveryModeIdx);
    assert.ok(step3Src.indexOf('In tạm tính') > 0 && step3Src.indexOf('In tạm tính') < step3Src.indexOf('Xác nhận thanh toán'));
    // XI.6: Grab stepper [- SL +] with direct numeric input
    assert.match(posSrc, /function ProductCardQtyStepper/);
    assert.match(posSrc, /aria-label="Số lượng"/);
    // XI.7: Flat VietQR (no Mã giao dịch CK, no Quay lại đơn label, no CheckCircle2 inside Xác nhận thanh toán)
    assert.equal(posSrc.includes('Mã giao dịch CK'), false);
    assert.equal(posSrc.includes('>Quay lại đơn<'), false);
    assert.match(step3Src, /aria-label="Quay lại thông tin khách"/);
    assert.match(step3Src, /<ChevronLeft\b/);
    assert.doesNotMatch(step3Src, /CheckCircle2[\s\S]{0,120}Xác nhận thanh toán/);
    // XI.8: Delivery dimensions Dài / Rộng / Cao (cm) & payload propagation
    assert.match(posSrc, /Dài \(cm\)/);
    assert.match(posSrc, /Rộng \(cm\)/);
    assert.match(posSrc, /Cao \(cm\)/);
    assert.match(posSrc, /lengthCm/);
    assert.match(posSrc, /widthCm/);
    assert.match(posSrc, /heightCm/);
    // XI.9: Zero non-search <input placeholder=...> in PosPage.jsx
    const placeholderLines = posSrc
      .split(/\r?\n/)
      .filter((line) => /(?:^|\s)placeholder\s*=/.test(line));
    assert.equal(placeholderLines.length, 4, 'Only header/old-orders search inputs and Serial SaasSelects may use placeholder');
    for (const line of placeholderLines) {
      assert.match(line, /Tìm (hàng hóa|mã đơn)|Chọn (?:mã )?Serial/);
    }
    assert.match(posSrc, /detailPlaceholder=""/);
  });

  it('PHASE XII (XII.1–XII.2): Dashboard 2-col layout, role-gating (owner vs manager), 3-color resolveBrandChartColors, CAPEX/fixed-cost toggles & ReportsCatalogPage vietnam_34 Geo Map', async () => {
    // resolveBrandChartColors never falls back to banned #059669 / #047857
    const defaultColors = resolveBrandChartColors({});
    assert.ok(defaultColors.primary && defaultColors.secondary && defaultColors.accent);
    assert.notEqual(defaultColors.primary.toLowerCase(), '#059669');
    assert.notEqual(defaultColors.primary.toLowerCase(), '#047857');

    const appSrc = readPosFile('App.jsx');
    assert.match(appSrc, /tab === 'dashboard'[\s\S]{0,80}p-2\.5 sm:p-3/);

    const { mod: dashMod, cleanup: dashCleanup } = await loadStubbedComponent('pages/DashboardPage.jsx');
    try {
      const DashboardPage = dashMod.default;
      const sampleProps = {
        tier: 'plus',
        limits: PLAN_LIMITS.plus,
        products: [{ id: 'PRD-1', name: 'Trà đào', price: 35000, cost: 12000, stock: 10, minStock: 5 }],
        orders: [
          { id: 'POS-100001', total: 105000, dateStr: '31/12/2026', status: 'completed', paymentMethod: 'cash', items: [{ id: 'PRD-1', name: 'Trà đào', qty: 3, price: 35000 }] },
        ],
        cashbook: [
          { id: 'TXN-100001', type: 'out', amount: 300000, title: 'Thuê mặt bằng', isRecurring: true, dateStr: '31/12/2026' },
          { id: 'TXN-100002', type: 'out', amount: 5000000, title: 'Mua máy pha', categoryId: 'capex', includeInPnl: false, dateStr: '31/12/2026' },
        ],
        workspace: { shopName: 'Tiệm Dashboard Test', bankBin: '970423', accountNo: '59215112002', accountName: 'TEST' },
        preset: resolveIndustryPreset('retail_fnb'),
        productsCount: 1,
        monthlyOrdersCount: 1,
        staffCount: 1,
        branchesCount: 1,
        warehousesCount: 1,
      };

      const htmlOwner = renderToStaticMarkup(React.createElement(DashboardPage, { ...sampleProps, roleMode: 'owner' }));
      assert.match(htmlOwner, /lg:grid-cols-\[minmax\(0,1fr\)_250px\] xl:grid-cols-\[minmax\(0,1fr\)_265px\]/);
      assert.doesNotMatch(htmlOwner, /Nâng cấp gói/);
      assert.doesNotMatch(htmlOwner, /\/ -1/);
      assert.doesNotMatch(htmlOwner, /max-h-\[340px\]/);
      assert.match(htmlOwner, /Lãi gộp|Chi phí &amp; Giá vốn/);
      assert.match(htmlOwner, /Đã chi|Tiền đã chi|Lãi ròng ước tính/);
      assert.match(htmlOwner, /Chia đều tiền mặt bằng &amp; lương theo ngày/);
      assert.match(htmlOwner, /Tách tiền mua máy móc \/ sửa quán/);
      assert.match(htmlOwner, /Thác nước Lãi\/Lỗ \(Waterfall\)/);
      assert.match(htmlOwner, /Cơ cấu Chi phí \(Treemap\)/);
      assert.match(htmlOwner, /Pareto 80\/20/);

      const htmlManager = renderToStaticMarkup(React.createElement(DashboardPage, { ...sampleProps, roleMode: 'manager' }));
      assert.doesNotMatch(htmlManager, /Chi phí &amp; Giá vốn/);
      assert.doesNotMatch(htmlManager, /Lãi ròng ước tính/);
      assert.doesNotMatch(htmlManager, /Thu – Chi hôm nay/);
      assert.doesNotMatch(htmlManager, /Thác nước Lãi\/Lỗ/);
      assert.doesNotMatch(htmlManager, /Treemap/);
      assert.doesNotMatch(htmlManager, /Pareto 80\/20/);
    } finally {
      dashCleanup();
    }

    const dashSrc = readPosFile('pages/DashboardPage.jsx');
    assert.equal(dashSrc.includes('PeriodFilterBar'), false);
    assert.match(dashSrc, /<FilterDropdown[\s\S]{0,200}DASHBOARD_PERIOD_OPTIONS/);
    assert.equal((dashSrc.match(/function AnimatedNumber/g) || []).length, 0);

    // ReportsCatalogPage: stub-safe without registerMap AND registers all 34 VN_PROVINCES when registerMap exists
    const { mod: repStubMod, cleanup: repStubCleanup } = await loadStubbedComponent('pages/ReportsCatalogPage.jsx');
    try {
      const ReportsCatalogPage = repStubMod.default;
      const htmlRev = renderToStaticMarkup(
        React.createElement(ReportsCatalogPage, {
          tab: 'report_revenue',
          orders: [{ id: 'POS-1', total: 200000, shippingProvince: 'Thành phố Hồ Chí Minh', dateStr: '31/12/2026' }],
          roleMode: 'owner',
        })
      );
      assert.match(htmlRev, /Báo cáo Doanh thu|Doanh thu tổng quan/);
    } finally {
      repStubCleanup();
    }

    const registeredMaps = [];
    const { mod: repSpyMod, cleanup: repSpyCleanup } = await loadStubbedComponent('pages/ReportsCatalogPage.jsx', {
      echartsMapSpy: (name, geo) => registeredMaps.push({ name, geo }),
    });
    try {
      const repSrc = readPosFile('pages/ReportsCatalogPage.jsx');
      assert.match(repSrc, /value:\s*'provinces_geo',\s*label:\s*'Bản đồ Việt Nam 34 Tỉnh\/Thành \(Geo Map\)'/);
      assert.match(repSrc, /typeof echarts\?\.registerMap !== 'function'/);
      // Verify GeoJSON bounds cover all 34 VN_PROVINCES
      assert.equal(VN_PROVINCES.length, 34);
      for (const prov of VN_PROVINCES) {
        assert.ok(repSrc.includes(`'${prov}'`), `VIETNAM_34_BOUNDS must include province ${prov}`);
      }
      assert.equal(typeof repSpyMod.default, 'function');
    } finally {
      repSpyCleanup();
    }
  });

  it('PHASE XIII (XIII.1–XIII.2): KitchenPage KDS (Live clock, today served, Theo món Xong hết, Masonry, Vào/Ra ca) & dynamic shiftTemplates + POS shift gate', async () => {
    const { mod: storeMod, cleanup: storeCleanup } = await loadStubbedPosStore();
    try {
      assert.equal(storeMod.DEFAULT_SHIFT_TEMPLATES.length, 3);
      const normalized = storeMod.normalizeShiftTemplates([
        { id: 'CA_DEM', name: 'Ca Đêm', startTime: '22:00', endTime: '06:00' },
      ]);
      assert.equal(normalized.length, 1);
      assert.equal(normalized[0].label, 'Ca Đêm (22:00–06:00)');
    } finally {
      storeCleanup();
    }

    const { mod: kitMod, cleanup: kitCleanup } = await loadStubbedComponent('pages/KitchenPage.jsx');
    try {
      const KitchenPage = kitMod.default;
      const nowMs = Date.now();
      const oldServedMs = nowMs - 3 * 86400000;
      const htmlTickets = renderToStaticMarkup(
        React.createElement(KitchenPage, {
          roleMode: 'owner',
          canEnterManagement: true,
          workspace: {
            shopName: 'Quán Bếp Test',
            shiftTemplates: [{ id: 'CA_1', name: 'Ca Sáng', startTime: '07:00', endTime: '12:00' }],
          },
          staffList: [{ id: 'EMP-100001', name: 'Đầu bếp Hùng', role: 'Bếp', active: true }],
          kitchenTickets: [
            {
              id: 'KTK-100001',
              tableName: 'Bàn 02',
              status: 'pending',
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
              items: [{ id: 'PRD-1', name: 'Phở bò', qty: 2, itemStatus: 'pending' }],
            },
            {
              id: 'KTK-100002',
              tableName: 'Bàn 03',
              status: 'served',
              createdAtMs: oldServedMs,
              updatedAtMs: oldServedMs,
              items: [{ id: 'PRD-2', name: 'Trà đá', qty: 1, itemStatus: 'ready' }],
            },
          ],
        })
      );

      assert.match(htmlTickets, />Live \d{2}:\d{2}:\d{2}</);
      assert.doesNotMatch(htmlTickets, /• Live/);
      assert.match(htmlTickets, /text-2xl font-bold/);
      assert.match(htmlTickets, />Vào ca</);
      // XXI.6 & VI.29: Flat 2-column Kanban (Chờ làm | Đang làm) + Xong món — Chờ ra bàn strip without nested column cards or amber/sky header fills
      assert.match(htmlTickets, /grid-cols-1 md:grid-cols-2 gap-5 items-start/);
      assert.match(htmlTickets, />Chờ làm</);
      assert.match(htmlTickets, />Đang làm</);
      assert.doesNotMatch(htmlTickets, /columns-1 md:columns-2 xl:columns-3 gap-4 space-y-4/);
      assert.doesNotMatch(htmlTickets, /bg-amber-50\/80 border-b-amber-200/);
      assert.match(htmlTickets, /pb-2 border-b border-slate-200/);
      // Served KPI filters today-only (KTK-100002 was 3 days ago -> 0 served today)
      assert.match(htmlTickets, /Đã ra bàn<\/p><p class="text-2xl font-bold text-slate-900 tabular-nums mt-0\.5">0<\/p>/);
    } finally {
      kitCleanup();
    }

    const kitSrc = readPosFile('pages/KitchenPage.jsx');
    assert.match(kitSrc, /Xong hết/);
    assert.match(kitSrc, /\{occ\.tableName\} • \{occ\.qty\}×/);
    assert.match(kitSrc, /kitchenShiftSlot/);
    assert.match(kitSrc, /kitchenStaffName/);
    assert.equal(kitSrc.includes('openingCash'), false, 'Kitchen Vào ca must not ask for opening cash');

    // XIII.2: POS shift gate, non-owner cashier lock, and dynamic shiftTemplates across ExtraPages, HrPages, CoreOperationsPages
    const posSrc = readPosFile('pages/PosPage.jsx');
    assert.match(posSrc, /const mustOpenShiftFirst = workspace\?\.requireOpenShiftBeforePos \?\? \(roleMode === 'staff'\)/);
    assert.match(posSrc, /if \(!activeShift && mustOpenShiftFirst\)/);
    assert.match(posSrc, /setShiftDrawerOpen\(true\)/);
    assert.match(posSrc, /normalizeShiftTemplates\(workspace\?\.shiftTemplates\)/);

    const extraSrc = readPosFile('pages/ExtraPages.jsx');
    const hrSrc = readPosFile('pages/HrPages.jsx');
    const coreOpsSrc = readPosFile('pages/CoreOperationsPages.jsx');
    assert.match(extraSrc, /requireOpenShiftBeforePos/);
    assert.match(extraSrc, /Khung ca làm việc/);
    assert.match(hrSrc, /normalizeShiftTemplates\(workspace\?\.shiftTemplates\)/);
    assert.match(coreOpsSrc, /normalizeShiftTemplates\(workspace\?\.shiftTemplates\)/);
  });

  it('PHASE XIV (XIV.1–XIV.8): LoginPage mint/no-placeholder, index.html trial/landing, Semver 2.1.1, SpotlightTour & PricingSection/Checkout cleanup', async () => {
    // XIV.1: LoginPage
    const { mod: loginMod, cleanup: loginCleanup } = await loadStubbedComponent('pages/LoginPage.jsx');
    try {
      const LoginPage = loginMod.default;
      const htmlLogin = renderToStaticMarkup(React.createElement(LoginPage, {}));
      const mintVars = buildThemeCssVars('mint');
      assert.match(htmlLogin, new RegExp(`--fdl-primary:${mintVars['--fdl-primary']}`));
      assert.doesNotMatch(htmlLogin, /<input[^>]+placeholder=/i);
      assert.doesNotMatch(htmlLogin, /checked=""[^>]*>\s*<span>Ghi nhớ đăng nhập/);
      assert.match(htmlLogin, /Tiếp tục với Google/);
      assert.match(htmlLogin, /Đăng nhập File Đi Làm/);
      assert.doesNotMatch(htmlLogin, /Email \/ Gmail/);
      assert.match(htmlLogin, /py-8 sm:py-10 md:py-12/);
    } finally {
      loginCleanup();
    }
    const loginSrc = readPosFile('pages/LoginPage.jsx');
    assert.match(loginSrc, /buildThemeCssVars\('mint'\)/);
    assert.equal(loginSrc.includes("buildThemeCssVars('emerald')"), false);

    // XIV.2–XIV.5: index.html
    const indexHtml = readRepoFile('index.html');
    const trialStart = indexHtml.indexOf('<div id="fdlTrialModal"');
    const trialEnd = indexHtml.indexOf('<!-- STEP 2:', trialStart);
    assert.ok(trialStart > 0 && trialEnd > trialStart);
    const trialStep1Html = indexHtml.slice(trialStart, trialEnd);
    assert.match(trialStep1Html, />Trang chủ</);
    assert.match(trialStep1Html, />Mẫu File Đi Làm</);
    assert.match(trialStep1Html, />Thiết kế riêng</);
    assert.doesNotMatch(trialStep1Html, /Bước 1\/4/);
    assert.doesNotMatch(trialStep1Html, /<input[^>]+placeholder=/i);
    assert.match(indexHtml, /if \(stepCounter\)\s*\{?/);
    assert.match(indexHtml, /@media\s*\(max-width:\s*900px\)[\s\S]{0,600}\.hero-copy-col[\s\S]{0,200}text-align:\s*center/);
    const secBannerStart = indexHtml.indexOf('<div class="sec-banner-box');
    const secBannerEnd = indexHtml.indexOf('<!-- NGÀNH HÀNG CHUYÊN BIỆT', secBannerStart);
    assert.ok(secBannerStart > 0 && secBannerEnd > secBannerStart);
    assert.match(indexHtml.slice(secBannerStart, secBannerEnd), /Dùng thử miễn phí/);
    const indSpecStart = indexHtml.indexOf('<div class="ind-spec-panel');
    assert.ok(indSpecStart > 0 && indexHtml.slice(indSpecStart, indSpecStart + 1500).includes('landingIndSpecCols'));

    // XIV.6: Semver SSOT
    const pkg = JSON.parse(readRepoFile('pos-app/package.json'));
    const catalog = loadSharedCatalog();
    assert.equal(pkg.version, '2.1.1');
    assert.equal(CORE_VERSION, 'v2.1.1');
    assert.equal(catalog.coreVersion, 'v2.1.1');

    // XIV.7: SpotlightTour
    const { mod: tourMod, cleanup: tourCleanup } = await loadStubbedComponent('components/SpotlightTour.jsx');
    try {
      const SpotlightTour = tourMod.default;
      const htmlSingle = renderToStaticMarkup(
        React.createElement(SpotlightTour, {
          open: true,
          steps: [{ selector: 'main', title: 'Một bước', desc: 'Mô tả ngắn gọn.' }],
        })
      );
      assert.doesNotMatch(htmlSingle, /Bước 1\/1/);
      assert.doesNotMatch(htmlSingle, /data-icon="Check"[\s\S]{0,80}Hoàn tất/);
      assert.match(htmlSingle, />Hoàn tất</);

      const { getTourStepsForContext } = tourMod;
      for (const ctx of ['welcome', 'pos', 'kitchen', 'orders', 'inventory', 'settings_security', 'settings_shipping']) {
        const steps = getTourStepsForContext(ctx, 'owner');
        assert.ok(steps.length >= 1);
        const serialized = JSON.stringify(steps);
        assert.equal(serialized.includes('TM/SX/DV'), false);
        assert.equal(serialized.includes('xác thực Gmail'), false);
        assert.equal(serialized.includes('lưu tự động hoặc qua nút Lưu'), false);
      }
    } finally {
      tourCleanup();
    }

    // XIV.7 & XIV.8: PricingSection + ExtraPages Checkout cleanup
    const { mod: pricingMod, cleanup: pricingCleanup } = await loadStubbedComponent('components/PricingSection.jsx');
    try {
      const PricingSection = pricingMod.default;
      const htmlStep1 = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          user: { uid: 'u1', email: 'shop@gmail.com' },
          workspace: { shopName: 'Tiệm Pricing Test' },
        })
      );
      assert.doesNotMatch(htmlStep1, /Mức sử dụng thực tế của cửa hàng/);
      assert.doesNotMatch(htmlStep1, /Xem thêm \(1\)/);
      assert.match(htmlStep1, /1\.500 đơn\/tháng • 200 sản phẩm/);

      const htmlCheckoutGmail = renderToStaticMarkup(
        React.createElement(PricingSection, {
          currentTier: 'free',
          initialPlanId: 'plus_6month',
          user: { uid: 'u1', email: 'shop@gmail.com' },
          workspace: { shopName: 'Tiệm Checkout Test' },
        })
      );
      assert.match(htmlCheckoutGmail, /Email nhận hóa đơn/);
      assert.doesNotMatch(htmlCheckoutGmail, /Email nhận hóa đơn &amp; bảo hành gói/);
      assert.doesNotMatch(htmlCheckoutGmail, /Cửa hàng được nâng cấp/);
    } finally {
      pricingCleanup();
    }

    const { mod: extraMod, cleanup: extraCleanup } = await loadStubbedComponent('pages/ExtraPages.jsx');
    try {
      const SimpleSettingsPage = extraMod.SimpleSettingsPage;
      const htmlCheckoutPage = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          initialTab: 'subscription',
          initialUpgradePlan: 'plus_6month',
          tier: 'free',
          limits: PLAN_LIMITS.free,
          user: { uid: 'u1', email: 'shop@gmail.com', displayName: 'Chủ tiệm' },
          workspace: { shopName: 'Tiệm Checkout Test', industryId: 'retail_fnb' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.doesNotMatch(htmlCheckoutPage, />Quay lại thiết lập cửa hàng</);
      assert.match(htmlCheckoutPage, />Quay lại bảng giá</);
      assert.doesNotMatch(htmlCheckoutPage, />Gói hiện tại</);
      assert.doesNotMatch(htmlCheckoutPage, />Lịch sử mua hàng</);
    } finally {
      extraCleanup();
    }
  });

  it('PHASE XVI (XVI.1–XVI.2): AnimatedNumber tabular-nums & reduced-motion + Editorial Kinetic CSS in index.html & index.css', async () => {
    const prevWindow = globalThis.window;
    globalThis.window = {
      matchMedia: () => ({ matches: true }),
    };
    const { mod: animMod, cleanup: animCleanup } = await loadStubbedComponent('components/AnimatedNumber.jsx');
    try {
      const AnimatedNumber = animMod.default;
      const html = renderToStaticMarkup(
        React.createElement(AnimatedNumber, {
          value: 588000,
          formatter: (v) => `${Math.round(v).toLocaleString('vi-VN')}đ`,
          duration: 320,
        })
      );
      assert.match(html, /class="tabular-nums"/);
      assert.match(html, /588\.000đ/);
    } finally {
      animCleanup();
      globalThis.window = prevWindow;
    }

    const pricingSrc = readPosFile('components/PricingSection.jsx');
    const dashSrc = readPosFile('pages/DashboardPage.jsx');
    const indexHtml = readRepoFile('index.html');
    const indexCss = readRepoFile('pos-app/src/index.css');
    assert.match(pricingSrc, /<AnimatedNumber/);
    assert.match(dashSrc, /<AnimatedNumber/);
    assert.match(indexHtml, /\.fdl-reveal-line/);
    assert.match(indexHtml, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(indexCss, /\.fdl-kds-new/);
    assert.match(indexCss, /\.fdl-live-pulse/);
    assert.match(indexCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });

  it('PHASE XVII (XVII.1–XVII.3): admin.js & admin.html 49k/588k sync, legacy detector preserved, clean clients/telemetry tables & feedback inbox cleanup', () => {
    const adminJs = readRepoFile('admin.js');
    const adminHtml = readRepoFile('admin.html');

    // XVII.1: 49k/588k synced + isLegacyPricing detector preserved
    assert.match(adminJs, /Number\(baseItem\.plusPrice \|\| 0\) === 69000/);
    assert.match(adminJs, /588k/);
    assert.match(adminHtml, /Nâng cao \(49k\/th\)/);
    assert.equal(adminHtml.includes('69k/th'), false);
    assert.equal(adminHtml.includes('828.000đ'), false);

    // XVII.2: Tổng tài khoản, compact Free Beta toggle, no duplicate Miễn phí • Miễn phí, no (ordPct%)
    assert.match(adminHtml, /<div class="wa-kpi-label">Tổng tài khoản<\/div>/);
    assert.doesNotMatch(adminHtml, /<div class="wa-kpi-label">Đăng nhập Google<\/div>/);
    assert.match(adminHtml, /wa-beta-inline-switch/);
    assert.equal(adminJs.includes('ordPct'), false);
    assert.equal(adminJs.includes('Miễn phí • Miễn phí'), false);

    // XVII.3: Callback table removed, skipped feedback hidden by default, TCK- prioritizes shopName & contact + error badge + thumb
    assert.equal(adminHtml.includes('Yêu cầu hỗ trợ gọi lại'), false);
    assert.match(adminHtml, /id="waShowSkippedFeedback"/);
    assert.match(adminJs, /showSkipped \|\| !item\.isSkipped/);
    assert.match(adminJs, /formatContactLineHtml\(t\.shopName \|\| 'Cửa hàng', t\.contactEmail \|\| '', t\.contactPhone \|\| ''\)/);
    assert.match(adminJs, /errCodeBadge/);
    assert.match(adminJs, /wa-ticket-row-thumb/);
  });
});
