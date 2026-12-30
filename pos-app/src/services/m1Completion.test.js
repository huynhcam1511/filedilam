import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build as esbuildBundle } from 'esbuild';
import { isGenericOrOtherPresetShopName } from './shopTheme.js';
import {
  PLAN_LIMITS,
  SESSION_MAX_AGE_MS,
  isSessionFresh,
  filterFreshSessions,
  evaluateDeviceSessions,
} from './quota.js';
import { evaluateStoreSetup, evaluatePosPasscodeSetup } from './setupProgress.js';

function createMemoryLocalStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    _dump: () => Object.fromEntries(store.entries()),
  };
}

describe('M1 — III.5 shopTheme.isGenericOrOtherPresetShopName', () => {
  it('detects empty, generic, stale F&B default, and other-preset default names accurately', () => {
    assert.equal(isGenericOrOtherPresetShopName('', 'restaurant'), true);
    assert.equal(isGenericOrOtherPresetShopName('   ', 'retail_fnb'), true);
    assert.equal(isGenericOrOtherPresetShopName('Cửa hàng của tôi', 'retail_fnb'), true);
    assert.equal(isGenericOrOtherPresetShopName('Cửa hàng của Tôi', 'restaurant'), true);

    // Stale 'Tiệm Cà Phê & Bánh' on non-retail_fnb industries
    assert.equal(isGenericOrOtherPresetShopName('Tiệm Cà Phê & Bánh', 'restaurant'), true);
    assert.equal(isGenericOrOtherPresetShopName('Tiệm Cà Phê & Bánh', 'fashion'), true);
    assert.equal(isGenericOrOtherPresetShopName('Tiệm Cà Phê & Bánh', ''), true);

    // Own preset's defaultShopName is NOT flagged as another preset's name
    assert.equal(isGenericOrOtherPresetShopName('Tiệm Cà Phê & Bánh', 'retail_fnb'), false);
    assert.equal(isGenericOrOtherPresetShopName('Tiệm Cà Phê & Bánh', 'IND-482910'), false);
    assert.equal(isGenericOrOtherPresetShopName('Quán Ăn & Nhà Hàng', 'restaurant'), false);

    // Another preset's defaultShopName IS flagged
    assert.equal(isGenericOrOtherPresetShopName('Quán Ăn & Nhà Hàng', 'retail_fnb'), true);
    assert.equal(isGenericOrOtherPresetShopName('Nhà Thuốc & Quầy Thuốc', 'fashion'), true);

    // Custom shop names & explicit allDefaultNames list
    assert.equal(isGenericOrOtherPresetShopName('Tiệm Trà Mây', 'restaurant'), false);
    assert.equal(
      isGenericOrOtherPresetShopName('Preset Riêng Khác', 'restaurant', ['Preset Riêng Khác']),
      true
    );
  });
});

describe('M1 — V.1 & V.2 session 7-day freshness & firestore.rules checks', () => {
  it('enforces 7-day SESSION_MAX_AGE_MS in isSessionFresh and filterFreshSessions', () => {
    assert.equal(SESSION_MAX_AGE_MS, 7 * 24 * 60 * 60 * 1000);
    const nowMs = 1_700_000_000_000;
    const exactBoundary = { deviceId: 'D1', lastActiveMs: nowMs - SESSION_MAX_AGE_MS, revoked: false };
    const expired = { deviceId: 'D2', lastActiveMs: nowMs - SESSION_MAX_AGE_MS - 1, revoked: false };
    const revokedFresh = { deviceId: 'D3', lastActiveMs: nowMs - 1000, revoked: true };
    const missingTs = { deviceId: 'D4', revoked: false };

    assert.equal(isSessionFresh(exactBoundary, nowMs), true);
    assert.equal(isSessionFresh(expired, nowMs), false);
    assert.equal(isSessionFresh(revokedFresh, nowMs), false);
    assert.equal(isSessionFresh(missingTs, nowMs), false);

    const fresh = filterFreshSessions([exactBoundary, expired, revokedFresh, missingTs], nowMs);
    assert.deepEqual(
      fresh.map((s) => s.deviceId),
      ['D1']
    );
  });

  it('prunes >7d stale sessions only when options.nowMs is supplied and returns expiredSessions/expiredCount', () => {
    const nowMs = 1_700_000_000_000;
    const sessions = [
      { id: 'S_OLD_1', deviceId: 'S_OLD_1', email: 'owner@shop.vn', lastActiveMs: nowMs - SESSION_MAX_AGE_MS - 5000, revoked: false },
      { id: 'S_OLD_2', deviceId: 'S_OLD_2', email: 'owner@shop.vn', lastActiveMs: nowMs - SESSION_MAX_AGE_MS - 1000, revoked: false },
      { id: 'S_CUR_1', deviceId: 'S_CUR_1', email: 'owner@shop.vn', lastActiveMs: nowMs - 60_000, revoked: false },
      { id: 'S_CUR_2', deviceId: 'S_CUR_2', email: 'owner@shop.vn', lastActiveMs: nowMs - 30_000, revoked: false },
      { id: 'S_CUR_3', deviceId: 'S_CUR_3', email: 'owner@shop.vn', lastActiveMs: nowMs - 10_000, revoked: false },
    ];

    // Without options.nowMs -> backward-compatible, all 5 count, S_OLD_1 (oldest) kicked on Free (max 3)
    const legacyRes = evaluateDeviceSessions(sessions, 'S_OLD_1', 'owner@shop.vn', 'owner', PLAN_LIMITS.free);
    assert.equal(legacyRes.allowed, false);

    // With options.nowMs -> 2 expired pruned, 3 fresh left, S_CUR_1 allowed & expiredSessions populated
    const freshRes = evaluateDeviceSessions(
      sessions,
      'S_CUR_1',
      'owner@shop.vn',
      'owner',
      PLAN_LIMITS.free,
      { nowMs }
    );
    assert.equal(freshRes.allowed, true);
    assert.equal(freshRes.expiredCount, 2);
    assert.deepEqual(
      freshRes.expiredSessions.map((s) => s.deviceId),
      ['S_OLD_1', 'S_OLD_2']
    );
  });

  it('includes originHost in isValidSessionDoc and ticketCategory/currentHost in isValidSupportTicketBase', () => {
    const rulesUrl = new URL('../../../firestore.rules', import.meta.url);
    const rulesText = fs.readFileSync(rulesUrl, 'utf8');
    const sessionBlock = rulesText.slice(
      rulesText.indexOf('function isValidSessionDoc'),
      rulesText.indexOf('function isValidTelemetryBase')
    );
    assert.ok(sessionBlock.includes("'originHost'"));
    assert.ok(sessionBlock.includes('data.originHost is string && data.originHost.size() <= 120'));

    const ticketBlock = rulesText.slice(
      rulesText.indexOf('function isValidSupportTicketBase'),
      rulesText.indexOf('function isValidSupportTicketCreate')
    );
    assert.ok(ticketBlock.includes("'ticketCategory'"));
    assert.ok(ticketBlock.includes("'currentHost'"));
    assert.ok(ticketBlock.includes('data.ticketCategory is string && data.ticketCategory.size() <= 64'));
    assert.ok(ticketBlock.includes('data.currentHost is string && data.currentHost.size() <= 120'));
  });
});

describe('M1 — VII.3 setupProgress passcodeConfigured & evaluatePosPasscodeSetup', () => {
  it('preserves 5-step evaluateStoreSetup while exposing passcodeConfigured and evaluatePosPasscodeSetup', () => {
    const resUnset = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Trà Mây', province: 'Hà Nội', bankBin: '970422', accountNo: '123' },
      products: [{ id: 'PRD-100001', name: 'Trà Sữa' }],
      staffList: [{ id: 'EMP-100001', name: 'Lan' }],
      orders: [{ id: 'POS-100001', total: 35000 }],
      securityConfig: {},
    });
    assert.equal(resUnset.total, 5);
    assert.equal(resUnset.steps.length, 5);
    assert.equal(resUnset.passcodeConfigured, false);

    const resSet = evaluateStoreSetup({
      workspace: { shopName: 'Tiệm Trà Mây', province: 'Hà Nội', bankBin: '970422', accountNo: '123' },
      securityConfig: { managerPasscodeHash: 'a'.repeat(64) },
    });
    assert.equal(resSet.total, 5);
    assert.equal(resSet.passcodeConfigured, true);

    assert.deepEqual(evaluatePosPasscodeSetup(null), { configured: false, length: 6 });
    assert.deepEqual(evaluatePosPasscodeSetup({ managerPasscodeHash: '' }), { configured: false, length: 6 });
    assert.deepEqual(evaluatePosPasscodeSetup({ managerPasscodeHash: 'abc123' }), { configured: true, length: 6 });
  });
});

describe('M1 — V.5 loyalty/CUS- checkout & VII.2 durable weekly feedback in posStore.js', () => {
  async function loadStubbedPosStore(docsState, { rejectFeedback = false, rejectTelemetry = false } = {}) {
    let insideTx = false;
    let getDocsCalledInsideTx = false;
    const writes = [];

    const stubPlugin = {
      name: 'stub-firebase-m1-test',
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
            export const getDoc = async (ref) => globalThis.__fdlM1PosStoreHooks.getDoc(ref);
            export const setDoc = async (ref, data, opts) => globalThis.__fdlM1PosStoreHooks.setDoc(ref, data, opts);
            export const getDocs = async (q) => globalThis.__fdlM1PosStoreHooks.getDocs(q);
            export const addDoc = async () => ({ id: 'err-1' });
            export const deleteDoc = async () => {};
            export const increment = (n) => ({ __inc: n });
            export const limit = (n) => ({ __limit: n });
            export const onSnapshot = () => () => {};
            export const query = (col, ...constraints) => ({ col, constraints });
            export const where = (field, op, val) => ({ field, op, val });
            export const runTransaction = async (_db, fn) => globalThis.__fdlM1PosStoreHooks.runTransaction(fn);
            export const serverTimestamp = () => ({ __ts: true });
            export const writeBatch = () => ({ set: () => {}, delete: () => {}, commit: async () => {} });
          `,
          loader: 'js',
        }));
      },
    };

    const applyWrite = (path, data, merge = false) => {
      writes.push({ path, data, merge });
      const prev = docsState.get(path) || {};
      const next = merge ? { ...prev } : {};
      for (const [k, v] of Object.entries(data || {})) {
        if (v && typeof v === 'object' && '__inc' in v) {
          next[k] = (Number(prev[k]) || 0) + Number(v.__inc);
        } else if (merge && k === 'meta' && prev.meta && typeof prev.meta === 'object') {
          next.meta = { ...prev.meta, ...v };
        } else if (merge && k === 'weeklyFeedbackDoneWeeks' && prev.weeklyFeedbackDoneWeeks) {
          next.weeklyFeedbackDoneWeeks = { ...prev.weeklyFeedbackDoneWeeks, ...v };
        } else {
          next[k] = v;
        }
      }
      docsState.set(path, next);
    };

    globalThis.__fdlM1PosStoreHooks = {
      getDoc: async (ref) => {
        const val = docsState.get(ref.path);
        return { exists: () => val !== undefined, id: ref.id, data: () => val };
      },
      setDoc: async (ref, data, opts) => {
        if (rejectFeedback && ref.path.startsWith('webapp_feedback/')) {
          throw new Error('OFFLINE_FEEDBACK');
        }
        if (rejectTelemetry && ref.path.startsWith('webapp_telemetry/')) {
          throw new Error('OFFLINE_TELEMETRY');
        }
        applyWrite(ref.path, data, Boolean(opts?.merge));
      },
      getDocs: async (q) => {
        if (insideTx) getDocsCalledInsideTx = true;
        const colPath = q?.col?.path || q?.path || '';
        const constraints = q?.constraints || [];
        const matched = [];
        for (const [path, data] of docsState.entries()) {
          if (!path.startsWith(`${colPath}/`)) continue;
          const rest = path.slice(colPath.length + 1);
          if (rest.includes('/')) continue;
          const ok = constraints.every((c) => {
            if (!c?.field) return true;
            if (c.op === '==') return data?.[c.field] === c.val;
            return true;
          });
          if (ok) matched.push({ id: rest, data: () => data });
        }
        return { empty: matched.length === 0, docs: matched, forEach: (cb) => matched.forEach(cb) };
      },
      runTransaction: async (fn) => {
        insideTx = true;
        const txOps = [];
        const tx = {
          get: async (ref) => {
            const val = docsState.get(ref.path);
            return { exists: () => val !== undefined, id: ref.id, data: () => val };
          },
          set: (ref, data, opts) => txOps.push({ type: 'set', ref, data, merge: Boolean(opts?.merge) }),
          update: (ref, data) => txOps.push({ type: 'update', ref, data, merge: true }),
        };
        try {
          await fn(tx);
          for (const op of txOps) {
            applyWrite(op.ref.path, op.data, op.merge);
          }
        } finally {
          insideTx = false;
        }
      },
    };

    const posStorePath = fileURLToPath(new URL('./posStore.js', import.meta.url));
    const bundled = await esbuildBundle({
      entryPoints: [posStorePath],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      plugins: [stubPlugin],
    });
    const mod = await import(
      `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
    );
    return { mod, writes, wasGetDocsCalledInsideTx: () => getDocsCalledInsideTx };
  }

  it('auto-resolves existing CUS- by phone pre-transaction and updates loyaltyPoints atomically', async () => {
    const docsState = new Map();
    docsState.set('webapp_workspaces/ws_1/products/PRD-100001', { id: 'PRD-100001', name: 'Trà Sữa', price: 50000, stock: 10 });
    docsState.set('webapp_workspaces/ws_1/partners/CUS-111222', {
      id: 'CUS-111222',
      kind: 'customer',
      name: 'Chị Lan',
      phone: '0901234567',
      loyaltyPoints: 50,
      totalSpent: 100000,
      debtBalance: 0,
    });

    const { mod, wasGetDocsCalledInsideTx } = await loadStubbedPosStore(docsState);
    let outcome = null;
    try {
      const orderId = await mod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Thu ngân' },
        wsId: 'ws_1',
        cartItems: [{ id: 'PRD-100001', name: 'Trà Sữa', price: 50000, qty: 2 }],
        totals: { subtotal: 100000, discount: 0, total: 100000 },
        paymentMethod: 'cash',
        limits: PLAN_LIMITS.free,
        customerPhone: '0901234567',
        pointsEarned: 10,
        pointsRedeemed: 20,
        pointsDiscountAmount: 20000,
        onResult: (res) => {
          outcome = res;
        },
      });

      assert.equal(wasGetDocsCalledInsideTx(), false);
      assert.equal(outcome.customerId, 'CUS-111222');
      assert.equal(outcome.loyaltyBalanceAfter, 40);

      const orderDoc = docsState.get(`webapp_workspaces/ws_1/orders/${orderId}`);
      assert.equal(orderDoc.customerId, 'CUS-111222');
      assert.equal(orderDoc.customerName, 'Chị Lan');
      assert.equal(orderDoc.pointsEarned, 10);
      assert.equal(orderDoc.pointsRedeemed, 20);
      assert.equal(orderDoc.pointsDiscountAmount, 20000);
      assert.equal(orderDoc.loyaltyBalanceAfter, 40);

      const cusDoc = docsState.get('webapp_workspaces/ws_1/partners/CUS-111222');
      assert.equal(cusDoc.loyaltyPoints, 40);
      assert.equal(cusDoc.totalSpent, 200000);
    } finally {
      delete globalThis.__fdlM1PosStoreHooks;
    }
  });

  it('auto-creates CUS-XXXXXX for any order with customerPhone (without session package) and persists loyalty', async () => {
    const docsState = new Map();
    docsState.set('webapp_workspaces/ws_1/products/PRD-100001', { id: 'PRD-100001', name: 'Cà Phê', price: 30000, stock: 20 });

    const { mod, wasGetDocsCalledInsideTx } = await loadStubbedPosStore(docsState);
    let outcome = null;
    try {
      const orderId = await mod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Thu ngân' },
        wsId: 'ws_1',
        cartItems: [{ id: 'PRD-100001', name: 'Cà Phê', price: 30000, qty: 5 }],
        totals: { subtotal: 150000, discount: 0, total: 150000 },
        paymentMethod: 'cash',
        limits: PLAN_LIMITS.free,
        customerName: 'Anh Minh',
        customerPhone: '0987654321',
        pointsEarned: 15,
        pointsRedeemed: 0,
        pointsDiscountAmount: 0,
        onResult: (res) => {
          outcome = res;
        },
      });

      assert.equal(wasGetDocsCalledInsideTx(), false);
      assert.match(outcome.customerId, /^CUS-\d{6}$/);
      assert.equal(outcome.loyaltyBalanceAfter, 15);

      const cusDoc = docsState.get(`webapp_workspaces/ws_1/partners/${outcome.customerId}`);
      assert.ok(cusDoc);
      assert.equal(cusDoc.kind, 'customer');
      assert.equal(cusDoc.name, 'Anh Minh');
      assert.equal(cusDoc.phone, '0987654321');
      assert.equal(cusDoc.loyaltyPoints, 15);
      assert.equal(cusDoc.totalSpent, 150000);

      const orderDoc = docsState.get(`webapp_workspaces/ws_1/orders/${orderId}`);
      assert.equal(orderDoc.customerId, outcome.customerId);
      assert.equal(orderDoc.loyaltyBalanceAfter, 15);
    } finally {
      delete globalThis.__fdlM1PosStoreHooks;
    }
  });

  it('matches +84901234567 partner symmetrically from 0901234567 without duplicate CUS- and does not double-subtract loyalty discount', async () => {
    const docsState = new Map();
    docsState.set('webapp_workspaces/ws_1/products/PRD-100001', {
      id: 'PRD-100001',
      name: 'Trà Sữa',
      price: 50000,
      stock: 10,
    });
    docsState.set('webapp_workspaces/ws_1/partners/CUS-840001', {
      id: 'CUS-840001',
      kind: 'customer',
      name: 'Chị Mai',
      phone: '+84901234567',
      loyaltyPoints: 50,
      totalSpent: 100000,
      debtBalance: 0,
    });

    const { mod, wasGetDocsCalledInsideTx } = await loadStubbedPosStore(docsState);
    let outcome = null;
    try {
      const orderId = await mod.checkoutOrderTransaction({
        user: { uid: 'u1', displayName: 'Thu ngân' },
        wsId: 'ws_1',
        cartItems: [{ id: 'PRD-100001', name: 'Trà Sữa', price: 50000, qty: 2 }],
        // M3 PosPage passes totals.total already net of pointsDiscountAmount (100000 - 20000 = 80000)
        totals: { subtotal: 100000, discount: 0, total: 80000 },
        paymentMethod: 'cash',
        limits: PLAN_LIMITS.free,
        customerPhone: '0901234567',
        pointsEarned: 8,
        pointsRedeemed: 20,
        pointsDiscountAmount: 20000,
        onResult: (res) => {
          outcome = res;
        },
      });

      assert.equal(wasGetDocsCalledInsideTx(), false);
      assert.equal(outcome.customerId, 'CUS-840001');
      assert.equal(outcome.loyaltyBalanceAfter, 38);

      // Ensure no duplicate CUS- partner was created
      const partnerKeys = Array.from(docsState.keys()).filter((k) =>
        k.startsWith('webapp_workspaces/ws_1/partners/')
      );
      assert.deepEqual(partnerKeys, ['webapp_workspaces/ws_1/partners/CUS-840001']);

      const orderDoc = docsState.get(`webapp_workspaces/ws_1/orders/${orderId}`);
      assert.equal(orderDoc.total, 80000);
      assert.equal(orderDoc.paidAmount, 80000);
      assert.equal(orderDoc.pointsEarned, 8);
      assert.equal(orderDoc.pointsRedeemed, 20);
      assert.equal(orderDoc.pointsDiscountAmount, 20000);
      assert.equal(orderDoc.loyaltyBalanceAfter, 38);

      const cashbookInDocs = Array.from(docsState.entries())
        .filter(([k]) => k.startsWith('webapp_workspaces/ws_1/cashbook/TXN-'))
        .map(([, v]) => v);
      assert.equal(cashbookInDocs.length, 1);
      assert.equal(cashbookInDocs[0].amount, 80000);

      const cusDoc = docsState.get('webapp_workspaces/ws_1/partners/CUS-840001');
      assert.equal(cusDoc.totalSpent, 180000);
      assert.equal(cusDoc.loyaltyPoints, 38);
    } finally {
      delete globalThis.__fdlM1PosStoreHooks;
    }
  });

  it('persists weekly feedback localStorage status first even when webapp_feedback fails offline', async () => {
    const origLs = globalThis.localStorage;
    globalThis.localStorage = createMemoryLocalStorage();
    const docsState = new Map();
    const { mod } = await loadStubbedPosStore(docsState, { rejectFeedback: true });
    try {
      assert.equal(mod.getWeeklyFeedbackLocalKey('u_fb', '2026-W53'), 'fdl_weekly_fb_done_u_fb_2026-W53');

      // Dismissal MUST NOT throw even if webapp_feedback rejects; localStorage + telemetry still saved
      const res = await mod.submitWeeklyFeedback(
        { uid: 'u_fb', email: 'u@shop.vn' },
        { weekKey: '2026-W53', weekLabel: '53/2026', dismissed: true, wsId: 'ws_1', roleMode: 'owner' }
      );
      assert.equal(res.ok, true);
      assert.equal(res.localSaved, true);
      assert.equal(res.telemetrySaved, true);
      assert.equal(mod.readWeeklyFeedbackLocalStatus('u_fb', '2026-W53'), 'skipped');

      const tel = docsState.get('webapp_telemetry/u_fb_pos');
      assert.equal(tel.meta.weeklyFeedbackDoneWeek, '2026-W53');
      assert.equal(tel.meta.weeklyFeedbackStatus, 'skipped');
      assert.ok(Object.keys(tel.meta).length <= 15);

      // fetchUserTelemetryFlags falls back to localStorage when Firestore telemetry is missing
      const flags = await mod.fetchUserTelemetryFlags('u_local_only', '2026-W53');
      assert.equal(flags.weeklyFeedbackDoneWeek, '');
      mod.writeWeeklyFeedbackLocalStatus('u_local_only', '2026-W53', 'dismissed');
      const flagsAfter = await mod.fetchUserTelemetryFlags('u_local_only', '2026-W53');
      assert.equal(flagsAfter.weeklyFeedbackDoneWeek, '2026-W53');

      // Explicit non-dismissed submit still writes localStorage + telemetry first, then rejects so UI doesn't fake success
      await assert.rejects(
        () =>
          mod.submitWeeklyFeedback(
            { uid: 'u_fb2', email: 'u2@shop.vn' },
            { weekKey: '2026-W53', sentiment: 'satisfied', dismissed: false }
          ),
        /OFFLINE_FEEDBACK/
      );
      assert.equal(mod.readWeeklyFeedbackLocalStatus('u_fb2', '2026-W53'), 'submitted');
      assert.equal(docsState.get('webapp_telemetry/u_fb2_pos')?.meta?.weeklyFeedbackDoneWeek, '2026-W53');
    } finally {
      globalThis.localStorage = origLs;
      delete globalThis.__fdlM1PosStoreHooks;
    }
  });
});
