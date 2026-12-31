import { extractTechnicalErrorDetails, translateAppError } from './errorMessages';

export const SESSION_ERROR_STORAGE_KEY = 'fdl_last_session_error';
export const SESSION_ERROR_EVENT = 'fdl:session-error';
export const MAX_SCREENSHOT_CHARS = 180000;
const SESSION_STORAGE_SCREENSHOT_LIMIT = 150000;
const SCREENSHOT_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

const ALLOWED_CATEGORIES = new Set([
  'runtime',
  'unhandled_rejection',
  'render_boundary',
  'firestore',
  'http_api',
  'timeout',
]);

const SILENT_GUEST_PROBE_PATHS = [
  '/api/webapp/resolve-login',
  '/api/webapp/sync-profile',
  '/api/webapp/claim-entitlement',
];

let latestSessionError = null;
let pendingSupportScreenshot = '';
let contextProviderFn = null;
const sessionErrorListeners = new Set();

const fetchObserverConfig = {
  getCurrentUser: null,
  onApiError: null,
};

function clampStr(val, maxLen) {
  return String(val == null ? '' : val).trim().slice(0, maxLen);
}

export function sanitizeScreenshotDataUrl(rawUrl, maxChars = MAX_SCREENSHOT_CHARS) {
  const s = String(rawUrl || '').trim();
  if (!s || s.length > maxChars) return '';
  if (!SCREENSHOT_DATA_URL_RE.test(s)) return '';
  return s;
}

function fnv1a32(str, seed = 0x811c9dc5) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function computeErrorFingerprint({
  category = 'runtime',
  action = '',
  tab = '',
  httpStatus = null,
  rawError = '',
} = {}) {
  const normalizedHead = String(rawError || '')
    .toLowerCase()
    .replace(/https?:\/\/[^\s)\]]+/g, '<url>')
    .replace(/\?[a-z0-9_=&%-]+/g, '')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g, '<uuid>')
    .replace(/\d{4}-\d{2}-\d{2}(?:[t ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?z?)?/g, '<ts>')
    .replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, '<date>')
    .replace(/\b\d{2}:\d{2}(?::\d{2})?\b/g, '<time>')
    .replace(/\b(?:tck|pos|dh|ord|prd|mat|stk|txn|deb|shf|bok|emp|cus|sup|log|err)-\d+\b/g, '<id>')
    .replace(/\b\d{4,}\b/g, '<num>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  const safeCat = ALLOWED_CATEGORIES.has(category) ? category : 'runtime';
  const statusStr =
    Number.isInteger(httpStatus) && httpStatus >= 100 && httpStatus <= 599
      ? String(httpStatus)
      : '';
  const input = `${safeCat}|${clampStr(action, 100).toLowerCase()}|${clampStr(tab, 64).toLowerCase()}|${statusStr}|${normalizedHead}`;
  const hex16 = `${fnv1a32(input, 0x811c9dc5)}${fnv1a32(input, 0x9e3779b1)}`;
  return `FP-${hex16.slice(0, 12)}`;
}

export function compactErrorStack(stackOrErr, componentStack = '') {
  let rawStack = '';
  if (typeof stackOrErr === 'string') {
    rawStack = stackOrErr;
  } else if (stackOrErr && typeof stackOrErr === 'object') {
    rawStack = typeof stackOrErr.stack === 'string' ? stackOrErr.stack : '';
  }

  const combined = [rawStack, typeof componentStack === 'string' ? componentStack : '']
    .filter(Boolean)
    .join('\n');
  if (!combined) return '';

  const sanitized = combined
    .replace(/\?[^\s)\]"']+/g, '')
    .replace(/(bearer\s+)[a-z0-9._-]+/gi, '$1[redacted]');

  const lines = sanitized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);

  return lines.join('\n').slice(0, 800);
}

export function registerErrorContextProvider(fn) {
  contextProviderFn = typeof fn === 'function' ? fn : null;
  return () => {
    if (contextProviderFn === fn) {
      contextProviderFn = null;
    }
  };
}

export function getErrorContext() {
  let provided = {};
  if (typeof contextProviderFn === 'function') {
    try {
      const res = contextProviderFn();
      if (res && typeof res === 'object') provided = res;
    } catch {}
  }
  const host =
    typeof window !== 'undefined' && window.location
      ? String(window.location.host || '')
      : '';

  return {
    wsId: clampStr(provided.wsId, 128),
    shopCode: clampStr(provided.shopCode, 32),
    shopName: clampStr(provided.shopName, 200),
    customerPhone: clampStr(provided.customerPhone, 40),
    customerEmail: clampStr(provided.customerEmail, 150),
    roleMode: clampStr(provided.roleMode || 'guest', 24) || 'guest',
    tab: clampStr(provided.tab || 'app', 64) || 'app',
    appVersion: clampStr(provided.appVersion, 32),
    currentHost: clampStr(provided.currentHost || host, 120),
  };
}

function generateClientErrorId() {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `ERR-${num}`;
}

function persistSessionErrorToStorage(record) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (!record) {
      sessionStorage.removeItem(SESSION_ERROR_STORAGE_KEY);
      return;
    }
    const storageCopy =
      record.screenshotDataUrl && record.screenshotDataUrl.length > SESSION_STORAGE_SCREENSHOT_LIMIT
        ? { ...record, screenshotDataUrl: '' }
        : record;
    sessionStorage.setItem(SESSION_ERROR_STORAGE_KEY, JSON.stringify(storageCopy));
  } catch {
    try {
      if (typeof sessionStorage !== 'undefined' && record) {
        sessionStorage.setItem(
          SESSION_ERROR_STORAGE_KEY,
          JSON.stringify({ ...record, screenshotDataUrl: '' })
        );
      }
    } catch {}
  }
}

function emitSessionErrorChange(record) {
  sessionErrorListeners.forEach((listener) => {
    try {
      listener(record);
    } catch {}
  });
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent(SESSION_ERROR_EVENT, { detail: record }));
    } catch {}
  }
}

export function captureSessionError(input = {}) {
  const ctx = getErrorContext();
  const errObj = input.error !== undefined ? input.error : input.err;
  const details = extractTechnicalErrorDetails(errObj);

  const category = ALLOWED_CATEGORIES.has(input.category) ? input.category : 'runtime';
  const rawError = clampStr(
    input.rawError || details.rawMessage || input.friendlyError || 'Unknown client error',
    1000
  );
  const friendlyError = clampStr(
    input.friendlyError ||
      translateAppError(
        errObj || { message: rawError, code: details.code, status: input.httpStatus ?? details.status }
      ),
    300
  );
  const stack = clampStr(
    input.stack || compactErrorStack(errObj || details.stack, input.componentStack || ''),
    800
  );
  const tab = clampStr(input.tab || ctx.tab || 'app', 64) || 'app';
  const action = clampStr(input.action || 'unknown', 100) || 'unknown';
  const rawStatus =
    input.httpStatus !== undefined ? input.httpStatus : details.status;
  const parsedStatus = Number(rawStatus);
  const httpStatus =
    Number.isInteger(parsedStatus) && parsedStatus >= 400 && parsedStatus <= 599
      ? parsedStatus
      : null;

  const fingerprint = clampStr(
    input.fingerprint ||
      computeErrorFingerprint({
        category,
        action,
        tab,
        httpStatus,
        rawError,
      }),
    128
  );

  const screenshotDataUrl = sanitizeScreenshotDataUrl(
    input.screenshotDataUrl || '',
    MAX_SCREENSHOT_CHARS
  );

  const record = {
    id: clampStr(input.id || generateClientErrorId(), 32),
    category,
    rawError,
    friendlyError,
    stack,
    tab,
    action,
    httpStatus,
    wsId: clampStr(input.wsId !== undefined ? input.wsId : ctx.wsId, 128),
    shopCode: clampStr(input.shopCode !== undefined ? input.shopCode : ctx.shopCode, 32),
    shopName: clampStr(input.shopName !== undefined ? input.shopName : ctx.shopName, 200),
    customerPhone: clampStr(
      input.customerPhone !== undefined ? input.customerPhone : ctx.customerPhone,
      40
    ),
    customerEmail: clampStr(
      input.customerEmail !== undefined ? input.customerEmail : ctx.customerEmail,
      150
    ),
    roleMode: clampStr(input.roleMode !== undefined ? input.roleMode : ctx.roleMode, 24) || 'guest',
    appVersion: clampStr(input.appVersion !== undefined ? input.appVersion : ctx.appVersion, 32),
    currentHost: clampStr(input.currentHost !== undefined ? input.currentHost : ctx.currentHost, 120),
    fingerprint,
    screenshotDataUrl,
    timestampMs: Number.isFinite(Number(input.timestampMs)) ? Number(input.timestampMs) : Date.now(),
  };

  latestSessionError = record;
  persistSessionErrorToStorage(record);
  emitSessionErrorChange(record);
  return record;
}

export function getLatestSessionError() {
  if (latestSessionError) return latestSessionError;
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(SESSION_ERROR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.rawError) {
      latestSessionError = parsed;
      return latestSessionError;
    }
  } catch {}
  return null;
}

export function clearSessionError() {
  latestSessionError = null;
  persistSessionErrorToStorage(null);
  emitSessionErrorChange(null);
}

export function subscribeSessionError(listener) {
  if (typeof listener !== 'function') return () => {};
  sessionErrorListeners.add(listener);
  return () => {
    sessionErrorListeners.delete(listener);
  };
}

export function setPendingSupportScreenshot(dataUrl) {
  pendingSupportScreenshot = sanitizeScreenshotDataUrl(dataUrl, MAX_SCREENSHOT_CHARS);
  return pendingSupportScreenshot;
}

export function getPendingSupportScreenshot() {
  return pendingSupportScreenshot;
}

export function consumePendingSupportScreenshot() {
  const current = pendingSupportScreenshot;
  pendingSupportScreenshot = '';
  return current;
}

export async function withActionTimeout(
  promiseOrFn,
  { timeoutMs = 15000, action = 'action', tab = '', errorMessage = '', category = 'timeout' } = {}
) {
  const ms = Math.max(1, Number(timeoutMs) || 15000);
  const workPromise =
    typeof promiseOrFn === 'function'
      ? Promise.resolve().then(() => promiseOrFn())
      : Promise.resolve(promiseOrFn);

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const timeoutErr = new Error('DEADLINE_EXCEEDED');
      timeoutErr.code = 'deadline-exceeded';
      timeoutErr.isTimeout = true;
      const rec = captureSessionError({
        category: category || 'timeout',
        error: timeoutErr,
        rawError: `${action}: DEADLINE_EXCEEDED (${ms}ms)`,
        friendlyError: errorMessage || translateAppError(timeoutErr),
        action,
        tab,
      });
      timeoutErr.errorRecord = rec;
      reject(timeoutErr);
    }, ms);

    workPromise.then(
      (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function resolveRequestUrl(input) {
  if (typeof window === 'undefined' || !window.location) return null;
  const rawUrl =
    typeof input === 'string'
      ? input
      : input && typeof input === 'object' && typeof input.url === 'string'
      ? input.url
      : '';
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl, window.location.origin);
  } catch {
    return null;
  }
}

export function installApiFetchObserver({ getCurrentUser, onApiError } = {}) {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return () => {};
  }

  if (typeof getCurrentUser === 'function') {
    fetchObserverConfig.getCurrentUser = getCurrentUser;
  }
  if (typeof onApiError === 'function') {
    fetchObserverConfig.onApiError = onApiError;
  }

  if (window.fetch.__fdlObserved) {
    return window.fetch.__fdlUninstall || (() => {});
  }

  const rawFetch = window.fetch.bind(window);

  const observedFetch = async function fdlObservedFetch(input, init) {
    const url = resolveRequestUrl(input);
    const isSameOriginApi =
      Boolean(url) &&
      url.origin === window.location.origin &&
      url.pathname.startsWith('/api/');

    if (!isSameOriginApi || url.pathname.startsWith('/api/webapp/support-tickets')) {
      return rawFetch(input, init);
    }

    const method = String(
      init?.method || (input && typeof input === 'object' && input.method) || 'GET'
    ).toUpperCase();
    const action = `${method} ${url.pathname}`.slice(0, 100);

    try {
      const resp = await rawFetch(input, init);
      if (resp && resp.status >= 400) {
        let bodySnippet = '';
        let serverCode = '';
        try {
          const cloned = resp.clone();
          const text = await cloned.text();
          if (text) {
            try {
              const parsed = JSON.parse(text);
              serverCode = clampStr(parsed?.error || parsed?.code || '', 80);
              bodySnippet = clampStr(
                parsed?.message || parsed?.error || text,
                500
              );
            } catch {
              bodySnippet = clampStr(text, 500);
            }
          }
        } catch {}

        const rawError = bodySnippet
          ? `HTTP_${resp.status}${serverCode ? ` (${serverCode})` : ''}: ${bodySnippet}`
          : `HTTP_${resp.status} ${resp.statusText || ''}`.trim();

        const currentUser =
          typeof fetchObserverConfig.getCurrentUser === 'function'
            ? fetchObserverConfig.getCurrentUser()
            : null;
        const isGuest = !currentUser?.uid;
        const isExpectedGuestProbe =
          isGuest &&
          (resp.status === 400 || resp.status === 401) &&
          SILENT_GUEST_PROBE_PATHS.some(
            (p) => url.pathname === p || url.pathname.startsWith(`${p}/`)
          );

        const record = captureSessionError({
          category: 'http_api',
          httpStatus: resp.status,
          action,
          rawError,
          friendlyError: translateAppError({
            status: resp.status,
            code: serverCode,
            message: bodySnippet || `HTTP_${resp.status}`,
          }),
        });

        if (!isExpectedGuestProbe && typeof fetchObserverConfig.onApiError === 'function') {
          try {
            fetchObserverConfig.onApiError(record, { resp, isExpectedGuestProbe: false });
          } catch {}
        }
      }
      return resp;
    } catch (err) {
      const isAbort = err?.name === 'AbortError' || /abort|timeout/i.test(String(err?.message || ''));
      const record = captureSessionError({
        category: isAbort ? 'timeout' : 'http_api',
        error: err,
        action,
      });
      try {
        if (err && typeof err === 'object' && !err.errorRecord) {
          err.errorRecord = record;
        }
      } catch {}
      if (typeof fetchObserverConfig.onApiError === 'function') {
        try {
          fetchObserverConfig.onApiError(record, { error: err, isExpectedGuestProbe: false });
        } catch {}
      }
      throw err;
    }
  };

  observedFetch.__fdlObserved = true;
  const uninstall = () => {
    if (window.fetch === observedFetch) {
      window.fetch = rawFetch;
    }
  };
  observedFetch.__fdlUninstall = uninstall;
  window.fetch = observedFetch;
  return uninstall;
}

function collectDocumentStylesCss() {
  if (typeof document === 'undefined') return '';
  const chunks = [];
  try {
    const sheets = Array.from(document.styleSheets || []);
    for (const sheet of sheets) {
      try {
        const rules = Array.from(sheet.cssRules || []);
        if (rules.length > 0) {
          chunks.push(rules.map((r) => r.cssText).join('\n'));
        }
      } catch {
        // Cross-origin stylesheet — skip cleanly
      }
    }
  } catch {}
  try {
    const styleTags = Array.from(document.querySelectorAll('style'));
    if (chunks.length === 0 && styleTags.length > 0) {
      for (const st of styleTags) {
        if (st.textContent) chunks.push(st.textContent);
      }
    }
  } catch {}
  return chunks.join('\n');
}

function cloneTargetWithLiveState(targetEl, { stripExternalImages = false } = {}) {
  const origNodes = [targetEl, ...Array.from(targetEl.querySelectorAll('*'))];
  const clone = targetEl.cloneNode(true);
  const cloneNodes = [clone, ...Array.from(clone.querySelectorAll('*'))];

  const scrollReplays = [];

  for (let i = 0; i < origNodes.length && i < cloneNodes.length; i += 1) {
    const orig = origNodes[i];
    const cl = cloneNodes[i];
    if (!orig || !cl) continue;
    const tag = (orig.tagName || '').toUpperCase();

    if (tag === 'INPUT') {
      const inputType = String(orig.type || 'text').toLowerCase();
      if (inputType === 'password') {
        cl.setAttribute('value', orig.value ? '••••••' : '');
      } else if (inputType === 'checkbox' || inputType === 'radio') {
        if (orig.checked) cl.setAttribute('checked', 'checked');
        else cl.removeAttribute('checked');
      } else {
        cl.setAttribute('value', orig.value || '');
      }
    } else if (tag === 'TEXTAREA') {
      cl.textContent = orig.value || '';
    } else if (tag === 'SELECT') {
      const val = orig.value;
      Array.from(cl.options || []).forEach((opt) => {
        if (opt.value === val) opt.setAttribute('selected', 'selected');
        else opt.removeAttribute('selected');
      });
    } else if (tag === 'CANVAS') {
      try {
        const dataUrl = orig.toDataURL('image/png');
        const img = document.createElement('img');
        img.setAttribute('src', dataUrl);
        if (orig.className) img.setAttribute('class', orig.className);
        const rect = orig.getBoundingClientRect();
        const w = rect.width || orig.width || 0;
        const h = rect.height || orig.height || 0;
        if (w > 0 && h > 0) {
          img.setAttribute('style', `${cl.getAttribute('style') || ''};width:${w}px;height:${h}px;`);
        }
        cl.replaceWith(img);
        continue;
      } catch {
        // Tainted canvas — leave blank
      }
    } else if (tag === 'IMG' && stripExternalImages) {
      const src = String(cl.getAttribute('src') || '');
      if (/^https?:\/\//i.test(src)) {
        cl.removeAttribute('src');
        cl.setAttribute(
          'style',
          `${cl.getAttribute('style') || ''};background:#f1f5f9;`
        );
      }
    }

    if ((orig.scrollTop || 0) > 0 || (orig.scrollLeft || 0) > 0) {
      scrollReplays.push({
        cl,
        top: Math.round(orig.scrollTop || 0),
        left: Math.round(orig.scrollLeft || 0),
      });
    }
  }

  for (const { cl, top, left } of scrollReplays) {
    if (!cl || !cl.parentNode) continue;
    const wrapper = document.createElement('div');
    wrapper.setAttribute(
      'style',
      `transform:translate(${-left}px,${-top}px);`
    );
    while (cl.firstChild) {
      wrapper.appendChild(cl.firstChild);
    }
    cl.appendChild(wrapper);
    cl.setAttribute('style', `${cl.getAttribute('style') || ''};overflow:hidden;`);
  }

  clone.querySelectorAll('script, iframe, noscript').forEach((el) => el.remove());
  return clone;
}

async function renderCloneToCompressedJpeg(
  targetEl,
  { vw, vh, maxWidth, maxChars, stripExternalImages = false }
) {
  const clone = cloneTargetWithLiveState(targetEl, { stripExternalImages });
  const cssText = collectDocumentStylesCss();

  const svgNs = 'http://www.w3.org/2000/svg';
  const xhtmlNs = 'http://www.w3.org/1999/xhtml';

  const svgEl = document.createElementNS(svgNs, 'svg');
  svgEl.setAttribute('xmlns', svgNs);
  svgEl.setAttribute('width', String(vw));
  svgEl.setAttribute('height', String(vh));
  svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);

  const foEl = document.createElementNS(svgNs, 'foreignObject');
  foEl.setAttribute('width', '100%');
  foEl.setAttribute('height', '100%');

  const wrapper = document.createElementNS(xhtmlNs, 'div');
  wrapper.setAttribute('xmlns', xhtmlNs);
  wrapper.setAttribute(
    'style',
    `width:${vw}px;height:${vh}px;overflow:hidden;background:#ffffff;`
  );

  if (cssText) {
    const styleEl = document.createElementNS(xhtmlNs, 'style');
    styleEl.textContent = cssText;
    wrapper.appendChild(styleEl);
  }
  wrapper.appendChild(clone);
  foEl.appendChild(wrapper);
  svgEl.appendChild(foEl);

  const svgStr = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (e) => reject(e || new Error('SVG_IMAGE_LOAD_FAILED'));
      image.src = objectUrl;
    });

    const widthCandidates = Array.from(
      new Set([Math.min(vw, maxWidth), Math.min(vw, 720), Math.min(vw, 560)])
    ).filter((w) => w > 0);
    const qualitySteps = [0.62, 0.45, 0.3];

    for (const targetW of widthCandidates) {
      const scale = targetW / vw;
      const targetH = Math.max(1, Math.round(vh * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const q of qualitySteps) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl && dataUrl.length <= maxChars) {
          return sanitizeScreenshotDataUrl(dataUrl, maxChars);
        }
      }
    }
    return '';
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function captureCompressedScreenshot({
  targetId = 'root',
  maxWidth = 960,
  maxChars = MAX_SCREENSHOT_CHARS,
  timeoutMs = 2500,
} = {}) {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof XMLSerializer === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return '';
  }

  const targetEl = document.getElementById(targetId) || document.body;
  if (!targetEl) return '';

  const vw = Math.max(320, Math.min(1920, Number(window.innerWidth) || 1280));
  const vh = Math.max(320, Math.min(1440, Number(window.innerHeight) || 720));

  const runCapture = async () => {
    try {
      return await renderCloneToCompressedJpeg(targetEl, {
        vw,
        vh,
        maxWidth,
        maxChars,
        stripExternalImages: false,
      });
    } catch {
      try {
        return await renderCloneToCompressedJpeg(targetEl, {
          vw,
          vh,
          maxWidth,
          maxChars,
          stripExternalImages: true,
        });
      } catch {
        return '';
      }
    }
  };

  let timer = null;
  try {
    return await Promise.race([
      runCapture(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(''), Math.max(200, Number(timeoutMs) || 2500));
      }),
    ]);
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}
