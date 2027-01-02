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
  CORE_12_MODULES,
  CORE_12_MODULES_MAP,
  INDUSTRY_CATEGORIES_L1,
  getModuleDisplayLabel,
  resolveIndustryPreset,
  resolveWorkspaceEnabledModules,
  syncModulesAndPosToggles,
} from './industryPresets.js';
import {
  SEEDED_INDUSTRY_KEYS,
  getDemoDataset,
  getExtraDemoCollections,
} from './demoData.js';
import { isDemoRecord } from './setupProgress.js';
import {
  computeStockDeductions,
  resolveCartItemEffectiveQty,
} from './quota.js';
import {
  deductLotsFefo,
} from './inventoryLots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

const EXPECTED_13_MODULE_FILES = [
  'BookingsTimelineModule.jsx',
  'BranchTransferPage.jsx',
  'ContractsRentalPage.jsx',
  'FleetConsignmentPage.jsx',
  'LotExpiryPage.jsx',
  'OrderExchangeModal.jsx',
  'ProductionOrdersPage.jsx',
  'SerialWarrantyPage.jsx',
  'ServicePackagesPage.jsx',
  'TableKdsQrModule.jsx',
  'UtilityBillingPage.jsx',
  'VariantsMatrixPage.jsx',
  'WeightPricingModule.jsx',
];

const NEW_20_MODULE_SUBCOLLECTIONS = [
  'production_orders',
  'branch_transfers',
  'product_lots',
  'product_serials',
  'warranty_tickets',
  'service_packages',
  'contracts',
  'utility_readings',
  'trip_manifests',
  'post_production',
  'delivery_batches',
  'exchange_tickets',
  'repair_orders',
  'vehicle_profiles',
  'room_units',
  'loss_adjustments',
  'waybills',
  'rental_handovers',
  'labo_orders',
  'laundry_tickets',
];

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

  globalThis.__fdlPlan010127StoreHooks = {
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
    name: 'plan010127-posstore-stub',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-fb', namespace: 'p0101s' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-fs', namespace: 'p0101s' }));
      build.onLoad({ filter: /^stub-fb$/, namespace: 'p0101s' }, () => ({
        contents: 'export const db = { __mem: true }; export const auth = null;',
        loader: 'js',
      }));
      build.onLoad({ filter: /^stub-fs$/, namespace: 'p0101s' }, () => ({
        contents: `
          const h = () => globalThis.__fdlPlan010127StoreHooks;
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
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}_${Math.random()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPlan010127StoreHooks;
    },
  };
}

async function loadStubbedModule(relPathFromSrc) {
  globalThis.__fdlPlan010127CompHooks = { React, LucideAll };
  const stubPlugin = {
    name: 'plan010127-comp-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'p0101c' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'p0101c' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'p0101c' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'p0101c' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'p0101c' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'p0101c' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'p0101c' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'p0101c' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `const R = globalThis.__fdlPlan010127CompHooks.React; export default R;\n${reexports}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^lucide-stub$/, namespace: 'p0101c' }, () => {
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
      build.onLoad({ filter: /^firebase-stub$/, namespace: 'p0101c' }, () => ({
        contents: `
          export const db = { __mem: true };
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'p0101c' }, () => ({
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
      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'p0101c' }, () => ({
        contents: 'export const utils = { json_to_sheet: () => ({}), book_new: () => ({}), book_append_sheet: () => {}, sheet_to_json: () => [] }; export const read = () => ({ SheetNames: [], Sheets: {} }); export const writeFile = () => {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^echarts-stub$/, namespace: 'p0101c' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} }; export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });',
        loader: 'js',
      }));
      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'p0101c' }, () => ({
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
      delete globalThis.__fdlPlan010127CompHooks;
    },
  };
}

// =========================================================================
// 1. PHASE 0 FOUNDATION & 29/29 PARITY
// =========================================================================
describe('PLAN 010127 — Section 1: PHASE 0 Foundation & 29/29 Parity', () => {
  it('CORE_12_MODULES defines all 12 Core Modules with unique IDs, tabs, and record prefixes', () => {
    const expectedIds = [
      'production_orders',
      'branch_transfer',
      'variants_matrix',
      'lot_expiry',
      'serial_warranty',
      'bookings_timeline',
      'service_packages',
      'table_kds_qr',
      'weight_pricing',
      'fleet_consignment',
      'rental_deposit',
      'utility_billing',
    ];
    assert.equal(CORE_12_MODULES.length, 12);
    assert.deepEqual(
      CORE_12_MODULES.map((m) => m.id),
      expectedIds
    );
    for (const mod of CORE_12_MODULES) {
      assert.ok(CORE_12_MODULES_MAP[mod.id], `CORE_12_MODULES_MAP missing ${mod.id}`);
      assert.ok(typeof mod.label === 'string' && mod.label.trim().length > 0);
      assert.ok(typeof mod.groupId === 'string' && mod.groupId.trim().length > 0);
      assert.ok(typeof mod.tabId === 'string' && mod.tabId.trim().length > 0);
      assert.ok(Array.isArray(mod.tabIds) && mod.tabIds.includes(mod.tabId));
      assert.ok(typeof mod.recordPrefix === 'string' && mod.recordPrefix.trim().length > 0);
    }
  });

  it('All 29/29 L1 industries in INDUSTRY_CATEGORIES_L1 declare valid modules and moduleLabels', () => {
    assert.equal(INDUSTRY_CATEGORIES_L1.length, 29);
    const validModuleIds = new Set(CORE_12_MODULES.map((m) => m.id));
    for (const ind of INDUSTRY_CATEGORIES_L1) {
      assert.ok(Array.isArray(ind.modules) && ind.modules.length > 0, `${ind.id} must declare non-empty modules`);
      assert.ok(ind.moduleLabels && typeof ind.moduleLabels === 'object', `${ind.id} must declare moduleLabels`);
      for (const modId of ind.modules) {
        assert.ok(validModuleIds.has(modId), `${ind.id} references invalid module ${modId}`);
        const lbl = ind.moduleLabels[modId];
        assert.ok(typeof lbl === 'string' && lbl.trim().length > 0, `${ind.id}.moduleLabels.${modId} must be non-empty`);
        assert.equal(getModuleDisplayLabel(modId, ind), lbl.trim());
      }
    }
  });

  it('resolveWorkspaceEnabledModules & syncModulesAndPosToggles behave deterministically', () => {
    const fnbPreset = resolveIndustryPreset('retail_fnb');
    const defaultEnabled = resolveWorkspaceEnabledModules(fnbPreset, null);
    assert.deepEqual(defaultEnabled, ['variants_matrix', 'table_kds_qr', 'fleet_consignment']);

    // Explicit workspace.enabledModules overrides preset defaults and strips unknown IDs, keeping canonical order
    const explicitEnabled = resolveWorkspaceEnabledModules(fnbPreset, {
      enabledModules: ['utility_billing', 'unknown_xyz', 'production_orders', 'utility_billing'],
    });
    assert.deepEqual(explicitEnabled, ['production_orders', 'utility_billing']);

    // Toggling module -> updates POS feature toggles
    const modToToggle = syncModulesAndPosToggles(
      ['table_kds_qr', 'rental_deposit', 'utility_billing'],
      {},
      resolveIndustryPreset('wedding'),
      { changedModuleId: 'rental_deposit' }
    );
    assert.equal(modToToggle.posFeatureToggles.enableKitchenFlow, true);
    assert.equal(modToToggle.posFeatureToggles.enableSpotMap, true);
    assert.equal(modToToggle.posFeatureToggles.enableContractMilestones, true);
    assert.equal(modToToggle.posFeatureToggles.enableTicketFlow, true);
    assert.equal(modToToggle.posFeatureToggles.enableUtilityMeter, true);

    // Toggling POS feature -> updates enabledModules bidirectionally (garage vehicle tracking -> serial_warranty)
    const toggleToMod = syncModulesAndPosToggles(
      ['bookings_timeline'],
      { enableVehicleTracking: true, enableTicketFlow: true, enableUtilityMeter: true },
      resolveIndustryPreset('garage'),
      { changedToggleKey: 'enableVehicleTracking' }
    );
    assert.ok(toggleToMod.enabledModules.includes('serial_warranty'));
    assert.ok(toggleToMod.enabledModules.includes('utility_billing'));
    assert.equal(toggleToMod.posFeatureToggles.enableVehicleTracking, true);

    // Turning off table_kds_qr on Spa turns off enableSpotMap
    const spaOff = syncModulesAndPosToggles(
      ['bookings_timeline', 'service_packages'],
      { enableSpotMap: true },
      resolveIndustryPreset('spa_salon'),
      { changedModuleId: 'table_kds_qr' }
    );
    assert.equal(spaOff.posFeatureToggles.enableSpotMap, false);
    assert.equal(spaOff.posFeatureToggles.enableKitchenFlow, false);
  });

  it('demoData.js generates distinct datasets for all 29/29 SEEDED_INDUSTRY_KEYS and all 20 new module subcollections stamped isDemo: true', () => {
    assert.equal(SEEDED_INDUSTRY_KEYS.length, 29);
    const l1Ids = INDUSTRY_CATEGORIES_L1.map((c) => c.id);
    for (const id of l1Ids) {
      assert.ok(SEEDED_INDUSTRY_KEYS.includes(id), `SEEDED_INDUSTRY_KEYS missing ${id}`);
    }

    const signatures = new Set();
    for (const indKey of SEEDED_INDUSTRY_KEYS) {
      const ds = getDemoDataset(indKey);
      assert.ok(Array.isArray(ds.products) && ds.products.length > 0, `${indKey} missing demo products`);
      assert.ok(Array.isArray(ds.orders) && ds.orders.length > 0, `${indKey} missing demo orders`);
      assert.ok(Array.isArray(ds.cashbook) && ds.cashbook.length > 0, `${indKey} missing demo cashbook`);
      assert.ok(Array.isArray(ds.shifts) && ds.shifts.length > 0, `${indKey} missing demo shifts`);
      assert.ok(Array.isArray(ds.stockIns) && ds.stockIns.length > 0, `${indKey} missing demo stockIns`);
      assert.ok(Array.isArray(ds.staff) && ds.staff.length > 0, `${indKey} missing demo staff`);

      for (const rec of [...ds.products, ...ds.orders, ...ds.cashbook, ...ds.shifts, ...ds.stockIns, ...ds.staff, ...ds.attendance]) {
        assert.equal(rec.isDemo, true, `${indKey} base record ${rec.id} must have isDemo: true`);
      }

      const sig = `${ds.products[0].id}:${ds.products[0].name}`;
      signatures.add(sig);

      const extra = getExtraDemoCollections(indKey);
      for (const subcol of NEW_20_MODULE_SUBCOLLECTIONS) {
        assert.ok(
          Array.isArray(extra[subcol]) && extra[subcol].length > 0,
          `${indKey} getExtraDemoCollections missing non-empty ${subcol}`
        );
        for (const rec of extra[subcol]) {
          assert.equal(rec.isDemo, true, `${indKey}.${subcol} record ${rec.id} must have isDemo: true`);
        }
      }
      assert.equal(extra.loyaltyConfig?.isDemo, true);
    }
    assert.equal(signatures.size, 29, 'All 29/29 seeded industries must produce distinct product datasets');
  });

  it('isDemoRecord & clearWorkspaceDemoData enforce strict isDemo === true invariant (never deletes isDemo: false)', async () => {
    // 1. Pure isDemoRecord check
    assert.equal(isDemoRecord({ id: 'PRD-100001', isDemo: false }, 'product'), false);
    assert.equal(isDemoRecord({ id: 'PRD-999999', isDemo: true }, 'product'), true);
    assert.equal(isDemoRecord({ id: 'PRD-100001' }, 'product'), true); // legacy undefined fallback
    assert.equal(isDemoRecord({ id: 'PRD-888888' }, 'product'), false);

    // 2. Firestore clearWorkspaceDemoData preserves isDemo: false even if id === 'PRD-100001'
    const docsState = new Map([
      ['webapp_workspaces/ws-iso', { ownerUid: 'u1', promotions: [{ id: 'PRM-910001', isDemo: true }, { id: 'PRM-888001', isDemo: false }] }],
      ['webapp_workspaces/ws-iso/products/PRD-100001', { id: 'PRD-100001', name: 'SP Thật của chủ shop', isDemo: false }],
      ['webapp_workspaces/ws-iso/products/PRD-200001', { id: 'PRD-200001', name: 'SP Mẫu', isDemo: true }],
      ['webapp_workspaces/ws-iso/contracts/CONT-910101', { id: 'CONT-910101', isDemo: true }],
      ['webapp_workspaces/ws-iso/contracts/CONT-888001', { id: 'CONT-888001', isDemo: false }],
    ]);

    const prevLs = globalThis.localStorage;
    const memLs = createMemoryLocalStorage();
    globalThis.localStorage = memLs;

    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      // Also seed guest localStorage entries
      storeMod.saveDemoSubcollection('ws-iso', 'products', [
        { id: 'PRD-100001', name: 'SP Thật Local', isDemo: false },
        { id: 'PRD-200001', name: 'SP Mẫu Local', isDemo: true },
      ]);
      storeMod.saveDemoSubcollection('ws-iso', 'production_orders', [
        { id: 'MFG-910001', isDemo: true },
        { id: 'MFG-888001', isDemo: false },
      ]);

      await storeMod.clearWorkspaceDemoData('ws-iso', { isDemoMode: false });

      // Real user records MUST survive
      assert.ok(docsState.get('webapp_workspaces/ws-iso/products/PRD-100001'));
      assert.equal(docsState.get('webapp_workspaces/ws-iso/products/PRD-100001').isDemo, false);
      assert.ok(docsState.get('webapp_workspaces/ws-iso/contracts/CONT-888001'));

      // Demo records MUST be deleted
      assert.equal(docsState.get('webapp_workspaces/ws-iso/products/PRD-200001'), undefined);
      assert.equal(docsState.get('webapp_workspaces/ws-iso/contracts/CONT-910101'), undefined);

      // Promotions filtered strictly
      const wsAfter = docsState.get('webapp_workspaces/ws-iso');
      assert.equal(wsAfter.demoCleared, true);
      assert.deepEqual(wsAfter.promotions.map((p) => p.id), ['PRM-888001']);

      // localStorage filtered strictly
      const localProds = storeMod.loadDemoSubcollection('ws-iso', 'products', []);
      assert.deepEqual(localProds.map((p) => p.id), ['PRD-100001']);
      const localMfg = storeMod.loadDemoSubcollection('ws-iso', 'production_orders', []);
      assert.deepEqual(localMfg.map((m) => m.id), ['MFG-888001']);
    } finally {
      cleanup();
      globalThis.localStorage = prevLs;
    }
  });
});

// =========================================================================
// 2. MODULAR ARCHITECTURE & PROTECTED INVARIANTS
// =========================================================================
describe('PLAN 010127 — Section 2: Modular Architecture & Protected Invariants', () => {
  it('All 13 module files exist under pos-app/src/modules/ and compile/export cleanly', async () => {
    const modulesDir = path.join(POS_APP_ROOT, 'src/modules');
    const actualFiles = fs.readdirSync(modulesDir).filter((f) => f.endsWith('.jsx')).sort();
    assert.deepEqual(actualFiles, [...EXPECTED_13_MODULE_FILES].sort());

    for (const file of EXPECTED_13_MODULE_FILES) {
      const { mod, cleanup } = await loadStubbedModule(`modules/${file}`);
      try {
        const exportValues = Object.values(mod);
        assert.ok(exportValues.length >= 1, `${file} must export at least one symbol`);
        assert.ok(
          exportValues.some((v) => typeof v === 'function'),
          `${file} must export at least one component or helper function`
        );
      } finally {
        cleanup();
      }
    }
  });

  it('PosPage.jsx preserves placeholderLines.length === 4 and Step 1 / Step 2 / delivery markers', () => {
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    const placeholderLines = posSrc
      .split(/\r?\n/)
      .filter((line) => /(?:^|\s)placeholder\s*=/.test(line));
    assert.equal(placeholderLines.length, 4, 'PosPage.jsx must keep exact 4 placeholder= lines');
    for (const line of placeholderLines) {
      assert.match(line, /Tìm (hàng hóa|mã đơn)|Chọn (?:mã )?Serial/);
    }

    const step1Idx = posSrc.indexOf('Step 1: Bottom Freeze ONLY 3-line Totals + Proceed CTA');
    const step2Idx = posSrc.indexOf('Step 2: Back Bar');
    const deliveryIdx = posSrc.indexOf("posMode === 'delivery'", step2Idx);
    assert.ok(step1Idx > 0, 'Step 1 marker missing in PosPage.jsx');
    assert.ok(step2Idx > step1Idx, 'Step 2 marker missing or out of order in PosPage.jsx');
    assert.ok(deliveryIdx > step2Idx, 'Delivery mode marker missing or out of order in PosPage.jsx');
  });

  it('PLAN_3112.md is unmodified and SUBCOL_ID_PREFIX registers all 20 module subcollections', async () => {
    const diffOut = execFileSync('git', ['diff', '--', 'PLAN_3112.md'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.equal(diffOut.trim(), '', 'PLAN_3112.md must remain completely unmodified');

    const { mod: storeMod, cleanup } = await loadStubbedPosStore();
    try {
      for (const subcol of NEW_20_MODULE_SUBCOLLECTIONS) {
        assert.ok(
          typeof storeMod.SUBCOL_ID_PREFIX[subcol] === 'string' && storeMod.SUBCOL_ID_PREFIX[subcol].length >= 2,
          `SUBCOL_ID_PREFIX missing ${subcol}`
        );
      }
    } finally {
      cleanup();
    }
  });
});

// =========================================================================
// 3. CORE MATH, AUTO-SYNC & EDGE CASES (PHASE 1–29)
// =========================================================================
describe('PLAN 010127 — Section 3: Core Math, Auto-Sync & Edge Cases (PHASE 1–29)', () => {
  it('computeStockDeductions & resolveCartItemEffectiveQty: 3-level unit conversion, weightNetQty & backward compatibility', async () => {
    // 1. Pure math: unitConversionFactor: 24 deducts 24 base units per carton
    assert.equal(resolveCartItemEffectiveQty({ id: 'PRD-1', qty: 2, unitConversionFactor: 24 }), 48);
    assert.equal(resolveCartItemEffectiveQty({ id: 'PRD-1', qty: 1, weightNetQty: 1.45, unitConversionFactor: 24 }), 1.45);
    assert.equal(resolveCartItemEffectiveQty({ id: 'PRD-1', qty: 3 }), 3);
    assert.equal(resolveCartItemEffectiveQty({ id: 'PRD-1', qty: 3, unitConversionFactor: 1 }), 3);
    assert.equal(resolveCartItemEffectiveQty({ id: 'PRD-1', qty: 2, isSessionRedeem: true }), 0);

    const deductions = computeStockDeductions(
      [
        { id: 'PRD-BEER', qty: 2, unitConversionFactor: 24 },
        { id: 'PRD-FISH', qty: 1, weightNetQty: 1.35 },
        { id: 'PRD-STD', qty: 4 },
        { id: 'PRD-LATTE', qty: 2, unitConversionFactor: 2 },
      ],
      {
        'PRD-BEER': { stock: 240 },
        'PRD-FISH': { stock: 10 },
        'PRD-STD': { stock: 20 },
        'PRD-LATTE': { stock: 10, recipe: [{ materialId: 'MAT-MILK', qty: 0.25 }] },
      }
    );
    assert.equal(deductions['PRD-BEER'], 48);
    assert.equal(deductions['PRD-FISH'], 1.35);
    assert.equal(deductions['PRD-STD'], 4);
    assert.equal(deductions['MAT-MILK'], 1); // 2 * 2 * 0.25

    // 2. Round-trip checkout & delete reversal in posStore
    const docsState = new Map([
      ['webapp_workspaces/ws-conv/products/PRD-BEER', { id: 'PRD-BEER', name: 'Bia Lon', stock: 100 }],
      ['webapp_workspaces/ws-conv/products/PRD-FISH', { id: 'PRD-FISH', name: 'Cá thu', stock: 10 }],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const orderId = await storeMod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Thu ngân' },
        wsId: 'ws-conv',
        cartItems: [
          { id: 'PRD-BEER', name: 'Bia (Thùng 24)', price: 320000, qty: 2, unitConversionFactor: 24 },
          { id: 'PRD-FISH', name: 'Cá thu cân ký', price: 240000, qty: 1, weightNetQty: 1.25 },
        ],
        totals: { subtotal: 940000, discount: 0, surcharge: 0, total: 940000 },
        paymentMethod: 'cash',
        preferredOrderId: 'POS-950001',
      });
      assert.equal(docsState.get('webapp_workspaces/ws-conv/products/PRD-BEER').stock, 52);
      assert.equal(docsState.get('webapp_workspaces/ws-conv/products/PRD-FISH').stock, 8.75);

      await storeMod.deleteOrderTransaction({
        wsId: 'ws-conv',
        order: docsState.get(`webapp_workspaces/ws-conv/orders/${orderId}`),
      });
      assert.equal(docsState.get('webapp_workspaces/ws-conv/products/PRD-BEER').stock, 100);
      assert.equal(docsState.get('webapp_workspaces/ws-conv/products/PRD-FISH').stock, 10);
    } finally {
      cleanup();
    }
  });

  it('deductLotsFefo(..., { blockExpired: true, todayIso }) blocks expired lots while allowing valid FEFO lots, and checkout throws LOT_EXPIRED_BLOCKED', async () => {
    const lots = [
      { id: 'LOT-OLD', lotCode: 'L01', expiryDate: '2026-12-01', qty: 5, active: true },
      { id: 'LOT-VALID-1', lotCode: 'L02', expiryDate: '2027-02-01', qty: 3, active: true },
      { id: 'LOT-VALID-2', lotCode: 'L03', expiryDate: '2027-06-01', qty: 4, active: true },
    ];

    // Valid deduction skips expired LOT-OLD and takes FEFO from L02 then L03
    const okRes = deductLotsFefo(lots, 5, { blockExpired: true, todayIso: '2027-01-01' });
    assert.equal(okRes.remainingUncovered, 0);
    assert.deepEqual(
      okRes.lotAllocations.map((a) => [a.lotId, a.qty]),
      [
        ['LOT-VALID-1', 3],
        ['LOT-VALID-2', 2],
      ]
    );
    assert.equal(okRes.nextLots.find((l) => l.id === 'LOT-OLD').qty, 5);

    // Requesting more than valid lots leaves remainingUncovered > 0
    const blockedRes = deductLotsFefo(lots, 8, { blockExpired: true, todayIso: '2027-01-01' });
    assert.equal(blockedRes.remainingUncovered, 1);

    // Default blockExpired: false allows deducting expired lot (backward compatible)
    const legacyRes = deductLotsFefo(lots, 5, { todayIso: '2027-01-01' });
    assert.equal(legacyRes.remainingUncovered, 0);
    assert.equal(legacyRes.lotAllocations[0].lotId, 'LOT-OLD');

    // End-to-end checkout blocks expired-only lot when blockExpiredLots: true
    const docsState = new Map([
      [
        'webapp_workspaces/ws-pharma',
        { ownerUid: 'u1', industryId: 'pharmacy', blockExpiredLots: true },
      ],
      [
        'webapp_workspaces/ws-pharma/products/PRD-MED',
        {
          id: 'PRD-MED',
          name: 'Thuốc A',
          stock: 5,
          trackExpiry: true,
          lots: [{ id: 'LOT-EXP', lotCode: 'EXP-1', expiryDate: '2020-01-01', qty: 5, active: true }],
        },
      ],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      await assert.rejects(
        () =>
          storeMod.checkoutOrderTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-pharma',
            cartItems: [{ id: 'PRD-MED', name: 'Thuốc A', price: 20000, qty: 1 }],
            totals: { subtotal: 20000, discount: 0, surcharge: 0, total: 20000 },
            paymentMethod: 'cash',
          }),
        /LOT_EXPIRED_BLOCKED/
      );
    } finally {
      cleanup();
    }
  });

  it('parseScaleBarcode parses EAN-13 electronic scale barcodes (20XXXXXWWWWWC) into PLU + kg weight', async () => {
    const { mod, cleanup } = await loadStubbedModule('modules/WeightPricingModule.jsx');
    try {
      const parsed = mod.parseScaleBarcode('2000123014505');
      assert.ok(parsed);
      assert.equal(parsed.prefix, '20');
      assert.equal(parsed.pluCode, '00123');
      assert.equal(parsed.weightGrams, 1450);
      assert.equal(parsed.weightKg, 1.45);

      const parsed29 = mod.parseScaleBarcode('29-98765-00250-1');
      assert.ok(parsed29);
      assert.equal(parsed29.pluCode, '98765');
      assert.equal(parsed29.weightKg, 0.25);

      assert.equal(mod.parseScaleBarcode('8936001234567'), null); // non-scale prefix
      assert.equal(mod.parseScaleBarcode('2000123000001'), null); // zero weight
      assert.equal(mod.parseScaleBarcode('12345'), null); // invalid length
    } finally {
      cleanup();
    }
  });

  it('KITCHEN_STATIONS_4 & splitTicketByStations split mixed multi-station orders into separate station tickets', async () => {
    const { mod, cleanup } = await loadStubbedModule('modules/TableKdsQrModule.jsx');
    try {
      assert.equal(mod.KITCHEN_STATIONS_4.length, 5); // all + 4 stations
      const stationIds = mod.KITCHEN_STATIONS_4.map((s) => s.id);
      assert.deepEqual(stationIds, ['all', 'hot_kitchen', 'grill_hotpot', 'bar_drinks', 'dessert']);

      const mixedTicket = {
        id: 'KTK-500001',
        tableName: 'Bàn 05',
        items: [
          { id: 'PRD-1', name: 'Cơm tấm Sườn Bì Chả', category: 'Món chính', qty: 1 },
          { id: 'PRD-2', name: 'Lẩu thái hải sản', category: 'Lẩu nướng', qty: 1 },
          { id: 'PRD-3', name: 'Trà đào cam sả', category: 'Đồ uống', qty: 2 },
          { id: 'PRD-4', name: 'Chè khúc bạch', category: 'Tráng miệng', qty: 2 },
        ],
      };

      const split = mod.splitTicketByStations(mixedTicket);
      assert.equal(split.length, 4);
      assert.deepEqual(
        split.map((s) => s.stationId),
        ['hot_kitchen', 'grill_hotpot', 'bar_drinks', 'dessert']
      );
      assert.equal(split.find((s) => s.stationId === 'bar_drinks').ticket.station, 'bar');
      assert.equal(split.find((s) => s.stationId === 'hot_kitchen').items[0].name, 'Cơm tấm Sườn Bì Chả');
      assert.equal(split.find((s) => s.stationId === 'grill_hotpot').items[0].name, 'Lẩu thái hải sản');
      assert.equal(split.find((s) => s.stationId === 'dessert').items[0].name, 'Chè khúc bạch');
    } finally {
      cleanup();
    }
  });

  it('checkRentalDateConflict blocks overlapping dates for same productId and allows non-overlapping / returned handovers', async () => {
    const { mod: storeMod, cleanup } = await loadStubbedPosStore();
    try {
      const existing = [
        { id: 'RNT-100001', productId: 'PRD-DRESS-1', pickupDate: '2027-02-10', returnDate: '2027-02-14', status: 'rented', active: true },
        { id: 'RNT-100002', productId: 'PRD-DRESS-1', pickupDate: '2027-02-01', returnDate: '2027-02-05', status: 'returned', active: true },
        { id: 'RNT-100003', productId: 'PRD-CAM-2', pickupDate: '2027-02-10', returnDate: '2027-02-14', status: 'reserved', active: true },
      ];

      // Overlap with RNT-100001
      const c1 = storeMod.checkRentalDateConflict(existing, {
        productId: 'PRD-DRESS-1',
        pickupDate: '2027-02-13',
        returnDate: '2027-02-16',
      });
      assert.equal(c1.length, 1);
      assert.equal(c1[0].id, 'RNT-100001');

      // Exact boundary touch is overlap (pickup == returnDate)
      const cTouch = storeMod.checkRentalDateConflict(existing, {
        productId: 'PRD-DRESS-1',
        pickupDate: '2027-02-14',
        returnDate: '2027-02-15',
      });
      assert.equal(cTouch.length, 1);

      // Non-overlapping date range allowed
      const okFuture = storeMod.checkRentalDateConflict(existing, {
        productId: 'PRD-DRESS-1',
        pickupDate: '2027-02-15',
        returnDate: '2027-02-18',
      });
      assert.equal(okFuture.length, 0);

      // Overlapping a 'returned' handover is allowed
      const okReturned = storeMod.checkRentalDateConflict(existing, {
        productId: 'PRD-DRESS-1',
        pickupDate: '2027-02-02',
        returnDate: '2027-02-04',
      });
      assert.equal(okReturned.length, 0);

      // Excluding self ID is allowed
      const okSelf = storeMod.checkRentalDateConflict(existing, {
        productId: 'PRD-DRESS-1',
        pickupDate: '2027-02-10',
        returnDate: '2027-02-14',
        excludeId: 'RNT-100001',
      });
      assert.equal(okSelf.length, 0);
    } finally {
      cleanup();
    }
  });

  it('computeProgressiveRentalFee & saveContractTransaction payload guard, separate cashDeposits, prep order & RNT- reservation', async () => {
    const { mod: contMod, cleanup: compCleanup } = await loadStubbedModule('modules/ContractsRentalPage.jsx');
    try {
      assert.equal(contMod.computeProgressiveRentalFee(1000000, 1, '4h'), 500000);
      assert.equal(contMod.computeProgressiveRentalFee(1000000, 2, '1d'), 2000000);
      // 3d_discount: day 1-2 full rate, day 3+ -20% => 2*1M + 2*0.8M = 3.6M
      assert.equal(contMod.computeProgressiveRentalFee(1000000, 4, '3d_discount'), 3600000);
      assert.equal(contMod.computeProgressiveRentalFee(1000000, 1, 'month'), 22000000);
    } finally {
      compCleanup();
    }

    const docsState = new Map();
    const { mod: storeMod, cleanup: storeCleanup } = await loadStubbedPosStore(docsState);
    try {
      // Exceeding 700 KB payload guard throws CONTRACT_PAYLOAD_TOO_LARGE
      await assert.rejects(
        () =>
          storeMod.saveContractTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-cont',
            contract: {
              contractType: 'SERVICE',
              items: [{ name: 'Gói lớn', qty: 1, price: 5000000 }],
              generalNote: 'X'.repeat(720000),
            },
          }),
        /CONTRACT_PAYLOAD_TOO_LARGE/
      );

      // Valid contract separates cashDeposits from paidAmount, creates prep POS- order, TXN- milestone & RNT- handover
      const saved = await storeMod.saveContractTransaction({
        user: { uid: 'u1', displayName: 'Chủ studio' },
        wsId: 'ws-cont',
        contract: {
          contractType: 'SERVICE',
          customerId: 'CUS-1',
          customerName: 'Cô dâu Vy',
          customerPhone: '0909888777',
          events: [
            { id: 'EVT-1', name: 'Ngày cưới', eventDate: '2027-03-20', pickupDate: '2027-03-18', returnDate: '2027-03-22' },
          ],
          items: [
            { eventId: 'EVT-1', productId: 'PRD-VAY-1', name: 'Váy cưới đuôi cá', qty: 1, price: 4000000 },
          ],
          paymentMilestones: [
            { id: 'MS-1', name: 'Đợt 1 - Cọc dịch vụ', amount: 1500000, status: 'paid', paymentMethod: 'vietqr' },
            { id: 'MS-2', name: 'Đợt 2 - Tất toán', amount: 2500000, status: 'pending', paymentMethod: 'cash' },
          ],
          cashDeposits: [
            { id: 'DEP-1', amount: 2000000, status: 'held', method: 'cash' },
          ],
        },
        autoCreatePrepOrder: true,
        isDemoMode: false,
      });

      assert.match(saved.contract.id, /^CONT-\d{6}$/);
      assert.equal(saved.contract.totalAmount, 4000000);
      assert.equal(saved.contract.paidAmount, 1500000); // cashDeposits (2M) NOT mixed into paidAmount
      assert.equal(saved.contract.debtAmount, 2500000);
      assert.equal(saved.contract.cashDeposits[0].amount, 2000000);
      assert.match(saved.prepOrder.id, /^POS-\d{6}$/);
      assert.ok(docsState.has(`webapp_workspaces/ws-cont/orders/${saved.prepOrder.id}`));

      const rntEntries = Array.from(docsState.entries()).filter(([k]) =>
        k.startsWith('webapp_workspaces/ws-cont/rental_handovers/')
      );
      assert.equal(rntEntries.length, 1);
      assert.equal(rntEntries[0][1].status, 'reserved');

      const txnEntries = Array.from(docsState.entries()).filter(([k]) =>
        k.startsWith('webapp_workspaces/ws-cont/cashbook/TXN-')
      );
      assert.equal(txnEntries.length, 1);
      assert.equal(txnEntries[0][1].amount, 1500000);
    } finally {
      storeCleanup();
    }
  });

  it('computeUtilityMeterReading & saveUtilityBillsBatchTransaction reject new < old and generate debt orders', async () => {
    const docsState = new Map([
      [
        'webapp_workspaces/ws-utl/room_units/ROM-101',
        { id: 'ROM-101', name: 'Phòng 101', lastElectricReading: 1000, lastWaterReading: 50 },
      ],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const badElec = storeMod.computeUtilityMeterReading({
        electricStart: 1000,
        electricEnd: 990,
        electricRate: 3500,
        waterStart: 50,
        waterEnd: 55,
        waterRate: 15000,
      });
      assert.equal(badElec.valid, false);

      const badWater = storeMod.computeUtilityMeterReading({
        electricStart: 1000,
        electricEnd: 1050,
        electricRate: 3500,
        waterStart: 50,
        waterEnd: 49,
        waterRate: 15000,
      });
      assert.equal(badWater.valid, false);

      await assert.rejects(
        () =>
          storeMod.saveUtilityBillsBatchTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-utl',
            readings: [
              {
                roomId: 'ROM-101',
                roomName: 'Phòng 101',
                electricStart: 1000,
                electricEnd: 950,
                electricRate: 3500,
                waterStart: 50,
                waterEnd: 55,
                waterRate: 15000,
              },
            ],
          }),
        /điện mới/
      );

      const batchRes = await storeMod.saveUtilityBillsBatchTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-utl',
        readings: [
          {
            roomId: 'ROM-101',
            roomName: 'Phòng 101',
            tenantName: 'Anh Tuấn',
            tenantPhone: '0909123456',
            monthKey: '2027-01',
            electricStart: 1000,
            electricEnd: 1100, // 100 * 3500 = 350,000
            electricRate: 3500,
            waterStart: 50,
            waterEnd: 58, // 8 * 15000 = 120,000
            waterRate: 15000,
            roomFee: 3000000,
            serviceFee: 150000,
          },
        ],
        createDebtOrders: true,
        isDemoMode: false,
      });

      assert.equal(batchRes.savedReadings.length, 1);
      assert.match(batchRes.savedReadings[0].id, /^UTL-\d{6}$/);
      assert.equal(batchRes.savedReadings[0].totalAmount, 3620000);
      assert.equal(batchRes.generatedOrders.length, 1);
      assert.equal(batchRes.generatedOrders[0].paymentMethod, 'debt');
      assert.equal(batchRes.generatedOrders[0].debtAmount, 3620000);

      // Room meters updated & DEB- cashbook created
      const roomDoc = docsState.get('webapp_workspaces/ws-utl/room_units/ROM-101');
      assert.equal(roomDoc.lastElectricReading, 1100);
      assert.equal(roomDoc.lastWaterReading, 58);

      const debEntries = Array.from(docsState.entries()).filter(([k]) =>
        k.startsWith('webapp_workspaces/ws-utl/cashbook/DEB-')
      );
      assert.equal(debEntries.length, 1);
      assert.equal(debEntries[0][1].amount, 3620000);
    } finally {
      cleanup();
    }
  });

  it('createTripManifestTransaction computes trip expenses and produces cashbook TXN- + audit_logs LOG-', async () => {
    const docsState = new Map([
      ['webapp_workspaces/ws-trip/orders/POS-800001', { id: 'POS-800001', total: 1200000 }],
      ['webapp_workspaces/ws-trip/orders/POS-800002', { id: 'POS-800002', total: 800000 }],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const res = await storeMod.createTripManifestTransaction({
        user: { uid: 'u1', displayName: 'Điều phối viên' },
        wsId: 'ws-trip',
        driverName: 'Tài xế Minh',
        vehiclePlate: '51c-999.88',
        routeName: 'SG - Cần Thơ',
        orderIds: ['POS-800001', 'POS-800002'],
        tripExpenses: { fuel: 450000, toll: 120000, other: 30000 },
        isDemoMode: false,
      });

      assert.match(res.tripManifestId, /^TRP-\d{6}$/);
      assert.equal(res.totalExpenses, 600000);
      assert.match(res.txnEntry.id, /^TXN-\d{6}$/);
      assert.match(res.logEntry.id, /^LOG-\d{6}$/);
      assert.equal(docsState.get(`webapp_workspaces/ws-trip/cashbook/${res.txnEntry.id}`).amount, 600000);
      assert.equal(docsState.get(`webapp_workspaces/ws-trip/audit_logs/${res.logEntry.id}`).action, 'CREATE');
      assert.equal(docsState.get('webapp_workspaces/ws-trip/orders/POS-800001').tripManifestId, res.tripManifestId);
      assert.equal(docsState.get('webapp_workspaces/ws-trip/orders/POS-800002').tripManifestId, res.tripManifestId);
    } finally {
      cleanup();
    }
  });

  it('createOrderExchangeTransaction computes net price difference (Thu bù / Hoàn tiền / 0đ) and preserves original order revenue', async () => {
    const docsState = new Map([
      [
        'webapp_workspaces/ws-exg/orders/POS-700001',
        { id: 'POS-700001', total: 350000, customerName: 'Chị Mai', customerPhone: '0909111222' },
      ],
      [
        'webapp_workspaces/ws-exg/products/PRD-SHIRT',
        {
          id: 'PRD-SHIRT',
          name: 'Áo sơ mi',
          stock: 10,
          variants: [
            { id: 'VAR-M', name: 'M / Trắng', stock: 4, active: true },
            { id: 'VAR-L', name: 'L / Trắng', stock: 6, active: true },
          ],
        },
      ],
      [
        'webapp_workspaces/ws-exg/products/PRD-JACKET',
        { id: 'PRD-JACKET', name: 'Áo khoác', stock: 5 },
      ],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      // 1. Thu bù (+150,000đ)
      const upExg = await storeMod.createOrderExchangeTransaction({
        user: { uid: 'u1', displayName: 'NV A' },
        wsId: 'ws-exg',
        order: docsState.get('webapp_workspaces/ws-exg/orders/POS-700001'),
        returnedItems: [{ productId: 'PRD-SHIRT', variantId: 'VAR-M', variantName: 'M / Trắng', name: 'Áo sơ mi', qty: 1, price: 350000 }],
        newItems: [{ productId: 'PRD-JACKET', name: 'Áo khoác', qty: 1, price: 500000 }],
        paymentMethod: 'vietqr',
      });
      assert.match(upExg.exchangeTicket.id, /^EXG-\d{6}$/);
      assert.equal(upExg.exchangeTicket.priceDifference, 150000);
      assert.equal(upExg.txnEntry.type, 'in');
      assert.equal(upExg.txnEntry.amount, 150000);
      assert.equal(docsState.get('webapp_workspaces/ws-exg/orders/POS-700001').total, 350000); // Original revenue untouched
      assert.equal(docsState.get('webapp_workspaces/ws-exg/products/PRD-SHIRT').variants[0].stock, 5); // VAR-M restored 4 -> 5
      assert.equal(docsState.get('webapp_workspaces/ws-exg/products/PRD-JACKET').stock, 4); // 5 -> 4

      // 2. Hoàn tiền (-100,000đ)
      const downExg = await storeMod.createOrderExchangeTransaction({
        user: { uid: 'u1', displayName: 'NV A' },
        wsId: 'ws-exg',
        order: docsState.get('webapp_workspaces/ws-exg/orders/POS-700001'),
        returnedItems: [{ productId: 'PRD-SHIRT', variantId: 'VAR-L', name: 'Áo sơ mi', qty: 1, price: 350000 }],
        newItems: [{ productId: 'PRD-SHIRT', variantId: 'VAR-M', name: 'Áo thun', qty: 1, price: 250000 }],
      });
      assert.equal(downExg.exchangeTicket.priceDifference, -100000);
      assert.equal(downExg.txnEntry.type, 'out');
      assert.equal(downExg.txnEntry.amount, 100000);

      // 3. Đổi ngang 0đ (no cashbook TXN generated)
      const evenExg = await storeMod.createOrderExchangeTransaction({
        user: { uid: 'u1', displayName: 'NV A' },
        wsId: 'ws-exg',
        order: docsState.get('webapp_workspaces/ws-exg/orders/POS-700001'),
        returnedItems: [{ productId: 'PRD-SHIRT', variantId: 'VAR-M', name: 'Áo M', qty: 1, price: 350000 }],
        newItems: [{ productId: 'PRD-SHIRT', variantId: 'VAR-L', name: 'Áo L', qty: 1, price: 350000 }],
      });
      assert.equal(evenExg.exchangeTicket.priceDifference, 0);
      assert.equal(evenExg.txnEntry, null);
    } finally {
      cleanup();
    }
  });

  it('saveProductionOrderTransaction (MFG-), createLossAdjustmentTransaction (ADJ- yield & GPP), saveWaybillTransaction (WB-) & saveRentalHandoverTransaction (RNT-)', async () => {
    const prevLs = globalThis.localStorage;
    globalThis.localStorage = createMemoryLocalStorage();

    const docsState = new Map([
      ['webapp_workspaces/ws-ops/products/PRD-RAW-FISH', { id: 'PRD-RAW-FISH', name: 'Cá nguyên con', stock: 20 }],
      ['webapp_workspaces/ws-ops/products/PRD-FILLET', { id: 'PRD-FILLET', name: 'Cá phi lê', stock: 5 }],
      ['webapp_workspaces/ws-ops/products/PRD-CAKE', { id: 'PRD-CAKE', name: 'Bánh kem', stock: 2, cost: 0 }],
      ['webapp_workspaces/ws-ops/products/MAT-FLOUR', { id: 'MAT-FLOUR', name: 'Bột mì', stock: 50, cost: 28000 }],
    ]);
    const { mod: storeMod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      // 1. saveProductionOrderTransaction in demo/local mode (MFG-)
      const mfgDemo = await storeMod.saveProductionOrderTransaction({
        wsId: 'ws-demo-local',
        order: {
          productId: 'PRD-CAKE',
          productName: 'Bánh kem',
          qty: 10,
          status: 'completed',
          materials: [{ materialId: 'MAT-FLOUR', materialName: 'Bột mì', qtyNeeded: 5, unitCost: 28000 }],
          laborCost: 160000,
          overheadCost: 40000,
        },
        products: [
          { id: 'PRD-CAKE', name: 'Bánh kem', stock: 2, cost: 0 },
          { id: 'MAT-FLOUR', name: 'Bột mì', stock: 50, cost: 28000 },
        ],
        isDemoMode: true,
      });
      assert.match(mfgDemo.order.id, /^MFG-\d{6}$/);
      assert.equal(mfgDemo.order.computedUnitCost, 34000); // (5*28000 + 160000 + 40000) / 10
      assert.equal(mfgDemo.updatedProducts.find((p) => p.id === 'PRD-CAKE').stock, 12);
      assert.equal(mfgDemo.updatedProducts.find((p) => p.id === 'MAT-FLOUR').stock, 45);

      // 2. createLossAdjustmentTransaction: preprocessing yield + GPP temperature/humidity log (ADJ-)
      const preprocessRes = await storeMod.createLossAdjustmentTransaction({
        user: { uid: 'u1', displayName: 'Bếp trưởng' },
        wsId: 'ws-ops',
        adjustment: {
          entryType: 'preprocess',
          productId: 'PRD-RAW-FISH',
          productName: 'Cá nguyên con',
          qty: 10,
          targetProductId: 'PRD-FILLET',
          yieldQty: 6.5,
          reason: 'Phi lê cá thu',
        },
        isDemoMode: false,
      });
      assert.match(preprocessRes.adjustment.id, /^ADJ-\d{6}$/);
      assert.equal(docsState.get('webapp_workspaces/ws-ops/products/PRD-RAW-FISH').stock, 10);
      assert.equal(docsState.get('webapp_workspaces/ws-ops/products/PRD-FILLET').stock, 11.5);

      const gppRes = await storeMod.createLossAdjustmentTransaction({
        user: { uid: 'u1', displayName: 'DS Thanh' },
        wsId: 'ws-ops',
        adjustment: {
          entryType: 'gpp_log',
          temperatureC: 24.5,
          humidityPct: 58,
          reason: 'Đạt chuẩn GPP',
        },
        isDemoMode: false,
      });
      assert.match(gppRes.adjustment.id, /^ADJ-\d{6}$/);
      assert.equal(docsState.get(`webapp_workspaces/ws-ops/loss_adjustments/${gppRes.adjustment.id}`).temperatureC, 24.5);

      // 3. saveWaybillTransaction (WB-)
      const wbRes = await storeMod.saveWaybillTransaction({
        wsId: 'ws-ops',
        waybill: {
          senderName: 'Anh Hải',
          receiverName: 'Chị Lan',
          destination: 'Cần Thơ',
          packageCount: 3,
          freightFee: 150000,
        },
        isDemoMode: false,
      });
      assert.match(wbRes.waybill.id, /^WB-\d{6}$/);
      assert.ok(docsState.has(`webapp_workspaces/ws-ops/waybills/${wbRes.waybill.id}`));

      // 4. saveRentalHandoverTransaction (RNT-) + double-booking rejection
      const rnt1 = await storeMod.saveRentalHandoverTransaction({
        wsId: 'ws-ops',
        handover: {
          productId: 'PRD-VEST-1',
          productName: 'Vest Bespoke',
          pickupDate: '2027-04-01',
          returnDate: '2027-04-04',
          status: 'rented',
        },
        isDemoMode: false,
      });
      assert.match(rnt1.handover.id, /^RNT-\d{6}$/);

      await assert.rejects(
        () =>
          storeMod.saveRentalHandoverTransaction({
            wsId: 'ws-ops',
            handover: {
              productId: 'PRD-VEST-1',
              productName: 'Vest Bespoke',
              pickupDate: '2027-04-03',
              returnDate: '2027-04-06',
              status: 'rented',
            },
            isDemoMode: false,
          }),
        /RENTAL_DATE_CONFLICT/
      );
    } finally {
      cleanup();
      globalThis.localStorage = prevLs;
    }
  });
});
