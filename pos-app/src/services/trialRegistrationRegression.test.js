import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POS_APP_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(POS_APP_ROOT, '..');

async function loadPosStoreWithMemoryFirestore() {
  const fsStore = new Map();
  globalThis.__fdlRegressFs = fsStore;
  const res = await esbuildBuild({
    entryPoints: [path.join(POS_APP_ROOT, 'src/services/posStore.js')],
    bundle: true,
    write: false,
    format: 'esm',
    plugins: [
      {
        name: 'mem-firestore-regress',
        setup(b) {
          b.onResolve({ filter: /^\.\.\/firebase$/ }, () => ({ path: 'fb', namespace: 's' }));
          b.onResolve({ filter: /^firebase\// }, () => ({ path: 'fbp', namespace: 's' }));
          b.onLoad({ filter: /^fb$/, namespace: 's' }, () => ({
            contents: 'export const db = { __mem: true }; export const auth = null;',
            loader: 'js',
          }));
          b.onLoad({ filter: /^fbp$/, namespace: 's' }, () => ({
            contents: `
              const store = globalThis.__fdlRegressFs;
              export const doc = (_db, ...segs) => ({ path: segs.join('/'), id: segs[segs.length - 1] });
              export const collection = (_db, ...segs) => ({ path: segs.join('/') });
              export const getDoc = async (ref) => {
                const d = store.get(ref.path);
                return { exists: () => d !== undefined, id: ref.id, ref, data: () => d };
              };
              export const setDoc = async (ref, data, opts) => {
                if (opts && opts.merge && store.has(ref.path)) {
                  store.set(ref.path, { ...store.get(ref.path), ...data });
                } else {
                  store.set(ref.path, { ...data });
                }
              };
              export const deleteDoc = async (ref) => { store.delete(ref.path); };
              export const query = (colRef, ...constraints) => ({ colRef, constraints });
              export const where = (field, op, val) => ({ type: 'where', field, op, val });
              export const limit = (n) => ({ type: 'limit', n });
              export const getDocs = async (q) => {
                const prefix = (q.colRef ? q.colRef.path : q.path) + '/';
                const wheres = (q.constraints || []).filter((c) => c.type === 'where');
                const docs = [];
                for (const [k, v] of store.entries()) {
                  if (!k.startsWith(prefix)) continue;
                  const rest = k.slice(prefix.length);
                  if (rest.includes('/')) continue;
                  if (wheres.every((w) => w.op === '==' && v[w.field] === w.val)) {
                    docs.push({ id: rest, ref: { path: k, id: rest }, exists: () => true, data: () => v });
                  }
                }
                return { empty: docs.length === 0, docs, forEach: (fn) => docs.forEach(fn) };
              };
              export const addDoc = async () => ({ id: 'x' });
              export const onSnapshot = () => () => {};
              export const increment = (n) => n;
              export const serverTimestamp = () => Date.now();
              export const writeBatch = () => {
                const ops = [];
                return {
                  set: (ref, data, opts) => ops.push(() => setDoc(ref, data, opts)),
                  delete: (ref) => ops.push(() => deleteDoc(ref)),
                  commit: async () => { for (const op of ops) await op(); },
                };
              };
              export const runTransaction = async () => {};
            `,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const mod = await import(
    'data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].text, 'utf8').toString('base64')
  );
  return { mod, fsStore };
}

function runTrialWizardVm({ urlSearch = '' } = {}) {
  const elements = new Map();
  const makeEl = (id, tag = 'div') => {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const el = {
      id,
      tagName: tag.toUpperCase(),
      value: '',
      checked: false,
      disabled: false,
      textContent: '',
      innerHTML: '',
      src: '',
      type: 'text',
      options: [],
      scrollTop: 0,
      style: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) =>
          f === undefined
            ? classes.has(c)
              ? classes.delete(c)
              : classes.add(c)
            : f
            ? classes.add(c)
            : classes.delete(c),
        contains: (c) => classes.has(c),
      },
      set className(v) {
        classes.clear();
        String(v || '')
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classes.add(c));
      },
      get className() {
        return Array.from(classes).join(' ');
      },
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      click: () =>
        (listeners.get('click') || []).forEach((fn) =>
          fn({ preventDefault: () => {}, target: el })
        ),
      focus: () => {},
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      closest: () => null,
      appendChild: (c) => c,
      querySelector: () => makeEl(`${id}__child`, 'span'),
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
      getContext: () => ({
        clearRect: () => {},
        scale: () => {},
        save: () => {},
        translate: () => {},
        rotate: () => {},
        fillRect: () => {},
        restore: () => {},
      }),
    };
    return el;
  };
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };
  const indCards = ['retail_fnb', 'fashion', 'grocery', 'ecom'].map((ind) => {
    const c = makeEl(`card_${ind}`, 'button');
    c.setAttribute('data-industry', ind);
    return c;
  });
  const btypeCards = ['commerce', 'production', 'service'].map((bt) => {
    const c = makeEl(`bt_${bt}`, 'button');
    c.setAttribute('data-btype', bt);
    return c;
  });
  const stepSegs = [1, 2, 3, 4].map((s) => {
    const c = makeEl(`seg_${s}`, 'div');
    c.setAttribute('data-step-ind', String(s));
    return c;
  });
  const storage = new Map();
  const ls = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };
  const documentStub = {
    getElementById: (id) => getEl(id),
    createElement: (tag) => makeEl(`c_${tag}_${elements.size}`, tag),
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel === '#fdlTrialModal .fdl-trial-ind-card') return indCards;
      if (sel === '#fdlTrialModal .fdl-btype-card') return btypeCards;
      if (sel === '#fdlTrialModal .fdl-trial-step-seg') return stepSegs;
      return [];
    },
    addEventListener: () => {},
    body: makeEl('body', 'body'),
    head: makeEl('head', 'head'),
    documentElement: makeEl('html', 'html'),
  };
  const mountedContexts = [];
  const windowStub = {
    location: { search: urlSearch, hash: '', pathname: '/', assign: () => {}, replace: () => {} },
    history: {
      replaceState: (_s, _t, u) => {
        const q = String(u || '').indexOf('?');
        windowStub.location.search = q >= 0 ? String(u).slice(q) : '';
      },
    },
    innerHeight: 900,
    scrollY: 0,
    scrollTo: () => {},
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ overflowY: 'visible' }),
    addEventListener: () => {},
    document: documentStub,
    localStorage: ls,
    __FDL_SET_CONTEXT__: (ctx) => mountedContexts.push(ctx),
  };

  let curUser = null;
  const authListeners = [];
  const authStub = {
    get currentUser() {
      return curUser;
    },
    onAuthStateChanged: (cb) => {
      authListeners.push(cb);
      cb(curUser);
    },
    createUserWithEmailAndPassword: async (email) => {
      curUser = { uid: 'uid_new_123', email, displayName: 'Test User', updateProfile: async () => {} };
      for (const cb of authListeners) cb(curUser);
      return { user: curUser };
    },
  };
  const firebaseStub = {
    apps: [{ name: '[DEFAULT]' }],
    auth: () => authStub,
    firestore: () => ({
      collection: () => ({
        doc: () => ({
          get: async () => ({ exists: false }),
          set: async () => {},
        }),
      }),
    }),
  };

  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const scripts = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) scripts.push(m[1]);
  const mainScript = scripts.find((s) => s.includes('openTrialModal') && s.includes('mountWebApp'));
  const ctx = {
    window: windowStub,
    self: windowStub,
    document: documentStub,
    localStorage: ls,
    firebase: firebaseStub,
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    URL,
    URLSearchParams,
    Intl,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    Map,
    Set,
    Promise,
    Error,
    Number,
    String,
    Boolean,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    encodeURIComponent,
    decodeURIComponent,
  };
  vm.runInNewContext(mainScript, ctx, { filename: 'index.inline.js' });
  return { window: windowStub, getEl, indCards, mountedContexts, getUser: () => curUser };
}

describe('R2 Regression — Guest Trial Đăng ký -> Step 2 industry switch must resolve target wsId', () => {
  it('switches workspace from retail_fnb to fashion when signing up via Đăng ký from /?industry=retail_fnb', async () => {
    const flush = () => new Promise((r) => setImmediate(r));
    const { mod: storeMod } = await loadPosStoreWithMemoryFirestore();
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');

    const vmInst = runTrialWizardVm({ urlSearch: '?industry=retail_fnb' });
    vmInst.window.__FDL_OPEN_TRIAL__('retail_fnb', 'Cà phê, Trà sữa & Đồ uống');

    // Step 1: Create account while App.jsx is mounted on /?industry=retail_fnb
    vmInst.getEl('fdlTrialFullName').value = 'Nguyen Van A';
    vmInst.getEl('fdlTrialPhone').value = '0938134576';
    vmInst.getEl('fdlTrialPassword').value = 'Test1234';
    vmInst.getEl('fdlTrialPasswordConfirm').value = 'Test1234';
    vmInst.getEl('fdlTrialTermsChk').checked = true;
    vmInst.getEl('fdlTrialCreateAccBtn').click();
    await flush();

    const user = vmInst.getUser();
    assert.ok(user?.uid);

    // If App.jsx's onAuthStateChanged does not defer while __FDL_TRIAL_WIZARD_ACTIVE__ is true,
    // it fires immediately in Step 1 using ?industry=retail_fnb from window.location.search.
    const appDefersDuringWizard = /__FDL_TRIAL_WIZARD_ACTIVE__/.test(appSrc);
    if (!appDefersDuringWizard) {
      await storeMod.ensureWorkspaceAndSeed(user, 'retail_fnb', { explicitIndustry: true });
    }

    // Step 2: User selects 'fashion' instead of 'retail_fnb'
    vmInst.indCards.find((c) => c.getAttribute('data-industry') === 'fashion').click();
    // Step 3 -> Step 4 -> finishAndMount('pos')
    vmInst.getEl('fdlTrialShopInput').value = 'Shop Thời Trang Mới';
    vmInst.getEl('fdlStep3FinishBtn').click();
    await flush();
    vmInst.getEl('fdlFinishPosBtn').click();

    const mountedCtx = vmInst.mountedContexts.at(-1);
    assert.equal(mountedCtx.industry, 'fashion');

    // Simulate App.jsx useEffect (lines 2998-3012) reconciling wsId from launchContext
    const resolvedWsId = await storeMod.ensureWorkspaceAndSeed(user, mountedCtx.industry, {
      explicitIndustry: Boolean(mountedCtx.explicitIndustry),
    });

    assert.equal(
      resolvedWsId,
      `${user.uid}_pos_fashion`,
      'Signing up from Guest Trial (/?industry=retail_fnb) and switching to fashion in Step 2 must mount uid_pos_fashion, not stay stuck on uid_pos'
    );
  });
});
