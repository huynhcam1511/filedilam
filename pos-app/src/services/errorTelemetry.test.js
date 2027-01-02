import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as LucideAll from 'lucide-react';

import { extractTechnicalErrorDetails, translateAppError } from './errorMessages.js';
import { resolveIndustryPreset } from './industryPresets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');

const errorTelemetryBuilt = await esbuildBuild({
  entryPoints: [path.join(POS_APP_ROOT, 'src/services/errorTelemetry.js')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const {
  MAX_SCREENSHOT_CHARS,
  SESSION_ERROR_STORAGE_KEY,
  captureSessionError,
  clearSessionError,
  compactErrorStack,
  computeErrorFingerprint,
  consumePendingSupportScreenshot,
  getLatestSessionError,
  getPendingSupportScreenshot,
  installApiFetchObserver,
  registerErrorContextProvider,
  sanitizeScreenshotDataUrl,
  setPendingSupportScreenshot,
  subscribeSessionError,
  withActionTimeout,
} = await import(
  `data:text/javascript;base64,${Buffer.from(errorTelemetryBuilt.outputFiles[0].text).toString('base64')}`
);
const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

async function loadStubbedPosStore({ docsState = new Map(), onSetDoc = null, getDocImpl = null } = {}) {
  const applyWrite = (docPath, data, merge = false) => {
    const prev = docsState.get(docPath) || {};
    const next = merge ? { ...prev } : {};
    for (const [k, v] of Object.entries(data || {})) {
      if (v && typeof v === 'object' && '__inc' in v) {
        next[k] = (Number(prev[k]) || 0) + Number(v.__inc);
      } else {
        next[k] = v;
      }
    }
    docsState.set(docPath, next);
  };

  globalThis.__fdlErrTestStoreHooks = {
    getDoc: async (ref) => {
      if (typeof getDocImpl === 'function') return getDocImpl(ref);
      const val = docsState.get(ref.path);
      return { exists: () => val !== undefined, id: ref.id, data: () => val };
    },
    setDoc: async (ref, data, opts) => {
      if (typeof onSetDoc === 'function') {
        await onSetDoc(ref, data, opts);
      }
      applyWrite(ref.path, data, Boolean(opts?.merge));
    },
    deleteDoc: async (ref) => {
      docsState.delete(ref.path);
    },
    getDocs: async () => ({ empty: true, docs: [], forEach: () => {} }),
    runTransaction: async (fn) => fn({ get: async () => ({ exists: () => false }), set: () => {}, update: () => {}, delete: () => {} }),
    writeBatch: () => ({ set: () => {}, delete: () => {}, commit: async () => {} }),
  };

  const stubPlugin = {
    name: 'err-test-posstore-stub',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'stub-fb', namespace: 'errstore' }));
      build.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: 'stub-fs', namespace: 'errstore' }));
      build.onLoad({ filter: /^stub-fb$/, namespace: 'errstore' }, () => ({
        contents: 'export const db = { __mem: true }; export const auth = null;',
        loader: 'js',
      }));
      build.onLoad({ filter: /^stub-fs$/, namespace: 'errstore' }, () => ({
        contents: `
          const h = () => globalThis.__fdlErrTestStoreHooks;
          export const doc = (_db, ...segs) => ({ path: segs.join('/'), id: segs[segs.length - 1] });
          export const collection = (_db, ...segs) => ({ path: segs.join('/') });
          export const getDoc = async (ref) => h().getDoc(ref);
          export const setDoc = async (ref, data, opts) => h().setDoc(ref, data, opts);
          export const getDocs = async (q) => h().getDocs(q);
          export const addDoc = async () => ({ id: 'err-1' });
          export const deleteDoc = async (ref) => h().deleteDoc(ref);
          export const increment = (n) => ({ __inc: Number(n) || 0 });
          export const limit = (n) => ({ __limit: n });
          export const orderBy = (f, d) => ({ __orderBy: f, dir: d });
          export const onSnapshot = () => () => {};
          export const query = (col, ...constraints) => ({ col, constraints });
          export const where = (field, op, val) => ({ field, op, val });
          export const runTransaction = async (_db, fn) => h().runTransaction(fn);
          export const serverTimestamp = () => ({ __ts: true });
          export const writeBatch = () => h().writeBatch();
        `,
        loader: 'js',
      }));
    },
  };

  const entry = path.join(POS_APP_ROOT, 'src/services/posStore.js');
  const built = await esbuildBuild({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}-${Math.random()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlErrTestStoreHooks;
    },
  };
}

async function loadStubbedUiModule(
  relPathFromSrc,
  { forceSupportOpen = false, forcePopoverOpen = false, forceChatChannel = '', openFeedbackDrawer = false, posToastText = '', posToastError = null } = {}
) {
  globalThis.__fdlErrUiHooks = {
    React,
    LucideAll,
    forceSupportOpen,
    forcePopoverOpen,
    forceChatChannel,
    openFeedbackDrawer,
    posToastText,
    posToastError,
  };

  const stubPlugin = {
    name: 'err-test-ui-stub',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react-stub', namespace: 'errui' }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-stub', namespace: 'errui' }));
      build.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'firebase-stub', namespace: 'errui' }));
      build.onResolve({ filter: /^firebase\// }, () => ({ path: 'firebase-pkg-stub', namespace: 'errui' }));
      build.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx-stub', namespace: 'errui' }));
      build.onResolve({ filter: /^echarts$/ }, () => ({ path: 'echarts-stub', namespace: 'errui' }));
      build.onResolve({ filter: /^qrcode$/ }, () => ({ path: 'qrcode-stub', namespace: 'errui' }));

      build.onLoad({ filter: /PosPage\.jsx$/ }, async (args) => {
        let src = await fs.promises.readFile(args.path, 'utf8');
        src = src
          .replace(
            'const [feedbackDrawerOpen, setFeedbackDrawerOpen] = useState(false);',
            'const [feedbackDrawerOpen, setFeedbackDrawerOpen] = useState(Boolean(globalThis.__fdlErrUiHooks?.openFeedbackDrawer));'
          )
          .replace(
            "const [toast, setToast] = useState('');",
            "const [toast, setToast] = useState(globalThis.__fdlErrUiHooks?.posToastText || '');"
          )
          .replace(
            'const [posToastErrorRecord, setPosToastErrorRecord] = useState(null);',
            'const [posToastErrorRecord, setPosToastErrorRecord] = useState(globalThis.__fdlErrUiHooks?.posToastError || null);'
          );
        return { contents: src, loader: 'jsx', resolveDir: path.dirname(args.path) };
      });

      build.onLoad({ filter: /^react-stub$/, namespace: 'errui' }, () => {
        const reactKeys = Object.keys(React).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'useState'
        );
        const reexports = reactKeys.map((k) => `export const ${k} = R.${k};`).join('\n');
        return {
          contents: `
            const R = globalThis.__fdlErrUiHooks.React;
            export default R;
            ${reexports}
            let _boolFlip = false;
            export function useState(init) {
              const hooks = globalThis.__fdlErrUiHooks || {};
              if (hooks.forcePopoverOpen && init === false) {
                return R.useState(true);
              }
              if (hooks.forceSupportOpen && init === false && !_boolFlip) {
                _boolFlip = true;
                return R.useState(true);
              }
              if (hooks.forceChatChannel && typeof init === 'function') {
                const val = init();
                if (val === 'assistant') return R.useState(hooks.forceChatChannel);
              }
              return R.useState(init);
            }
          `,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^lucide-stub$/, namespace: 'errui' }, () => {
        const iconKeys = Object.keys(LucideAll).filter(
          (k) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'default' && k !== 'icons'
        );
        const lines = iconKeys.map(
          (k) => `export const ${k} = (props) => React.createElement('span', { 'data-icon': '${k}', className: props?.className });`
        );
        return {
          contents: `import React from 'react';\n${lines.join('\n')}`,
          loader: 'js',
        };
      });

      build.onLoad({ filter: /^firebase-stub$/, namespace: 'errui' }, () => ({
        contents: `
          export const db = null;
          export const auth = { currentUser: null };
          export const googleProvider = {};
          export const applyAuthPersistence = async () => true;
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^firebase-pkg-stub$/, namespace: 'errui' }, () => ({
        contents: `
          const noop = () => {};
          export const getApps = () => [];
          export const initializeApp = () => ({});
          export const getFirestore = () => ({});
          export const initializeFirestore = () => ({});
          export const memoryLocalCache = () => ({});
          export const doc = noop; export const collection = noop;
          export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
          export const setDoc = async () => {}; export const updateDoc = async () => {};
          export const getDocs = async () => ({ empty: true, docs: [], forEach: noop });
          export const addDoc = async () => ({ id: 'stub' });
          export const deleteDoc = async () => {}; export const onSnapshot = () => noop;
          export const query = (x) => x; export const where = () => ({}); export const limit = () => ({});
          export const orderBy = () => ({}); export const arrayUnion = (...args) => args;
          export const increment = (n) => n; export const serverTimestamp = () => ({});
          export const writeBatch = () => ({ set: noop, delete: noop, commit: async () => {} });
          export const runTransaction = async () => {};
          export const getAuth = () => ({ currentUser: null });
          export const setPersistence = async () => {};
          export const browserLocalPersistence = {};
          export const browserSessionPersistence = {};
          export const onAuthStateChanged = () => noop;
          export const signInWithEmailAndPassword = async () => ({ user: null });
          export const signInWithPopup = async () => ({ user: null });
          export const signOut = async () => {};
          export const EmailAuthProvider = { credential: noop };
          export const linkWithCredential = async () => {};
          export const linkWithPopup = async () => ({ user: null });
          export const reauthenticateWithCredential = async () => {};
          export const reauthenticateWithPopup = async () => ({ user: null });
          export const updatePassword = async () => {};
          export const updateProfile = async () => {};
          export const sendEmailVerification = async () => {};
          export const GoogleAuthProvider = function GoogleAuthProvider() {};
        `,
        loader: 'js',
      }));

      build.onLoad({ filter: /^xlsx-stub$/, namespace: 'errui' }, () => ({
        contents: 'export const utils = {}; export const writeFile = () => {};',
        loader: 'js',
      }));
      build.onLoad({ filter: /^echarts-stub$/, namespace: 'errui' }, () => ({
        contents: 'export const graphic = { LinearGradient: function () {} }; export const init = () => ({ setOption: () => {}, resize: () => {}, dispose: () => {} });',
        loader: 'js',
      }));
      build.onLoad({ filter: /^qrcode-stub$/, namespace: 'errui' }, () => ({
        contents: 'export default { toDataURL: async () => "data:image/png;base64," }; export const toDataURL = async () => "data:image/png;base64,";',
        loader: 'js',
      }));
    },
  };

  const entry = path.join(POS_APP_ROOT, 'src', relPathFromSrc);
  const built = await esbuildBuild({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    plugins: [stubPlugin],
  });
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${built.outputFiles[0].text}\n// ${Date.now()}-${Math.random()}`).toString('base64')}`
  );
  return {
    mod,
    cleanup: () => {
      delete globalThis.__fdlErrUiHooks;
    },
  };
}

describe('errorTelemetry & Global Error Capture (M1 / M3 Acceptance)', () => {
  it('1. computeErrorFingerprint is deterministic across dynamic IDs, compactErrorStack redacts secrets, extractTechnicalErrorDetails preserves translateAppError()', () => {
    const fp1 = computeErrorFingerprint({
      category: 'http_api',
      action: 'POST /api/webapp/checkout',
      tab: 'pos',
      httpStatus: 500,
      rawError:
        'Order POS-123456 failed for TCK-999999 at 2026-12-31T08:15:00Z uuid 550e8400-e29b-41d4-a716-446655440000 ref 9876543',
    });
    const fp2 = computeErrorFingerprint({
      category: 'http_api',
      action: 'POST /api/webapp/checkout',
      tab: 'pos',
      httpStatus: 500,
      rawError:
        'Order POS-654321 failed for TCK-111111 at 2026-01-01T12:00:00Z uuid 123e4567-e89b-12d3-a456-426614174000 ref 12345',
    });
    assert.match(fp1, /^FP-[0-9a-f]{12}$/);
    assert.equal(fp1, fp2);

    const fpDiff = computeErrorFingerprint({
      category: 'firestore',
      action: 'checkoutOrderTransaction',
      tab: 'pos',
      rawError: 'Order POS-123456 failed',
    });
    assert.notEqual(fp1, fpDiff);

    const noisyStack = [
      'Error: boom at https://filedilam.web.app/api/foo?token=secret123&auth=xyz',
      '  at handleCheckout (PosPage.jsx:10:2) Authorization: Bearer mySecretToken999',
      '  at line3',
      '  at line4',
      '  at line5',
      '  at line6',
      '  at line7_should_be_dropped',
      '  at line8_should_be_dropped',
    ].join('\n');
    const compact = compactErrorStack(noisyStack, 'at ComponentTree\n  at Another');
    assert.doesNotMatch(compact, /secret123|mySecretToken999|line7_should_be_dropped/);
    assert.ok(compact.split('\n').length <= 6);
    assert.ok(compact.length <= 800);

    const longLineStack = 'x'.repeat(1200);
    assert.ok(compactErrorStack(longLineStack).length <= 800);

    const firebaseErr = Object.assign(
      new Error('FirebaseError: Missing or insufficient permissions. (permission-denied)'),
      { code: 'permission-denied', status: 403 }
    );
    const tech = extractTechnicalErrorDetails(firebaseErr);
    assert.equal(tech.code, 'permission-denied');
    assert.equal(tech.status, 403);
    assert.match(tech.rawMessage, /Missing or insufficient permissions/);
    assert.match(translateAppError(firebaseErr), /quyền|hết hạn/i);
  });

  it('2. withActionTimeout resolves fast promises and captures timeout + rejects DEADLINE_EXCEEDED so finally unlocks buttons', async () => {
    clearSessionError();
    const fastVal = await withActionTimeout(async () => 'ok-fast', {
      timeoutMs: 200,
      action: 'fast_op',
      tab: 'pos',
    });
    assert.equal(fastVal, 'ok-fast');

    let locked = true;
    let caught = null;
    try {
      await withActionTimeout(
        new Promise(() => {}),
        { timeoutMs: 25, action: 'checkout_hung', tab: 'pos' }
      );
    } catch (err) {
      caught = err;
    } finally {
      locked = false;
    }
    assert.equal(locked, false);
    assert.ok(caught);
    assert.equal(caught.message, 'DEADLINE_EXCEEDED');
    assert.equal(caught.isTimeout, true);
    const latest = getLatestSessionError();
    assert.equal(latest?.category, 'timeout');
    assert.equal(latest?.action, 'checkout_hung');
    assert.equal(latest?.tab, 'pos');
  });

  it('3. installApiFetchObserver is idempotent, clones 4xx/5xx responses, skips support-tickets, and silently buffers guest auth probes', async () => {
    clearSessionError();
    const origWin = globalThis.window;
    const origSs = globalThis.sessionStorage;
    globalThis.sessionStorage = createMemoryStorage();

    let currentUser = { uid: 'uid_owner' };
    const apiNotifications = [];

    const mockFetch = async (url) => {
      if (String(url).includes('/api/webapp/support-tickets')) {
        return new Response(JSON.stringify({ ok: false, error: 'TEMP_500' }), { status: 500 });
      }
      if (String(url).includes('/api/webapp/resolve-login')) {
        return new Response(JSON.stringify({ ok: false, error: 'AUTH_REQUIRED' }), { status: 401 });
      }
      if (String(url).includes('/api/orders/push')) {
        return new Response(JSON.stringify({ ok: false, error: 'GHN_DOWN', message: 'GHN error' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (String(url).includes('/api/network-fail')) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    globalThis.window = {
      location: { origin: 'https://filedilam.web.app', host: 'filedilam.web.app' },
      fetch: mockFetch,
      dispatchEvent: () => {},
    };

    let uninstall = () => {};
    try {
      uninstall = installApiFetchObserver({
        getCurrentUser: () => currentUser,
        onApiError: (rec, meta) => apiNotifications.push({ rec, meta }),
      });
      const wrappedOnce = globalThis.window.fetch;
      assert.equal(wrappedOnce.__fdlObserved, true);

      // Idempotent second call must not double-wrap
      installApiFetchObserver({ getCurrentUser: () => currentUser });
      assert.equal(globalThis.window.fetch, wrappedOnce);

      // /api/* 502 is captured AND caller can still read .json()
      const badResp = await globalThis.window.fetch('/api/orders/push', { method: 'POST' });
      assert.equal(badResp.status, 502);
      const parsedBody = await badResp.json();
      assert.equal(parsedBody.error, 'GHN_DOWN');
      assert.equal(apiNotifications.length, 1);
      assert.equal(apiNotifications[0].rec.category, 'http_api');
      assert.equal(apiNotifications[0].rec.httpStatus, 502);
      assert.equal(apiNotifications[0].rec.action, 'POST /api/orders/push');

      // /api/webapp/support-tickets* must be skipped completely (no recursion)
      const beforeSkipLatest = getLatestSessionError()?.id;
      const ticketErrResp = await globalThis.window.fetch('/api/webapp/support-tickets', { method: 'POST' });
      assert.equal(ticketErrResp.status, 500);
      assert.equal(apiNotifications.length, 1);
      assert.equal(getLatestSessionError()?.id, beforeSkipLatest);

      // Guest probe 400/401 on resolve-login / sync-profile / claim-entitlement buffers silently without onApiError
      currentUser = null;
      const loginResp = await globalThis.window.fetch('/api/webapp/resolve-login', { method: 'POST' });
      assert.equal(loginResp.status, 401);
      assert.equal(apiNotifications.length, 1);
      assert.equal(getLatestSessionError()?.action, 'POST /api/webapp/resolve-login');

      // Network rejection is captured and rethrown
      await assert.rejects(() => globalThis.window.fetch('/api/network-fail'), /Failed to fetch/);
      assert.equal(apiNotifications.length, 2);
      assert.equal(apiNotifications[1].rec.category, 'http_api');
    } finally {
      uninstall();
      globalThis.window = origWin;
      globalThis.sessionStorage = origSs;
      clearSessionError();
    }
  });

  it('4. sessionError buffer, subscriber, pending screenshot & sanitizeScreenshotDataUrl lifecycle', () => {
    const origSs = globalThis.sessionStorage;
    globalThis.sessionStorage = createMemoryStorage();
    clearSessionError();

    const unregisterCtx = registerErrorContextProvider(() => ({
      wsId: 'ws_lifecycle',
      shopCode: 'SHP001',
      shopName: 'Tiệm Mẫu',
      customerPhone: '0938134576',
      customerEmail: 'chu@shop.vn',
      roleMode: 'owner',
      tab: 'inventory',
      appVersion: 'v2.1.0',
    }));

    const seen = [];
    const unsub = subscribeSessionError((rec) => seen.push(rec));

    try {
      assert.equal(sanitizeScreenshotDataUrl('javascript:alert(1)'), '');
      assert.equal(sanitizeScreenshotDataUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
      assert.equal(
        sanitizeScreenshotDataUrl(`data:image/png;base64,${'A'.repeat(MAX_SCREENSHOT_CHARS + 10)}`),
        ''
      );
      assert.equal(sanitizeScreenshotDataUrl(SAMPLE_PNG_DATA_URL), SAMPLE_PNG_DATA_URL);

      setPendingSupportScreenshot(SAMPLE_PNG_DATA_URL);
      assert.equal(getPendingSupportScreenshot(), SAMPLE_PNG_DATA_URL);
      assert.equal(consumePendingSupportScreenshot(), SAMPLE_PNG_DATA_URL);
      assert.equal(getPendingSupportScreenshot(), '');

      const captured = captureSessionError({
        category: 'firestore',
        action: 'saveProduct',
        rawError: 'FirebaseError: permission-denied',
        screenshotDataUrl: SAMPLE_PNG_DATA_URL,
      });
      assert.equal(captured.wsId, 'ws_lifecycle');
      assert.equal(captured.shopName, 'Tiệm Mẫu');
      assert.equal(getLatestSessionError()?.id, captured.id);
      assert.ok(globalThis.sessionStorage.getItem(SESSION_ERROR_STORAGE_KEY));
      assert.equal(seen.length, 1);
      assert.equal(seen[0]?.id, captured.id);

      clearSessionError();
      assert.equal(getLatestSessionError(), null);
      assert.equal(globalThis.sessionStorage.getItem(SESSION_ERROR_STORAGE_KEY), null);
      assert.equal(seen[seen.length - 1], null);
    } finally {
      unsub();
      unregisterCtx();
      globalThis.sessionStorage = origSs;
      clearSessionError();
    }
  });

  it('5. createSupportErrorTicket & replySupportTicket handle primary API, Firestore fallback, permission-denied stripped retry & reply fallback', async () => {
    const origFetch = globalThis.fetch;
    const docsState = new Map();
    let setDocCalls = [];

    const { mod: store, cleanup } = await loadStubbedPosStore({
      docsState,
      onSetDoc: async (ref, data) => {
        setDocCalls.push({ path: ref.path, data });
        if (ref.path.startsWith('webapp_support_tickets/') && 'errorContext' in data) {
          const permErr = new Error('Missing or insufficient permissions.');
          permErr.code = 'permission-denied';
          throw permErr;
        }
      },
      getDocImpl: async () => ({
        exists: () => true,
        data: () => ({ status: 'Đã hoàn tất', messages: [{ id: 'MSG-1', text: 'Ban đầu' }] }),
      }),
    });

    const user = {
      uid: 'uid_owner_1',
      email: 'owner@shop.vn',
      displayName: 'Chủ Shop',
      getIdToken: async () => 'fake-jwt-token',
    };
    const errRec = captureSessionError({
      category: 'http_api',
      action: 'POST /api/orders/push',
      tab: 'orders',
      httpStatus: 502,
      rawError: 'GHN gateway timeout',
    });

    try {
      // A) Primary POST /api/webapp/support-tickets succeeds
      const fetchCalls = [];
      globalThis.fetch = async (url, init) => {
        fetchCalls.push({ url, init });
        return new Response(
          JSON.stringify({ ok: true, ticketId: 'TCK-901234', emailSent: true, emailSuppressed: false }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      };

      const apiRes = await store.createSupportErrorTicket({
        user,
        wsId: 'ws_1',
        workspace: { shopCode: 'SHP01', shopName: 'Shop A' },
        errorRecord: errRec,
        screenshotDataUrl: SAMPLE_PNG_DATA_URL,
        source: 'one_tap_error',
      });
      assert.equal(apiRes.via, 'api');
      assert.equal(apiRes.ticketId, 'TCK-901234');
      assert.equal(apiRes.emailSent, true);
      assert.equal(fetchCalls[0].url, '/api/webapp/support-tickets');
      const sentBody = JSON.parse(fetchCalls[0].init.body);
      assert.equal(sentBody.source, 'one_tap_error');
      assert.equal(sentBody.errorContext.rawError, 'GHN gateway timeout');
      assert.equal(sentBody.screenshotDataUrl, SAMPLE_PNG_DATA_URL);

      // B) /api unavailable -> Firestore fallback hits permission-denied -> retries stripped payload cleanly
      setDocCalls = [];
      globalThis.fetch = async () => new Response('Unavailable', { status: 503 });
      const fsRes = await store.createSupportErrorTicket({
        user,
        wsId: 'ws_1',
        workspace: { shopCode: 'SHP01', shopName: 'Shop A' },
        errorRecord: errRec,
        screenshotDataUrl: SAMPLE_PNG_DATA_URL,
        source: 'pos_drawer',
      });
      assert.equal(fsRes.via, 'firestore');
      assert.match(fsRes.ticketId, /^TCK-\d{6}$/);
      assert.equal(setDocCalls.length, 2);
      assert.ok('errorContext' in setDocCalls[0].data);
      assert.ok(!('errorContext' in setDocCalls[1].data));
      assert.ok(!('screenshotDataUrl' in setDocCalls[1].data));
      assert.match(setDocCalls[1].data.messages[0].text, /Lỗi kỹ thuật:/);

      // C) replySupportTicket falls back to /api/webapp/support-tickets/reply on permission-denied
      const storeReplyFallback = await loadStubbedPosStore({
        onSetDoc: async () => {
          const permErr = new Error('permission-denied');
          permErr.code = 'permission-denied';
          throw permErr;
        },
        getDocImpl: async () => ({
          exists: () => true,
          data: () => ({ status: 'Đã hoàn tất', messages: [] }),
        }),
      });
      try {
        const replyCalls = [];
        globalThis.fetch = async (url, init) => {
          replyCalls.push({ url, init });
          return new Response(
            JSON.stringify({
              ok: true,
              ticketId: 'TCK-901234',
              status: 'Mới tiếp nhận',
              message: { id: 'MSG-2', senderRole: 'customer', text: 'Kiểm tra giúp' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        };
        const repRes = await storeReplyFallback.mod.replySupportTicket({
          ticketId: 'TCK-901234',
          user,
          wsId: 'ws_1',
          text: 'Kiểm tra giúp',
        });
        assert.equal(repRes.via, 'api');
        assert.equal(repRes.status, 'Mới tiếp nhận');
        assert.equal(replyCalls[0].url, '/api/webapp/support-tickets/reply');
      } finally {
        storeReplyFallback.cleanup();
      }
    } finally {
      globalThis.fetch = origFetch;
      cleanup();
      clearSessionError();
    }
  });

  it('6. PosPage isolates posToastErrorRecord for validation vs error toasts & App.jsx clears toastTimerRef on replacement', async () => {
    const preset = resolveIndustryPreset('retail_fnb');
    // Validation notice: toast present, posToastErrorRecord = null -> NO 1-tap button
    {
      const { mod, cleanup } = await loadStubbedUiModule('pages/PosPage.jsx', {
        posToastText: 'Vui lòng nhập Số điện thoại người nhận hợp lệ.',
        posToastError: null,
      });
      try {
        const html = renderToStaticMarkup(
          React.createElement(mod.default, {
            wsId: 'ws_1',
            workspace: { shopName: 'Shop Test' },
            preset,
            products: [],
            orders: [],
          })
        );
        assert.match(html, /Vui lòng nhập Số điện thoại người nhận hợp lệ/);
        assert.doesNotMatch(html, /Gửi báo lỗi cho kỹ thuật/);
      } finally {
        cleanup();
      }
    }

    // Genuine error toast: posToastErrorRecord populated -> renders 1-tap button
    {
      const { mod, cleanup } = await loadStubbedUiModule('pages/PosPage.jsx', {
        posToastText: 'Không thể lưu đơn hàng.',
        posToastError: {
          id: 'ERR-123456',
          category: 'firestore',
          rawError: 'DEADLINE_EXCEEDED',
          tab: 'pos',
          action: 'checkoutOrderTransaction',
        },
      });
      try {
        const html = renderToStaticMarkup(
          React.createElement(mod.default, {
            wsId: 'ws_1',
            workspace: { shopName: 'Shop Test' },
            preset,
            products: [],
            orders: [],
          })
        );
        assert.match(html, /Không thể lưu đơn hàng/);
        assert.match(html, /Gửi báo lỗi cho kỹ thuật/);
      } finally {
        cleanup();
      }
    }

    // Structural check on App.jsx toastTimerRef cancellation & PosPage showPosToast isolation
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');
    assert.match(
      appSrc,
      /const showGlobalToast =[\s\S]{0,200}if \(toastTimerRef\.current\)\s*\{\s*clearTimeout\(toastTimerRef\.current\);\s*toastTimerRef\.current = null;/
    );
    assert.match(
      appSrc,
      /const scheduleToastAutoDismiss =[\s\S]{0,200}if \(toastTimerRef\.current\)\s*\{\s*clearTimeout\(toastTimerRef\.current\);\s*toastTimerRef\.current = null;/
    );
    const posSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/pages/PosPage.jsx'), 'utf8');
    assert.match(posSrc, /setPosToastErrorRecord\(errorRecord \|\| null\)/);
  });

  it('7. SSR render checks for SupportTicketFields, ChatCenterPage, TopNavBar, and PosPage <SideDrawer> with attached session error', async () => {
    clearSessionError();
    const origSs = globalThis.sessionStorage;
    globalThis.sessionStorage = createMemoryStorage();

    captureSessionError({
      category: 'http_api',
      action: 'POST /api/carriers/ghn/push',
      tab: 'orders',
      httpStatus: 502,
      rawError: 'GHN upstream 502 Bad Gateway',
      screenshotDataUrl: SAMPLE_PNG_DATA_URL,
    });

    try {
      // A) SupportTicketFields renders session error callout & screenshot controls
      {
        const { mod, cleanup } = await loadStubbedUiModule('components/SupportTicketFields.jsx');
        try {
          const html = renderToStaticMarkup(
            React.createElement(mod.default, {
              attachLatestError: true,
              attachScreenshot: true,
              screenshotDataUrl: SAMPLE_PNG_DATA_URL,
            })
          );
          assert.match(html, /Đính kèm lỗi gần nhất trong phiên/);
          assert.match(html, /GHN upstream 502 Bad Gateway/);
          assert.match(html, /Đính kèm ảnh chụp màn hình/);
          assert.match(html, /Chụp lại/);
          assert.match(html, /Xóa ảnh/);
        } finally {
          cleanup();
        }
      }

      // B) TopNavBar delegates support actions to AccountPopover Trợ giúp > (VI.27: no standalone Hỗ trợ dropdown)
      {
        const { mod, cleanup } = await loadStubbedUiModule('components/TopNavBar.jsx', {
          forcePopoverOpen: true,
        });
        try {
          const html = renderToStaticMarkup(
            React.createElement(mod.default, {
              user: { uid: 'u1', email: 'chu@shop.vn', displayName: 'Chủ tiệm' },
              industryId: 'retail_fnb',
              preset: resolveIndustryPreset('retail_fnb'),
              workspace: { shopName: 'Shop 3012' },
              tab: 'dashboard',
            })
          );
          assert.doesNotMatch(html, />Hỗ trợ</);
          assert.match(html, /Báo lỗi &amp; Góp ý/);
          assert.match(html, /Nhắn Zalo hỗ trợ/);
          assert.match(html, /https:\/\/zalo\.me\/0938134576/);
        } finally {
          cleanup();
        }
      }

      // C) ChatCenterPage renders support channel with SupportTicketFields attached
      {
        const { mod, cleanup } = await loadStubbedUiModule('pages/ChatCenterPage.jsx', {
          forceChatChannel: 'support',
        });
        try {
          const html = renderToStaticMarkup(
            React.createElement(mod.default, {
              user: { uid: 'u1', email: 'chu@shop.vn' },
              wsId: 'ws_1',
              workspace: { shopName: 'Shop 3012', shopCode: 'SHP01' },
              initialChannel: 'support',
            })
          );
          assert.match(html, /Báo lỗi &amp; Góp ý/);
          assert.match(html, /Đính kèm lỗi gần nhất trong phiên/);
          assert.match(html, /Đính kèm ảnh chụp màn hình/);
        } finally {
          cleanup();
        }
      }

      // D) PosPage renders Báo lỗi & Góp ý inside <SideDrawer> with SupportTicketFields
      {
        const { mod, cleanup } = await loadStubbedUiModule('pages/PosPage.jsx', {
          openFeedbackDrawer: true,
        });
        try {
          const html = renderToStaticMarkup(
            React.createElement(mod.default, {
              wsId: 'ws_1',
              workspace: { shopName: 'Shop POS' },
              preset: resolveIndustryPreset('retail_fnb'),
              products: [],
              orders: [],
            })
          );
          assert.match(html, /Báo lỗi &amp; Góp ý/);
          assert.match(html, /Gửi Ticket cho kỹ thuật kèm lỗi gần nhất và ảnh màn hình POS/);
          assert.match(html, /Đính kèm lỗi gần nhất trong phiên/);
          assert.match(html, /Đính kèm ảnh chụp màn hình/);
        } finally {
          cleanup();
        }
      }
    } finally {
      globalThis.sessionStorage = origSs;
      clearSessionError();
    }
  });
});
