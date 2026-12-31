import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import {
  addSerialsToProduct,
  allocateSerials,
  computeWarrantyExpiresIso,
  lookupWarrantyRecords,
  parseSerialBatchInput,
  removeInStockSerials,
  restoreSerials,
} from './inventoryLots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');

async function loadStubbedPosStore(docsState) {
  const stubPlugin = {
    name: 'stub-firebase-phaseVI2-test',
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
          export const getDoc = async (ref) => globalThis.__fdlPhaseVI2Hooks.getDoc(ref);
          export const setDoc = async (ref, data, opts) => globalThis.__fdlPhaseVI2Hooks.setDoc(ref, data, opts);
          export const getDocs = async (q) => globalThis.__fdlPhaseVI2Hooks.getDocs(q);
          export const addDoc = async () => ({ id: 'err-1' });
          export const deleteDoc = async (ref) => globalThis.__fdlPhaseVI2Hooks.deleteDoc(ref);
          export const increment = (n) => ({ __inc: n });
          export const limit = (n) => ({ __limit: n });
          export const orderBy = (f, d) => ({ __orderBy: f, dir: d });
          export const onSnapshot = () => () => {};
          export const query = (col, ...constraints) => ({ col, constraints });
          export const where = (field, op, val) => ({ field, op, val });
          export const runTransaction = async (_db, fn) => globalThis.__fdlPhaseVI2Hooks.runTransaction(fn);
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

  globalThis.__fdlPhaseVI2Hooks = {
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
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// cache:${Date.now()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlPhaseVI2Hooks;
    },
  };
}

async function loadStubbedComponent(relPathFromSrc) {
  globalThis.__fdlPhaseVI2CompHooks = { React, LucideAll };
  const stubPlugin = {
    name: 'stub-jsx-phaseVI2-comp',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'vi2-jsx' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'vi2-jsx' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'vi2-jsx' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'vi2-jsx' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'vi2-jsx' }));

      build.onLoad({ filter: /^react-stub$/, namespace: 'vi2-jsx' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `const R = globalThis.__fdlPhaseVI2CompHooks.React; export default R;\n${reexports}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^lucide-stub$/, namespace: 'vi2-jsx' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'icons'
        );
        const lines = iconKeys.map(
          (k) => `export const ${k} = (props) => React.createElement('span', { 'data-icon': '${k}' });`
        );
        return {
          contents: `import React from 'react';\n${lines.join('\n')}`,
          loader: 'js',
        };
      });
      build.onLoad({ filter: /^firebase-stub$/, namespace: 'vi2-jsx' }, () => ({
        contents: 'export const db = null; export const auth = { currentUser: null };',
        loader: 'js',
      }));
      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'vi2-jsx' }, () => ({
        contents: `
          const noop = () => {};
          export const doc = noop; export const collection = noop;
          export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
          export const setDoc = async () => {}; export const getDocs = async () => ({ empty: true, docs: [] });
          export const deleteDoc = async () => {}; export const onSnapshot = () => noop;
          export const query = (x) => x; export const where = () => ({}); export const limit = () => ({});
          export const orderBy = () => ({}); export const increment = (n) => n; export const serverTimestamp = () => ({});
          export const writeBatch = () => ({ set: noop, delete: noop, commit: async () => {} });
          export const runTransaction = async () => {};
        `,
        loader: 'js',
      }));
      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'vi2-jsx' }, () => ({
        contents: 'export const utils = {}; export const writeFile = () => {};',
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
  return import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// cache:${Date.now()}`).toString('base64')}`
  );
}

describe('Phase VI M6: VI.2 Serial & Warranty, VI.3 Contract Milestones, VI.5 Sample Photo & Gift Card, VI.7 Delivery Batches', () => {
  it('VI.2 unit helpers: parses batches, prevents duplicate serials, allocates sold/rented, computes warranty expiry, restores & looks up', () => {
    const parsed = parseSerialBatchInput('SN-1001, SN-1002\nSN-1003; SN-1001');
    assert.deepEqual(parsed, ['SN-1001', 'SN-1002', 'SN-1003']);

    const added = addSerialsToProduct([], parsed, { warrantyMonths: 12, stockInId: 'STK-100001' });
    assert.equal(added.length, 3);
    assert.equal(added[0].status, 'in_stock');
    assert.equal(added[0].warrantyMonths, 12);

    const allocSold = allocateSerials(added, ['SN-1001', 'SN-1002'], {
      status: 'sold',
      orderId: 'POS-900001',
      soldAtIso: '2026-12-30',
      warrantyMonths: 12,
      customerPhone: '0938134576',
      customerName: 'Anh Minh',
      strict: true,
    });
    assert.equal(allocSold.allocatedSerials.length, 2);
    assert.equal(allocSold.warrantyExpiresAt, '2027-12-30');
    assert.equal(allocSold.nextSerials.find((s) => s.code === 'SN-1001').status, 'sold');
    assert.equal(allocSold.nextSerials.find((s) => s.code === 'SN-1003').status, 'in_stock');

    // Duplicate/unavailable serial must reject under strict mode
    assert.throws(
      () => allocateSerials(allocSold.nextSerials, ['SN-1001'], { strict: true }),
      /SERIAL_NOT_AVAILABLE/
    );

    // Lookup by phone or IMEI
    const hitsPhone = lookupWarrantyRecords({
      products: [{ id: 'PRD-1', name: 'iPhone 16', warrantyMonths: 12, serials: allocSold.nextSerials }],
      orders: [],
      query: '0938134576',
      todayIso: '2027-01-15',
    });
    assert.equal(hitsPhone.length, 2);
    assert.equal(hitsPhone[0].isActiveWarranty, true);

    const hitsImei = lookupWarrantyRecords({
      products: [{ id: 'PRD-1', name: 'iPhone 16', warrantyMonths: 12, serials: allocSold.nextSerials }],
      orders: [],
      query: 'SN-1002',
      todayIso: '2028-01-15',
    });
    assert.equal(hitsImei.length, 1);
    assert.equal(hitsImei[0].isActiveWarranty, false);

    // Restore from sold -> in_stock
    const restored = restoreSerials(allocSold.nextSerials, { orderId: 'POS-900001' });
    assert.deepEqual(restored.restoredCodes, ['SN-1001', 'SN-1002']);
    assert.equal(restored.nextSerials.find((s) => s.code === 'SN-1001').status, 'in_stock');
    assert.equal(restored.nextSerials.find((s) => s.code === 'SN-1001').orderId, '');

    // Remove in_stock by stockInId
    const afterCancel = removeInStockSerials(restored.nextSerials, { stockInId: 'STK-100001' });
    assert.equal(afterCancel.length, 0);

    assert.equal(computeWarrantyExpiresIso('2026-01-31', 1), '2026-02-28');
  });

  it('VI.2 Restore Invariant in Firestore transactions: checkout sold/rented -> ticket returned & order cancelled/deleted restore to in_stock', async () => {
    const wsId = 'ws-vi2';
    const prodPath = `webapp_workspaces/${wsId}/products/PRD-100001`;
    const docsState = new Map([
      [
        prodPath,
        {
          id: 'PRD-100001',
          name: 'Máy ảnh Sony A7 IV',
          stock: 3,
          trackSerial: true,
          warrantyMonths: 24,
          serials: [
            { code: 'CAM-001', status: 'in_stock', warrantyMonths: 24 },
            { code: 'CAM-002', status: 'in_stock', warrantyMonths: 24 },
            { code: 'CAM-003', status: 'in_stock', warrantyMonths: 24 },
          ],
        },
      ],
    ]);

    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      // 1) Rental checkout marks CAM-001 as 'rented'
      const rentalOrderId = await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId,
        cartItems: [
          {
            id: 'PRD-100001',
            name: 'Máy ảnh Sony A7 IV',
            price: 500000,
            qty: 1,
            selectedSerialIds: ['CAM-001'],
            warrantyMonths: 24,
          },
        ],
        totals: { subtotal: 500000, discount: 0, surcharge: 0, total: 500000 },
        paymentMethod: 'cash',
        customerName: 'Anh Khoa',
        customerPhone: '0901112223',
        preferredOrderId: 'POS-810001',
        ticketStatus: 'received',
        isRentalMode: true,
      });
      assert.equal(rentalOrderId, 'POS-810001');
      let prodDoc = docsState.get(prodPath);
      assert.equal(prodDoc.serials.find((s) => s.code === 'CAM-001').status, 'rented');
      let rentOrderDoc = docsState.get(`webapp_workspaces/${wsId}/orders/POS-810001`);
      assert.deepEqual(rentOrderDoc.items[0].selectedSerials, ['CAM-001']);

      // Transition rental ticket to 'returned' -> CAM-001 MUST restore to 'in_stock'
      await mod.updateOrderTicketStatusTransaction({
        wsId,
        order: rentOrderDoc,
        nextTicketStatus: 'returned',
        products: [prodDoc],
        isDemoMode: false,
      });
      prodDoc = docsState.get(prodPath);
      assert.equal(prodDoc.serials.find((s) => s.code === 'CAM-001').status, 'in_stock');
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/orders/POS-810001`).ticketStatus, 'returned');

      // 2) Normal sales checkout marks CAM-002 as 'sold', then cancel via updateOrderShippingStatus('cancelled') restores it
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId,
        cartItems: [
          {
            id: 'PRD-100001',
            name: 'Máy ảnh Sony A7 IV',
            price: 45000000,
            qty: 1,
            selectedSerialIds: ['CAM-002'],
            warrantyMonths: 24,
          },
        ],
        totals: { subtotal: 45000000, discount: 0, surcharge: 0, total: 45000000 },
        paymentMethod: 'cash',
        customerName: 'Chị Lan',
        customerPhone: '0903334445',
        preferredOrderId: 'POS-810002',
      });
      prodDoc = docsState.get(prodPath);
      assert.equal(prodDoc.serials.find((s) => s.code === 'CAM-002').status, 'sold');
      const saleOrderDoc = docsState.get(`webapp_workspaces/${wsId}/orders/POS-810002`);
      assert.equal(saleOrderDoc.items[0].warrantyMonths, 24);
      assert.match(saleOrderDoc.items[0].warrantyExpiresAt, /^\d{4}-\d{2}-\d{2}$/);

      await mod.updateOrderShippingStatus(wsId, saleOrderDoc, 'cancelled');
      prodDoc = docsState.get(prodPath);
      assert.equal(prodDoc.serials.find((s) => s.code === 'CAM-002').status, 'in_stock');

      // 3) Sale CAM-003, then deleteOrderTransaction restores CAM-003 to 'in_stock'
      await mod.checkoutOrderTransaction({
        user: { uid: 'u1' },
        wsId,
        cartItems: [
          {
            id: 'PRD-100001',
            name: 'Máy ảnh Sony A7 IV',
            price: 45000000,
            qty: 1,
            selectedSerialIds: ['CAM-003'],
            warrantyMonths: 24,
          },
        ],
        totals: { subtotal: 45000000, discount: 0, surcharge: 0, total: 45000000 },
        paymentMethod: 'cash',
        preferredOrderId: 'POS-810003',
      });
      assert.equal(docsState.get(prodPath).serials.find((s) => s.code === 'CAM-003').status, 'sold');
      const sale3Doc = docsState.get(`webapp_workspaces/${wsId}/orders/POS-810003`);
      await mod.deleteOrderTransaction({ wsId, order: sale3Doc, linkedCashbookIds: [], isDemoMode: false });
      assert.equal(docsState.get(prodPath).serials.find((s) => s.code === 'CAM-003').status, 'in_stock');
    } finally {
      cleanup();
    }
  });

  it('VI.3 Contract Milestones: records milestone payment atomically across order, cashbook TXN-, debt DEB-, customer debtBalance & audit LOG-', async () => {
    const wsId = 'ws-vi3';
    const orderId = 'POS-820001';
    const debtId = 'DEB-820001';
    const custId = 'CUS-820001';
    const docsState = new Map([
      [
        `webapp_workspaces/${wsId}/orders/${orderId}`,
        {
          id: orderId,
          total: 10000000,
          paidAmount: 3000000,
          debtAmount: 7000000,
          status: 'unpaid',
          customerId: custId,
          customerName: 'Anh Tuấn Nội Thất',
          customerPhone: '0988777666',
          progressStage: 'deposit',
          contractMilestones: [
            { id: 'MS-1', name: 'Cọc', amount: 3000000, status: 'paid', paidAmount: 3000000, txnId: 'TXN-000001' },
            { id: 'MS-2', name: 'Đợt 1', amount: 4000000, status: 'pending', paidAmount: 0, txnId: '' },
            { id: 'MS-3', name: 'Nghiệm thu / Tất toán', amount: 3000000, status: 'pending', paidAmount: 0, txnId: '' },
          ],
        },
      ],
      [
        `webapp_workspaces/${wsId}/cashbook/${debtId}`,
        {
          id: debtId,
          type: 'debt',
          debtType: 'customer',
          refOrderId: orderId,
          orderId,
          amount: 7000000,
          paidAmount: 0,
        },
      ],
      [
        `webapp_workspaces/${wsId}/partners/${custId}`,
        {
          id: custId,
          kind: 'customer',
          name: 'Anh Tuấn Nội Thất',
          debtBalance: 7000000,
        },
      ],
    ]);

    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const res = await mod.recordContractMilestonePayment({
        user: { uid: 'u1', displayName: 'Kế toán Hoa' },
        wsId,
        order: docsState.get(`webapp_workspaces/${wsId}/orders/${orderId}`),
        milestoneId: 'MS-2',
        paymentMethod: 'vietqr',
        accountLabel: 'Tài khoản VietQR chính',
        collectorName: 'Kế toán Hoa',
        linkedDebtIds: [debtId],
        isDemoMode: false,
      });

      assert.equal(res.order.paidAmount, 7000000);
      assert.equal(res.order.debtAmount, 3000000);
      assert.equal(res.order.status, 'unpaid');
      assert.equal(res.order.progressStage, 'in_progress');
      assert.equal(res.order.contractMilestones[1].status, 'paid');
      assert.match(res.txnEntry.id, /^TXN-\d{6}$/);
      assert.equal(res.txnEntry.source, 'contract_milestone');
      assert.equal(res.txnEntry.amount, 4000000);
      assert.match(res.logEntry.id, /^LOG-\d{6}$/);

      // Debt reduced cleanly to 3,000,000 and customer debtBalance reduced by 4,000,000
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/cashbook/${debtId}`).amount, 3000000);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/partners/${custId}`).debtBalance, 3000000);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/cashbook/${res.txnEntry.id}`).amount, 4000000);
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/audit_logs/${res.logEntry.id}`).action, 'UPDATE');
    } finally {
      cleanup();
    }
  });

  it('VI.5 Sample Image & Gift Card: enforces <= 60000 chars cap, 1 MiB order payload cap, and renders in ReceiptModal', async () => {
    const docsState = new Map();
    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      assert.equal(mod.MAX_SAMPLE_IMAGE_CHARS, 60000);
      const oversizedImg = 'data:image/jpeg;base64,' + 'A'.repeat(70000);
      assert.equal(mod.sanitizeSampleImageUrl(oversizedImg), '');

      const validImg = 'data:image/jpeg;base64,' + 'B'.repeat(12000);
      assert.equal(mod.sanitizeSampleImageUrl(validImg), validImg);

      // Oversized order payload (> 850KB) must fail cleanly
      const hugeItems = Array.from({ length: 20 }, (_, i) => ({
        id: `PRD-${i}`,
        name: 'Hoa tươi',
        sampleImageUrl: 'data:image/jpeg;base64,' + 'C'.repeat(50000),
      }));
      assert.throws(() => mod.validateOrderPayloadSize({ items: hugeItems }), /ORDER_PAYLOAD_TOO_LARGE/);
    } finally {
      cleanup();
    }

    const { DocumentPrintPreview, buildEscPosText } = await loadStubbedComponent('components/ReceiptModal.jsx');
    const orderWithSample = {
      id: 'POS-850001',
      customerName: 'Chị Thảo',
      customerPhone: '0938134576',
      items: [
        {
          id: 'PRD-FLW',
          name: 'Bó hoa hồng Ecuador',
          qty: 1,
          price: 1200000,
          selectedSerials: ['FLW-SN-09'],
          warrantyMonths: 6,
          warrantyExpiresAt: '2027-06-30',
          sampleImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
          giftCardNote: 'Mừng khai trương hồng phát!',
        },
      ],
      total: 1200000,
      paymentMethod: 'vietqr',
      giftCardNote: 'Chúc mừng sinh nhật rực rỡ!',
      sampleImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
    };

    const htmlK80 = renderToStaticMarkup(
      React.createElement(DocumentPrintPreview, {
        docType: 'sales_receipt',
        order: orderWithSample,
        paperSize: 'K80',
        shopBrand: { shopName: 'Tiệm Hoa Xinh' },
        workspace: { shopName: 'Tiệm Hoa Xinh' },
      })
    );
    assert.match(htmlK80, /Thiệp chúc &amp; Ảnh mẫu thành phẩm/);
    assert.match(htmlK80, /Chúc mừng sinh nhật rực rỡ!/);
    assert.match(htmlK80, /FLW-SN-09/);
    assert.match(htmlK80, /BH 6T \(30\/06\/2027\)/);

    const htmlA4 = renderToStaticMarkup(
      React.createElement(DocumentPrintPreview, {
        docType: 'sales_receipt',
        order: orderWithSample,
        paperSize: 'A4',
        shopBrand: { shopName: 'Tiệm Hoa Xinh' },
        workspace: { shopName: 'Tiệm Hoa Xinh' },
      })
    );
    assert.match(htmlA4, /Bảo hành 6 tháng/);
    assert.match(htmlA4, /Serial \/ IMEI: FLW-SN-09/);

    const escPos = buildEscPosText(
      orderWithSample,
      { shopName: 'Tiệm Hoa Xinh' },
      'Tiệm Hoa Xinh',
      32,
      { docType: 'sales_receipt' }
    );
    assert.match(escPos, /THIEP CHUC \/ LOI NHAN/);
    assert.match(escPos, /Chúc mừng sinh nhật rực rỡ!/);
    assert.match(escPos, /Serial\/IMEI: FLW-SN-09/);
  });

  it('VI.7 recordOrderDeliveryBatch persists deliveryBatches and sets shippingStatus completed when fully delivered', async () => {
    const wsId = 'ws-vi7';
    const orderId = 'POS-870001';
    const docsState = new Map([
      [
        `webapp_workspaces/${wsId}/orders/${orderId}`,
        {
          id: orderId,
          shippingStatus: 'shipping',
          items: [
            { id: 'PRD-1', name: 'Gạch lát 60x60', qty: 50, price: 200000 },
          ],
          deliveryBatches: [],
        },
      ],
    ]);

    const { mod, cleanup } = await loadStubbedPosStore(docsState);
    try {
      const r1 = await mod.recordOrderDeliveryBatch({
        user: { uid: 'u1' },
        wsId,
        order: docsState.get(`webapp_workspaces/${wsId}/orders/${orderId}`),
        batch: {
          date: '30/12/2026',
          driverName: 'Tài xế Hùng',
          items: [{ productId: 'PRD-1', name: 'Gạch lát 60x60', qty: 20 }],
        },
        isDemoMode: false,
      });
      assert.equal(r1.batch.batchNo, 1);
      assert.equal(r1.progress.totalRemaining, 30);
      assert.equal(r1.shippingStatus, 'shipping');

      const r2 = await mod.recordOrderDeliveryBatch({
        user: { uid: 'u1' },
        wsId,
        order: docsState.get(`webapp_workspaces/${wsId}/orders/${orderId}`),
        batch: {
          date: '31/12/2026',
          driverName: 'Tài xế Hùng',
          items: [{ productId: 'PRD-1', name: 'Gạch lát 60x60', qty: 30 }],
        },
        isDemoMode: false,
      });
      assert.equal(r2.batch.batchNo, 2);
      assert.equal(r2.progress.totalRemaining, 0);
      assert.equal(r2.progress.isFullyDelivered, true);
      assert.equal(r2.shippingStatus, 'completed');
      assert.equal(docsState.get(`webapp_workspaces/${wsId}/orders/${orderId}`).deliveryBatches.length, 2);
    } finally {
      cleanup();
    }
  });
});
