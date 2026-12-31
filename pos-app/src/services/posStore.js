import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  APP_ID,
  getMonthKey,
  getTodayKey,
  getWeekKey,
  resolveWeekIsoInfo,
  canCreateOrder,
  computeStockDeductions,
  computeStockCancelReversal,
  formatUserIdentity,
  slugifyShopName,
} from './quota';
import {
  DEMO_PRODUCTS,
  DEMO_CASHBOOK,
  DEMO_ORDERS,
  DEMO_SHIFTS,
  DEMO_STOCK_INS,
  DEMO_STAFF,
  DEMO_ATTENDANCE,
  getDemoDataset,
  getExtraDemoCollections,
} from './demoData';
import {
  INDUSTRY_CATEGORIES_L1,
  INDUSTRY_PRESETS,
  VALID_BUSINESS_TYPE_IDS,
  getDefaultBusinessTypesForIndustry,
  resolveIndustryPreset,
} from './industryPresets';
import { LAST_WS_STORAGE_KEY, loadShopBrand } from './shopTheme';
import { isDemoRecord, isDemoRecordId, isSoftDeletedRecord } from './setupProgress';
import { isCleanVietnameseMessage, translateAppError } from './errorMessages';
import {
  captureSessionError,
  computeErrorFingerprint,
  getLatestSessionError,
  sanitizeScreenshotDataUrl,
  withActionTimeout,
} from './errorTelemetry';
import { applySessionCheckoutToPackages, recordSessionCheckIn } from './sessionPackages';
import {
  addOrMergeLot,
  addSerialsToProduct,
  allocateSerials,
  computeOrderDeliveryProgress,
  computeWarrantyExpiresIso,
  deductLotsFefo,
  deductVariantStock,
  hasTrackedVariantStocks,
  normalizeExpiryIso,
  parseSerialBatchInput,
  removeInStockSerials,
  restoreSerials,
  restoreVariantStock,
  reverseLotAllocations,
  sumVariantStocks,
} from './inventoryLots';

import { CORE_VERSION } from './appVersion.js';

export { CORE_VERSION };
export const DEFAULT_VERSIONS = {
  coreVersion: CORE_VERSION,
  industryVersions: {},
  releaseHistory: [],
};

export const DEFAULT_SHIFT_TEMPLATES = [
  { id: 'SHF_T1', name: 'Ca Sáng', startTime: '08:00', endTime: '14:00', label: 'Ca Sáng (08:00–14:00)' },
  { id: 'SHF_T2', name: 'Ca Chiều', startTime: '14:00', endTime: '22:00', label: 'Ca Chiều (14:00–22:00)' },
  { id: 'SHF_T3', name: 'Ca Cả ngày', startTime: '08:00', endTime: '22:00', label: 'Ca Cả ngày (08:00–22:00)' },
];

export function normalizeShiftTemplates(rawList) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return DEFAULT_SHIFT_TEMPLATES.map((t) => ({ ...t }));
  }
  const seen = new Set();
  const out = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const name = String(item.name || item.label || '').trim().slice(0, 60);
    if (!name) return;
    const startTime = String(item.startTime || '').trim().slice(0, 10);
    const endTime = String(item.endTime || '').trim().slice(0, 10);
    const id = String(item.id || `SHF_T${idx + 1}`).trim().slice(0, 40) || `SHF_T${idx + 1}`;
    if (seen.has(id)) return;
    seen.add(id);
    const label = startTime && endTime ? `${name} (${startTime}–${endTime})` : name;
    out.push({ id, name, startTime, endTime, label });
  });
  return out.length > 0 ? out : DEFAULT_SHIFT_TEMPLATES.map((t) => ({ ...t }));
}

export function normalizeWorkspaceSettings(wsData = {}) {
  const raw = wsData && typeof wsData === 'object' ? wsData : {};
  const out = { ...raw };
  if ('shiftTemplates' in raw) {
    out.shiftTemplates = normalizeShiftTemplates(raw.shiftTemplates);
  }
  if ('requireOpenShiftBeforePos' in raw) {
    out.requireOpenShiftBeforePos = Boolean(raw.requireOpenShiftBeforePos);
  }
  return out;
}

function parseSemverParts(ver) {
  const s = String(ver || '').trim();
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i.exec(s);
  if (!m) return null;
  return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
}

export function pickNewerSemver(candidateVer, floorVer = CORE_VERSION) {
  const floorStr = String(floorVer || CORE_VERSION).trim() || CORE_VERSION;
  const candStr = String(candidateVer || '').trim();
  const candParts = parseSemverParts(candStr);
  if (!candParts) return floorStr;
  const floorParts = parseSemverParts(floorStr);
  if (!floorParts) {
    return candStr.startsWith('v') || candStr.startsWith('V') ? `v${candStr.slice(1)}` : `v${candStr}`;
  }
  for (let i = 0; i < 3; i += 1) {
    if (candParts[i] > floorParts[i]) {
      return candStr.startsWith('v') || candStr.startsWith('V') ? `v${candStr.slice(1)}` : `v${candStr}`;
    }
    if (candParts[i] < floorParts[i]) {
      return floorStr;
    }
  }
  return floorStr;
}

export const SHOP_CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const SHOP_CODE_RE = /^[A-Za-z0-9]{10}$/;

export function isValidShopCode(code) {
  return typeof code === 'string' && SHOP_CODE_RE.test(code.trim());
}

export function generateShopCode(length = 10) {
  const targetLen = Number.isFinite(Number(length)) && Number(length) > 0 ? Math.floor(Number(length)) : 10;
  const alphabetLen = SHOP_CODE_ALPHABET.length; // 62
  const maxUnbiasedByte = Math.floor(256 / alphabetLen) * alphabetLen; // 248 = 62 * 4
  let out = '';

  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(64);
    while (out.length < targetLen) {
      globalThis.crypto.getRandomValues(buf);
      for (let i = 0; i < buf.length && out.length < targetLen; i += 1) {
        if (buf[i] < maxUnbiasedByte) {
          out += SHOP_CODE_ALPHABET[buf[i] % alphabetLen];
        }
      }
    }
    return out;
  }

  while (out.length < targetLen) {
    out += SHOP_CODE_ALPHABET[Math.floor(Math.random() * alphabetLen)];
  }
  return out;
}

function normalizeShopCodeBusinessTypes(rawTypes, fallbackIndustry = 'retail_fnb') {
  const list = Array.isArray(rawTypes) ? rawTypes : [];
  const cleaned = Array.from(
    new Set(
      list
        .map((t) => String(t || '').trim().toLowerCase())
        .filter((t) => VALID_BUSINESS_TYPE_IDS.includes(t))
    )
  ).slice(0, 5);
  return cleaned.length > 0 ? cleaned : getDefaultBusinessTypesForIndustry(fallbackIndustry).slice(0, 5);
}

function sanitizeShopCodeLogoUrl(raw) {
  const val = String(raw || '').trim();
  if (!val || val.length > 390000) return '';
  if (!/^(https?:\/\/|data:image\/)/i.test(val)) return '';
  return val;
}

function buildShopCodeDocPayload(meta = {}) {
  const industry = String(meta.industry || meta.industryId || 'retail_fnb').trim().slice(0, 64) || 'retail_fnb';
  const shopName = String(meta.shopName || '').trim().slice(0, 200) || 'Cửa hàng của tôi';
  const tagline = String(meta.tagline || '').trim().slice(0, 200);
  const logoUrl = sanitizeShopCodeLogoUrl(meta.logoUrl);
  const businessTypes = normalizeShopCodeBusinessTypes(meta.businessTypes, industry);
  return {
    shopName,
    tagline,
    logoUrl,
    industry,
    businessTypes,
  };
}

async function ensureWorkspaceDocExistsForShopCode(user, wsId, normalizedMeta) {
  const wsRef = doc(db, 'webapp_workspaces', wsId);
  const wsSnap = await getDoc(wsRef);
  if (wsSnap.exists()) {
    const wsData = wsSnap.data() || {};
    if (wsData.ownerUid && wsData.ownerUid !== user.uid) {
      return { ok: false, wsRef, wsData };
    }
    return { ok: true, wsRef, wsData };
  }
  await setDoc(
    wsRef,
    {
      ownerUid: user.uid,
      appId: APP_ID,
      shopName: normalizedMeta.shopName,
      industry: normalizedMeta.industry,
      industryId: normalizedMeta.industry,
      businessTypes: normalizedMeta.businessTypes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  return { ok: true, wsRef, wsData: {} };
}

export async function ensureWorkspaceShopCode(user, wsId, meta = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!user?.uid || !cleanWsId) return '';
  try {
    const preNormalized = buildShopCodeDocPayload(meta);
    const { ok, wsRef, wsData } = await ensureWorkspaceDocExistsForShopCode(user, cleanWsId, preNormalized);
    if (!ok) return '';

    const mergedMeta = {
      ...wsData,
      ...meta,
      shopName: String(meta.shopName || wsData.shopName || '').trim() || 'Cửa hàng của tôi',
      tagline: meta.tagline !== undefined ? meta.tagline : wsData.tagline || '',
      logoUrl: meta.logoUrl !== undefined ? meta.logoUrl : wsData.logoUrl || '',
      industry: meta.industry || meta.industryId || wsData.industry || wsData.industryId || 'retail_fnb',
      businessTypes:
        Array.isArray(meta.businessTypes) && meta.businessTypes.length > 0
          ? meta.businessTypes
          : Array.isArray(wsData.businessTypes) && wsData.businessTypes.length > 0
          ? wsData.businessTypes
          : undefined,
    };
    const payload = buildShopCodeDocPayload(mergedMeta);

    const candidateFromMeta = isValidShopCode(meta?.shopCode)
      ? meta.shopCode.trim()
      : isValidShopCode(wsData?.shopCode)
      ? wsData.shopCode.trim()
      : '';

    if (candidateFromMeta) {
      const candidateRef = doc(db, 'shop_codes', candidateFromMeta);
      const candidateSnap = await getDoc(candidateRef);
      if (candidateSnap.exists()) {
        if (candidateSnap.data()?.wsId === cleanWsId) {
          if (wsData?.shopCode !== candidateFromMeta) {
            await setDoc(
              wsRef,
              { shopCode: candidateFromMeta, updatedAt: serverTimestamp() },
              { merge: true }
            );
          }
          return candidateFromMeta;
        }
      } else {
        await setDoc(candidateRef, {
          code: candidateFromMeta,
          ownerUid: user.uid,
          wsId: cleanWsId,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(
          wsRef,
          { shopCode: candidateFromMeta, updatedAt: serverTimestamp() },
          { merge: true }
        );
        return candidateFromMeta;
      }
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateShopCode(10);
      const codeRef = doc(db, 'shop_codes', code);
      const snap = await getDoc(codeRef);
      if (!snap.exists()) {
        await setDoc(codeRef, {
          code,
          ownerUid: user.uid,
          wsId: cleanWsId,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(
          wsRef,
          { shopCode: code, updatedAt: serverTimestamp() },
          { merge: true }
        );
        return code;
      }
    }
  } catch {
    return '';
  }
  return '';
}

export async function regenerateWorkspaceShopCode(user, wsId, oldCode = '', meta = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!user?.uid || !cleanWsId) return '';
  const cleanOld = isValidShopCode(oldCode) ? oldCode.trim() : '';
  const preNormalized = buildShopCodeDocPayload(meta);
  const { ok, wsRef, wsData } = await ensureWorkspaceDocExistsForShopCode(user, cleanWsId, preNormalized);
  if (!ok) return '';

  const effectiveOld = cleanOld || (isValidShopCode(wsData?.shopCode) ? wsData.shopCode.trim() : '');
  const payload = buildShopCodeDocPayload({
    ...wsData,
    ...meta,
    shopName: String(meta.shopName || wsData.shopName || '').trim() || 'Cửa hàng của tôi',
    tagline: meta.tagline !== undefined ? meta.tagline : wsData.tagline || '',
    logoUrl: meta.logoUrl !== undefined ? meta.logoUrl : wsData.logoUrl || '',
    industry: meta.industry || meta.industryId || wsData.industry || wsData.industryId || 'retail_fnb',
    businessTypes:
      Array.isArray(meta.businessTypes) && meta.businessTypes.length > 0
        ? meta.businessTypes
        : Array.isArray(wsData.businessTypes) && wsData.businessTypes.length > 0
        ? wsData.businessTypes
        : undefined,
  });

  let newCode = '';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateShopCode(10);
    if (candidate === effectiveOld) continue;
    const snap = await getDoc(doc(db, 'shop_codes', candidate));
    if (!snap.exists()) {
      newCode = candidate;
      break;
    }
  }
  if (!newCode) return '';

  await setDoc(doc(db, 'shop_codes', newCode), {
    code: newCode,
    ownerUid: user.uid,
    wsId: cleanWsId,
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(
    wsRef,
    { shopCode: newCode, updatedAt: serverTimestamp() },
    { merge: true }
  );

  if (effectiveOld && effectiveOld !== newCode) {
    const oldRef = doc(db, 'shop_codes', effectiveOld);
    try {
      await deleteDoc(oldRef);
    } catch (firstErr) {
      try {
        await deleteDoc(oldRef);
      } catch (secondErr) {
        console.warn('Failed to delete old shop_codes doc after rotation:', effectiveOld, secondErr || firstErr);
      }
    }
  }
  return newCode;
}

export async function syncShopCodeMetadata(user, wsId, shopCode, patch = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!user?.uid || !cleanWsId || !isValidShopCode(shopCode)) return false;
  const cleanCode = shopCode.trim();
  try {
    const codeRef = doc(db, 'shop_codes', cleanCode);
    const snap = await getDoc(codeRef);
    if (!snap.exists()) {
      await ensureWorkspaceShopCode(user, cleanWsId, { ...patch, shopCode: cleanCode });
      return true;
    }
    const existing = snap.data() || {};
    if (existing.ownerUid !== user.uid || existing.wsId !== cleanWsId) return false;

    const updateFields = {
      updatedAt: serverTimestamp(),
    };
    if ('shopName' in patch) {
      updateFields.shopName = String(patch.shopName || '').trim().slice(0, 200) || 'Cửa hàng của tôi';
    } else if (!String(existing.shopName || '').trim()) {
      updateFields.shopName = 'Cửa hàng của tôi';
    }
    if ('tagline' in patch) {
      updateFields.tagline = String(patch.tagline || '').trim().slice(0, 200);
    }
    if ('industry' in patch || 'industryId' in patch) {
      updateFields.industry = String(patch.industry || patch.industryId || 'retail_fnb').trim().slice(0, 64) || 'retail_fnb';
    }
    if ('businessTypes' in patch && Array.isArray(patch.businessTypes)) {
      updateFields.businessTypes = normalizeShopCodeBusinessTypes(
        patch.businessTypes,
        updateFields.industry || existing.industry || 'retail_fnb'
      );
    }
    if ('logoUrl' in patch) {
      const rawLogo = String(patch.logoUrl || '').trim();
      if (rawLogo.length <= 390000) {
        updateFields.logoUrl = sanitizeShopCodeLogoUrl(rawLogo);
      }
    }

    await setDoc(codeRef, updateFields, { merge: true });
    return true;
  } catch {
    return false;
  }
}

export async function resolveShopCodeOrSlug({ shopCode = '', shopSlug = '' } = {}) {
  const cleanCode = String(shopCode || '').trim();
  const cleanSlug = String(shopSlug || '').trim().toLowerCase();

  if (isValidShopCode(cleanCode)) {
    try {
      const snap = await getDoc(doc(db, 'shop_codes', cleanCode));
      if (!snap.exists()) {
        return { found: false, kind: 'code', expired: true };
      }
      const d = snap.data() || {};
      return {
        found: true,
        kind: 'code',
        code: cleanCode,
        wsId: d.wsId || '',
        shopName: d.shopName || '',
        tagline: d.tagline || '',
        logoUrl: d.logoUrl || '',
        industry: d.industry || '',
        businessTypes: Array.isArray(d.businessTypes) ? d.businessTypes : [],
      };
    } catch {
      return { found: false, kind: 'code', expired: true };
    }
  }

  if (cleanSlug) {
    try {
      const snap = await getDoc(doc(db, 'shop_slugs', cleanSlug));
      if (!snap.exists()) {
        return { found: false, kind: 'slug' };
      }
      const d = snap.data() || {};
      return {
        found: true,
        kind: 'slug',
        slug: cleanSlug,
        wsId: d.wsId || '',
        shopName: d.shopName || '',
      };
    } catch {
      return { found: false, kind: 'slug' };
    }
  }

  if (cleanCode) {
    return { found: false, kind: 'code', expired: true };
  }

  return { found: false, kind: 'none' };
}

export function getWorkspaceId(uid, industryId = 'retail_fnb') {
  const raw = String(industryId || '').trim();
  const ind = /^ind-\d+$/i.test(raw) ? resolveIndustryPreset(raw).id : raw;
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

export function readLocalWorkspaceFallback(scopeKey = '') {
  try {
    if (typeof localStorage === 'undefined') {
      return {
        shopName: '',
        bankBin: '970422',
        accountNo: '',
        accountName: '',
        customIndustryName: '',
        legalEntityType: '',
        legalName: '',
        taxCode: '',
        tertiaryThemeId: 'teal',
      };
    }
    const cleanScope = String(scopeKey || '').trim();
    const suffix = cleanScope ? `_${cleanScope}` : '';
    const brand = loadShopBrand(cleanScope);
    let guestWs = {};
    if (cleanScope) {
      try {
        const rawGuest = localStorage.getItem(`fdl_guest_workspace_${cleanScope}`);
        if (rawGuest) {
          const parsed = JSON.parse(rawGuest);
          if (parsed && typeof parsed === 'object') guestWs = parsed;
        }
      } catch {}
    }
    return {
      shopName:
        (suffix ? localStorage.getItem(`fdl_pos_shop_name${suffix}`) : '') ||
        brand.shopName ||
        guestWs.shopName ||
        '',
      bankBin:
        (suffix ? localStorage.getItem(`fdl_pos_bank_bin${suffix}`) : '') ||
        guestWs.bankBin ||
        '970422',
      accountNo:
        (suffix ? localStorage.getItem(`fdl_pos_bank_acc${suffix}`) : '') ||
        guestWs.accountNo ||
        '',
      accountName:
        (suffix ? localStorage.getItem(`fdl_pos_bank_name${suffix}`) : '') ||
        guestWs.accountName ||
        '',
      customIndustryName:
        brand.customIndustryName || guestWs.customIndustryName || '',
      legalEntityType:
        brand.legalEntityType || guestWs.legalEntityType || '',
      legalName:
        brand.legalName || guestWs.legalName || '',
      taxCode:
        brand.taxCode || guestWs.taxCode || '',
      themeId: brand.themeId || guestWs.themeId || 'charcoal',
      secondaryThemeId: brand.secondaryThemeId || guestWs.secondaryThemeId || 'amber',
      tertiaryThemeId: brand.tertiaryThemeId || guestWs.tertiaryThemeId || 'teal',
      ...(Array.isArray(guestWs.shiftTemplates)
        ? { shiftTemplates: normalizeShiftTemplates(guestWs.shiftTemplates) }
        : {}),
      ...(typeof guestWs.requireOpenShiftBeforePos === 'boolean'
        ? { requireOpenShiftBeforePos: guestWs.requireOpenShiftBeforePos }
        : {}),
    };
  } catch {
    return {};
  }
}

const LEGACY_INDUSTRY_MIGRATION_SOURCES = {
  retail_general: ['ecom'],
  beauty_cosmetics: ['cosmetics'],
  medical_clinic: ['clinic'],
  rental: ['hotel_homestay'],
  manufacturing_craft: ['workshop'],
};

export async function ensureWorkspaceAndSeed(user, industryId = 'retail_fnb', options = {}) {
  const customIndustryNameArg = String(options?.customIndustryName || '').trim();
  const rawIndArg = String(industryId || 'retail_fnb').trim() || 'retail_fnb';
  const presetInfo = resolveIndustryPreset(rawIndArg, customIndustryNameArg);
  const isCustomInd = rawIndArg.toLowerCase() === 'custom';
  // Resolve IND-XXXXXX codes before wsId derivation while keeping legacy keys (e.g. _pos_ecom) intact
  const rawInd = /^ind-\d+$/i.test(rawIndArg) ? (presetInfo?.id || rawIndArg) : rawIndArg;
  const ind = isCustomInd ? 'custom' : rawInd;
  const ecomWsId = getWorkspaceId(user.uid, 'ecom');
  const preferredWsId = String(options?.preferredWsId || '').trim();
  let wsId = getWorkspaceId(user.uid, ind);
  let wsRef = doc(db, 'webapp_workspaces', wsId);
  let snap = await getDoc(wsRef);

  // V.5: Preserve legacy {uid}_pos_ecom workspace unconditionally when referenced or already existing
  let lockedLegacyEcom = Boolean(
    !options?.forceNewWorkspace &&
      (wsId === ecomWsId || preferredWsId === ecomWsId) &&
      snap.exists()
  );
  if (
    !options?.forceNewWorkspace &&
    preferredWsId &&
    preferredWsId.startsWith(`${user.uid}_`) &&
    preferredWsId !== wsId
  ) {
    const prefRef = doc(db, 'webapp_workspaces', preferredWsId);
    const prefSnap = await getDoc(prefRef);
    if (prefSnap.exists() || preferredWsId === ecomWsId) {
      wsId = preferredWsId;
      wsRef = prefRef;
      snap = prefSnap;
      if (wsId === ecomWsId && snap.exists()) lockedLegacyEcom = true;
    }
  }
  if (
    !options?.forceNewWorkspace &&
    !lockedLegacyEcom &&
    (rawInd.toLowerCase() === 'ecom' || rawInd.toLowerCase() === 'retail_general') &&
    wsId !== ecomWsId
  ) {
    const ecomRef = doc(db, 'webapp_workspaces', ecomWsId);
    const ecomSnap = await getDoc(ecomRef);
    if (ecomSnap.exists()) {
      wsId = ecomWsId;
      wsRef = ecomRef;
      snap = ecomSnap;
      lockedLegacyEcom = true;
    }
  }

  // If user arrives with a new L1 ID (e.g. retail_general) or default fallback that doesn't exist yet,
  // check legacy workspaces AND any existing workspace owned by this user before creating a new empty one.
  const legacySources = LEGACY_INDUSTRY_MIGRATION_SOURCES[rawInd] || [];
  let isCurrentEmptyAutoSeed = !snap.exists();
  if (!isCurrentEmptyAutoSeed && !snap.data()?.demoCleared && !lockedLegacyEcom) {
    try {
      const ordersCheck = await getDocs(query(collection(db, 'webapp_workspaces', wsId, 'orders'), limit(1)));
      isCurrentEmptyAutoSeed = ordersCheck.empty;
    } catch {
      isCurrentEmptyAutoSeed = false;
    }
  }
  if (isCurrentEmptyAutoSeed && !lockedLegacyEcom && !options?.forceNewWorkspace) {
    let recovered = false;
    for (const legInd of legacySources) {
      const legWsId = getWorkspaceId(user.uid, legInd);
      if (legWsId === wsId) continue;
      const legRef = doc(db, 'webapp_workspaces', legWsId);
      const legSnap = await getDoc(legRef);
      if (legSnap.exists()) {
        wsId = legWsId;
        wsRef = legRef;
        snap = legSnap;
        recovered = true;
        break;
      }
    }
    // Also recover any existing real workspace owned by this user (ONLY when industry was NOT explicitly chosen via URL ?industry=)
    if (!recovered && !options?.explicitIndustry) {
      try {
        const ownedSnap = await getDocs(
          query(collection(db, 'webapp_workspaces'), where('ownerUid', '==', user.uid), limit(10))
        );
        const candidates = [];
        ownedSnap.forEach((d) => {
          if (d.id !== wsId) {
            candidates.push({ id: d.id, ref: d.ref, snap: d, data: d.data() || {} });
          }
        });
        candidates.sort((a, b) => {
          const score = (c) =>
            (c.data.demoCleared ? 4 : 0) +
            (c.data.shopName && !String(c.data.shopName).startsWith('Cửa hàng của') ? 2 : 0) +
            (isValidShopCode(c.data.shopCode) ? 1 : 0);
          return score(b) - score(a);
        });
        if (candidates.length > 0) {
          wsId = candidates[0].id;
          wsRef = candidates[0].ref;
          snap = candidates[0].snap;
        }
      } catch {
        // Non-blocking: proceed with current wsId if query fails
      }
    }
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_WS_STORAGE_KEY, wsId);
    }
  } catch {}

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

  const localFallback = readLocalWorkspaceFallback(wsId);
  const resolvedCustomIndustryName =
    customIndustryNameArg ||
    String(trialMeta?.customIndustryName || localFallback.customIndustryName || '').trim();
  const resolvedLegalEntityType = String(
    options?.legalEntityType ?? trialMeta?.legalEntityType ?? localFallback.legalEntityType ?? ''
  ).trim();
  const resolvedLegalName = String(
    options?.legalName ?? trialMeta?.legalName ?? localFallback.legalName ?? ''
  ).trim();
  const resolvedTaxCode = String(
    options?.taxCode ?? trialMeta?.taxCode ?? localFallback.taxCode ?? ''
  ).trim();
  const resolvedTertiaryThemeId = String(
    options?.tertiaryThemeId ?? localFallback.tertiaryThemeId ?? 'teal'
  ).trim() || 'teal';

  const rawTrialTypes = Array.isArray(trialMeta?.businessTypes) ? trialMeta.businessTypes : [];
  const normalizedTrialTypes = Array.from(
    new Set(
      rawTrialTypes
        .map((t) => String(t || '').trim().toLowerCase())
        .filter((t) => VALID_BUSINESS_TYPE_IDS.includes(t))
    )
  );
  const resolvedBusinessTypes =
    normalizedTrialTypes.length > 0 ? normalizedTrialTypes : getDefaultBusinessTypesForIndustry(ind);

  if (!snap.exists()) {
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
      industryId: ind,
      customIndustryName: resolvedCustomIndustryName,
      businessTypes: resolvedBusinessTypes,
      shopName: resolvedShopName,
      industryTitle: presetInfo?.name || 'Bán lẻ & F&B',
      legalEntityType: resolvedLegalEntityType,
      legalName: resolvedLegalName,
      taxCode: resolvedTaxCode,
      tertiaryThemeId: resolvedTertiaryThemeId,
      bankBin: '970422',
      accountNo: '',
      accountName: '',
      privacyLockEnabled: false,
      ...(Array.isArray(options?.shiftTemplates)
        ? { shiftTemplates: normalizeShiftTemplates(options.shiftTemplates) }
        : {}),
      ...(typeof options?.requireOpenShiftBeforePos === 'boolean'
        ? { requireOpenShiftBeforePos: options.requireOpenShiftBeforePos }
        : {}),
      ...(hasTrialMeta
        ? {
            trialSetup: {
              shopSlug: resolvedSlug || trialMeta.shopSlug || '',
              province: trialMeta.province || '',
              phone: trialMeta.phone || '',
              fullName: trialMeta.fullName || '',
              businessTypes: resolvedBusinessTypes,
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
  } else {
    const existingData = snap.data() || {};
    if (trialMeta && (trialMeta.shopSlug || trialMeta.shopName) && !existingData.trialSetup?.shopSlug) {
      await claimShopSlug(user, wsId, trialMeta.shopName || existingData.shopName || '', trialMeta.shopSlug || '');
    }
    const patch = {};
    if (!Array.isArray(existingData.businessTypes) || existingData.businessTypes.length === 0) {
      patch.industryId = existingData.industryId || existingData.industry || ind;
      patch.businessTypes = resolvedBusinessTypes;
    }
    if (resolvedCustomIndustryName && existingData.customIndustryName === undefined) {
      patch.customIndustryName = resolvedCustomIndustryName;
    }
    if (resolvedLegalEntityType && existingData.legalEntityType === undefined) {
      patch.legalEntityType = resolvedLegalEntityType;
    }
    if (resolvedLegalName && existingData.legalName === undefined) {
      patch.legalName = resolvedLegalName;
    }
    if (resolvedTaxCode && existingData.taxCode === undefined) {
      patch.taxCode = resolvedTaxCode;
    }
    if (resolvedTertiaryThemeId && existingData.tertiaryThemeId === undefined) {
      patch.tertiaryThemeId = resolvedTertiaryThemeId;
    }
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = serverTimestamp();
      await setDoc(wsRef, patch, { merge: true }).catch(() => {});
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
    bookings: new Set(['BOK-910001', 'BOK-910002', 'BOK-910003', 'BOK-910004', 'BOK-910005']),
    combos: new Set(['CMB-910001', 'CMB-910002', 'CMB-910003']),
    partners: new Set(),
    productCategories: new Set(),
    optionGroups: new Set(),
    priceBooks: new Set(),
    customerGroups: new Set(),
    cashbookCategories: new Set(),
    kitchen_tickets: new Set(),
    roster: new Set(['default']),
  };
  const allIndustryIds = Array.from(
    new Set([
      ...INDUSTRY_CATEGORIES_L1.map((c) => c.id),
      ...Object.keys(INDUSTRY_PRESETS),
    ])
  );
  allIndustryIds.forEach((indId) => {
    const ds = getDemoDataset(indId);
    (ds.products || []).forEach((x) => demoSets.products.add(x.id));
    (ds.orders || []).forEach((x) => demoSets.orders.add(x.id));
    (ds.cashbook || []).forEach((x) => demoSets.cashbook.add(x.id));
    (ds.shifts || []).forEach((x) => demoSets.shifts.add(x.id));
    (ds.stockIns || []).forEach((x) => demoSets.stock_ins.add(x.id));
    (ds.staff || []).forEach((x) => demoSets.staff.add(x.id));
    (ds.attendance || []).forEach((x) => demoSets.attendance.add(x.id));
    const extra = getExtraDemoCollections(indId);
    (extra.bookings || []).forEach((x) => demoSets.bookings.add(x.id));
    (extra.combos || []).forEach((x) => demoSets.combos.add(x.id));
    (extra.partners || []).forEach((x) => demoSets.partners.add(x.id));
    (extra.productCategories || []).forEach((x) => demoSets.productCategories.add(x.id));
    (extra.optionGroups || []).forEach((x) => demoSets.optionGroups.add(x.id));
    (extra.priceBooks || []).forEach((x) => demoSets.priceBooks.add(x.id));
    (extra.customerGroups || []).forEach((x) => demoSets.customerGroups.add(x.id));
    (extra.cashbookCategories || []).forEach((x) => demoSets.cashbookCategories.add(x.id));
  });

  const kindBySubcol = {
    products: 'product',
    orders: 'order',
    cashbook: 'cashbook',
    staff: 'staff',
    attendance: 'attendance',
    bookings: 'booking',
    combos: 'combo',
    partners: 'partner',
    stock_ins: 'stockIn',
    shifts: 'shift',
  };

  for (const [subcol, idSet] of Object.entries(demoSets)) {
    const snap = await getDocs(collection(db, 'webapp_workspaces', wsId, subcol));
    if (snap.empty) continue;
    const kind = kindBySubcol[subcol];
    const toDelete = snap.docs.filter((d) => {
      const data = d.data() || {};
      if (data.isDemo === false) return false;
      if (subcol === 'roster') return d.id === 'default';
      return isDemoRecord({ ...data, id: d.id }, kind, idSet);
    });
    for (let i = 0; i < toDelete.length; i += 400) {
      const batch = writeBatch(db);
      toDelete.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  const wsRef = doc(db, 'webapp_workspaces', wsId);
  const wsPatch = { demoCleared: true, updatedAt: serverTimestamp() };
  try {
    const wsSnap = await getDoc(wsRef);
    const existingPromos = wsSnap.exists() ? wsSnap.data()?.promotions : null;
    if (Array.isArray(existingPromos)) {
      wsPatch.promotions = existingPromos.filter((p) => !isDemoRecord(p, 'promotion'));
    }
  } catch {}
  await setDoc(wsRef, wsPatch, { merge: true });
}

export function getLocalTodayKey(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const day = String(safe.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function trackSignInTelemetry(user) {
  if (!user?.uid) return;
  const telRef = doc(db, 'webapp_telemetry', `${user.uid}_${APP_ID}`);
  const localTodayKey = getLocalTodayKey();
  const rawEmail = String(user.email || '').trim().slice(0, 150);
  const emailLower = rawEmail.toLowerCase();
  const displayName = String(user.displayName || '').trim().slice(0, 100);
  const isVerifiedRealEmail = Boolean(
    user.emailVerified === true &&
      emailLower &&
      emailLower.includes('@') &&
      !/@phone\.filedilam\.vn$/i.test(emailLower)
  );

  let existingMeta = {};
  let hasFirstSeenAt = false;
  try {
    const existing = await getDoc(telRef);
    if (existing.exists()) {
      const existingData = existing.data() || {};
      existingMeta = existingData.meta && typeof existingData.meta === 'object' ? existingData.meta : {};
      hasFirstSeenAt = Boolean(existingData.firstSeenAt);
    }
  } catch {}

  const nextDailyCount =
    existingMeta.dailySessionsDate === localTodayKey
      ? Math.max(1, (Number(existingMeta.dailySessionsCount) || 0) + 1)
      : 1;

  const meta = {
    lastActiveDate: localTodayKey,
    firstSeenDate: existingMeta.firstSeenDate || localTodayKey,
    dailySessionsDate: localTodayKey,
    dailySessionsCount: nextDailyCount,
  };
  if (rawEmail) meta.email = rawEmail;
  if (displayName) meta.displayName = displayName;
  if (isVerifiedRealEmail) {
    meta.linkedEmail = emailLower;
    meta.linkedEmailVerified = true;
    meta.linkedEmailVerifiedFor = emailLower;
  }

  const payload = {
    uid: user.uid,
    appId: APP_ID,
    event: 'sign_in',
    platform: 'web',
    version: CORE_VERSION.replace(/^v/i, ''),
    sessionsCount: increment(1),
    lastSeenAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    meta,
  };
  if (!hasFirstSeenAt) {
    payload.firstSeenAt = serverTimestamp();
  }

  await setDoc(telRef, payload, { merge: true });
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
      meta: { lastActiveDate: getLocalTodayKey() },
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
      meta: { lastActiveDate: getLocalTodayKey(), quotaHit: true },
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

const WEEKLY_FB_VALID_STATUSES = new Set(['submitted', 'skipped', 'dismissed']);

export function getWeeklyFeedbackLocalKey(uid, weekKey) {
  const cleanUid = String(uid || '').trim();
  const cleanWeek = String(weekKey || '').trim();
  if (!cleanUid || !cleanWeek) return '';
  return `fdl_weekly_fb_done_${cleanUid}_${cleanWeek}`;
}

function getLegacyWeeklyFeedbackLocalKey(uid, weekKey) {
  const cleanUid = String(uid || '').trim();
  const cleanWeek = String(weekKey || '').trim();
  if (!cleanUid || !cleanWeek) return '';
  return `fdl_weekly_fb_${cleanWeek}_${cleanUid}`;
}

export function readWeeklyFeedbackLocalStatus(uid, weekKey) {
  try {
    if (typeof localStorage === 'undefined') return '';
    const primaryKey = getWeeklyFeedbackLocalKey(uid, weekKey);
    const legacyKey = getLegacyWeeklyFeedbackLocalKey(uid, weekKey);
    const raw = String(
      (primaryKey ? localStorage.getItem(primaryKey) : '') ||
        (legacyKey ? localStorage.getItem(legacyKey) : '') ||
        ''
    ).trim();
    if (!raw) return '';
    if (raw === '1' || raw === 'true') return 'submitted';
    return WEEKLY_FB_VALID_STATUSES.has(raw) ? raw : 'submitted';
  } catch {
    return '';
  }
}

export function writeWeeklyFeedbackLocalStatus(uid, weekKey, status = 'submitted') {
  try {
    if (typeof localStorage === 'undefined') return false;
    const primaryKey = getWeeklyFeedbackLocalKey(uid, weekKey);
    const legacyKey = getLegacyWeeklyFeedbackLocalKey(uid, weekKey);
    if (!primaryKey) return false;
    const normStatus = WEEKLY_FB_VALID_STATUSES.has(String(status || '').trim())
      ? String(status).trim()
      : 'submitted';
    localStorage.setItem(primaryKey, normStatus);
    if (legacyKey) {
      localStorage.setItem(legacyKey, normStatus);
    }
    return true;
  } catch {
    return false;
  }
}

export async function submitWeeklyFeedback(user, payload = {}) {
  const weekInfo = resolveWeekIsoInfo();
  const weekKey = String(payload?.weekKey || weekInfo.weekKey).trim().slice(0, 16);
  const weekLabel = String(payload?.weekLabel || weekInfo.weekLabel).trim().slice(0, 24);
  const dismissed = Boolean(payload?.dismissed);
  const weeklyStatus =
    payload?.status === 'dismissed'
      ? 'dismissed'
      : dismissed
      ? 'skipped'
      : 'submitted';

  // Persist local durable marker FIRST so offline / feedback write failures cannot re-open modal this week
  const localSaved = writeWeeklyFeedbackLocalStatus(user?.uid || 'guest', weekKey, weeklyStatus);

  const sentiment = dismissed
    ? 'skipped'
    : payload?.sentiment === 'unsatisfied'
    ? 'unsatisfied'
    : 'satisfied';
  const reasons = dismissed
    ? []
    : (Array.isArray(payload?.reasons) ? payload.reasons : [])
        .map((r) => String(r || '').trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 15);
  const rawNote = String(payload?.note ?? payload?.message ?? '').trim();
  const sentimentText =
    sentiment === 'skipped'
      ? 'Bỏ qua tuần này'
      : sentiment === 'unsatisfied'
      ? 'Không hài lòng'
      : 'Hài lòng';
  const synthesizedMsg = rawNote
    ? rawNote
    : reasons.length > 0
    ? `${sentimentText}: ${reasons.join(', ')}`
    : `${sentimentText} (Tuần ${weekLabel})`;
  const message = synthesizedMsg.slice(0, 2000);
  const roleMode = ['owner', 'manager', 'staff', 'guest'].includes(payload?.roleMode)
    ? payload.roleMode
    : 'owner';
  const wsId = String(payload?.wsId || '').trim().slice(0, 128);
  const shopName = String(payload?.shopName || '').trim().slice(0, 200);
  const shopCode = String(payload?.shopCode || '').trim().slice(0, 20);
  const memberCode = String(payload?.memberCode || '').trim().slice(0, 32);
  const page = String(payload?.page || payload?.industryId || 'pos').trim().slice(0, 150);
  const category = String(
    payload?.category || (dismissed ? 'Đánh giá tuần (Bỏ qua)' : 'Đánh giá tuần')
  )
    .trim()
    .slice(0, 50);

  if (!user?.uid) {
    try {
      if (typeof localStorage !== 'undefined') {
        const prev = JSON.parse(localStorage.getItem('fdl_guest_weekly_feedback') || '[]');
        prev.unshift({
          feedbackType: 'weekly',
          weekKey,
          weekLabel,
          sentiment,
          reasons,
          dismissed,
          roleMode,
          wsId,
          shopName,
          shopCode,
          memberCode,
          message,
          createdAt: new Date().toISOString(),
        });
        localStorage.setItem('fdl_guest_weekly_feedback', JSON.stringify(prev.slice(0, 20)));
      }
    } catch {}
    return { ok: true, id: 'guest', dismissed, localSaved };
  }

  const fbId = `${Date.now()}_${user.uid.slice(0, 6)}`;
  const docData = {
    uid: user.uid,
    appId: APP_ID,
    feedbackType: 'weekly',
    weekKey,
    weekLabel,
    sentiment,
    reasons,
    dismissed,
    roleMode,
    wsId,
    shopName,
    shopCode,
    memberCode,
    email: String(payload?.email || user.email || '').trim().slice(0, 150),
    category,
    page,
    message,
    status: 'new',
    createdAt: serverTimestamp(),
  };

  if (payload?.rating !== null && payload?.rating !== undefined && payload?.rating !== '') {
    const parsedRating = Number(payload.rating);
    if (Number.isInteger(parsedRating) && parsedRating >= 1 && parsedRating <= 5) {
      docData.rating = parsedRating;
    }
  }

  let feedbackErr = null;
  try {
    await setDoc(doc(db, 'webapp_feedback', fbId), docData);
  } catch (err) {
    feedbackErr = err;
  }

  let telemetrySaved = false;
  try {
    await setDoc(
      doc(db, 'webapp_telemetry', `${user.uid}_${APP_ID}`),
      {
        uid: user.uid,
        appId: APP_ID,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        meta: {
          weeklyFeedbackDoneWeek: weekKey,
          weeklyFeedbackStatus: weeklyStatus,
        },
      },
      { merge: true }
    );
    telemetrySaved = true;
  } catch {
    // Non-blocking telemetry persistence
  }

  if (wsId && payload?.roleMode === 'owner') {
    try {
      await setDoc(
        doc(db, 'webapp_workspaces', wsId),
        {
          weeklyFeedbackDoneWeeks: { [weekKey]: weeklyStatus },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // Non-blocking workspace persistence
    }
  }

  if (feedbackErr && !dismissed) {
    throw feedbackErr;
  }

  if (!dismissed) {
    try {
      const token = await user.getIdToken();
      await fetch('/api/webapp/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message,
          feedbackType: 'weekly',
          weekKey,
          weekLabel,
          sentiment,
          reasons,
          roleMode,
          wsId,
          shopName,
          shopCode,
          memberCode,
          industryId: page,
          appId: APP_ID,
        }),
      });
    } catch {
      // Non-blocking on local dev server without /api rewrite
    }
  }

  return { ok: true, id: fbId, dismissed, localSaved, telemetrySaved };
}

export async function fetchUserTelemetryFlags(uid, weekKey = '') {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return { weeklyFeedbackDoneWeek: '', spotlightTourSeen: false };
  const targetWeekKey = String(weekKey || resolveWeekIsoInfo().weekKey).trim();
  const localStatus = readWeeklyFeedbackLocalStatus(cleanUid, targetWeekKey);
  try {
    const snap = await getDoc(doc(db, 'webapp_telemetry', `${cleanUid}_${APP_ID}`));
    if (!snap.exists()) {
      return {
        weeklyFeedbackDoneWeek: localStatus ? targetWeekKey : '',
        spotlightTourSeen: false,
      };
    }
    const meta = snap.data()?.meta || {};
    const firestoreDoneWeek = String(meta.weeklyFeedbackDoneWeek || '').trim();
    if (firestoreDoneWeek) {
      writeWeeklyFeedbackLocalStatus(
        cleanUid,
        firestoreDoneWeek,
        meta.weeklyFeedbackStatus || 'submitted'
      );
    }
    return {
      weeklyFeedbackDoneWeek: firestoreDoneWeek || (localStatus ? targetWeekKey : ''),
      spotlightTourSeen: Boolean(meta.spotlightTourSeen),
    };
  } catch {
    return {
      weeklyFeedbackDoneWeek: localStatus ? targetWeekKey : '',
      spotlightTourSeen: false,
    };
  }
}

export async function fetchWeeklyFeedbackTelemetryDoneWeek(uid) {
  const flags = await fetchUserTelemetryFlags(uid);
  return flags.weeklyFeedbackDoneWeek;
}

export async function markSpotlightTourSeenTelemetry(uid) {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return false;
  try {
    await setDoc(
      doc(db, 'webapp_telemetry', `${cleanUid}_${APP_ID}`),
      {
        uid: cleanUid,
        appId: APP_ID,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        meta: {
          spotlightTourSeen: true,
        },
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function submitSupportRequest({ phone, name = '', note = '', source = 'login_page' } = {}) {
  let cleanPhone = String(phone || '').replace(/[\s.\-()]/g, '').trim();
  if (cleanPhone.startsWith('+84')) {
    cleanPhone = `0${cleanPhone.slice(3)}`;
  } else if (cleanPhone.startsWith('84') && cleanPhone.length >= 10) {
    cleanPhone = `0${cleanPhone.slice(2)}`;
  }
  if (!/^0\d{8,10}$/.test(cleanPhone)) {
    throw new Error('Số điện thoại chưa đúng định dạng (VD: 0938134576).');
  }

  const resp = await fetch('/api/webapp/support-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: cleanPhone,
      name: String(name || '').trim().slice(0, 100),
      note: String(note || '').trim().slice(0, 500),
      source: String(source || 'login_page').trim().slice(0, 40),
    }),
  });

  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!data) {
    throw new Error(
      'Máy chủ chưa phản hồi API hỗ trợ. Vui lòng nhắn trực tiếp Zalo 0938.134.576 để được hỗ trợ ngay.'
    );
  }
  if (!resp.ok || data.ok === false) {
    const rawMsg = data.message || data.error || `HTTP_${resp.status}`;
    const friendlyMsg = isCleanVietnameseMessage(data.message)
      ? String(data.message).trim()
      : translateAppError({ message: rawMsg, status: resp.status, code: data.error || '' });
    const err = new Error(friendlyMsg);
    err.status = resp.status;
    err.code = data.error || '';
    err.rawMessage = rawMsg;
    throw err;
  }
  return data;
}

export function formatDailyOrderCode(date = new Date(), seq = 1, prefix = 'POS') {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date(date || Date.now());
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const yy = String(safeDate.getFullYear()).slice(-2);
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0');
  const dd = String(safeDate.getDate()).padStart(2, '0');
  const safeSeq = Math.max(1, Math.floor(Number(seq) || 1));
  const cleanPrefix = String(prefix || 'POS').trim().toUpperCase() || 'POS';
  return `${cleanPrefix}-${yy}${mm}${dd}${String(safeSeq).padStart(3, '0')}`;
}

export function getNextDailyOrderCode(orders = [], date = new Date(), prefix = 'POS') {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date(date || Date.now());
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const yy = String(safeDate.getFullYear()).slice(-2);
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0');
  const dd = String(safeDate.getDate()).padStart(2, '0');
  const dateStamp = `${yy}${mm}${dd}`;
  const cleanPrefix = String(prefix || 'POS').trim().toUpperCase() || 'POS';
  const pattern = new RegExp(`^${cleanPrefix}-${dateStamp}(\\d+)$`, 'i');
  let maxSeq = 0;
  for (const ord of Array.isArray(orders) ? orders : []) {
    const oid = String(ord?.id || '').trim().toUpperCase();
    const m = oid.match(pattern);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return formatDailyOrderCode(safeDate, maxSeq + 1, cleanPrefix);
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
  terminalId = '',
  branchCode = '',
  serviceMode = '',
  pagerNumber = '',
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
  shippingProvince = '',
  shippingWard = '',
  shippingAddressDetail = '',
  shippingStatus = '',
  expectedCodDate = '',
  platformFee = 0,
  bookingId = '',
  depositApplied = 0,
  pointsEarned = 0,
  pointsRedeemed = 0,
  pointsDiscountAmount = 0,
  customerGroupId = '',
  customerGroupDiscount = 0,
  weightGram = 0,
  ticketStatus = '',
  returnDate = '',
  returnTime = '',
  conditionNotes = '',
  contractMilestones = [],
  progressStage = '',
  sampleImageUrl = '',
  giftCardNote = '',
  preferredOrderId = '',
  autoQrRef = '',
  vietqrStatus = '',
  utilityMeterReading = null,
  vehiclePlate = '',
  vehicleModel = '',
  vehicleOdoKm = 0,
  laundryWeightKg = 0,
  onResult = null,
}) {
  const monthKey = getMonthKey();
  const usageId = `${user.uid}_${APP_ID}_${monthKey}`;
  const usageRef = doc(db, 'webapp_usage', usageId);
  const isDeliveryMode = orderMode === 'delivery';
  const prefix = isDeliveryMode || channel || carrier || trackingCode ? (isDeliveryMode ? 'POS' : 'DH') : 'POS';
  const cleanPreferredId = String(preferredOrderId || '').trim().toUpperCase();
  const fallbackOrderId = `${prefix}-${Date.now().toString().slice(-6)}`;
  const candidateOrderId = /^(POS|DH)-(\d{6}|\d{9,})$/.test(cleanPreferredId)
    ? cleanPreferredId
    : fallbackOrderId;
  let orderId = candidateOrderId;
  const cleanTerminalId = String(terminalId || '').trim().toUpperCase().slice(0, 16);
  const cleanBranchCode = String(branchCode || '').trim().slice(0, 32);
  const cleanServiceMode = ['dine_in', 'takeaway', 'delivery'].includes(String(serviceMode || '').trim())
    ? String(serviceMode).trim()
    : '';
  const cleanPagerNumber = String(pagerNumber || '').trim().slice(0, 16);
  const cleanAutoQrRef = String(autoQrRef || '').trim().slice(0, 128);
  const cleanVietqrStatus = String(vietqrStatus || '').trim().slice(0, 32);
  const now = new Date();
  const todayIso = getTodayKey(now);
  const todayVn = todayIso.split('-').reverse().join('/');
  const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const cleanPhone = String(customerPhone || '').trim().slice(0, 30);
  const rawPhoneDigits = cleanPhone.replace(/\D/g, '');
  const normalizedPhoneDigits =
    rawPhoneDigits.startsWith('84') && rawPhoneDigits.length >= 10
      ? `0${rawPhoneDigits.slice(2)}`
      : rawPhoneDigits;
  const storedCustomerPhone = (normalizedPhoneDigits || cleanPhone).slice(0, 30);
  const phoneCandidates = Array.from(
    new Set(
      [
        cleanPhone,
        rawPhoneDigits,
        normalizedPhoneDigits,
        ...(normalizedPhoneDigits.startsWith('0') && normalizedPhoneDigits.length >= 9
          ? [`84${normalizedPhoneDigits.slice(1)}`, `+84${normalizedPhoneDigits.slice(1)}`]
          : []),
      ].filter(Boolean)
    )
  ).slice(0, 10);
  let preResolvedCustomerId = String(customerId || '').trim();

  if (!preResolvedCustomerId && cleanPhone) {
    try {
      const partnersCol = collection(db, 'webapp_workspaces', wsId, 'partners');
      for (const candidatePhone of phoneCandidates) {
        const phoneSnap = await getDocs(
          query(partnersCol, where('phone', '==', candidatePhone), limit(5))
        );
        const matchDoc = phoneSnap?.docs?.find((d) => (d.data() || {}).kind !== 'supplier');
        if (matchDoc) {
          preResolvedCustomerId = matchDoc.id;
          break;
        }
      }
    } catch {
      // Non-blocking: auto-create CUS- inside transaction if lookup fails
    }
  }

  let txOutcome = {
    orderId,
    customerId: preResolvedCustomerId,
    loyaltyBalanceAfter: 0,
    sessionPackageSummary: [],
  };

  try {
    await withActionTimeout(
      runTransaction(db, async (tx) => {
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
    if (preResolvedCustomerId) {
      partnerRef = doc(db, 'webapp_workspaces', wsId, 'partners', preResolvedCustomerId);
      partnerSnap = await tx.get(partnerRef);
    }

    let bookingRef = null;
    let bookingSnap = null;
    if (bookingId) {
      bookingRef = doc(db, 'webapp_workspaces', wsId, 'bookings', bookingId);
      bookingSnap = await tx.get(bookingRef);
    }

    const candidateOrderRef = doc(db, 'webapp_workspaces', wsId, 'orders', candidateOrderId);
    const candidateOrderSnap = await tx.get(candidateOrderRef);
    if (candidateOrderSnap.exists()) {
      let resolvedCollisionId = '';
      const dailyMatch = candidateOrderId.match(/^(POS|DH)-(\d{6})(\d{3,})$/);
      if (dailyMatch) {
        const [, dailyPrefix, dailyYmd, dailySeqStr] = dailyMatch;
        const baseSeq = Number.parseInt(dailySeqStr, 10) || 1;
        const padWidth = Math.max(3, dailySeqStr.length);
        for (let step = 1; step <= 8; step += 1) {
          const probeId = `${dailyPrefix}-${dailyYmd}${String(baseSeq + step).padStart(padWidth, '0')}`;
          const probeRef = doc(db, 'webapp_workspaces', wsId, 'orders', probeId);
          const probeSnap = await tx.get(probeRef);
          if (!probeSnap.exists()) {
            resolvedCollisionId = probeId;
            break;
          }
        }
      }
      if (!resolvedCollisionId) {
        let freshSeq = (Date.now() + 1) % 1000000;
        let freshId = `${prefix}-${String(freshSeq).padStart(6, '0')}`;
        if (freshId === candidateOrderId) {
          freshId = `${prefix}-${String((freshSeq + 7) % 1000000).padStart(6, '0')}`;
        }
        resolvedCollisionId = freshId;
      }
      orderId = resolvedCollisionId;
    } else {
      orderId = candidateOrderId;
    }
    const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', orderId);

    const existingPartnerData = partnerSnap?.exists() ? partnerSnap.data() || {} : null;
    const existingPackages = Array.isArray(existingPartnerData?.sessionPackages)
      ? existingPartnerData.sessionPackages
      : [];
    const { nextPackages, events: sessionPackageSummary } = applySessionCheckoutToPackages(
      existingPackages,
      {
        cartItems,
        orderId,
        productsMap: productDocsMap,
        todayIso,
        strictRedeem: true,
      }
    );
    const hasGrantedPackage = sessionPackageSummary.some((ev) => ev.action === 'grant');
    let resolvedCustomerId = preResolvedCustomerId;
    let createdPartnerRef = null;
    if (!resolvedCustomerId && (cleanPhone || hasGrantedPackage)) {
      resolvedCustomerId = `CUS-${Date.now().toString().slice(-6)}`;
      createdPartnerRef = doc(db, 'webapp_workspaces', wsId, 'partners', resolvedCustomerId);
    }

    const cleanPointsEarned = Math.max(0, Number(pointsEarned) || 0);
    const cleanPointsRedeemed = Math.max(0, Number(pointsRedeemed) || 0);
    const cleanPointsDiscountAmount = Math.max(0, Number(pointsDiscountAmount) || 0);
    const currentPoints = partnerSnap?.exists()
      ? Math.max(0, Number(existingPartnerData?.loyaltyPoints) || 0)
      : 0;
    const loyaltyBalanceAfter = Math.max(0, currentPoints - cleanPointsRedeemed + cleanPointsEarned);

    const deductions = computeStockDeductions(cartItems, productDocsMap);
    const workingLots = {};
    const workingVariants = {};
    const workingSerials = {};
    const lotsTouched = new Set();
    const variantsTouched = new Set();
    const serialsTouched = new Set();
    const itemLotAllocations = cartItems.map(() => []);
    const itemSerialAllocations = cartItems.map(() => ({
      selectedSerials: [],
      warrantyMonths: 0,
      warrantyExpiresAt: '',
    }));
    const cleanTicketStatus = ['received', 'processing', 'ready', 'returned'].includes(
      String(ticketStatus || '').trim()
    )
      ? String(ticketStatus).trim()
      : '';
    const serialTargetStatus =
      cleanTicketStatus && cleanTicketStatus !== 'returned' ? 'rented' : 'sold';
    const resolvedCustomerDisplay = customerName || existingPartnerData?.name || '';

    cartItems.forEach((it, idx) => {
      if (!it || it.isSessionRedeem) return;
      const targetId = it.id;
      const pData = targetId ? productDocsMap[targetId] : null;
      if (!pData) return;
      const itemQty = Math.max(0, Number(it.qty) || 0);
      if (itemQty <= 0) return;

      const useRecipeOnSale =
        Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';

      if (it.variantId || it.variantName) {
        const curVariants = workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
        if (hasTrackedVariantStocks(curVariants)) {
          workingVariants[targetId] = deductVariantStock(curVariants, it.variantId || it.variantName, itemQty);
          variantsTouched.add(targetId);
        }
      }
      if (
        (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0)) &&
        (pData.trackExpiry || (Array.isArray(pData.lots) && pData.lots.length > 0))
      ) {
        const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
        if (curLots.length > 0) {
          const { nextLots, lotAllocations } = deductLotsFefo(curLots, itemQty);
          workingLots[targetId] = nextLots;
          lotsTouched.add(targetId);
          itemLotAllocations[idx] = lotAllocations;
        }
      }
      const reqSerials = parseSerialBatchInput(it.selectedSerialIds || it.selectedSerials || []);
      if (reqSerials.length > 0) {
        const curSerials = workingSerials[targetId] ?? (Array.isArray(pData.serials) ? pData.serials : []);
        const itemWMonths = Math.max(
          0,
          Math.floor(Number(it.warrantyMonths ?? pData.warrantyMonths ?? 0) || 0)
        );
        const { nextSerials, allocatedSerials, warrantyExpiresAt } = allocateSerials(
          curSerials,
          reqSerials,
          {
            status: serialTargetStatus,
            orderId,
            soldAtIso: todayIso,
            warrantyMonths: itemWMonths,
            customerPhone: storedCustomerPhone,
            customerName: resolvedCustomerDisplay,
            strict: true,
          }
        );
        workingSerials[targetId] = nextSerials;
        serialsTouched.add(targetId);
        itemSerialAllocations[idx] = {
          selectedSerials: allocatedSerials.map((s) => s.code),
          warrantyMonths:
            allocatedSerials[0]?.warrantyMonths ?? itemWMonths,
          warrantyExpiresAt: warrantyExpiresAt || computeWarrantyExpiresIso(todayIso, itemWMonths),
        };
      }
    });

    const updatedProductIds = new Set();
    for (const [targetId, deductQty] of Object.entries(deductions)) {
      const entry = snapMap.get(targetId);
      if (entry?.pSnap?.exists()) {
        const pData = entry.pSnap.data() || {};
        const curStock = Number(pData.stock || 0);
        if (!lotsTouched.has(targetId) && (pData.trackExpiry || (Array.isArray(pData.lots) && pData.lots.length > 0)) && deductQty > 0) {
          const { nextLots } = deductLotsFefo(pData.lots || [], deductQty);
          workingLots[targetId] = nextLots;
          lotsTouched.add(targetId);
        }
        const nextVariants = variantsTouched.has(targetId) ? workingVariants[targetId] : pData.variants;
        const branchSalePatch = applyBranchSaleToProduct(pData, {
          branchId: branchId || '',
          qty: deductQty,
        });
        const nextStock =
          variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
            ? sumVariantStocks(nextVariants)
            : branchSalePatch
            ? branchSalePatch.stock
            : Math.max(0, Math.round((curStock - deductQty) * 10000) / 10000);
        const productUpdate = {
          stock: nextStock,
          ...(branchSalePatch ? { branchStocks: branchSalePatch.branchStocks } : {}),
          updatedAt: serverTimestamp(),
        };
        if (variantsTouched.has(targetId)) productUpdate.variants = nextVariants;
        if (lotsTouched.has(targetId)) productUpdate.lots = workingLots[targetId];
        if (serialsTouched.has(targetId)) productUpdate.serials = workingSerials[targetId];
        tx.update(entry.pRef, productUpdate);
        updatedProductIds.add(targetId);
      }
    }
    for (const targetId of serialsTouched) {
      if (updatedProductIds.has(targetId)) continue;
      const entry = snapMap.get(targetId);
      if (entry?.pSnap?.exists()) {
        tx.update(entry.pRef, {
          serials: workingSerials[targetId],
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
    const appliedDeposit = Math.max(0, Math.min(Number(totals.total) || 0, Number(depositApplied) || 0));
    const netAfterDeposit = Math.max(0, (Number(totals.total) || 0) - appliedDeposit);
    const cleanMilestones = normalizeContractMilestones(contractMilestones);
    const hasContractMilestones = cleanMilestones.length > 0;
    const paidFromMilestones = hasContractMilestones
      ? cleanMilestones
          .filter((m) => m.status === 'paid')
          .reduce((s, m) => s + (Number(m.amount) || 0), 0)
      : 0;
    const resolvedDebtAmount = hasContractMilestones
      ? Math.max(0, (Number(totals.total) || 0) - Math.min(Number(totals.total) || 0, paidFromMilestones + appliedDeposit))
      : paymentMethod === 'debt'
      ? Math.max(0, Number(debtAmount) > 0 ? Math.min(netAfterDeposit, Number(debtAmount)) : netAfterDeposit)
      : Math.max(0, Number(debtAmount) || 0);
    const paidPortion = hasContractMilestones
      ? Math.max(0, Math.min(netAfterDeposit, paidFromMilestones))
      : paymentMethod === 'debt'
      ? Math.max(0, netAfterDeposit - resolvedDebtAmount)
      : paymentMethod === 'cod'
      ? Math.max(0, netAfterDeposit - resolvedCodAmount)
      : netAfterDeposit;

    const cleanShippingProvince = String(shippingProvince || '').trim();
    const cleanShippingWard = String(shippingWard || '').trim();
    const cleanShippingDetail = String(shippingAddressDetail || '').trim();
    const resolvedShippingAddress =
      String(shippingAddress || '').trim() ||
      [cleanShippingDetail, cleanShippingWard, cleanShippingProvince].filter(Boolean).join(', ');
    const cleanReturnDate = String(returnDate || '').trim().slice(0, 20);
    const cleanReturnTime = String(returnTime || '').trim().slice(0, 10);
    const cleanConditionNotes = String(conditionNotes || '').trim().slice(0, 500);
    const cleanOrderSampleImage = sanitizeSampleImageUrl(sampleImageUrl);
    const cleanOrderGiftNote = String(giftCardNote || '').trim().slice(0, 1000);
    const cleanProgressStage = String(progressStage || '').trim().slice(0, 64);

    const orderItemsPayload = cartItems.map((it, idx) => {
      const allocs = itemLotAllocations[idx];
      const serialAlloc = itemSerialAllocations[idx];
      const cleanItemImg = sanitizeSampleImageUrl(it.sampleImageUrl || '');
      const cleanItemGiftNote = String(it.giftCardNote || '').trim().slice(0, 500);
      return {
        id: it.id,
        productId: it.id,
        name: it.name,
        price: it.price,
        qty: it.qty,
        note: it.note || '',
        itemDiscount: Number(it.itemDiscount) || 0,
        ...(it.weightGram !== undefined ? { weightGram: Math.max(0, Number(it.weightGram) || 0) } : {}),
        ...(it.variantId ? { variantId: String(it.variantId) } : {}),
        ...(it.variantName ? { variantName: String(it.variantName) } : {}),
        ...(it.size ? { size: String(it.size) } : {}),
        ...(it.color ? { color: String(it.color) } : {}),
        ...(Array.isArray(allocs) && allocs.length > 0 ? { lotAllocations: allocs } : {}),
        ...(serialAlloc?.selectedSerials?.length > 0
          ? {
              selectedSerials: serialAlloc.selectedSerials,
              warrantyMonths: serialAlloc.warrantyMonths,
              ...(serialAlloc.warrantyExpiresAt
                ? { warrantyExpiresAt: serialAlloc.warrantyExpiresAt }
                : {}),
            }
          : {}),
        ...(cleanItemImg ? { sampleImageUrl: cleanItemImg } : {}),
        ...(cleanItemGiftNote ? { giftCardNote: cleanItemGiftNote } : {}),
        ...(Number(it.laundryWeightKg) > 0 ? { laundryWeightKg: Math.round(Number(it.laundryWeightKg) * 100) / 100 } : {}),
        ...(Number(it.goldWeightChi) > 0 ? { goldWeightChi: Math.round(Number(it.goldWeightChi) * 1000) / 1000 } : {}),
        ...(it.goldPurity ? { goldPurity: String(it.goldPurity).trim().slice(0, 16) } : {}),
        ...(Number(it.craftFee) > 0 ? { craftFee: Math.round(Number(it.craftFee) || 0) } : {}),
        ...(it.isSessionRedeem ? { isSessionRedeem: true } : {}),
        ...(it.sessionPackageId ? { sessionPackageId: String(it.sessionPackageId) } : {}),
      };
    });

    const cleanUtilityReading =
      utilityMeterReading && typeof utilityMeterReading === 'object' && utilityMeterReading.valid !== false
        ? (() => {
            const c = computeUtilityMeterReading({ ...utilityMeterReading, monthKey: utilityMeterReading.monthKey || monthKey });
            return c.valid && (c.totalAmount > 0 || c.electricUsage > 0 || c.waterUsage > 0 || c.electricEnd > 0 || c.waterEnd > 0)
              ? {
                  id: utilityMeterReading.id || `UTR-${Date.now().toString().slice(-6)}`,
                  orderId,
                  dateStr: todayVn,
                  monthKey: c.monthKey,
                  electricStart: c.electricStart,
                  electricEnd: c.electricEnd,
                  electricUsage: c.electricUsage,
                  electricRate: c.electricRate,
                  electricAmount: c.electricAmount,
                  waterStart: c.waterStart,
                  waterEnd: c.waterEnd,
                  waterUsage: c.waterUsage,
                  waterRate: c.waterRate,
                  waterAmount: c.waterAmount,
                  totalAmount: c.totalAmount,
                }
              : null;
          })()
        : null;
    const cleanVehiclePlate = String(vehiclePlate || '').trim().toUpperCase().slice(0, 24);
    const cleanVehicleModel = String(vehicleModel || '').trim().slice(0, 100);
    const cleanVehicleOdoKm = Math.max(0, Math.round(Number(vehicleOdoKm) || 0));
    const cleanLaundryWeightKg = Math.max(0, Math.round((Number(laundryWeightKg) || 0) * 100) / 100);

    const orderPayload = {
      id: orderId,
      isDemo: false,
      orderMode: orderMode || (isDeliveryMode ? 'delivery' : 'standard'),
      items: orderItemsPayload,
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
      depositApplied: appliedDeposit,
      bookingId: bookingId || '',
      pointsEarned: cleanPointsEarned,
      pointsRedeemed: cleanPointsRedeemed,
      pointsDiscountAmount: cleanPointsDiscountAmount,
      loyaltyBalanceAfter,
      customerGroupId: customerGroupId || '',
      customerGroupDiscount: Math.max(0, Number(customerGroupDiscount) || 0),
      splitCashAmount: Number(splitCashAmount) || 0,
      splitQrAmount: Number(splitQrAmount) || 0,
      channel: channel || '',
      carrier: carrier || '',
      trackingCode: trackingCode || '',
      platformOrderId: platformOrderId || '',
      shippingProvince: cleanShippingProvince,
      shippingWard: cleanShippingWard,
      shippingAddressDetail: cleanShippingDetail,
      shippingAddress: resolvedShippingAddress,
      shippingStatus: normalizedShippingStatus,
      expectedCodDate: expectedCodDate || '',
      weightGram: Math.max(0, Number(weightGram) || 0),
      codStatus,
      stockRestored: false,
      note: orderNote || '',
      customerId: resolvedCustomerId,
      customerName: customerName || existingPartnerData?.name || '',
      customerPhone: cleanPhone || existingPartnerData?.phone || '',
      ...(sessionPackageSummary.length > 0 ? { sessionPackageSummary } : {}),
      ...(cleanTicketStatus ? { ticketStatus: cleanTicketStatus } : {}),
      ...(cleanReturnDate ? { returnDate: cleanReturnDate } : {}),
      ...(cleanReturnTime ? { returnTime: cleanReturnTime } : {}),
      ...(cleanConditionNotes ? { conditionNotes: cleanConditionNotes } : {}),
      ...(hasContractMilestones ? { contractMilestones: cleanMilestones } : {}),
      ...(cleanProgressStage ? { progressStage: cleanProgressStage } : {}),
      ...(cleanOrderSampleImage ? { sampleImageUrl: cleanOrderSampleImage } : {}),
      ...(cleanOrderGiftNote ? { giftCardNote: cleanOrderGiftNote } : {}),
      ...(cleanAutoQrRef ? { qrBankRef: cleanAutoQrRef } : {}),
      ...(cleanVietqrStatus ? { vietqrStatus: cleanVietqrStatus } : {}),
      ...(cleanUtilityReading ? { utilityMeterReading: cleanUtilityReading } : {}),
      ...(cleanVehiclePlate ? { vehiclePlate: cleanVehiclePlate } : {}),
      ...(cleanVehicleModel ? { vehicleModel: cleanVehicleModel } : {}),
      ...(cleanVehicleOdoKm > 0 ? { vehicleOdoKm: cleanVehicleOdoKm } : {}),
      ...(cleanLaundryWeightKg > 0 ? { laundryWeightKg: cleanLaundryWeightKg } : {}),
      shiftId: shiftId || '',
      branchId: branchId || '',
      ...(cleanTerminalId ? { terminalId: cleanTerminalId } : {}),
      ...(cleanBranchCode ? { branchCode: cleanBranchCode } : {}),
      ...(cleanServiceMode ? { serviceMode: cleanServiceMode } : {}),
      ...(cleanPagerNumber ? { pagerNumber: cleanPagerNumber } : {}),
      cashierId: cashierId || user.uid || '',
      cashierName: cashierName || user.displayName || '',
      date: todayIso,
      dateStr: todayVn,
      timeStr: timeHm,
      createdAt: serverTimestamp(),
    };

    validateOrderPayloadSize(orderPayload);
    tx.set(orderRef, orderPayload);

    if (resolvedDebtAmount > 0) {
      const debtId = `DEB-${Date.now().toString().slice(-6)}`;
      const debtRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', debtId);
      tx.set(debtRef, {
        id: debtId,
        isDemo: false,
        type: 'debt',
        debtType: 'customer',
        title: `Ghi nợ đơn ${orderId}`,
        partnerId: resolvedCustomerId,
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
        isDemo: false,
        type: 'in',
        source: 'pos_order',
        includeInPnl: false,
        category: 'Bán hàng',
        categoryId: 'CAT-BAN-HANG',
        accountId: paymentMethod === 'vietqr' || paymentMethod === 'qr' || paymentMethod === 'card' ? 'bank' : 'cash',
        accountLabel: pmAccountLabel,
        title: `Thu tiền đơn ${orderId}`,
        partnerType: 'customer',
        partnerId: resolvedCustomerId,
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
      const prevUtilityReadings = Array.isArray(existingPartnerData?.utilityMeterReadings)
        ? existingPartnerData.utilityMeterReadings
        : [];
      const nextUtilityReadings = cleanUtilityReading
        ? [cleanUtilityReading, ...prevUtilityReadings.filter((r) => r && r.id !== cleanUtilityReading.id)].slice(0, 36)
        : null;
      const prevVehicles = normalizeCustomerVehicles(existingPartnerData?.vehicles || []);
      let nextVehicles = null;
      if (cleanVehiclePlate) {
        const hitIdx = prevVehicles.findIndex(
          (v) => v.plate.toUpperCase() === cleanVehiclePlate
        );
        if (hitIdx >= 0) {
          nextVehicles = prevVehicles.map((v, idx) =>
            idx === hitIdx
              ? {
                  ...v,
                  ...(cleanVehicleModel && !v.model ? { model: cleanVehicleModel } : {}),
                  ...(cleanVehicleOdoKm > 0 ? { currentOdoKm: cleanVehicleOdoKm } : {}),
                }
              : v
          );
        } else {
          nextVehicles = [
            {
              id: `VEH-${Date.now().toString().slice(-6)}`,
              plate: cleanVehiclePlate,
              model: cleanVehicleModel,
              currentOdoKm: cleanVehicleOdoKm,
              nextServiceOdoKm: 0,
              nextServiceDate: '',
              note: '',
            },
            ...prevVehicles,
          ].slice(0, 20);
        }
      }
      tx.update(partnerRef, {
        totalSpent: increment(Math.max(0, Number(totals.total) || 0)),
        ...(resolvedDebtAmount > 0 ? { debtBalance: increment(resolvedDebtAmount) } : {}),
        loyaltyPoints: loyaltyBalanceAfter,
        ...(sessionPackageSummary.length > 0 ? { sessionPackages: nextPackages } : {}),
        ...(nextUtilityReadings ? { utilityMeterReadings: nextUtilityReadings } : {}),
        ...(nextVehicles ? { vehicles: nextVehicles } : {}),
        lastOrderId: orderId,
        updatedAtStr: todayVn,
        updatedAt: serverTimestamp(),
      });
    } else if ((partnerRef || createdPartnerRef) && (cleanPhone || hasGrantedPackage)) {
      const targetPartnerRef = partnerRef || createdPartnerRef;
      tx.set(targetPartnerRef, {
        id: resolvedCustomerId,
        isDemo: false,
        kind: 'customer',
        name: String(
          customerName || (storedCustomerPhone ? `Khách ${storedCustomerPhone}` : 'Khách liệu trình')
        )
          .trim()
          .slice(0, 300),
        phone: storedCustomerPhone,
        totalSpent: Math.max(0, Number(totals.total) || 0),
        debtBalance: resolvedDebtAmount,
        loyaltyPoints: loyaltyBalanceAfter,
        ...(nextPackages.length > 0 ? { sessionPackages: nextPackages } : {}),
        ...(cleanUtilityReading ? { utilityMeterReadings: [cleanUtilityReading] } : {}),
        ...(cleanVehiclePlate
          ? {
              vehicles: [
                {
                  id: `VEH-${Date.now().toString().slice(-6)}`,
                  plate: cleanVehiclePlate,
                  model: cleanVehicleModel,
                  currentOdoKm: cleanVehicleOdoKm,
                  nextServiceOdoKm: 0,
                  nextServiceDate: '',
                  note: '',
                },
              ],
            }
          : {}),
        lastOrderId: orderId,
        createdAtStr: todayVn,
        updatedAtStr: todayVn,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    txOutcome = {
      orderId,
      customerId: resolvedCustomerId,
      loyaltyBalanceAfter,
      sessionPackageSummary,
    };

    if (bookingRef && bookingSnap?.exists()) {
      tx.update(bookingRef, {
        status: 'arrived',
        convertedOrderId: orderId,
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
      }),
      { timeoutMs: 20000, action: 'checkout_order', tab: 'pos' }
    );
  } catch (err) {
    if (!err?.isTimeout && !err?.errorRecord && err?.message !== 'QUOTA_EXCEEDED_ORDERS') {
      const rec = captureSessionError({
        category: 'firestore',
        error: err,
        action: 'checkout_order',
        tab: 'pos',
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  }

  await markActivatedTelemetry(user.uid);
  onResult?.(txOutcome);
  return orderId;
}

export async function incrementProActionUsage(user) {
  if (!user?.uid) return { ok: false, skipped: true };
  const monthKey = getMonthKey();
  const usageId = `${user.uid}_${APP_ID}_${monthKey}`;
  const usageRef = doc(db, 'webapp_usage', usageId);
  try {
    await withActionTimeout(
      runTransaction(db, async (tx) => {
    const usageSnap = await tx.get(usageRef);
    if (usageSnap.exists()) {
      const cur = usageSnap.data() || {};
      tx.update(usageRef, {
        proActionsCount: (Number(cur.proActionsCount) || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(usageRef, {
        uid: user.uid,
        appId: APP_ID,
        monthKey,
        ordersCount: 0,
        proActionsCount: 1,
        updatedAt: serverTimestamp(),
      });
    }
      }),
      { timeoutMs: 15000, action: 'increment_pro_action' }
    );
  } catch (err) {
    if (!err?.isTimeout && !err?.errorRecord) {
      const rec = captureSessionError({
        category: 'firestore',
        error: err,
        action: 'increment_pro_action',
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  }
  return { ok: true };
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

  try {
    await withActionTimeout(
      runTransaction(db, async (tx) => {
    const targetSnap = await tx.get(targetProdRef);
    const matSnaps = [];
    for (const r of recipeDeductions || []) {
      if (r.materialId) {
        const mRef = doc(db, 'webapp_workspaces', wsId, 'products', r.materialId);
        const mSnap = await tx.get(mRef);
        matSnaps.push({
          materialId: r.materialId,
          mRef,
          mSnap,
          deductQty: Number(r.deductQty) || 0,
        });
      }
    }
    const partnerSnap = partnerRef ? await tx.get(partnerRef) : null;

    if (record.slipType === 'SAN_XUAT') {
      for (const m of matSnaps) {
        if (m.deductQty <= 0) continue;
        const curMat = m.mSnap.exists() ? Number(m.mSnap.data().stock || 0) : 0;
        if (!m.mSnap.exists() || curMat < m.deductQty) {
          throw new Error('INSUFFICIENT_MATERIAL_STOCK');
        }
      }
    }

    const existingData = targetSnap.exists() ? (targetSnap.data() || {}) : {};
    const curStock = targetSnap.exists() ? Number(existingData.stock || 0) : Number(target.stock || 0);
    const targetBranchId = String(record.targetBranchId || record.warehouseId || 'KHO-100001').trim() || 'KHO-100001';
    const defaultBranchId = String(record.defaultBranchId || 'KHO-100001').trim() || 'KHO-100001';
    const hasExistingBranchStocks =
      existingData.branchStocks &&
      typeof existingData.branchStocks === 'object' &&
      Object.keys(existingData.branchStocks).length > 0;
    const shouldSyncBranchStocks = Boolean(
      hasExistingBranchStocks || (record.slipType === 'SAN_XUAT' && record.targetBranchId)
    );
    let nextBranchStocks = null;
    if (shouldSyncBranchStocks) {
      const baseBranches = resolveProductBranchStocks(
        { ...existingData, stock: curStock },
        defaultBranchId
      );
      const curBranchVal = Number(baseBranches[targetBranchId] || 0);
      nextBranchStocks = {
        ...baseBranches,
        [targetBranchId]: Math.max(0, Math.round((curBranchVal + Number(deltaQty || 0)) * 10000) / 10000),
      };
    }
    const nextStock = nextBranchStocks
      ? computeBranchStockTotal(nextBranchStocks)
      : Math.max(0, Math.round((curStock + Number(deltaQty || 0)) * 10000) / 10000);
    const isInboundLotSlip = record.slipType === 'NHAP' || record.slipType === 'SAN_XUAT';
    const rawLotCode = String(record.lotCode || '').trim();
    const rawExpiryIso = normalizeExpiryIso(record.expiryDate || '');
    const hasLotInput = isInboundLotSlip && Number(deltaQty || 0) > 0 && Boolean(rawLotCode || rawExpiryIso);
    const parsedSerialCodes = isInboundLotSlip
      ? parseSerialBatchInput(record.serialCodes || [])
      : [];
    const serialWarrantyMonths = Math.max(
      0,
      Math.floor(Number(record.warrantyMonths ?? existingData.warrantyMonths ?? 0) || 0)
    );

    tx.set(stockInRef, {
      ...record,
      ...(rawLotCode ? { lotCode: rawLotCode } : {}),
      ...(rawExpiryIso ? { expiryDate: rawExpiryIso } : {}),
      ...(parsedSerialCodes.length > 0
        ? { serialCodes: parsedSerialCodes, warrantyMonths: serialWarrantyMonths }
        : {}),
      ...(record.slipType === 'SAN_XUAT' && Array.isArray(recipeDeductions) && recipeDeductions.length > 0
        ? { recipeDeductions: recipeDeductions.map((r) => ({ materialId: r.materialId, deductQty: Number(r.deductQty) || 0 })) }
        : {}),
      isDemo: record.isDemo !== undefined ? record.isDemo : false,
      status: record.status || 'active',
      stockRestored: false,
      debtEntryId: debtEntry?.id || record.debtEntryId || '',
      paidTxnEntryId: paidTxnEntry?.id || record.paidTxnEntryId || '',
      branchId: targetBranchId,
      staffId: record.staffId || user.uid,
      createdAt: serverTimestamp(),
    });

    if (targetSnap.exists()) {
      const nextLots = hasLotInput
        ? addOrMergeLot(existingData.lots || [], {
            lotCode: rawLotCode,
            expiryDate: rawExpiryIso,
            qty: Number(deltaQty || 0),
            cost: costVal,
            stockInId: record.id,
          })
        : null;
      const nextSerials =
        parsedSerialCodes.length > 0
          ? addSerialsToProduct(existingData.serials || [], parsedSerialCodes, {
              warrantyMonths: serialWarrantyMonths,
              stockInId: record.id,
            })
          : null;
      tx.update(targetProdRef, {
        stock: nextStock,
        ...(nextBranchStocks ? { branchStocks: nextBranchStocks } : {}),
        ...(isInboundLotSlip ? { cost: costVal } : {}),
        ...(nextLots ? { trackExpiry: true, lots: nextLots } : {}),
        ...(nextSerials
          ? {
              trackSerial: true,
              serials: nextSerials,
              ...(serialWarrantyMonths > 0 ? { warrantyMonths: serialWarrantyMonths } : {}),
            }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextLots = hasLotInput
        ? addOrMergeLot([], {
            lotCode: rawLotCode,
            expiryDate: rawExpiryIso,
            qty: Number(deltaQty || 0),
            cost: costVal,
            stockInId: record.id,
          })
        : null;
      const nextSerials =
        parsedSerialCodes.length > 0
          ? addSerialsToProduct([], parsedSerialCodes, {
              warrantyMonths: serialWarrantyMonths,
              stockInId: record.id,
            })
          : null;
      tx.set(
        targetProdRef,
        {
          id: target.id,
          isDemo: target.isDemo !== undefined ? target.isDemo : false,
          name: target.name || target.displayName || 'Sản phẩm',
          category: target.category || 'Sản phẩm',
          price: Number(target.price) || 0,
          cost: isInboundLotSlip ? costVal : Number(target.cost) || 0,
          stock: nextStock,
          ...(nextBranchStocks ? { branchStocks: nextBranchStocks } : {}),
          ...(nextLots ? { trackExpiry: true, lots: nextLots } : {}),
          ...(nextSerials
            ? {
                trackSerial: true,
                serials: nextSerials,
                ...(serialWarrantyMonths > 0 ? { warrantyMonths: serialWarrantyMonths } : {}),
              }
            : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    for (const m of matSnaps) {
      if (m.mSnap.exists() && m.deductQty > 0) {
        const mData = m.mSnap.data() || {};
        const matSalePatch = applyBranchSaleToProduct(mData, {
          branchId: targetBranchId,
          qty: m.deductQty,
        });
        const curMat = Number(mData.stock || 0);
        const nextMat = matSalePatch
          ? matSalePatch.stock
          : Math.max(0, Math.round((curMat - m.deductQty) * 10000) / 10000);
        tx.update(m.mRef, {
          stock: nextMat,
          ...(matSalePatch ? { branchStocks: matSalePatch.branchStocks } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (record.slipType === 'SAN_XUAT') {
      const logId = generateRecordId('LOG');
      tx.set(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
        id: logId,
        isDemo: false,
        action: 'CREATE',
        module: 'Sản xuất theo mẻ',
        summary: `Lệnh SX ${record.id}: +${deltaQty} ${record.unit || ''} ${record.productName || target.name || ''}`,
        actorUid: user.uid,
        actorName: user.displayName || user.email || '',
        createdAt: serverTimestamp(),
      });
    }

    if (debtEntry?.id) {
      tx.set(doc(db, 'webapp_workspaces', wsId, 'cashbook', debtEntry.id), {
        ...debtEntry,
        isDemo: debtEntry.isDemo !== undefined ? debtEntry.isDemo : false,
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
        isDemo: paidTxnEntry.isDemo !== undefined ? paidTxnEntry.isDemo : false,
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
      }),
      { timeoutMs: 20000, action: 'create_stock_in', tab: 'stock_in' }
    );
  } catch (err) {
    if (!err?.isTimeout && !err?.errorRecord && err?.message !== 'INSUFFICIENT_MATERIAL_STOCK') {
      const rec = captureSessionError({
        category: 'firestore',
        error: err,
        action: 'create_stock_in',
        tab: 'stock_in',
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  }
}

export { computeStockCancelReversal };

export async function cancelStockInTransaction({
  user,
  wsId,
  record,
  linkedCashbookIds = [],
}) {
  if (!user?.uid || !wsId || !record?.id) return { ok: true, mode: 'not_found_fallback' };
  const stockInRef = doc(db, 'webapp_workspaces', wsId, 'stock_ins', record.id);

  const txResult = await runTransaction(db, async (tx) => {
    const stockSnap = await tx.get(stockInRef);
    if (!stockSnap.exists()) {
      return { ok: true, mode: 'not_found_fallback' };
    }
    const curRecord = stockSnap.data() || {};
    if (curRecord.status === 'cancelled' || curRecord.stockRestored === true) {
      throw new Error('ALREADY_CANCELLED');
    }

    const prodId = curRecord.productId || record.productId;
    const prodRef = prodId ? doc(db, 'webapp_workspaces', wsId, 'products', prodId) : null;
    const prodSnap = prodRef ? await tx.get(prodRef) : null;

    const recipeRestoreSnaps = [];
    const savedRecipeDeductions = Array.isArray(curRecord.recipeDeductions) ? curRecord.recipeDeductions : [];
    if (curRecord.slipType === 'SAN_XUAT' && savedRecipeDeductions.length > 0) {
      for (const r of savedRecipeDeductions) {
        if (r?.materialId && Number(r.deductQty) > 0) {
          const mRef = doc(db, 'webapp_workspaces', wsId, 'products', r.materialId);
          const mSnap = await tx.get(mRef);
          recipeRestoreSnaps.push({ mRef, mSnap, addQty: Number(r.deductQty) || 0 });
        }
      }
    }

    const supId = curRecord.supplierId || record.supplierId || '';
    const debtAmt = Math.max(0, Number(curRecord.debtAmount ?? record.debtAmount ?? 0) || 0);
    const partnerRef = supId && debtAmt > 0 ? doc(db, 'webapp_workspaces', wsId, 'partners', supId) : null;
    const partnerSnap = partnerRef ? await tx.get(partnerRef) : null;

    const cbIds = Array.from(
      new Set([
        ...(Array.isArray(linkedCashbookIds) ? linkedCashbookIds : []),
        ...(curRecord.debtEntryId ? [curRecord.debtEntryId] : []),
        ...(curRecord.paidTxnEntryId ? [curRecord.paidTxnEntryId] : []),
      ].filter(Boolean))
    );
    const cbSnaps = [];
    for (const cid of cbIds) {
      const cRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', cid);
      const cSnap = await tx.get(cRef);
      if (cSnap.exists()) cbSnaps.push(cRef);
    }

    tx.update(stockInRef, {
      active: false,
      status: 'cancelled',
      stockRestored: true,
      cancelledAt: serverTimestamp(),
      deletedAt: serverTimestamp(),
      deletedAtMs: Date.now(),
      cancelledBy: user.uid,
      cancelledByName: user.displayName || user.email || '',
      updatedAt: serverTimestamp(),
    });

    if (prodRef && prodSnap?.exists()) {
      const prodData = prodSnap.data() || {};
      const isTransferSlip = curRecord.slipType === 'CHUYEN_KHO' || String(curRecord.id || '').startsWith('TRF-');
      if (isTransferSlip && curRecord.fromBranchId && curRecord.toBranchId) {
        const qtyVal = Math.max(0, Number(curRecord.qty ?? record.qty ?? 0) || 0);
        const curBranches = resolveProductBranchStocks(prodData, curRecord.fromBranchId);
        const nextBranches = {
          ...curBranches,
          [curRecord.fromBranchId]: Math.round(((Number(curBranches[curRecord.fromBranchId]) || 0) + qtyVal) * 10000) / 10000,
          [curRecord.toBranchId]: Math.max(0, Math.round(((Number(curBranches[curRecord.toBranchId]) || 0) - qtyVal) * 10000) / 10000),
        };
        tx.update(prodRef, {
          branchStocks: nextBranches,
          stock: computeBranchStockTotal(nextBranches),
          updatedAt: serverTimestamp(),
        });
      } else {
        let nextStock = computeStockCancelReversal(curRecord, prodData.stock || 0);
        let nextBranchStocks = null;
        const slipBranchId = String(curRecord.targetBranchId || curRecord.branchId || curRecord.warehouseId || '').trim();
        if (
          slipBranchId &&
          prodData.branchStocks &&
          typeof prodData.branchStocks === 'object' &&
          Object.keys(prodData.branchStocks).length > 0
        ) {
          const revDelta = nextStock - (Number(prodData.stock) || 0);
          const curBranches = resolveProductBranchStocks(prodData, slipBranchId);
          nextBranchStocks = {
            ...curBranches,
            [slipBranchId]: Math.max(0, Math.round(((Number(curBranches[slipBranchId]) || 0) + revDelta) * 10000) / 10000),
          };
          nextStock = computeBranchStockTotal(nextBranchStocks);
        }
        const isInboundSlip = curRecord.slipType === 'NHAP' || curRecord.slipType === 'SAN_XUAT';
        const curLotCode = String(curRecord.lotCode || record.lotCode || '').trim().toLowerCase();
        const curExpiryIso = normalizeExpiryIso(curRecord.expiryDate || record.expiryDate || '');
        let nextLots = null;
        if (isInboundSlip && Array.isArray(prodData.lots) && prodData.lots.length > 0 && (curLotCode || curExpiryIso || curRecord.id)) {
          let remainingReverse = Math.max(0, Math.abs(Number(curRecord.qty ?? record.qty ?? 0) || 0));
          if (remainingReverse > 0) {
            nextLots = prodData.lots.map((lot) => {
              if (!lot || remainingReverse <= 0) return lot;
              const matchesStockIn = Boolean(curRecord.id && lot.stockInId === curRecord.id);
              const matchesLotMeta =
                (curLotCode && String(lot.lotCode || '').trim().toLowerCase() === curLotCode && (!curExpiryIso || normalizeExpiryIso(lot.expiryDate) === curExpiryIso)) ||
                (!curLotCode && curExpiryIso && normalizeExpiryIso(lot.expiryDate) === curExpiryIso);
              if (!matchesStockIn && !matchesLotMeta) return lot;
              const curQty = Math.max(0, Number(lot.qty) || 0);
              const deductAmt = Math.min(curQty, remainingReverse);
              remainingReverse = Math.round((remainingReverse - deductAmt) * 10000) / 10000;
              const updatedQty = Math.max(0, Math.round((curQty - deductAmt) * 10000) / 10000);
              return {
                ...lot,
                qty: updatedQty,
                ...(updatedQty <= 0 && matchesStockIn ? { active: false } : {}),
                updatedAtMs: Date.now(),
              };
            });
          }
        }
        const slipSerialCodes = parseSerialBatchInput(curRecord.serialCodes || record.serialCodes || []);
        const nextSerials =
          isInboundSlip && Array.isArray(prodData.serials) && prodData.serials.length > 0 && (slipSerialCodes.length > 0 || curRecord.id)
            ? removeInStockSerials(prodData.serials, {
                stockInId: curRecord.id,
                codes: slipSerialCodes,
              })
            : null;
        tx.update(prodRef, {
          stock: nextStock,
          ...(nextBranchStocks ? { branchStocks: nextBranchStocks } : {}),
          ...(nextLots ? { lots: nextLots } : {}),
          ...(nextSerials ? { serials: nextSerials } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const m of recipeRestoreSnaps) {
      if (m.mSnap.exists() && m.addQty > 0) {
        const curMat = Number(m.mSnap.data()?.stock || 0);
        const nextMat = Math.round((curMat + m.addQty) * 10000) / 10000;
        tx.update(m.mRef, { stock: nextMat, updatedAt: serverTimestamp() });
      }
    }

    for (const cRef of cbSnaps) {
      tx.update(cRef, {
        active: false,
        status: 'cancelled',
        includeInPnl: false,
        cancelledAt: serverTimestamp(),
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (partnerRef && partnerSnap?.exists() && debtAmt > 0) {
      const curDebt = Math.max(0, Number(partnerSnap.data()?.debtBalance || 0));
      tx.update(partnerRef, {
        debtBalance: Math.max(0, curDebt - debtAmt),
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true, mode: 'firestore' };
  });
  return txResult || { ok: true, mode: 'firestore' };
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
    const hasSerialItems = isCancelOrReturn && Array.isArray(curOrder.items) && curOrder.items.some((it) => Array.isArray(it?.selectedSerials) && it.selectedSerials.length > 0);
    let nextStockRestored = Boolean(curOrder.stockRestored);

    if (shouldRestoreStock || hasSerialItems) {
      const snapMap = new Map();
      const productDocsMap = {};
      for (const item of curOrder.items || []) {
        if (item.id && !snapMap.has(item.id)) {
          const pRef = doc(db, 'webapp_workspaces', wsId, 'products', item.id);
          const pSnap = await tx.get(pRef);
          snapMap.set(item.id, { pRef, pSnap });
          if (pSnap.exists()) productDocsMap[item.id] = pSnap.data();
        }
      }

      if (shouldRestoreStock) {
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
      }

      const additions = shouldRestoreStock ? computeStockDeductions(curOrder.items, productDocsMap) : {};
      const workingLots = {};
      const workingVariants = {};
      const workingSerials = {};
      const lotsTouched = new Set();
      const variantsTouched = new Set();
      const serialsTouched = new Set();

      (curOrder.items || []).forEach((item) => {
        if (!item || item.isSessionRedeem) return;
        const targetId = item.id;
        const pData = targetId ? productDocsMap[targetId] : null;
        if (!pData) return;
        const itemQty = Math.max(0, Number(item.qty) || 0);
        const useRecipeOnSale =
          Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';
        if (
          shouldRestoreStock &&
          Array.isArray(item.lotAllocations) &&
          item.lotAllocations.length > 0 &&
          (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0))
        ) {
          const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
          workingLots[targetId] = reverseLotAllocations(curLots, item.lotAllocations);
          lotsTouched.add(targetId);
        }
        if (shouldRestoreStock && itemQty > 0 && (item.variantId || item.variantName)) {
          const curVariants = workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
          if (hasTrackedVariantStocks(curVariants)) {
            workingVariants[targetId] = restoreVariantStock(curVariants, item.variantId || item.variantName, itemQty);
            variantsTouched.add(targetId);
          }
        }
        const curSerials = workingSerials[targetId] ?? (Array.isArray(pData.serials) ? pData.serials : []);
        if (curSerials.length > 0) {
          const { nextSerials, restoredCodes } = restoreSerials(curSerials, {
            codes: Array.isArray(item.selectedSerials) ? item.selectedSerials : [],
            orderId: curOrder.id || order.id,
            fromStatuses: ['sold', 'rented'],
          });
          if (restoredCodes.length > 0) {
            workingSerials[targetId] = nextSerials;
            serialsTouched.add(targetId);
          }
        }
      });

      const updatedIds = new Set();
      for (const [targetId, addQty] of Object.entries(additions)) {
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          const pData = entry.pSnap.data() || {};
          const curStock = Number(pData.stock || 0);
          const nextVariants = variantsTouched.has(targetId) ? workingVariants[targetId] : pData.variants;
          const branchRestorePatch = applyBranchRestoreToProduct(pData, {
            branchId: curOrder.branchId || '',
            qty: addQty,
          });
        const nextStock =
          variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
            ? sumVariantStocks(nextVariants)
            : branchRestorePatch
            ? branchRestorePatch.stock
            : Math.round((curStock + addQty) * 10000) / 10000;
        const productUpdate = {
          stock: nextStock,
          ...(branchRestorePatch ? { branchStocks: branchRestorePatch.branchStocks } : {}),
          updatedAt: serverTimestamp(),
        };
          if (variantsTouched.has(targetId)) productUpdate.variants = nextVariants;
          if (lotsTouched.has(targetId)) productUpdate.lots = workingLots[targetId];
          if (serialsTouched.has(targetId)) productUpdate.serials = workingSerials[targetId];
          tx.update(entry.pRef, productUpdate);
          updatedIds.add(targetId);
        }
      }
      for (const targetId of serialsTouched) {
        if (updatedIds.has(targetId)) continue;
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          tx.update(entry.pRef, {
            serials: workingSerials[targetId],
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (shouldRestoreStock) nextStockRestored = true;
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

export async function deleteOrderTransaction({
  wsId,
  order,
  linkedCashbookIds = [],
  isDemoMode = false,
} = {}) {
  if (!order?.id) return { ok: false, restoredAdditions: {} };
  if (isDemoMode || !wsId) {
    return { ok: true, restoredAdditions: {} };
  }

  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', order.id);
  let restoredAdditions = {};

  await runTransaction(db, async (tx) => {
    const oSnap = await tx.get(orderRef);
    if (!oSnap.exists()) return;
    const curOrder = oSnap.data() || {};

    const shouldRestoreStock =
      !curOrder.stockRestored &&
      Array.isArray(curOrder.items) &&
      curOrder.items.length > 0;
    const hasSerialItems =
      Array.isArray(curOrder.items) &&
      curOrder.items.some((it) => Array.isArray(it?.selectedSerials) && it.selectedSerials.length > 0);

    const snapMap = new Map();
    const productDocsMap = {};
    let additions = {};

    if (shouldRestoreStock || hasSerialItems) {
      for (const item of curOrder.items || []) {
        if (item?.id && !snapMap.has(item.id)) {
          const pRef = doc(db, 'webapp_workspaces', wsId, 'products', item.id);
          const pSnap = await tx.get(pRef);
          snapMap.set(item.id, { pRef, pSnap });
          if (pSnap.exists()) productDocsMap[item.id] = pSnap.data();
        }
      }

      if (shouldRestoreStock) {
        const materialIds = new Set();
        Object.values(productDocsMap).forEach((pData) => {
          if (Array.isArray(pData?.recipe)) {
            pData.recipe.forEach((r) => {
              if (r?.materialId && !snapMap.has(r.materialId)) {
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

        additions = computeStockDeductions(curOrder.items, productDocsMap);
      }
    }

    const cbIds = Array.from(
      new Set(
        [
          ...(Array.isArray(linkedCashbookIds) ? linkedCashbookIds : []),
          ...(curOrder.cashbookEntryId ? [curOrder.cashbookEntryId] : []),
          `TXN-VTP-${order.id}`,
          `TXN-GHN-${order.id}`,
          `TXN-GHTK-${order.id}`,
        ].filter(Boolean)
      )
    );
    const cbRefsToDelete = [];
    for (const cid of cbIds) {
      const cRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', cid);
      const cSnap = await tx.get(cRef);
      if (cSnap.exists()) cbRefsToDelete.push(cRef);
    }

    if (shouldRestoreStock || hasSerialItems) {
      const workingLots = {};
      const workingVariants = {};
      const workingSerials = {};
      const lotsTouched = new Set();
      const variantsTouched = new Set();
      const serialsTouched = new Set();

      (curOrder.items || []).forEach((item) => {
        if (!item || item.isSessionRedeem) return;
        const targetId = item.id;
        const pData = targetId ? productDocsMap[targetId] : null;
        if (!pData) return;
        const itemQty = Math.max(0, Number(item.qty) || 0);
        const useRecipeOnSale =
          Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';
        if (
          shouldRestoreStock &&
          Array.isArray(item.lotAllocations) &&
          item.lotAllocations.length > 0 &&
          (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0))
        ) {
          const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
          workingLots[targetId] = reverseLotAllocations(curLots, item.lotAllocations);
          lotsTouched.add(targetId);
        }
        if (shouldRestoreStock && itemQty > 0 && (item.variantId || item.variantName)) {
          const curVariants = workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
          if (hasTrackedVariantStocks(curVariants)) {
            workingVariants[targetId] = restoreVariantStock(curVariants, item.variantId || item.variantName, itemQty);
            variantsTouched.add(targetId);
          }
        }
        const curSerials = workingSerials[targetId] ?? (Array.isArray(pData.serials) ? pData.serials : []);
        if (curSerials.length > 0) {
          const { nextSerials, restoredCodes } = restoreSerials(curSerials, {
            codes: Array.isArray(item.selectedSerials) ? item.selectedSerials : [],
            orderId: curOrder.id || order.id,
            fromStatuses: ['sold', 'rented'],
          });
          if (restoredCodes.length > 0) {
            workingSerials[targetId] = nextSerials;
            serialsTouched.add(targetId);
          }
        }
      });

      const updatedIds = new Set();
      for (const [targetId, addQty] of Object.entries(additions)) {
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          const pData = entry.pSnap.data() || {};
          const curStock = Number(pData.stock || 0);
          const nextVariants = variantsTouched.has(targetId) ? workingVariants[targetId] : pData.variants;
          const branchRestorePatch = applyBranchRestoreToProduct(pData, {
            branchId: curOrder.branchId || '',
            qty: addQty,
          });
        const nextStock =
          variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
            ? sumVariantStocks(nextVariants)
            : branchRestorePatch
            ? branchRestorePatch.stock
            : Math.round((curStock + addQty) * 10000) / 10000;
        const productUpdate = {
          stock: nextStock,
          ...(branchRestorePatch ? { branchStocks: branchRestorePatch.branchStocks } : {}),
          updatedAt: serverTimestamp(),
        };
          if (variantsTouched.has(targetId)) productUpdate.variants = nextVariants;
          if (lotsTouched.has(targetId)) productUpdate.lots = workingLots[targetId];
          if (serialsTouched.has(targetId)) productUpdate.serials = workingSerials[targetId];
          tx.update(entry.pRef, productUpdate);
          updatedIds.add(targetId);
        }
      }
      for (const targetId of serialsTouched) {
        if (updatedIds.has(targetId)) continue;
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          tx.update(entry.pRef, {
            serials: workingSerials[targetId],
            updatedAt: serverTimestamp(),
          });
        }
      }
      restoredAdditions = additions;
    }

    for (const cRef of cbRefsToDelete) {
      tx.update(cRef, {
        active: false,
        status: 'cancelled',
        includeInPnl: false,
        cancelledAt: serverTimestamp(),
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    tx.update(orderRef, {
      status: 'cancelled',
      shippingStatus: 'cancelled',
      active: false,
      stockRestored: Boolean(curOrder.stockRestored) || shouldRestoreStock,
      ...(curOrder.paymentMethod === 'cod' ? { codStatus: 'failed' } : {}),
      cancelledAt: serverTimestamp(),
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  return { ok: true, restoredAdditions };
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
        isDemo: false,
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
      isDemo: false,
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

export const SUBCOL_ID_PREFIX = {
  bookings: 'BOK',
  productCategories: 'CAT',
  optionGroups: 'OPT',
  combos: 'CMB',
  priceBooks: 'PRB',
  customerGroups: 'CGR',
  loyaltyConfig: 'LOY',
  cashbookCategories: 'CBC',
  roles: 'ROL',
};

export const WORKSPACE_EXTRA_SUBCOLLECTIONS = Object.keys(SUBCOL_ID_PREFIX);

let lastGenSeq = 0;
export function generateRecordId(prefix = 'REC') {
  const cleanPrefix = String(prefix || 'REC').trim().toUpperCase().slice(0, 3) || 'REC';
  lastGenSeq = Math.max(Date.now(), lastGenSeq + 1);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const suffix = String(lastGenSeq % 1000000).padStart(6, '0');
    const candidate = `${cleanPrefix}-${suffix}`;
    if (!isDemoRecordId(candidate)) return candidate;
    lastGenSeq += 10000;
  }
  const fallbackSuffix = String(lastGenSeq % 1000000).padStart(6, '0');
  return `${cleanPrefix}-${fallbackSuffix}`;
}

export function getDemoSubcollectionStorageKey(wsId, subcol) {
  return `fdl_demo_${subcol}_${wsId || 'demo'}`;
}

export function loadDemoSubcollection(wsId, subcol, fallback = []) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(getDemoSubcollectionStorageKey(wsId, subcol));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveDemoSubcollection(wsId, subcol, list = []) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getDemoSubcollectionStorageKey(wsId, subcol), JSON.stringify(Array.isArray(list) ? list : []));
  } catch {}
}

export function subscribeWorkspaceSubcollection(wsId, subcol, onData, onError) {
  if (!wsId || !subcol) return () => {};
  const colRef = collection(db, 'webapp_workspaces', wsId, subcol);
  return onSnapshot(
    colRef,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      onData?.(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function saveWorkspaceSubdoc(wsId, subcol, record = {}, { isDemoMode = false, isUpdate = false } = {}) {
  const prefix = SUBCOL_ID_PREFIX[subcol] || 'REC';
  const docId = String(record?.id || '').trim() || (subcol === 'loyaltyConfig' ? 'default' : generateRecordId(prefix));
  const cleanRecord = {
    ...record,
    id: docId,
    isDemo: record?.isDemo !== undefined ? record.isDemo : false,
  };

  if (isDemoMode || !wsId) {
    const cur = loadDemoSubcollection(wsId || 'demo', subcol, []);
    const exists = cur.some((it) => it?.id === docId);
    const nextItem = { ...cleanRecord, updatedAtMs: Date.now() };
    const next = exists ? cur.map((it) => (it?.id === docId ? { ...it, ...nextItem } : it)) : [nextItem, ...cur];
    saveDemoSubcollection(wsId || 'demo', subcol, next);
    return nextItem;
  }

  const ref = doc(db, 'webapp_workspaces', wsId, subcol, docId);
  const payload = {
    ...cleanRecord,
    updatedAt: serverTimestamp(),
  };
  if (!cleanRecord.createdAt && !isUpdate) {
    payload.createdAt = serverTimestamp();
  }
  try {
    await withActionTimeout(
      setDoc(ref, payload, { merge: true }),
      { timeoutMs: 20000, action: `save_${subcol}` }
    );
  } catch (err) {
    if (!err?.isTimeout && !err?.errorRecord) {
      const rec = captureSessionError({
        category: 'firestore',
        error: err,
        action: `save_${subcol}`,
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  }
  return cleanRecord;
}

export async function deleteWorkspaceSubdoc(wsId, subcol, docId, { isDemoMode = false, softArchive = true } = {}) {
  if (!subcol || !docId) return;
  if (isDemoMode || !wsId) {
    const cur = loadDemoSubcollection(wsId || 'demo', subcol, []);
    const next = cur.map((it) =>
      it?.id === docId
        ? { ...it, active: false, status: 'cancelled', deletedAtMs: Date.now() }
        : it
    );
    saveDemoSubcollection(wsId || 'demo', subcol, next);
    return;
  }

  const ref = doc(db, 'webapp_workspaces', wsId, subcol, docId);
  try {
    await withActionTimeout(
      setDoc(
        ref,
        {
          active: false,
          status: 'cancelled',
          deletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      { timeoutMs: 20000, action: `delete_${subcol}` }
    );
  } catch (err) {
    if (!err?.isTimeout && !err?.errorRecord) {
      const rec = captureSessionError({
        category: 'firestore',
        error: err,
        action: `delete_${subcol}`,
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  }
}

export async function createBookingWithDepositTransaction({ user, wsId, booking = {}, isDemoMode = false }) {
  const bookingId = String(booking?.id || '').trim() || generateRecordId('BOK');
  const depositAmount = Math.max(0, Number(booking?.depositAmount) || 0);
  const needsDepositTxn = depositAmount > 0 && !booking?.depositTxnId;
  const txnId = needsDepositTxn ? generateRecordId('TXN') : (booking?.depositTxnId || '');
  const now = new Date();
  const todayIso = getTodayKey(now);
  const todayVn = todayIso.split('-').reverse().join('/');
  const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const savedBooking = {
    ...booking,
    id: bookingId,
    isDemo: booking?.isDemo !== undefined ? booking.isDemo : false,
    depositAmount,
    depositTxnId: txnId,
    status: booking?.status || 'confirmed',
  };

  const depositTxn = needsDepositTxn
    ? {
        id: txnId,
        isDemo: false,
        type: 'in',
        source: 'booking_deposit',
        bookingId,
        categoryId: 'booking_deposit',
        category: 'G1. Đặt cọc',
        pnlGroup: 'G1',
        includeInPnl: true,
        accountId: booking?.depositMethod === 'vietqr' ? 'bank' : 'cash',
        accountLabel: booking?.depositMethod === 'vietqr' ? 'Tài khoản VietQR chính' : 'Tiền mặt tại két',
        paymentMethod: booking?.depositMethod || 'cash',
        title: `Tiền cọc đặt lịch ${bookingId}${booking?.customerName ? ` • ${booking.customerName}` : ''}`,
        partnerType: 'customer',
        partnerId: booking?.customerId || '',
        partner: booking?.customerName || booking?.customerPhone || 'Khách đặt lịch',
        phone: booking?.customerPhone || '',
        amount: depositAmount,
        date: todayIso,
        dateStr: todayVn,
        time: timeHm,
      }
    : null;

  if (isDemoMode || !wsId || !user?.uid) {
    const curBookings = loadDemoSubcollection(wsId || 'demo', 'bookings', []);
    const exists = curBookings.some((b) => b?.id === bookingId);
    const nextBookings = exists
      ? curBookings.map((b) => (b?.id === bookingId ? { ...b, ...savedBooking } : b))
      : [savedBooking, ...curBookings];
    saveDemoSubcollection(wsId || 'demo', 'bookings', nextBookings);
    return { booking: savedBooking, depositTxn };
  }

  const bookingRef = doc(db, 'webapp_workspaces', wsId, 'bookings', bookingId);
  try {
    await withActionTimeout(
      runTransaction(db, async (tx) => {
        const bSnap = await tx.get(bookingRef);
        tx.set(
          bookingRef,
          {
            ...savedBooking,
            updatedAt: serverTimestamp(),
            ...(!bSnap.exists() ? { createdAt: serverTimestamp() } : {}),
          },
          { merge: true }
        );
        if (depositTxn) {
          const txnRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', depositTxn.id);
          tx.set(txnRef, {
            ...depositTxn,
            staffId: booking?.staffId || user.uid,
            createdAt: serverTimestamp(),
          });
        }
      }),
      { timeoutMs: 20000, action: 'create_booking', tab: 'bookings' }
    );
  } catch (err) {
    if (!err?.isTimeout && !err?.errorRecord) {
      const rec = captureSessionError({
        category: 'firestore',
        error: err,
        action: 'create_booking',
        tab: 'bookings',
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  }

  return { booking: savedBooking, depositTxn };
}

export const DEFAULT_NOTIFICATION_SETTINGS = {
  lowStockAlert: true,
  codDebtDueAlert: true,
  shiftDiffAlert: true,
  posPaymentSound: true,
  dailySummaryEmail: false,
  planRenewalEmail: true,
  emailRecipientRoles: { owner: true, manager: false },
};

let sharedAudioCtx = null;

export function playPosSuccessChime() {
  try {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (typeof AudioCtx !== 'function') return false;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended' && typeof sharedAudioCtx.resume === 'function') {
      sharedAudioCtx.resume().catch(() => {});
    }
    const now = sharedAudioCtx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.16);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.17);
    });
    return true;
  } catch {
    return false;
  }
}

async function callCarrierApi(user, path, { method = 'GET', body, carrierLabel = 'Viettel Post', timeoutMs = 20000 } = {}) {
  if (!user || typeof user.getIdToken !== 'function') {
    throw new Error(`Vui lòng đăng nhập lại để sử dụng kết nối ${carrierLabel}.`);
  }
  const token = await user.getIdToken();
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), Math.max(1000, Number(timeoutMs) || 20000)) : null;
  const fetchOpts = { method, headers, ...(controller ? { signal: controller.signal } : {}) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOpts.body = JSON.stringify(body);
  }
  const actionName = `${String(method || 'GET').toUpperCase()} /api${path}`;
  try {
    const resp = await fetch(`/api${path}`, fetchOpts);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data?.ok === false) {
      const rawMsg = data?.message || data?.error || `HTTP_${resp.status}`;
      const friendlyMsg = /another machine/i.test(String(rawMsg))
        ? 'Viettel Post báo tài khoản này đang đăng nhập ở máy hoặc trình duyệt khác nên Token vừa bị thu hồi. Hãy dùng tab Đăng nhập lấy Token 1 năm hoặc lấy lại Token mới trên viettelpost.vn.'
        : isCleanVietnameseMessage(data?.message)
        ? String(data.message).trim()
        : translateAppError({ message: rawMsg, status: resp.status, code: data?.error || '' });
      const err = new Error(friendlyMsg);
      err.status = resp.status;
      err.code = data?.error || '';
      err.rawMessage = rawMsg;
      err.data = data;
      err.errorRecord = captureSessionError({
        category: 'http_api',
        httpStatus: resp.status,
        error: err,
        rawError: rawMsg,
        friendlyError: friendlyMsg,
        action: actionName,
      });
      throw err;
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(translateAppError('DEADLINE_EXCEEDED'));
      timeoutErr.code = 'deadline-exceeded';
      timeoutErr.isTimeout = true;
      timeoutErr.rawMessage = `DEADLINE_EXCEEDED: ${actionName}`;
      timeoutErr.errorRecord =
        err.errorRecord ||
        captureSessionError({
          category: 'timeout',
          error: timeoutErr,
          rawError: timeoutErr.rawMessage,
          friendlyError: timeoutErr.message,
          action: actionName,
        });
      throw timeoutErr;
    }
    if (!err?.errorRecord) {
      const rec = captureSessionError({
        category: 'http_api',
        httpStatus: err?.status || null,
        error: err,
        action: actionName,
      });
      try {
        if (err && typeof err === 'object') err.errorRecord = rec;
      } catch {}
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function getVtpConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/vtp/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'GET',
    carrierLabel: 'Viettel Post',
  });
}

export async function saveVtpConfig(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/vtp/config', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'Viettel Post',
  });
}

export async function deleteVtpConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/vtp/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'DELETE',
    carrierLabel: 'Viettel Post',
  });
}

export async function refreshVtpStores(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/vtp/stores', {
    method: 'POST',
    body: { wsId: cleanWsId },
    carrierLabel: 'Viettel Post',
  });
}

export async function pushOrderToVtp(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/vtp/push-order', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'Viettel Post',
  });
}

export async function syncVtpOrders(user, wsId, orderIds = []) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/vtp/sync-orders', {
    method: 'POST',
    body: {
      wsId: cleanWsId,
      orderIds: Array.isArray(orderIds) ? orderIds : [],
    },
    carrierLabel: 'Viettel Post',
  });
}

export async function getGhnConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/ghn/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'GET',
    carrierLabel: 'GHN',
  });
}

export async function saveGhnConfig(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghn/config', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'GHN',
  });
}

export async function deleteGhnConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/ghn/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'DELETE',
    carrierLabel: 'GHN',
  });
}

export async function refreshGhnStores(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghn/stores', {
    method: 'POST',
    body: { wsId: cleanWsId },
    carrierLabel: 'GHN',
  });
}

export async function pushOrderToGhn(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghn/push-order', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'GHN',
  });
}

export async function syncGhnOrders(user, wsId, orderIds = []) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghn/sync-orders', {
    method: 'POST',
    body: {
      wsId: cleanWsId,
      orderIds: Array.isArray(orderIds) ? orderIds : [],
    },
    carrierLabel: 'GHN',
  });
}

export async function getGhtkConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/ghtk/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'GET',
    carrierLabel: 'GHTK',
  });
}

export async function saveGhtkConfig(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghtk/config', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'GHTK',
  });
}

export async function deleteGhtkConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/ghtk/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'DELETE',
    carrierLabel: 'GHTK',
  });
}

export async function refreshGhtkStores(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghtk/stores', {
    method: 'POST',
    body: { wsId: cleanWsId },
    carrierLabel: 'GHTK',
  });
}

export async function pushOrderToGhtk(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghtk/push-order', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'GHTK',
  });
}

export async function syncGhtkOrders(user, wsId, orderIds = []) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghtk/sync-orders', {
    method: 'POST',
    body: {
      wsId: cleanWsId,
      orderIds: Array.isArray(orderIds) ? orderIds : [],
    },
    carrierLabel: 'GHTK',
  });
}

export async function cancelGhtkOrder(user, wsId, orderId, trackingCode = '') {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghtk/cancel-order', {
    method: 'POST',
    body: { wsId: cleanWsId, orderId, ...(trackingCode ? { trackingCode } : {}) },
    carrierLabel: 'GHTK',
  });
}

export async function cancelGhnOrder(user, wsId, orderId, trackingCode = '') {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/ghn/cancel-order', {
    method: 'POST',
    body: { wsId: cleanWsId, orderId, ...(trackingCode ? { trackingCode } : {}) },
    carrierLabel: 'GHN',
  });
}

export async function cancelVtpOrder(user, wsId, orderId, trackingCode = '') {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/vtp/cancel-order', {
    method: 'POST',
    body: { wsId: cleanWsId, orderId, ...(trackingCode ? { trackingCode } : {}) },
    carrierLabel: 'Viettel Post',
  });
}

export async function getFoodAppConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/foodapp/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'GET',
    carrierLabel: 'Food App (GrabFood / ShopeeFood)',
  });
}

export async function saveFoodAppConfig(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/foodapp/config', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'Food App (GrabFood / ShopeeFood)',
  });
}

export async function deleteFoodAppConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/foodapp/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'DELETE',
    carrierLabel: 'Food App (GrabFood / ShopeeFood)',
  });
}

export async function syncFoodAppOrders(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  const body = Array.isArray(payload)
    ? { wsId: cleanWsId, orderIds: payload }
    : { ...(payload || {}), wsId: cleanWsId };
  return callCarrierApi(user, '/foodapp/sync-orders', {
    method: 'POST',
    body,
    carrierLabel: 'Food App (GrabFood / ShopeeFood)',
  });
}

export async function getPaymentGatewayConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/payment-gateway/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'GET',
    carrierLabel: 'Cổng thanh toán VietQR',
  });
}

export async function savePaymentGatewayConfig(user, wsId, payload = {}) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, '/payment-gateway/config', {
    method: 'POST',
    body: { ...(payload || {}), wsId: cleanWsId },
    carrierLabel: 'Cổng thanh toán VietQR',
  });
}

export async function deletePaymentGatewayConfig(user, wsId) {
  const cleanWsId = String(wsId || '').trim();
  if (!cleanWsId) throw new Error('Thiếu mã cửa hàng (wsId).');
  return callCarrierApi(user, `/payment-gateway/config?wsId=${encodeURIComponent(cleanWsId)}`, {
    method: 'DELETE',
    carrierLabel: 'Cổng thanh toán VietQR',
  });
}

// =========================================================================
// M4 Helpers (II.1 Rental Stock, II.2 Deadline Alerts, II.3 Public Booking)
// =========================================================================

export function isRentalStudioIndustry(preset) {
  const id = String(preset?.id || '').trim();
  const indCode = String(preset?.indCode || '').trim();
  if (id === 'wedding' || id === 'equipment_rental') return true;
  if (indCode === 'IND-368145' || indCode === 'IND-579240') return true;
  return Boolean(preset?.enableTicketFlow && preset?.isRentalIndustry);
}

export function computeRentalAvailability(products = [], orders = []) {
  const rentedByProductId = {};
  const rentedHoldersByProductId = {};

  (orders || []).forEach((o) => {
    if (!o || isSoftDeletedRecord(o)) return;
    if (o.status === 'refunded' || o.status === 'cancelled') return;
    if (o.shippingStatus === 'cancelled' || o.shippingStatus === 'returned') return;

    const rawTicketStatus = String(o.ticketStatus || '').trim();
    const hasTicketContext = Boolean(rawTicketStatus || o.returnDate || o.conditionNotes);
    if (!hasTicketContext) return;

    const effectiveTicketStatus = rawTicketStatus || 'received';
    if (!['received', 'processing', 'ready'].includes(effectiveTicketStatus)) return;

    const items = Array.isArray(o.items) ? o.items : [];
    items.forEach((it) => {
      if (!it) return;
      const pid = String(it.id || it.productId || '').trim();
      if (!pid) return;
      const qty = Math.max(0, Number(it.qty) || 0);
      if (qty <= 0) return;
      rentedByProductId[pid] = Math.round(((rentedByProductId[pid] || 0) + qty) * 10000) / 10000;
      if (!rentedHoldersByProductId[pid]) rentedHoldersByProductId[pid] = [];
      rentedHoldersByProductId[pid].push({
        orderId: o.id || '',
        customerName: o.customerName || 'Khách lẻ',
        customerPhone: o.customerPhone || '',
        qty,
        returnDate: o.returnDate || '',
        returnTime: o.returnTime || '',
        ticketStatus: effectiveTicketStatus,
      });
    });
  });

  const byProductId = {};
  (products || []).forEach((p) => {
    if (!p || !p.id) return;
    const totalOwned = Math.max(0, Number(p.stock ?? 0) || 0);
    const rentedQty = Math.max(0, Number(rentedByProductId[p.id] || 0));
    const availableQty = Math.max(0, Math.round((totalOwned - rentedQty) * 10000) / 10000);
    byProductId[p.id] = {
      totalOwned,
      rentedQty,
      availableQty,
      holders: rentedHoldersByProductId[p.id] || [],
    };
  });

  return {
    byProductId,
    rentedByProductId,
    rentedHoldersByProductId,
  };
}

function parseDeadlineParts(dateStr, timeStr = '') {
  const rawDate = String(dateStr || '').trim();
  if (!rawDate) return null;
  let y = 0;
  let m = 0;
  let d = 0;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(rawDate);
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(rawDate);
  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (dmyMatch) {
    d = Number(dmyMatch[1]);
    m = Number(dmyMatch[2]);
    y = Number(dmyMatch[3]);
  } else {
    return null;
  }
  const checkDt = new Date(y, m - 1, d);
  if (checkDt.getFullYear() !== y || checkDt.getMonth() !== m - 1 || checkDt.getDate() !== d) {
    return null;
  }
  const rawTime = String(timeStr || '').trim();
  const timeMatch = /^(\d{1,2}):(\d{2})/.exec(rawTime);
  if (timeMatch) {
    const hh = Number(timeMatch[1]);
    const mm = Number(timeMatch[2]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
    }
  }
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

export function getDeadlineAlertMeta(dateStr, timeStr = '', nowMs = Date.now()) {
  const dueMs = parseDeadlineParts(dateStr, timeStr);
  if (dueMs === null || !Number.isFinite(dueMs)) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  const refNow = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const diffMs = dueMs - refNow;
  if (diffMs < 0) {
    return { level: 'overdue', label: 'Trễ hạn', diffMs, dueMs };
  }
  if (diffMs <= 24 * 3600 * 1000) {
    return { level: 'due_soon', label: 'Sắp đến hạn', diffMs, dueMs };
  }
  return { level: 'normal', label: '', diffMs, dueMs };
}

export function getOrderDeadlineAlert(order, nowMs = Date.now()) {
  if (!order || isSoftDeletedRecord(order)) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  if (
    order.status === 'refunded' ||
    order.status === 'cancelled' ||
    order.shippingStatus === 'cancelled' ||
    order.shippingStatus === 'returned' ||
    order.ticketStatus === 'returned' ||
    order.ticketStatus === 'completed'
  ) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  if (!String(order.returnDate || '').trim()) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  return getDeadlineAlertMeta(order.returnDate, order.returnTime || '', nowMs);
}

export function getBookingDeadlineAlert(booking, nowMs = Date.now()) {
  if (!booking || isSoftDeletedRecord(booking)) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  const st = String(booking.status || 'confirmed').trim();
  if (['arrived', 'completed', 'cancelled'].includes(st)) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  const dateVal = booking.bookingDate || booking.dateStr || booking.date || '';
  if (!String(dateVal).trim()) {
    return { level: 'none', label: '', diffMs: null, dueMs: null };
  }
  const timeVal = booking.bookingTime || booking.timeStr || booking.time || '';
  return getDeadlineAlertMeta(dateVal, timeVal, nowMs);
}

export async function fetchPublicBookingInfo({ shopCode = '', shopSlug = '', date = '' } = {}) {
  const params = new URLSearchParams();
  if (String(shopCode || '').trim()) params.set('s', String(shopCode).trim());
  if (String(shopSlug || '').trim()) params.set('shop', String(shopSlug).trim());
  if (String(date || '').trim()) params.set('date', String(date).trim());
  const resp = await fetch(`/api/webapp/public-booking?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data?.error) {
    const code = data?.error || `HTTP_${resp.status}`;
    const err = new Error(code);
    err.code = code;
    throw err;
  }
  return data;
}

export async function submitPublicBooking(payload = {}) {
  const resp = await fetch('/api/webapp/public-booking', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data?.error) {
    const code = data?.error || `HTTP_${resp.status}`;
    const err = new Error(code);
    err.code = code;
    throw err;
  }
  return data;
}

// =========================================================================
// M5 Helpers (VI.1 Customer Care & Follow-Up, VI.4 Batch MFG & Branch Transfer, VI.6 Check-in)
// =========================================================================

function formatDmyFromDateObj(d) {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function normalizeFollowUpDateDmy(dateStr) {
  const raw = String(dateStr || '').trim();
  if (!raw) return '';
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(raw);
  let y = 0;
  let m = 0;
  let d = 0;
  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (dmyMatch) {
    d = Number(dmyMatch[1]);
    m = Number(dmyMatch[2]);
    y = Number(dmyMatch[3]);
  } else {
    return '';
  }
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
  return formatDmyFromDateObj(dt);
}

export function getCustomerFollowUpAlert(partner, nowOrOpts = Date.now(), dueDaysArg = 3) {
  if (!partner || partner.kind === 'supplier' || isSoftDeletedRecord(partner)) {
    return { level: 'none', label: '', diffDays: null, dateDisplay: '' };
  }
  const dateDisplay = normalizeFollowUpDateDmy(partner.nextFollowUpDate);
  if (!dateDisplay) {
    return { level: 'none', label: '', diffDays: null, dateDisplay: '' };
  }
  const opts = nowOrOpts && typeof nowOrOpts === 'object' ? nowOrOpts : null;
  const dueDays = opts && opts.dueDays !== undefined ? opts.dueDays : dueDaysArg;
  const [dd, mm, yyyy] = dateDisplay.split('/').map(Number);
  const targetStartMs = new Date(yyyy, mm - 1, dd, 0, 0, 0, 0).getTime();
  let todayStartMs;
  if (opts?.todayIso && /^\d{4}-\d{2}-\d{2}$/.test(String(opts.todayIso))) {
    const [ty, tm, td] = String(opts.todayIso).split('-').map(Number);
    todayStartMs = new Date(ty, tm - 1, td, 0, 0, 0, 0).getTime();
  } else {
    const rawMs = opts ? opts.nowMs : nowOrOpts;
    const refDate = new Date(Number.isFinite(Number(rawMs)) ? Number(rawMs) : Date.now());
    todayStartMs = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate(),
      0,
      0,
      0,
      0
    ).getTime();
  }
  const diffDays = Math.round((targetStartMs - todayStartMs) / 86400000);
  if (diffDays < 0) {
    return {
      level: 'overdue',
      label: `Quá hạn ${Math.abs(diffDays)} ngày`,
      diffDays,
      dateDisplay,
    };
  }
  if (diffDays === 0) {
    return { level: 'today', label: 'Hẹn hôm nay', diffDays: 0, dateDisplay };
  }
  if (diffDays <= Math.max(1, Number(dueDays) || 3)) {
    return {
      level: 'upcoming',
      label: diffDays === 1 ? 'Hẹn ngày mai' : `Còn ${diffDays} ngày`,
      diffDays,
      dateDisplay,
    };
  }
  return { level: 'normal', label: '', diffDays, dateDisplay };
}

export function buildFollowUpReminderMessage(partner = {}, shopName = '') {
  const cleanShop = String(shopName || '').trim();
  const custName = String(partner?.name || '').trim() || 'Anh/Chị';
  const dateDisplay = normalizeFollowUpDateDmy(partner?.nextFollowUpDate) || String(partner?.nextFollowUpDate || '').trim();
  const note = String(partner?.nextFollowUpNote || '').trim();
  const parts = [
    cleanShop
      ? `Chào ${custName}, ${cleanShop} xin nhắc lịch hẹn / tái khám`
      : `Chào ${custName}, cửa hàng xin nhắc lịch hẹn / tái khám`,
  ];
  if (dateDisplay) parts.push(`vào ngày ${dateDisplay}`);
  if (note) parts.push(`(${note})`);
  return `${parts.join(' ')}. Anh/chị phản hồi giúp tiệm để giữ khung giờ phù hợp nhé!`;
}

export async function saveCustomerFollowUp({
  user,
  wsId,
  partner,
  nextFollowUpDate = '',
  nextFollowUpNote = '',
  careNote = '',
  staffName = '',
  refOrderId = '',
  refBookingId = '',
  isDemoMode = false,
} = {}) {
  if (!partner?.id) throw new Error('PARTNER_REQUIRED');
  const normDate = String(nextFollowUpDate || '').trim()
    ? normalizeFollowUpDateDmy(nextFollowUpDate) || String(nextFollowUpDate).trim().slice(0, 20)
    : '';
  const cleanNote = String(nextFollowUpNote || '').trim().slice(0, 500);
  const cleanCareNote = String(careNote || '').trim().slice(0, 500);
  const now = new Date();
  const todayVn = formatDmyFromDateObj(now);
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const existingHistory = Array.isArray(partner.careHistory)
    ? partner.careHistory.filter((c) => c && typeof c === 'object')
    : [];
  const nextCareHistory = cleanCareNote
    ? [
        {
          id: generateRecordId('CAR'),
          dateStr: todayVn,
          timeStr,
          note: cleanCareNote,
          followUpDate: normDate,
          staffName: String(staffName || user?.displayName || '').trim(),
          ...(refOrderId ? { refOrderId: String(refOrderId) } : {}),
          ...(refBookingId ? { refBookingId: String(refBookingId) } : {}),
          createdAtMs: now.getTime(),
        },
        ...existingHistory,
      ].slice(0, 30)
    : existingHistory;

  const updatedPartner = {
    ...partner,
    nextFollowUpDate: normDate,
    nextFollowUpNote: cleanNote,
    careHistory: nextCareHistory,
    updatedAtStr: todayVn,
  };

  await saveWorkspaceSubdoc(wsId, 'partners', updatedPartner, {
    isDemoMode: Boolean(isDemoMode || !wsId || !user?.uid),
    isUpdate: true,
  });

  if (!isDemoMode && wsId && user?.uid) {
    const logId = generateRecordId('LOG');
    await setDoc(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
      id: logId,
      isDemo: false,
      action: 'UPDATE',
      module: 'Chăm sóc & Nhắc hẹn',
      summary: `Cập nhật lịch chăm sóc ${partner.name || partner.id}${normDate ? ` (Hẹn: ${normDate})` : ''}`,
      actorUid: user.uid,
      actorName: staffName || user.displayName || user.email || '',
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }

  return updatedPartner;
}

export function computeBranchStockTotal(branchStocks = {}) {
  if (!branchStocks || typeof branchStocks !== 'object') return 0;
  const total = Object.values(branchStocks).reduce(
    (sum, val) => sum + Math.max(0, Number(val) || 0),
    0
  );
  return Math.round(total * 10000) / 10000;
}

export function resolveProductBranchStocks(product = {}, defaultBranchId = 'KHO-100001') {
  const raw = product?.branchStocks;
  if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
    const clean = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!k) continue;
      clean[k] = Math.max(0, Math.round((Number(v) || 0) * 10000) / 10000);
    }
    if (Object.keys(clean).length > 0) return clean;
  }
  const fallbackBranch = String(defaultBranchId || 'KHO-100001').trim() || 'KHO-100001';
  return {
    [fallbackBranch]: Math.max(0, Math.round((Number(product?.stock) || 0) * 10000) / 10000),
  };
}

export function applyBranchTransferToProduct(
  product,
  { fromBranchId = '', toBranchId = '', qty = 0, defaultBranchId = 'KHO-100001' } = {}
) {
  const srcId = String(fromBranchId || '').trim();
  const dstId = String(toBranchId || '').trim();
  const transferQty = Math.round((Number(qty) || 0) * 10000) / 10000;
  if (!srcId || !dstId || srcId === dstId) {
    throw new Error('TRANSFER_SAME_BRANCH');
  }
  if (!Number.isFinite(transferQty) || transferQty <= 0) {
    throw new Error('TRANSFER_INVALID_QTY');
  }

  const branchStocks = resolveProductBranchStocks(product, defaultBranchId);
  const srcAvailable = Math.max(0, Number(branchStocks[srcId]) || 0);
  if (srcAvailable < transferQty) {
    throw new Error('INSUFFICIENT_BRANCH_STOCK');
  }

  const dstCurrent = Math.max(0, Number(branchStocks[dstId]) || 0);
  const nextBranchStocks = {
    ...branchStocks,
    [srcId]: Math.max(0, Math.round((srcAvailable - transferQty) * 10000) / 10000),
    [dstId]: Math.round((dstCurrent + transferQty) * 10000) / 10000,
  };

  return {
    branchStocks: nextBranchStocks,
    stock: computeBranchStockTotal(nextBranchStocks),
  };
}

export function applyBranchSaleToProduct(product, { branchId = '', qty = 0 } = {}) {
  const raw = product?.branchStocks;
  if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) {
    return null;
  }
  const cleanBranch = String(branchId || '').trim();
  if (!cleanBranch) return null;

  const clean = resolveProductBranchStocks(product, cleanBranch);
  let targetKey = '';
  if (Object.prototype.hasOwnProperty.call(clean, cleanBranch)) {
    targetKey = cleanBranch;
  } else if (cleanBranch === 'main') {
    if (Object.prototype.hasOwnProperty.call(clean, 'KHO-100001')) {
      targetKey = 'KHO-100001';
    } else {
      targetKey = Object.keys(clean)[0] || '';
    }
  } else {
    targetKey = cleanBranch;
  }
  if (!targetKey) return null;

  const deductQty = Math.max(0, Number(qty) || 0);
  const curBranchQty = Math.max(0, Number(clean[targetKey]) || 0);
  const nextBranchStocks = {
    ...clean,
    [targetKey]: Math.max(0, Math.round((curBranchQty - deductQty) * 10000) / 10000),
  };
  return {
    branchStocks: nextBranchStocks,
    stock: computeBranchStockTotal(nextBranchStocks),
  };
}

export function applyBranchRestoreToProduct(product, { branchId = '', qty = 0 } = {}) {
  const raw = product?.branchStocks;
  if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) {
    return null;
  }
  const cleanBranch = String(branchId || '').trim();
  if (!cleanBranch) return null;

  const clean = resolveProductBranchStocks(product, cleanBranch);
  let targetKey = '';
  if (Object.prototype.hasOwnProperty.call(clean, cleanBranch)) {
    targetKey = cleanBranch;
  } else if (cleanBranch === 'main') {
    if (Object.prototype.hasOwnProperty.call(clean, 'KHO-100001')) {
      targetKey = 'KHO-100001';
    } else {
      targetKey = Object.keys(clean)[0] || '';
    }
  } else {
    targetKey = cleanBranch;
  }
  if (!targetKey) return null;

  const addQty = Math.max(0, Number(qty) || 0);
  const curBranchQty = Math.max(0, Number(clean[targetKey]) || 0);
  const nextBranchStocks = {
    ...clean,
    [targetKey]: Math.round((curBranchQty + addQty) * 10000) / 10000,
  };
  return {
    branchStocks: nextBranchStocks,
    stock: computeBranchStockTotal(nextBranchStocks),
  };
}

export async function createBranchTransferTransaction({
  user,
  wsId,
  transferRecord = {},
  items = [],
  fromBranchId = '',
  toBranchId = '',
  fromBranchName = '',
  toBranchName = '',
  defaultBranchId = 'KHO-100001',
  isDemoMode = false,
} = {}) {
  const srcId = String(fromBranchId || transferRecord?.fromBranchId || '').trim();
  const dstId = String(toBranchId || transferRecord?.toBranchId || '').trim();
  if (!srcId || !dstId || srcId === dstId) {
    throw new Error('TRANSFER_SAME_BRANCH');
  }
  const cleanItems = (Array.isArray(items) ? items : [])
    .filter((it) => it && (it.productId || it.id) && Number(it.qty) > 0)
    .map((it) => ({
      productId: String(it.productId || it.id).trim(),
      productName: String(it.productName || it.name || 'Sản phẩm').trim(),
      unit: String(it.unit || 'Cái').trim(),
      qty: Math.round(Number(it.qty) * 10000) / 10000,
      unitCost: Math.max(0, Number(it.unitCost ?? it.cost ?? 0) || 0),
    }));
  if (cleanItems.length === 0) {
    throw new Error('TRANSFER_INVALID_QTY');
  }

  const trfId = String(transferRecord?.id || '').trim() || generateRecordId('TRF');
  const firstItem = cleanItems[0];
  const totalQty = Math.round(cleanItems.reduce((s, it) => s + it.qty, 0) * 10000) / 10000;
  const totalAmount = Math.round(cleanItems.reduce((s, it) => s + it.qty * it.unitCost, 0));
  const now = new Date();
  const dateStr = String(transferRecord?.date || formatDmyFromDateObj(now)).trim();
  const timeStr = String(transferRecord?.timeStr || now.toLocaleString('vi-VN')).trim();

  const savedRecord = {
    ...transferRecord,
    id: trfId,
    isDemo: false,
    active: true,
    status: 'active',
    stockRestored: false,
    slipType: 'CHUYEN_KHO',
    fromBranchId: srcId,
    toBranchId: dstId,
    fromBranchName: String(fromBranchName || srcId).trim(),
    toBranchName: String(toBranchName || dstId).trim(),
    warehouseId: dstId,
    branchId: dstId,
    warehouseName: `${String(fromBranchName || srcId).trim()} -> ${String(toBranchName || dstId).trim()}`,
    productId: firstItem.productId,
    productName: cleanItems.length > 1 ? `${firstItem.productName} (+${cleanItems.length - 1} mã)` : firstItem.productName,
    unit: firstItem.unit,
    qty: totalQty,
    deltaQty: 0,
    unitCost: firstItem.unitCost,
    totalAmount,
    items: cleanItems,
    supplier: `${String(fromBranchName || srcId).trim()} sang ${String(toBranchName || dstId).trim()}`,
    date: dateStr,
    timeStr,
    staffId: String(transferRecord?.staffId || user?.uid || ''),
  };

  if (isDemoMode || !wsId || !user?.uid) {
    const workingById = {};
    const touchedOrder = [];
    for (const it of cleanItems) {
      if (!workingById[it.productId]) {
        const prodObj = it._product || transferRecord?._productsById?.[it.productId] || { id: it.productId, stock: it.qty };
        workingById[it.productId] = { ...prodObj };
        touchedOrder.push(it.productId);
      }
      const res = applyBranchTransferToProduct(workingById[it.productId], {
        fromBranchId: srcId,
        toBranchId: dstId,
        qty: it.qty,
        defaultBranchId,
      });
      workingById[it.productId] = { ...workingById[it.productId], ...res };
    }
    const updatedProducts = touchedOrder.map((pid) => ({
      id: pid,
      branchStocks: workingById[pid].branchStocks,
      stock: workingById[pid].stock,
    }));
    return { record: savedRecord, updatedProducts };
  }

  const updatedProducts = [];
  await runTransaction(db, async (tx) => {
    const uniqueProdIds = Array.from(new Set(cleanItems.map((it) => it.productId)));
    const prodRefsById = new Map();
    const workingDocsById = new Map();
    for (const pid of uniqueProdIds) {
      const pRef = doc(db, 'webapp_workspaces', wsId, 'products', pid);
      const pSnap = await tx.get(pRef);
      if (!pSnap.exists()) {
        throw new Error('PRODUCT_NOT_FOUND');
      }
      prodRefsById.set(pid, pRef);
      workingDocsById.set(pid, { ...(pSnap.data() || {}) });
    }

    const finalStateById = new Map();
    for (const it of cleanItems) {
      const curState = workingDocsById.get(it.productId);
      const nextState = applyBranchTransferToProduct(curState, {
        fromBranchId: srcId,
        toBranchId: dstId,
        qty: it.qty,
        defaultBranchId,
      });
      workingDocsById.set(it.productId, { ...curState, ...nextState });
      finalStateById.set(it.productId, nextState);
    }

    for (const [pid, nextState] of finalStateById.entries()) {
      const pRef = prodRefsById.get(pid);
      tx.update(pRef, {
        branchStocks: nextState.branchStocks,
        stock: nextState.stock,
        updatedAt: serverTimestamp(),
      });
      updatedProducts.push({ id: pid, ...nextState });
    }

    tx.set(doc(db, 'webapp_workspaces', wsId, 'stock_ins', trfId), {
      ...savedRecord,
      createdAt: serverTimestamp(),
    });

    const logId = generateRecordId('LOG');
    tx.set(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
      id: logId,
      isDemo: false,
      action: 'CREATE',
      module: 'Điều chuyển kho CN',
      summary: `Phiếu chuyển ${trfId}: ${savedRecord.productName} (${totalQty}) từ ${savedRecord.fromBranchName} sang ${savedRecord.toBranchName}`,
      actorUid: user.uid,
      actorName: user.displayName || user.email || '',
      createdAt: serverTimestamp(),
    });
  });

  return { record: savedRecord, updatedProducts };
}

export async function checkInCustomerPackageTransaction({
  user,
  wsId,
  customer,
  packageId = '',
  staffId = '',
  staffName = '',
  branchId = '',
  branchName = '',
  note = '',
  isDemoMode = false,
} = {}) {
  if (!customer?.id) throw new Error('CUSTOMER_REQUIRED');
  const now = new Date();
  const todayIso = getTodayKey(now);
  const todayVn = formatDmyFromDateObj(now);
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  if (isDemoMode || !wsId || !user?.uid) {
    const res = recordSessionCheckIn(customer, packageId, {
      todayIso,
      timestampMs: now.getTime(),
      dateStr: todayVn,
      timeStr,
      staffId,
      staffName,
      branchId,
      branchName,
      note,
    });
    await saveWorkspaceSubdoc(wsId || 'demo', 'partners', res.nextCustomer, {
      isDemoMode: true,
      isUpdate: true,
    });
    return {
      customer: res.nextCustomer,
      updatedPkg: res.updatedPkg,
      checkInEntry: res.checkInEntry,
    };
  }

  const partnerRef = doc(db, 'webapp_workspaces', wsId, 'partners', customer.id);
  let txResult = null;

  await runTransaction(db, async (tx) => {
    const pSnap = await tx.get(partnerRef);
    const baseCustomer = pSnap.exists() ? { ...customer, ...pSnap.data(), id: customer.id } : customer;
    const res = recordSessionCheckIn(baseCustomer, packageId, {
      todayIso,
      timestampMs: now.getTime(),
      dateStr: todayVn,
      timeStr,
      staffId: staffId || user.uid,
      staffName: staffName || user.displayName || user.email || '',
      branchId,
      branchName,
      note,
    });

    if (pSnap.exists()) {
      tx.update(partnerRef, {
        sessionPackages: res.nextPackages,
        checkInLogs: res.nextCustomer.checkInLogs,
        lastCheckInAtStr: res.nextCustomer.lastCheckInAtStr,
        updatedAtStr: todayVn,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(partnerRef, {
        ...res.nextCustomer,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const logId = generateRecordId('LOG');
    tx.set(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
      id: logId,
      isDemo: false,
      action: 'UPDATE',
      module: 'Điểm danh Thẻ hội viên',
      summary: `Check-in ${res.checkInEntry.id}: ${res.nextCustomer.name || res.nextCustomer.id} • ${res.checkInEntry.packageName} (còn ${res.checkInEntry.remainingAfter}/${res.checkInEntry.totalSessions} buổi)`,
      actorUid: user.uid,
      actorName: staffName || user.displayName || user.email || '',
      createdAt: serverTimestamp(),
    });

    txResult = {
      customer: res.nextCustomer,
      updatedPkg: res.updatedPkg,
      checkInEntry: res.checkInEntry,
    };
  });

  return txResult;
}

// =========================================================================
// M6 Helpers: VI.2 Serial/Warranty Restore, VI.3 Contracts, VI.5 Sample Photo, VI.7 Delivery Batches
// =========================================================================

export const MAX_SAMPLE_IMAGE_CHARS = 60000;
export const MAX_ORDER_PAYLOAD_BYTES = 850000;

export function sanitizeSampleImageUrl(rawUrl = '', maxChars = MAX_SAMPLE_IMAGE_CHARS) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.length > maxChars) return '';
  if (!/^(https?:\/\/|data:image\/)/i.test(s)) return '';
  return s;
}

export function estimateOrderPayloadBytes(order = {}) {
  try {
    const json = JSON.stringify(order || {});
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length;
  } catch {
    return 0;
  }
}

export function validateOrderPayloadSize(order = {}, maxBytes = MAX_ORDER_PAYLOAD_BYTES) {
  const bytes = estimateOrderPayloadBytes(order);
  if (bytes > maxBytes) {
    const err = new Error('ORDER_PAYLOAD_TOO_LARGE');
    err.payloadBytes = bytes;
    throw err;
  }
  return bytes;
}

export function compressSampleImageToDataUrl(file, maxChars = MAX_SAMPLE_IMAGE_CHARS) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Không tìm thấy tệp ảnh mẫu được chọn.'));
      return;
    }
    if (typeof file.size === 'number' && file.size > 5 * 1024 * 1024) {
      reject(new Error('Ảnh mẫu vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn 5MB.'));
      return;
    }
    if (file.type && !String(file.type).toLowerCase().startsWith('image/')) {
      reject(new Error('Định dạng ảnh mẫu không hợp lệ. Vui lòng chọn JPG, PNG hoặc WEBP.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const encodeAt = (targetMax, quality) => {
            const safeW = Math.max(1, img.width || 1);
            const safeH = Math.max(1, img.height || 1);
            const scale = Math.min(1, targetMax / Math.max(safeW, safeH));
            const w = Math.max(1, Math.round(safeW * scale));
            const h = Math.max(1, Math.round(safeH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            return canvas.toDataURL('image/jpeg', quality);
          };

          const attempts = [
            [420, 0.72],
            [360, 0.65],
            [300, 0.6],
            [260, 0.55],
            [220, 0.5],
            [180, 0.45],
            [140, 0.4],
          ];
          let best = '';
          for (const [sz, q] of attempts) {
            const cand = encodeAt(sz, q);
            best = cand;
            if (cand.length <= maxChars) {
              resolve(cand);
              return;
            }
          }
          if (best && best.length <= maxChars) {
            resolve(best);
          } else {
            reject(new Error('Ảnh mẫu sau khi nén vẫn vượt giới hạn 60KB. Vui lòng chọn ảnh nhẹ hơn.'));
          }
        } catch {
          reject(new Error('Không thể nén ảnh mẫu này. Vui lòng thử ảnh JPG hoặc PNG.'));
        }
      };
      img.onerror = () => reject(new Error('Trình duyệt không đọc được ảnh mẫu này.'));
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh mẫu từ máy.'));
    reader.readAsDataURL(file);
  });
}

export async function updateOrderTicketStatusTransaction({
  wsId,
  order,
  nextTicketStatus,
  products = [],
  isDemoMode = false,
} = {}) {
  if (!order?.id || !nextTicketStatus) return { ok: false, updatedProducts: [] };
  const isReturning = nextTicketStatus === 'returned';
  const items = Array.isArray(order.items) ? order.items : [];

  if (isDemoMode || !wsId) {
    const updatedProducts = [];
    if (isReturning) {
      const byId = Object.fromEntries((products || []).map((p) => [p.id, p]));
      const touched = new Map();
      items.forEach((it) => {
        if (!it?.id || !byId[it.id]) return;
        const curProd = touched.get(it.id) || byId[it.id];
        if (!Array.isArray(curProd.serials) || curProd.serials.length === 0) return;
        const { nextSerials, restoredCodes } = restoreSerials(curProd.serials, {
          codes: Array.isArray(it.selectedSerials) ? it.selectedSerials : [],
          orderId: order.id,
          fromStatuses: ['rented'],
        });
        if (restoredCodes.length > 0) {
          touched.set(it.id, { ...curProd, serials: nextSerials });
        }
      });
      touched.forEach((p, id) => {
        updatedProducts.push({ id, serials: p.serials });
      });
    }
    return { ok: true, updatedProducts };
  }

  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', order.id);
  const updatedProducts = [];

  await runTransaction(db, async (tx) => {
    const oSnap = await tx.get(orderRef);
    const curOrder = oSnap.exists() ? oSnap.data() || {} : order;
    const curItems = Array.isArray(curOrder.items) ? curOrder.items : items;

    if (isReturning && curItems.length > 0) {
      const snapMap = new Map();
      for (const it of curItems) {
        if (it?.id && !snapMap.has(it.id)) {
          const pRef = doc(db, 'webapp_workspaces', wsId, 'products', it.id);
          const pSnap = await tx.get(pRef);
          snapMap.set(it.id, { pRef, pSnap });
        }
      }

      const workingSerials = {};
      const serialsTouched = new Set();
      curItems.forEach((it) => {
        if (!it?.id) return;
        const entry = snapMap.get(it.id);
        if (!entry?.pSnap?.exists()) return;
        const pData = entry.pSnap.data() || {};
        const curSerials = workingSerials[it.id] ?? (Array.isArray(pData.serials) ? pData.serials : []);
        if (curSerials.length === 0) return;
        const { nextSerials, restoredCodes } = restoreSerials(curSerials, {
          codes: Array.isArray(it.selectedSerials) ? it.selectedSerials : [],
          orderId: curOrder.id || order.id,
          fromStatuses: ['rented'],
        });
        if (restoredCodes.length > 0) {
          workingSerials[it.id] = nextSerials;
          serialsTouched.add(it.id);
        }
      });

      for (const pid of serialsTouched) {
        const entry = snapMap.get(pid);
        if (entry?.pRef) {
          tx.update(entry.pRef, {
            serials: workingSerials[pid],
            updatedAt: serverTimestamp(),
          });
          updatedProducts.push({ id: pid, serials: workingSerials[pid] });
        }
      }
    }

    tx.set(
      orderRef,
      {
        ticketStatus: nextTicketStatus,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  return { ok: true, updatedProducts };
}

export const CONTRACT_PROGRESS_STAGES = [
  { id: 'deposit', label: 'Đặt cọc' },
  { id: 'in_progress', label: 'Đang thực hiện' },
  { id: 'acceptance', label: 'Nghiệm thu' },
  { id: 'completed', label: 'Tất toán / Hoàn tất' },
];

export function normalizeContractMilestones(rawList = []) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((m) => m && typeof m === 'object' && (String(m.name || '').trim() || Number(m.amount) > 0))
    .map((m, idx) => ({
      id: String(m.id || `MS-${idx + 1}`).trim(),
      name: String(m.name || `Đợt ${idx + 1}`).trim().slice(0, 120),
      amount: Math.max(0, Math.round(Number(m.amount) || 0)),
      dueDate: String(m.dueDate || '').trim().slice(0, 20),
      status: m.status === 'paid' ? 'paid' : 'pending',
      paidAt: String(m.paidAt || '').trim(),
      paidDateStr: String(m.paidDateStr || '').trim(),
      txnId: String(m.txnId || '').trim(),
      paymentMethod: String(m.paymentMethod || '').trim(),
    }));
}

export function buildDefaultContractMilestones(total = 0, paidDeposit = 0) {
  const safeTotal = Math.max(0, Math.round(Number(total) || 0));
  const safeDeposit = Math.max(0, Math.min(safeTotal, Math.round(Number(paidDeposit) || 0)));
  const c1 = safeDeposit > 0 ? safeDeposit : Math.round(safeTotal * 0.3);
  const c2 = Math.round(safeTotal * 0.4);
  const c3 = Math.max(0, safeTotal - c1 - c2);
  return [
    {
      id: 'MS-1',
      name: 'Đặt cọc',
      amount: c1,
      dueDate: '',
      status: safeDeposit > 0 ? 'paid' : 'pending',
      paidAt: safeDeposit > 0 ? new Date().toISOString() : '',
      paidDateStr: safeDeposit > 0 ? formatDmyFromDateObj(new Date()) : '',
      txnId: '',
      paymentMethod: safeDeposit > 0 ? 'cash' : '',
    },
    { id: 'MS-2', name: 'Đợt 1', amount: c2, dueDate: '', status: 'pending', paidAt: '', paidDateStr: '', txnId: '', paymentMethod: '' },
    { id: 'MS-3', name: 'Nghiệm thu / Tất toán', amount: c3, dueDate: '', status: 'pending', paidAt: '', paidDateStr: '', txnId: '', paymentMethod: '' },
  ].filter((m) => m.amount > 0 || safeTotal === 0);
}

export async function updateOrderContractProgress({
  user,
  wsId,
  orderId,
  progressStage = '',
  contractMilestones = [],
  isDemoMode = false,
} = {}) {
  if (!orderId) return null;
  const cleanMilestones = normalizeContractMilestones(contractMilestones);
  const cleanStage = String(progressStage || '').trim().slice(0, 64);
  const patch = {
    contractMilestones: cleanMilestones,
    ...(cleanStage ? { progressStage: cleanStage } : {}),
  };
  if (!isDemoMode && wsId) {
    await updateOrderDetails(wsId, orderId, patch);
    if (user?.uid) {
      const logId = generateRecordId('LOG');
      await setDoc(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
        id: logId,
        isDemo: false,
        action: 'UPDATE',
        module: 'Hợp đồng & Tiến độ',
        summary: `Cập nhật tiến độ hợp đồng ${orderId}${cleanStage ? ` (${cleanStage})` : ''}`,
        actorUid: user.uid,
        actorName: user.displayName || user.email || '',
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  }
  return patch;
}

export async function recordContractMilestonePayment({
  user,
  wsId,
  order,
  milestoneId,
  paymentMethod = 'cash',
  accountLabel = '',
  collectorName = '',
  linkedDebtIds = [],
  isDemoMode = false,
} = {}) {
  if (!order?.id || !milestoneId) throw new Error('MILESTONE_REQUIRED');
  const now = new Date();
  const todayIso = getTodayKey(now);
  const todayVn = formatDmyFromDateObj(now);
  const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const txnId = generateRecordId('TXN');
  const logId = generateRecordId('LOG');
  const resolvedAccountLabel =
    accountLabel ||
    (paymentMethod === 'vietqr' || paymentMethod === 'qr' || paymentMethod === 'bank'
      ? 'Tài khoản VietQR chính'
      : 'Tiền mặt tại két');

  const computeNextOrderState = (baseOrder) => {
    const curMilestones = normalizeContractMilestones(baseOrder.contractMilestones || []);
    const targetIdx = curMilestones.findIndex((m) => m.id === milestoneId);
    if (targetIdx < 0) throw new Error('MILESTONE_NOT_FOUND');
    const targetMs = curMilestones[targetIdx];
    if (targetMs.status === 'paid') throw new Error('MILESTONE_ALREADY_PAID');
    const payAmountRaw = Math.max(0, Math.round(Number(targetMs.amount) || 0));
    if (payAmountRaw <= 0) throw new Error('MILESTONE_INVALID_AMOUNT');

    const orderTotal = Math.max(0, Math.round(Number(baseOrder.total) || 0));
    const appliedDeposit = Math.max(
      0,
      Math.min(orderTotal, Math.round(Number(baseOrder.depositApplied) || 0))
    );
    const prevPaid = Math.max(0, Math.round(Number(baseOrder.paidAmount) || 0));
    const remainingCollectible = Math.max(
      0,
      orderTotal - Math.min(orderTotal, prevPaid + appliedDeposit)
    );
    const effectivePayAmount = Math.min(payAmountRaw, remainingCollectible);

    const nextMilestones = curMilestones.map((m, idx) =>
      idx === targetIdx
        ? {
            ...m,
            status: 'paid',
            paidAmount: effectivePayAmount,
            paidAt: now.toISOString(),
            paidDateStr: todayVn,
            txnId,
            paymentMethod,
          }
        : m
    );
    const nextPaid = Math.min(Math.max(0, orderTotal - appliedDeposit), prevPaid + effectivePayAmount);
    const nextDebt = Math.max(0, orderTotal - Math.min(orderTotal, nextPaid + appliedDeposit));
    const allPaid = nextMilestones.every((m) => m.status === 'paid');
    const paidCount = nextMilestones.filter((m) => m.status === 'paid').length;
    const curStage = baseOrder.progressStage || 'deposit';
    const nextProgressStage =
      allPaid || nextDebt <= 0
        ? 'completed'
        : curStage === 'deposit' && paidCount >= 2
        ? 'in_progress'
        : curStage;

    return {
      targetMs,
      payAmount: effectivePayAmount,
      nextMilestones,
      nextPaid,
      nextDebt,
      nextStatus: nextDebt <= 0 ? 'paid' : 'unpaid',
      nextProgressStage,
    };
  };

  const buildTxnEntry = (baseOrder, targetMs, payAmount) => ({
    id: txnId,
    isDemo: false,
    active: true,
    type: 'in',
    source: 'contract_milestone',
    includeInPnl: false,
    category: 'Thu tiền hợp đồng / theo đợt',
    categoryId: 'CAT-HOP-DONG',
    accountId:
      paymentMethod === 'vietqr' || paymentMethod === 'qr' || paymentMethod === 'bank'
        ? 'bank'
        : 'cash',
    accountLabel: resolvedAccountLabel,
    paymentMethod,
    title: `Thu ${targetMs.name} — Hợp đồng ${baseOrder.id}`,
    partnerType: 'customer',
    partnerId: baseOrder.customerId || '',
    partner: baseOrder.customerName || baseOrder.customerPhone || 'Khách hợp đồng',
    phone: baseOrder.customerPhone || '',
    refOrderId: baseOrder.id,
    orderId: baseOrder.id,
    milestoneId: targetMs.id,
    milestoneName: targetMs.name,
    collectorName: String(collectorName || user?.displayName || 'Thu ngân').trim(),
    staffId: user?.uid || '',
    branchId: baseOrder.branchId || '',
    amount: payAmount,
    date: todayIso,
    dateStr: todayVn,
    time: timeHm,
  });

  if (isDemoMode || !wsId || !user?.uid) {
    const state = computeNextOrderState(order);
    const txnEntry = buildTxnEntry(order, state.targetMs, state.payAmount);
    const updatedOrder = {
      ...order,
      contractMilestones: state.nextMilestones,
      paidAmount: state.nextPaid,
      debtAmount: state.nextDebt,
      status: state.nextStatus,
      progressStage: state.nextProgressStage,
    };
    return {
      order: updatedOrder,
      txnEntry,
      debtUpdates: [],
      logEntry: {
        id: logId,
        action: 'UPDATE',
        module: 'Hợp đồng & Tiến độ',
        summary: `Thu ${state.targetMs.name} (${state.payAmount}đ) đơn ${order.id}`,
      },
    };
  }

  let preDiscoveredDebtIds = Array.isArray(linkedDebtIds) ? [...linkedDebtIds] : [];
  if (preDiscoveredDebtIds.length === 0) {
    try {
      const cbSnap = await getDocs(
        query(
          collection(db, 'webapp_workspaces', wsId, 'cashbook'),
          where('refOrderId', '==', order.id),
          limit(10)
        )
      );
      cbSnap?.docs?.forEach((d) => {
        const data = d.data() || {};
        if (data.type === 'debt' && data.active !== false && data.status !== 'cancelled') {
          preDiscoveredDebtIds.push(d.id);
        }
      });
    } catch {}
  }
  const uniqueDebtIds = Array.from(new Set(preDiscoveredDebtIds.filter(Boolean)));

  const orderRef = doc(db, 'webapp_workspaces', wsId, 'orders', order.id);
  const txnRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId);
  const logRef = doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId);
  let resultPayload = null;

  await runTransaction(db, async (tx) => {
    const oSnap = await tx.get(orderRef);
    const baseOrder = oSnap.exists() ? { ...order, ...oSnap.data(), id: order.id } : order;
    const state = computeNextOrderState(baseOrder);

    const debtSnaps = [];
    for (const dId of uniqueDebtIds) {
      const dRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', dId);
      const dSnap = await tx.get(dRef);
      if (dSnap.exists()) {
        debtSnaps.push({ dId, dRef, data: dSnap.data() || {} });
      }
    }

    const partnerRef = baseOrder.customerId
      ? doc(db, 'webapp_workspaces', wsId, 'partners', baseOrder.customerId)
      : null;
    const partnerSnap = partnerRef ? await tx.get(partnerRef) : null;

    tx.set(
      orderRef,
      {
        contractMilestones: state.nextMilestones,
        paidAmount: state.nextPaid,
        debtAmount: state.nextDebt,
        status: state.nextStatus,
        progressStage: state.nextProgressStage,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    const txnEntry = buildTxnEntry(baseOrder, state.targetMs, state.payAmount);
    tx.set(txnRef, {
      ...txnEntry,
      createdAt: serverTimestamp(),
    });

    let remainingPayToReduceDebt = state.payAmount;
    const debtUpdates = [];
    for (const ds of debtSnaps) {
      if (ds.data.type !== 'debt' || ds.data.active === false || ds.data.status === 'paid') continue;
      if (remainingPayToReduceDebt <= 0) break;
      const curDebtAmt = Math.max(0, Number(ds.data.amount) || 0);
      const reduceAmt = Math.min(curDebtAmt, remainingPayToReduceDebt);
      const nextDebtAmt = Math.max(0, curDebtAmt - reduceAmt);
      remainingPayToReduceDebt -= reduceAmt;
      const debtPatch =
        nextDebtAmt <= 0
          ? {
              amount: 0,
              status: 'paid',
              active: false,
              settledByTxnId: txnId,
              updatedAt: serverTimestamp(),
            }
          : {
              amount: nextDebtAmt,
              updatedAt: serverTimestamp(),
            };
      tx.update(ds.dRef, debtPatch);
      debtUpdates.push({
        id: ds.dId,
        amount: nextDebtAmt,
        remainingAmount: nextDebtAmt,
        paidAmount: Math.max(0, Number(ds.data.paidAmount || 0) + reduceAmt),
        status: nextDebtAmt <= 0 ? 'paid' : 'open',
      });
    }

    if (partnerRef && partnerSnap?.exists()) {
      const curPartnerDebt = Math.max(0, Number(partnerSnap.data()?.debtBalance) || 0);
      if (curPartnerDebt > 0) {
        tx.update(partnerRef, {
          debtBalance: Math.max(0, curPartnerDebt - state.payAmount),
          updatedAtStr: todayVn,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const logEntry = {
      id: logId,
      isDemo: false,
      action: 'UPDATE',
      module: 'Hợp đồng & Tiến độ',
      summary: `Thu ${state.targetMs.name} (${state.payAmount}đ) hợp đồng ${baseOrder.id} • Còn nợ ${state.nextDebt}đ`,
      actorUid: user.uid,
      actorName: collectorName || user.displayName || user.email || '',
      createdAt: serverTimestamp(),
    };
    tx.set(logRef, logEntry);

    resultPayload = {
      order: {
        ...baseOrder,
        contractMilestones: state.nextMilestones,
        paidAmount: state.nextPaid,
        debtAmount: state.nextDebt,
        status: state.nextStatus,
        progressStage: state.nextProgressStage,
      },
      txnEntry,
      debtUpdates,
      logEntry,
    };
  });

  return resultPayload;
}

export async function recordOrderDeliveryBatch({
  user,
  wsId,
  order,
  batch = {},
  isDemoMode = false,
} = {}) {
  if (!order?.id) throw new Error('ORDER_REQUIRED');
  const progress = computeOrderDeliveryProgress(order);
  const incomingItems = Array.isArray(batch.items) ? batch.items : [];
  const cleanBatchItems = incomingItems
    .filter((it) => it && Number(it.qty) > 0)
    .map((it) => {
      const pid = String(it.productId || it.id || '').trim();
      const varNameLow = String(it.variantName || it.variantId || '').trim().toLowerCase();
      const variantKey = varNameLow ? `${pid}::${varNameLow}` : '';
      const progItem =
        (variantKey ? progress.itemProgress.find((p) => p.key === variantKey) : null) ||
        (varNameLow
          ? progress.itemProgress.find(
              (p) =>
                p.productId === pid &&
                String(p.variantName || '').trim().toLowerCase() === varNameLow
            )
          : null) ||
        (!varNameLow ? progress.itemProgress.find((p) => p.productId === pid) : null) ||
        progress.itemProgress.find((p) => p.productId === pid);
      const maxAllow = progItem ? progItem.remainingQty : Math.max(0, Number(it.qty) || 0);
      const clampedQty = Math.min(maxAllow, Math.round(Number(it.qty) * 10000) / 10000);
      return {
        productId: pid,
        name: String(it.name || progItem?.name || 'Sản phẩm').trim(),
        ...(it.variantName ? { variantName: String(it.variantName) } : {}),
        qty: clampedQty,
      };
    })
    .filter((it) => it.qty > 0);

  if (cleanBatchItems.length === 0) {
    throw new Error('DELIVERY_BATCH_EMPTY');
  }

  const existingBatches = Array.isArray(order.deliveryBatches) ? order.deliveryBatches : [];
  const nextBatchNo = existingBatches.length + 1;
  const now = new Date();
  const newBatch = {
    id: String(batch.id || '').trim() || generateRecordId('DLV'),
    batchNo: nextBatchNo,
    date: String(batch.date || formatDmyFromDateObj(now)).trim(),
    driverName: String(batch.driverName || '').trim().slice(0, 120),
    note: String(batch.note || '').trim().slice(0, 500),
    items: cleanBatchItems,
    createdAtMs: now.getTime(),
  };
  const nextBatches = [...existingBatches, newBatch];
  const nextProgress = computeOrderDeliveryProgress({ ...order, deliveryBatches: nextBatches });
  const nextShippingStatus = nextProgress.isFullyDelivered
    ? 'completed'
    : order.shippingStatus === 'cancelled' || order.shippingStatus === 'returned'
    ? order.shippingStatus
    : 'shipping';

  const patch = {
    deliveryBatches: nextBatches,
    shippingStatus: nextShippingStatus,
  };

  if (!isDemoMode && wsId) {
    await updateOrderDetails(wsId, order.id, patch);
    if (user?.uid) {
      const logId = generateRecordId('LOG');
      await setDoc(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
        id: logId,
        isDemo: false,
        action: 'UPDATE',
        module: 'Giao hàng nhiều đợt',
        summary: `Đợt ${nextBatchNo} (${newBatch.id}) đơn ${order.id}: giao ${cleanBatchItems.reduce((s, x) => s + x.qty, 0)} SP`,
        actorUid: user.uid,
        actorName: user.displayName || user.email || '',
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  return {
    batch: newBatch,
    deliveryBatches: nextBatches,
    progress: nextProgress,
    shippingStatus: nextShippingStatus,
  };
}

// ===============================================================
// PHASE VII — Industry-Specific Core Toggle Helpers (VII.1 -> VII.5)
// ===============================================================

export const GOLD_PURITY_OPTIONS = ['9999', '999', '750', '610', '18K', '14K'];

export function formatGoldWeightLabel(goldWeightChi) {
  const val = Math.round((Number(goldWeightChi) || 0) * 1000) / 1000;
  if (val <= 0) return '';
  return `${val} chỉ`;
}

export function computeLaundryLineTotal(weightKg, pricePerKg) {
  const kg = Math.max(0, Number(weightKg) || 0);
  const price = Math.max(0, Number(pricePerKg) || 0);
  return Math.round(kg * price);
}

export function computeUtilityMeterReading(raw = {}) {
  const electricStart = Math.max(0, Number(raw.electricStart) || 0);
  const electricEnd = Math.max(0, Number(raw.electricEnd) || 0);
  const electricRate = Math.max(0, Math.round(Number(raw.electricRate) || 0));
  const waterStart = Math.max(0, Number(raw.waterStart) || 0);
  const waterEnd = Math.max(0, Number(raw.waterEnd) || 0);
  const waterRate = Math.max(0, Math.round(Number(raw.waterRate) || 0));
  const monthKey = String(raw.monthKey || getMonthKey()).trim().slice(0, 16);

  if (electricEnd < electricStart) {
    return {
      valid: false,
      error: 'Chỉ số điện mới không được nhỏ hơn chỉ số điện cũ.',
      electricStart,
      electricEnd,
      electricUsage: 0,
      electricRate,
      electricAmount: 0,
      waterStart,
      waterEnd,
      waterUsage: 0,
      waterRate,
      waterAmount: 0,
      totalAmount: 0,
      monthKey,
    };
  }
  if (waterEnd < waterStart) {
    return {
      valid: false,
      error: 'Chỉ số nước mới không được nhỏ hơn chỉ số nước cũ.',
      electricStart,
      electricEnd,
      electricUsage: 0,
      electricRate,
      electricAmount: 0,
      waterStart,
      waterEnd,
      waterUsage: 0,
      waterRate,
      waterAmount: 0,
      totalAmount: 0,
      monthKey,
    };
  }

  const electricUsage = Math.round((electricEnd - electricStart) * 100) / 100;
  const waterUsage = Math.round((waterEnd - waterStart) * 100) / 100;
  const electricAmount = Math.round(electricUsage * electricRate);
  const waterAmount = Math.round(waterUsage * waterRate);
  const totalAmount = electricAmount + waterAmount;

  return {
    valid: true,
    error: '',
    electricStart,
    electricEnd,
    electricUsage,
    electricRate,
    electricAmount,
    waterStart,
    waterEnd,
    waterUsage,
    waterRate,
    waterAmount,
    totalAmount,
    monthKey,
  };
}

export async function saveCustomerUtilityMeterReading({
  user,
  wsId,
  partner,
  orderId = '',
  reading = {},
  isDemoMode = false,
} = {}) {
  if (!partner?.id) throw new Error('PARTNER_REQUIRED');
  const computed = computeUtilityMeterReading(reading);
  if (!computed.valid) throw new Error(computed.error || 'INVALID_UTILITY_READING');
  const now = new Date();
  const dateStr = formatDmyFromDateObj(now);
  const entry = {
    id: String(reading.id || '').trim() || generateRecordId('UTR'),
    orderId: String(orderId || '').trim(),
    dateStr,
    monthKey: computed.monthKey,
    electricStart: computed.electricStart,
    electricEnd: computed.electricEnd,
    electricUsage: computed.electricUsage,
    electricRate: computed.electricRate,
    electricAmount: computed.electricAmount,
    waterStart: computed.waterStart,
    waterEnd: computed.waterEnd,
    waterUsage: computed.waterUsage,
    waterRate: computed.waterRate,
    waterAmount: computed.waterAmount,
    totalAmount: computed.totalAmount,
    createdAtMs: now.getTime(),
  };

  const prevList = Array.isArray(partner.utilityMeterReadings)
    ? partner.utilityMeterReadings.filter((r) => r && typeof r === 'object')
    : [];
  const nextList = [entry, ...prevList.filter((r) => r.id !== entry.id)].slice(0, 36);
  const updatedPartner = {
    ...partner,
    utilityMeterReadings: nextList,
    updatedAtStr: dateStr,
  };

  await saveWorkspaceSubdoc(wsId, 'partners', updatedPartner, {
    isDemoMode: Boolean(isDemoMode || !wsId || !user?.uid),
    isUpdate: true,
  });

  if (!isDemoMode && wsId && user?.uid) {
    const logId = generateRecordId('LOG');
    await setDoc(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
      id: logId,
      isDemo: false,
      action: 'UPDATE',
      module: 'Chốt chỉ số Điện – Nước',
      summary: `Chốt điện nước ${partner.name || partner.id} (${computed.monthKey}): ${computed.totalAmount}đ`,
      actorUid: user.uid,
      actorName: user.displayName || user.email || '',
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }

  return { partner: updatedPartner, entry };
}

export function normalizeCustomerVehicles(rawList = []) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((v) => v && typeof v === 'object' && String(v.plate || '').trim())
    .map((v, idx) => ({
      id: String(v.id || `VEH-${idx + 1}`).trim(),
      plate: String(v.plate || '').trim().toUpperCase().slice(0, 24),
      model: String(v.model || '').trim().slice(0, 100),
      currentOdoKm: Math.max(0, Math.round(Number(v.currentOdoKm) || 0)),
      nextServiceOdoKm: Math.max(0, Math.round(Number(v.nextServiceOdoKm) || 0)),
      nextServiceDate: normalizeFollowUpDateDmy(v.nextServiceDate) || String(v.nextServiceDate || '').trim().slice(0, 20),
      note: String(v.note || '').trim().slice(0, 300),
    }));
}

export async function saveCustomerVehicles({
  user,
  wsId,
  partner,
  vehicles = [],
  isDemoMode = false,
} = {}) {
  if (!partner?.id) throw new Error('PARTNER_REQUIRED');
  const cleanVehicles = normalizeCustomerVehicles(vehicles);
  const dateStr = formatDmyFromDateObj(new Date());
  const updatedPartner = {
    ...partner,
    vehicles: cleanVehicles,
    updatedAtStr: dateStr,
  };

  await saveWorkspaceSubdoc(wsId, 'partners', updatedPartner, {
    isDemoMode: Boolean(isDemoMode || !wsId || !user?.uid),
    isUpdate: true,
  });

  if (!isDemoMode && wsId && user?.uid) {
    const logId = generateRecordId('LOG');
    await setDoc(doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId), {
      id: logId,
      isDemo: false,
      action: 'UPDATE',
      module: 'Hồ sơ xe & Bảo dưỡng',
      summary: `Cập nhật ${cleanVehicles.length} xe cho ${partner.name || partner.id}`,
      actorUid: user.uid,
      actorName: user.displayName || user.email || '',
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }

  return updatedPartner;
}

export function getVehicleMaintenanceAlerts(partners = [], nowOrOpts = Date.now(), dueDays = 7) {
  const list = [];
  (partners || []).forEach((p) => {
    if (!p || p.kind === 'supplier' || isSoftDeletedRecord(p)) return;
    const vehicles = normalizeCustomerVehicles(p.vehicles || []);
    vehicles.forEach((veh) => {
      if (!veh.nextServiceDate) return;
      const alert = getCustomerFollowUpAlert(
        {
          ...p,
          nextFollowUpDate: veh.nextServiceDate,
        },
        nowOrOpts,
        dueDays
      );
      if (alert.level === 'overdue' || alert.level === 'today' || alert.level === 'upcoming') {
        list.push({
          partner: p,
          vehicle: veh,
          alert,
        });
      }
    });
  });
  list.sort((a, b) => (a.alert.diffDays ?? 99) - (b.alert.diffDays ?? 99));
  return list;
}

export async function createTripManifestTransaction({
  user,
  wsId,
  manifestId = '',
  driverName = '',
  vehiclePlate = '',
  routeName = '',
  dateStr = '',
  orderIds = [],
  tripExpenses = {},
  note = '',
  branchId = '',
  isDemoMode = false,
} = {}) {
  const cleanOrderIds = Array.from(new Set((Array.isArray(orderIds) ? orderIds : []).filter(Boolean)));
  if (cleanOrderIds.length === 0) throw new Error('TRIP_ORDERS_REQUIRED');

  const tripManifestId = String(manifestId || '').trim().toUpperCase() || generateRecordId('TRP');
  const cleanDriver = String(driverName || '').trim().slice(0, 120);
  const cleanPlate = String(vehiclePlate || '').trim().toUpperCase().slice(0, 32);
  const cleanRoute = String(routeName || '').trim().slice(0, 150);
  const cleanNote = String(note || '').trim().slice(0, 500);
  const fuel = Math.max(0, Math.round(Number(tripExpenses?.fuel) || 0));
  const toll = Math.max(0, Math.round(Number(tripExpenses?.toll) || 0));
  const other = Math.max(0, Math.round(Number(tripExpenses?.other) || 0));
  const totalExpenses = fuel + toll + other;

  const now = new Date();
  const todayIso = getTodayKey(now);
  const todayVn = String(dateStr || '').trim() || formatDmyFromDateObj(now);
  const timeHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const orderPatch = {
    tripManifestId,
    ...(cleanDriver ? { tripDriverName: cleanDriver } : {}),
    ...(cleanPlate ? { tripVehiclePlate: cleanPlate } : {}),
    ...(cleanRoute ? { tripRouteName: cleanRoute } : {}),
  };

  const txnEntry =
    totalExpenses > 0
      ? {
          id: generateRecordId('TXN'),
          isDemo: false,
          active: true,
          type: 'out',
          source: 'trip_manifest',
          includeInPnl: true,
          category: 'Chi phí vận tải / Chuyến xe',
          categoryId: 'CAT-CHI-VAN-TAI',
          accountId: 'cash',
          accountLabel: 'Tiền mặt tại két',
          paymentMethod: 'cash',
          tripManifestId,
          driverName: cleanDriver,
          vehiclePlate: cleanPlate,
          routeName: cleanRoute,
          orderIds: cleanOrderIds.slice(0, 50),
          tripExpenses: { fuel, toll, other },
          title: `Chi phí chuyến ${tripManifestId}${cleanRoute ? ` (${cleanRoute})` : ''}`,
          partnerType: 'other',
          partner: cleanDriver || cleanPlate || 'Tài xế chuyến xe',
          collectorName: String(user?.displayName || 'Quản lý').trim(),
          staffId: user?.uid || '',
          branchId: branchId || '',
          amount: totalExpenses,
          note:
            cleanNote ||
            `Dầu: ${fuel}đ • Cầu đường: ${toll}đ • Khác: ${other}đ (${cleanOrderIds.length} vận đơn)`,
          date: todayIso,
          dateStr: todayVn,
          time: timeHm,
        }
      : null;

  const logId = generateRecordId('LOG');
  const logEntry = {
    id: logId,
    isDemo: false,
    action: 'CREATE',
    module: 'Bảng kê chuyến xe',
    summary: `Lập chuyến ${tripManifestId} (${cleanOrderIds.length} vận đơn${totalExpenses > 0 ? `, chi phí ${totalExpenses}đ` : ''})`,
    actorUid: user?.uid || '',
    actorName: user?.displayName || user?.email || '',
  };

  if (!isDemoMode && wsId && user?.uid) {
    const batch = writeBatch(db);
    cleanOrderIds.forEach((oid) => {
      const oRef = doc(db, 'webapp_workspaces', wsId, 'orders', oid);
      batch.set(
        oRef,
        {
          ...orderPatch,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    });
    if (txnEntry) {
      const tRef = doc(db, 'webapp_workspaces', wsId, 'cashbook', txnEntry.id);
      batch.set(tRef, {
        ...txnEntry,
        createdAt: serverTimestamp(),
      });
    }
    const lRef = doc(db, 'webapp_workspaces', wsId, 'audit_logs', logId);
    batch.set(lRef, {
      ...logEntry,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  }

  return {
    tripManifestId,
    totalExpenses,
    orderIds: cleanOrderIds,
    orderPatch,
    txnEntry,
    logEntry,
  };
}

// =========================================================================
// Unified TCK-XXXXXX Support & Auto Error Ticket Helpers (XV.1 - XV.3)
// =========================================================================

const SUPPORT_TICKET_CATEGORY_LABELS = {
  bug_save_load: 'Lỗi không lưu / treo tải',
  bug_data_sync: 'Lệch số / lệch kho',
  bug_shipping: 'Lỗi kết nối ĐVVC',
  feature_feedback: 'Đánh giá tuần & Góp ý cải tiến',
};

const VALID_TICKET_SOURCES = new Set([
  'one_tap_error',
  'error_boundary',
  'pos_drawer',
  'chat_center',
]);

export async function createSupportErrorTicket({
  user,
  wsId = '',
  workspace = null,
  shopBrand = null,
  preset = null,
  roleMode = 'owner',
  ticketCategory = 'bug_save_load',
  subject = '',
  description = '',
  errorRecord = null,
  screenshotDataUrl = '',
  source = 'one_tap_error',
  attachLatestError = true,
} = {}) {
  if (!user?.uid) {
    throw new Error('AUTH_REQUIRED');
  }

  const effectiveErr =
    errorRecord && typeof errorRecord === 'object'
      ? errorRecord
      : attachLatestError
      ? getLatestSessionError()
      : null;

  const nowMs = Date.now();
  const ticketId = `TCK-${String(Math.floor(100000 + Math.random() * 900000))}`;
  const msgId = `MSG-${String(nowMs).slice(-6)}`;
  const cleanCategory = SUPPORT_TICKET_CATEGORY_LABELS[ticketCategory]
    ? ticketCategory
    : 'bug_save_load';
  const catLabel = SUPPORT_TICKET_CATEGORY_LABELS[cleanCategory];
  const cleanSource = VALID_TICKET_SOURCES.has(source) ? source : 'one_tap_error';
  const safeRoleMode = ['owner', 'manager', 'staff', 'guest'].includes(roleMode)
    ? roleMode
    : 'owner';

  const resolvedWsId = String(wsId || effectiveErr?.wsId || '').trim().slice(0, 128);
  const shopCodeVal = String(workspace?.shopCode || effectiveErr?.shopCode || '')
    .trim()
    .slice(0, 32);
  const shopNameVal = String(
    shopBrand?.shopName || workspace?.shopName || effectiveErr?.shopName || ''
  )
    .trim()
    .slice(0, 200);
  const contactPhoneVal = String(
    workspace?.phone || shopBrand?.phone || effectiveErr?.customerPhone || ''
  )
    .trim()
    .slice(0, 40);
  const contactEmailVal = String(
    formatUserIdentity(user?.email) || effectiveErr?.customerEmail || ''
  )
    .trim()
    .slice(0, 150);
  const senderName =
    String(formatUserIdentity(user?.displayName || user?.email) || 'Chủ cửa hàng')
      .trim()
      .slice(0, 120) || 'Chủ cửa hàng';
  const currentHost =
    typeof window !== 'undefined' && window.location
      ? String(window.location.host || '').slice(0, 120)
      : String(effectiveErr?.currentHost || '').slice(0, 120);
  const resolvedAppVersion = String(effectiveErr?.appVersion || CORE_VERSION || 'v2.1.1').slice(
    0,
    32
  );

  const hasErrContent = Boolean(
    effectiveErr &&
      (effectiveErr.rawError ||
        effectiveErr.friendlyError ||
        effectiveErr.action ||
        effectiveErr.tab)
  );
  const parsedHttpStatus = Number(effectiveErr?.httpStatus);
  const validHttpStatus =
    Number.isInteger(parsedHttpStatus) && parsedHttpStatus >= 100 && parsedHttpStatus <= 599
      ? Math.floor(parsedHttpStatus)
      : null;

  const errorContext = hasErrContent
    ? {
        rawError: String(effectiveErr.rawError || effectiveErr.friendlyError || '')
          .trim()
          .slice(0, 1000),
        friendlyError: String(effectiveErr.friendlyError || '').trim().slice(0, 300),
        stack: String(effectiveErr.stack || '').trim().slice(0, 800),
        tab: String(effectiveErr.tab || '').trim().slice(0, 64),
        action: String(effectiveErr.action || '').trim().slice(0, 100),
        httpStatus: validHttpStatus,
        timestampMs:
          Number.isFinite(Number(effectiveErr.timestampMs)) && Number(effectiveErr.timestampMs) > 0
            ? Math.floor(Number(effectiveErr.timestampMs))
            : nowMs,
      }
    : null;

  const fingerprint = String(
    effectiveErr?.fingerprint ||
      (errorContext
        ? computeErrorFingerprint({
            category: effectiveErr?.category || 'runtime',
            action: errorContext.action,
            tab: errorContext.tab,
            httpStatus: errorContext.httpStatus,
            rawError: errorContext.rawError,
          })
        : '')
  )
    .trim()
    .slice(0, 128);

  const cleanScreenshot = sanitizeScreenshotDataUrl(
    screenshotDataUrl || effectiveErr?.screenshotDataUrl || '',
    250000
  );

  const rawSubjectText = String(subject || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  const rawDescText = String(description || '').trim();
  const autoIssueTitle =
    rawSubjectText ||
    (errorContext
      ? errorContext.friendlyError || errorContext.rawError || 'Sự cố kỹ thuật'
      : rawDescText || 'Yêu cầu hỗ trợ kỹ thuật');
  const encodedSubject = (
    autoIssueTitle.startsWith('[') ? autoIssueTitle : `[${catLabel}] ${autoIssueTitle}`
  )
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 240);

  const contextLines = [
    rawDescText || (errorContext ? errorContext.friendlyError || errorContext.rawError : autoIssueTitle),
    `[Ngữ cảnh: ${shopNameVal || 'Cửa hàng'}${shopCodeVal ? ` (${shopCodeVal})` : ''} • Ngành: ${preset?.name || workspace?.industry || 'core'} • Vai trò: ${safeRoleMode} • Phiên bản: ${resolvedAppVersion}${currentHost ? ` • Nguồn: ${currentHost}` : ''}]`,
  ];
  const fullMessageText = contextLines.filter(Boolean).join('\n\n').slice(0, 2000);

  // Primary path: POST /api/webapp/support-tickets (persists + sends Admin alert email)
  if (typeof user.getIdToken === 'function' && typeof fetch === 'function') {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      const token = await user.getIdToken();
      const apiBody = {
        ticketId,
        wsId: resolvedWsId,
        shopCode: shopCodeVal,
        shopName: shopNameVal,
        contactPhone: contactPhoneVal,
        contactEmail: contactEmailVal,
        roleMode: safeRoleMode,
        appVersion: resolvedAppVersion,
        currentHost,
        ticketCategory: cleanCategory,
        subject: encodedSubject,
        description: fullMessageText,
        source: cleanSource,
        ...(fingerprint ? { fingerprint } : {}),
        ...(errorContext ? { errorContext } : {}),
        ...(cleanScreenshot ? { screenshotDataUrl: cleanScreenshot } : {}),
      };
      const resp = await fetch('/api/webapp/support-tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(apiBody),
        ...(controller ? { signal: controller.signal } : {}),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.ok !== false) {
        return {
          ok: true,
          ticketId: data?.ticketId || ticketId,
          ticket: data?.ticket || null,
          emailSent: Boolean(data?.emailSent),
          emailSuppressed: Boolean(data?.emailSuppressed),
          via: 'api',
        };
      }
      if (resp.status === 401) {
        throw new Error('AUTH_REQUIRED');
      }
      if (resp.status === 400) {
        const apiErr = new Error(data?.message || data?.error || 'HTTP_400');
        apiErr.status = 400;
        apiErr.code = data?.error || '';
        throw apiErr;
      }
      // 404/405/5xx fall through cleanly to Firestore fallback
    } catch (apiErr) {
      if (apiErr?.message === 'AUTH_REQUIRED' || apiErr?.status === 400) {
        throw apiErr;
      }
      // Network/local dev without backend rewrite: fallback to Firestore setDoc
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Fallback path: Direct Firestore write (with permission-denied stripped retry)
  const basePayload = {
    id: ticketId,
    uid: user.uid,
    wsId: resolvedWsId,
    shopCode: shopCodeVal,
    shopName: shopNameVal,
    contactPhone: contactPhoneVal,
    contactEmail: contactEmailVal,
    roleMode: safeRoleMode,
    appVersion: resolvedAppVersion,
    subject: encodedSubject,
    status: 'Mới tiếp nhận',
    messages: [
      {
        id: msgId,
        senderRole: 'customer',
        senderName,
        text: fullMessageText,
        createdAtMs: nowMs,
      },
    ],
    lastMessageAtMs: nowMs,
    lastSenderRole: 'customer',
    unreadByAdmin: true,
    unreadByCustomer: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const fullPayload = {
    ...basePayload,
    ticketCategory: cleanCategory,
    ...(currentHost ? { currentHost } : {}),
    source: cleanSource,
    ...(fingerprint ? { fingerprint } : {}),
    ...(errorContext ? { errorContext } : {}),
    ...(cleanScreenshot ? { screenshotDataUrl: cleanScreenshot } : {}),
  };

  try {
    await withActionTimeout(
      setDoc(doc(db, 'webapp_support_tickets', ticketId), fullPayload),
      { timeoutMs: 20000, action: 'create_support_ticket', tab: errorContext?.tab || 'support' }
    );
  } catch (primaryErr) {
    const codeStr = String(primaryErr?.code || primaryErr?.message || '').toLowerCase();
    if (codeStr.includes('permission') || codeStr.includes('insufficient')) {
      const errSummary = errorContext
        ? `\n\n[Lỗi kỹ thuật: ${errorContext.tab || 'app'}/${errorContext.action || 'unknown'} • ${errorContext.rawError.slice(0, 240)}]`
        : '';
      const strippedText = `${fullMessageText}${errSummary}`.slice(0, 2000);
      await withActionTimeout(
        setDoc(doc(db, 'webapp_support_tickets', ticketId), {
          ...basePayload,
          subject: encodedSubject.slice(0, 200),
          messages: [
            {
              ...basePayload.messages[0],
              text: strippedText,
            },
          ],
        }),
        { timeoutMs: 20000, action: 'create_support_ticket_fallback', tab: errorContext?.tab || 'support' }
      );
    } else {
      throw primaryErr;
    }
  }

  return {
    ok: true,
    ticketId,
    ticket: fullPayload,
    emailSent: false,
    emailSuppressed: false,
    via: 'firestore',
  };
}

export async function replySupportTicket({
  ticketId,
  user,
  wsId = '',
  senderName = '',
  text = '',
  existingMessages = null,
  currentStatus = '',
} = {}) {
  if (!user?.uid) {
    throw new Error('AUTH_REQUIRED');
  }
  const cleanTicketId = String(ticketId || '').trim();
  const cleanText = String(text || '').trim().slice(0, 2000);
  if (!cleanTicketId || !cleanText) {
    throw new Error('EMPTY_REPLY');
  }

  const nowMs = Date.now();
  const cleanSenderName =
    String(senderName || formatUserIdentity(user?.displayName || user?.email) || 'Chủ cửa hàng')
      .trim()
      .slice(0, 120) || 'Chủ cửa hàng';

  const nextMsg = {
    id: `MSG-${String(nowMs).slice(-6)}`,
    senderRole: 'customer',
    senderName: cleanSenderName,
    text: cleanText,
    createdAtMs: nowMs,
  };

  let prevMessages = Array.isArray(existingMessages) ? existingMessages : null;
  let prevStatus = String(currentStatus || '').trim();
  const ticketRef = doc(db, 'webapp_support_tickets', cleanTicketId);

  try {
    if (!prevMessages || !prevStatus) {
      const snap = await getDoc(ticketRef);
      if (snap.exists()) {
        const d = snap.data() || {};
        if (!prevMessages) prevMessages = Array.isArray(d.messages) ? d.messages : [];
        if (!prevStatus) prevStatus = String(d.status || 'Mới tiếp nhận');
      }
    }
    const nextStatus =
      prevStatus === 'Đã hoàn tất' ? 'Mới tiếp nhận' : prevStatus || 'Mới tiếp nhận';

    await setDoc(
      ticketRef,
      {
        messages: [...(prevMessages || []), nextMsg],
        status: nextStatus,
        lastMessageAtMs: nowMs,
        lastSenderRole: 'customer',
        unreadByAdmin: true,
        unreadByCustomer: false,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return {
      ok: true,
      ticketId: cleanTicketId,
      message: nextMsg,
      status: nextStatus,
      via: 'firestore',
    };
  } catch (err) {
    const codeStr = String(err?.code || err?.message || '').toLowerCase();
    if (
      (codeStr.includes('permission') || codeStr.includes('insufficient')) &&
      typeof user.getIdToken === 'function' &&
      typeof fetch === 'function'
    ) {
      const token = await user.getIdToken();
      const resp = await fetch('/api/webapp/support-tickets/reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ticketId: cleanTicketId,
          wsId: String(wsId || '').trim(),
          senderName: cleanSenderName,
          text: cleanText,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.ok !== false) {
        return {
          ok: true,
          ticketId: cleanTicketId,
          message: data?.message || nextMsg,
          status: data?.status || 'Mới tiếp nhận',
          via: 'api',
        };
      }
      throw new Error(data?.message || data?.error || `HTTP_${resp.status}`);
    }
    throw err;
  }
}
