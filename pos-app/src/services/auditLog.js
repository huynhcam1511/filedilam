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

export function recordAuditLog(wsId, payload = {}) {
  const now = new Date();
  const entry = {
    id: `LOG-${String(Date.now()).slice(-6)}`,
    ts: now.getTime(),
    timeStr: formatAuditTime(now),
    actorEmail: payload.actorEmail || 'chu-tiem@filedilam.vn',
    actorName: payload.actorName || 'Chủ tiệm',
    actorRole: payload.actorRole || 'owner',
    action: payload.action || 'UPDATE', // CREATE | UPDATE | DELETE | CONFIG | SECURITY
    module: payload.module || 'Hệ thống',
    summary: payload.summary || '',
    geoNote: payload.geoNote || '',
  };
  const current = loadAuditLogs(wsId);
  const next = [entry, ...current].slice(0, 300);
  try {
    localStorage.setItem(getAuditLogStorageKey(wsId), JSON.stringify(next));
  } catch {}
  return { entry, next };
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

export function loadSecurityConfig(wsId, ownerEmailDefault = '') {
  try {
    const raw = localStorage.getItem(`fdl_security_cfg_${wsId || 'demo'}`);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      return {
        ownerEmail: parsed.ownerEmail || ownerEmailDefault || '',
        staffMembers: Array.isArray(parsed.staffMembers) ? parsed.staffMembers : [],
        storeLocations: Array.isArray(parsed.storeLocations) ? parsed.storeLocations : [],
        requireGpsForStaff: !!parsed.requireGpsForStaff,
      };
    }
  } catch {}
  return {
    ownerEmail: ownerEmailDefault || '',
    staffMembers: [],
    storeLocations: [],
    requireGpsForStaff: false,
  };
}

export function saveSecurityConfig(wsId, cfg) {
  try {
    localStorage.setItem(`fdl_security_cfg_${wsId || 'demo'}`, JSON.stringify(cfg));
  } catch {}
}
