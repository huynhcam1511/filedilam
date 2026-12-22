export const APP_ID = 'pos';

export const PLAN_LIMITS = {
  free: {
    label: 'Miễn phí',
    maxProducts: 100,
    monthlyOrders: 300,
    maxStaff: 0,
    monthlyProActions: 5,
  },
  starter: {
    label: 'Khởi đầu (Trọn đời 1 chủ)',
    maxProducts: -1,
    monthlyOrders: -1,
    maxStaff: 0,
    monthlyProActions: 20,
  },
  pro: {
    label: 'Mở rộng (Pro)',
    maxProducts: -1,
    monthlyOrders: -1,
    maxStaff: 10,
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

export function calculateCartTotals(items, discount = 0) {
  const subtotal = (items || []).reduce(
    (sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 0),
    0
  );
  const safeDiscount = Math.max(0, Math.min(subtotal, Number(discount) || 0));
  const total = subtotal - safeDiscount;
  return { subtotal, discount: safeDiscount, total };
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
