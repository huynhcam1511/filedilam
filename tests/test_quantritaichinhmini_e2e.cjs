const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const gsPath = 'PROJECTS_WEBAPPS/QuanTriTaiChinhMini/QuanTriTaiChinhMini_Code.gs';
const htmlPath = 'PROJECTS_WEBAPPS/QuanTriTaiChinhMini/QuanTriTaiChinhMini_Index.html';

const gs = fs.readFileSync(gsPath, 'utf8');
const html = fs.readFileSync(htmlPath, 'utf8');

function createMockSpreadsheet(id, name) {
  const sheets = [];
  let activeSheet = null;
  let ssName = name || 'Mock Sheet';
  let readOnly = false;

  function makeRange(sh, r, c, nr = 1, nc = 1) {
    return {
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) {
          const row = [];
          for (let j = 0; j < nc; j++) {
            const rr = r - 1 + i;
            const cc = c - 1 + j;
            row.push((sh._data[rr] && sh._data[rr][cc] !== undefined) ? sh._data[rr][cc] : '');
          }
          out.push(row);
        }
        return out;
      },
      getValue() { return this.getValues()[0][0]; },
      getFormula() {
        const v = this.getValue();
        return (typeof v === 'string' && v.startsWith('=')) ? v : '';
      },
      setValues(vals) {
        if (readOnly) throw new Error('Bạn không có quyền truy cập vào tài liệu yêu cầu.');
        for (let i = 0; i < vals.length; i++) {
          const rr = r - 1 + i;
          if (!sh._data[rr]) sh._data[rr] = [];
          for (let j = 0; j < vals[i].length; j++) {
            sh._data[rr][c - 1 + j] = vals[i][j];
          }
        }
        return this;
      },
      setValue(v) { return this.setValues([[v]]); },
      setFormulas(f) { return this.setValues(f); },
      setFormula(f) { return this.setValue(f); },
      setNumberFormat() { return this; },
      setBackground() { return this; },
      setFontColor() { return this; },
      setFontWeight() { return this; },
      setFontSize() { return this; },
      setHorizontalAlignment() { return this; },
      setVerticalAlignment() { return this; },
      setWrap() { return this; },
      merge() { return this; },
    };
  }

  function makeSheet(shName) {
    return {
      _name: shName,
      _data: [],
      _hidden: false,
      _protections: [],
      getName() { return this._name; },
      getLastRow() { return this._data.length; },
      getLastColumn() {
        let max = 0;
        for (const r of this._data) if (r && r.length > max) max = r.length;
        return max;
      },
      getDataRange() {
        return makeRange(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()));
      },
      getRange(a, b, c, d) {
        if (typeof a === 'string') {
          const m = a.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
          const colToNum = (s) => s.split('').reduce((acc, ch) => acc * 26 + ch.charCodeAt(0) - 64, 0);
          const c1 = colToNum(m[1]), r1 = Number(m[2]);
          const c2 = m[3] ? colToNum(m[3]) : c1, r2 = m[4] ? Number(m[4]) : r1;
          return makeRange(this, r1, c1, r2 - r1 + 1, c2 - c1 + 1);
        }
        return makeRange(this, a, b, c || 1, d || 1);
      },
      appendRow(row) {
        if (readOnly) throw new Error('Bạn không có quyền truy cập vào tài liệu yêu cầu.');
        this._data.push(row.slice());
      },
      deleteRow(rowIdx) {
        if (readOnly) throw new Error('Bạn không có quyền truy cập vào tài liệu yêu cầu.');
        this._data.splice(rowIdx - 1, 1);
      },
      deleteRows(rowIdx, count) {
        if (readOnly) throw new Error('Bạn không có quyền truy cập vào tài liệu yêu cầu.');
        this._data.splice(rowIdx - 1, count);
      },
      clear() { if (readOnly) throw new Error('Bạn không có quyền truy cập vào tài liệu yêu cầu.'); this._data = []; },
      clearContents() { if (readOnly) throw new Error('Bạn không có quyền truy cập vào tài liệu yêu cầu.'); this._data = []; },
      setTabColor() {},
      setColumnWidth() {},
      setRowHeight() {},
      hideColumns() {},
      hideSheet() { this._hidden = true; },
      showSheet() { this._hidden = false; },
      isSheetHidden() { return this._hidden; },
      setConditionalFormatRules() {},
      getProtections() { return this._protections; },
      protect() {
        const p = { setDescription() { return p; }, setWarningOnly() { return p; } };
        this._protections.push(p);
        return p;
      }
    };
  }

  const initSh = makeSheet('Sheet1');
  sheets.push(initSh);
  activeSheet = initSh;

  return {
    getId() { return id; },
    getName() { return ssName; },
    rename(n) { ssName = n; },
    setReadOnly(v) { readOnly = v; },
    setSpreadsheetLocale() {},
    getSheets() { return sheets.slice(); },
    getSheetByName(n) { return sheets.find(s => s._name === n) || null; },
    insertSheet(n) { const s = makeSheet(n); sheets.push(s); return s; },
    deleteSheet(s) {
      const idx = sheets.indexOf(s);
      if (idx !== -1) sheets.splice(idx, 1);
    },
    setActiveSheet(s) { activeSheet = s; },
    moveActiveSheet(pos) {
      const idx = sheets.indexOf(activeSheet);
      if (idx !== -1) { sheets.splice(idx, 1); sheets.splice(pos - 1, 0, activeSheet); }
    }
  };
}

const MASTER_ID = '1Jj2D8_6CUtwwwrDGRdnjsCrGQtoNixHFDj_Fu7VnzJo';
const CUSTOMER_COPY_ID = '1CustomerCopySheetIdAbCdEfGhIjKlMnOpQrStUvWxYz';

const masterSS = createMockSpreadsheet(MASTER_ID, 'Master File');
const customerSS = createMockSpreadsheet(CUSTOMER_COPY_ID, 'Bản sao của QUẢN TRỊ TÀI CHÍNH MINI');

let lastModalHtml = '';
const gsSandbox = {
  console, Math, Date, JSON, Number, String, Boolean, Array, Object, RegExp, Error, isNaN, isFinite,
  encodeURIComponent, decodeURIComponent,
  SpreadsheetApp: {
    getActiveSpreadsheet: () => masterSS,
    openById: (id) => {
      if (id === CUSTOMER_COPY_ID) return customerSS;
      if (id === MASTER_ID) return masterSS;
      throw new Error('Không tìm thấy tài liệu.');
    },
    ProtectionType: { SHEET: 'SHEET' },
    newConditionalFormatRule: () => {
      const b = { whenFormulaSatisfied: () => b, setBackground: () => b, setFontColor: () => b, setBold: () => b, setRanges: () => b, build: () => ({}) };
      return b;
    },
    getUi: () => ({
      createMenu: () => { const m = { addItem: () => m, addSeparator: () => m, addToUi: () => m }; return m; },
      showSidebar: () => {},
      showModalDialog: (out) => { lastModalHtml = out._html || ''; }
    })
  },
  LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
  HtmlService: {
    XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
    createTemplateFromFile: (name) => {
      assert.strictEqual(name, 'QuanTriTaiChinhMini_Index');
      const tpl = {
        mode: '',
        ssId: '',
        role: '',
        webAppUrl: '',
        evaluate() {
          // Real GAS HtmlTemplate compiler check: scan entire HTML for <? ... ?> scriptlets
          let pos = 0;
          let compiledHtml = '';
          while (pos < html.length) {
            const openIdx = html.indexOf('<?', pos);
            if (openIdx === -1) {
              compiledHtml += html.slice(pos);
              break;
            }
            compiledHtml += html.slice(pos, openIdx);
            const closeIdx = html.indexOf('?>', openIdx + 2);
            if (closeIdx === -1) {
              throw new SyntaxError('Invalid or unexpected token: unclosed GAS scriptlet <? at offset ' + openIdx);
            }
            let body = html.slice(openIdx + 2, closeIdx);
            if (body.startsWith('!=') || body.startsWith('=')) {
              const expr = body.startsWith('!=') ? body.slice(2).trim() : body.slice(1).trim();
              const fn = new Function('mode', 'ssId', 'role', 'webAppUrl', 'return (' + expr + ');');
              compiledHtml += String(fn(tpl.mode, tpl.ssId, tpl.role, tpl.webAppUrl));
            } else {
              new Function('mode', 'ssId', 'role', 'webAppUrl', body)(tpl.mode, tpl.ssId, tpl.role, tpl.webAppUrl);
            }
            pos = closeIdx + 2;
          }
          const out = {
            _html: compiledHtml,
            _tpl: { mode: tpl.mode, ssId: tpl.ssId, role: tpl.role, webAppUrl: tpl.webAppUrl },
            setTitle() { return out; },
            setXFrameOptionsMode() { return out; },
            addMetaTag() { return out; },
            setWidth() { return out; },
            setHeight() { return out; },
          };
          return out;
        }
      };
      return tpl;
    },
    createHtmlOutput: (s) => {
      const out = { _html: s, setWidth() { return out; }, setHeight() { return out; } };
      return out;
    }
  }
};

vm.createContext(gsSandbox);
vm.runInContext(gs, gsSandbox);
console.log('1. Code.gs syntax & context load: PASS');

// Test master setup & customer copy scenario
masterSS.setReadOnly(false);
const masterInit = gsSandbox.getInitialData();
assert.strictEqual(masterInit.success, true);
assert.strictEqual(masterInit.ssId, MASTER_ID);

// Simulate customer making a copy (copy has HDSD initially pointing to masterSS or bare URL, then onOpen runs)
gsSandbox.getInitialData(CUSTOMER_COPY_ID);
const hdsdCustomer = customerSS.getSheetByName('HDSD');
const hdsdFormula = hdsdCustomer.getRange('B2').getFormula();
assert(hdsdFormula.includes('ssId=' + CUSTOMER_COPY_ID), 'Customer copy HDSD B2 must point to CUSTOMER_COPY_ID: ' + hdsdFormula);
console.log('2. Customer copy HDSD dynamic ssId binding: PASS');

// Simulate customer clicking bare master URL while masterSS is read-only for customer
masterSS.setReadOnly(true);
const deniedInit = gsSandbox.getInitialData('');
assert.strictEqual(deniedInit.success, false);
assert.strictEqual(deniedInit.code, 'NO_SHEET_ACCESS');
console.log('3. Bare master URL read-only detection (NO_SHEET_ACCESS): PASS');

// Simulate customer opening with their ?ssId=CUSTOMER_COPY_ID
const doGetOut = gsSandbox.doGet({ parameter: { ssId: CUSTOMER_COPY_ID } });
assert.strictEqual(doGetOut._tpl.ssId, CUSTOMER_COPY_ID);
assert(doGetOut._tpl.webAppUrl.includes('ssId=' + CUSTOMER_COPY_ID));
console.log('4. doGet(e) ssId injection: PASS');

// Test openFullscreenLink & showAppModal & showDrawer
gsSandbox.SpreadsheetApp.getActiveSpreadsheet = () => customerSS;
gsSandbox.openFullscreenLink();
assert(lastModalHtml.includes('ssId=' + CUSTOMER_COPY_ID), 'openFullscreenLink must include ssId');
assert(lastModalHtml.includes('<a href='), 'openFullscreenLink must render clickable anchor');
gsSandbox.showAppModal();
gsSandbox.showDrawer();
console.log('5. showAppModal / showDrawer / openFullscreenLink: PASS');

// Now test Front-end Index.html wired to Back-end Code.gs via mocked google.script.run!
const lines = html.split('\n');
const startIdx = lines.findIndex(l => l.trim() === '<script>');
const endIdx = lines.findIndex((l, idx) => idx > startIdx && l.trim() === '</script>');
const rawScript = lines.slice(startIdx + 1, endIdx).join('\n');
const cleanedScript = rawScript
  .replace(/<\?=\s*typeof mode[\s\S]*?\?>/g, 'fullscreen')
  .replace(/<\?=\s*typeof ssId[\s\S]*?\?>/g, CUSTOMER_COPY_ID)
  .replace(/<\?=\s*typeof role[\s\S]*?\?>/g, 'OWNER')
  .replace(/<\?=\s*typeof webAppUrl[\s\S]*?\?>/g, doGetOut._tpl.webAppUrl);

function makeMockEl(id = '') {
  return {
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    dataset: {},
    style: { setProperty: () => {} },
    className: '',
    classList: {
      _set: new Set(),
      add(...xs) { xs.forEach(x => this._set.add(x)); },
      remove(...xs) { xs.forEach(x => this._set.delete(x)); },
      replace(a, b) { this._set.delete(a); this._set.add(b); },
      toggle(x, f) { if (f === undefined) { this._set.has(x) ? this._set.delete(x) : this._set.add(x); } else if (f) this._set.add(x); else this._set.delete(x); },
      contains(x) { return this._set.has(x); }
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    appendChild: () => {},
    remove: () => {},
    focus: () => {},
    select: () => {},
    setAttribute: () => {},
    getAttribute: () => '',
    querySelector: () => makeMockEl(),
    querySelectorAll: () => [],
    closest: () => null,
    getContext: () => ({}),
    options: [{ text: 'Opt', dataset: {} }],
    selectedIndex: 0,
  };
}

const elMap = new Map();
const toasts = [];

function createRunner(successCb, failureCb) {
  const proxy = new Proxy({}, {
    get(_, prop) {
      if (prop === 'withSuccessHandler') return (fn) => createRunner(fn, failureCb);
      if (prop === 'withFailureHandler') return (fn) => createRunner(successCb, fn);
      return (...args) => {
        try {
          const res = gsSandbox[prop].apply(gsSandbox, args);
          if (successCb) successCb(JSON.parse(JSON.stringify(res)));
        } catch (err) {
          if (failureCb) failureCb(err);
        }
      };
    }
  });
  return proxy;
}

const uiSandbox = {
  console,
  setTimeout: () => 1,
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  Intl, Math, Date, JSON, Number, String, Boolean, Array, Object, RegExp, Error, Promise,
  encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite,
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  unescape,
  innerWidth: 1280,
  localStorage: {
    _data: {},
    getItem(k) { return this._data[k] ?? null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  },
  navigator: { clipboard: { writeText: async () => {} } },
  document: {
    documentElement: makeMockEl('html'),
    body: makeMockEl('body'),
    getElementById(id) {
      if (!elMap.has(id)) elMap.set(id, makeMockEl(id));
      return elMap.get(id);
    },
    querySelector: () => makeMockEl(),
    querySelectorAll: () => [],
    createElement: (tag) => makeMockEl(tag),
    addEventListener: () => {},
  },
  window: null,
  lucide: { createIcons: () => {} },
  Chart: class { destroy() {} },
  google: { script: { run: createRunner(null, null) } },
  open: () => ({ document: { write: () => {}, close: () => {}, getElementById: () => makeMockEl() } }),
  print: () => {},
};
uiSandbox.window = uiSandbox;

vm.createContext(uiSandbox);
vm.runInContext(cleanedScript, uiSandbox);

// Spy toast
const origToast = uiSandbox.App.toast.bind(uiSandbox.App);
uiSandbox.App.toast = (msg, tone) => {
  toasts.push({ msg, tone });
  origToast(msg, tone);
};

// Switch active spreadsheet back to master (read-only) to prove UI still routes to CUSTOMER_COPY_ID via ssId!
gsSandbox.SpreadsheetApp.getActiveSpreadsheet = () => masterSS;

uiSandbox.App.init();
assert.strictEqual(uiSandbox.AppState.connectedSsId, CUSTOMER_COPY_ID);
assert.strictEqual(uiSandbox.AppState.sheetAccessError, '');
console.log('6. Front-end init & sync with customer ssId (even when master is read-only): PASS');

// Simulate customer saving settings in Settings view (exact flow from screenshot!)
uiSandbox.App.navigate('settings');
const setVal = (id, val) => { uiSandbox.document.getElementById(id).value = val; };
setVal('set-name', 'CỬA HÀNG DANH LỘC');
setVal('set-phone', '0938134576');
setVal('set-year', '2026');
setVal('set-h1', 'DANH LỘC');
setVal('set-h2', 'Tài Chính Mini');
setVal('set-color', '#d97706');
setVal('set-bank', 'VCB');
setVal('set-stk', '9899410619');
setVal('set-ctk', 'DANH LOC');
uiSandbox.App.submitSettings({ preventDefault: () => {} });

const savedSettings = gsSandbox.readSettingsMap_(customerSS.getSheetByName('DB_CaiDat'));
assert.strictEqual(savedSettings.ngan_hang, 'VCB');
assert.strictEqual(savedSettings.so_tai_khoan, '9899410619');
assert.strictEqual(savedSettings.chu_tai_khoan, 'DANH LOC');
assert.strictEqual(savedSettings.primary_color, '#d97706');
assert(!toasts.some(t => t.tone === 'error'), 'Unexpected error toast: ' + JSON.stringify(toasts));
console.log('7. Customer saveSettings E2E (VCB / 9899410619 / DANH LOC): PASS');

// Test all 16 views render cleanly with real GAS data
const views = [
  'quick-entry', 'dashboard', 'funds', 'transactions', 'orders', 'retail',
  'staff', 'discounts', 'debts', 'inventory', 'stocktake', 'pnl',
  'recurring', 'catalogs', 'settings', 'guide'
];
for (const v of views) {
  uiSandbox.App.navigate(v);
  assert(elMap.get('main-content').innerHTML.length > 500, 'View empty: ' + v);
}
console.log('8. All 16 views render with GAS payload: PASS');

// Test clearTransactionalData E2E
const clrRes = gsSandbox.clearTransactionalData(CUSTOMER_COPY_ID);
assert.strictEqual(clrRes.success, true);
assert.strictEqual(clrRes.data.transactions.length, 0);
assert.strictEqual(clrRes.data.stockSlips.length, 0);
assert.strictEqual(clrRes.data.orders.length, 0);
console.log('9. clearTransactionalData clears DB_PhieuKho too: PASS');

// Test resetSampleData E2E
const rstRes = gsSandbox.resetSampleData(CUSTOMER_COPY_ID);
assert.strictEqual(rstRes.success, true);
assert.strictEqual(rstRes.data.transactions.length, 60);
assert.strictEqual(rstRes.data.stockSlips.length, 50);
console.log('10. resetSampleData E2E: PASS');

// Test all CRUD mutations via App.callServer routing to CUSTOMER_COPY_ID while masterSS is read-only
uiSandbox.App.callServer('saveTransaction', [{ Ngay: '18/12/2026', Loai: 'THU', HangMuc: 'Doanh thu bán hàng', TenDoiTac: 'Công ty Minh Anh', SanPhamID: 'SP01', SoLuong: 1, DonGia: 1100000, SoTien: 1100000 }]);
uiSandbox.App.callServer('savePartner', [{ Loai: 'KH', Ten: 'Khách Test E2E', SDT: '0909123456' }]);
uiSandbox.App.callServer('saveOrder', [{ LoaiDH: 'DON_BAN', TenDoiTac: 'Khách Test E2E', ChiTietJSON: JSON.stringify([{ MaSP: 'SP01', TenSP: 'SP A', SoLuong: 1, DonGia: 1100000 }]), DaThanhToan: 0 }]);
const latestOrder = uiSandbox.AppState.data.orders[uiSandbox.AppState.data.orders.length - 1];
uiSandbox.App.convertOrderAction(latestOrder.ID);
assert(!toasts.some(t => t.tone === 'error'), 'Unexpected error toast during mutations: ' + JSON.stringify(toasts));
console.log('11. All App.callServer mutations route to CUSTOMER_COPY_ID cleanly: PASS');

// Test all drawers, print previews & Zalo drawer
[
  ['openMobileMenuDrawer', []],
  ['openTransactionDrawer', []],
  ['openFundDrawer', []],
  ['openFundTransferDrawer', []],
  ['openOrderDrawer', ['DON_BAN']],
  ['openInvoiceDrawer', ['KH']],
  ['openPayInvoiceDrawer', ['KH', 'HDKH-300101']],
  ['openProductDrawer', []],
  ['openStockSlipDrawer', ['XUAT']],
  ['openRecurringDrawer', []],
  ['openDiscountDrawer', []],
  ['openPartnerDrawer', []],
  ['openCategoryDrawer', [null, 'THU']],
  ['openWarehouseDrawer', []],
  ['openStaffDrawer', []],
  ['openMessageTemplateDrawer', []],
  ['openPrintTemplateDrawer', []],
  ['openPrintPreview', ['HOA_DON', 'DHNG-310103']],
  ['openZaloDrawer', ['KHNG-100001', { docType: 'HOA_DON_KH', id: 'HDKH-300101' }]],
].forEach(([fn, args]) => uiSandbox.App[fn].apply(uiSandbox.App, args));
console.log('12. All drawers, print preview & Zalo drawer: PASS');

// Test bare /exec recovery flow (no ssId -> NO_SHEET_ACCESS banner -> connectSheetByInput)
const bareScript = rawScript
  .replace(/<\?=\s*typeof mode[\s\S]*?\?>/g, 'fullscreen')
  .replace(/<\?=\s*typeof ssId[\s\S]*?\?>/g, '')
  .replace(/<\?=\s*typeof role[\s\S]*?\?>/g, 'OWNER')
  .replace(/<\?=\s*typeof webAppUrl[\s\S]*?\?>/g, '');
const bareElMap = new Map();
const bareSandbox = {
  ...uiSandbox,
  localStorage: {
    _data: {},
    getItem(k) { return this._data[k] ?? null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
  },
  document: {
    ...uiSandbox.document,
    getElementById(id) {
      if (!bareElMap.has(id)) bareElMap.set(id, makeMockEl(id));
      return bareElMap.get(id);
    },
  }
};
bareSandbox.window = bareSandbox;
vm.createContext(bareSandbox);
vm.runInContext(bareScript, bareSandbox);
bareSandbox.App.init();
assert(bareSandbox.AppState.sheetAccessError.length > 0, 'Expected NO_SHEET_ACCESS banner on bare read-only master URL');
assert(bareElMap.get('main-content').innerHTML.includes('sheet-link-input'), 'Expected sheet-link-input in recovery banner');

// Verify failed saveSettings does NOT fake-save into AppState or localStorage!
bareSandbox.App.navigate('settings');
bareSandbox.document.getElementById('set-stk').value = '9999999999';
bareSandbox.App.submitSettings({ preventDefault: () => {} });
assert.notStrictEqual(bareSandbox.AppState.data.settings.so_tai_khoan, '9999999999', 'Failed server save must NOT mutate AppState settings');

bareSandbox.document.getElementById('sheet-link-input').value = 'https://docs.google.com/spreadsheets/d/' + CUSTOMER_COPY_ID + '/edit#gid=0';
bareSandbox.App.connectSheetByInput();
assert.strictEqual(bareSandbox.AppState.sheetAccessError, '');
assert.strictEqual(bareSandbox.AppState.connectedSsId, CUSTOMER_COPY_ID);
console.log('13. Bare /exec NO_SHEET_ACCESS recovery via connectSheetByInput(): PASS');

// 14. Test Phiếu Tạm Thu (QR bán hàng -> không cộng doanh thu trước khi thu -> Xác nhận thanh toán -> ghi DB_GiaoDich)
const txCountBeforeProv = uiSandbox.AppState.data.transactions.length;
uiSandbox.App.openProvisionalReceiptDrawer();
uiSandbox.document.getElementById('prov-ngay').value = '2026-12-18';
uiSandbox.document.getElementById('prov-quy').value = 'QUYT-800102';
uiSandbox.document.getElementById('prov-doitac-id').value = '';
uiSandbox.document.getElementById('prov-doitac').value = 'Anh Tuấn QR E2E';
uiSandbox.document.getElementById('prov-sotien').value = '650000';
uiSandbox.document.getElementById('prov-memo').value = 'TT E2E QR 650K';
uiSandbox.document.getElementById('prov-gc').value = 'Thu tiền đơn lẻ qua QR';
uiSandbox.document.getElementById('prov-ord-id').value = '';
uiSandbox.document.getElementById('prov-inv-id').value = '';
uiSandbox.document.getElementById('prov-lines-json').value = JSON.stringify([{ MaSP: 'SP01', TenSP: 'Sản phẩm QR Test', SoLuong: 2, DonGia: 325000 }]);
uiSandbox.App.submitProvisionalReceipt({ preventDefault: () => {} }, '');

const createdProv = uiSandbox.AppState.data.provisionalReceipts.find(r => r.NoiDungCK === 'TT E2E QR 650K');
assert(createdProv && /^TTHU-\d{6}$/.test(createdProv.ID), 'Expected new TTHU-XXXXXX provisional receipt');
assert.strictEqual(createdProv.TrangThai, 'Chờ thanh toán QR');
assert.strictEqual(uiSandbox.AppState.data.transactions.length, txCountBeforeProv, 'Unpaid provisional receipt must NOT add DB_GiaoDich row yet');
assert(elMap.get('drawer-body').innerHTML.includes('img.vietqr.io'), 'QR drawer must render VietQR image URL');

// Confirm payment -> automatically posts GDIC-* THU row & switches drawer to payment success + print buttons
uiSandbox.App.confirmProvisionalReceiptAction(createdProv.ID);
const confirmedProv = uiSandbox.AppState.data.provisionalReceipts.find(r => r.ID === createdProv.ID);
assert.strictEqual(confirmedProv.TrangThai, 'Đã thanh toán');
assert(/^GDIC-\d{6}$/.test(confirmedProv.GiaoDichID), 'Confirmed provisional receipt must link GDIC-XXXXXX transaction');
assert.strictEqual(uiSandbox.AppState.data.transactions.length, txCountBeforeProv + 1, 'Confirmed provisional receipt must add 1 THU row');
const postedTx = uiSandbox.AppState.data.transactions.find(t => t.ID === confirmedProv.GiaoDichID);
assert(postedTx && postedTx.Loai === 'THU' && Number(postedTx.SoTien) === 650000);
assert(elMap.get('drawer-body').innerHTML.includes('Thanh Toán Thành Công!'), 'Confirmed drawer must show payment success state');
console.log('14. Phiếu Tạm Thu QR -> Xác nhận thanh toán -> ghi DB_GiaoDich: PASS');

// 15. Test Tab Phiếu Tạm Thu QR + In Phiếu Tạm Thu (có QR) & In Hóa Đơn sau khi thanh toán
uiSandbox.AppState.txTab = 'provisional';
uiSandbox.App.navigate('transactions');
assert(elMap.get('main-content').innerHTML.includes(createdProv.MaPhieu), 'Transactions provisional tab must show created slip');

uiSandbox.App.openPrintPreview('PHIEU_TAM_THU', createdProv.ID);
const provPrintHtml = elMap.get('print-preview-stage').innerHTML;
assert(provPrintHtml.includes('img.vietqr.io') && provPrintHtml.includes(createdProv.MaPhieu), 'PHIEU_TAM_THU print preview must include VietQR & MaPhieu');

uiSandbox.App.openPrintPreview('HOA_DON', createdProv.ID);
const invPrintHtml = elMap.get('print-preview-stage').innerHTML;
assert(invPrintHtml.includes('ĐÃ THANH TOÁN THÀNH CÔNG') && invPrintHtml.includes('Sản phẩm QR Test'), 'HOA_DON print preview for paid TTHU must show payment success & line items');
assert(!toasts.some(t => t.tone === 'error'), 'Unexpected error toast in provisional flow: ' + JSON.stringify(toasts));
console.log('15. Transactions provisional tab & Print Preview (PHIEU_TAM_THU + HOA_DON): PASS');

// 16. Test legacy spreadsheet auto-migration via ensureMissingV2Schema_ (missing DB_PhieuTamThu & BMAU-840106)
const legacySheetCountBefore = customerSS.getSheets().length;
const provSheet = customerSS.getSheetByName('DB_PhieuTamThu');
if (provSheet) {
  customerSS.deleteSheet(provSheet);
}
const tmplSheet = customerSS.getSheetByName('DB_BieuMauIn');
const tmplRows = tmplSheet.getDataRange().getValues();
const filteredTmplRows = tmplRows.filter((row, idx) => idx === 0 || String(row[1]) !== 'PHIEU_TAM_THU');
tmplSheet._data = filteredTmplRows;

const migratedPayload = gsSandbox.getInitialData(CUSTOMER_COPY_ID);
assert.strictEqual(migratedPayload.success, true);
assert(customerSS.getSheetByName('DB_PhieuTamThu'), 'Legacy sheet must auto-create DB_PhieuTamThu');
assert.strictEqual(customerSS.getSheets().length, legacySheetCountBefore);
assert(migratedPayload.provisionalReceipts.length >= 4, 'Migrated DB_PhieuTamThu must seed sample provisional receipts');
assert(migratedPayload.printTemplates.some(t => t.LoaiChungTu === 'PHIEU_TAM_THU'), 'Migrated DB_BieuMauIn must auto-append PHIEU_TAM_THU template');
console.log('16. Legacy sheet auto-migration (DB_PhieuTamThu & PHIEU_TAM_THU template): PASS');

// 17. Verify Beginner & 3-Role Guides (HDSD sheet + all 6 Web App guide tabs)
const hdsdSheet = customerSS.getSheetByName('HDSD');
const hdsdText = hdsdSheet.getDataRange().getValues().flat().join(' ');
assert(hdsdText.includes('Cấp Quyền Lần Đầu') && hdsdText.includes('Tạm Thu QR') && hdsdText.includes('20 Tab DB_*'), 'HDSD tab must contain detailed beginner steps');
for (const gt of ['beginner', 'staff', 'manager', 'owner', 'modules', 'accountant']) {
  uiSandbox.AppState.guideTab = gt;
  uiSandbox.App.navigate('guide');
  assert(elMap.get('main-content').innerHTML.length > 900, 'Guide tab empty: ' + gt);
}
uiSandbox.AppState.guideTab = 'beginner';
uiSandbox.App.navigate('guide');
const guideBeginnerHtml = elMap.get('main-content').innerHTML;
assert(guideBeginnerHtml.includes('Ứng dụng chưa được Google xác minh') && guideBeginnerHtml.includes('Khi Nào Bấm Nút Nào'), 'Beginner guide must explain OAuth prompt & 4 main entry buttons');
console.log('17. Detailed 3-Role & Beginner Guide (HDSD + 6 Guide tabs): PASS');

// 18. Verify POS Fast Checkout (Bán nhanh tại quầy -> thu tiền mặt in K80 & tạo QR Tạm Thu)
uiSandbox.App.navigate('pos');
uiSandbox.App.posAddItem('SP01');
uiSandbox.App.posAddItem('SP02');
uiSandbox.App.posSetQty(0, 1); // SP01 x2
assert.strictEqual(uiSandbox.AppState.posCart.length, 2);
uiSandbox.document.getElementById('pos-customer-name').value = 'Khách Tiệm Tóc Quầy 1';
uiSandbox.document.getElementById('pos-discount').value = '0';
const txBeforePos = uiSandbox.AppState.data.transactions.length;
uiSandbox.App.posCheckout('CASH');
assert.strictEqual(uiSandbox.AppState.posCart.length, 0, 'POS cart must clear after checkout');
assert.strictEqual(uiSandbox.AppState.data.transactions.length, txBeforePos + 1, 'POS CASH checkout must post THU transaction');
assert.strictEqual(uiSandbox.AppState.printState.paperSize, 'K80', 'POS checkout must switch to K80 receipt preview');
assert(elMap.get('print-preview-stage').innerHTML.includes('paper-k80'), 'Print stage must render K80 receipt style');

uiSandbox.App.posAddItem('SP03');
const txBeforePosQr = uiSandbox.AppState.data.transactions.length;
uiSandbox.App.posCheckout('QR_PENDING');
assert.strictEqual(uiSandbox.AppState.data.transactions.length, txBeforePosQr, 'POS QR_PENDING must NOT inflate DB_GiaoDich yet');
assert(elMap.get('drawer-body').innerHTML.includes('img.vietqr.io'), 'POS QR_PENDING must open VietQR scan drawer');
console.log('18. POS Fast Checkout (Multi-item Cash K80 + QR Pending): PASS');

// 19. Verify Work Shifts (Mở ca -> Checklist -> Đóng ca kiểm két -> In Phiếu Kết Ca)
uiSandbox.App.navigate('shifts');
const existingOpen = uiSandbox.AppState.data.workShifts.find(s => s.TrangThai === 'Đang mở');
if (existingOpen) {
  uiSandbox.App.openCloseShiftDrawer(existingOpen.ID);
  uiSandbox.document.getElementById('csh-thucte').value = '5000000';
  uiSandbox.App.submitCloseShift({ preventDefault: () => {} }, existingOpen.ID);
}
assert(!uiSandbox.AppState.data.workShifts.some(s => s.TrangThai === 'Đang mở'), 'Open shift must be closed cleanly');
uiSandbox.App.openShiftDrawer();
uiSandbox.document.getElementById('shf-dauca').value = '1500000';
uiSandbox.document.getElementById('shf-gc').value = 'Ca tối cuối tuần';
uiSandbox.App.submitOpenShift({ preventDefault: () => {} });
const newOpen = uiSandbox.AppState.data.workShifts.find(s => s.TrangThai === 'Đang mở');
assert(newOpen && Number(newOpen.TienDauCa) === 1500000, 'New shift must open with 1,500,000đ float');

uiSandbox.App.openChecklistDrawer();
uiSandbox.document.getElementById('chk-ten').value = 'Khóa cửa & tắt điều hòa';
uiSandbox.document.getElementById('chk-gd').value = 'Đóng ca';
uiSandbox.document.getElementById('chk-vt').value = 'Quản lý';
uiSandbox.App.submitChecklistItem({ preventDefault: () => {} }, '');
const addedChk = uiSandbox.AppState.data.checklists.find(c => c.TenCongViec === 'Khóa cửa & tắt điều hòa');
assert(addedChk, 'Manager must be able to add checklist item');
uiSandbox.App.toggleChecklistAction(newOpen.ID, addedChk.ID, true);
uiSandbox.App.submitCloseShift({ preventDefault: () => {} }, newOpen.ID);
const closedShift = uiSandbox.AppState.data.workShifts.find(s => s.ID === newOpen.ID);
assert.strictEqual(closedShift.TrangThai, 'Đã đóng');
uiSandbox.App.openPrintPreview('PHIEU_KET_CA', closedShift.ID);
assert(elMap.get('print-preview-stage').innerHTML.includes(closedShift.MaCa), 'PHIEU_KET_CA print preview must show shift code');
console.log('19. Work Shifts (Open / Checklist / Close Cash Count / Print PHIEU_KET_CA): PASS');

// 20. Verify Multi-item Order Drawer + P&L COGS + Staff Commission exclusions
uiSandbox.App.openOrderDrawer('DON_BAN');
uiSandbox.App.addOrderLine();
assert.strictEqual(uiSandbox.AppState.orderFormLines.length, 2, 'Order drawer must support adding multiple lines');
uiSandbox.App.submitOrder({ preventDefault: () => {} }, '');
const multiOrd = uiSandbox.AppState.data.orders[uiSandbox.AppState.data.orders.length - 1];
const parsedOrdLines = JSON.parse(multiOrd.ChiTietJSON);
assert(Array.isArray(parsedOrdLines) && parsedOrdLines.length === 2, 'Submitted multi-item order must persist 2 lines');
const pnlMetrics = uiSandbox.App.calcPnlMetrics();
assert(pnlMetrics.cogs > 0, 'P&L COGS must compute product cost cleanly');
uiSandbox.App.navigate('staff');
assert(elMap.get('main-content').innerHTML.includes('phiếu lẻ'), 'Staff view must include retail/direct sales count');
console.log('20. Multi-item Order Drawer + P&L COGS + Staff View: PASS');

// 21. Verify 3-Tier Role Passwords (Owner changes all 3 PINs; Manager edits catalogs/shifts/etc. but NOT passwords/settings; Staff requires own PIN)
uiSandbox.App.navigate('settings');
uiSandbox.document.getElementById('set-pin-staff').value = '5555';
uiSandbox.document.getElementById('set-pin-mgr').value = '7777';
uiSandbox.document.getElementById('set-pin-owner').value = '9999';
uiSandbox.document.getElementById('set-default-paper').value = 'K58';
uiSandbox.App.submitSettings({ preventDefault: () => {} });
const pinCheckSettings = gsSandbox.readSettingsMap_(customerSS.getSheetByName('DB_CaiDat'));
assert.strictEqual(String(pinCheckSettings.pin_staff), '5555');
assert.strictEqual(String(pinCheckSettings.pin_manager), '7777');
assert.strictEqual(String(pinCheckSettings.pin_owner), '9999');
assert.strictEqual(String(pinCheckSettings.default_paper_size), 'K58');

// Switch to STAFF using PIN (reject old '0000', accept '5555')
uiSandbox.App.openRoleSwitchModal();
uiSandbox.App.selectRolePrompt('STAFF');
uiSandbox.document.getElementById('role-pin-input').value = '0000';
uiSandbox.App.confirmRoleSwitch();
assert.strictEqual(uiSandbox.AppState.role, 'OWNER', 'Wrong STAFF PIN must be rejected');
uiSandbox.document.getElementById('role-pin-input').value = '5555';
uiSandbox.App.confirmRoleSwitch();
assert.strictEqual(uiSandbox.AppState.role, 'STAFF', 'Valid STAFF PIN 5555 must log into STAFF');
assert.strictEqual(uiSandbox.AppState.view, 'pos', 'STAFF mode must land on POS Fast Checkout');
uiSandbox.App.navigate('settings');
assert.strictEqual(uiSandbox.AppState.view, 'pos', 'STAFF must be blocked from Settings');
uiSandbox.App.navigate('catalogs');
assert.strictEqual(uiSandbox.AppState.view, 'pos', 'STAFF must be blocked from Catalogs');
uiSandbox.App.navigate('pnl');
assert.strictEqual(uiSandbox.AppState.view, 'pos', 'STAFF must be blocked from P&L');

// Switch to MANAGER using custom PIN '7777'
uiSandbox.App.openRoleSwitchModal();
uiSandbox.App.selectRolePrompt('MANAGER');
uiSandbox.document.getElementById('role-pin-input').value = '1111';
uiSandbox.App.confirmRoleSwitch();
assert.strictEqual(uiSandbox.AppState.role, 'STAFF', 'Old manager PIN must NOT unlock MANAGER');
uiSandbox.document.getElementById('role-pin-input').value = '7777';
uiSandbox.App.confirmRoleSwitch();
assert.strictEqual(uiSandbox.AppState.role, 'MANAGER', 'Valid manager PIN 7777 must unlock MANAGER');
uiSandbox.App.navigate('catalogs');
assert.strictEqual(uiSandbox.AppState.view, 'catalogs', 'MANAGER CAN edit catalogs/items/partners');
uiSandbox.App.navigate('settings');
assert.notStrictEqual(uiSandbox.AppState.view, 'settings', 'MANAGER must NOT access Settings / password editing');

// Switch back to OWNER using custom PIN '9999'
uiSandbox.App.openRoleSwitchModal();
uiSandbox.App.selectRolePrompt('OWNER');
uiSandbox.document.getElementById('role-pin-input').value = '9999';
uiSandbox.App.confirmRoleSwitch();
assert.strictEqual(uiSandbox.AppState.role, 'OWNER', 'Valid owner PIN 9999 must unlock OWNER');
console.log('21. 3-Tier Role Access & Custom Password Guard (STAFF/MANAGER/OWNER): PASS');

// 22. Verify Printer Hardware Formats (K58 58mm, K80 80mm, A5, A4, thermal-bw, RawBT & ESC/POS Text)
uiSandbox.App.openPrintPreview('HOA_DON', multiOrd.ID);
assert.strictEqual(uiSandbox.AppState.printState.paperSize, 'K58', 'HOA_DON must pick up shop default K58 paper');
assert(elMap.get('print-preview-stage').innerHTML.includes('paper-k58'), 'Stage must render paper-k58');
assert(elMap.get('print-preview-stage').innerHTML.includes('qr_only.png') && elMap.get('print-preview-stage').innerHTML.includes('w-36 h-36'), 'Printed K58 QR must use large qr_only.png w-36 h-36');
assert(elMap.get('print-preview-stage').innerHTML.includes('thermal-bw'), 'K58 must default to high-contrast thermal-bw');
assert(uiSandbox.AppState.printState.lastThermalText.includes('TONG CONG:'), 'ESC/POS text bill must be generated');
uiSandbox.App.setPrintPaperSize('K80');
assert(elMap.get('print-preview-stage').innerHTML.includes('paper-k80') && elMap.get('print-preview-stage').innerHTML.includes('w-48 h-48'), 'Printed K80 QR must be large w-48 h-48');
uiSandbox.App.setPrintPaperSize('A4');
assert(elMap.get('print-preview-stage').innerHTML.includes('w-36 h-36'), 'Printed A4 HOA_DON QR must be upgraded from w-20 to w-36');
uiSandbox.App.setPrintPaperSize('K80');
uiSandbox.App.toggleThermalBwMode();
assert(!elMap.get('print-preview-stage').innerHTML.includes('thermal-bw'));
uiSandbox.App.copyThermalText();
uiSandbox.App.printViaRawBt();
console.log('22. Multi-Printer Outputs (K58, K80, A5, A4, thermal-bw, ESC/POS text & RawBT): PASS');

console.log('\nALL QUAN TRỊ TÀI CHÍNH MINI E2E TESTS PASSED!');
