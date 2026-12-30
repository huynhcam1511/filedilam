function toSafePositiveNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function roundQty(val) {
  return Math.round((Number(val) || 0) * 10000) / 10000;
}

function makeSixDigitId(prefix, existingList = [], offset = 0) {
  const used = new Set((Array.isArray(existingList) ? existingList : []).map((x) => String(x?.id || '')));
  let seq = (Date.now() + offset) % 1000000;
  for (let i = 0; i < 50; i += 1) {
    const cand = `${prefix}-${String((seq + i * 7) % 1000000).padStart(6, '0')}`;
    if (!used.has(cand)) return cand;
  }
  return `${prefix}-${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`;
}

function isValidCalendarYmd(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1970 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Normalize dd/mm/yyyy, d/m/yyyy, yyyy-mm-dd, or ISO timestamp into YYYY-MM-DD (or '').
 */
export function normalizeExpiryIso(raw) {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim();
  if (!s) return '';

  // YYYY-MM-DD or YYYY/MM/DD (with optional time suffix)
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (!isValidCalendarYmd(y, mo, d)) return '';
    return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // dd/mm/yyyy or dd-mm-yyyy
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (!isValidCalendarYmd(y, mo, d)) return '';
    return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  return '';
}

/**
 * Format YYYY-MM-DD (or dd/mm/yyyy) into dd/mm/yyyy (or '').
 */
export function formatExpiryDmy(iso) {
  const norm = normalizeExpiryIso(iso);
  if (!norm) return '';
  const [y, m, d] = norm.split('-');
  return `${d}/${m}/${y}`;
}

function parseUtcDayMs(isoYmd) {
  const norm = normalizeExpiryIso(isoYmd);
  if (!norm) return null;
  const [y, m, d] = norm.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Evaluate expiry alert metadata for a given ISO/DMY date.
 * Returns { level: 'expired' | 'expiring_soon' | 'ok' | 'none', daysLeft, label }.
 */
export function getExpiryAlertMeta(expiryIso, todayIso = '', warnDays = 30) {
  const normExp = normalizeExpiryIso(expiryIso);
  if (!normExp) {
    return { level: 'none', daysLeft: null, label: '' };
  }
  const refToday = normalizeExpiryIso(todayIso) || new Date().toISOString().slice(0, 10);
  const expMs = parseUtcDayMs(normExp);
  const todayMs = parseUtcDayMs(refToday);
  if (expMs === null || todayMs === null) {
    return { level: 'none', daysLeft: null, label: '' };
  }
  const daysLeft = Math.round((expMs - todayMs) / 86400000);
  const safeWarn = Math.max(0, Number(warnDays) || 30);

  if (daysLeft < 0) {
    return {
      level: 'expired',
      daysLeft,
      label: `Đã hết hạn (${Math.abs(daysLeft)} ngày)`,
    };
  }
  if (daysLeft === 0) {
    return {
      level: 'expiring_soon',
      daysLeft: 0,
      label: 'Hết hạn hôm nay',
    };
  }
  if (daysLeft <= safeWarn) {
    return {
      level: 'expiring_soon',
      daysLeft,
      label: `Cận date (${daysLeft} ngày)`,
    };
  }
  return {
    level: 'ok',
    daysLeft,
    label: `Còn ${daysLeft} ngày`,
  };
}

/**
 * Sort active positive-qty lots by earliest expiryDate ascending (empty expiry last).
 */
export function sortLotsFefo(lots = []) {
  if (!Array.isArray(lots)) return [];
  return lots
    .filter((l) => l && l.active !== false && l.status !== 'cancelled' && toSafePositiveNumber(l.qty, 0) > 0)
    .map((l) => ({
      ...l,
      expiryDate: normalizeExpiryIso(l.expiryDate),
      qty: roundQty(l.qty),
    }))
    .sort((a, b) => {
      const ea = a.expiryDate || '9999-12-31';
      const eb = b.expiryDate || '9999-12-31';
      if (ea !== eb) return ea.localeCompare(eb);
      const ca = Number(a.createdAtMs || 0);
      const cb = Number(b.createdAtMs || 0);
      if (ca !== cb) return ca - cb;
      return String(a.lotCode || '').localeCompare(String(b.lotCode || ''), 'vi');
    });
}

/**
 * Add a new lot or merge quantity into an existing active lot with matching lotCode + expiryDate.
 */
export function addOrMergeLot(existingLots = [], { lotCode = '', expiryDate = '', mfgDate = '', qty = 0, cost = 0, stockInId = '' } = {}) {
  const list = Array.isArray(existingLots) ? existingLots.map((l) => ({ ...l })) : [];
  const qtyNum = roundQty(Math.max(0, toSafePositiveNumber(qty, 0)));
  if (qtyNum <= 0) return list;

  const normExp = normalizeExpiryIso(expiryDate);
  const normMfg = normalizeExpiryIso(mfgDate);
  const cleanCode =
    String(lotCode || '').trim() ||
    (normExp ? `LOT-${normExp.replace(/-/g, '')}` : makeSixDigitId('LOT', list));
  const cleanCost = Math.max(0, toSafePositiveNumber(cost, 0));
  const cleanStockInId = String(stockInId || '').trim();

  const matchIdx = list.findIndex(
    (l) =>
      l &&
      l.active !== false &&
      l.status !== 'cancelled' &&
      String(l.lotCode || '').trim().toLowerCase() === cleanCode.toLowerCase() &&
      normalizeExpiryIso(l.expiryDate) === normExp
  );

  if (matchIdx >= 0) {
    const cur = list[matchIdx];
    list[matchIdx] = {
      ...cur,
      lotCode: cur.lotCode || cleanCode,
      expiryDate: normExp,
      mfgDate: cur.mfgDate || normMfg,
      qty: roundQty((Number(cur.qty) || 0) + qtyNum),
      cost: cleanCost > 0 ? cleanCost : Number(cur.cost) || 0,
      ...(cleanStockInId ? { stockInId: cleanStockInId } : {}),
      active: true,
      updatedAtMs: Date.now(),
    };
  } else {
    list.push({
      id: makeSixDigitId('LOT', list),
      lotCode: cleanCode,
      expiryDate: normExp,
      mfgDate: normMfg,
      qty: qtyNum,
      cost: cleanCost,
      stockInId: cleanStockInId,
      active: true,
      createdAtMs: Date.now(),
    });
  }

  const activeSorted = sortLotsFefo(list);
  const inactiveOrZero = list.filter(
    (l) => l && (l.active === false || l.status === 'cancelled' || toSafePositiveNumber(l.qty, 0) <= 0)
  );
  return [...activeSorted, ...inactiveOrZero];
}

/**
 * Deduct qtyToDeduct using FEFO (First Expired, First Out) across active lots.
 */
export function deductLotsFefo(existingLots = [], qtyToDeduct = 0) {
  const targetQty = roundQty(Math.max(0, toSafePositiveNumber(qtyToDeduct, 0)));
  const list = Array.isArray(existingLots) ? existingLots.map((l) => ({ ...l })) : [];
  if (targetQty <= 0 || list.length === 0) {
    return { nextLots: list, lotAllocations: [], remainingUncovered: targetQty };
  }

  const fefoOrder = sortLotsFefo(list);
  let remaining = targetQty;
  const lotAllocations = [];
  const deductById = new Map();

  for (const lot of fefoOrder) {
    if (remaining <= 0) break;
    const avail = roundQty(Math.max(0, Number(lot.qty) || 0));
    if (avail <= 0) continue;
    const take = roundQty(Math.min(avail, remaining));
    if (take <= 0) continue;
    deductById.set(lot.id, roundQty((deductById.get(lot.id) || 0) + take));
    lotAllocations.push({
      lotId: lot.id,
      lotCode: lot.lotCode || '',
      expiryDate: normalizeExpiryIso(lot.expiryDate),
      qty: take,
    });
    remaining = roundQty(Math.max(0, remaining - take));
  }

  const nextLots = list.map((l) => {
    if (!l || !deductById.has(l.id)) return l;
    const taken = deductById.get(l.id);
    return {
      ...l,
      qty: roundQty(Math.max(0, (Number(l.qty) || 0) - taken)),
      updatedAtMs: Date.now(),
    };
  });

  return {
    nextLots,
    lotAllocations,
    remainingUncovered: remaining,
  };
}

/**
 * Restore lot quantities from recorded lotAllocations (order cancel/return or stock-in reversal).
 */
export function reverseLotAllocations(existingLots = [], lotAllocations = []) {
  const list = Array.isArray(existingLots) ? existingLots.map((l) => ({ ...l })) : [];
  if (!Array.isArray(lotAllocations) || lotAllocations.length === 0) return list;

  lotAllocations.forEach((alloc) => {
    const restoreQty = roundQty(Math.max(0, toSafePositiveNumber(alloc?.qty, 0)));
    if (restoreQty <= 0) return;

    const allocLotId = String(alloc?.lotId || '').trim();
    const allocCode = String(alloc?.lotCode || '').trim().toLowerCase();
    const allocExp = normalizeExpiryIso(alloc?.expiryDate);

    let idx = allocLotId ? list.findIndex((l) => l && String(l.id || '') === allocLotId) : -1;
    if (idx < 0 && (allocCode || allocExp)) {
      idx = list.findIndex(
        (l) =>
          l &&
          String(l.lotCode || '').trim().toLowerCase() === allocCode &&
          normalizeExpiryIso(l.expiryDate) === allocExp
      );
    }

    if (idx >= 0) {
      const cur = list[idx];
      list[idx] = {
        ...cur,
        qty: roundQty(Math.max(0, Number(cur.qty) || 0) + restoreQty),
        active: cur.status === 'cancelled' ? cur.active : true,
        updatedAtMs: Date.now(),
      };
    } else {
      list.push({
        id: allocLotId || makeSixDigitId('LOT', list),
        lotCode: alloc?.lotCode || (allocExp ? `LOT-${allocExp.replace(/-/g, '')}` : 'LOT-RESTORE'),
        expiryDate: allocExp,
        mfgDate: '',
        qty: restoreQty,
        cost: 0,
        stockInId: '',
        active: true,
        createdAtMs: Date.now(),
      });
    }
  });

  return list;
}

/**
 * Return earliest active lot with qty > 0 and a valid expiryDate (or null).
 */
export function getNearestExpiryLot(lots = []) {
  const sorted = sortLotsFefo(lots);
  return sorted.find((l) => Boolean(normalizeExpiryIso(l?.expiryDate))) || null;
}

function parseAxisTokens(raw) {
  const arr = Array.isArray(raw)
    ? raw
    : String(raw || '')
        .split(/[,;\n/|]+/)
        .map((s) => s.trim());
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Generate a Size x Color variant matrix while preserving stock, SKU, barcode, price & cost of matching variants.
 */
export function generateVariantMatrix({
  sizes = [],
  colors = [],
  basePrice = 0,
  baseCost = 0,
  baseSku = '',
  existingVariants = [],
} = {}) {
  const sizeList = parseAxisTokens(sizes);
  const colorList = parseAxisTokens(colors);
  const existing = Array.isArray(existingVariants) ? existingVariants : [];
  const safePrice = Math.max(0, toSafePositiveNumber(basePrice, 0));
  const safeCost = Math.max(0, toSafePositiveNumber(baseCost, 0));
  const cleanBaseSku = String(baseSku || '').trim();

  if (sizeList.length === 0 && colorList.length === 0) {
    return existing.map((v) => ({ ...v }));
  }

  const effSizes = sizeList.length > 0 ? sizeList : [''];
  const effColors = colorList.length > 0 ? colorList : [''];
  const result = [];
  let seqOffset = 0;

  for (const size of effSizes) {
    for (const color of effColors) {
      const name = [size, color].filter(Boolean).join(' / ');
      const found = existing.find((v) => {
        if (!v) return false;
        const vs = String(v.size || '').trim().toLowerCase();
        const vc = String(v.color || '').trim().toLowerCase();
        if (vs || vc) {
          return vs === size.toLowerCase() && vc === color.toLowerCase();
        }
        return String(v.name || '').trim().toLowerCase() === name.toLowerCase();
      });

      const autoSkuSuffix = [size, color]
        .filter(Boolean)
        .map((x) => x.replace(/\s+/g, '').toUpperCase())
        .join('-');
      const fallbackSku = cleanBaseSku ? `${cleanBaseSku}-${autoSkuSuffix}` : '';

      const id = found?.id || makeSixDigitId('VAR', [...existing, ...result], seqOffset);
      seqOffset += 3;

      result.push({
        id,
        name,
        size,
        color,
        sku: found?.sku !== undefined && found.sku !== '' ? String(found.sku) : fallbackSku,
        barcode: found?.barcode ? String(found.barcode) : '',
        price:
          found?.price !== undefined && found.price !== null && found.price !== ''
            ? Math.max(0, toSafePositiveNumber(found.price, safePrice))
            : safePrice,
        extraPrice: Math.max(0, toSafePositiveNumber(found?.extraPrice, 0)),
        cost:
          found?.cost !== undefined && found.cost !== null && found.cost !== ''
            ? Math.max(0, toSafePositiveNumber(found.cost, safeCost))
            : safeCost,
        stock: Math.max(0, roundQty(toSafePositiveNumber(found?.stock, 0))),
        active: found ? found.active !== false && found.status !== 'cancelled' : true,
      });
    }
  }

  return result;
}

/**
 * Return true iff at least one active variant explicitly tracks per-variant stock.
 */
export function hasTrackedVariantStocks(variants = []) {
  return (
    Array.isArray(variants) &&
    variants.some(
      (v) =>
        v &&
        v.active !== false &&
        v.status !== 'cancelled' &&
        v.stock !== undefined &&
        v.stock !== null &&
        v.stock !== ''
    )
  );
}

/**
 * Sum stock across active variants.
 */
export function sumVariantStocks(variants = []) {
  if (!Array.isArray(variants) || variants.length === 0) return 0;
  const sum = variants
    .filter((v) => v && v.active !== false && v.status !== 'cancelled')
    .reduce((acc, v) => acc + Math.max(0, toSafePositiveNumber(v.stock, 0)), 0);
  return roundQty(sum);
}

function findVariantIndex(variants, variantIdOrName) {
  if (!Array.isArray(variants) || !variantIdOrName) return -1;
  const needle = String(variantIdOrName).trim();
  if (!needle) return -1;
  let idx = variants.findIndex((v) => v && String(v.id || '').trim() === needle);
  if (idx >= 0) return idx;
  const low = needle.toLowerCase();
  idx = variants.findIndex((v) => v && String(v.name || '').trim().toLowerCase() === low);
  return idx;
}

/**
 * Deduct qty from the matching variant's stock (clamped at 0). Returns updated variants array.
 */
export function deductVariantStock(variants = [], variantIdOrName = '', qty = 0) {
  if (!Array.isArray(variants)) return [];
  const next = variants.map((v) => ({ ...v }));
  const deductQty = roundQty(Math.max(0, toSafePositiveNumber(qty, 0)));
  if (deductQty <= 0) return next;
  const idx = findVariantIndex(next, variantIdOrName);
  if (idx < 0) return next;
  const target = next[idx];
  if (!target || target.stock === undefined || target.stock === null || target.stock === '') {
    return next;
  }
  const cur = Math.max(0, toSafePositiveNumber(target.stock, 0));
  next[idx].stock = roundQty(Math.max(0, cur - deductQty));
  return next;
}

/**
 * Restore qty back to the matching variant's stock. Returns updated variants array.
 */
export function restoreVariantStock(variants = [], variantIdOrName = '', qty = 0) {
  if (!Array.isArray(variants)) return [];
  const next = variants.map((v) => ({ ...v }));
  const restoreQty = roundQty(Math.max(0, toSafePositiveNumber(qty, 0)));
  if (restoreQty <= 0) return next;
  const idx = findVariantIndex(next, variantIdOrName);
  if (idx < 0) return next;
  const target = next[idx];
  if (!target || target.stock === undefined || target.stock === null || target.stock === '') {
    return next;
  }
  const cur = Math.max(0, toSafePositiveNumber(target.stock, 0));
  next[idx].stock = roundQty(cur + restoreQty);
  return next;
}
