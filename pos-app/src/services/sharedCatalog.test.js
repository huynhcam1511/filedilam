import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const SHARED_CATALOG_PATH = path.join(REPO_ROOT, 'shared-catalog.js');
const ADMIN_JS_PATH = path.join(REPO_ROOT, 'admin.js');
const ADMIN_HTML_PATH = path.join(REPO_ROOT, 'admin.html');

function loadSharedCatalog() {
  const code = fs.readFileSync(SHARED_CATALOG_PATH, 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx, { filename: 'shared-catalog.js' });
  return JSON.parse(JSON.stringify(ctx.window.FILEDILAM_SHARED_CATALOG));
}

const EXPECTED_CORE_1_TO_5 = [
  { id: 'dashboard', group: 'Core 1 • Tổng quan & Báo cáo' },
  { id: 'report', group: 'Core 1 • Tổng quan & Báo cáo' },
  { id: 'pos', group: 'Core 2 • Bán hàng & Ca' },
  { id: 'orders', group: 'Core 2 • Bán hàng & Ca' },
  { id: 'shifts', group: 'Core 2 • Bán hàng & Ca' },
  { id: 'bookings', group: 'Core 2 • Bán hàng & Ca' },
  { id: 'promotions', group: 'Core 2 • Bán hàng & Ca' },
  { id: 'inventory', group: 'Core 3 • Kho, Sản xuất & BOM' },
  { id: 'stock_in', group: 'Core 3 • Kho, Sản xuất & BOM' },
  { id: 'materials', group: 'Core 3 • Kho, Sản xuất & BOM' },
  { id: 'production', group: 'Core 3 • Kho, Sản xuất & BOM' },
  { id: 'cashbook', group: 'Core 4 • Tài chính & Khách hàng' },
  { id: 'expenses', group: 'Core 4 • Tài chính & Khách hàng' },
  { id: 'customers', group: 'Core 4 • Tài chính & Khách hàng' },
  { id: 'hr_staff', group: 'Core 5 • Nhân sự & Hệ thống' },
  { id: 'hr_payroll', group: 'Core 5 • Nhân sự & Hệ thống' },
  { id: 'chat', group: 'Core 5 • Nhân sự & Hệ thống' },
  { id: 'support_tickets', group: 'Core 5 • Nhân sự & Hệ thống' },
  { id: 'settings', group: 'Core 5 • Nhân sự & Hệ thống' },
  { id: 'subscription_billing', group: 'Core 5 • Nhân sự & Hệ thống' },
  { id: 'account_rbac', group: 'Core 5 • Nhân sự & Hệ thống' },
];

const EXPECTED_AUTO_ABSORBED_TOGGLES = [
  {
    name: 'Thẻ liệu trình & Hội viên',
    active: true,
    indIds: ['spa_salon', 'medical_clinic', 'sports_fitness', 'education_tutoring'],
  },
  {
    name: 'Phiếu nhận – Hẹn trả',
    active: true,
    indIds: ['wedding', 'electronics', 'garage', 'equipment_rental', 'laundry_cleaning'],
  },
  {
    name: 'Phiếu thuê & Đặt cọc',
    active: true,
    indIds: ['rental', 'equipment_rental', 'wedding'],
  },
  {
    name: 'In tách tem từng ly (Combo 50x30)',
    active: true,
    indIds: ['retail_fnb', 'central_kitchen'],
  },
  {
    name: 'In tem mã vạch & Tem giá (50x30)',
    active: true,
    indIds: ['retail_general', 'fashion', 'pharmacy', 'books_stationery'],
  },
  {
    name: 'Đồng bộ đơn Food App (Grab/Shopee)',
    active: true,
    indIds: ['retail_fnb', 'restaurant'],
  },
  {
    name: 'Màn hình bếp / Bar',
    active: false,
    indIds: ['retail_fnb', 'restaurant'],
  },
  {
    name: 'Tách / Gộp bàn & Phiếu bếp',
    active: false,
    indIds: ['restaurant'],
  },
  {
    name: 'Quản lý Số lô & HSD',
    active: false,
    indIds: ['central_kitchen', 'grocery', 'seafood_fresh', 'beauty_cosmetics', 'mom_baby', 'pharmacy', 'pet_agri'],
  },
  {
    name: 'IMEI / Serial & Bảo hành',
    active: false,
    indIds: ['electronics', 'equipment_rental', 'jewelry_watch'],
  },
  {
    name: 'Chốt chỉ số Điện – Nước',
    active: false,
    indIds: ['rental'],
  },
  {
    name: 'Quản lý Hợp đồng & Tiến độ',
    active: false,
    indIds: ['wedding', 'construction', 'interior', 'manufacturing_craft', 'education_tutoring'],
  },
  {
    name: 'Giao hàng nhiều đợt & Bảng kê',
    active: false,
    indIds: ['transport', 'construction'],
  },
  {
    name: 'Bảng kê chuyến xe',
    active: false,
    indIds: ['transport'],
  },
  {
    name: 'Quản lý Trọng lượng & Tuổi vàng',
    active: false,
    indIds: ['jewelry_watch'],
  },
];

function extractDivBlocksByClass(html, classToken) {
  const blocks = [];
  const openTagRe = /<div\b[^>]*class="([^"]*)"[^>]*>/gi;
  let m;
  while ((m = openTagRe.exec(html)) !== null) {
    const classes = m[1].split(/\s+/);
    if (!classes.includes(classToken)) continue;
    const start = m.index;
    let depth = 1;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = m.index + m[0].length;
    let t;
    while ((t = tagRe.exec(html)) !== null) {
      if (t[0].startsWith('</')) {
        depth -= 1;
        if (depth === 0) {
          blocks.push(html.slice(start, t.index + t[0].length));
          openTagRe.lastIndex = t.index + t[0].length;
          break;
        }
      } else {
        depth += 1;
      }
    }
  }
  return blocks;
}

function createAdminVmHarness(catalog) {
  const elements = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) { set.delete(c); return false; }
          set.add(c);
          return true;
        }
        if (force) set.add(c);
        else set.delete(c);
        return Boolean(force);
      },
      contains: (c) => set.has(c),
    };
  };
  const makeEl = (id) => ({
    id,
    style: {},
    dataset: {},
    value: '',
    checked: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    classList: makeClassList(),
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    appendChild: () => {},
    remove: () => {},
    setAttribute: () => {},
    getAttribute: () => null,
  });
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  const storageMap = new Map();
  const localStorageStub = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
    removeItem: (k) => { storageMap.delete(k); },
  };
  const documentStub = {
    getElementById: (id) => getEl(id),
    createElement: (tag) => makeEl(tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    body: makeEl('body'),
    documentElement: makeEl('html'),
  };
  const windowStub = {
    FILEDILAM_SHARED_CATALOG: catalog,
    GeneratedStorefrontProducts: [
      { id: 'PRD-100001', name: 'Sổ Thu Chi Google Sheets', price: 49000, type: 'sheet', sheetUrl: '/ecom?product=PRD-100001' },
      { id: 'PRD-100002', name: 'Quản Lý Kho Mini Đa Ngành', price: 99000, type: 'sheet', sheetUrl: '/ecom?product=PRD-100002' },
    ],
    addEventListener: () => {},
    removeEventListener: () => {},
    getSelection: () => null,
    open: () => {},
    document: documentStub,
    localStorage: localStorageStub,
  };

  const context = {
    window: windowStub,
    self: windowStub,
    document: documentStub,
    localStorage: localStorageStub,
    navigator: { clipboard: { writeText: async () => {} } },
    Intl,
    URL,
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
    setTimeout,
    clearTimeout,
    encodeURIComponent,
    decodeURIComponent,
    confirm: () => true,
    prompt: () => '',
  };

  const adminSource = fs.readFileSync(ADMIN_JS_PATH, 'utf8');
  vm.runInNewContext(adminSource, context, { filename: 'admin.js' });

  return {
    window: windowStub,
    getEl,
    getMatrixHtml: () => getEl('waMatrixPlanWrap').innerHTML,
  };
}

describe('Phase XXIX: Shared Catalog, Auto-Absorb Core 6 & /admin 3-Axis Org Chart', () => {
  it('loads window.FILEDILAM_SHARED_CATALOG with 29 L1 industries and 230+ L2 industries', () => {
    const catalog = loadSharedCatalog();
    assert.ok(catalog && typeof catalog === 'object', 'FILEDILAM_SHARED_CATALOG must exist');
    assert.equal(catalog.source, 'pos-app');
    assert.ok(catalog.pricing && catalog.pricing.free && catalog.pricing.go && catalog.pricing.plus && catalog.pricing.pro);

    assert.equal(catalog.industries.length, 29, 'Must define exactly 29 L1 industries');
    const totalL2 = catalog.industries.reduce((sum, ind) => sum + (Array.isArray(ind.l2Names) ? ind.l2Names.length : 0), 0);
    assert.ok(totalL2 >= 230, `Expected >= 230 L2 industries, got ${totalL2}`);

    const seenIndCodes = new Set();
    for (const ind of catalog.industries) {
      assert.match(String(ind.indCode || ''), /^IND-\d{6}$/, `Invalid indCode for ${ind.id}: ${ind.indCode}`);
      assert.equal(seenIndCodes.has(ind.indCode), false, `Duplicate indCode: ${ind.indCode}`);
      seenIndCodes.add(ind.indCode);
      assert.ok(ind.name, `Missing name on ${ind.id}`);
      assert.deepEqual(ind.businessTypes, ['commerce', 'production', 'service']);
      assert.ok(Array.isArray(ind.doneFeatures), `${ind.id} missing doneFeatures array`);
      assert.ok(Array.isArray(ind.planFeatures), `${ind.id} missing planFeatures array`);
      assert.ok(Array.isArray(ind.featureToggles), `${ind.id} missing featureToggles array`);
      for (const t of ind.featureToggles) {
        assert.ok(t.id && t.name, `Invalid featureToggle on ${ind.id}`);
        assert.ok(t.status === 'done' || t.status === 'plan', `Invalid toggle status on ${ind.id}.${t.id}: ${t.status}`);
      }
    }
  });

  it('includes all 21 Core 1–5 modules (all active: true), including the 5 required system modules', () => {
    const catalog = loadSharedCatalog();
    assert.ok(Array.isArray(catalog.coreModules));

    const byId = new Map(catalog.coreModules.map((m) => [m.id, m]));
    for (const expected of EXPECTED_CORE_1_TO_5) {
      const mod = byId.get(expected.id);
      assert.ok(mod, `Missing Core 1–5 module: ${expected.id}`);
      assert.equal(mod.group, expected.group, `Unexpected group for ${expected.id}`);
      assert.equal(mod.active, true, `Core module ${expected.id} must have active: true`);
      assert.ok(typeof mod.name === 'string' && mod.name.length > 0, `Missing name for ${expected.id}`);
      assert.ok(Array.isArray(mod.subfeatures) && mod.subfeatures.length > 0, `Missing subfeatures for ${expected.id}`);
    }

    for (const sysId of ['chat', 'support_tickets', 'settings', 'subscription_billing', 'account_rbac']) {
      const mod = byId.get(sysId);
      assert.ok(mod && mod.active === true, `System module ${sysId} must be present and active`);
    }
  });

  it('auto-absorbs Core 6 • Module Công tắc (Hút từ IND) matching all 29 IND- featureToggles', () => {
    const catalog = loadSharedCatalog();
    const indById = new Map(catalog.industries.map((ind) => [ind.id, ind]));
    const core6 = catalog.coreModules.filter((m) => m.group === 'Core 6 • Module Công tắc (Hút từ IND)');

    assert.ok(core6.length >= EXPECTED_AUTO_ABSORBED_TOGGLES.length, `Expected >= ${EXPECTED_AUTO_ABSORBED_TOGGLES.length} Core 6 modules, got ${core6.length}`);

    const core6ByName = new Map(core6.map((m) => [m.name, m]));
    for (const mod of core6) {
      assert.equal(mod.isAutoAbsorbed, true, `Core 6 module ${mod.id} must have isAutoAbsorbed: true`);
      assert.equal(typeof mod.active, 'boolean', `Core 6 module ${mod.id} must have boolean active`);
      assert.ok(Array.isArray(mod.sharedIndCodes) && mod.sharedIndCodes.length > 0, `Core 6 module ${mod.id} must have non-empty sharedIndCodes`);
      assert.ok(Array.isArray(mod.sharedIndNames) && mod.sharedIndNames.length === mod.sharedIndCodes.length, `Core 6 module ${mod.id} sharedIndNames must match sharedIndCodes`);
      for (const code of mod.sharedIndCodes) {
        assert.match(code, /^IND-\d{6}$/, `Invalid sharedIndCode ${code} on ${mod.id}`);
      }
      assert.deepEqual(mod.subfeatures, mod.sharedIndCodes, `Core 6 module ${mod.id} subfeatures should mirror sharedIndCodes`);
    }

    for (const spec of EXPECTED_AUTO_ABSORBED_TOGGLES) {
      const mod = core6ByName.get(spec.name);
      assert.ok(mod, `Missing Core 6 auto-absorbed toggle: ${spec.name}`);
      assert.equal(mod.active, spec.active, `Unexpected active status for "${spec.name}"`);
      const expectedCodes = spec.indIds.map((id) => indById.get(id)?.indCode).filter(Boolean).sort();
      assert.deepEqual([...mod.sharedIndCodes].sort(), expectedCodes, `sharedIndCodes mismatch for "${spec.name}"`);
    }

    // Bidirectional consistency check across all 29 IND- entries
    const declaredByName = new Map();
    for (const ind of catalog.industries) {
      for (const t of ind.featureToggles) {
        if (!declaredByName.has(t.name)) declaredByName.set(t.name, []);
        declaredByName.get(t.name).push({ indCode: ind.indCode, status: t.status });
      }
    }
    for (const [toggleName, entries] of declaredByName.entries()) {
      const mod = core6ByName.get(toggleName);
      assert.ok(mod, `Industry toggle "${toggleName}" was not auto-absorbed into Core 6`);
      assert.equal(mod.active, entries.every((e) => e.status === 'done'), `Core 6 active flag out of sync with featureToggles for "${toggleName}"`);
      assert.deepEqual(
        [...mod.sharedIndCodes].sort(),
        entries.map((e) => e.indCode).sort(),
        `Core 6 sharedIndCodes out of sync with featureToggles for "${toggleName}"`
      );
    }
  });

  it('renders /admin Org Chart & CSS matching XXIX.1, XXIX.3, XXIX.4, and XXIX.5', () => {
    const catalog = loadSharedCatalog();
    const adminHtml = fs.readFileSync(ADMIN_HTML_PATH, 'utf8');

    // XXIX.3: CSS checks on .wa-org-card.is-root & connectors
    assert.ok(/\.wa-org-card\.is-root\s*\{[^}]*linear-gradient/is.test(adminHtml), '.wa-org-card.is-root must use a white-to-light-emerald linear-gradient');
    assert.ok(/\.wa-org-card\.is-root::before\s*\{/i.test(adminHtml), '.wa-org-card.is-root::before must provide blur sand / dot-grain texture');
    assert.ok(/html\.admin-dark\s+\.wa-org-card\.is-root\s*\{[^}]*!important/is.test(adminHtml), 'Dark mode .wa-org-card.is-root override must remain intact');
    assert.ok(/\.wa-org-h-line\s*\{/.test(adminHtml), 'admin.html must define .wa-org-h-line connector class');

    // Execute admin.js in VM against loaded catalog
    const harness = createAdminVmHarness(catalog);
    const unifiedHtml = harness.getMatrixHtml();
    assert.ok(unifiedHtml.length > 500, 'renderMatrixPlanView() must produce non-empty HTML');

    // XXIX.1: Title is TRỤC LÕI CHUNG without (N PHÂN HỆ)
    assert.match(unifiedHtml, /<div class="wa-org-title"[^>]*>\s*TRỤC LÕI CHUNG\s*<\/div>/, 'TRỤC LÕI CHUNG title must NOT include (N PHÂN HỆ)');
    assert.doesNotMatch(unifiedHtml, /TRỤC LÕI CHUNG\s*\(\d+\s*PHÂN HỆ\)/);

    // XXIX.2 in UI: Core 6 • Module Công tắc (Hút từ IND) appears in TRỤC LÕI CHUNG with ●/○ and IND- tags
    assert.match(unifiedHtml, /Module Công tắc \(Hút từ IND\)/, 'TRỤC LÕI CHUNG must render Core 6 • Module Công tắc (Hút từ IND)');

    // XXIX.3 in JS: root cards must NOT override CSS gradient with inline background:#fff
    const rootCards = extractDivBlocksByClass(unifiedHtml, 'is-root');
    assert.equal(rootCards.length, 3, `Expected 3 root cards (Trục 3, Trục 1, Trục 2), got ${rootCards.length}`);
    for (const rc of rootCards) {
      const openTag = rc.slice(0, rc.indexOf('>') + 1);
      assert.doesNotMatch(openTag, /background\s*:\s*#fff/i, 'Root card must not set inline background:#fff');
    }

    // XXIX.4 & XXIX.5: Standardized 3 Pillar labels
    assert.match(unifiedHtml, /Kho File Sheets\s*(?:&amp;|&)\s*Mini App/i);
    assert.match(unifiedHtml, /Phần mềm Quản lý Quán \/ Shop \/ Xưởng/i);
    assert.match(unifiedHtml, /Phần mềm Quản trị Công ty\s*(?:&amp;|&)\s*Phòng ban/i);

    // Horizontal connectors separating Trục 3 <-> Trục 1 <-> Trục 2
    assert.match(unifiedHtml, /class="wa-org-h-line"/);

    // Root card order: Trục 3 (left) -> Trục 1 (center) -> Trục 2 (right)
    const idxRoot3 = unifiedHtml.indexOf('TRỤC 3');
    const idxRoot1 = unifiedHtml.indexOf('TRỤC LÕI CHUNG');
    const idxRoot2 = unifiedHtml.indexOf('PHÒNG BAN CHUYÊN MÔN');
    assert.ok(idxRoot3 >= 0 && idxRoot1 > idxRoot3 && idxRoot2 > idxRoot1, 'Root cards must be ordered Trục 3 | Trục 1 | Trục 2');

    // Trục 3 root keeps Google Sheets list
    assert.match(rootCards[0], /Sổ Thu Chi Google Sheets/);

    // 3 independent .wa-org-branches containers: APP- (under Trục 3), 29 IND- (under Trục 1), 5 DEPT- (under Trục 2)
    assert.doesNotMatch(unifiedHtml, /TRỤC 1\s*[•·]\s*MINI WEB APP/, 'TRỤC 1 • MINI WEB APP must be removed from under Trục 1');
    const branchBlocks = extractDivBlocksByClass(unifiedHtml, 'wa-org-branches');
    assert.equal(branchBlocks.length, 3, `Expected 3 independent .wa-org-branches blocks (Trục 3, Trục 1, Trục 2), got ${branchBlocks.length}`);

    const appBranch = branchBlocks.find((b) => b.includes('APP-638491'));
    const indBranch = branchBlocks.find((b) => b.includes('IND-482910'));
    const deptBranch = branchBlocks.find((b) => b.includes('DEPT-482915'));

    assert.ok(appBranch, 'Trục 3 must have an independent branch containing Mini Web Apps (APP-638491)');
    assert.ok(appBranch.includes('APP-915274'), 'Trục 3 branch must include APP-915274');
    assert.match(appBranch, /APP-\d{6}/, 'Mini App codes must follow APP-XXXXXX 6-digit format');
    assert.doesNotMatch(appBranch, /IND-\d{6}/, 'Trục 3 Mini Web App branch must not mix IND- cards');
    assert.doesNotMatch(appBranch, /DEPT-/, 'Trục 3 Mini Web App branch must not mix DEPT- cards');

    assert.ok(indBranch, 'Trục 1 must have an independent branch containing the 29 IND- cards');
    const indMatches = new Set(indBranch.match(/IND-\d{6}/g) || []);
    assert.equal(indMatches.size, 29, `Trục 1 branch must contain all 29 IND- cards, got ${indMatches.size}`);
    assert.doesNotMatch(indBranch, /APP-\d{6}/, 'Trục 1 branch must NOT contain Mini Web App APP- cards');
    assert.doesNotMatch(indBranch, /DEPT-/, 'Trục 1 branch must NOT contain DEPT- cards');

    assert.ok(deptBranch, 'Trục 2 must have an independent branch containing Department cards');
    for (const deptCode of ['DEPT-482915', 'DEPT-739204', 'DEPT-314826', 'DEPT-864209', 'DEPT-264918', 'DEPT-618352', 'DEPT-947105']) {
      assert.ok(deptBranch.includes(deptCode), `Trục 2 branch missing department card ${deptCode}`);
    }
    assert.doesNotMatch(deptBranch, /DEPT-591840/, 'Trục 2 branch should not include removed Accounting department');
    assert.doesNotMatch(deptBranch, /IND-\d{6}/, 'Trục 2 branch must not mix IND- cards');
    assert.doesNotMatch(deptBranch, /APP-\d{6}/, 'Trục 2 branch must not mix APP- cards');

    // Verify each Department card has unified Group -> Module headers and green/amber status text
    const deptCards = extractDivBlocksByClass(deptBranch, 'wa-org-card');
    assert.equal(deptCards.length, 7, `Expected 7 separate Department cards under Trục 2, got ${deptCards.length}`);
    for (const card of deptCards) {
      assert.match(card, /font-size:1[23]\.5px/, 'Department card group headers must be larger than 11.5px modules');
      assert.match(card, /border-top:1px dashed #e2e8f0/, 'Department card must separate core groups and industry toggle groups');
      assert.ok(
        card.includes('#059669') || card.includes('#d97706'),
        'Department card must show green (#059669) or amber (#d97706) status text'
      );
    }

    // Verify order of branch blocks matches Trục 3 -> Trục 1 -> Trục 2
    assert.ok(
      unifiedHtml.indexOf(appBranch) < unifiedHtml.indexOf(indBranch) &&
      unifiedHtml.indexOf(indBranch) < unifiedHtml.indexOf(deptBranch),
      'Branch grids must be positioned in order: Trục 3 (APP-) -> Trục 1 (IND-) -> Trục 2 (DEPT-)'
    );

    // Hub mode check (XXIX.5 satellite synchronization)
    const btnHub = harness.getEl('btnOrgModeHub');
    assert.equal(typeof btnHub.onclick, 'function');
    btnHub.onclick();
    const hubHtml = harness.getMatrixHtml();
    assert.match(hubHtml, /6 Phân hệ/);
    assert.doesNotMatch(hubHtml, /\+\s*\d+\s*Mini Web App Demo.*Nhóm/s);
    assert.match(hubHtml, /TRỤC 3\s*[•·]\s*KHO FILE SHEETS/);
  });
});
