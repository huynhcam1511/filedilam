export const SECURITY_NAV_LABELS = {
  settingsLabel: 'Thiết lập',
  securityLabel: 'Bảo mật & Khóa sổ',
};

export function getAuditLogStorageKey(wsId) {
  return `fdl_audit_logs_${wsId || 'demo'}`;
}

export function loadAuditLogs(wsId) {
  try {
    const raw = localStorage.getItem(getAuditLogStorageKey(wsId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function formatAuditTime(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(dateObj.getDate())}/${pad(dateObj.getMonth() + 1)}/${dateObj.getFullYear()} ${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`;
}

let lastAuditLogSeq = 0;

export function recordAuditLog(wsId, payload = {}) {
  const now = new Date();
  const current = loadAuditLogs(wsId);
  const existingIds = new Set(current.map((it) => it?.id).filter(Boolean));
  lastAuditLogSeq = Math.max(Date.now(), lastAuditLogSeq + 1);
  let logId = `LOG-${String(lastAuditLogSeq % 1000000).padStart(6, '0')}`;
  let guard = 0;
  while (existingIds.has(logId) && guard < 1000) {
    lastAuditLogSeq += 1;
    logId = `LOG-${String(lastAuditLogSeq % 1000000).padStart(6, '0')}`;
    guard += 1;
  }
  const entry = {
    id: logId,
    ts: now.getTime(),
    timeStr: formatAuditTime(now),
    actorEmail: payload.actorEmail || 'chu-tiem@filedilam.vn',
    actorName: payload.actorName || 'Chủ tiệm',
    actorRole: payload.actorRole || 'owner',
    memberCode: payload.memberCode || '',
    branchId: payload.branchId || '',
    branchName: payload.branchName || 'Cửa hàng chính',
    action: payload.action || 'UPDATE', // CREATE | UPDATE | DELETE | CONFIG | SECURITY
    module: payload.module || 'Hệ thống',
    summary: payload.summary || '',
    geoNote: payload.geoNote || '',
    meta: payload.meta || null,
  };
  const next = [entry, ...current].slice(0, 300);
  try {
    localStorage.setItem(getAuditLogStorageKey(wsId), JSON.stringify(next));
  } catch {}
  return { entry, next };
}

export const ORDER_AUDIT_LABELS = {
  status: 'Trạng thái',
  shippingStatus: 'Trạng thái giao hàng',
  codStatus: 'Đối soát COD',
  trackingCode: 'Mã vận đơn',
  carrier: 'Đơn vị vận chuyển',
  customerName: 'Tên khách hàng',
  customerPhone: 'SĐT khách',
  shippingAddress: 'Địa chỉ giao',
  note: 'Ghi chú',
  total: 'Tổng tiền',
  paymentMethod: 'Thanh toán',
};

export function buildFieldDiffs(prevObj = {}, patch = {}, labelMap = ORDER_AUDIT_LABELS) {
  if (!patch || typeof patch !== 'object') return { summaryText: '', changes: [] };
  const changes = [];
  for (const [k, nextVal] of Object.entries(patch)) {
    if (!labelMap[k]) continue;
    const prevVal = prevObj?.[k];
    const fmt = (v) => {
      if (v === null || v === undefined || v === '') return 'Trống';
      if (typeof v === 'number') return new Intl.NumberFormat('vi-VN').format(v);
      return String(v);
    };
    const bStr = fmt(prevVal);
    const aStr = fmt(nextVal);
    if (bStr !== aStr) {
      changes.push({ field: k, label: labelMap[k], before: bStr, after: aStr });
    }
  }
  const summaryText = changes.map((c) => `${c.label}: ${c.before} → ${c.after}`).join(' • ');
  return { summaryText, changes };
}

export function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function normalizeDateToYmd(dateInput) {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '';

  const formatLocalYmd = (d) => {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const makeValidYmd = (year, month, day) => {
    const y = Number(year);
    const m = Number(month);
    const d = Number(day);
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return '';
    if (m < 1 || m > 12 || d < 1 || d > 31) return '';
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };

  if (dateInput instanceof Date) {
    return formatLocalYmd(dateInput);
  }

  if (typeof dateInput === 'number' && Number.isFinite(dateInput)) {
    return formatLocalYmd(new Date(dateInput));
  }

  if (typeof dateInput === 'object') {
    if (typeof dateInput.toDate === 'function') {
      return formatLocalYmd(dateInput.toDate());
    }
    const secs = typeof dateInput.seconds === 'number'
      ? dateInput.seconds
      : (typeof dateInput._seconds === 'number' ? dateInput._seconds : null);
    if (secs !== null && Number.isFinite(secs)) {
      return formatLocalYmd(new Date(secs * 1000));
    }
    return '';
  }

  const raw = String(dateInput).trim();
  if (!raw) return '';

  const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\b|$|[T\s])/);
  if (dmyMatch) {
    return makeValidYmd(dmyMatch[3], dmyMatch[2], dmyMatch[1]);
  }

  const ymdMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (ymdMatch) {
    return makeValidYmd(ymdMatch[1], ymdMatch[2], ymdMatch[3]);
  }

  const parsed = new Date(raw);
  return formatLocalYmd(parsed);
}

export function isDateLocked(dateInput, securityConfig) {
  if (!securityConfig || !securityConfig.lockBeforeEnabled) return false;
  const lockYmd = normalizeDateToYmd(securityConfig.lockBeforeDate);
  if (!lockYmd) return false;
  const targetYmd = normalizeDateToYmd(dateInput);
  if (!targetYmd) return false;
  return targetYmd < lockYmd;
}

const VALID_POS_LOCK_IDLE_MINUTES = new Set([0, 5, 15, 30]);

export function normalizePosLockIdleMinutes(rawValue, fallback = 15) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) return fallback;
  const num = Number(rawValue);
  if (Number.isFinite(num) && VALID_POS_LOCK_IDLE_MINUTES.has(num)) {
    return num;
  }
  return fallback;
}

export function loadSecurityConfig(wsId, ownerEmailDefault = '') {
  const defaults = {
    ownerEmail: ownerEmailDefault || '',
    staffMembers: [],
    storeLocations: [],
    requireGpsForStaff: false,
    lockBeforeEnabled: false,
    lockBeforeDate: '',
    requirePwdOnExcelExport: false,
    requirePwdOnPosToAdmin: false,
    managerPasscodeHash: '',
    posLockIdleMinutes: 15,
  };
  try {
    const raw = localStorage.getItem(`fdl_security_cfg_${wsId || 'demo'}`);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      return {
        ownerEmail: parsed.ownerEmail || ownerEmailDefault || '',
        staffMembers: Array.isArray(parsed.staffMembers) ? parsed.staffMembers : [],
        storeLocations: Array.isArray(parsed.storeLocations) ? parsed.storeLocations : [],
        requireGpsForStaff: !!parsed.requireGpsForStaff,
        lockBeforeEnabled: !!parsed.lockBeforeEnabled,
        lockBeforeDate: normalizeDateToYmd(parsed.lockBeforeDate || ''),
        requirePwdOnExcelExport: !!parsed.requirePwdOnExcelExport,
        requirePwdOnPosToAdmin: !!parsed.requirePwdOnPosToAdmin,
        managerPasscodeHash: typeof parsed.managerPasscodeHash === 'string' ? parsed.managerPasscodeHash.trim().toLowerCase() : '',
        posLockIdleMinutes: normalizePosLockIdleMinutes(parsed.posLockIdleMinutes, 15),
      };
    }
  } catch {}
  return defaults;
}

export function saveSecurityConfig(wsId, cfg) {
  try {
    const next = {
      ownerEmail: cfg?.ownerEmail || '',
      staffMembers: Array.isArray(cfg?.staffMembers) ? cfg.staffMembers : [],
      storeLocations: Array.isArray(cfg?.storeLocations) ? cfg.storeLocations : [],
      requireGpsForStaff: !!cfg?.requireGpsForStaff,
      lockBeforeEnabled: !!cfg?.lockBeforeEnabled,
      lockBeforeDate: normalizeDateToYmd(cfg?.lockBeforeDate || ''),
      requirePwdOnExcelExport: !!cfg?.requirePwdOnExcelExport,
      requirePwdOnPosToAdmin: !!cfg?.requirePwdOnPosToAdmin,
      managerPasscodeHash: typeof cfg?.managerPasscodeHash === 'string' ? cfg.managerPasscodeHash.trim().toLowerCase() : '',
      posLockIdleMinutes: normalizePosLockIdleMinutes(cfg?.posLockIdleMinutes, 15),
    };
    localStorage.setItem(`fdl_security_cfg_${wsId || 'demo'}`, JSON.stringify(next));
  } catch {}
}

export function getPosLockModeStorageKey(wsId) {
  return `fdl_pos_lock_mode_${wsId || 'demo'}`;
}

export function getPosLockModeStorage(wsId) {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(getPosLockModeStorageKey(wsId)) === '1';
  } catch {
    return false;
  }
}

export function setPosLockModeStorage(wsId, enabled) {
  const flag = Boolean(enabled);
  try {
    if (typeof localStorage === 'undefined') return flag;
    const key = getPosLockModeStorageKey(wsId);
    if (flag) {
      localStorage.setItem(key, '1');
    } else {
      localStorage.setItem(key, '0');
    }
  } catch {}
  return flag;
}

export function getPasscodeLockoutStorageKey(wsId) {
  return `fdl_passcode_lockout_${wsId || 'demo'}`;
}

export function loadPasscodeLockoutState(wsId, nowMs = Date.now()) {
  const fallback = { attempts: 0, cooldownUntilMs: 0 };
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(getPasscodeLockoutStorageKey(wsId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const attempts = Math.max(0, Math.floor(Number(parsed.attempts) || 0));
    const cooldownUntilMs = Math.max(0, Math.floor(Number(parsed.cooldownUntilMs) || 0));
    if (cooldownUntilMs > 0 && cooldownUntilMs <= nowMs) {
      const reset = { attempts: 0, cooldownUntilMs: 0 };
      localStorage.setItem(getPasscodeLockoutStorageKey(wsId), JSON.stringify(reset));
      return reset;
    }
    return { attempts, cooldownUntilMs };
  } catch {
    return fallback;
  }
}

export function savePasscodeLockoutState(wsId, state = {}) {
  const next = {
    attempts: Math.max(0, Math.floor(Number(state?.attempts) || 0)),
    cooldownUntilMs: Math.max(0, Math.floor(Number(state?.cooldownUntilMs) || 0)),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getPasscodeLockoutStorageKey(wsId), JSON.stringify(next));
    }
  } catch {}
  return next;
}

export function clearPasscodeLockoutState(wsId) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(getPasscodeLockoutStorageKey(wsId));
    }
  } catch {}
  return { attempts: 0, cooldownUntilMs: 0 };
}
