import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { APP_ID, getMonthKey, getTodayKey, getWeekKey, canCreateOrder, computeStockDeductions, slugifyShopName } from './quota';
import {
  DEMO_PRODUCTS,
  DEMO_CASHBOOK,
  DEMO_ORDERS,
  DEMO_SHIFTS,
  DEMO_STOCK_INS,
  DEMO_STAFF,
  DEMO_ATTENDANCE,
  getDemoDataset,
} from './demoData';
import { INDUSTRY_PRESETS } from './industryPresets';

export function getWorkspaceId(uid, industryId = 'retail_fnb') {
  const ind = String(industryId || '').trim();
  if (!ind || ind === 'retail_fnb' || ind === 'core') {
    return `${uid}_${APP_ID}`;
  }
  return `${uid}_${APP_ID}_${ind}`;
}

export async function claimShopSlug(user, wsId, shopName = '', customSlug = '') {
  if (!user?.uid || !wsId) return '';
  const rawSlug = String(customSlug || '').trim() || slugifyShopName(shopName);
  const slug = slugifyShopName(rawSlug);
  if (!slug) return '';
  try {
    const slugRef = doc(db, 'shop_slugs', slug);
    const slugSnap = await getDoc(slugRef);
    if (!slugSnap.exists() || slugSnap.data()?.ownerUid === user.uid) {
      await setDoc(
        slugRef,
        {
          slug,
          ownerUid: user.uid,
          wsId,
          shopName: String(shopName || '').trim() || slug,
          updatedAt: serverTimestamp(),
          ...(!slugSnap.exists() ? { createdAt: serverTimestamp() } : {}),
        },
        { merge: true }
      );
      return slug;
    }
  } catch {
    // Non-blocking: if slug is already claimed by another merchant or rules reject, keep workspace creation safe
  }
  return '';
}

export async function ensureWorkspaceAndSeed(user, industryId = 'retail_fnb') {
  const ind = String(industryId || 'retail_fnb').trim() || 'retail_fnb';
  const wsId = getWorkspaceId(user.uid, ind);
  const wsRef = doc(db, 'webapp_workspaces', wsId);
  const snap = await getDoc(wsRef);

  let trialMeta = null;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('fdl_trial_meta');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') trialMeta = parsed;
      }
    }
  } catch {
    trialMeta = null;
  }

  if (!snap.exists()) {
    const presetInfo = INDUSTRY_PRESETS[ind] || INDUSTRY_PRESETS.retail_fnb;
    const hasTrialMeta = Boolean(
      trialMeta &&
        (trialMeta.shopName ||
          trialMeta.province ||
          trialMeta.phone ||
          trialMeta.shopSlug ||
          trialMeta.fullName)
    );
    const defaultShopName = `Cửa hàng của ${user.displayName || 'Tôi'}`;
    const resolvedShopName = (hasTrialMeta && trialMeta.shopName) || defaultShopName;
    const resolvedSlug = hasTrialMeta && (trialMeta.shopSlug || trialMeta.shopName)
      ? slugifyShopName(trialMeta.shopSlug || trialMeta.shopName)
      : '';
    const workspaceDoc = {
      ownerUid: user.uid,
      appId: APP_ID,
      industry: ind,
      shopName: resolvedShopName,
      industryTitle: presetInfo?.name || 'Bán lẻ & F&B',
      bankBin: '970422',
      accountNo: '',
      accountName: '',
      privacyLockEnabled: false,
      ...(hasTrialMeta
        ? {
            trialSetup: {
              shopSlug: resolvedSlug || trialMeta.shopSlug || '',
              province: trialMeta.province || '',
              phone: trialMeta.phone || '',
              fullName: trialMeta.fullName || '',
            },
          }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(wsRef, workspaceDoc);

    if (resolvedSlug) {
      await claimShopSlug(user, wsId, resolvedShopName, resolvedSlug);
    }

    const seedProducts = getDemoDataset(ind).products || DEMO_PRODUCTS;
    if (seedProducts.length > 0) {
      const batch = writeBatch(db);
      for (const item of seedProducts) {
        batch.set(doc(db, 'webapp_workspaces', wsId, 'products', item.id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } else if (trialMeta && (trialMeta.shopSlug || trialMeta.shopName)) {
    const existingData = snap.data() || {};
    if (!existingData.trialSetup?.shopSlug) {
      await claimShopSlug(user, wsId, trialMeta.shopName || existingData.shopName || '', trialMeta.shopSlug || '');
    }
  }

  return wsId;
}

export async function upgradeLegacySeedProducts(wsId, legacyDocs = []) {
  if (!wsId || !Array.isArray(legacyDocs) || legacyDocs.length === 0) return;
  const batch = writeBatch(db);
  legacyDocs.forEach((d) => {
    if (/^sp-\d+$/i.test(d.id)) {
      batch.delete(doc(db, 'webapp_workspaces', wsId, 'products', d.id));
    }
  });
  for (const item of DEMO_PRODUCTS) {
    batch.set(doc(db, 'webapp_workspaces', wsId, 'products', item.id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function upgradeLegacySeedCashbook(wsId, legacyDocs = []) {
  if (!wsId || !Array.isArray(legacyDocs) || legacyDocs.length === 0) return;
  const batch = writeBatch(db);
  legacyDocs.forEach((d) => {
    if (d.type === 'debt' && /^TXN-/i.test(String(d.id || ''))) {
      batch.delete(doc(db, 'webapp_workspaces', wsId, 'cashbook', d.id));
    }
  });
  for (const item of DEMO_CASHBOOK) {
    batch.set(doc(db, 'webapp_workspaces', wsId, 'cashbook', item.id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function upgradeLegacySeedCollection(wsId, subcol, items = []) {
  if (!wsId || !subcol || !Array.isArray(items) || items.length === 0) return;
  const batch = writeBatch(db);
  for (const item of items) {
    batch.set(doc(db, 'webapp_workspaces', wsId, subcol, item.id), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function clearWorkspaceDemoData(wsId) {
  if (!wsId) return;
  const demoSets = {
    products: new Set(DEMO_PRODUCTS.map((x) => x.id)),
    orders: new Set(DEMO_ORDERS.map((x) => x.id)),
    cashbook: new Set(DEMO_CASHBOOK.map((x) => x.id)),
    shifts: new Set(DEMO_SHIFTS.map((x) => x.id)),
    stock_ins: new Set(DEMO_STOCK_INS.map((x) => x.id)),
    staff: new Set([
      'EMP-100001',
      'EMP-100002',
      'EMP-100003',
      'EMP-200001',
      'EMP-200002',
      'EMP-200003',
      ...DEMO_STAFF.map((x) => x.id),
    ]),
    attendance: new Set(DEMO_ATTENDANCE.map((x) => x.id)),
    roster: new Set(['default']),
  };
  Object.keys(INDUSTRY_PRESETS).forEach((indId) => {
    const ds = getDemoDataset(indId);
    (ds.products || []).forEach((x) => demoSets.products.add(x.id));
    (ds.orders || []).forEach((x) => demoSets.orders.add(x.id));
    (ds.cashbook || []).forEach((x) => demoSets.cashbook.add(x.id));
    (ds.shifts || []).forEach((x) => demoSets.shifts.add(x.id));
    (ds.stockIns || []).forEach((x) => demoSets.stock_ins.add(x.id));
    (ds.staff || []).forEach((x) => demoSets.staff.add(x.id));
    (ds.attendance || []).forEach((x) => demoSets.attendance.add(x.id));
  });

  for (const [subcol, idSet] of Object.entries(demoSets)) {
    const snap = await getDocs(collection(db, 'webapp_workspaces', wsId, subcol));
    if (snap.empty) continue;
    const toDelete = snap.docs.filter((d) =>
      subcol === 'roster'
        ? d.id === 'default'
        : idSet.has(d.id) || (subcol === 'products' && /^sp-\d+$/i.test(d.id))
    );
    for (let i = 0; i < toDelete.length; i += 400) {
      const batch = writeBatch(db);
      toDelete.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  await setDoc(
    doc(db, 'webapp_workspaces', wsId),
    { demoCleared: true, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export async function trackSignInTelemetry(user) {
  const telRef = doc(db, 'webapp_telemetry', `${user.uid}_${APP_ID}`);
  const todayKey = getTodayKey();
  const meta = {
    lastActiveDate: todayKey,
    email: String(user.email || '').slice(0, 150),
    displayName: String(user.displayName || '').slice(0, 100),
  };
  let existingFirstSeen = '';
  try {
    const existing = await getDoc(telRef);
    if (existing.exists()) {
      existingFirstSeen = existing.data()?.meta?.firstSeenDate || '';
    }
  } catch {}
  meta.firstSeenDate = existingFirstSeen || todayKey;
  await setDoc(
    telRef,
    {
      uid: user.uid,
      appId: APP_ID,
      event: 'sign_in',
      platform: 'web',
      version: '1.1.0',
      sessionsCount: increment(1),
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      meta,
    },
    { merge: true }
  );
}

const recentErrorCache = new Map();

export async function reportClientError({ uid, email = '', page = 'app', action = 'unknown', message = '' }) {
  if (!uid || !message) return;
  const cleanMsg = String(message).slice(0, 1000);
  const dedupeKey = `${page}:${action}:${cleanMsg.slice(0, 120)}`;
  const now = Date.now();
  const lastSent = recentErrorCache.get(dedupeKey) || 0;
  if (now - lastSent < 30000) return;
  recentErrorCache.set(dedupeKey, now);
  try {
    await addDoc(collection(db, 'webapp_errors'), {
      uid,
      appId: APP_ID,
      email: String(email || '').slice(0, 150),
      page: String(page || 'app').slice(0, 100),
      action: String(action || 'unknown').slice(0, 100),
      message: cleanMsg,
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Ignore telemetry write errors so they never cascade
  }
}

export async function markActivatedTelemetry(uid) {
  const telRef = doc(db, 'webapp_telemetry', `${uid}_${APP_ID}`);
  await setDoc(
    telRef,
    {
      uid,
      appId: APP_ID,
      event: 'activated',
      activated: true,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      meta: { lastActiveDate: getTodayKey() },
    },
    { merge: true }
  );
}

export async function trackQuotaHitTelemetry(uid) {
  const telRef = doc(db, 'webapp_telemetry', `${uid}_${APP_ID}`);
  await setDoc(
    telRef,
    {
      uid,
      appId: APP_ID,
      event: 'quota_hit',
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      meta: { lastActiveDate: getTodayKey(), quotaHit: true },
    },
    { merge: true }
  );
}

export async function claimPendingEntitlement(user) {
  try {
    const token = await user.getIdToken();
    await fetch('/api/webapp/claim-entitlement', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Non-blocking on local dev server without /api rewrite
  }
}

export async function submitBetaFeedback(user, payload) {
  const isObj = payload && typeof payload === 'object';
  const topics = isObj && Array.isArray(payload.topics) ? payload.topics : [];
  const phone = isObj ? String(payload.phone || '').trim().slice(0, 30) : '';
  const industryId = isObj ? String(payload.industryId || '').trim() : '';
  const rawMsg = isObj ? payload.message : payload;
  const cleanMsg = String(rawMsg || '').trim();
  if (!cleanMsg && topics.length === 0) throw new Error('Vui lòng chọn tính năng hoặc nhập nội dung góp ý.');

  const topicPrefix = topics.length ? `[${topics.join(', ')}] ` : '';
  const phoneSuffix = phone ? ` • LH: ${phone}` : '';
  const fullMessage = `${topicPrefix}${cleanMsg}${phoneSuffix}`.trim().slice(0, 2000);
  const category = (topics.join(', ') || 'Chung').slice(0, 50);
  const page = String(industryId || 'pos').slice(0, 150);

  if (!user?.uid) {
    try {
      const prev = JSON.parse(localStorage.getItem('fdl_guest_feedback') || '[]');
      prev.unshift({ topics, category, page, phone, industryId, message: fullMessage, status: 'new', createdAt: new Date().toISOString() });
      localStorage.setItem('fdl_guest_feedback', JSON.stringify(prev.slice(0, 20)));
    } catch {}
    return;
  }

  const fbId = `${Date.now()}_${user.uid.slice(0, 6)}`;
  await setDoc(doc(db, 'webapp_feedback', fbId), {
    uid: user.uid,
    appId: APP_ID,
    email: String(user.email || '').trim().slice(0, 150),
    category,
    page,
    message: fullMessage,
    status: 'new',
    createdAt: serverTimestamp(),
  });
  try {
    const token = await user.getIdToken();
    await fetch('/api/webapp/feedback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ message: fullMessage, topics, phone, industryId, appId: APP_ID }),
    });
  } catch {
    // Non-blocking on local dev server without /api rewrite
  }
}

export async function checkoutOrderTransaction({
  user,
  wsId,
  cartItems,
  totals,
  paymentMethod,
  limits,
  orderNote = '',
  customerName = '',
  customerPhone = '',
  customerId = '',
  shiftId = '',
  branchId = '',
  cashierId = '',
  cashierName = '',
  accountLabel = '',
  orderMode = 'standard',
  codAmount = 0,
  debtAmount = 0,
  splitCashAmount = 0,
  splitQrAmount = 0,
  channel = '',
  carrier = '',
  trackingCode = '',
  platformOrderId = '',
  shippingAddress = '',
  shippingStatus = '',
  expectedCodDate = '',
  platformFee = 0,
}) {
  const monthKey = getMonthKey();
  const usageId = `${user.uid}_${APP_ID}_${monthKey}`;
  const usageRef = doc(db, 'webapp_usage', usageId);
  const isDeliveryMode = orderMode === 'delivery';
  const prefix = isDeliveryMode || channel || carrier || trackingCode ? (isDeliveryMode ? 'POS' : 'DH') : 'POS';
  const orderId = `${prefix}-${Date.now().toString().slice(-6)}`;
  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', orderId);
  const now = new Date();
  const todayIso = getTodayKey(now);
  const todayVn = todayIso.split('-').reverse().join('/');
  const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  await runTransaction(db, async (tx) => {
    const usageSnap = await tx.get(usageRef);
    const currentWeekKey = getWeekKey();
    const uData = usageSnap.exists() ? usageSnap.data() : {};
    const currentOrders = uData.ordersCount || 0;
    const currentWeeklyOrders = uData.weekKey === currentWeekKey ? (uData.weeklyOrdersCount || 0) : 0;
    const currentProActions = uData.proActionsCount || 0;

    if (!canCreateOrder(currentOrders, limits, currentWeeklyOrders)) {
      throw new Error('QUOTA_EXCEEDED_ORDERS');
    }

    // Đọc trước toàn bộ sản phẩm trong giỏ + các nguyên vật liệu trong công thức (BOM) + khách hàng (nếu có)
    const snapMap = new Map();
    const productDocsMap = {};
    for (const item of cartItems) {
      if (!snapMap.has(item.id)) {
        const pRef = doc(db, 'webapp_workspaces', wsId, 'products', item.id);
        const pSnap = await tx.get(pRef);
        snapMap.set(item.id, { pRef, pSnap });
        if (pSnap.exists()) productDocsMap[item.id] = pSnap.data();
      }
    }

    const materialIdsToFetch = new Set();
    Object.values(productDocsMap).forEach((pData) => {
      if (Array.isArray(pData?.recipe)) {
        pData.recipe.forEach((r) => {
          if (r.materialId && !snapMap.has(r.materialId)) {
            materialIdsToFetch.add(r.materialId);
          }
        });
      }
    });

    for (const matId of materialIdsToFetch) {
      const mRef = doc(db, 'webapp_workspaces', wsId, 'products', matId);
      const mSnap = await tx.get(mRef);
      snapMap.set(matId, { pRef: mRef, pSnap: mSnap });
      if (mSnap.exists()) productDocsMap[matId] = mSnap.data();
    }

    let partnerRef = null;
    let partnerSnap = null;
    if (customerId) {
      partnerRef = doc(db, 'webapp_workspaces', wsId, 'partners', customerId);
      partnerSnap = await tx.get(partnerRef);
    }

    const deductions = computeStockDeductions(cartItems, productDocsMap);
    for (const [targetId, deductQty] of Object.entries(deductions)) {
      const entry = snapMap.get(targetId);
      if (entry?.pSnap?.exists()) {
        const curStock = Number(entry.pSnap.data().stock || 0);
        const nextStock = Math.max(0, Math.round((curStock - deductQty) * 10000) / 10000);
        tx.update(entry.pRef, {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const normalizedShippingStatus =
      shippingStatus || (isDeliveryMode || paymentMethod === 'cod' || carrier || trackingCode ? 'new' : 'completed');
    const resolvedCodAmount =
      paymentMethod === 'cod'
        ? Math.max(0, Number(codAmount) > 0 ? Number(codAmount) : Number(totals.total) || 0)
        : Math.max(0, Number(codAmount) || 0);
    const codStatus =
      resolvedCodAmount > 0 || paymentMethod === 'cod'
        ? normalizedShippingStatus === 'returned' || normalizedShippingStatus === 'cancelled'
          ? 'failed'
          : 'pending'
        : 'none';
    const resolvedDebtAmount =
      paymentMethod === 'debt'
        ? Math.max(0, Number(debtAmount) > 0 ? Number(debtAmount) : Number(totals.total) || 0)
        : Math.max(0, Number(debtAmount) || 0);
    const paidPortion =
      paymentMethod === 'debt'
        ? Math.max(0, (Number(totals.total) || 0) - resolvedDebtAmount)
        : paymentMethod === 'cod'
        ? Math.max(0, (Number(totals.total) || 0) - resolvedCodAmount)
        : Math.max(0, Number(totals.total) || 0);

    tx.set(orderRef, {
      id: orderId,
      orderMode: orderMode || (isDeliveryMode ? 'delivery' : 'standard'),
      items: cartItems.map((it) => ({
        id: it.id,
        productId: it.id,
        name: it.name,
        price: it.price,
        qty: it.qty,
        note: it.note || '',
        itemDiscount: Number(it.itemDiscount) || 0,
      })),
      subtotal: totals.subtotal,
      discount: totals.discount,
      surcharge: Number(totals.surcharge) || 0,
      platformFee: Number(platformFee) || 0,
      total: totals.total,
      paymentMethod,
      status: resolvedDebtAmount > 0 ? 'unpaid' : 'paid',
      debtAmount: resolvedDebtAmount,
      codAmount: resolvedCodAmount,
      paidAmount: paidPortion,
      splitCashAmount: Number(splitCashAmount) || 0,
      splitQrAmount: Number(splitQrAmount) || 0,
      channel: channel || '',
      carrier: carrier || '',
      trackingCode: trackingCode || '',
      platformOrderId: platformOrderId || '',
      shippingAddress: shippingAddress || '',
      shippingStatus: normalizedShippingStatus,
      expectedCodDate: expectedCodDate || '',
      codStatus,
      stockRestored: false,
      note: orderNote || '',
      customerId: customerId || '',
      customerName: customerName || '',
      customerPhone: customerPhone || '',
      shiftId: shiftId || '',
      branchId: branchId || '',
      cashierId: cashierId || user.uid || '',
      cashierName: cashierName || user.displayName || '',
      date: todayIso,
      dateStr: todayVn,
      timeStr: timeHm,
      createdAt: serverTimestamp(),
    });

    if (resolvedDebtAmount > 0) {
      const debtId = `DEB-${Date.now().toString().slice(-6)}`;
      const debtRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', debtId);
      tx.set(debtRef, {
        id: debtId,
        type: 'debt',
        debtType: 'customer',
        title: `Ghi nợ đơn ${orderId}`,
        partnerId: customerId || '',
        partner: customerName || customerPhone || 'Khách lẻ ghi nợ',
        phone: customerPhone || '',
        refOrderId: orderId,
        orderId,
        staffId: cashierId || user.uid || '',
        branchId: branchId || '',
        amount: resolvedDebtAmount,
        note: orderNote || '',
        date: todayIso,
        dateStr: todayVn,
        time: timeHm,
        createdAt: serverTimestamp(),
      });
    }

    if (paidPortion > 0) {
      const txnId = `TXN-${Date.now().toString().slice(-6)}`;
      const txnRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId);
      const pmAccountLabel =
        accountLabel ||
        (paymentMethod === 'vietqr' || paymentMethod === 'qr' || paymentMethod === 'card'
          ? 'Tài khoản VietQR chính'
          : 'Tiền mặt tại két');
      tx.set(txnRef, {
        id: txnId,
        type: 'in',
        source: 'pos_order',
        includeInPnl: false,
        category: 'Bán hàng',
        categoryId: 'CAT-BAN-HANG',
        accountId: paymentMethod === 'vietqr' || paymentMethod === 'qr' || paymentMethod === 'card' ? 'bank' : 'cash',
        accountLabel: pmAccountLabel,
        title: `Thu tiền đơn ${orderId}`,
        partnerType: 'customer',
        partnerId: customerId || '',
        partner: customerName || customerPhone || 'Khách lẻ',
        phone: customerPhone || '',
        refOrderId: orderId,
        orderId,
        staffId: cashierId || user.uid || '',
        collectorName: cashierName || user.displayName || 'Thu ngân',
        branchId: branchId || '',
        paymentMethod,
        amount: paidPortion,
        note: orderNote || '',
        date: todayIso,
        dateStr: todayVn,
        time: timeHm,
        createdAt: serverTimestamp(),
      });
    }

    if (partnerRef && partnerSnap?.exists()) {
      tx.update(partnerRef, {
        totalSpent: increment(Math.max(0, Number(totals.total) || 0)),
        ...(resolvedDebtAmount > 0 ? { debtBalance: increment(resolvedDebtAmount) } : {}),
        lastOrderId: orderId,
        updatedAtStr: todayVn,
        updatedAt: serverTimestamp(),
      });
    }

    if (usageSnap.exists()) {
      tx.update(usageRef, {
        ordersCount: currentOrders + 1,
        weekKey: currentWeekKey,
        weeklyOrdersCount: currentWeeklyOrders + 1,
        proActionsCount: currentProActions,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(usageRef, {
        uid: user.uid,
        appId: APP_ID,
        monthKey,
        weekKey: currentWeekKey,
        ordersCount: 1,
        weeklyOrdersCount: 1,
        proActionsCount: 0,
        updatedAt: serverTimestamp(),
      });
    }
  });

  await markActivatedTelemetry(user.uid);
  return orderId;
}

export async function createStockInTransaction({
  user,
  wsId,
  record,
  target,
  deltaQty,
  costVal,
  recipeDeductions = [],
  debtEntry = null,
  paidTxnEntry = null,
}) {
  if (!user?.uid || !wsId || !record?.id || !target?.id) return;
  const stockInRef = doc(db, 'webapp_workspaces', wsId, 'stock_ins', record.id);
  const targetProdRef = doc(db, 'webapp_workspaces', wsId, 'products', target.id);
  const partnerRef = record.supplierId
    ? doc(db, 'webapp_workspaces', wsId, 'partners', record.supplierId)
    : null;

  await runTransaction(db, async (tx) => {
    const targetSnap = await tx.get(targetProdRef);
    const matSnaps = [];
    for (const r of recipeDeductions || []) {
      if (r.materialId) {
        const mRef = doc(db, 'webapp_workspaces', wsId, 'products', r.materialId);
        const mSnap = await tx.get(mRef);
        matSnaps.push({ mRef, mSnap, deductQty: Number(r.deductQty) || 0 });
      }
    }
    const partnerSnap = partnerRef ? await tx.get(partnerRef) : null;

    const curStock = targetSnap.exists() ? Number(targetSnap.data().stock || 0) : Number(target.stock || 0);
    const nextStock = Math.max(0, Math.round((curStock + Number(deltaQty || 0)) * 10000) / 10000);

    tx.set(stockInRef, {
      ...record,
      branchId: record.warehouseId || 'KHO-100001',
      staffId: record.staffId || user.uid,
      createdAt: serverTimestamp(),
    });

    if (targetSnap.exists()) {
      tx.update(targetProdRef, {
        stock: nextStock,
        ...(record.slipType === 'NHAP' || record.slipType === 'SAN_XUAT' ? { cost: costVal } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(
        targetProdRef,
        {
          id: target.id,
          name: target.name || target.displayName || 'Sản phẩm',
          category: target.category || 'Sản phẩm',
          price: Number(target.price) || 0,
          cost: record.slipType === 'NHAP' ? costVal : Number(target.cost) || 0,
          stock: nextStock,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    for (const m of matSnaps) {
      if (m.mSnap.exists() && m.deductQty > 0) {
        const curMat = Number(m.mSnap.data().stock || 0);
        const nextMat = Math.max(0, Math.round((curMat - m.deductQty) * 10000) / 10000);
        tx.update(m.mRef, { stock: nextMat, updatedAt: serverTimestamp() });
      }
    }

    if (debtEntry?.id) {
      tx.set(doc(db, 'webapp_workspaces', wsId, 'cashbook', debtEntry.id), {
        ...debtEntry,
        refStockInId: record.id,
        partnerId: record.supplierId || '',
        branchId: record.warehouseId || 'KHO-100001',
        staffId: record.staffId || user.uid,
        createdAt: serverTimestamp(),
      });
    }

    if (paidTxnEntry?.id) {
      tx.set(doc(db, 'webapp_workspaces', wsId, 'cashbook', paidTxnEntry.id), {
        ...paidTxnEntry,
        refStockInId: record.id,
        partnerId: record.supplierId || '',
        branchId: record.warehouseId || 'KHO-100001',
        staffId: record.staffId || user.uid,
        categoryId: 'CAT-NHAP-HANG',
        createdAt: serverTimestamp(),
      });
    }

    if (partnerRef && partnerSnap?.exists() && Number(record.debtAmount) > 0) {
      tx.update(partnerRef, {
        debtBalance: increment(Number(record.debtAmount) || 0),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function updateOrderShippingStatus(wsId, order, nextStatus, extra = {}) {
  if (!wsId || !order?.id || !nextStatus) return;
  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', order.id);
  const isCancelOrReturn = nextStatus === 'returned' || nextStatus === 'cancelled';

  await runTransaction(db, async (tx) => {
    const oSnap = await tx.get(orderRef);
    if (!oSnap.exists()) throw new Error('ORDER_NOT_FOUND');
    const curOrder = oSnap.data();

    const shouldRestoreStock = isCancelOrReturn && !curOrder.stockRestored && Array.isArray(curOrder.items) && curOrder.items.length > 0;
    let nextStockRestored = Boolean(curOrder.stockRestored);

    if (shouldRestoreStock) {
      const snapMap = new Map();
      const productDocsMap = {};
      for (const item of curOrder.items) {
        if (item.id && !snapMap.has(item.id)) {
          const pRef = doc(db, 'webapp_workspaces', wsId, 'products', item.id);
          const pSnap = await tx.get(pRef);
          snapMap.set(item.id, { pRef, pSnap });
          if (pSnap.exists()) productDocsMap[item.id] = pSnap.data();
        }
      }

      const materialIds = new Set();
      Object.values(productDocsMap).forEach((pData) => {
        if (Array.isArray(pData?.recipe)) {
          pData.recipe.forEach((r) => {
            if (r.materialId && !snapMap.has(r.materialId)) {
              materialIds.add(r.materialId);
            }
          });
        }
      });

      for (const matId of materialIds) {
        const mRef = doc(db, 'webapp_workspaces', wsId, 'products', matId);
        const mSnap = await tx.get(mRef);
        snapMap.set(matId, { pRef: mRef, pSnap: mSnap });
        if (mSnap.exists()) productDocsMap[matId] = mSnap.data();
      }

      const additions = computeStockDeductions(curOrder.items, productDocsMap);
      for (const [targetId, addQty] of Object.entries(additions)) {
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          const curStock = Number(entry.pSnap.data().stock || 0);
          const nextStock = Math.round((curStock + addQty) * 10000) / 10000;
          tx.update(entry.pRef, {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
        }
      }
      nextStockRestored = true;
    }

    const patch = {
      shippingStatus: nextStatus,
      stockRestored: nextStockRestored,
      updatedAt: serverTimestamp(),
    };
    if (extra.carrier !== undefined) patch.carrier = extra.carrier;
    if (extra.trackingCode !== undefined) patch.trackingCode = extra.trackingCode;
    if (extra.expectedCodDate !== undefined) patch.expectedCodDate = extra.expectedCodDate;

    if (curOrder.paymentMethod === 'cod') {
      if (isCancelOrReturn) {
        patch.codStatus = 'failed';
      } else if (curOrder.codStatus === 'failed') {
        patch.codStatus = 'pending';
      }
    }

    tx.update(orderRef, patch);
  });
}

export async function confirmOrderCodReceived(wsId, order) {
  if (!wsId || !order?.id) return;
  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', order.id);
  const txnId = `TXN-${Date.now().toString().slice(-6)}`;
  const cashRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId);

  await runTransaction(db, async (tx) => {
    const oSnap = await tx.get(orderRef);
    if (!oSnap.exists()) throw new Error('ORDER_NOT_FOUND');
    const curOrder = oSnap.data();
    if (curOrder.codStatus === 'received') return;

    tx.update(orderRef, {
      codStatus: 'received',
      shippingStatus: curOrder.shippingStatus === 'returned' || curOrder.shippingStatus === 'cancelled'
        ? curOrder.shippingStatus
        : 'completed',
      codReceivedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const netAmount = Math.max(0, Number(curOrder.total || 0) - Number(curOrder.platformFee || 0));
    if (netAmount > 0) {
      tx.set(cashRef, {
        id: txnId,
        type: 'in',
        category: 'T01 - Nhận COD',
        title: `Nhận COD đơn ${curOrder.id}${curOrder.carrier ? ` (${curOrder.carrier})` : ''}`,
        partner: curOrder.customerName || curOrder.customerPhone || 'ĐVVC / Sàn TMĐT',
        refOrderId: curOrder.id,
        orderId: curOrder.id,
        amount: netAmount,
        note: curOrder.trackingCode ? `Mã vận đơn: ${curOrder.trackingCode}` : '',
        date: getTodayKey(),
        createdAt: serverTimestamp(),
      });
    }
  });
}

export async function updateOrderDetails(wsId, orderId, patch = {}) {
  if (!wsId || !orderId) return;
  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', orderId);
  await setDoc(
    orderRef,
    {
      ...patch,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function batchConfirmOrdersCod(wsId, ordersList = [], accountLabel = '') {
  if (!wsId || !Array.isArray(ordersList) || ordersList.length === 0) return null;
  const batch = writeBatch(db);
  const eligible = ordersList.filter((o) => o && o.id && o.paymentMethod === 'cod' && o.codStatus !== 'received');
  if (eligible.length === 0) return null;

  let grossTotal = 0;
  let totalFees = 0;
  const channels = new Set();
  eligible.forEach((o) => {
    grossTotal += Number(o.total || 0);
    totalFees += Number(o.platformFee || 0);
    if (o.channel) channels.add(o.channel);
    const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', o.id);
    batch.set(
      orderRef,
      {
        codStatus: 'received',
        shippingStatus:
          o.shippingStatus === 'returned' || o.shippingStatus === 'cancelled'
            ? o.shippingStatus
            : 'completed',
        codReceivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  const netAmount = Math.max(0, grossTotal - totalFees);
  const txnId = `TXN-${Date.now().toString().slice(-6)}`;
  if (netAmount > 0) {
    const cashRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId);
    const todayIso = getTodayKey();
    const todayVn = todayIso.split('-').reverse().join('/');
    batch.set(cashRef, {
      id: txnId,
      type: 'in',
      category: 'T01 - Nhận COD',
      ...(accountLabel ? { accountLabel } : {}),
      title: `Đối soát COD ${eligible.length} đơn (${Array.from(channels).join(', ') || 'ĐVVC'})`,
      partner: Array.from(channels).join(' / ') || 'ĐVVC / Sàn TMĐT',
      orderIds: eligible.map((o) => o.id),
      amount: netAmount,
      note: `Tổng thu hộ: ${grossTotal}đ • Phí sàn: ${totalFees}đ`,
      date: todayIso,
      dateStr: todayVn,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return { txnId, count: eligible.length, netAmount, grossTotal, totalFees };
}

export async function resolveStaffWorkspaceMap(uid) {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return null;
  try {
    const snap = await getDoc(doc(db, 'staffWorkspaceMap', cleanUid));
    if (!snap.exists()) return null;
    return { ...snap.data(), id: snap.id };
  } catch {
    return null;
  }
}

export async function resolveStaffInvite(email) {
  const emailLower = String(email || '').trim().toLowerCase();
  if (!emailLower || !emailLower.includes('@')) return null;
  const snap = await getDoc(doc(db, 'webapp_staff_invites', emailLower));
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  if (data.active === false || !data.workspaceId) return null;
  return { ...data, id: snap.id };
}

function isAdminProvisionedMember(m) {
  if (!m || typeof m !== 'object') return false;
  const email = String(m.email || m.loginEmail || '').trim().toLowerCase();
  return Boolean(
    m.authUid ||
      m.provisionedBy === 'admin_api' ||
      (email && /@phone\.filedilam\.vn$/i.test(email))
  );
}

export async function syncWorkspaceStaffInvites({
  ownerUid,
  wsId,
  shopName = '',
  industryId = 'core',
  staffMembers = [],
  prevMembers = [],
  existingStaffList = [],
}) {
  if (!ownerUid || !wsId) return;

  const legacyMembers = (staffMembers || []).filter(
    (m) => m && m.active !== false && String(m.email || '').includes('@') && !isAdminProvisionedMember(m)
  );
  const legacyPrev = (prevMembers || []).filter(
    (m) => m && String(m.email || '').includes('@') && !isAdminProvisionedMember(m)
  );

  // Never touch workspace staffEmails/staffUids if there are no legacy Gmail invites to sync
  if (legacyMembers.length === 0 && legacyPrev.length === 0) {
    return;
  }

  const adminProtectedEmails = new Set();
  [...(staffMembers || []), ...(existingStaffList || [])].forEach((m) => {
    if (isAdminProvisionedMember(m)) {
      const em = String(m.email || m.loginEmail || '').trim().toLowerCase();
      if (em && em.includes('@')) adminProtectedEmails.add(em);
    }
  });

  const wsRef = doc(db, 'webapp_workspaces', wsId);
  let existingWsEmails = [];
  let existingWsRoles = {};
  try {
    const wsSnap = await getDoc(wsRef);
    if (wsSnap.exists()) {
      const wsData = wsSnap.data() || {};
      if (Array.isArray(wsData.staffEmails)) existingWsEmails = wsData.staffEmails;
      if (wsData.staffRoles && typeof wsData.staffRoles === 'object') existingWsRoles = wsData.staffRoles;
    }
  } catch {}

  const preservedEmails = existingWsEmails
    .map((em) => String(em || '').trim().toLowerCase())
    .filter((em) => em && (/@phone\.filedilam\.vn$/i.test(em) || adminProtectedEmails.has(em)));

  const legacyEmails = legacyMembers.map((m) => String(m.email).trim().toLowerCase());
  const staffEmails = Array.from(new Set([...preservedEmails, ...legacyEmails]));

  const staffRoles = {};
  preservedEmails.forEach((em) => {
    if (existingWsRoles[em]) staffRoles[em] = existingWsRoles[em];
  });
  legacyMembers.forEach((m) => {
    staffRoles[String(m.email).trim().toLowerCase()] = m.role === 'manager' ? 'manager' : 'staff';
  });

  await setDoc(
    wsRef,
    {
      staffEmails,
      staffRoles,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  const nextLegacySet = new Set(legacyEmails);
  const tasks = legacyMembers.map((m) => {
    const emailLower = String(m.email).trim().toLowerCase();
    return setDoc(
      doc(db, 'webapp_staff_invites', emailLower),
      {
        ownerUid,
        workspaceId: wsId,
        email: emailLower,
        name: String(m.name || emailLower.split('@')[0]).trim(),
        role: m.role === 'manager' ? 'manager' : 'staff',
        industryId: industryId || 'core',
        shopName: shopName || 'Cửa hàng',
        active: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  legacyPrev.forEach((prev) => {
    const prevEmail = String(prev?.email || '').trim().toLowerCase();
    if (
      prevEmail &&
      !nextLegacySet.has(prevEmail) &&
      !/@phone\.filedilam\.vn$/i.test(prevEmail) &&
      !adminProtectedEmails.has(prevEmail)
    ) {
      tasks.push(deleteDoc(doc(db, 'webapp_staff_invites', prevEmail)).catch(() => {}));
    }
  });

  await Promise.all(tasks);
}

export async function deleteWorkspaceCompletely(user) {
  const wsId = getWorkspaceId(user.uid);
  const prodsSnap = await getDocs(collection(db, 'webapp_workspaces', wsId, 'products'));
  for (const d of prodsSnap.docs) {
    await deleteDoc(d.ref);
  }
  const ordersSnap = await getDocs(collection(db, 'webapp_workspaces', wsId, 'orders'));
  for (const d of ordersSnap.docs) {
    await deleteDoc(d.ref);
  }
  await deleteDoc(doc(db, 'webapp_workspaces', wsId));
}
