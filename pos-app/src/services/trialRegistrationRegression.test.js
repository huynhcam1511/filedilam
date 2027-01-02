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
              const getStore = () => globalThis.__fdlRegressFs;
              export const doc = (_db, ...segs) => ({ path: segs.join('/'), id: segs[segs.length - 1] });
              export const collection = (_db, ...segs) => ({ path: segs.join('/') });
              export const getDoc = async (ref) => {
                const d = getStore().get(ref.path);
                return { exists: () => d !== undefined, id: ref.id, ref, data: () => d };
              };
              export const setDoc = async (ref, data, opts) => {
                const store = getStore();
                if (opts && opts.merge && store.has(ref.path)) {
                  store.set(ref.path, { ...store.get(ref.path), ...data });
                } else {
                  store.set(ref.path, { ...data });
                }
              };
              export const deleteDoc = async (ref) => { getStore().delete(ref.path); };
              export const query = (colRef, ...constraints) => ({ colRef, constraints });
              export const where = (field, op, val) => ({ type: 'where', field, op, val });
              export const limit = (n) => ({ type: 'limit', n });
              export const getDocs = async (q) => {
                const store = getStore();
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

function loadSharedCatalogForVm() {
  const code = fs.readFileSync(path.join(REPO_ROOT, 'shared-catalog.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx, { filename: 'shared-catalog.js' });
  return JSON.parse(JSON.stringify(ctx.window.FILEDILAM_SHARED_CATALOG));
}

function runTrialWizardVm({ urlSearch = '', mutateCatalog = null } = {}) {
  const sharedCatalog = loadSharedCatalogForVm();
  if (typeof mutateCatalog === 'function') mutateCatalog(sharedCatalog);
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
      dispatchEvent: (evObj) => {
        const type = typeof evObj === 'string' ? evObj : evObj?.type;
        (listeners.get(type) || []).forEach((fn) =>
          fn({ preventDefault: () => {}, target: el, ...(typeof evObj === 'object' ? evObj : {}) })
        );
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
  const channelCards = [
    'Tại quầy',
    'Bán Online / Livestream / Sàn TMĐT',
    'Khách sỉ / Đại lý',
  ].map((ch, idx) => {
    const c = makeEl(`channel_${idx}`, 'button');
    c.setAttribute('data-channel', ch);
    if (idx === 0) c.classList.add('is-checked');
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
      if (sel === '#fdlTrialChannelList .fdl-channel-card') return channelCards;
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
    FILEDILAM_SHARED_CATALOG: sharedCatalog,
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
    signInWithPopup: async () => {
      curUser = {
        uid: 'uid_new_123',
        email: 'nguyenvana@gmail.com',
        displayName: 'Nguyen Van A',
        getIdToken: async () => 'tok_google_123',
      };
      for (const cb of authListeners) cb(curUser);
      return { user: curUser };
    },
  };
  function GoogleAuthProviderStub() {
    this.setCustomParameters = () => {};
  }
  const authFn = () => authStub;
  authFn.GoogleAuthProvider = GoogleAuthProviderStub;
  const firebaseStub = {
    apps: [{ name: '[DEFAULT]' }],
    auth: authFn,
    firestore: () => ({
      collection: (colName) => {
        if (colName === 'shop_slugs') {
          throw new Error('shop_slugs must not be queried or written in Onboarding V.3');
        }
        return {
          doc: () => ({
            get: async () => ({ exists: false }),
            set: async () => {},
          }),
          where: () => ({
            limit: () => ({
              get: async () => ({ empty: true, docs: [] }),
            }),
          }),
        };
      },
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
  return { html, window: windowStub, getEl, channelCards, mountedContexts, getUser: () => curUser };
}

describe('R2 & Phase V Regression — 2-level Picker, 34 Provinces, No btype/shop_slugs & Safe ecom Preservation', () => {
  it('removes .fdl-btype-card, fdlTrialSlugPreview/Status, shop_slugs, and syncs 34 provinces & readyForOnboarding', () => {
    const vmInst = runTrialWizardVm({ urlSearch: '' });
    assert.equal(vmInst.html.includes('fdl-btype-card'), false, 'Onboarding must remove .fdl-btype-card');
    assert.equal(vmInst.html.includes('fdlTrialSlugPreview'), false, 'Onboarding must remove fdlTrialSlugPreview');
    assert.equal(vmInst.html.includes('fdlTrialSlugStatus'), false, 'Onboarding must remove fdlTrialSlugStatus');
    assert.equal(vmInst.html.includes('shop_slugs'), false, 'Onboarding must remove shop_slugs checks/writes');
    assert.equal(vmInst.html.includes('MACRO_GROUPS'), false, 'Landing must remove static 3-column MACRO_GROUPS');
    assert.doesNotMatch(vmInst.html, /id="fdlTrialEmail"/, 'III.3 Step 1 removes email/password registration fields');
    assert.doesNotMatch(vmInst.html, /id="fdlTrialCreateAccBtn"/, 'III.3 Step 1 removes password registration button');
    assert.match(vmInst.html, /id="fdlTrialGoogleBtn"/, 'III.3 Step 1 must include #fdlTrialGoogleBtn');
    assert.match(vmInst.html, /id="fdlTrialGuestBtn"/, 'III.3 Step 1 must include #fdlTrialGuestBtn');

    const provHtml = vmInst.getEl('fdlTrialProvinceSelect').innerHTML;
    assert.match(provHtml, /TP\. Hồ Chí Minh/);
    assert.match(provHtml, /Huế/);
    assert.doesNotMatch(provHtml, /Bà Rịa - Vũng Tàu|Bình Dương/);

    const l1Html = vmInst.getEl('fdlTrialL1Select').innerHTML;
    assert.match(l1Html, /value="retail_fnb"/);
    assert.match(l1Html, /value="retail_general"/);
    // VII.4: generated shared-catalog.js defaults readyForOnboarding === false, so non-priority industries like fashion are hidden until explicitly opened
    assert.doesNotMatch(l1Html, /value="fashion"/);
    assert.doesNotMatch(l1Html, /value="ecom"/, 'ecom must be hidden from Onboarding Step 2 new-shop choices');

    // Verify Onboarding filter honors explicit opt-in via readyForOnboarding: true & excludes readyForOnboarding: false cleanly
    const filteredVm = runTrialWizardVm({
      urlSearch: '',
      mutateCatalog: (cat) => {
        const fashion = cat.industries.find((x) => x.id === 'fashion');
        const rental = cat.industries.find((x) => x.id === 'rental');
        if (fashion) fashion.readyForOnboarding = false;
        if (rental) rental.readyForOnboarding = true;
      },
    });
    const filteredL1Html = filteredVm.getEl('fdlTrialL1Select').innerHTML;
    assert.doesNotMatch(
      filteredL1Html,
      /value="fashion"/,
      'Onboarding Step 2 filter must exclude any L1 industry marked readyForOnboarding: false'
    );
    assert.match(filteredL1Html, /value="rental"/);
  });

  it('switches workspace from retail_fnb to retail_general via 2-level picker when signing up from /?industry=retail_fnb', async () => {
    const flush = () => new Promise((r) => setImmediate(r));
    const { mod: storeMod } = await loadPosStoreWithMemoryFirestore();
    const appSrc = fs.readFileSync(path.join(POS_APP_ROOT, 'src/App.jsx'), 'utf8');

    const vmInst = runTrialWizardVm({ urlSearch: '?industry=retail_fnb' });
    vmInst.window.__FDL_OPEN_TRIAL__('retail_fnb', 'Cà phê, Trà sữa & Đồ uống');

    // Step 1 (III.3 100% Google Sign-In): Sign in with Google while App.jsx is mounted on /?industry=retail_fnb
    vmInst.getEl('fdlTrialGoogleBtn').click();
    await flush();
    await flush();

    const user = vmInst.getUser();
    assert.ok(user?.uid);
    assert.equal(user.email, 'nguyenvana@gmail.com');
    assert.equal(/@phone\.filedilam\.vn$/i.test(user.email || ''), false);

    const appDefersDuringWizard = /__FDL_TRIAL_WIZARD_ACTIVE__/.test(appSrc);
    if (!appDefersDuringWizard) {
      await storeMod.ensureWorkspaceAndSeed(user, 'retail_fnb', { explicitIndustry: true });
    }

    // Step 2: User selects L1 'retail_general' and toggles Online Sales Channel
    const l1Select = vmInst.getEl('fdlTrialL1Select');
    l1Select.value = 'retail_general';
    l1Select.dispatchEvent('change');
    vmInst.channelCards[1].click();

    // Step 3 -> Step 4 -> finishAndMount('pos')
    vmInst.getEl('fdlTrialShopInput').value = 'Shop Hàng Trend Mới';
    vmInst.getEl('fdlStep3FinishBtn').click();
    await flush();
    vmInst.getEl('fdlFinishPosBtn').click();

    const mountedCtx = vmInst.mountedContexts.at(-1);
    assert.equal(mountedCtx.industry, 'retail_general');
    assert.deepEqual(Array.from(mountedCtx.businessTypes), ['commerce', 'production', 'service']);

    const resolvedWsId = await storeMod.ensureWorkspaceAndSeed(user, mountedCtx.industry, {
      explicitIndustry: Boolean(mountedCtx.explicitIndustry),
    });

    assert.equal(
      resolvedWsId,
      `${user.uid}_pos_retail_general`,
      'Signing up from Guest Trial (/?industry=retail_fnb) and switching to retail_general in Step 2 must mount uid_pos_retail_general'
    );
  });

  it('V.5: preserves existing {uid}_pos_ecom workspace even when resolved via retail_general or ?industry=ecom', async () => {
    const { mod: storeMod, fsStore } = await loadPosStoreWithMemoryFirestore();
    const legacyOwner = { uid: 'uid_legacy_ecom_58', email: 'huong@gmail.com', displayName: 'Thanh Hương' };
    const legacyWsId = `${legacyOwner.uid}_pos_ecom`;
    fsStore.set(`webapp_workspaces/${legacyWsId}`, {
      ownerUid: legacyOwner.uid,
      appId: 'pos',
      industry: 'ecom',
      industryId: 'ecom',
      shopName: 'Kho Sỉ Kẽm Nhung Thanh Hương',
      shopCode: 'v0hz9xbUnY',
      demoCleared: true,
    });

    const resolvedFromRetailGeneral = await storeMod.ensureWorkspaceAndSeed(legacyOwner, 'retail_general', {
      explicitIndustry: true,
    });
    assert.equal(resolvedFromRetailGeneral, legacyWsId);

    const resolvedFromEcom = await storeMod.ensureWorkspaceAndSeed(legacyOwner, 'ecom', {
      explicitIndustry: true,
    });
    assert.equal(resolvedFromEcom, legacyWsId);
  });
});
