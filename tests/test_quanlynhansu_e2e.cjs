/**
 * E2E Node VM Verification for QuanLyNhanSu (V2.5 Blueprint Checklist)
 * - Code.gs syntax + ?ssId= routing + ensureMissingSchema_ + showAppModal + resetThreeTierPinsPrompt
 * - Index.html HtmlTemplate Compiler Guard (zero '<?' in <script>, valid <?= ... ?> tags)
 * - All 12 routes render non-empty HTML with zero runtime errors
 * - 3-tier Role switching (OWNER / MANAGER / STAFF)
 * - Cross-Link Data Cascades (Leave Approval -> Attendance & Payroll, Contract -> Employee & Payroll)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const codeGs = fs.readFileSync(path.join(root, 'PROJECTS_WEBAPPS/QuanLyNhanSu/QuanLyNhanSu_Code.gs'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'PROJECTS_WEBAPPS/QuanLyNhanSu/QuanLyNhanSu_Index.html'), 'utf8');

// 1. Emoji & Hotline Guard
assert(!indexHtml.includes('0901234567'), 'Found deprecated hotline 0901234567');
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{2712}\u{2714}-\u{27BF}]/u;
assert(!emojiRe.test(codeGs), 'Emoji found in Code.gs');
assert(!emojiRe.test(indexHtml), 'Emoji found in Index.html');

// 2. Code.gs Syntax & V2.5 Symbols Check
new vm.Script(codeGs, { filename: 'QuanLyNhanSu_Code.gs' });
['showAppModal', 'showDrawer', 'openFullscreenLink', 'resetThreeTierPinsPrompt', 'getTargetSpreadsheet_', 'ensureMissingSchema_', 'connectSheetByInput', 'saveLeaveOT', 'saveContract', 'saveCatalogs'].forEach(fn => {
  assert(codeGs.includes('function ' + fn), 'Missing backend function: ' + fn);
});

// 3. GAS HtmlTemplate Compiler Guard
const scriptBlocks = [];
const scriptRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
let m;
while ((m = scriptRe.exec(indexHtml)) !== null) {
  assert(!m[1].includes('<?'), 'Literal <? found inside <script> block');
  scriptBlocks.push(m[1]);
}
const tagRe = /<\?=?\s*([\s\S]*?)\s*\?>/g;
let tm, tagCount = 0;
while ((tm = tagRe.exec(indexHtml)) !== null) {
  tagCount++;
  new Function('ssId', 'mode', 'return (' + tm[1] + ');');
}
assert(tagCount > 0, 'Expected GAS template tags in HTML');

// 4. Node VM Runtime & 12-Route Dry-Run
const elMap = {};
function makeEl(id) {
  return {
    id: id || '', innerHTML: '', textContent: '', value: '', style: { setProperty() {} }, dataset: {}, className: '', outerHTML: '<table></table>',
    classList: { _set: new Set(), add(...c) { c.forEach(x => this._set.add(x)); }, remove(...c) { c.forEach(x => this._set.delete(x)); }, toggle() {}, contains(c) { return this._set.has(c); } },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {}, focus() {}, select() {}, setAttribute() {}, getAttribute() { return ''; },
    getContext() { return {}; }, querySelector() { return makeEl('q'); }, querySelectorAll() { return []; }, closest() { return null; }
  };
}
const sandbox = {
  console, setTimeout: () => 1, clearTimeout: () => {}, requestAnimationFrame: (fn) => fn(),
  Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp, Error, Promise, Intl, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
  lucide: { createIcons: () => {} }, Chart: function() { return { destroy: () => {} }; },
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } },
  navigator: { clipboard: { writeText: () => Promise.resolve() } },
  document: {
    readyState: 'complete',
    getElementById(id) { if (!elMap[id]) elMap[id] = makeEl(id); return elMap[id]; },
    querySelector() { return makeEl('qs'); },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl(tag); },
    addEventListener() {},
    body: makeEl('body'),
    documentElement: makeEl('html')
  },
  window: null
};
sandbox.window = sandbox;
vm.createContext(sandbox);
scriptBlocks.forEach((s, i) => vm.runInContext(s, sandbox, { filename: 'Index_' + i + '.js' }));

const routes = ['dashboard', 'leaves', 'attendance', 'kpi', 'payroll', 'employees', 'contracts', 'bhxh', 'reports', 'catalogs', 'settings', 'guide'];
routes.forEach(r => {
  elMap['main-content'].innerHTML = '';
  sandbox.App.navigate(r);
  assert(elMap['main-content'].innerHTML.length >= 200, 'Route rendered empty/short: ' + r);
});

// 5. Role Switching & PIN Check
sandbox.App.unlockRole('STAFF', '1111', false);
assert.strictEqual(sandbox.AppState.role, 'STAFF');
sandbox.App.unlockRole('OWNER', '8888', false);
assert.strictEqual(sandbox.AppState.role, 'OWNER');

// 6. Cross-Link Cascade Checks
const d = sandbox.AppState.data;
const attBefore = d.attendance.find(a => a.empId === 'NHAN-100009' && a.kyLuong === 'T12/2026').gioOT;
const payBefore = d.payroll.find(p => p.empId === 'NHAN-100009' && p.kyLuong === 'T12/2026').thucLinh;
sandbox.ModuleLeaves.setStatus('DNOT-600002', 'Đã duyệt');
assert.strictEqual(d.attendance.find(a => a.empId === 'NHAN-100009' && a.kyLuong === 'T12/2026').gioOT, attBefore + 4);
assert(d.payroll.find(p => p.empId === 'NHAN-100009' && p.kyLuong === 'T12/2026').thucLinh > payBefore);

sandbox.App.cascadeContractToEmployeeAndPayroll({ maNV: 'NHAN-100006', loaiHopDong: 'Phụ lục tăng lương', mucLuongMoi: 22000000, phuCapMoi: 2000000 });
assert.strictEqual(d.employees.find(e => e.id === 'NHAN-100006').luongCoBan, 22000000);
assert.strictEqual(d.payroll.find(p => p.empId === 'NHAN-100006' && p.kyLuong === 'T12/2026').luongCoBan, 22000000);

console.log('TEST_QUANLYNHANSU_E2E_PASSED', { routes: routes.length, tagCount });
