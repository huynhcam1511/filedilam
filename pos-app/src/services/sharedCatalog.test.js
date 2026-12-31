import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { INDUSTRY_CATEGORIES_L1 } from './industryPresets.js';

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
    active: true,
    indIds: ['retail_fnb', 'restaurant'],
  },
  {
    name: 'Tách / Gộp bàn & Phiếu bếp',
    active: true,
    indIds: ['restaurant'],
  },
  {
    name: 'Quản lý Số lô & HSD',
    active: true,
    indIds: ['central_kitchen', 'grocery', 'seafood_fresh', 'beauty_cosmetics', 'mom_baby', 'pharmacy', 'pet_agri'],
  },
  {
    name: 'Quản lý Size / Màu & Biến thể',
    active: true,
    indIds: ['fashion', 'textile_garment'],
  },
  {
    name: 'Đồng bộ đơn Sàn TMĐT (Shopee/TikTok)',
    active: true,
    indIds: ['retail_general', 'fashion', 'beauty_cosmetics', 'mom_baby', 'books_stationery'],
  },
  {
    name: 'IMEI / Serial & Bảo hành',
    active: true,
    indIds: ['electronics', 'equipment_rental', 'jewelry_watch'],
  },
  {
    name: 'Chốt chỉ số Điện – Nước',
    active: true,
    indIds: ['rental'],
  },
  {
    name: 'Biển số xe & Nhắc bảo dưỡng',
    active: true,
    indIds: ['garage'],
  },
  {
    name: 'Nhắc lịch lấy đồ & Giặt theo cân',
    active: true,
    indIds: ['laundry_cleaning'],
  },
  {
    name: 'Quản lý Hợp đồng & Tiến độ',
    active: true,
    indIds: ['wedding', 'construction', 'interior', 'manufacturing_craft', 'education_tutoring'],
  },
  {
    name: 'Ảnh mẫu thành phẩm & Thiệp chúc',
    active: true,
    indIds: ['wedding', 'flower_gift', 'interior'],
  },
  {
    name: 'Giao hàng nhiều đợt & Bảng kê',
    active: true,
    indIds: ['transport', 'construction'],
  },
  {
    name: 'Bảng kê chuyến xe',
    active: true,
    indIds: ['transport'],
  },
  {
    name: 'Quản lý Trọng lượng & Tuổi vàng',
    active: true,
    indIds: ['jewelry_watch'],
  },
  {
    name: 'Lệnh sản xuất theo mẻ & Chia CN',
    active: true,
    indIds: ['central_kitchen', 'flower_gift', 'textile_garment', 'manufacturing_craft'],
  },
  {
    name: 'Hồ sơ tái khám / Nhắc lịch hẹn',
    active: true,
    indIds: ['medical_clinic', 'spa_salon', 'garage', 'pet_agri'],
  },
  {
    name: 'Điểm danh & Check-in Thẻ hội viên',
    active: true,
    indIds: ['sports_fitness', 'education_tutoring'],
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
      assert.ok(Array.isArray(ind.featureRecords) && ind.featureRecords.length >= 8, `${ind.id} missing structured featureRecords`);
      for (const t of ind.featureToggles) {
        assert.ok(t.id && t.name, `Invalid featureToggle on ${ind.id}`);
        assert.equal(t.moduleId, `toggle_${t.id}`, `featureToggle on ${ind.id} must have moduleId toggle_${t.id}`);
        assert.ok(t.status === 'done' || t.status === 'plan', `Invalid toggle status on ${ind.id}.${t.id}: ${t.status}`);
      }
      for (const rec of ind.featureRecords) {
        assert.ok(rec.moduleId && rec.name, `Invalid featureRecord on ${ind.id}`);
        assert.ok(rec.status === 'done' || rec.status === 'plan', `Invalid featureRecord status on ${ind.id}.${rec.moduleId}`);
        assert.ok(['core', 'toggle', 'seed'].includes(rec.kind), `Invalid featureRecord kind on ${ind.id}.${rec.moduleId}: ${rec.kind}`);
        assert.notEqual(rec.name, 'Full 8 Core chuẩn', `${ind.id} must not use generic placeholder string`);
        assert.notEqual(rec.name, 'Mở rộng theo ngành', `${ind.id} must not use generic placeholder string`);
      }
      assert.deepEqual(ind.doneFeatures, ind.featureRecords.filter((r) => r.status === 'done').map((r) => r.name));
      assert.deepEqual(ind.planFeatures, ind.featureRecords.filter((r) => r.status === 'plan').map((r) => r.name));
    }

    const fnb = catalog.industries.find((x) => x.id === 'retail_fnb');
    const rest = catalog.industries.find((x) => x.id === 'restaurant');
    assert.ok(fnb && fnb.indCode === 'IND-482910' && fnb.hasDemoSeed === true && fnb.version === 'v2.2.0');
    assert.ok(rest && rest.indCode === 'IND-594820' && rest.hasDemoSeed === true && rest.version === 'v2.2.0');
    assert.ok(fnb.featureRecords.some((r) => r.moduleId === 'pos' && r.kind === 'core' && r.status === 'done'));
    assert.ok(fnb.featureRecords.some((r) => r.moduleId === 'toggle_in_tach_tem_tung_ly_combo_50x30' && r.status === 'done'));
    assert.ok(rest.featureRecords.some((r) => r.moduleId === 'toggle_tach_gop_ban_phieu_bep' && r.status === 'done'));

    // V.2: deterministic readyForOnboarding gate (updated after M7 unlocks all 29/29 L1 industries)
    const expectedOpenIds = INDUSTRY_CATEGORIES_L1.map((x) => x.id).sort();
    const actualOpenIds = catalog.industries
      .filter((x) => x.readyForOnboarding === true)
      .map((x) => x.id)
      .sort();
    assert.deepEqual(actualOpenIds, expectedOpenIds);
    assert.equal(actualOpenIds.length, 29);
    for (const ind of catalog.industries) {
      assert.equal(typeof ind.readyForOnboarding, 'boolean');
      assert.ok(Array.isArray(ind.l2Items) && ind.l2Items.length === ind.l2Names.length);
    }

    // V.4: 34 merged VN provinces exported into shared-catalog.js
    assert.ok(Array.isArray(catalog.provinces));
    assert.equal(catalog.provinces.length, 34);
    assert.ok(catalog.provinces.includes('TP. Hồ Chí Minh'));
    assert.ok(catalog.provinces.includes('Huế'));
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

  it('renders /admin Org Chart & CSS matching Phase III.1 & III.3 (flat white roots, no #waOrgSubModeWrap, structured records)', () => {
    const catalog = loadSharedCatalog();
    const adminHtml = fs.readFileSync(ADMIN_HTML_PATH, 'utf8');
    const adminJs = fs.readFileSync(ADMIN_JS_PATH, 'utf8');

    // III.3: Clean flat white .wa-org-card.is-root & removal of ::before and #waOrgSubModeWrap
    const rootCssMatch = adminHtml.match(/^\s*\.wa-org-card\.is-root\s*\{([^}]*)\}/im);
    assert.ok(rootCssMatch, 'admin.html must define .wa-org-card.is-root');
    assert.match(rootCssMatch[1], /background\s*:\s*#ffffff/i, '.wa-org-card.is-root must use clean white background #ffffff');
    assert.match(rootCssMatch[1], /border\s*:\s*1px\s+solid\s+#e2e8f0/i, '.wa-org-card.is-root must use border 1px solid #e2e8f0');
    assert.doesNotMatch(rootCssMatch[1], /linear-gradient|radial-gradient|#bbf7d0/i, '.wa-org-card.is-root must not have green/gradient styling');
    assert.doesNotMatch(adminHtml, /\.wa-org-card\.is-root::before/i, '.wa-org-card.is-root::before must be removed');
    assert.ok(/html\.admin-dark\s+\.wa-org-card\.is-root\s*\{[^}]*#202024\s*!important/is.test(adminHtml), 'Dark mode .wa-org-card.is-root override must remain intact and clean');
    assert.ok(/\.wa-org-h-line\s*\{/.test(adminHtml), 'admin.html must define .wa-org-h-line connector class');

    assert.doesNotMatch(adminHtml, /waOrgSubModeWrap|btnOrgModeUnified|btnOrgModeHub|btnOrgModeCore/, 'admin.html must completely remove #waOrgSubModeWrap and sub-mode buttons');
    assert.doesNotMatch(adminJs, /\borgChartMode\b|btnOrgModeUnified|btnOrgModeHub|btnOrgModeCore|waOrgSubModeWrap/, 'admin.js must remove orgChartMode switching and sub-mode button refs');

    // Execute admin.js in VM against loaded catalog
    const harness = createAdminVmHarness(catalog);
    const unifiedHtml = harness.getMatrixHtml();
    assert.ok(unifiedHtml.length > 500, 'renderMatrixPlanView() must produce non-empty HTML');

    // Title is TRỤC LÕI CHUNG without (N PHÂN HỆ)
    assert.match(unifiedHtml, /<div class="wa-org-title"[^>]*>\s*TRỤC LÕI CHUNG\s*<\/div>/, 'TRỤC LÕI CHUNG title must NOT include (N PHÂN HỆ)');
    assert.doesNotMatch(unifiedHtml, /TRỤC LÕI CHUNG\s*\(\d+\s*PHÂN HỆ\)/);

    // Core 6 • Module Công tắc (Hút từ IND) appears in TRỤC LÕI CHUNG
    assert.match(unifiedHtml, /Module Công tắc \(Hút từ IND\)/, 'TRỤC LÕI CHUNG must render Core 6 • Module Công tắc (Hút từ IND)');

    // 3 root cards use .is-root cleanly without inline background:#fff or gradient overrides
    const rootCards = extractDivBlocksByClass(unifiedHtml, 'is-root');
    assert.equal(rootCards.length, 3, `Expected 3 root cards (Trục 3, Trục 1, Trục 2), got ${rootCards.length}`);
    for (const rc of rootCards) {
      const openTag = rc.slice(0, rc.indexOf('>') + 1);
      assert.doesNotMatch(openTag, /background\s*:/i, 'Root card must not set inline background override');
    }

    // Standardized 3 Pillar labels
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

    // 3 independent .wa-org-branches containers: APP- (under Trục 3), 29 IND- (under Trục 1), 7 DEPT- (under Trục 2)
    assert.doesNotMatch(unifiedHtml, /TRỤC 1\s*[•·]\s*MINI WEB APP/, 'TRỤC 1 • MINI WEB APP must be removed from under Trục 1');
    const branchBlocks = extractDivBlocksByClass(unifiedHtml, 'wa-org-branches');
    assert.equal(branchBlocks.length, 3, `Expected 3 independent .wa-org-branches blocks (Trục 3, Trục 1, Trục 2), got ${branchBlocks.length}`);

    const appBranch = branchBlocks.find((b) => b.includes('APP-638491'));
    const indBranch = branchBlocks.find((b) => b.includes('IND-482910'));
    const deptBranch = branchBlocks.find((b) => b.includes('DEPT-482915'));

    assert.ok(appBranch, 'Trục 3 must have an independent branch containing Mini Web Apps (APP-638491)');
    assert.ok(appBranch.includes('APP-915274'), 'Trục 3 branch must include APP-915274');
    assert.match(appBranch, /APP-\d{6}/, 'Mini App codes must follow APP-XXXXXX 6-digit format');
    assert.match(appBranch, /data-module-id="app_638491_/, 'Mini App cards must render structured data-module-id');
    assert.ok(appBranch.includes('#d97706') || appBranch.includes('#059669'), 'Mini App cards must render semantic status colors');
    assert.doesNotMatch(appBranch, /IND-\d{6}/, 'Trục 3 Mini Web App branch must not mix IND- cards');
    assert.doesNotMatch(appBranch, /DEPT-/, 'Trục 3 Mini Web App branch must not mix DEPT- cards');

    assert.ok(indBranch, 'Trục 1 must have an independent branch containing the 29 IND- cards');
    const indMatches = new Set(indBranch.match(/IND-\d{6}/g) || []);
    assert.equal(indMatches.size, 29, `Trục 1 branch must contain all 29 IND- cards, got ${indMatches.size}`);
    assert.doesNotMatch(indBranch, /APP-\d{6}/, 'Trục 1 branch must NOT contain Mini Web App APP- cards');
    assert.doesNotMatch(indBranch, /DEPT-/, 'Trục 1 branch must NOT contain DEPT- cards');
    assert.doesNotMatch(indBranch, /Full 8 Core chuẩn|Mở rộng theo ngành/, 'IND- cards must not render generic placeholder strings');
    assert.match(indBranch, /data-module-id="toggle_in_tach_tem_tung_ly_combo_50x30"/, 'IND- cards must render Core 6 toggle moduleId data attributes');
    assert.match(indBranch, /grid-template-columns:max-content 1fr/, 'IND- cards must use 2-column left-aligned layout');
    assert.match(indBranch, />In tem:</, 'IND- cards must render compact location labels without portal headers');
    assert.doesNotMatch(indBranch, /Báo cáo doanh thu/, 'IND- cards must not repeat identical 35-line Core sidebar menus');
    assert.doesNotMatch(indBranch, />Đã có trong Core<\/span>|>Kế hoạch mở rộng<\/span>/, 'IND- cards must not split into separate Done/Plan bucket headers (III.8)');

    // Verify Mở xem ↗ links on every IND- card match INDUSTRY_CATEGORIES_L1 1-1
    for (const l1 of INDUSTRY_CATEGORIES_L1) {
      const expectedHref = `href="/?industry=${encodeURIComponent(l1.id)}"`;
      assert.ok(indBranch.includes(expectedHref), `Missing canonical Mở xem ↗ link ${expectedHref} for ${l1.indCode}`);
    }
    const openLinks = indBranch.match(/>Mở xem ↗<\/a>/g) || [];
    assert.equal(openLinks.length, 29, `Expected 29 Mở xem ↗ links on IND- cards, got ${openLinks.length}`);

    assert.ok(deptBranch, 'Trục 2 must have an independent branch containing Department cards');
    for (const deptCode of ['DEPT-482915', 'DEPT-739204', 'DEPT-314826', 'DEPT-864209', 'DEPT-264918', 'DEPT-618352', 'DEPT-947105']) {
      assert.ok(deptBranch.includes(deptCode), `Trục 2 branch missing department card ${deptCode}`);
    }
    assert.doesNotMatch(deptBranch, /DEPT-591840/, 'Trục 2 branch should not include removed Accounting department');
    assert.doesNotMatch(deptBranch, /IND-\d{6}/, 'Trục 2 branch must not mix IND- cards');
    assert.doesNotMatch(deptBranch, /APP-\d{6}/, 'Trục 2 branch must not mix APP- cards');

    // Verify each Department card has unified Group -> Module headers, explicit moduleId, and green/amber status text
    const deptCards = extractDivBlocksByClass(deptBranch, 'wa-org-card');
    assert.equal(deptCards.length, 7, `Expected 7 separate Department cards under Trục 2, got ${deptCards.length}`);
    assert.match(deptBranch, /data-module-id="hr_staff"/, 'DEPT- cards must render real Core moduleId hr_staff');
    assert.match(deptBranch, /data-module-id="erp_/, 'DEPT- cards must render planned erp_ moduleId attributes');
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
  });

  it('preserves authoritative featureRecords in normalizeIndustryCatalogItem even when localStorage has stale cache', () => {
    const catalog = loadSharedCatalog();
    const adminSource = fs.readFileSync(ADMIN_JS_PATH, 'utf8');
    const storageMap = new Map([
      ['fdl_admin_wa_catalog_v5', JSON.stringify({
        modules: [{ id: 'pos', name: 'POS', active: true }],
        industries: [
          {
            id: 'retail_fnb',
            name: 'Old Cached Name',
            version: 'v1.0.0',
            doneFeatures: ['Full 8 Core chuẩn'],
            planFeatures: ['Mở rộng theo ngành'],
          },
        ],
      })],
    ]);
    const elements = new Map();
    const makeEl = (id) => ({
      id,
      style: {},
      dataset: {},
      value: '',
      checked: false,
      disabled: false,
      textContent: '',
      innerHTML: '',
      classList: { add: () => {}, remove: () => {}, toggle: () => false, contains: () => false },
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
      GeneratedStorefrontProducts: [],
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
      Intl, URL, Date, Math, JSON, RegExp, Array, Object, Map, Set, Promise, Error, Number, String, Boolean, console, setTimeout, clearTimeout, encodeURIComponent, decodeURIComponent, confirm: () => true, prompt: () => '',
    };
    vm.runInNewContext(adminSource, context, { filename: 'admin.js' });
    windowStub.loadWebAppMatrixTab();
    const html = getEl('waMatrixPlanWrap').innerHTML;
    assert.doesNotMatch(html, /Full 8 Core chuẩn|Mở rộng theo ngành/, 'Stale cache must not reintroduce placeholder strings');
    assert.match(html, /data-module-id="toggle_in_tach_tem_tung_ly_combo_50x30"/, 'Authoritative featureRecords must survive stale cache');
  });
});
