export const APP_ID = 'pos';

export const PLAN_LIMITS = {
  free: {
    label: 'Miễn phí',
    maxProducts: 50,
    monthlyOrders: 150,
    maxStaff: 0,
    maxBranches: 1,
    monthlyProActions: 5,
  },
  starter: {
    label: 'Starter (Trọn đời 1 chủ)',
    maxProducts: -1,
    monthlyOrders: -1,
    maxStaff: 0,
    maxBranches: 1,
    monthlyProActions: 20,
  },
  plus: {
    label: 'Plus (Thêm nhân viên)',
    maxProducts: -1,
    monthlyOrders: -1,
    maxStaff: 3,
    maxBranches: 1,
    monthlyProActions: 50,
  },
  pro: {
    label: 'Pro (Nhiều chi nhánh)',
    maxProducts: -1,
    monthlyOrders: -1,
    maxStaff: 10,
    maxBranches: 5,
    monthlyProActions: -1,
  },
};

export function getMonthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function getEffectiveLimits(tier = 'free', freeBetaMode = false) {
  if (freeBetaMode && tier === 'free') {
    return {
      label: 'Free Beta (Mở rộng rãi)',
      maxProducts: 500,
      monthlyOrders: 2000,
      maxStaff: 0,
      monthlyProActions: 50,
    };
  }
  return PLAN_LIMITS[tier] || PLAN_LIMITS.free;
}

export function canCreateProduct(currentCount, limits) {
  if (!limits || limits.maxProducts === -1) return true;
  return currentCount < limits.maxProducts;
}

export function canCreateOrder(monthlyOrdersCount, limits) {
  if (!limits || limits.monthlyOrders === -1) return true;
  return monthlyOrdersCount < limits.monthlyOrders;
}

export function canUseProAction(monthlyProActionsCount, limits) {
  if (!limits || limits.monthlyProActions === -1) return true;
  return monthlyProActionsCount < limits.monthlyProActions;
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
    const qty = Math.max(0, Number(r.qty) || 0);
    return sum + Math.round(unitCost * qty);
  }, 0);
}

export function computeStockDeductions(cartItems = [], productDocsMap = {}) {
  const deductions = {};
  for (const item of cartItems || []) {
    const soldQty = Math.max(0, Number(item.qty) || 0);
    if (soldQty <= 0) continue;
    const pData = productDocsMap[item.id];
    const recipe = Array.isArray(pData?.recipe) ? pData.recipe : [];
    if (recipe.length > 0) {
      for (const r of recipe) {
        if (!r.materialId) continue;
        const matQty = Math.max(0, Number(r.qty) || 0) * soldQty;
        if (matQty > 0) {
          deductions[r.materialId] = (deductions[r.materialId] || 0) + matQty;
        }
      }
    } else {
      deductions[item.id] = (deductions[item.id] || 0) + soldQty;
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

export function buildVietQrUrl({ bankBin, accountNo, accountName, amount, addInfo }) {
  if (!bankBin || !accountNo) return '';
  const cleanAmt = Math.max(0, Math.round(Number(amount) || 0));
  const params = new URLSearchParams();
  if (cleanAmt > 0) params.set('amount', String(cleanAmt));
  if (addInfo) params.set('addInfo', String(addInfo).slice(0, 50));
  if (accountName) params.set('accountName', String(accountName).slice(0, 50));
  return `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
}
