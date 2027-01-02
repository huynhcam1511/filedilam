import { DEFAULT_SIZE_BOM_MULTIPLIERS } from './fnbHelpers.js';

export const APP_ID = 'pos';

export function formatUserIdentity(rawValue) {
  if (rawValue === null || rawValue === undefined) return '';
  const trimmed = String(rawValue).trim();
  if (!trimmed) return '';
  if (/@phone\.filedilam\.vn$/i.test(trimmed)) {
    return trimmed.replace(/@phone\.filedilam\.vn$/i, '').trim();
  }
  return trimmed;
}

export function getTierDisplayName(tier = 'free') {
  const key = String(tier || 'free').trim().toLowerCase();
  const displayMap = {
    free: 'Miễn phí',
    go: 'Cơ bản',
    plus: 'Nâng cao',
    starter: 'Nâng cao',
    pro: 'Chuyên nghiệp',
    lifetime_plus: 'Nâng cao Trọn đời',
    lifetime_pro: 'Chuyên nghiệp Trọn đời',
    lifetime: 'Chuyên nghiệp Trọn đời',
  };
  return displayMap[key] || 'Miễn phí';
}

export const PLAN_PRICING = {
  free: 0,
  go: 29000,
  plus: 49000,
  pro: 99000,
};
export const USAGE_WARNING_THRESHOLD_PCT = 80;
export const EXPIRY_WARNING_DAYS = 7;

export const TRIAL_FAIR_USE_DAYS = 7;

export const PLAN_LIMITS = {
  free: {
    label: 'Free (0đ • Khởi đầu)',
    maxProducts: 200,
    monthlyOrders: 1500,
    weeklyOrders: -1,
    maxStaff: 1,
    maxManagers: 0,
    maxBranches: 1,
    maxWarehouses: 1,
    maxOwnerDevices: 3,
    maxStaffDevices: 1,
    maxDevices: 4,
    monthlyProActions: 30,
    historyDaysLimit: 30,
    shiftsPayroll: true,
    codReconcile: false,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: false,
    gpsLock: false,
    auditLog: false,
  },
  lifetime_plus: {
    label: 'Plus Trọn đời (4 Quản lý & 10 Nhân viên)',
    maxProducts: 2000,
    monthlyOrders: 8000,
    weeklyOrders: -1,
    maxStaff: 14,
    maxManagers: 4,
    maxBranches: 1,
    maxWarehouses: 2,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: 18,
    monthlyProActions: 200,
    historyDaysLimit: 365,
    shiftsPayroll: true,
    codReconcile: true,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: true,
    gpsLock: false,
    auditLog: false,
  },
  lifetime_pro: {
    label: 'Pro Trọn đời (5 Chi nhánh, 8 Quản lý & 30 Nhân viên)',
    maxProducts: 5000,
    monthlyOrders: 20000,
    weeklyOrders: -1,
    maxStaff: 38,
    maxManagers: 8,
    maxBranches: 5,
    maxWarehouses: 5,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: -1,
    monthlyProActions: -1,
    historyDaysLimit: -1,
    shiftsPayroll: true,
    codReconcile: true,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: true,
    gpsLock: true,
    auditLog: true,
  },
  lifetime: {
    label: 'Pro Trọn đời (5 Chi nhánh, 8 Quản lý & 30 Nhân viên)',
    maxProducts: 5000,
    monthlyOrders: 20000,
    weeklyOrders: -1,
    maxStaff: 38,
    maxManagers: 8,
    maxBranches: 5,
    maxWarehouses: 5,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: -1,
    monthlyProActions: -1,
    historyDaysLimit: -1,
    shiftsPayroll: true,
    codReconcile: true,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: true,
    gpsLock: true,
    auditLog: true,
  },
  go: {
    label: 'Go (29k/tháng • 4 Nhân viên)',
    maxProducts: 600,
    monthlyOrders: 4000,
    weeklyOrders: -1,
    maxStaff: 4,
    maxManagers: 0,
    maxBranches: 1,
    maxWarehouses: 1,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: 8,
    monthlyProActions: 80,
    historyDaysLimit: 90,
    shiftsPayroll: true,
    codReconcile: false,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: false,
    gpsLock: false,
    auditLog: false,
  },
  plus: {
    label: 'Plus (49k/tháng • 4 Quản lý & 10 Nhân viên)',
    maxProducts: 2000,
    monthlyOrders: 8000,
    weeklyOrders: -1,
    maxStaff: 14,
    maxManagers: 4,
    maxBranches: 1,
    maxWarehouses: 2,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: 18,
    monthlyProActions: 200,
    historyDaysLimit: 365,
    shiftsPayroll: true,
    codReconcile: true,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: true,
    gpsLock: false,
    auditLog: false,
  },
  starter: {
    label: 'Plus (49k/tháng • 4 Quản lý & 10 Nhân viên)',
    maxProducts: 2000,
    monthlyOrders: 8000,
    weeklyOrders: -1,
    maxStaff: 14,
    maxManagers: 4,
    maxBranches: 1,
    maxWarehouses: 2,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: 18,
    monthlyProActions: 200,
    historyDaysLimit: 365,
    shiftsPayroll: true,
    codReconcile: true,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: true,
    gpsLock: false,
    auditLog: false,
  },
  pro: {
    label: 'Pro (99k/tháng • 8 Quản lý & 30 Nhân viên)',
    maxProducts: 5000,
    monthlyOrders: 20000,
    weeklyOrders: -1,
    maxStaff: 38,
    maxManagers: 8,
    maxBranches: 2,
    maxWarehouses: 3,
    maxOwnerDevices: 4,
    maxStaffDevices: 1,
    maxDevices: -1,
    monthlyProActions: -1,
    historyDaysLimit: -1,
    shiftsPayroll: true,
    codReconcile: true,
    autoBomDeduct: true,
    comboProduction: true,
    customRoles: true,
    gpsLock: true,
    auditLog: true,
  },
};

export const TRIAL_FAIR_USE_LIMITS = {
  ...PLAN_LIMITS.free,
  label: 'Dùng thử 7 ngày (Fair Use)',
  maxProducts: 2000,
  monthlyOrders: 5000,
  weeklyOrders: -1,
  maxStaff: 4, // 1 Quản lý + 3 Nhân viên
  maxManagers: 1,
  maxBranches: 1,
  maxWarehouses: 1,
  maxOwnerDevices: 3,
  maxStaffDevices: 1,
  maxDevices: 7,
  monthlyProActions: 200,
  historyDaysLimit: 365,
  shiftsPayroll: true,
  codReconcile: true,
  autoBomDeduct: true,
  comboProduction: true,
  customRoles: true,
  gpsLock: false,
  auditLog: false,
};

export function getEffectiveMaxBranches(tier = 'free', extraBranches = 0) {
  const key = String(tier || 'free').toLowerCase();
  const base = (PLAN_LIMITS[key] || PLAN_LIMITS.free).maxBranches ?? 1;
  if (base === -1) return -1;
  return Math.max(1, Number(base) + Math.max(0, Number(extraBranches) || 0));
}

export function getEffectiveMaxWarehouses(tier = 'free', extraWarehouses = 0) {
  const key = String(tier || 'free').toLowerCase();
  const base = (PLAN_LIMITS[key] || PLAN_LIMITS.free).maxWarehouses ?? 1;
  if (base === -1) return -1;
  return Math.max(1, Number(base) + Math.max(0, Number(extraWarehouses) || 0));
}

export function getLocationKind(item) {
  if (item?.kind === 'branch' || item?.kind === 'warehouse') return item.kind;
  const id = String(item?.id || '').toUpperCase();
  if (id.startsWith('CN-') || id.startsWith('BR-')) return 'branch';
  return 'warehouse';
}

export function slugifyShopName(name) {
  const slug = String(name || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'cua-hang-cua-toi';
}

export function resolveWeekIsoInfo(dateInput = new Date()) {
  const raw = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  const safeDate = Number.isNaN(raw.getTime()) ? new Date() : raw;
  const d = new Date(Date.UTC(safeDate.getFullYear(), safeDate.getMonth(), safeDate.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const weekNumber = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  const weekKey = `${year}-W${String(weekNumber).padStart(2, '0')}`;
  const weekLabel = `${weekNumber}/${year}`;
  return { weekKey, weekNumber, year, weekLabel };
}

export function getWeekKey(date = new Date()) {
  return resolveWeekIsoInfo(date).weekKey;
}

export function formatOwnerCode(uid) {
  const clean = String(uid || '').trim();
  if (!clean) return '';
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = (hash >>> 0) % 1000000;
  return `OWN-${String(num).padStart(6, '0')}`;
}

export function resolveMemberDisplayCode({ roleMode = 'owner', uid = '', staffRecord = null } = {}) {
  if (roleMode === 'owner') {
    return formatOwnerCode(uid);
  }
  return String(staffRecord?.id || staffRecord?.empId || '').trim();
}

export function getMonthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function resolveIndustryEntitlement(appEntitlement, industryId) {
  if (!appEntitlement || typeof appEntitlement !== 'object') return appEntitlement;
  const ind = String(industryId || '').trim().toLowerCase();
  const indPlan = ind && ind !== 'core' && ind !== 'all_industries'
    ? appEntitlement?.industryPlans?.[ind]
    : null;
  if (!indPlan || typeof indPlan !== 'object') return appEntitlement;
  return {
    ...appEntitlement,
    ...indPlan,
    industries: appEntitlement.industries,
    industryPlans: appEntitlement.industryPlans,
  };
}

export function resolveEffectiveTier(appEntitlement, nowMs = Date.now()) {
  const tier = String(appEntitlement?.tier || 'free').toLowerCase();
  if (tier === 'free' || tier.startsWith('lifetime')) return tier;
  const exp = appEntitlement?.expiresAt;
  if (!exp) return tier;
  let expMs = null;
  if (typeof exp?.toMillis === 'function') expMs = exp.toMillis();
  else if (typeof exp?.seconds === 'number') expMs = exp.seconds * 1000;
  else {
    const parsed = new Date(exp).getTime();
    if (!Number.isNaN(parsed)) expMs = parsed;
  }
  if (expMs !== null && expMs < nowMs) return 'free';
  return tier;
}

export function applyAddonsToLimits(baseLimits = PLAN_LIMITS.free, entitlement = null) {
  const base = baseLimits && typeof baseLimits === 'object' ? baseLimits : PLAN_LIMITS.free;
  const extraBranches = Math.max(0, Number(entitlement?.extraBranches || 0) || 0);
  const extraWarehouses = Math.max(0, Number(entitlement?.extraWarehouses || 0) || 0);
  const extraManagers = Math.max(0, Number(entitlement?.extraManagers || 0) || 0);
  const extraStaff = Math.max(0, Number(entitlement?.extraStaff || 0) || 0);

  const nextBranches =
    base.maxBranches === -1
      ? -1
      : Math.max(1, Number(base.maxBranches ?? 1) + extraBranches);
  const nextWarehouses =
    base.maxWarehouses === -1
      ? -1
      : Math.max(1, Number(base.maxWarehouses ?? 1) + extraWarehouses);
  const nextManagers =
    base.maxManagers === -1
      ? -1
      : Math.max(0, Number(base.maxManagers ?? 0) + extraManagers);
  const nextStaff =
    base.maxStaff === -1
      ? -1
      : Math.max(0, Number(base.maxStaff ?? 0) + extraStaff + extraManagers);
  const staffDevFactor = Math.max(1, Number(base.maxStaffDevices ?? 1) || 1);
  const nextDevices =
    base.maxDevices === -1
      ? -1
      : base.maxDevices !== undefined
      ? Math.max(1, Number(base.maxDevices) + (extraStaff + extraManagers) * staffDevFactor)
      : undefined;

  return {
    ...base,
    maxBranches: nextBranches,
    maxWarehouses: nextWarehouses,
    maxManagers: nextManagers,
    maxStaff: nextStaff,
    ...(nextDevices !== undefined ? { maxDevices: nextDevices } : {}),
  };
}

const NUMERIC_QUOTA_KEYS = [
  'maxProducts',
  'monthlyOrders',
  'weeklyOrders',
  'maxStaff',
  'maxManagers',
  'maxBranches',
  'maxWarehouses',
  'maxDevices',
  'maxOwnerDevices',
  'maxStaffDevices',
  'monthlyProActions',
  'historyDaysLimit',
];

export function mergeGrandfatheredLimits(standardBase = PLAN_LIMITS.free, lockedLimits = {}) {
  const base = { ...(standardBase || PLAN_LIMITS.free) };
  if (!lockedLimits || typeof lockedLimits !== 'object') return base;
  for (const [k, rawLocked] of Object.entries(lockedLimits)) {
    if (NUMERIC_QUOTA_KEYS.includes(k)) {
      const baseVal = Number(base[k]);
      const lockedVal = Number(rawLocked);
      if (Number.isNaN(lockedVal)) continue;
      if (baseVal === -1 || lockedVal === -1) {
        base[k] = -1;
      } else if (Number.isNaN(baseVal)) {
        base[k] = lockedVal;
      } else {
        base[k] = Math.max(baseVal, lockedVal);
      }
    } else if (rawLocked !== undefined) {
      base[k] = rawLocked;
    }
  }
  return base;
}

const PAID_TIER_SET = new Set([
  'go',
  'plus',
  'pro',
  'starter',
  'lifetime',
  'lifetime_plus',
  'lifetime_pro',
]);

function parseTimestampMs(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw?.toMillis === 'function') {
    const ms = raw.toMillis();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  if (typeof raw?.seconds === 'number') {
    const ms = raw.seconds * 1000;
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  const parsed = new Date(raw).getTime();
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function hasPriorPaidEntitlement(entitlement) {
  if (!entitlement || typeof entitlement !== 'object') return false;
  if (entitlement.hasPriorPaidBaseOrder === true) return true;
  if (parseTimestampMs(entitlement.expiresAt) !== null) return true;
  if (Array.isArray(entitlement.paymentHistory)) {
    return entitlement.paymentHistory.some(
      (h) => h && typeof h === 'object' && PAID_TIER_SET.has(String(h.tier || '').trim().toLowerCase())
    );
  }
  return false;
}

export function resolveTrialWindowState({
  tier = 'free',
  entitlement = null,
  workspace = null,
  user = null,
  nowMs = Date.now(),
} = {}) {
  const cleanTier = String(tier || 'free').trim().toLowerCase();
  if (cleanTier !== 'free') {
    return {
      isTrialActive: false,
      phase: 'paid',
      trialDay: null,
      daysLeft: 0,
      trialStartMs: null,
    };
  }
  if (hasPriorPaidEntitlement(entitlement)) {
    return {
      isTrialActive: false,
      phase: 'free',
      trialDay: null,
      daysLeft: 0,
      trialStartMs: null,
    };
  }

  const trialStartMs =
    parseTimestampMs(entitlement?.trialStartedAt) ??
    parseTimestampMs(entitlement?.createdAt) ??
    parseTimestampMs(workspace?.trialStartedAt) ??
    parseTimestampMs(workspace?.createdAt) ??
    parseTimestampMs(user?.metadata?.creationTime) ??
    parseTimestampMs(user?.createdAt);

  if (trialStartMs === null) {
    return {
      isTrialActive: false,
      phase: 'free',
      trialDay: null,
      daysLeft: 0,
      trialStartMs: null,
    };
  }

  const safeNowMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const elapsedMs = Math.max(0, safeNowMs - trialStartMs);
  const diffDays = Math.floor(elapsedMs / 86400000);
  if (diffDays >= TRIAL_FAIR_USE_DAYS) {
    return {
      isTrialActive: false,
      phase: 'free',
      trialDay: null,
      daysLeft: 0,
      trialStartMs,
    };
  }

  return {
    isTrialActive: true,
    phase: diffDays < 4 ? 'trial_early' : 'trial_warning',
    trialDay: diffDays + 1,
    daysLeft: TRIAL_FAIR_USE_DAYS - diffDays,
    trialStartMs,
  };
}

export function getEffectiveLimits(tier = 'free', freeBetaMode = false, entitlement = null, options = null) {
  const key = String(tier || 'free').trim().toLowerCase();
  let standardBase = PLAN_LIMITS[key] || PLAN_LIMITS.free;
  const entTier = String(entitlement?.tier || '').trim().toLowerCase();
  const hasTierMismatch =
    Boolean(entTier) &&
    entTier !== key &&
    !(entTier === 'lifetime' && key === 'lifetime_pro') &&
    !(entTier === 'lifetime_pro' && key === 'lifetime') &&
    !(entTier === 'starter' && key === 'plus');
  if (key === 'free' && !hasTierMismatch) {
    const trialCtx = options && typeof options === 'object' ? options : {};
    const trialState = resolveTrialWindowState({
      tier: key,
      entitlement,
      workspace: trialCtx.workspace || null,
      user: trialCtx.user || null,
      nowMs: trialCtx.nowMs ?? Date.now(),
    });
    if (trialState.isTrialActive) {
      standardBase = TRIAL_FAIR_USE_LIMITS;
    }
  }
  const shouldApplyGrandfathering =
    entitlement?.grandfathering === true &&
    entitlement?.lockedLimits &&
    typeof entitlement.lockedLimits === 'object' &&
    key !== 'free' &&
    !hasTierMismatch;
  const baseLimits = shouldApplyGrandfathering
    ? mergeGrandfatheredLimits(standardBase, entitlement.lockedLimits)
    : standardBase;
  if (key === 'free' && hasTierMismatch) {
    return { ...baseLimits };
  }
  return applyAddonsToLimits(baseLimits, entitlement);
}

function formatQuotaNumber(val) {
  return Math.max(0, Math.floor(Number(val) || 0))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function canCreateProduct(currentCount, limits) {
  if (!limits || limits.maxProducts === -1) return true;
  return currentCount < limits.maxProducts;
}

export function getProductQuotaMessage(currentCount, limits) {
  if (canCreateProduct(currentCount, limits)) return '';
  const usedStr = formatQuotaNumber(currentCount);
  const maxStr = formatQuotaNumber(limits?.maxProducts ?? 200);
  return `Đã hết hạn mức thêm sản phẩm (${usedStr}/${maxStr}). Hãy nâng gói để tiếp tục thêm sản phẩm.`;
}

export function canCreateOrder(monthlyOrdersCount, limits, weeklyOrdersCount = 0) {
  if (!limits) return true;
  if (limits.monthlyOrders !== -1 && monthlyOrdersCount >= limits.monthlyOrders) return false;
  if (limits.weeklyOrders && limits.weeklyOrders !== -1 && weeklyOrdersCount >= limits.weeklyOrders) return false;
  return true;
}

export function getOrderQuotaMessage(monthlyOrdersCount, limits, weeklyOrdersCount = 0) {
  if (canCreateOrder(monthlyOrdersCount, limits, weeklyOrdersCount)) return '';
  const hitWeekly =
    Boolean(limits?.weeklyOrders) &&
    limits.weeklyOrders !== -1 &&
    weeklyOrdersCount >= limits.weeklyOrders;
  if (hitWeekly) {
    const usedW = formatQuotaNumber(weeklyOrdersCount);
    const maxW = formatQuotaNumber(limits.weeklyOrders);
    return `Hóa đơn tuần này đã đạt hạn mức (${usedW}/${maxW}). Hãy nâng gói để tiếp tục ra đơn.`;
  }
  const usedStr = formatQuotaNumber(monthlyOrdersCount);
  const maxStr = formatQuotaNumber(limits?.monthlyOrders ?? 1500);
  return `Hóa đơn tháng này đã đạt hạn mức (${usedStr}/${maxStr}). Hãy nâng gói để tiếp tục ra đơn.`;
}

export function canUseProAction(monthlyProActionsCount, limits) {
  if (!limits || limits.monthlyProActions === -1) return true;
  return monthlyProActionsCount < limits.monthlyProActions;
}

export function hasTierFeature(limits, featureKey) {
  if (!featureKey) return true;
  if (!limits) return false;
  return Boolean(limits[featureKey]);
}

export function calculateCartTotals(items, discount = 0, options = null) {
  const subtotal = (items || []).reduce((sum, it) => {
    const lineGross = (Number(it.price) || 0) * (Number(it.qty) || 0);
    const lineDisc = Math.max(0, Math.min(lineGross, Number(it.itemDiscount) || 0));
    return sum + (lineGross - lineDisc);
  }, 0);

  const rawDiscount = Number(discount) || 0;
  const computedDiscount =
    options && options.discountType === 'percent'
      ? Math.round((subtotal * Math.max(0, Math.min(100, rawDiscount))) / 100)
      : rawDiscount;
  const safeDiscount = Math.max(0, Math.min(subtotal, computedDiscount));
  const safeSurcharge = options ? Math.max(0, Number(options.surcharge) || 0) : 0;
  const total = subtotal - safeDiscount + safeSurcharge;

  if (options && (options.surcharge !== undefined || options.discountType !== undefined)) {
    return { subtotal, discount: safeDiscount, surcharge: safeSurcharge, total };
  }
  return { subtotal, discount: safeDiscount, total };
}

export function matchesInitials(text, query) {
  const q = String(query || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  if (!q) return true;
  const norm = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  if (norm.includes(q)) return true;
  const words = norm.split(/[^a-z0-9]+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join('');
  const phInitials = words.map((w) => (w.startsWith('ph') ? 'f' : w[0])).join('');
  return initials.includes(q) || phInitials.includes(q);
}

export function computeRecipeCost(recipe = [], products = []) {
  const byId = new Map((products || []).map((p) => [p.id, p]));
  return (recipe || []).reduce((sum, r) => {
    const mat = byId.get(r.materialId);
    const unitCost = Number(mat?.cost || 0);
    const rawConv = Number(r.conversionFactor ?? r.bomConversionFactor);
    const safeConv = Number.isFinite(rawConv) && rawConv > 0 ? rawConv : 1;
    const rawQty = Math.max(0, Number(r.qty) || 0);
    const qty = safeConv !== 1 ? rawQty / safeConv : rawQty;
    return sum + Math.round(unitCost * qty);
  }, 0);
}

export function computeRecipeRetailValue(recipe = [], products = []) {
  const byId = new Map((products || []).map((p) => [p.id, p]));
  return (recipe || []).reduce((sum, r) => {
    const mat = byId.get(r.materialId);
    const unitPrice = Number(mat?.price || 0);
    const rawConv = Number(r.conversionFactor ?? r.bomConversionFactor);
    const safeConv = Number.isFinite(rawConv) && rawConv > 0 ? rawConv : 1;
    const rawQty = Math.max(0, Number(r.qty) || 0);
    const qty = safeConv !== 1 ? rawQty / safeConv : rawQty;
    return sum + Math.round(unitPrice * qty);
  }, 0);
}

function roundQty4(val) {
  return Math.round((Number(val) || 0) * 10000) / 10000;
}

export function resolveCartItemEffectiveQty(item) {
  if (!item || item.isSessionRedeem) return 0;
  const weightNetQty = Number(item.weightNetQty);
  if (Number.isFinite(weightNetQty) && weightNetQty > 0) {
    return roundQty4(weightNetQty);
  }
  const soldQty = Math.max(0, Number(item.qty) || 0);
  if (soldQty <= 0) return 0;
  const rawFactor = Number(item.unitConversionFactor);
  const unitFactor = Number.isFinite(rawFactor) && rawFactor > 0 ? rawFactor : 1;
  return unitFactor === 1 ? soldQty : roundQty4(soldQty * unitFactor);
}

export function computeStockDeductions(cartItems = [], productDocsMap = {}) {
  const deductions = {};
  for (const item of cartItems || []) {
    if (!item || item?.isSessionRedeem) continue;
    const effectiveQty = resolveCartItemEffectiveQty(item);
    if (effectiveQty <= 0) continue;
    const pData = productDocsMap[item.id];
    const recipe = Array.isArray(pData?.recipe) ? pData.recipe : [];
    const useRecipeOnSale = recipe.length > 0 && pData?.deductMode !== 'finished';

    const rawSize = String(item?.fnbModifiers?.size || '').trim().toUpperCase();
    const hasSizeModifier = Boolean(rawSize);

    if (useRecipeOnSale) {
      for (const r of recipe) {
        if (!r.materialId) continue;
        const rowConv = Number(r.conversionFactor ?? r.bomConversionFactor);
        const safeConv = Number.isFinite(rowConv) && rowConv > 0 ? rowConv : 1;
        const rawRowQty = Math.max(0, Number(r.qty) || 0);
        const baseRowQty = safeConv !== 1 ? rawRowQty / safeConv : rawRowQty;

        let sizeMultiplier = 1;
        if (hasSizeModifier) {
          const rowSizeMult = Number(r.sizeMultipliers?.[rawSize]);
          const prodSizeMult = Number(pData?.sizeBomMultipliers?.[rawSize]);
          const defSizeMult = Number(DEFAULT_SIZE_BOM_MULTIPLIERS[rawSize]);
          if (Number.isFinite(rowSizeMult) && rowSizeMult > 0) sizeMultiplier = rowSizeMult;
          else if (Number.isFinite(prodSizeMult) && prodSizeMult > 0) sizeMultiplier = prodSizeMult;
          else if (Number.isFinite(defSizeMult) && defSizeMult > 0) sizeMultiplier = defSizeMult;
        }

        const matQty =
          sizeMultiplier === 1 ? baseRowQty * effectiveQty : baseRowQty * sizeMultiplier * effectiveQty;
        if (matQty > 0) {
          deductions[r.materialId] = (deductions[r.materialId] || 0) + matQty;
        }
      }
    } else {
      deductions[item.id] = (deductions[item.id] || 0) + effectiveQty;
    }

    const toppings = Array.isArray(item?.fnbModifiers?.toppings) ? item.fnbModifiers.toppings : [];
    for (const top of toppings) {
      if (!top) continue;
      const topQty =
        top.qty === undefined || top.qty === null ? 1 : Math.max(0, Number(top.qty) || 0);
      if (topQty <= 0) continue;
      const prodTopBom =
        pData?.toppingBomMap?.[top.id] || pData?.toppingBomMap?.[top.name] || null;
      const matId = String(top.materialId || prodTopBom?.materialId || '').trim();
      if (!matId) continue;
      const rawBomQty = Number(top.bomQty ?? top.qtyPerCup ?? prodTopBom?.bomQty ?? prodTopBom?.qty ?? 0);
      if (!Number.isFinite(rawBomQty) || rawBomQty <= 0) continue;
      const rawConv = Number(
        top.conversionFactor ??
          top.bomConversionFactor ??
          prodTopBom?.conversionFactor ??
          prodTopBom?.bomConversionFactor ??
          1
      );
      const safeConv = Number.isFinite(rawConv) && rawConv > 0 ? rawConv : 1;
      const topDeduction = (rawBomQty / safeConv) * topQty * effectiveQty;
      if (topDeduction > 0) {
        deductions[matId] = (deductions[matId] || 0) + topDeduction;
      }
    }
  }
  return deductions;
}

export function parseItemDate(item) {
  if (!item) return null;
  if (item.createdAt && typeof item.createdAt.toDate === 'function') {
    return item.createdAt.toDate();
  }
  if (item.createdAt && typeof item.createdAt.seconds === 'number') {
    return new Date(item.createdAt.seconds * 1000);
  }
  const raw = String(item.dateStr || item.date || '').trim();
  if (!raw) return null;
  const vn = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (vn) return new Date(Number(vn[3]), Number(vn[2]) - 1, Number(vn[1]));
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function filterByPeriod(items = [], period = 'all', now = new Date()) {
  if (!period || period === 'all') return items || [];
  const customMatch = String(period).match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  if (customMatch) {
    const [sy, sm, sd] = customMatch[1].split('-').map(Number);
    const [ey, em, ed] = customMatch[2].split('-').map(Number);
    const start = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
    return (items || []).filter((item) => {
      const d = parseItemDate(item);
      if (!d) return false;
      return d >= start && d <= end;
    });
  }
  const monthMatch = String(period).match(/^(\d{4})-(\d{2})$/);
  if (monthMatch) {
    const targetYear = Number(monthMatch[1]);
    const targetMonth = Number(monthMatch[2]) - 1;
    return (items || []).filter((item) => {
      const d = parseItemDate(item);
      if (!d) return false;
      return d.getFullYear() === targetYear && d.getMonth() === targetMonth;
    });
  }
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return (items || []).filter((item) => {
    const d = parseItemDate(item);
    if (!d) return false;
    const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((startOfToday - itemDay) / (1000 * 60 * 60 * 24));
    if (period === 'today') return diffDays === 0;
    if (period === '7d') return diffDays >= 0 && diffDays < 7;
    if (period === 'month') {
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }
    return true;
  });
}

function resolveAnchorDate(orders = [], cashbook = []) {
  const now = new Date();
  const hasToday = filterByPeriod(orders, 'today', now).length > 0 || filterByPeriod(cashbook, 'today', now).length > 0;
  if (hasToday) return now;
  let latest = null;
  [...(orders || []), ...(cashbook || [])].forEach((it) => {
    const d = parseItemDate(it);
    if (d && (!latest || d > latest)) latest = d;
  });
  return latest || now;
}

export function summarizePeriodFinancials({ orders = [], cashbook = [], products = [], period = '7d' }) {
  const anchor = resolveAnchorDate(orders, cashbook);
  const filteredOrders = filterByPeriod(orders, period, anchor).filter(
    (o) =>
      o &&
      o.status !== 'refunded' &&
      o.status !== 'cancelled' &&
      o.shippingStatus !== 'cancelled' &&
      o.active !== false &&
      !o.deletedAt &&
      !o.deletedAtMs
  );
  const filteredCashbook = filterByPeriod(cashbook, period, anchor).filter(
    (c) =>
      c &&
      c.status !== 'cancelled' &&
      c.active !== false &&
      !c.deletedAt &&
      !c.deletedAtMs
  );

  const costMap = {};
  (products || []).forEach((p) => {
    const c = Number(p.cost) || 0;
    if (p.id) costMap[p.id] = c;
    if (p.name) costMap[p.name] = c;
    if (p.displayName) costMap[p.displayName] = c;
  });

  let orderTotal = 0;
  let cashOrders = 0;
  let qrOrders = 0;
  let debtOrders = 0;
  let totalCogs = 0;

  filteredOrders.forEach((o) => {
    const amt = Number(o.total) || 0;
    orderTotal += amt;
    const pm = o.paymentMethod || 'cash';
    if (pm === 'vietqr' || pm === 'qr') {
      qrOrders += amt;
    } else if (pm === 'split') {
      cashOrders += Number(o.splitCashAmount) || 0;
      qrOrders += Number(o.splitQrAmount) || 0;
    } else if (pm === 'debt') {
      debtOrders += amt;
    } else {
      cashOrders += amt;
    }

    const itemCost = (o.items || []).reduce((acc, it) => {
      const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
      return acc + unitCost * (Number(it.qty) || 0);
    }, 0);
    totalCogs += itemCost;
  });

  const extraInItems = filteredCashbook.filter((c) => c.type === 'in' && c.includeInPnl !== false);
  const outItems = filteredCashbook.filter((c) => c.type === 'out' && c.includeInPnl !== false);
  const debtItems = filteredCashbook.filter((c) => c.type === 'debt');

  const extraIn = extraInItems.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const totalOut = outItems.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const cashbookDebt = debtItems.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const totalDebt = cashbookDebt;

  const totalIn = orderTotal + extraIn;
  const netCashflow = totalIn - totalOut;
  const grossProfit = orderTotal - totalCogs;
  const paidOrderTotal = cashOrders + qrOrders;
  const qrPct = paidOrderTotal > 0 ? Math.round((qrOrders / paidOrderTotal) * 100) : 0;
  const marginPct = totalIn > 0 ? Math.round((netCashflow / totalIn) * 100) : 0;
  const cashInDrawer = cashOrders + extraIn - totalOut;
  const orderCount = filteredOrders.length;
  const avgOrder = orderCount > 0 ? Math.round(orderTotal / orderCount) : 0;

  return {
    filteredOrders,
    filteredCashbook,
    orderCount,
    orderTotal,
    avgOrder,
    totalCogs,
    grossProfit,
    cashOrders,
    qrOrders,
    debtOrders,
    qrPct,
    extraIn,
    extraInCount: extraInItems.length,
    totalIn,
    totalOut,
    outCount: outItems.length,
    totalDebt,
    debtCount: debtItems.length,
    netCashflow,
    netProfit: netCashflow,
    profit: netCashflow,
    marginPct,
    cashInDrawer,
  };
}

function toSparklinePoints(values = []) {
  if (!values.length) return [12, 12, 12, 12, 12, 12, 12];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 12);
  return values.map((v) => Math.round(22 - ((v - min) / (max - min)) * 20));
}

export function buildKpiSparklines({ filteredOrders = [], filteredCashbook = [] }) {
  const dayMap = new Map();
  const ensureDay = (key, ts) => {
    if (!dayMap.has(key)) {
      dayMap.set(key, { ts, inAmt: 0, outAmt: 0, count: 0, debtAmt: 0 });
    }
    return dayMap.get(key);
  };

  (filteredOrders || []).forEach((o) => {
    const d = parseItemDate(o);
    if (!d) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const b = ensureDay(key, d.getTime());
    b.inAmt += Number(o.total) || 0;
    b.count += 1;
    if (o.paymentMethod === 'debt') b.debtAmt += Number(o.total) || 0;
  });

  (filteredCashbook || []).forEach((c) => {
    const d = parseItemDate(c);
    if (!d) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const b = ensureDay(key, d.getTime());
    const amt = Number(c.amount) || 0;
    if (c.type === 'in') b.inAmt += amt;
    else if (c.type === 'out') b.outAmt += amt;
    else if (c.type === 'debt') b.debtAmt += amt;
  });

  const sorted = Array.from(dayMap.values()).sort((a, b) => a.ts - b.ts);
  if (sorted.length <= 1) {
    const single = sorted[0] || { inAmt: 0, outAmt: 0, count: 0, debtAmt: 0 };
    const net = single.inAmt - single.outAmt;
    const flat = [9, 9, 9, 9, 9, 9, 9];
    return [
      single.inAmt > 0 ? [14, 12, 11, 9, 7, 5, 4] : flat,
      single.outAmt > 0 ? [13, 12, 10, 9, 8, 7, 6] : flat,
      net < 0 ? [4, 6, 8, 10, 12, 14, 15] : net > 0 ? [14, 12, 10, 8, 6, 4, 3] : flat,
      single.count > 0 ? [14, 12, 10, 8, 7, 5, 4] : flat,
      single.count > 0 ? [12, 11, 10, 9, 8, 7, 6] : flat,
      single.debtAmt > 0 ? [12, 11, 10, 9, 8, 7, 6] : flat,
    ];
  }

  const bucketSize = Math.max(1, Math.ceil(sorted.length / 7));
  const buckets = [];
  for (let i = 0; i < sorted.length; i += bucketSize) {
    const slice = sorted.slice(i, i + bucketSize);
    const inAmt = slice.reduce((s, x) => s + x.inAmt, 0);
    const outAmt = slice.reduce((s, x) => s + x.outAmt, 0);
    const count = slice.reduce((s, x) => s + x.count, 0);
    const debtAmt = slice.reduce((s, x) => s + x.debtAmt, 0);
    buckets.push({
      inAmt,
      outAmt,
      netAmt: inAmt - outAmt,
      count,
      avgOrder: count > 0 ? inAmt / count : 0,
      debtAmt,
    });
  }

  return [
    toSparklinePoints(buckets.map((b) => b.inAmt)),
    toSparklinePoints(buckets.map((b) => b.outAmt)),
    toSparklinePoints(buckets.map((b) => b.netAmt)),
    toSparklinePoints(buckets.map((b) => b.count)),
    toSparklinePoints(buckets.map((b) => b.avgOrder)),
    toSparklinePoints(buckets.map((b) => b.debtAmt)),
  ];
}

export function buildTimeSeries({ filteredOrders = [], filteredCashbook = [], period = '7d' }) {
  if (period === 'today') {
    const slots = [
      { label: '08h', min: 0, max: 9 },
      { label: '10h', min: 10, max: 11 },
      { label: '12h', min: 12, max: 13 },
      { label: '14h', min: 14, max: 15 },
      { label: '16h', min: 16, max: 17 },
      { label: '18h', min: 18, max: 19 },
      { label: '20h+', min: 20, max: 23 },
    ];
    const map = slots.map((s) => ({ ...s, inc: 0, exp: 0 }));
    const pickSlot = (tStr) => {
      const m = String(tStr || '').match(/(\d{1,2}):/);
      const h = m ? Number(m[1]) : 12;
      return map.find((s) => h >= s.min && h <= s.max) || map[2];
    };
    (filteredOrders || []).forEach((o) => {
      pickSlot(o.timeStr).inc += Number(o.total) || 0;
    });
    (filteredCashbook || []).forEach((c) => {
      const slot = pickSlot(c.time || c.timeStr);
      const amt = Number(c.amount) || 0;
      if (c.type === 'in') slot.inc += amt;
      else if (c.type === 'out') slot.exp += amt;
    });
    return map.map((s) => ({ label: s.label, inc: s.inc, exp: s.exp, net: s.inc - s.exp }));
  }

  const groupByMonth = period === 'all';
  const bucketMap = new Map();
  const ensure = (key, label, ts) => {
    if (!bucketMap.has(key)) bucketMap.set(key, { key, label, ts, inc: 0, exp: 0 });
    return bucketMap.get(key);
  };

  const addItem = (item, kind, amt) => {
    const d = parseItemDate(item);
    if (!d) return;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const key = groupByMonth ? `${yyyy}-${mm}` : `${yyyy}-${mm}-${dd}`;
    const label = groupByMonth ? `T${mm}/${String(yyyy).slice(-2)}` : `${dd}/${mm}`;
    const b = ensure(key, label, d.getTime());
    if (kind === 'in') b.inc += amt;
    else if (kind === 'out') b.exp += amt;
  };

  (filteredOrders || []).forEach((o) => addItem(o, 'in', Number(o.total) || 0));
  (filteredCashbook || []).forEach((c) => {
    if (c.type === 'in') addItem(c, 'in', Number(c.amount) || 0);
    else if (c.type === 'out') addItem(c, 'out', Number(c.amount) || 0);
  });

  const sorted = Array.from(bucketMap.values()).sort((a, b) => a.ts - b.ts);
  if (sorted.length === 0) {
    return [{ label: 'Chưa có dữ liệu', inc: 0, exp: 0, net: 0 }];
  }
  return sorted.map((b) => ({ label: b.label, inc: b.inc, exp: b.exp, net: b.inc - b.exp }));
}

export const DEFAULT_PROMOTIONS = [
  { id: 'PRM-100001', label: 'Giờ vàng (-10%)', type: 'percent', val: 10, reason: 'KM Giờ vàng 10%', active: true, isDemo: true },
  { id: 'PRM-100002', label: 'Khách VIP (-15%)', type: 'percent', val: 15, reason: 'KM Khách VIP 15%', active: true, isDemo: true },
  { id: 'PRM-100003', label: 'Ưu đãi (-20%)', type: 'percent', val: 20, reason: 'KM Ưu đãi 20%', active: true, isDemo: true },
  { id: 'PRM-100004', label: 'Combo (-15.000đ)', type: 'amount', val: 15000, reason: 'KM Combo 15k', active: true, isDemo: true },
];

export function loadPromotions(wsId, workspace, { includeCancelled = false } = {}) {
  let list = null;
  if (Array.isArray(workspace?.promotions)) {
    list = workspace.promotions;
  } else {
    try {
      const raw = localStorage.getItem(`fdl_pos_promotions_${wsId || 'demo'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch {}
  }
  const resolved = Array.isArray(list) ? list : DEFAULT_PROMOTIONS;
  if (includeCancelled) return resolved;
  return resolved.filter((p) => p && p.status !== 'cancelled' && !p.deletedAt && !p.deletedAtMs);
}

export const DEFAULT_PRINT_PAPER_SIZES_BY_TYPE = {
  sales_receipt: 'K80', // Hóa đơn bán hàng
  provisional: 'K80', // Phiếu tạm tính
  delivery: 'A6', // Phiếu giao hàng / Vận đơn
  label: '50x30', // Tem nhãn / Tem ly (50x30 / 40x30)
  cash_in: 'A5', // Phiếu Thu
  cash_out: 'A5', // Phiếu Chi
  stock_in: 'A5', // Phiếu Nhập / Xuất / Kiểm kê kho
  return: 'K80', // Phiếu Đổi / Trả hàng
  warranty: 'A5', // Phiếu bảo hành
};

export const VALID_PRINT_PAPER_SIZES = new Set(['K58', 'K80', 'A6', 'A5', 'A4', '50x30', '40x30']);

function normalizePrintPaperSize(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower === '50x30') return '50x30';
  if (lower === '40x30') return '40x30';
  return clean.toUpperCase();
}

export function resolvePaperSizeForDocType(docType, workspace = null, explicitOverride = '') {
  const cleanOverride = normalizePrintPaperSize(explicitOverride);
  if (VALID_PRINT_PAPER_SIZES.has(cleanOverride)) {
    return cleanOverride;
  }

  const fromWs = normalizePrintPaperSize(
    workspace?.printPaperSizesByType?.[docType] ||
      workspace?.printConfig?.printPaperSizesByType?.[docType] ||
      ''
  );
  if (VALID_PRINT_PAPER_SIZES.has(fromWs)) {
    return fromWs;
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('fdl_pos_print_paper_sizes_by_type');
      if (raw) {
        const parsed = JSON.parse(raw);
        const fromLs = normalizePrintPaperSize(parsed?.[docType] || '');
        if (VALID_PRINT_PAPER_SIZES.has(fromLs)) {
          return fromLs;
        }
      }
    }
  } catch {}

  const defaultForType = DEFAULT_PRINT_PAPER_SIZES_BY_TYPE[docType];
  if (defaultForType) return defaultForType;

  const fallbackLegacy = normalizePrintPaperSize(
    workspace?.printPaperSize || workspace?.printConfig?.paperSize || ''
  );
  if (VALID_PRINT_PAPER_SIZES.has(fallbackLegacy)) {
    return fallbackLegacy;
  }

  return 'K80';
}

function parseLabelModifiers(item = {}, fallbackNote = '') {
  let size = String(item?.size || '').trim();
  let sugar = String(item?.sugar || '').trim();
  let ice = String(item?.ice || '').trim();
  const structuredToppings = Array.isArray(item?.toppings)
    ? item.toppings
        .map((t) => (typeof t === 'string' ? t.trim() : String(t?.name || t?.label || '').trim()))
        .filter(Boolean)
    : String(item?.toppings || '')
        .split(/[,•|;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const rawNote = String(item?.note ?? fallbackNote ?? '').trim();
  const extractedToppings = [];
  const remainingNotes = [];

  if (rawNote) {
    const tokens = rawNote
      .split(/[,•|;\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    for (const tok of tokens) {
      if (!size && /^(?:size|sz|cỡ|ly)\s*[:\-]?\s*(?:s|m|l|xl|xxl|nhỏ|vừa|lớn|\d+\s*(?:ml|oz))$/i.test(tok)) {
        size = tok;
        continue;
      }
      if (
        !ice &&
        /(?:^|\s)(?:ít\s*đá|nhiều\s*đá|không\s*đá|ko\s*đá|0\s*đá|đá\s*riêng|đá\s*chung|bình\s*thường\s*đá|\d{1,3}%\s*đ[áa]|đá\s*vừa|nóng)(?:$|\s)/i.test(
          tok
        )
      ) {
        ice = tok;
        continue;
      }
      if (!sugar && /(?:đường|duong|ngọt|ngot|\b(?:0|30|50|70|100)%\s*đ(?![áa]))/i.test(tok)) {
        sugar = tok;
        continue;
      }
      const explicitToppingMatch = tok.match(/^(?:topping|toppings|thêm)\s*[:\-]\s*(.+)$/i);
      if (explicitToppingMatch) {
        if (structuredToppings.length === 0 && explicitToppingMatch[1].trim()) {
          extractedToppings.push(explicitToppingMatch[1].trim());
        }
        continue;
      }
      if (
        /(?:trân\s*châu|thạch|pudding|kem\s*cheese|macchiato|foam|sương\s*sáo|hạt\s*sen|củ\s*năng|đào\s*miếng|nha\s*đam|flan|bánh\s*flan|khúc\s*bạch|shot\s*espresso)/i.test(
          tok
        )
      ) {
        if (structuredToppings.length === 0) {
          extractedToppings.push(tok);
        }
        continue;
      }
      remainingNotes.push(tok);
    }
  }

  const toppingsList = structuredToppings.length > 0 ? structuredToppings : extractedToppings;
  return {
    size,
    sugar,
    ice,
    toppings: toppingsList.join(', '),
    note: remainingNotes.join(', '),
  };
}

function resolveOrderTimeLabel(order, options = {}) {
  if (options?.timeLabel) return String(options.timeLabel).trim();
  if (order?.timeStr) return String(order.timeStr).trim();
  const raw = order?.createdAt;
  let d = null;
  if (raw && typeof raw.toDate === 'function') d = raw.toDate();
  else if (raw && typeof raw.seconds === 'number') d = new Date(raw.seconds * 1000);
  else if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const MAX_LABEL_QTY_PER_ITEM = 500;

function sanitizeLabelQty(rawQty, maxQty = MAX_LABEL_QTY_PER_ITEM) {
  const num = Number(rawQty);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.min(maxQty, Math.max(1, Math.round(num)));
}

export function expandOrderItemsToLabels(order, options = {}) {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    return [];
  }

  const orderId = String(options.orderId ?? order.id ?? '').trim();
  const sttLabel = String(
    options.sttLabel ?? order.sttLabel ?? order.dailyOrderNo ?? order.stt ?? orderId
  ).trim();
  const timeLabel = resolveOrderTimeLabel(order, options);
  const channelOrTable = String(
    options.channelOrTable ??
      order.tableName ??
      order.table ??
      order.channel ??
      (order.orderMode === 'delivery' ? 'Giao hàng' : 'Tại quầy')
  ).trim();

  const rawLabels = [];
  for (const item of order.items) {
    if (!item || typeof item !== 'object') continue;
    const itemQty = sanitizeLabelQty(item.qty);

    if (Array.isArray(item.comboItems) && item.comboItems.length > 0) {
      for (const sub of item.comboItems) {
        if (!sub || typeof sub !== 'object') continue;
        const subQty = sanitizeLabelQty(sub.qty);
        const expandCount = Math.min(MAX_LABEL_QTY_PER_ITEM, itemQty * subQty);
        const mods = parseLabelModifiers(sub, sub.note ?? item.note ?? '');
        const base = {
          orderId,
          sttLabel,
          timeLabel,
          channelOrTable,
          name: String(sub.name || sub.displayName || item.name || 'Sản phẩm').trim(),
          size: mods.size,
          sugar: mods.sugar,
          ice: mods.ice,
          toppings: mods.toppings,
          note: mods.note,
          sku: String(sub.sku || sub.barcode || sub.id || item.sku || item.barcode || item.id || '').trim(),
          price: sub.price !== undefined && sub.price !== null ? Number(sub.price) || 0 : Number(item.price) || 0,
          expiryDate: String(sub.expiryDate || sub.hsd || item.expiryDate || item.hsd || '').trim(),
        };
        for (let i = 0; i < expandCount; i += 1) {
          rawLabels.push({ ...base });
        }
      }
    } else {
      const mods = parseLabelModifiers(item, item.note ?? '');
      const base = {
        orderId,
        sttLabel,
        timeLabel,
        channelOrTable,
        name: String(item.name || item.displayName || 'Sản phẩm').trim(),
        size: mods.size,
        sugar: mods.sugar,
        ice: mods.ice,
        toppings: mods.toppings,
        note: mods.note,
        sku: String(item.sku || item.barcode || item.id || '').trim(),
        price: Number(item.price) || 0,
        expiryDate: String(item.expiryDate || item.hsd || '').trim(),
      };
      for (let i = 0; i < itemQty; i += 1) {
        rawLabels.push({ ...base });
      }
    }
  }

  const totalLabels = rawLabels.length;
  return rawLabels.map((lbl, idx) => ({
    ...lbl,
    index: idx + 1,
    totalLabels,
  }));
}

export function savePromotions(wsId, list) {
  try {
    localStorage.setItem(`fdl_pos_promotions_${wsId || 'demo'}`, JSON.stringify(list || []));
  } catch {}
}

export const DEFAULT_NAV_ORDER = [
  'dashboard',
  'report',
  'pos',
  'orders',
  'shifts',
  'inventory',
  'stock_in',
  'materials',
  'production',
  'cashbook',
  'expenses',
  'customers',
  'hr_staff',
  'hr_payroll',
];

export function loadNavPrefs(wsId, workspace) {
  const remote = workspace?.navPrefs;
  if (remote && Array.isArray(remote.order)) {
    return {
      order: remote.order,
      hidden: Array.isArray(remote.hidden) ? remote.hidden : [],
    };
  }
  try {
    const raw = localStorage.getItem(`fdl_pos_nav_prefs_${wsId || 'demo'}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.order)) {
        return {
          order: parsed.order,
          hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
        };
      }
    }
  } catch {}
  return { order: DEFAULT_NAV_ORDER, hidden: [] };
}

export function saveNavPrefs(wsId, prefs) {
  try {
    localStorage.setItem(`fdl_pos_nav_prefs_${wsId || 'demo'}`, JSON.stringify(prefs || { order: DEFAULT_NAV_ORDER, hidden: [] }));
  } catch {}
}

export function normalizeVietQrName(raw = '', { trim = true } = {}) {
  const cleaned = String(raw ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .toUpperCase();
  return trim ? cleaned.trim() : cleaned;
}

export function buildVietQrUrl({ bankBin, accountNo, accountName, amount, addInfo }) {
  if (!bankBin || !accountNo) return '';
  const cleanAmt = Math.max(0, Math.round(Number(amount) || 0));
  const cleanAccName = normalizeVietQrName(accountName, { trim: true });
  const params = new URLSearchParams();
  if (cleanAmt > 0) params.set('amount', String(cleanAmt));
  if (addInfo) params.set('addInfo', String(addInfo).slice(0, 50));
  if (cleanAccName) params.set('accountName', cleanAccName.slice(0, 50));
  return `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
}

export function computeMaxAssemblableQty(recipe = [], products = []) {
  const validRows = (Array.isArray(recipe) ? recipe : []).filter((r) => r?.materialId && Number(r.qty) > 0);
  if (validRows.length === 0) return 0;
  const prodMap = new Map((products || []).map((p) => [p.id, p]));
  let minSets = Infinity;
  for (const row of validRows) {
    const mat = prodMap.get(row.materialId);
    const avail = Math.max(0, Number(mat?.stock) || 0);
    const need = Number(row.qty) || 0;
    const possible = need > 0 ? Math.floor(avail / need) : 0;
    if (possible < minSets) minSets = possible;
  }
  return Number.isFinite(minSets) ? minSets : 0;
}

export function validateProductionOrder(targetProduct, requestedQty, products = []) {
  const qty = Math.max(0, Number(requestedQty) || 0);
  const recipe = Array.isArray(targetProduct?.recipe) ? targetProduct.recipe.filter((r) => r?.materialId && Number(r.qty) > 0) : [];
  if (!targetProduct || recipe.length === 0) {
    return { ok: false, maxQty: 0, shortages: [], reason: 'Sản phẩm chưa gắn công thức nguyên vật liệu.' };
  }
  const prodMap = new Map((products || []).map((p) => [p.id, p]));
  const maxQty = computeMaxAssemblableQty(recipe, products);
  const shortages = [];
  for (const row of recipe) {
    const mat = prodMap.get(row.materialId);
    const available = Math.max(0, Number(mat?.stock) || 0);
    const needed = (Number(row.qty) || 0) * qty;
    if (needed > available) {
      shortages.push({
        id: row.materialId,
        name: mat?.name || row.materialName || row.materialId,
        unit: mat?.unit || row.unit || 'cái',
        needed,
        available,
        missing: Math.round((needed - available) * 1000) / 1000,
      });
    }
  }
  return {
    ok: qty > 0 && shortages.length === 0,
    maxQty,
    shortages,
    reason: qty <= 0 ? 'Số lượng sản xuất phải lớn hơn 0.' : shortages.length > 0 ? 'Nguyên vật liệu trong kho không đủ.' : '',
  };
}

export function computeAttendanceHours(checkIn, checkOut) {
  const ci = String(checkIn || '').trim();
  const co = String(checkOut || '').trim();
  if (!ci || !co) return 0;
  const [inH, inM] = ci.split(':').map((x) => Number(x));
  const [outH, outM] = co.split(':').map((x) => Number(x));
  if ([inH, inM, outH, outM].some((n) => Number.isNaN(n))) return 0;
  let diffMins = outH * 60 + outM - (inH * 60 + inM);
  if (diffMins < 0) diffMins += 24 * 60;
  return Math.round((diffMins / 60) * 10) / 10;
}

export function extractMonthKeyFromRecord(rec) {
  const iso = String(rec?.date || '').trim();
  if (/^\d{4}-\d{2}/.test(iso)) return iso.slice(0, 7);
  const dmy = String(rec?.dateStr || rec?.date || '').trim();
  const m = dmy.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}`;
  return '';
}

export function computeEmployeePayroll(emp, attendanceList = [], roster = {}, monthKey = '', orders = []) {
  if (!emp) {
    return {
      actualShifts: 0,
      scheduledShifts: 0,
      totalHours: 0,
      otHours: 0,
      payPerShift: 0,
      salaryType: 'shift',
      hourlyRate: 0,
      monthlySalary: 0,
      commissionRate: 0,
      attributedSales: 0,
      commissionPay: 0,
      basePay: 0,
      otPay: 0,
      allowance: 0,
      bonus: 0,
      deduction: 0,
      netPay: 0,
    };
  }
  const matchedAtt = (attendanceList || []).filter((a) => {
    const sameEmp = (emp.id && a.staffId && a.staffId === emp.id) || a.staffName === emp.name;
    if (!sameEmp) return false;
    if (!monthKey) return true;
    const recMonth = extractMonthKeyFromRecord(a);
    return !recMonth || recMonth === monthKey;
  });
  const actualShifts = matchedAtt.length;
  const totalHours = Math.round(
    matchedAtt.reduce((sum, a) => sum + (Number(a.hours) || computeAttendanceHours(a.checkIn, a.checkOut)), 0) * 10
  ) / 10;
  const otHours = Math.round(matchedAtt.reduce((sum, a) => sum + (Number(a.otHours) || 0), 0) * 10) / 10;
  const scheduledShifts = Object.values(roster || {}).filter((n) => n === emp.name).length;
  const salaryType = emp.salaryType === 'hourly' || emp.salaryType === 'monthly' ? emp.salaryType : 'shift';
  const payPerShift = Math.max(0, Number(emp.payPerShift ?? emp.shiftRate) || 0);
  const hourlyRate = Math.max(0, Number(emp.hourlyRate ?? emp.payPerShift ?? emp.shiftRate) || 0);
  const monthlySalary = Math.max(0, Number(emp.monthlySalary ?? emp.payPerShift ?? emp.shiftRate) || 0);
  const otRate = Math.max(0, Number(emp.otRate) || 35000);
  const basePay =
    salaryType === 'hourly'
      ? Math.round(totalHours * hourlyRate)
      : salaryType === 'monthly'
        ? monthlySalary
        : actualShifts * payPerShift;
  const otPay = Math.round(otHours * otRate);
  const commissionRate = Math.max(0, Number(emp.commissionRate) || 0);
  let attributedSales = 0;
  let matchedOrdersCount = 0;
  if (Array.isArray(orders) && orders.length > 0) {
    orders.forEach((o) => {
      if (
        !o ||
        o.status === 'refunded' ||
        o.status === 'cancelled' ||
        o.shippingStatus === 'cancelled' ||
        o.active === false ||
        Boolean(o.deletedAt || o.deletedAtMs)
      ) {
        return;
      }
      const matchesEmp =
        (emp.id && o.staffId && o.staffId === emp.id) ||
        (emp.name && o.cashierName && o.cashierName === emp.name);
      if (!matchesEmp) return;
      if (monthKey) {
        const recMonth = extractMonthKeyFromRecord(o);
        if (recMonth && recMonth !== monthKey) return;
      }
      matchedOrdersCount += 1;
      attributedSales += Number(o.total) || 0;
    });
  }
  if (matchedOrdersCount === 0 && Number(emp.salesVolume) > 0) {
    attributedSales = Number(emp.salesVolume) || 0;
  }
  const commissionPay = Math.round(attributedSales * (commissionRate / 100));
  const allowance = Math.max(0, Number(emp.allowance) || 0);
  const bonus = Math.max(0, Number(emp.bonus) || 0);
  const deduction = Math.max(0, Number(emp.deduction) || 0);
  const netPay = Math.max(0, basePay + otPay + commissionPay + allowance + bonus - deduction);
  return {
    actualShifts,
    scheduledShifts,
    totalHours,
    otHours,
    payPerShift,
    salaryType,
    hourlyRate,
    monthlySalary,
    commissionRate,
    attributedSales,
    commissionPay,
    basePay,
    otPay,
    allowance,
    bonus,
    deduction,
    netPay,
  };
}

export function computeStockInTotals({ qty = 0, unitCost = 0, discount = 0, importFee = 0, paidAmount, payMode = 'cash' } = {}) {
  const grossAmount = Math.max(0, Number(qty) || 0) * Math.max(0, Number(unitCost) || 0);
  const cleanDiscount = Math.max(0, Number(discount) || 0);
  const cleanFee = Math.max(0, Number(importFee) || 0);
  const netPayable = Math.max(0, grossAmount - cleanDiscount + cleanFee);
  const actualPaid =
    paidAmount === '' || paidAmount === undefined || paidAmount === null
      ? payMode === 'debt'
        ? 0
        : netPayable
      : Math.max(0, Math.min(netPayable, Number(paidAmount) || 0));
  const debtAmount = Math.max(0, netPayable - actualPaid);
  return {
    grossAmount,
    discount: cleanDiscount,
    importFee: cleanFee,
    netPayable,
    paidAmount: actualPaid,
    debtAmount,
  };
}

export function syncStaffToSecurityMembers(staffList = [], existingMembers = []) {
  const byEmail = new Map();
  const manualOnly = (existingMembers || []).filter((m) => !m.empId);
  manualOnly.forEach((m) => {
    const em = String(m.email || '').trim().toLowerCase();
    if (em) byEmail.set(em, m);
  });
  (staffList || []).forEach((emp) => {
    const email = String(emp.loginEmail || '').trim().toLowerCase();
    if (!emp.loginEnabled || !email || !email.includes('@')) return;
    byEmail.set(email, {
      id: `STF-${emp.id || Date.now()}`,
      empId: emp.id,
      name: emp.name || email.split('@')[0],
      email,
      role: emp.accessRole === 'manager' ? 'manager' : 'staff',
      systemRoleId: emp.systemRoleId || (emp.accessRole === 'manager' ? 'manager' : 'staff'),
      defaultPortal: emp.defaultPortal || (emp.systemRoleId === 'kitchen' ? 'kitchen' : 'pos'),
      active: emp.status !== 'inactive',
    });
  });
  return Array.from(byEmail.values());
}

export const MANAGEMENT_PORTAL_PERMS = [
  'view_dashboard',
  'edit_orders',
  'manage_promotions',
  'manage_inventory',
  'manage_production',
  'manage_branch_transfer',
  'manage_variants_matrix',
  'manage_lot_expiry',
  'manage_serial_warranty',
  'manage_rental_contracts',
  'manage_fleet_consignment',
  'manage_utility_billing',
  'view_cost',
  'view_cashbook',
  'view_reports',
  'view_finance_reports',
  'manage_hr',
  'manage_payroll',
  'manage_roles',
];

export const PERMISSION_DEFINITIONS = [
  { key: 'view_dashboard', label: 'Xem Trang chủ Tổng quan' },
  { key: 'manage_pos', label: 'Bán hàng tại quầy (POS) & Thu tiền' },
  { key: 'edit_orders', label: 'Sửa / Hủy đơn đã chốt & Giảm giá trên POS' },
  { key: 'manage_bookings', label: 'Quản lý Đặt lịch, Lịch hẹn & Tiền cọc' },
  { key: 'manage_customers', label: 'Quản lý Khách hàng, Nhóm KH & Thẻ thành viên' },
  { key: 'manage_service_packages', label: 'Quản lý Thẻ liệu trình, Gói buổi & Check-in' },
  { key: 'manage_promotions', label: 'Quản lý Khuyến mãi & Giảm giá' },
  { key: 'manage_inventory', label: 'Quản lý Hàng hóa, Kho hàng, Nhập – Xuất & Sản xuất' },
  { key: 'manage_production', label: 'Quản lý Lệnh sản xuất theo mẻ (MFG-)' },
  { key: 'manage_branch_transfer', label: 'Quản lý Chuyển kho & Chia hàng chi nhánh (TRF-)' },
  { key: 'manage_variants_matrix', label: 'Quản lý Biến thể Size/Màu & Quy đổi đơn vị' },
  { key: 'manage_lot_expiry', label: 'Quản lý Lô hàng, Hạn sử dụng FEFO & Thu hồi lô' },
  { key: 'manage_serial_warranty', label: 'Quản lý IMEI/Serial, Bảo hành, Sửa chữa & Giặt sấy' },
  { key: 'manage_rental_contracts', label: 'Quản lý Hợp đồng (CONT-), Cho thuê (RNT-) & Hậu kỳ' },
  { key: 'manage_fleet_consignment', label: 'Quản lý Chuyến xe (TRP-), Vận đơn & Đối soát COD' },
  { key: 'manage_utility_billing', label: 'Quản lý Phòng/Ki-ốt & Chốt Điện – Nước (UTL-)' },
  { key: 'view_cost', label: 'Xem Giá vốn & Định lượng nguyên liệu' },
  { key: 'view_cashbook', label: 'Xem & Ghi Sổ Thu – Chi, Chi phí định kỳ' },
  { key: 'view_reports', label: 'Xem Báo cáo vận hành (Doanh thu, Mặt hàng, Kho, KM, NV)' },
  { key: 'view_finance_reports', label: 'Xem Báo cáo Tài chính & Lãi / Lỗ' },
  { key: 'manage_hr', label: 'Quản lý Nhân sự, Lịch ca, Ca làm & Chấm công' },
  { key: 'manage_payroll', label: 'Xem & Chốt Bảng lương nhân viên' },
  { key: 'manage_roles', label: 'Quản lý Vai trò & Phân quyền nhân sự' },
  { key: 'view_kitchen', label: 'Xem màn hình Bếp / Bar' },
];

export const DEFAULT_ROLE_PERMISSIONS = {
  manager: {
    view_dashboard: true,
    manage_pos: true,
    edit_orders: true,
    manage_bookings: true,
    manage_customers: true,
    manage_service_packages: true,
    manage_promotions: true,
    manage_inventory: true,
    manage_production: true,
    manage_branch_transfer: true,
    manage_variants_matrix: true,
    manage_lot_expiry: true,
    manage_serial_warranty: true,
    manage_rental_contracts: true,
    manage_fleet_consignment: true,
    manage_utility_billing: true,
    view_cost: false,
    view_cashbook: false,
    view_reports: true,
    view_finance_reports: false,
    manage_hr: true,
    manage_payroll: false,
    manage_roles: false,
    view_kitchen: true,
  },
  staff: {
    view_dashboard: false,
    manage_pos: true,
    edit_orders: false,
    manage_bookings: true,
    manage_customers: true,
    manage_service_packages: true,
    manage_promotions: false,
    manage_inventory: false,
    manage_production: false,
    manage_branch_transfer: false,
    manage_variants_matrix: false,
    manage_lot_expiry: false,
    manage_serial_warranty: false,
    manage_rental_contracts: false,
    manage_fleet_consignment: false,
    manage_utility_billing: false,
    view_cost: false,
    view_cashbook: false,
    view_reports: false,
    view_finance_reports: false,
    manage_hr: false,
    manage_payroll: false,
    manage_roles: false,
    view_kitchen: false,
  },
  kitchen: {
    view_dashboard: false,
    manage_pos: false,
    edit_orders: false,
    manage_bookings: false,
    manage_customers: false,
    manage_service_packages: false,
    manage_promotions: false,
    manage_inventory: false,
    manage_production: false,
    manage_branch_transfer: false,
    manage_variants_matrix: false,
    manage_lot_expiry: false,
    manage_serial_warranty: false,
    manage_rental_contracts: false,
    manage_fleet_consignment: false,
    manage_utility_billing: false,
    view_cost: false,
    view_cashbook: false,
    view_reports: false,
    view_finance_reports: false,
    manage_hr: false,
    manage_payroll: false,
    manage_roles: false,
    view_kitchen: true,
  },
};

export function hasPermission(roleMode, permKey, customPermissions = null) {
  if (roleMode === 'owner') return true;
  const rawRole = String(roleMode || 'staff').trim();
  const customRole = customPermissions?.[rawRole];
  if (customRole && typeof customRole[permKey] === 'boolean') {
    return customRole[permKey];
  }
  const roleKey = rawRole === 'manager' ? 'manager' : rawRole === 'kitchen' ? 'kitchen' : 'staff';
  const fallbackCustom = customPermissions?.[roleKey];
  if (fallbackCustom && typeof fallbackCustom[permKey] === 'boolean') {
    return fallbackCustom[permKey];
  }
  return Boolean(DEFAULT_ROLE_PERMISSIONS[roleKey]?.[permKey]);
}

export function canAssignStaffLogin(staffList = [], editingEmpId = '', accessRole = 'staff', limits = PLAN_LIMITS.free) {
  const maxStaff = Number(limits?.maxStaff ?? 0);
  const maxManagers = Number(limits?.maxManagers ?? 0);
  const normalizedRole = accessRole === 'manager' ? 'manager' : 'staff';
  const activeLogins = (staffList || []).filter(
    (e) =>
      e.id !== editingEmpId &&
      e.loginEnabled &&
      (String(e.loginEmail || '').trim().includes('@') || Boolean(e.loginPhone) || Boolean(e.authUid))
  );
  const usedTotal = activeLogins.length;
  const usedManagers = activeLogins.filter((e) => e.accessRole === 'manager').length;

  if (maxStaff !== -1 && maxStaff <= 0) {
    return {
      ok: false,
      usedTotal,
      usedManagers,
      reason: 'Gói hiện tại chưa có tài khoản nhân viên. Nâng cấp Cơ bản (4 NV), Nâng cao (4 Quản lý & 10 NV) hoặc Chuyên nghiệp (8 Quản lý & 30 NV) để cấp tài khoản.',
    };
  }
  if (maxStaff !== -1 && usedTotal >= maxStaff) {
    return {
      ok: false,
      usedTotal,
      usedManagers,
      reason:
        maxStaff === 1
          ? 'Gói Miễn phí hỗ trợ 1 Nhân viên. Nâng cấp Cơ bản (4 NV), Nâng cao (4 Quản lý & 10 NV) hoặc Chuyên nghiệp (8 Quản lý & 30 NV) để thêm nhân viên.'
          : `Đã đạt tối đa ${maxStaff} tài khoản nhân sự của gói hiện tại. Nâng cấp gói hoặc mua thêm Add-on nhân sự để mở rộng.`,
    };
  }
  if (normalizedRole === 'manager' && maxManagers !== -1 && usedManagers >= maxManagers) {
    return {
      ok: false,
      usedTotal,
      usedManagers,
      reason:
        maxManagers <= 0
          ? 'Gói hiện tại hỗ trợ Thu ngân (tối đa 4 NV ở gói Cơ bản) và chưa có tài khoản Quản lý. Nâng cấp Nâng cao (4 Quản lý & 10 NV) hoặc Chuyên nghiệp (8 Quản lý & 30 NV) để cấp quyền Quản lý.'
          : `Đã đạt tối đa ${maxManagers} tài khoản Quản lý của gói hiện tại. Nâng cấp Chuyên nghiệp để mở tới 8 Quản lý hoặc mua thêm Add-on Quản lý.`,
    };
  }
  return { ok: true, usedTotal, usedManagers, reason: '' };
}

export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function isSessionFresh(session, nowMs = Date.now()) {
  if (!session || typeof session !== 'object') return false;
  if (session.revoked === true || session.status === 'revoked') return false;
  const refNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const lastActive = Number(session.lastActiveMs || 0);
  if (!Number.isFinite(lastActive) || lastActive <= 0) return false;
  return (refNow - lastActive) <= SESSION_MAX_AGE_MS;
}

export function filterFreshSessions(sessions = [], nowMs = Date.now()) {
  return (Array.isArray(sessions) ? sessions : []).filter((s) => isSessionFresh(s, nowMs));
}

export function evaluateDeviceSessions(
  sessions = [],
  currentDeviceId = '',
  userEmail = '',
  roleMode = 'owner',
  limits = PLAN_LIMITS.free,
  options = {}
) {
  const rawNow = options && typeof options === 'object' ? options.nowMs : null;
  const hasNowMs = typeof rawNow === 'number' && Number.isFinite(rawNow);
  const expiredSessions = hasNowMs
    ? (sessions || []).filter((s) => {
        if (!s || typeof s !== 'object') return false;
        const lastActive = Number(s.lastActiveMs || 0);
        return !Number.isFinite(lastActive) || lastActive <= 0 || (rawNow - lastActive) > SESSION_MAX_AGE_MS;
      })
    : [];
  const expiredMeta = hasNowMs
    ? { expiredSessions, expiredCount: expiredSessions.length }
    : {};

  if (!currentDeviceId || !userEmail) {
    return { allowed: true, reason: '', ...expiredMeta };
  }
  const normEmail = String(userEmail).trim().toLowerCase();
  const mine = (sessions || [])
    .filter((s) => {
      if (!s || String(s.email || '').trim().toLowerCase() !== normEmail || s.revoked || s.status === 'revoked') {
        return false;
      }
      return !hasNowMs || isSessionFresh(s, rawNow);
    })
    .sort((a, b) => (Number(b.lastActiveMs) || 0) - (Number(a.lastActiveMs) || 0));

  const currentRec = (sessions || []).find(
    (s) => s && (s.deviceId === currentDeviceId || s.id === currentDeviceId) && String(s.email || '').trim().toLowerCase() === normEmail
  );
  if (currentRec?.revoked) {
    return {
      allowed: false,
      reason: 'Thiết bị này đã được Chủ tiệm đăng xuất từ xa.',
      ...expiredMeta,
    };
  }

  const maxPerUser =
    roleMode === 'owner'
      ? Math.max(1, Number(limits?.maxOwnerDevices) || 3)
      : Math.max(1, Number(limits?.maxStaffDevices) || 1);
  if (mine.length > maxPerUser) {
    const allowedIds = new Set(mine.slice(0, maxPerUser).map((s) => s.deviceId || s.id));
    if (!allowedIds.has(currentDeviceId)) {
      return {
        allowed: false,
        reason:
          roleMode === 'owner'
            ? `Tài khoản Chủ tiệm đã đạt tối đa ${maxPerUser} thiết bị hoạt động cùng lúc.`
            : 'Tài khoản nhân viên của bạn vừa đăng nhập trên một thiết bị khác.',
        ...expiredMeta,
      };
    }
  }
  return { allowed: true, reason: '', ...expiredMeta };
}

export function computeStockCancelReversal(record, currentStock = 0) {
  const sType = String(record?.slipType || '').toUpperCase();
  const rawQty = Number(record?.qty || 0);
  let delta = Number(record?.deltaQty);
  if (!Number.isFinite(delta)) {
    if (sType === 'XUAT') delta = -Math.abs(rawQty);
    else if (sType === 'KIEM_KE') delta = Number(record?.diffQty ?? rawQty);
    else delta = Math.abs(rawQty);
  }
  const cur = Number(currentStock || 0);
  return Math.max(0, Math.round((cur - delta) * 10000) / 10000);
}

export function buildUsageMeters({
  limits = PLAN_LIMITS.free,
  productsCount = 0,
  monthlyOrdersCount = 0,
  staffCount = 0,
  devicesCount = 1,
  branchesCount = 1,
  warehousesCount = 1,
  proActionsCount = 0,
  entitlement = null,
} = {}) {
  const safeLimits = limits && typeof limits === 'object' ? limits : PLAN_LIMITS.free;
  const extraStaff = Math.max(0, Number(entitlement?.extraStaff || 0) || 0);
  const extraManagers = Math.max(0, Number(entitlement?.extraManagers || 0) || 0);
  const totalExtraStaff = extraStaff + extraManagers;
  const extraBranches = Math.max(0, Number(entitlement?.extraBranches || 0) || 0);
  const extraWarehouses = Math.max(0, Number(entitlement?.extraWarehouses || 0) || 0);
  const ownerDevMax = Math.max(1, Number(safeLimits.maxOwnerDevices) || 3);
  const staffDevMax = Math.max(1, Number(safeLimits.maxStaffDevices) || 1);
  const rawMaxDevices = Number(safeLimits.maxDevices ?? 4);
  const maxStaffNum = Number(safeLimits.maxStaff ?? 0);
  const effectiveMaxDevices =
    rawMaxDevices === -1 || maxStaffNum === -1
      ? -1
      : Math.max(rawMaxDevices, ownerDevMax + Math.max(0, maxStaffNum) * staffDevMax);

  const rawItems = [
    {
      key: 'products',
      label: 'Sản phẩm & NVL',
      used: Math.max(0, Number(productsCount) || 0),
      max: Number(safeLimits.maxProducts ?? 200),
      extraNote: '',
    },
    {
      key: 'orders',
      label: 'Đơn hàng / tháng',
      used: Math.max(0, Number(monthlyOrdersCount) || 0),
      max: Number(safeLimits.monthlyOrders ?? 1500),
      extraNote: '',
    },
    {
      key: 'staff',
      label: 'Nhân sự đăng nhập',
      used: Math.max(0, Number(staffCount) || 0),
      max: Number(safeLimits.maxStaff ?? 1),
      extraNote: totalExtraStaff > 0 ? `+${totalExtraStaff} đã mua thêm` : '',
    },
    {
      key: 'devices',
      label: 'Thiết bị đồng thời',
      used: Math.max(0, Number(devicesCount) || 0),
      max: effectiveMaxDevices,
      extraNote: `Chủ tối đa ${ownerDevMax} máy • Nhân viên ${staffDevMax} máy/tài khoản`,
    },
    {
      key: 'branches',
      label: 'Chi nhánh',
      used: Math.max(0, Number(branchesCount) || 0),
      max: Number(safeLimits.maxBranches ?? 1),
      extraNote: extraBranches > 0 ? `+${extraBranches} đã mua thêm` : '',
    },
    {
      key: 'warehouses',
      label: 'Kho hàng',
      used: Math.max(0, Number(warehousesCount) || 0),
      max: Number(safeLimits.maxWarehouses ?? 1),
      extraNote: extraWarehouses > 0 ? `+${extraWarehouses} đã mua thêm` : '',
    },
    {
      key: 'exports',
      label: 'Xuất Excel / tháng',
      used: Math.max(0, Number(proActionsCount) || 0),
      max: Number(safeLimits.monthlyProActions ?? 30),
      extraNote: '',
    },
  ];

  return rawItems.map((m) => {
    const isUnlimited = m.max === -1;
    const rawRatio = !isUnlimited && m.max > 0 ? m.used / m.max : 0;
    const pct = isUnlimited
      ? 15
      : m.max > 0
      ? Math.min(100, Math.round(rawRatio * 100))
      : m.used > 0
      ? 100
      : 0;
    const isExhausted = !isUnlimited && (m.max > 0 ? m.used >= m.max : m.used > 0);
    const isWarning =
      !isUnlimited && !isExhausted && m.max > 0 && rawRatio >= USAGE_WARNING_THRESHOLD_PCT / 100;
    return {
      ...m,
      pct,
      isWarning,
      isExhausted,
    };
  });
}

export function getPlanExpiryMeta(tier = 'free', entitlement = null, nowMs = Date.now()) {
  const cleanTier = String(tier || entitlement?.tier || 'free').trim().toLowerCase();
  if (cleanTier.startsWith('lifetime')) {
    return {
      kind: 'lifetime',
      daysLeft: null,
      label: 'Trọn đời',
      dateStr: '',
      isExpiringSoon: false,
    };
  }

  const rawExp = entitlement?.expiresAt;
  let expMs = null;
  if (rawExp) {
    if (typeof rawExp?.toMillis === 'function') expMs = rawExp.toMillis();
    else if (typeof rawExp?.seconds === 'number') expMs = rawExp.seconds * 1000;
    else {
      const parsed = new Date(rawExp).getTime();
      if (!Number.isNaN(parsed)) expMs = parsed;
    }
  }

  if (expMs === null) {
    return {
      kind: 'unlimited',
      daysLeft: null,
      label: cleanTier === 'free' ? 'Đang sử dụng' : 'Đang hoạt động',
      dateStr: '',
      isExpiringSoon: false,
    };
  }

  const d = new Date(expMs);
  const dateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const diffMs = expMs - Number(nowMs || Date.now());
  if (diffMs <= 0) {
    return {
      kind: 'expired',
      daysLeft: 0,
      label: 'Đã hết hạn',
      dateStr,
      isExpiringSoon: true,
    };
  }

  const daysLeft = Math.max(1, Math.ceil(diffMs / 86400000));
  if (daysLeft <= 3) {
    return {
      kind: 'danger',
      daysLeft,
      label: `Còn ${daysLeft} ngày`,
      dateStr,
      isExpiringSoon: true,
    };
  }
  if (daysLeft <= EXPIRY_WARNING_DAYS) {
    return {
      kind: 'warn',
      daysLeft,
      label: `Còn ${daysLeft} ngày`,
      dateStr,
      isExpiringSoon: true,
    };
  }
  return {
    kind: 'ok',
    daysLeft,
    label: `Còn ${daysLeft} ngày`,
    dateStr,
    isExpiringSoon: false,
  };
}

export function calculateSubscriptionMonths({
  cycleId = '6month',
  isFirstPaidOrder = false,
  firstTimeBonusMonths = 1,
} = {}) {
  const cleanCycle = String(cycleId || '6month').trim().toLowerCase();
  let paidMonths = 6;
  let cycleBonusMonths = 1;
  if (cleanCycle === 'monthly' || cleanCycle === '1month') {
    paidMonths = 1;
    cycleBonusMonths = 0;
  } else if (cleanCycle === '3month' || cleanCycle === '3months' || cleanCycle === 'quarter') {
    paidMonths = 3;
    cycleBonusMonths = 0;
  } else if (cleanCycle === 'yearly' || cleanCycle === 'annual' || cleanCycle === 'year' || cleanCycle === '12month') {
    paidMonths = 12;
    cycleBonusMonths = 2;
  } else if (cleanCycle === '6month' || cleanCycle === '6months' || cleanCycle === 'half_year') {
    paidMonths = 6;
    cycleBonusMonths = 1;
  }

  const rawFirst = Number(firstTimeBonusMonths);
  const safeFirst = Number.isFinite(rawFirst) ? Math.max(0, Math.floor(rawFirst)) : 1;
  const appliedFirstTime = isFirstPaidOrder ? safeFirst : 0;
  const totalMonths = paidMonths + cycleBonusMonths + appliedFirstTime;
  return {
    paidMonths,
    cycleBonusMonths,
    firstTimeBonusMonths: appliedFirstTime,
    totalMonths,
    durationDays: totalMonths * 30,
  };
}

export function computeHistoryCutoffMs(limits, nowMs = Date.now()) {
  if (!limits || typeof limits !== 'object') return null;
  const rawDays = limits.historyDaysLimit;
  if (rawDays === undefined || rawDays === null) return null;
  const days = Number(rawDays);
  if (!Number.isFinite(days) || days === -1 || days <= 0) return null;
  const safeNowMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  return safeNowMs - days * 86400000;
}

export function isWithinHistoryWindow(record, limits, nowMs = Date.now()) {
  const cutoffMs = computeHistoryCutoffMs(limits, nowMs);
  if (cutoffMs === null) return true;
  if (!record || typeof record !== 'object') return true;
  let tsMs = parseTimestampMs(record.createdAtMs);
  if (tsMs === null) tsMs = parseTimestampMs(record.createdAt);
  if (tsMs === null) {
    const parsedDate = parseItemDate(record);
    if (parsedDate && !Number.isNaN(parsedDate.getTime())) {
      tsMs = parsedDate.getTime();
    }
  }
  if (tsMs === null || !Number.isFinite(tsMs)) return true;
  return tsMs >= cutoffMs;
}
