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
import { isDemoRecord, isDemoRecordId } from './setupProgress';
import { isCleanVietnameseMessage, translateAppError } from './errorMessages';
import { applySessionCheckoutToPackages } from './sessionPackages';
import {
  addOrMergeLot,
  deductLotsFefo,
  deductVariantStock,
  hasTrackedVariantStocks,
  normalizeExpiryIso,
  restoreVariantStock,
  reverseLotAllocations,
  sumVariantStocks,
} from './inventoryLots';

export const CORE_VERSION = 'v2.1.0';
export const DEFAULT_VERSIONS = {
  coreVersion: CORE_VERSION,
  industryVersions: {},
  releaseHistory: [],
};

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
  let wsId = getWorkspaceId(user.uid, ind);
  let wsRef = doc(db, 'webapp_workspaces', wsId);
  let snap = await getDoc(wsRef);

  // If user arrives with a new L1 ID (e.g. retail_general) or default fallback that doesn't exist yet,
  // check legacy workspaces AND any existing workspace owned by this user before creating a new empty one.
  const legacySources = LEGACY_INDUSTRY_MIGRATION_SOURCES[rawInd] || [];
  let isCurrentEmptyAutoSeed = !snap.exists();
  if (!isCurrentEmptyAutoSeed && !snap.data()?.demoCleared) {
    try {
      const ordersCheck = await getDocs(query(collection(db, 'webapp_workspaces', wsId, 'orders'), limit(1)));
      isCurrentEmptyAutoSeed = ordersCheck.empty;
    } catch {
      isCurrentEmptyAutoSeed = false;
    }
  }
  if (isCurrentEmptyAutoSeed && !options?.forceNewWorkspace) {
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
    version: '2.1.0',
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
  preferredOrderId = '',
  autoQrRef = '',
  vietqrStatus = '',
  onResult = null,
}) {
  const monthKey = getMonthKey();
  const usageId = `${user.uid}_${APP_ID}_${monthKey}`;
  const usageRef = doc(db, 'webapp_usage', usageId);
  const isDeliveryMode = orderMode === 'delivery';
  const prefix = isDeliveryMode || channel || carrier || trackingCode ? (isDeliveryMode ? 'POS' : 'DH') : 'POS';
  const cleanPreferredId = String(preferredOrderId || '').trim().toUpperCase();
  const fallbackOrderId = `${prefix}-${Date.now().toString().slice(-6)}`;
  const candidateOrderId = /^(POS|DH)-\d{6}$/.test(cleanPreferredId) ? cleanPreferredId : fallbackOrderId;
  let orderId = candidateOrderId;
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
      let freshSeq = (Date.now() + 1) % 1000000;
      let freshId = `${prefix}-${String(freshSeq).padStart(6, '0')}`;
      if (freshId === candidateOrderId) {
        freshId = `${prefix}-${String((freshSeq + 7) % 1000000).padStart(6, '0')}`;
      }
      orderId = freshId;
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
    const lotsTouched = new Set();
    const variantsTouched = new Set();
    const itemLotAllocations = cartItems.map(() => []);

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
    });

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
        const nextStock =
          variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
            ? sumVariantStocks(nextVariants)
            : Math.max(0, Math.round((curStock - deductQty) * 10000) / 10000);
        const productUpdate = {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        };
        if (variantsTouched.has(targetId)) productUpdate.variants = nextVariants;
        if (lotsTouched.has(targetId)) productUpdate.lots = workingLots[targetId];
        tx.update(entry.pRef, productUpdate);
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
    const resolvedDebtAmount =
      paymentMethod === 'debt'
        ? Math.max(0, Number(debtAmount) > 0 ? Math.min(netAfterDeposit, Number(debtAmount)) : netAfterDeposit)
        : Math.max(0, Number(debtAmount) || 0);
    const paidPortion =
      paymentMethod === 'debt'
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
    const cleanTicketStatus = ['received', 'processing', 'ready', 'returned'].includes(
      String(ticketStatus || '').trim()
    )
      ? String(ticketStatus).trim()
      : '';
    const cleanReturnDate = String(returnDate || '').trim().slice(0, 20);
    const cleanReturnTime = String(returnTime || '').trim().slice(0, 10);
    const cleanConditionNotes = String(conditionNotes || '').trim().slice(0, 500);

    tx.set(orderRef, {
      id: orderId,
      isDemo: false,
      orderMode: orderMode || (isDeliveryMode ? 'delivery' : 'standard'),
      items: cartItems.map((it, idx) => {
        const allocs = itemLotAllocations[idx];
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
          ...(it.isSessionRedeem ? { isSessionRedeem: true } : {}),
          ...(it.sessionPackageId ? { sessionPackageId: String(it.sessionPackageId) } : {}),
        };
      }),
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
      ...(cleanAutoQrRef ? { qrBankRef: cleanAutoQrRef } : {}),
      ...(cleanVietqrStatus ? { vietqrStatus: cleanVietqrStatus } : {}),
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
      tx.update(partnerRef, {
        totalSpent: increment(Math.max(0, Number(totals.total) || 0)),
        ...(resolvedDebtAmount > 0 ? { debtBalance: increment(resolvedDebtAmount) } : {}),
        loyaltyPoints: loyaltyBalanceAfter,
        ...(sessionPackageSummary.length > 0 ? { sessionPackages: nextPackages } : {}),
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
  });

  await markActivatedTelemetry(user.uid);
  onResult?.(txOutcome);
  return orderId;
}

export async function incrementProActionUsage(user) {
  if (!user?.uid) return { ok: false, skipped: true };
  const monthKey = getMonthKey();
  const usageId = `${user.uid}_${APP_ID}_${monthKey}`;
  const usageRef = doc(db, 'webapp_usage', usageId);
  await runTransaction(db, async (tx) => {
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
  });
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
    const isInboundLotSlip = record.slipType === 'NHAP' || record.slipType === 'SAN_XUAT';
    const rawLotCode = String(record.lotCode || '').trim();
    const rawExpiryIso = normalizeExpiryIso(record.expiryDate || '');
    const hasLotInput = isInboundLotSlip && Number(deltaQty || 0) > 0 && Boolean(rawLotCode || rawExpiryIso);

    tx.set(stockInRef, {
      ...record,
      ...(rawLotCode ? { lotCode: rawLotCode } : {}),
      ...(rawExpiryIso ? { expiryDate: rawExpiryIso } : {}),
      isDemo: record.isDemo !== undefined ? record.isDemo : false,
      status: record.status || 'active',
      stockRestored: false,
      debtEntryId: debtEntry?.id || record.debtEntryId || '',
      paidTxnEntryId: paidTxnEntry?.id || record.paidTxnEntryId || '',
      branchId: record.warehouseId || 'KHO-100001',
      staffId: record.staffId || user.uid,
      createdAt: serverTimestamp(),
    });

    if (targetSnap.exists()) {
      const existingData = targetSnap.data() || {};
      const nextLots = hasLotInput
        ? addOrMergeLot(existingData.lots || [], {
            lotCode: rawLotCode,
            expiryDate: rawExpiryIso,
            qty: Number(deltaQty || 0),
            cost: costVal,
            stockInId: record.id,
          })
        : null;
      tx.update(targetProdRef, {
        stock: nextStock,
        ...(isInboundLotSlip ? { cost: costVal } : {}),
        ...(nextLots ? { trackExpiry: true, lots: nextLots } : {}),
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
      tx.set(
        targetProdRef,
        {
          id: target.id,
          isDemo: target.isDemo !== undefined ? target.isDemo : false,
          name: target.name || target.displayName || 'Sản phẩm',
          category: target.category || 'Sản phẩm',
          price: Number(target.price) || 0,
          cost: record.slipType === 'NHAP' ? costVal : Number(target.cost) || 0,
          stock: nextStock,
          ...(nextLots ? { trackExpiry: true, lots: nextLots } : {}),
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
  });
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
      const nextStock = computeStockCancelReversal(curRecord, prodData.stock || 0);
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
      tx.update(prodRef, {
        stock: nextStock,
        ...(nextLots ? { lots: nextLots } : {}),
        updatedAt: serverTimestamp(),
      });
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
      const workingLots = {};
      const workingVariants = {};
      const lotsTouched = new Set();
      const variantsTouched = new Set();

      curOrder.items.forEach((item) => {
        if (!item || item.isSessionRedeem) return;
        const targetId = item.id;
        const pData = targetId ? productDocsMap[targetId] : null;
        if (!pData) return;
        const itemQty = Math.max(0, Number(item.qty) || 0);
        const useRecipeOnSale =
          Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';
        if (
          Array.isArray(item.lotAllocations) &&
          item.lotAllocations.length > 0 &&
          (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0))
        ) {
          const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
          workingLots[targetId] = reverseLotAllocations(curLots, item.lotAllocations);
          lotsTouched.add(targetId);
        }
        if (itemQty > 0 && (item.variantId || item.variantName)) {
          const curVariants = workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
          if (hasTrackedVariantStocks(curVariants)) {
            workingVariants[targetId] = restoreVariantStock(curVariants, item.variantId || item.variantName, itemQty);
            variantsTouched.add(targetId);
          }
        }
      });

      for (const [targetId, addQty] of Object.entries(additions)) {
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          const pData = entry.pSnap.data() || {};
          const curStock = Number(pData.stock || 0);
          const nextVariants = variantsTouched.has(targetId) ? workingVariants[targetId] : pData.variants;
          const nextStock =
            variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
              ? sumVariantStocks(nextVariants)
              : Math.round((curStock + addQty) * 10000) / 10000;
          const productUpdate = {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          };
          if (variantsTouched.has(targetId)) productUpdate.variants = nextVariants;
          if (lotsTouched.has(targetId)) productUpdate.lots = workingLots[targetId];
          tx.update(entry.pRef, productUpdate);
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

    const snapMap = new Map();
    const productDocsMap = {};
    let additions = {};

    if (shouldRestoreStock) {
      for (const item of curOrder.items) {
        if (item?.id && !snapMap.has(item.id)) {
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

    if (shouldRestoreStock) {
      const workingLots = {};
      const workingVariants = {};
      const lotsTouched = new Set();
      const variantsTouched = new Set();

      curOrder.items.forEach((item) => {
        if (!item || item.isSessionRedeem) return;
        const targetId = item.id;
        const pData = targetId ? productDocsMap[targetId] : null;
        if (!pData) return;
        const itemQty = Math.max(0, Number(item.qty) || 0);
        const useRecipeOnSale =
          Array.isArray(pData.recipe) && pData.recipe.length > 0 && pData.deductMode !== 'finished';
        if (
          Array.isArray(item.lotAllocations) &&
          item.lotAllocations.length > 0 &&
          (!useRecipeOnSale || (Array.isArray(pData.lots) && pData.lots.length > 0))
        ) {
          const curLots = workingLots[targetId] ?? (Array.isArray(pData.lots) ? pData.lots : []);
          workingLots[targetId] = reverseLotAllocations(curLots, item.lotAllocations);
          lotsTouched.add(targetId);
        }
        if (itemQty > 0 && (item.variantId || item.variantName)) {
          const curVariants = workingVariants[targetId] ?? (Array.isArray(pData.variants) ? pData.variants : []);
          if (hasTrackedVariantStocks(curVariants)) {
            workingVariants[targetId] = restoreVariantStock(curVariants, item.variantId || item.variantName, itemQty);
            variantsTouched.add(targetId);
          }
        }
      });

      for (const [targetId, addQty] of Object.entries(additions)) {
        const entry = snapMap.get(targetId);
        if (entry?.pSnap?.exists()) {
          const pData = entry.pSnap.data() || {};
          const curStock = Number(pData.stock || 0);
          const nextVariants = variantsTouched.has(targetId) ? workingVariants[targetId] : pData.variants;
          const nextStock =
            variantsTouched.has(targetId) && hasTrackedVariantStocks(nextVariants)
              ? sumVariantStocks(nextVariants)
              : Math.round((curStock + addQty) * 10000) / 10000;
          const productUpdate = {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          };
          if (variantsTouched.has(targetId)) productUpdate.variants = nextVariants;
          if (lotsTouched.has(targetId)) productUpdate.lots = workingLots[targetId];
          tx.update(entry.pRef, productUpdate);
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
  await setDoc(ref, payload, { merge: true });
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
  await setDoc(
    ref,
    {
      active: false,
      status: 'cancelled',
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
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
  await runTransaction(db, async (tx) => {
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
  });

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

async function callCarrierApi(user, path, { method = 'GET', body, carrierLabel = 'Viettel Post' } = {}) {
  if (!user || typeof user.getIdToken !== 'function') {
    throw new Error(`Vui lòng đăng nhập lại để sử dụng kết nối ${carrierLabel}.`);
  }
  const token = await user.getIdToken();
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  const fetchOpts = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOpts.body = JSON.stringify(body);
  }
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
    throw err;
  }
  return data;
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
