import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import { resolveIndustryPreset } from './industryPresets.js';
import {
  SHOP_THEMES,
  buildThemeCssVars,
  loadShopBrand,
  saveShopBrand,
} from './shopTheme.js';
import { SESSION_MAX_AGE_MS } from './quota.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');
const require = createRequire(import.meta.url);

async function loadComponentModule(relPathFromSrc, { forceSupportOpen = false, forceChatChannel = '' } = {}) {
  globalThis.__fdlPlan3012Hooks = {
    React,
    forceSupportOpen,
    forceChatChannel,
  };

  const stubPlugin = {
    name: 'plan3012-ssr-stubs',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p3012' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p3012' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p3012' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p3012' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p3012' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p3012' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'p3012' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'useState'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPlan3012Hooks.React;
            export default R;
            ${reexports}
            let _boolFlip = false;
            export function useState(init) {
              const hooks = globalThis.__fdlPlan3012Hooks || {};
              if (hooks.forceSupportOpen && init === false && !_boolFlip) {
                _boolFlip = true;
                return R.useState(true);
              }
              if (hooks.forceChatChannel && typeof init === 'function') {
                const val = init();
                if (val === 'assistant') return R.useState(hooks.forceChatChannel);
              }
              return R.useState(init);
            }
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p3012' }, () => ({
        contents: `
          export const db = null;
          export const auth = null;
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p3012' }, () => ({
        contents: `
          const noop = () => {};
          export const getApps = () => [];
          export const initializeApp = () => ({});
          export const getFirestore = () => ({});
          export const initializeFirestore = () => ({});
          export const memoryLocalCache = () => ({});
          export const doc = noop;
          export const collection = noop;
          export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
          export const setDoc = async () => {};
          export const updateDoc = async () => {};
          export const getDocs = async () => ({ empty: true, docs: [], forEach: noop });
          export const addDoc = async () => ({ id: 'stub' });
          export const deleteDoc = async () => {};
          export const onSnapshot = () => noop;
          export const query = (x) => x;
          export const where = () => ({});
          export const orderBy = () => ({});
          export const limit = () => ({});
          export const arrayUnion = (...args) => args;
          export const increment = (n) => n;
          export const serverTimestamp = () => ({});
          export const writeBatch = () => ({ set: noop, delete: noop, commit: async () => {} });
          export const runTransaction = async () => {};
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

      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p3012' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} }; export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });',
        loader: 'js',
      }));

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p3012' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {} }; export const writeFile = () => {};',
        loader: 'js',
      }));

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p3012' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const iconExports = iconKeys.map((k) => `export const ${k} = makeIcon('${k}');`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlPlan3012Hooks.React;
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
      delete globalThis.__fdlPlan3012Hooks;
    },
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('PLAN 3012 Black-Box Acceptance Suite (II.5, III.5–VII.3)', () => {
  it('III.5 — TopNavBar overrides stale "Tiệm Cà Phê & Bánh" with active preset name & saveShopBrand dispatches fdl-brand-updated', async () => {
    const { mod, cleanup } = await loadComponentModule('components/TopNavBar.jsx');
    const origLs = globalThis.localStorage;
    const origWin = globalThis.window;
    const dispatched = [];
    globalThis.localStorage = createMemoryStorage();
    globalThis.window = {
      dispatchEvent: (ev) => dispatched.push(ev),
    };
    globalThis.CustomEvent =
      globalThis.CustomEvent ||
      function CustomEvent(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      };

    try {
      const TopNavBar = mod.default;
      const restaurantPreset = resolveIndustryPreset('restaurant');
      const staleHtml = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          industryId: 'restaurant',
          preset: restaurantPreset,
          workspace: { shopName: 'Tiệm Cà Phê & Bánh' },
          shopBrand: { shopName: 'Tiệm Cà Phê & Bánh' },
          tab: 'dashboard',
        })
      );
      const decodedStale = staleHtml.replace(/&amp;/g, '&');
      assert.ok(decodedStale.includes(restaurantPreset.defaultShopName), 'Must display restaurant preset defaultShopName');
      assert.doesNotMatch(decodedStale, /Tiệm Cà Phê & Bánh/);

      const customHtml = renderToStaticMarkup(
        React.createElement(TopNavBar, {
          industryId: 'restaurant',
          preset: restaurantPreset,
          workspace: { shopName: 'Phở Thìn Lò Đúc' },
          shopBrand: { shopName: 'Phở Thìn Lò Đúc' },
          tab: 'dashboard',
        })
      );
      assert.ok(customHtml.includes('Phở Thìn Lò Đúc'));

      saveShopBrand({ shopName: 'Phở Thìn Lò Đúc', tertiaryThemeId: 'rose' }, 'ws_3012');
      const loaded = loadShopBrand('ws_3012');
      assert.equal(loaded.shopName, 'Phở Thìn Lò Đúc');
      assert.equal(loaded.tertiaryThemeId, 'rose');
      assert.ok(
        dispatched.some((e) => e?.type === 'fdl-brand-updated' && e.detail?.shopName === 'Phở Thìn Lò Đúc'),
        'saveShopBrand must emit fdl-brand-updated'
      );
    } finally {
      globalThis.localStorage = origLs;
      globalThis.window = origWin;
      cleanup();
    }
  });

  it('III.6 — SidebarNav puts icons only on parent groups (no icons on child items) and /admin enforces Kiểu 1 .wa-org-sublist', async () => {
    const { mod, cleanup } = await loadComponentModule('components/SidebarNav.jsx');
    try {
      const SidebarNav = mod.default;
      const html = renderToStaticMarkup(
        React.createElement(SidebarNav, {
          tab: 'inventory',
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
          roleMode: 'owner',
        })
      );
      // Parent groups have [data-icon]; nested child list inside .pl-6 must contain zero [data-icon]
      assert.match(html, /data-icon="/);
      const childBlocks = html.match(/<div class="pl-6 space-y-0\.5 py-0\.5">[\s\S]*?<\/div><\/div><\/div>/g) || [];
      assert.ok(childBlocks.length >= 2, 'Expected expanded child groups in SidebarNav');
      for (const block of childBlocks) {
        assert.doesNotMatch(block, /data-icon="/, 'SidebarNav child menu items must not render icons (Kiểu 1)');
      }

      const adminHtml = fs.readFileSync(path.join(REPO_ROOT, 'admin.html'), 'utf8');
      const adminJs = fs.readFileSync(path.join(REPO_ROOT, 'admin.js'), 'utf8');
      assert.match(adminHtml, /\.wa-org-sublist\b/);
      assert.match(adminHtml, /\.wa-org-group-hdr\b/);
      assert.match(adminHtml, /\.wa-org-group-items\b/);
      assert.match(adminJs, /wa-org-sublist/);
      assert.match(adminJs, /wa-org-group-hdr/);
      assert.match(adminJs, /wa-org-group-items/);
    } finally {
      cleanup();
    }
  });

  it('IV.2 — APP-519304 is registered in /admin ADMIN_MINI_WEBAPPS, wired in ecom.html & storefront.js, and mounts cleanly', () => {
    const adminJs = fs.readFileSync(path.join(REPO_ROOT, 'admin.js'), 'utf8');
    assert.match(adminJs, /code:\s*'APP-519304'[\s\S]{0,200}stage:\s*'Đang chạy'/);

    const ecomHtml = fs.readFileSync(path.join(REPO_ROOT, 'ecom.html'), 'utf8');
    const storefrontJs = fs.readFileSync(path.join(REPO_ROOT, 'storefront.js'), 'utf8');
    assert.match(ecomHtml, /id="miniAppMount"/);
    assert.match(ecomHtml, /assets\/app-519304\.js/);
    assert.match(storefrontJs, /APP-519304/);
    assert.match(storefrontJs, /FdlApp519304/);

    const { FdlApp519304, FdlLunarEngine } = require(path.join(REPO_ROOT, 'assets/app-519304.js'));
    let renderedHtml = '';
    const mockMount = {
      style: {},
      set innerHTML(v) {
        renderedHtml = String(v);
      },
      get innerHTML() {
        return renderedHtml;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
    };
    FdlApp519304.mount(mockMount);
    assert.match(renderedHtml, /app519-cal-cell/);
    assert.match(renderedHtml, /Âm lịch|Chủ Nhật \/ Mùng 1 \/ Rằm/);
    const tet = FdlLunarEngine.getDayInfo(29, 1, 2025);
    assert.equal(tet.canChi.year, 'Ất Tỵ');
    assert.equal(tet.lunarHoliday, 'Mùng 1 Tết Nguyên Đán');
  });

  it('V.1 & V.2 — AccountPage hides >7d stale sessions and displays originHost labels (Dev local vs Production)', async () => {
    const { mod, cleanup } = await loadComponentModule('pages/AccountPage.jsx');
    try {
      const AccountPage = mod.default;
      const now = Date.now();
      const html = renderToStaticMarkup(
        React.createElement(AccountPage, {
          user: { uid: 'u1', email: 'chu@shop.vn', providerData: [{ providerId: 'password' }] },
          wsId: 'ws_1',
          workspace: { shopName: 'Shop 3012' },
          roleMode: 'owner',
          currentDeviceId: 'dev_local',
          activeSessions: [
            {
              id: 'dev_local',
              deviceId: 'dev_local',
              deviceLabel: 'Chrome Windows',
              email: 'chu@shop.vn',
              lastActiveMs: now - 5000,
              originHost: 'localhost:3000',
              revoked: false,
            },
            {
              id: 'dev_prod',
              deviceId: 'dev_prod',
              deviceLabel: 'Safari iPhone',
              email: 'chu@shop.vn',
              lastActiveMs: now - 60000,
              originHost: 'filedilam.web.app',
              revoked: false,
            },
            {
              id: 'dev_stale',
              deviceId: 'dev_stale',
              deviceLabel: 'Thiết bị cũ 8 ngày',
              email: 'chu@shop.vn',
              lastActiveMs: now - SESSION_MAX_AGE_MS - 3600_000,
              originHost: 'old.example.com',
              revoked: false,
            },
          ],
        })
      );
      assert.match(html, /localhost:3000/);
      assert.match(html, /Phiên Dev local/);
      assert.match(html, /filedilam\.web\.app/);
      assert.match(html, /Production/);
      assert.doesNotMatch(html, /Thiết bị cũ 8 ngày/);
      assert.doesNotMatch(html, /old\.example\.com/);
    } finally {
      cleanup();
    }
  });

  it('V.3, V.4 & VII.1 — SimpleSettingsPage renders space-y-14, Màu 3 + Chữ nhấn (Màu 1) preview, and VTP Excel SCN without API token inputs', async () => {
    const { mod, cleanup } = await loadComponentModule('pages/ExtraPages.jsx');
    try {
      const { SimpleSettingsPage, CustomersPage } = mod;

      const vars = buildThemeCssVars('charcoal', 'amber', 'rose');
      assert.equal(vars['--fdl-accent'], SHOP_THEMES.rose.primary);

      const hubHtml = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          brandScopeKey: 'ws_3012',
          wsId: 'ws_3012',
          initialTab: 'hub',
          workspace: { shopName: 'Shop 3012' },
          shopBrand: { shopName: 'Shop 3012' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(hubHtml, /space-y-14/);

      const themeHtml = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          brandScopeKey: 'ws_3012',
          wsId: 'ws_3012',
          initialTab: 'theme',
          workspace: { shopName: 'Shop 3012' },
          shopBrand: { shopName: 'Shop 3012', themeId: 'charcoal', secondaryThemeId: 'amber', tertiaryThemeId: 'rose' },
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(themeHtml, />Màu 1</);
      assert.match(themeHtml, />Màu 2</);
      assert.match(themeHtml, />Màu 3</);
      assert.match(themeHtml, />Chữ nhấn \(Màu 1\)</);
      assert.ok(themeHtml.includes(SHOP_THEMES.rose.primary), 'Preview bar chart must apply Màu 3 primary color');

      const shippingHtml = renderToStaticMarkup(
        React.createElement(SimpleSettingsPage, {
          brandScopeKey: 'ws_3012',
          wsId: 'ws_3012',
          initialTab: 'shipping',
          user: { uid: 'u1', email: 'chu@shop.vn' },
          workspace: { shopName: 'Shop 3012' },
          roleMode: 'owner',
          industryId: 'retail_fnb',
          preset: resolveIndustryPreset('retail_fnb'),
        })
      );
      assert.match(shippingHtml, /Viettel Post — Xuất Excel chuẩn 22 cột \(SCN\)/);
      assert.doesNotMatch(shippingHtml, /Token API Viettel Post|Mật khẩu Viettel Post/);
      assert.match(shippingHtml, /Giao Hàng Nhanh \(GHN\)/);
      assert.match(shippingHtml, /Giao Hàng Tiết Kiệm \(GHTK\)/);

      // V.5: CustomersPage renders loyalty points column/badge & policy summary
      const customersHtml = renderToStaticMarkup(
        React.createElement(CustomersPage, {
          wsId: 'ws_3012',
          partners: [
            {
              id: 'CUS-301201',
              kind: 'customer',
              name: 'Khách Thân Thiết',
              phone: '0909111222',
              loyaltyPoints: 125,
              totalSpent: 2500000,
              debtBalance: 0,
            },
          ],
          orders: [
            {
              id: 'POS-301201',
              customerId: 'CUS-301201',
              customerPhone: '0909111222',
              total: 150000,
              pointsEarned: 15,
              pointsRedeemed: 5,
              pointsDiscountAmount: 5000,
              dateStr: '30/12/2026',
            },
          ],
          loyaltyConfig: { enabled: true, earnAmountPerPoint: 10000, redeemValuePerPoint: 1000 },
        })
      );
      assert.match(customersHtml, /Khách Thân Thiết/);
      assert.match(customersHtml, /125/);
    } finally {
      cleanup();
    }
  });

  it('VI.1, VI.2 & VI.3 — TopNavBar removes Hướng dẫn sử dụng, ChatCenterPage separates support vs tickets without (TCK-)/2 tầng, /admin upgrades #waTicketDrawer', async () => {
    // VI.2: TopNavBar Support dropdown
    {
      const { mod, cleanup } = await loadComponentModule('components/TopNavBar.jsx', { forceSupportOpen: true });
      try {
        const html = renderToStaticMarkup(
          React.createElement(mod.default, {
            industryId: 'retail_fnb',
            preset: resolveIndustryPreset('retail_fnb'),
            workspace: { shopName: 'Shop 3012' },
            tab: 'dashboard',
          })
        );
        assert.match(html, /Hỏi nhanh Trợ lý/);
        assert.match(html, /Zalo 0938 134 576/);
        assert.match(html, /Báo lỗi &amp; Góp ý/);
        assert.doesNotMatch(html, /\(TCK-\)/);
        assert.doesNotMatch(html, /Hướng dẫn sử dụng/);
      } finally {
        cleanup();
      }
    }

    // VI.1: ChatCenterPage channels + 4 Ticket categories
    {
      const { mod, cleanup } = await loadComponentModule('pages/ChatCenterPage.jsx', { forceChatChannel: 'support' });
      try {
        const html = renderToStaticMarkup(
          React.createElement(mod.default, {
            user: { uid: 'u1', email: 'chu@shop.vn' },
            wsId: 'ws_3012',
            workspace: { shopName: 'Shop 3012', shopCode: 'SHP-3012' },
            initialChannel: 'support',
          })
        );
        assert.match(html, /Hỗ trợ nhanh/);
        assert.match(html, /Báo lỗi &amp; Góp ý/);
        assert.doesNotMatch(html, /2 tầng|Tầng 1:|Tầng 2:|\(TCK-\)/);
        assert.match(html, /Ghi chú &amp; Bàn giao nội bộ/);
        assert.match(html, /Lỗi không lưu \/ treo tải/);
        assert.match(html, /Lệch số \/ lệch kho/);
        assert.match(html, /Lỗi kết nối ĐVVC/);
        assert.match(html, /Đánh giá tuần &amp; Góp ý cải tiến/);
      } finally {
        cleanup();
      }
    }

    // VI.3: /admin #waTicketDrawer structure
    const adminHtml = fs.readFileSync(path.join(REPO_ROOT, 'admin.html'), 'utf8');
    const adminJs = fs.readFileSync(path.join(REPO_ROOT, 'admin.js'), 'utf8');
    for (const id of [
      'waTicketDrawer',
      'waTicketDrawerCodeBadge',
      'waTicketDrawerCategoryBadge',
      'waTicketDrawerStatusBadge',
      'waTicketShopContext',
      'waTicketMessagesWrap',
    ]) {
      assert.ok(adminHtml.includes(`id="${id}"`), `admin.html missing #${id}`);
    }
    assert.match(adminJs, /function openWaTicketDrawer\(/);
  });

  it('VII.3 — ManagerPasscodeModal renders 6-digit passcode prompt cleanly', async () => {
    const { mod, cleanup } = await loadComponentModule('components/ManagerPasscodeModal.jsx');
    try {
      const ManagerPasscodeModal = mod.default;
      const html = renderToStaticMarkup(
        React.createElement(ManagerPasscodeModal, {
          open: true,
          wsId: 'ws_3012',
          managerPasscodeHash: '',
          roleMode: 'owner',
          user: { uid: 'u1', email: 'chu@shop.vn' },
        })
      );
      assert.match(html, /grid-cols-6/);
      assert.match(html, /maxLength="6"/);
      assert.match(html, /Passcode Quản lý 6 chữ số/);
    } finally {
      cleanup();
    }
  });
});
