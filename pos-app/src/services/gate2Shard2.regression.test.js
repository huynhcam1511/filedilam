import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';

import {
  allocateSerials,
  computeOrderDeliveryProgress,
  restoreSerials,
} from './inventoryLots.js';
import {
  isSessionPackageExpired,
  recordSessionCheckIn,
} from './sessionPackages.js';
import {
  buildDeliveryBatchManifestWorkbook,
} from './shippingExcel.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');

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

  globalThis.__fdlGate2Shard2Hooks = {
    getDoc: async (ref) => {
      const val = docsState.get(ref.path);
      return { exists: () => val !== undefined, id: ref.id, data: () => val };
    },
    setDoc: async (ref, data, opts) => applyWrite(ref.path, data, Boolean(opts?.merge)),
    deleteDoc: async (ref) => {
      docsState.delete(ref.path);
    },
    getDocs: async (q) => {
      const colPath = q?.col?.path || '';
      const constraints = Array.isArray(q?.constraints) ? q.constraints : [];
      const matches = [];
      for (const [p, val] of docsState.entries()) {
        if (!colPath || !p.startsWith(`${colPath}/`)) continue;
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
    name: 'gate2-shard2-posstore-stub',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-fb', namespace: 'g2s2' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-fs', namespace: 'g2s2' }));
      build.onLoad({ filter: /^stub-fb$/, namespace: 'g2s2' }, () => ({
        contents: 'export const db = { __mem: true }; export const auth = null;',
        loader: 'js',
      }));
      build.onLoad({ filter: /^stub-fs$/, namespace: 'g2s2' }, () => ({
        contents: `
          const h = () => globalThis.__fdlGate2Shard2Hooks;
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
      delete globalThis.__fdlGate2Shard2Hooks;
    },
  };
}

describe('Gate 2 Empirical Challenger (Shard 2) — Boundary & Regression Suite', () => {
  it('1. Rental Còn X/Y & getDeadlineAlertMeta boundaries', async () => {
    const { mod, cleanup } = await loadStubbedPosStore();
    try {
      const products = [
        { id: 'PRD-1', name: 'Váy A', stock: 3 },
        { id: 'PRD-2', name: 'Váy B', stock: 2 },
        { id: 'PRD-3', name: 'Váy C', stock: -5 },
      ];
      const orders = [
        { id: 'POS-1', ticketStatus: 'received', items: [{ id: 'PRD-1', qty: 2 }] },
        { id: 'POS-2', ticketStatus: 'processing', items: [{ id: 'PRD-1', qty: 3 }] },
        { id: 'POS-3', ticketStatus: 'ready', status: 'refunded', items: [{ id: 'PRD-1', qty: 1 }] },
        { id: 'POS-4', ticketStatus: 'returned', items: [{ id: 'PRD-2', qty: 2 }] },
        { id: 'POS-5', ticketStatus: 'received', shippingStatus: 'cancelled', items: [{ id: 'PRD-2', qty: 1 }] },
        { id: 'POS-6', ticketStatus: 'received', shippingStatus: 'returned', items: [{ id: 'PRD-2', qty: 1 }] },
        { id: 'POS-7', ticketStatus: 'received', active: false, items: [{ id: 'PRD-2', qty: 1 }] },
        { id: 'POS-8', returnDate: '2026-12-31', items: [{ id: 'PRD-2', qty: 1 }] },
      ];
      const res = mod.computeRentalAvailability(products, orders);
      assert.equal(res.byProductId['PRD-1'].rentedQty, 5);
      assert.equal(res.byProductId['PRD-1'].availableQty, 0);
      assert.equal(res.byProductId['PRD-2'].rentedQty, 1);
      assert.equal(res.byProductId['PRD-2'].availableQty, 1);
      assert.equal(res.byProductId['PRD-3'].totalOwned, 0);

      const dueMs = new Date(2026, 11, 30, 14, 0, 0, 0).getTime();
      assert.equal(mod.getDeadlineAlertMeta('2026-12-30', '14:00', dueMs).level, 'due_soon');
      assert.equal(mod.getDeadlineAlertMeta('2026-12-30', '14:00', dueMs).diffMs, 0);
      assert.equal(mod.getDeadlineAlertMeta('2026-12-30', '14:00', dueMs + 1).level, 'overdue');
      assert.equal(mod.getDeadlineAlertMeta('2026-12-30', '14:00', dueMs - 24 * 3600 * 1000).level, 'due_soon');
      assert.equal(mod.getDeadlineAlertMeta('2026-12-30', '14:00', dueMs - 24 * 3600 * 1000 - 1).level, 'normal');
      assert.equal(mod.getDeadlineAlertMeta('2026-02-30', '10:00', dueMs).level, 'none');
      assert.equal(mod.getDeadlineAlertMeta('31/04/2026', '10:00', dueMs).level, 'none');
      assert.equal(mod.getDeadlineAlertMeta('', '', dueMs).level, 'none');
    } finally {
      cleanup();
    }
  });

  it('2A. Serial allocation rejects out-of-stock & cross-line duplicates in strict mode', async () => {
    const base = [
      { code: 'SN-1', status: 'in_stock', warrantyMonths: 12 },
      { code: 'SN-2', status: 'sold', orderId: 'POS-OLD', warrantyMonths: 12 },
    ];
    assert.throws(() => allocateSerials(base, ['SN-2'], { strict: true }), /SERIAL_NOT_AVAILABLE/);
    assert.throws(() => allocateSerials(base, ['SN-MISSING'], { strict: true }), /SERIAL_NOT_AVAILABLE/);

    const docs = new Map([
      [
        'webapp_workspaces/ws-dup-ser/products/PRD-1',
        {
          id: 'PRD-1',
          name: 'Phone',
          stock: 2,
          trackSerial: true,
          serials: [{ code: 'IMEI-A', status: 'in_stock' }],
        },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      await assert.rejects(
        () =>
          mod.checkoutOrderTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-dup-ser',
            cartItems: [
              { id: 'PRD-1', name: 'Phone', price: 100, qty: 1, selectedSerialIds: ['IMEI-A'] },
              { id: 'PRD-1', name: 'Phone', price: 100, qty: 1, selectedSerialIds: ['IMEI-A'] },
            ],
            totals: { subtotal: 200, discount: 0, surcharge: 0, total: 200 },
            paymentMethod: 'cash',
          }),
        /SERIAL_NOT_AVAILABLE/
      );
    } finally {
      cleanup();
    }
  });

  it('2B. [REGRESSION BUG] restoreSerials must NOT steal a serial reassigned to another order when an old returned order is deleted', async () => {
    const docs = new Map([
      [
        'webapp_workspaces/ws-ser-bug/products/PRD-CAM',
        {
          id: 'PRD-CAM',
          name: 'Camera',
          stock: 1,
          trackSerial: true,
          serials: [{ code: 'CAM-1', status: 'in_stock', warrantyMonths: 12 }],
        },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-ser-bug',
        cartItems: [{ id: 'PRD-CAM', name: 'Camera', price: 100000, qty: 1, selectedSerialIds: ['CAM-1'] }],
        totals: { subtotal: 100000, discount: 0, surcharge: 0, total: 100000 },
        paymentMethod: 'cash',
        ticketStatus: 'received',
        preferredOrderId: 'POS-100001',
      });
      await mod.updateOrderTicketStatusTransaction({
        wsId: 'ws-ser-bug',
        order: docs.get('webapp_workspaces/ws-ser-bug/orders/POS-100001'),
        nextTicketStatus: 'returned',
      });
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-ser-bug',
        cartItems: [{ id: 'PRD-CAM', name: 'Camera', price: 5000000, qty: 1, selectedSerialIds: ['CAM-1'] }],
        totals: { subtotal: 5000000, discount: 0, surcharge: 0, total: 5000000 },
        paymentMethod: 'cash',
        preferredOrderId: 'POS-100002',
      });
      await mod.deleteOrderTransaction({
        wsId: 'ws-ser-bug',
        order: docs.get('webapp_workspaces/ws-ser-bug/orders/POS-100001'),
      });
      const cam1 = docs.get('webapp_workspaces/ws-ser-bug/products/PRD-CAM').serials[0];
      assert.equal(cam1.status, 'sold');
      assert.equal(cam1.orderId, 'POS-100002');
    } finally {
      cleanup();
    }
  });

  it('3A. Branch transfer same-branch/insufficient rejection, total sync & checkout branch decrement', async () => {
    const docs = new Map([
      [
        'webapp_workspaces/ws-br/products/PRD-B1',
        { id: 'PRD-B1', name: 'Áo thun', stock: 10, branchStocks: { 'CN-1': 6, 'CN-2': 4 } },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      await assert.rejects(
        () =>
          mod.createBranchTransferTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-br',
            fromBranchId: 'CN-1',
            toBranchId: 'CN-1',
            items: [{ productId: 'PRD-B1', qty: 2 }],
          }),
        /TRANSFER_SAME_BRANCH/
      );
      await assert.rejects(
        () =>
          mod.createBranchTransferTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-br',
            fromBranchId: 'CN-2',
            toBranchId: 'CN-1',
            items: [{ productId: 'PRD-B1', qty: 5 }],
          }),
        /INSUFFICIENT_BRANCH_STOCK/
      );
      await mod.createBranchTransferTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-br',
        fromBranchId: 'CN-1',
        toBranchId: 'CN-2',
        items: [{ productId: 'PRD-B1', qty: 4 }],
      });
      assert.deepEqual(docs.get('webapp_workspaces/ws-br/products/PRD-B1').branchStocks, {
        'CN-1': 2,
        'CN-2': 8,
      });
      assert.equal(docs.get('webapp_workspaces/ws-br/products/PRD-B1').stock, 10);

      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-br',
        branchId: 'CN-2',
        cartItems: [{ id: 'PRD-B1', name: 'Áo thun', price: 100000, qty: 3 }],
        totals: { subtotal: 300000, discount: 0, surcharge: 0, total: 300000 },
        paymentMethod: 'cash',
        preferredOrderId: 'POS-300001',
      });
      assert.deepEqual(docs.get('webapp_workspaces/ws-br/products/PRD-B1').branchStocks, {
        'CN-1': 2,
        'CN-2': 5,
      });
      assert.equal(docs.get('webapp_workspaces/ws-br/products/PRD-B1').stock, 7);
    } finally {
      cleanup();
    }
  });

  it('3B-1. [REGRESSION BUG] Duplicate product lines in createBranchTransferTransaction must aggregate qty and reject insufficient source stock', async () => {
    const docs = new Map([
      [
        'webapp_workspaces/ws-br-bug/products/PRD-B2',
        { id: 'PRD-B2', name: 'Quần Jean', stock: 5, branchStocks: { 'CN-1': 5, 'CN-2': 0 } },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      await assert.rejects(
        () =>
          mod.createBranchTransferTransaction({
            user: { uid: 'u1' },
            wsId: 'ws-br-bug',
            fromBranchId: 'CN-1',
            toBranchId: 'CN-2',
            items: [
              { productId: 'PRD-B2', qty: 3 },
              { productId: 'PRD-B2', qty: 4 },
            ],
          }),
        /INSUFFICIENT_BRANCH_STOCK/
      );
    } finally {
      cleanup();
    }
  });

  it('3B-2. [REGRESSION BUG] deleteOrderTransaction must restore branchStocks alongside stock', async () => {
    const docs = new Map([
      [
        'webapp_workspaces/ws-br-del/products/PRD-B2',
        { id: 'PRD-B2', name: 'Quần Jean', stock: 5, branchStocks: { 'CN-1': 5, 'CN-2': 0 } },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-br-del',
        branchId: 'CN-1',
        cartItems: [{ id: 'PRD-B2', name: 'Quần Jean', price: 100000, qty: 2 }],
        totals: { subtotal: 200000, discount: 0, surcharge: 0, total: 200000 },
        paymentMethod: 'cash',
        preferredOrderId: 'POS-300002',
      });
      await mod.deleteOrderTransaction({
        wsId: 'ws-br-del',
        order: docs.get('webapp_workspaces/ws-br-del/orders/POS-300002'),
      });
      const prod = docs.get('webapp_workspaces/ws-br-del/products/PRD-B2');
      assert.equal(prod.stock, 5);
      assert.equal(prod.branchStocks['CN-1'], 5);
    } finally {
      cleanup();
    }
  });

  it('4. Session check-in remaining 1 -> 0 -> blocked & expired package boundary', () => {
    const customer = {
      id: 'CUS-1',
      name: 'Chị Hoa',
      sessionPackages: [
        { id: 'PKG-1', totalSessions: 5, usedSessions: 4, expiryDate: '2026-12-30', status: 'active' },
        { id: 'PKG-EXP', totalSessions: 10, usedSessions: 2, expiryDate: '2026-12-29', status: 'active' },
      ],
    };
    assert.equal(isSessionPackageExpired(customer.sessionPackages[0], '2026-12-30'), false);
    assert.equal(isSessionPackageExpired(customer.sessionPackages[1], '2026-12-30'), true);
    assert.throws(
      () => recordSessionCheckIn(customer, 'PKG-EXP', { todayIso: '2026-12-30' }),
      /SESSION_PACKAGE_EXHAUSTED/
    );
    const res = recordSessionCheckIn(customer, 'PKG-1', { todayIso: '2026-12-30' });
    assert.equal(res.updatedPkg.remainingSessions, 0);
    assert.equal(res.updatedPkg.status, 'completed');
    assert.throws(
      () => recordSessionCheckIn(res.nextCustomer, 'PKG-1', { todayIso: '2026-12-30' }),
      /SESSION_PACKAGE_EXHAUSTED/
    );
  });

  it('5A-1. [REGRESSION BUG] Contract milestone payment with depositApplied > 0 must not resurrect deposit as unpaid debt', async () => {
    const docs = new Map();
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId: 'ws-ms-bug',
        cartItems: [{ id: 'PRD-X', name: 'Thi công', price: 1000000, qty: 1 }],
        totals: { subtotal: 1000000, discount: 0, surcharge: 0, total: 1000000 },
        paymentMethod: 'debt',
        depositApplied: 200000,
        customerId: 'CUS-DEP',
        contractMilestones: [
          { id: 'MS-1', name: 'Đợt 1', amount: 300000, status: 'paid' },
          { id: 'MS-2', name: 'Tất toán', amount: 500000, status: 'pending' },
        ],
        preferredOrderId: 'POS-500002',
      });
      const res = await mod.recordContractMilestonePayment({
        user: { uid: 'u1' },
        wsId: 'ws-ms-bug',
        order: docs.get('webapp_workspaces/ws-ms-bug/orders/POS-500002'),
        milestoneId: 'MS-2',
      });
      assert.equal(res.order.debtAmount, 0);
      assert.equal(res.order.status, 'paid');
    } finally {
      cleanup();
    }
  });

  it('5A-2. [REGRESSION BUG] Contract milestone overpayment must clamp cashbook TXN- amount to remaining collectible order balance', async () => {
    const docs = new Map([
      [
        'webapp_workspaces/ws-ms-over/orders/POS-500003',
        {
          id: 'POS-500003',
          total: 1000000,
          paidAmount: 800000,
          debtAmount: 200000,
          status: 'unpaid',
          customerId: 'CUS-5',
          contractMilestones: [
            { id: 'MS-1', name: 'Cọc', amount: 800000, status: 'paid' },
            { id: 'MS-2', name: 'Đợt cuối', amount: 500000, status: 'pending' },
          ],
        },
      ],
      [
        'webapp_workspaces/ws-ms-over/cashbook/DEB-500003',
        { id: 'DEB-500003', type: 'debt', refOrderId: 'POS-500003', amount: 200000 },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      const res = await mod.recordContractMilestonePayment({
        user: { uid: 'u1' },
        wsId: 'ws-ms-over',
        order: docs.get('webapp_workspaces/ws-ms-over/orders/POS-500003'),
        milestoneId: 'MS-2',
        linkedDebtIds: ['DEB-500003'],
      });
      assert.equal(res.order.paidAmount, 1000000);
      assert.equal(res.order.debtAmount, 0);
      assert.equal(docs.get('webapp_workspaces/ws-ms-over/cashbook/DEB-500003').amount, 0);
      assert.equal(res.txnEntry.amount, 200000);
    } finally {
      cleanup();
    }
  });

  it('5B. [REGRESSION BUG] Delivery batch multi-variant clamping & single-item clamping + manifest', async () => {
    const docs = new Map([
      [
        'webapp_workspaces/ws-dlv-bug/orders/POS-600002',
        {
          id: 'POS-600002',
          items: [
            { id: 'PRD-2', name: 'Áo', variantName: 'Đỏ / M', qty: 2 },
            { id: 'PRD-2', name: 'Áo', variantName: 'Xanh / L', qty: 10 },
          ],
          deliveryBatches: [],
        },
      ],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      const r2 = await mod.recordOrderDeliveryBatch({
        user: { uid: 'u1' },
        wsId: 'ws-dlv-bug',
        order: docs.get('webapp_workspaces/ws-dlv-bug/orders/POS-600002'),
        batch: { items: [{ productId: 'PRD-2', variantName: 'Xanh / L', qty: 6 }] },
      });
      assert.equal(r2.batch.items[0].qty, 6);

      const prog = computeOrderDeliveryProgress({
        items: [{ id: 'PRD-1', name: 'Gạch', qty: 10 }],
        deliveryBatches: [{ id: 'DLV-1', items: [{ productId: 'PRD-1', qty: 15 }] }],
      });
      assert.equal(prog.itemProgress[0].deliveredQty, 10);
      assert.equal(prog.itemProgress[0].remainingQty, 0);
      const wb = buildDeliveryBatchManifestWorkbook(
        { id: 'POS-600001', items: [{ id: 'PRD-1', name: 'Gạch', qty: 10 }], deliveryBatches: [] },
        'all',
        { skipWrite: true }
      );
      assert.ok(wb.fileName.endsWith('.xlsx'));
    } finally {
      cleanup();
    }
  });

  it('5C. sampleImageUrl <= 60000, payload cap, utility end < start, laundry decimal kg & trip TRP- cashbook', async () => {
    const docs = new Map([
      ['webapp_workspaces/ws-trp/orders/POS-700001', { id: 'POS-700001', total: 500000 }],
    ]);
    const { mod, cleanup } = await loadStubbedPosStore(docs);
    try {
      const exact60k = 'data:image/jpeg;base64,' + 'A'.repeat(60000 - 'data:image/jpeg;base64,'.length);
      assert.equal(mod.sanitizeSampleImageUrl(exact60k), exact60k);
      assert.equal(mod.sanitizeSampleImageUrl(`${exact60k}A`), '');
      assert.throws(
        () =>
          mod.validateOrderPayloadSize({
            items: Array.from({ length: 16 }, (_, i) => ({ id: `PRD-${i}`, sampleImageUrl: exact60k })),
          }),
        /ORDER_PAYLOAD_TOO_LARGE/
      );

      assert.equal(
        mod.computeUtilityMeterReading({ electricStart: 100, electricEnd: 99, electricRate: 3500 }).valid,
        false
      );
      assert.equal(
        mod.computeUtilityMeterReading({ electricStart: 10, electricEnd: 20, waterStart: 50, waterEnd: 49, waterRate: 15000 }).valid,
        false
      );

      assert.equal(mod.computeLaundryLineTotal(0.1, 20000), 2000);
      assert.equal(mod.computeLaundryLineTotal(2.35, 18000), 42300);

      const trp = await mod.createTripManifestTransaction({
        user: { uid: 'u1', displayName: 'Quản lý' },
        wsId: 'ws-trp',
        driverName: 'Anh Ba',
        vehiclePlate: '51c-12345',
        routeName: 'SG - Đồng Nai',
        orderIds: ['POS-700001'],
        tripExpenses: { fuel: 250000, toll: 45000, other: 15000 },
      });
      assert.match(trp.tripManifestId, /^TRP-\d{6}$/);
      assert.equal(docs.get(`webapp_workspaces/ws-trp/cashbook/${trp.txnEntry.id}`).amount, 310000);
      assert.equal(docs.get('webapp_workspaces/ws-trp/orders/POS-700001').tripManifestId, trp.tripManifestId);
    } finally {
      cleanup();
    }
  });
});
