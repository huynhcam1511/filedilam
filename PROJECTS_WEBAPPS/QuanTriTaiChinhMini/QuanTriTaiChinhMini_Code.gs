/**
 * QUẢN TRỊ TÀI CHÍNH MINI — KẾ TOÁN, DÒNG TIỀN, BÁN HÀNG & KHO VẬN
 * Thương hiệu: FILE ĐI LÀM
 * Mô hình: Hybrid (Google Sheets View-Only + Drawer Sidebar + Web App Fullscreen)
 * Phiên bản: v2.2.0 (POS 0s, Tạm Thu QR, Phân Quyền 3 Cấp & Khóa PIN, Đa Khổ Máy In)
 */

var APP_VERSION = 'v2.2.0';
var APP_TITLE = 'QUẢN TRỊ TÀI CHÍNH MINI — WEB APP v2.2.0 — FILE ĐI LÀM';
var WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzTIIDageD2Jf9ISC3s-lh1P67KmiTj7gvEUFd1GGuD6TRw9dWEeoQIky9IqcqrQOBwwA/exec';
var DEFAULT_HOTLINE = '0938134576';

function getEffectiveWebAppUrl(ssId) {
  var base = WEB_APP_URL;
  var cleanId = String(ssId || '').trim();
  if (!cleanId) return base;
  return base + (base.indexOf('?') === -1 ? '?' : '&') + 'ssId=' + encodeURIComponent(cleanId);
}

function getTargetSpreadsheet_(ssId) {
  var cleanId = String(ssId || '').trim();
  if (cleanId) {
    if (!/^[a-zA-Z0-9_-]{20,}$/.test(cleanId)) {
      throw new Error('Mã Google Sheet (ssId) không hợp lệ.');
    }
    return SpreadsheetApp.openById(cleanId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('Không xác định được Google Sheet đang mở. Vui lòng mở ứng dụng từ file Google Sheets của bạn.');
  }
  return active;
}

function isPermissionAccessError_(err) {
  var msg = String(err && err.message ? err.message : (err || '')).toLowerCase();
  return msg.indexOf('permission') !== -1 ||
    msg.indexOf('quyền truy cập') !== -1 ||
    msg.indexOf('do not have access') !== -1 ||
    msg.indexOf('authorization') !== -1 ||
    msg.indexOf('view-only') !== -1 ||
    msg.indexOf('chỉ xem') !== -1;
}

function syncHdsdLauncherLink_(ss) {
  if (!ss) return;
  try {
    var hdsd = ss.getSheetByName('HDSD');
    if (!hdsd) return;
    var ssId = ss.getId();
    if (!ssId) return;
    var targetUrl = getEffectiveWebAppUrl(ssId);
    var cell = hdsd.getRange('B2');
    var curFormula = String(cell.getFormula() || '');
    if (curFormula.indexOf(targetUrl) === -1) {
      cell.setFormula('=HYPERLINK("' + targetUrl + '", "MỞ ỨNG DỤNG WEB APP ' + APP_VERSION + ' (BẤM VÀO ĐÂY)")');
    }
  } catch (e) {}
}

function onOpen() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var currentName = ss.getName();
    if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
      ss.rename(APP_TITLE);
    }
  } catch (e) {}

  syncHdsdLauncherLink_(ss);

  SpreadsheetApp.getUi()
    .createMenu('File Đi Làm')
    .addItem('Mở Ứng Dụng Trong Google Sheets (Khuyên Dùng)', 'showAppModal')
    .addItem('Mở Drawer Nhập Liệu Nhanh', 'showDrawer')
    .addItem('Mở Web App Tab Mới (Toàn Màn Hình)', 'openFullscreenLink')
    .addSeparator()
    .addItem('Xem / Đặt Lại Mật Khẩu 3 Cấp (Chủ Tiệm)', 'resetThreeTierPinsPrompt')
    .addItem('Khóa & Ẩn Database (Bảo vệ dữ liệu)', 'lockAndHideDatabaseSheets')
    .addItem('Khởi Tạo / Làm Mới Dữ Liệu Mẫu', 'setupDatabaseSheets')
    .addToUi();
}

function resetThreeTierPinsPrompt() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ui = SpreadsheetApp.getUi();
  var sh = ss.getSheetByName('DB_CaiDat');
  if (!sh) {
    ui.alert('Chưa tìm thấy sheet DB_CaiDat. Hãy mở Web App ít nhất 1 lần hoặc chạy Khởi tạo dữ liệu.');
    return;
  }
  var vals = sh.getDataRange().getValues();
  var map = {};
  for (var i = 1; i < vals.length; i++) {
    var k = String(vals[i][0] || '').trim();
    if (k) map[k] = String(vals[i][1] !== undefined && vals[i][1] !== null ? vals[i][1] : '');
  }
  var pOwner = map.pin_owner || '1234';
  var pMgr = map.pin_manager || '1111';
  var pStaff = map.pin_staff || '0000';
  var res = ui.alert(
    'Khôi Phục Mật Khẩu 3 Cấp (Chỉ Chủ Sheet Mới Mở Được)',
    'Mật khẩu hiện tại của quán:\n' +
    '• Chủ cửa hàng: ' + pOwner + '\n' +
    '• Quản lý / Trưởng ca: ' + pMgr + '\n' +
    '• Nhân viên thu ngân: ' + pStaff + '\n\n' +
    'Bấm YES nếu bạn muốn đặt lại về mặc định (1234 / 1111 / 0000) và tạm tắt khóa màn hình mở link; hoặc bấm NO để giữ nguyên.',
    ui.ButtonSet.YES_NO
  );
  if (res === ui.Button.YES) {
    var updates = { pin_owner: '1234', pin_manager: '1111', pin_staff: '0000', require_pin_on_open: 'false' };
    var keys = Object.keys(updates);
    for (var ki = 0; ki < keys.length; ki++) {
      var uk = keys[ki];
      var found = false;
      for (var ri = 1; ri < vals.length; ri++) {
        if (String(vals[ri][0] || '').trim() === uk) {
          sh.getRange(ri + 1, 2).setValue(updates[uk]);
          found = true;
          break;
        }
      }
      if (!found) sh.appendRow([uk, updates[uk]]);
    }
    ui.alert('Đã đặt lại mật khẩu 3 cấp về 1234 / 1111 / 0000 và tắt khóa mở link. Hãy tải lại Web App để áp dụng.');
  }
}

function doGet(e) {
  var ssId = (e && e.parameter && e.parameter.ssId) ? String(e.parameter.ssId).trim() : '';
  var roleParam = (e && e.parameter && e.parameter.role) ? String(e.parameter.role).trim().toUpperCase() : '';
  var template = HtmlService.createTemplateFromFile('QuanTriTaiChinhMini_Index');
  template.mode = (e && e.parameter && e.parameter.mode) ? e.parameter.mode : 'fullscreen';
  template.ssId = ssId;
  template.role = (roleParam === 'STAFF' || roleParam === 'MANAGER' || roleParam === 'OWNER') ? roleParam : '';
  template.webAppUrl = getEffectiveWebAppUrl(ssId);
  return template.evaluate()
    .setTitle(APP_TITLE)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
}

function showAppModal() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ssId = ss ? ss.getId() : '';
  var template = HtmlService.createTemplateFromFile('QuanTriTaiChinhMini_Index');
  template.mode = 'fullscreen';
  template.ssId = ssId;
  template.role = '';
  template.webAppUrl = getEffectiveWebAppUrl(ssId);
  var html = template.evaluate()
    .setWidth(1400)
    .setHeight(860);
  SpreadsheetApp.getUi().showModalDialog(html, 'Quản Trị Tài Chính Mini ' + APP_VERSION + ' — FILE ĐI LÀM');
}

function showDrawer() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ssId = ss ? ss.getId() : '';
  var template = HtmlService.createTemplateFromFile('QuanTriTaiChinhMini_Index');
  template.mode = 'drawer';
  template.ssId = ssId;
  template.role = '';
  template.webAppUrl = getEffectiveWebAppUrl(ssId);
  var html = template.evaluate()
    .setTitle('Quản Trị Tài Chính Mini ' + APP_VERSION)
    .setWidth(360);
  SpreadsheetApp.getUi().showSidebar(html);
}

function openFullscreenLink() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ssId = ss ? ss.getId() : '';
  syncHdsdLauncherLink_(ss);
  var url = getEffectiveWebAppUrl(ssId);
  var htmlContent =
    '<div style="font-family:Inter,Arial,sans-serif;padding:20px;text-align:center;color:#0f172a;">' +
    '<h3 style="margin:0 0 10px 0;font-size:16px;font-weight:700;color:#059669;">MỞ ỨNG DỤNG WEB APP TOÀN MÀN HÌNH</h3>' +
    '<p style="margin:0 0 18px 0;font-size:13px;color:#475569;line-height:1.5;">Link đã được tự động gắn với file Google Sheets hiện tại của bạn. Nhấn nút bên dưới để mở trên tab mới.</p>' +
    '<a href="' + url + '" target="_blank" rel="noopener noreferrer" onclick="setTimeout(function(){google.script.host.close();},300);" ' +
    'style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">Mở Web App Ngay</a>' +
    '</div>';
  var html = HtmlService.createHtmlOutput(htmlContent).setWidth(440).setHeight(200);
  SpreadsheetApp.getUi().showModalDialog(html, 'File Đi Làm — Web App');
}

/**
 * Khóa và ẩn toàn bộ tab DB_, giữ nguyên trạng thái hiển thị tab HDSD & View-Only
 */
function lockAndHideDatabaseSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  sheets.forEach(function(sh) {
    var name = sh.getName();
    if (name.indexOf('DB_') === 0) {
      sh.hideSheet();
      protectViewOnly_(sh, 'Khóa bảo vệ Database FILE ĐI LÀM');
    } else if (name === 'HDSD') {
      sh.showSheet();
      ss.setActiveSheet(sh);
    }
  });
  return { success: true, message: 'Đã khóa và ẩn toàn bộ các tab Database.' };
}

/* ==========================================================================
 * HELPERS: LOCK, DATE (en_US + dd/mm/yyyy), ID, LINKAGE
 * ========================================================================== */

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function pad2_(n) {
  return n < 10 ? '0' + n : String(n);
}

function toFiniteNumber_(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'boolean') return NaN;
  if (typeof val === 'string' && val.trim() === '') return fallback;
  var num = Number(val);
  return (!isNaN(num) && isFinite(num)) ? num : NaN;
}

function parseVNDate_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return new Date(val.getFullYear(), val.getMonth(), val.getDate());
  }
  if (typeof val === 'number' && !isNaN(val) && val > 20000) {
    var utcMs = Math.round((val - 25569) * 86400 * 1000);
    var dSerial = new Date(utcMs);
    return new Date(dSerial.getUTCFullYear(), dSerial.getUTCMonth(), dSerial.getUTCDate());
  }
  var s = String(val || '').trim();
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  var now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatVNDate_(val) {
  if (val === null || val === undefined || val === '') return '';
  var d = (val instanceof Date && !isNaN(val.getTime())) ? val : parseVNDate_(val);
  return pad2_(d.getDate()) + '/' + pad2_(d.getMonth() + 1) + '/' + d.getFullYear();
}

function todayMidnight_() {
  var now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function computeInvoiceStatus_(total, paid, hanTTDate) {
  var rem = Math.max(0, Number(total || 0) - Number(paid || 0));
  if (rem === 0) return 'Đã thanh toán';
  var due = parseVNDate_(hanTTDate);
  if (due.getTime() < todayMidnight_().getTime()) return 'Quá hạn';
  return 'Chờ thanh toán';
}

function genId_(prefix, existingSet) {
  for (var attempt = 0; attempt < 25; attempt++) {
    var num = Math.floor(100000 + Math.random() * 900000);
    var candidate = prefix + '-' + num;
    if (!existingSet || !existingSet[candidate]) return candidate;
  }
  return prefix + '-' + String(Date.now()).slice(-6);
}

function findRowById_(sh, id) {
  if (!sh || !id || sh.getLastRow() < 2) return -1;
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) return i + 1;
  }
  return -1;
}

function getExistingIdSet_(sh) {
  var set = {};
  if (!sh || sh.getLastRow() < 2) return set;
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (values[i][0]) set[String(values[i][0])] = true;
  }
  return set;
}

function resolvePartner_(ss, doiTacId, tenDoiTac) {
  var sh = ss.getSheetByName('DB_DoiTac');
  var targetId = String(doiTacId || '').trim();
  var rawName = String(tenDoiTac || '').trim();
  var targetNameLower = rawName.toLowerCase();
  if (!sh || sh.getLastRow() < 2) {
    return { id: targetId, ten: rawName, hanMucNo: 0 };
  }
  var values = sh.getDataRange().getValues();
  if (targetId) {
    for (var i = 1; i < values.length; i++) {
      var rowId = String(values[i][0] || '').trim();
      var rowName = String(values[i][2] || '').trim();
      if (rowId === targetId) {
        if (!rawName || rowName.toLowerCase() === targetNameLower) {
          return { id: rowId, ten: rowName, hanMucNo: Number(values[i][4] || 0) };
        }
        break;
      }
    }
  }
  if (targetNameLower) {
    for (var j = 1; j < values.length; j++) {
      var rId = String(values[j][0] || '').trim();
      var rName = String(values[j][2] || '').trim();
      if (rName.toLowerCase() === targetNameLower) {
        return { id: rId, ten: rName, hanMucNo: Number(values[j][4] || 0) };
      }
    }
    return { id: '', ten: rawName, hanMucNo: 0 };
  }
  return { id: targetId, ten: rawName, hanMucNo: 0 };
}

function extractInvoiceIdFromGhiChu_(ghiChu) {
  var s = String(ghiChu || '');
  var m = s.match(/\[(HDKH-\d{6}|HDNC-\d{6})\]/);
  return m ? m[1] : '';
}

function findInvoiceIdByLegacyNote_(ss, ghiChu, loaiTx) {
  var directId = extractInvoiceIdFromGhiChu_(ghiChu);
  if (directId) return directId;
  var s = String(ghiChu || '');
  var prefix = 'Thanh toán hóa đơn ';
  if (s.indexOf(prefix) !== 0) return '';
  var soHD = s.substring(prefix.length).split(' — ')[0].trim();
  if (!soHD) return '';
  var shName = loaiTx === 'THU' ? 'DB_HoaDonKH' : 'DB_HoaDonNCC';
  var sh = ss.getSheetByName(shName);
  if (!sh || sh.getLastRow() < 2) return '';
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][1]).trim() === soHD) return String(values[i][0]);
  }
  return '';
}

function getInvoiceSnapshot_(ss, invoiceId) {
  if (!invoiceId) return null;
  var isKH = String(invoiceId).indexOf('HDKH-') === 0;
  var isNCC = String(invoiceId).indexOf('HDNC-') === 0;
  if (!isKH && !isNCC) return null;
  var sh = ss.getSheetByName(isKH ? 'DB_HoaDonKH' : 'DB_HoaDonNCC');
  if (!sh || sh.getLastRow() < 2) return null;
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(invoiceId)) {
      var totalCol = isKH ? 8 : 10;
      var paidCol = 11;
      var total = Number(values[i][totalCol] || 0);
      var paid = Number(values[i][paidCol] || 0);
      return {
        id: String(invoiceId),
        isKH: isKH,
        rowIdx: i + 1,
        total: total,
        paid: paid,
        rem: Math.max(0, total - paid)
      };
    }
  }
  return null;
}

function adjustInvoicePaidByDelta_(ss, invoiceId, deltaAmount) {
  if (!invoiceId || !deltaAmount) return;
  var isKH = invoiceId.indexOf('HDKH-') === 0;
  var sh = ss.getSheetByName(isKH ? 'DB_HoaDonKH' : 'DB_HoaDonNCC');
  if (!sh || sh.getLastRow() < 2) return;
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(invoiceId)) {
      var totalCol = isKH ? 8 : 10;
      var paidCol = 11;
      var remCol = 12;
      var dueCol = isKH ? 10 : 13;
      var statusCol = isKH ? 13 : 14;
      var total = Number(values[i][totalCol] || 0);
      var currentPaid = Number(values[i][paidCol] || 0);
      var newPaid = Math.min(total, Math.max(0, currentPaid + Number(deltaAmount || 0)));
      var newRem = Math.max(0, total - newPaid);
      var newStatus = computeInvoiceStatus_(total, newPaid, values[i][dueCol]);
      sh.getRange(i + 1, paidCol + 1, 1, 2).setValues([[newPaid, newRem]]);
      sh.getRange(i + 1, statusCol + 1).setValue(newStatus);
      break;
    }
  }
}

function refreshOverdueStatuses_(ss) {
  var targets = [
    { name: 'DB_HoaDonKH', totalCol: 8, paidCol: 11, dueCol: 10, statusCol: 13 },
    { name: 'DB_HoaDonNCC', totalCol: 10, paidCol: 11, dueCol: 13, statusCol: 14 }
  ];
  targets.forEach(function(cfg) {
    var sh = ss.getSheetByName(cfg.name);
    if (!sh || sh.getLastRow() < 2) return;
    var values = sh.getDataRange().getValues();
    var outCol = [];
    var changed = false;
    for (var i = 1; i < values.length; i++) {
      var cur = String(values[i][cfg.statusCol] || '');
      if (!values[i][0]) {
        outCol.push([cur]);
        continue;
      }
      var total = Number(values[i][cfg.totalCol] || 0);
      var paid = Number(values[i][cfg.paidCol] || 0);
      var expectedStatus = computeInvoiceStatus_(total, paid, values[i][cfg.dueCol]);
      if (cur !== expectedStatus) changed = true;
      outCol.push([expectedStatus]);
    }
    if (changed && outCol.length > 0) {
      sh.getRange(2, cfg.statusCol + 1, outCol.length, 1).setValues(outCol);
    }
  });
}

function computePhieuKhoStatsByMaSP_(ss) {
  var stats = {};
  var pkSh = ss.getSheetByName('DB_PhieuKho');
  var pkValues = (pkSh && pkSh.getLastRow() >= 2) ? pkSh.getDataRange().getValues() : [];
  for (var k = 1; k < pkValues.length; k++) {
    var loaiPhieu = String(pkValues[k][3] || '');
    var rawJson = String(pkValues[k][7] || '');
    if (!rawJson) continue;
    try {
      var lines = JSON.parse(rawJson);
      if (Array.isArray(lines)) {
        for (var l = 0; l < lines.length; l++) {
          var line = lines[l] || {};
          var code = String(line.MaSP || '').trim();
          if (!code) continue;
          if (!stats[code]) stats[code] = { nhap: 0, xuat: 0, adj: 0 };
          var q = Number(line.SoLuong || 0);
          if (loaiPhieu === 'NHAP') stats[code].nhap += q;
          else if (loaiPhieu === 'XUAT') stats[code].xuat += q;
          else if (loaiPhieu === 'DIEU_CHINH') {
            var delta = (line.ChenhLech !== undefined) ? Number(line.ChenhLech || 0) : q;
            stats[code].adj += delta;
          }
        }
      }
    } catch (e) {}
  }
  return stats;
}

function syncBaoCaoXntPhieuKho_(ss, pkStatsByMaSP) {
  var xntSh = ss.getSheetByName('BAOCAO_XNT');
  if (!xntSh) return;
  var stats = pkStatsByMaSP || computePhieuKhoStatsByMaSP_(ss);
  xntSh.getRange(2, 11, 1, 4).setValues([['MaSP_PK', 'PK_Nhap', 'PK_Xuat', 'PK_DieuChinh']]);
  var maxRows = 198;
  var keys = Object.keys(stats);
  var matrix = [];
  for (var i = 0; i < maxRows; i++) {
    if (i < keys.length) {
      var code = keys[i];
      var s = stats[code];
      matrix.push([code, s.nhap || 0, s.xuat || 0, s.adj || 0]);
    } else {
      matrix.push(['', '', '', '']);
    }
  }
  xntSh.getRange(3, 11, maxRows, 4).setValues(matrix);
  try {
    if (typeof xntSh.hideColumns === 'function') xntSh.hideColumns(11, 4);
  } catch (e) {}
}

function refreshProductStockStatuses_(ss) {
  var spSh = ss.getSheetByName('DB_SanPham');
  if (!spSh || spSh.getLastRow() < 2) return;
  var txSh = ss.getSheetByName('DB_GiaoDich');
  var txValues = (txSh && txSh.getLastRow() >= 2) ? txSh.getDataRange().getValues() : [];
  var spValues = spSh.getDataRange().getValues();

  var netMovByMaSP = {};
  for (var j = 1; j < txValues.length; j++) {
    var spCode = String(txValues[j][8] || '').trim();
    if (!spCode) continue;
    var qty = Number(txValues[j][9] || 0);
    var loai = String(txValues[j][4] || '');
    if (loai === 'CHI') netMovByMaSP[spCode] = (netMovByMaSP[spCode] || 0) + qty;
    else if (loai === 'THU') netMovByMaSP[spCode] = (netMovByMaSP[spCode] || 0) - qty;
  }

  var pkStatsByMaSP = computePhieuKhoStatsByMaSP_(ss);
  var pkCodes = Object.keys(pkStatsByMaSP);
  for (var k = 0; k < pkCodes.length; k++) {
    var code = pkCodes[k];
    var st = pkStatsByMaSP[code];
    netMovByMaSP[code] = (netMovByMaSP[code] || 0) + (st.nhap || 0) - (st.xuat || 0) + (st.adj || 0);
  }

  var outStatuses = [];
  var changed = false;
  for (var i = 1; i < spValues.length; i++) {
    var curSt = String(spValues[i][8] || '');
    if (!spValues[i][0]) {
      outStatuses.push([curSt]);
      continue;
    }
    var maSP = String(spValues[i][1] || '').trim();
    var tonDau = Number(spValues[i][4] || 0);
    var canhBao = toFiniteNumber_(spValues[i][7], 5);
    if (isNaN(canhBao)) canhBao = 5;
    var tonCuoi = tonDau + (netMovByMaSP[maSP] || 0);
    var newStatus = tonCuoi <= canhBao ? 'Tồn ít' : 'Còn tồn';
    if (curSt !== newStatus) changed = true;
    outStatuses.push([newStatus]);
  }
  if (changed && outStatuses.length > 0) {
    spSh.getRange(2, 9, outStatuses.length, 1).setValues(outStatuses);
  }
  syncBaoCaoXntPhieuKho_(ss, pkStatsByMaSP);
}

/* ==========================================================================
 * SCHEMA DEFINITIONS & SETUP (17 DB_ TABS + 5 VISIBLE TABS)
 * ========================================================================== */

function getDbConfigs_(useSampleRows) {
  var txRows = useSampleRows ? getSampleTransactions_().map(function(r) {
    var c = r.slice(); c[1] = parseVNDate_(c[1]); return c;
  }) : [];
  var trfRows = useSampleRows ? getSampleFundTransfers_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); return c;
  }) : [];
  var ordRows = useSampleRows ? getSampleOrders_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); return c;
  }) : [];
  var khInvRows = useSampleRows ? getSampleCustomerInvoices_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); c[10] = parseVNDate_(c[10]); return c;
  }) : [];
  var nccInvRows = useSampleRows ? getSampleSupplierInvoices_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); c[13] = parseVNDate_(c[13]); return c;
  }) : [];
  var stkRows = useSampleRows ? getSampleStockSlips_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); return c;
  }) : [];
  var recRows = useSampleRows ? getSampleRecurringPayroll_().map(function(r) {
    var c = r.slice(); c[6] = parseVNDate_(c[6]); if (c[9]) c[9] = parseVNDate_(c[9]); return c;
  }) : [];
  var discRows = useSampleRows ? getSampleDiscounts_().map(function(r) {
    var c = r.slice(); c[7] = parseVNDate_(c[7]); c[8] = parseVNDate_(c[8]); return c;
  }) : [];
  var provRows = useSampleRows ? getSampleProvisionalReceipts_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); if (c[13]) c[13] = parseVNDate_(c[13]); return c;
  }) : [];
  var shiftRows = useSampleRows ? getSampleWorkShifts_().map(function(r) {
    var c = r.slice(); c[2] = parseVNDate_(c[2]); if (c[8]) c[8] = parseVNDate_(c[8]); return c;
  }) : [];

  return [
    {
      name: 'DB_GiaoDich',
      headers: ['ID', 'Ngay', 'Nam', 'Thang', 'Loai', 'HangMuc', 'DoiTacID', 'TenDoiTac', 'SanPhamID', 'SoLuong', 'DonGia', 'SoTien', 'TrangThai', 'GhiChu', 'QuyID', 'PhuongThucTT', 'KenhBan', 'KhoID', 'NhanVienID', 'DonHangID'],
      rows: txRows,
      dateCols: [2],
      numCols: [10, 11, 12]
    },
    {
      name: 'DB_ChuyenQuy',
      headers: ['ID', 'MaPhieu', 'Ngay', 'TuQuyID', 'DenQuyID', 'SoTien', 'PhiChuyen', 'NhanVienID', 'TrangThai', 'GhiChu'],
      rows: trfRows,
      dateCols: [3],
      numCols: [6, 7]
    },
    {
      name: 'DB_DonHang',
      headers: ['ID', 'SoDH', 'Ngay', 'LoaiDH', 'DoiTacID', 'TenDoiTac', 'KenhBan', 'KhoID', 'NhanVienID', 'ChiTietJSON', 'TamTinh', 'ChietKhauID', 'GiamGia', 'TongThanhToan', 'DaThanhToan', 'PhuongThucTT', 'QuyID', 'TrangThai', 'HoaDonID', 'PhieuKhoID', 'GhiChu'],
      rows: ordRows,
      dateCols: [3],
      numCols: [11, 13, 14, 15]
    },
    {
      name: 'DB_HoaDonKH',
      headers: ['ID', 'SoHD', 'NgayXuat', 'Nam', 'Thang', 'PhanLoai', 'KhachHangID', 'TenKhachHang', 'SoTienDuKien', 'HanNgay', 'HanThanhToan', 'DaThu', 'ConLai', 'TinhTrang', 'GhiChu', 'DonHangID', 'NhanVienID', 'QuyID'],
      rows: khInvRows,
      dateCols: [3, 11],
      numCols: [9, 12, 13]
    },
    {
      name: 'DB_HoaDonNCC',
      headers: ['ID', 'SoHD', 'NgayXuat', 'Nam', 'Thang', 'PhanLoai', 'NccID', 'TenNCC', 'HanMucNo', 'HanNgay', 'SoTienPhaiTra', 'DaTra', 'ConLai', 'HanThanhToan', 'TinhTrang', 'GhiChu', 'DonHangID', 'NhanVienID', 'QuyID'],
      rows: nccInvRows,
      dateCols: [3, 14],
      numCols: [9, 11, 12, 13]
    },
    {
      name: 'DB_SanPham',
      headers: ['ID', 'MaSP', 'TenSP', 'DVT', 'TonDau', 'GiaVon', 'GiaBan', 'CanhBaoTon', 'TrangThai', 'NhomSP', 'KhoMacDinh'],
      rows: useSampleRows ? getSampleProducts_() : [],
      dateCols: [],
      numCols: [5, 6, 7, 8]
    },
    {
      name: 'DB_PhieuKho',
      headers: ['ID', 'SoPhieu', 'Ngay', 'LoaiPhieu', 'KhoID', 'DoiTacID', 'NhanVienID', 'ChiTietJSON', 'TongGiaTri', 'TrangThai', 'GhiChu'],
      rows: stkRows,
      dateCols: [3],
      numCols: [9]
    },
    {
      name: 'DB_ChiPhiDinhKy',
      headers: ['ID', 'TenChiPhi', 'LoaiChiPhi', 'HangMuc', 'SoTien', 'ChuKy', 'NgayDenHan', 'QuyID', 'NhanVienID', 'LanGhiCuoi', 'TrangThai', 'GhiChu'],
      rows: recRows,
      dateCols: [7, 10],
      numCols: [5]
    },
    {
      name: 'DB_ChietKhau',
      headers: ['ID', 'MaCK', 'TenChuongTrinh', 'LoaiApDung', 'GiaTriLoai', 'GiaTri', 'DonToiThieu', 'NgayBatDau', 'NgayKetThuc', 'TrangThai', 'GhiChu'],
      rows: discRows,
      dateCols: [8, 9],
      numCols: [6, 7]
    },
    {
      name: 'DB_DoiTac',
      headers: ['ID', 'Loai', 'Ten', 'SDT', 'HanMucNo', 'GhiChu', 'Email', 'DiaChi', 'MST', 'NhomDT'],
      rows: useSampleRows ? getSamplePartners_() : [],
      dateCols: [],
      numCols: [5]
    },
    {
      name: 'DB_DanhMuc',
      headers: ['ID', 'Loai', 'TenHangMuc', 'GhiChu', 'MaCode'],
      rows: useSampleRows ? getSampleCategories_() : [],
      dateCols: [],
      numCols: []
    },
    {
      name: 'DB_QuyTaiKhoan',
      headers: ['ID', 'MaQuy', 'TenQuy', 'LoaiQuy', 'SoTaiKhoan', 'TenNganHang', 'ChuTaiKhoan', 'SoDuDau', 'TrangThai', 'GhiChu'],
      rows: useSampleRows ? getSampleFunds_() : [],
      dateCols: [],
      numCols: [8]
    },
    {
      name: 'DB_KhoHang',
      headers: ['ID', 'MaKho', 'TenKho', 'DiaChi', 'NguoiPhuTrach', 'TrangThai', 'GhiChu'],
      rows: useSampleRows ? getSampleWarehouses_() : [],
      dateCols: [],
      numCols: []
    },
    {
      name: 'DB_NhanVien',
      headers: ['ID', 'MaNV', 'HoTen', 'SDT', 'VaiTro', 'BoPhan', 'LuongCoBan', 'TyLeHoaHong', 'TrangThai', 'GhiChu'],
      rows: useSampleRows ? getSampleStaff_() : [],
      dateCols: [],
      numCols: [7, 8]
    },
    {
      name: 'DB_TinNhanMau',
      headers: ['ID', 'MaMau', 'TenMau', 'NhomMau', 'NoiDung', 'TrangThai'],
      rows: useSampleRows ? getSampleMessageTemplates_() : [],
      dateCols: [],
      numCols: []
    },
    {
      name: 'DB_BieuMauIn',
      headers: ['ID', 'LoaiChungTu', 'TieuDe', 'TieuDePhu', 'KhoGiayMacDinh', 'HienThiLogo', 'HienThiQR', 'ChuKyBenA', 'ChuKyBenB', 'ChanTrang', 'GhiChu'],
      rows: useSampleRows ? getSamplePrintTemplates_() : [],
      dateCols: [],
      numCols: []
    },
    {
      name: 'DB_PhieuTamThu',
      headers: ['ID', 'MaPhieu', 'Ngay', 'DoiTacID', 'TenDoiTac', 'SoTien', 'QuyID', 'NoiDungCK', 'DonHangID', 'HoaDonID', 'ChiTietJSON', 'TrangThai', 'GiaoDichID', 'NgayThanhToan', 'NhanVienID', 'GhiChu'],
      rows: provRows,
      dateCols: [3, 14],
      numCols: [6]
    },
    {
      name: 'DB_CaLamViec',
      headers: ['ID', 'MaCa', 'NgayMo', 'GioMo', 'NhanVienMoID', 'TenNhanVienMo', 'TienDauCa', 'TrangThai', 'NgayDong', 'GioDong', 'NguoiDong', 'ThuTienMat', 'ChiTienMat', 'ThuChuyenKhoan', 'TienLyThuyet', 'TienThucTeKet', 'ChenhLech', 'GhiChuBanGiao', 'ChecklistHoanThanhJSON', 'TxIdsJSON'],
      rows: shiftRows,
      dateCols: [3, 9],
      numCols: [7, 12, 13, 14, 15, 16, 17]
    },
    {
      name: 'DB_Checklist',
      headers: ['ID', 'TenCongViec', 'GiaiDoan', 'VaiTroThucHien', 'BatBuoc', 'ThuTu', 'TrangThai', 'GhiChu'],
      rows: useSampleRows ? getSampleChecklists_() : [],
      dateCols: [],
      numCols: [6]
    },
    {
      name: 'DB_CaiDat',
      headers: ['Key', 'Value'],
      rows: useSampleRows ? getSampleSettingsRows_() : [],
      dateCols: [],
      numCols: []
    }
  ];
}

function writeDbConfigToSheet_(ss, cfg) {
  var sh = ss.getSheetByName(cfg.name);
  if (!sh) {
    sh = ss.insertSheet(cfg.name);
  } else {
    sh.clearContents();
  }
  var data = [cfg.headers].concat(cfg.rows);
  sh.getRange(1, 1, data.length, cfg.headers.length).setValues(data);
  var formatRows = Math.max(cfg.rows.length, 300);
  cfg.dateCols.forEach(function(colIdx) {
    sh.getRange(2, colIdx, formatRows, 1).setNumberFormat('dd/mm/yyyy');
  });
  cfg.numCols.forEach(function(colIdx) {
    sh.getRange(2, colIdx, formatRows, 1).setNumberFormat('#,##0');
  });
  protectViewOnly_(sh, 'Khóa bảo vệ Database ' + cfg.name);
  sh.hideSheet();
}

function setupDatabaseSheets(ss) {
  return withScriptLock_(function() {
    return setupDatabaseSheetsInternal_(ss);
  });
}

function setupDatabaseSheetsInternal_(ss) {
  if (!ss) {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  }
  try {
    ss.setSpreadsheetLocale('en_US');
  } catch (e) {}
  try {
    var currentName = ss.getName();
    if (currentName !== APP_TITLE && !currentName.startsWith('Bản sao của')) {
      ss.rename(APP_TITLE);
    }
  } catch (e) {}

  var dbConfigs = getDbConfigs_(true);
  dbConfigs.forEach(function(cfg) {
    writeDbConfigToSheet_(ss, cfg);
  });

  refreshOverdueStatuses_(ss);
  refreshProductStockStatuses_(ss);

  setupTabHDSD_(ss);
  setupTabBaoCaoThuChi_(ss);
  setupTabCongNoKH_(ss);
  setupTabCongNoNCC_(ss);
  setupTabBaoCaoXNT_(ss);

  var hdsd = ss.getSheetByName('HDSD');
  if (hdsd) {
    ss.setActiveSheet(hdsd);
    ss.moveActiveSheet(1);
  }

  return { success: true, message: 'Đã khởi tạo dữ liệu mẫu v2.0.0 và báo cáo View-Only thành công.' };
}

function ensureMissingV2Schema_(ss) {
  var dbConfigs = getDbConfigs_(true);
  var mutated = false;
  dbConfigs.forEach(function(cfg) {
    var sh = ss.getSheetByName(cfg.name);
    if (!sh) {
      writeDbConfigToSheet_(ss, cfg);
      mutated = true;
      return;
    }
    var lastCol = sh.getLastColumn();
    if (lastCol < cfg.headers.length && sh.getLastRow() >= 1) {
      var missingHeaders = cfg.headers.slice(lastCol);
      sh.getRange(1, lastCol + 1, 1, missingHeaders.length).setValues([missingHeaders]);
      mutated = true;
    }
    if (cfg.name === 'DB_DanhMuc' && sh.getLastRow() >= 2) {
      var catVals = sh.getDataRange().getValues();
      var hasTypes = {};
      for (var i = 1; i < catVals.length; i++) {
        hasTypes[String(catVals[i][1] || '')] = true;
      }
      var missingCatRows = cfg.rows.filter(function(r) {
        return !hasTypes[String(r[1])];
      });
      if (missingCatRows.length > 0) {
        sh.getRange(sh.getLastRow() + 1, 1, missingCatRows.length, cfg.headers.length).setValues(missingCatRows);
        mutated = true;
      }
    }
    if (cfg.name === 'DB_BieuMauIn' && sh.getLastRow() >= 2) {
      var bmVals = sh.getDataRange().getValues();
      var hasBmTypes = {};
      for (var bi = 1; bi < bmVals.length; bi++) {
        hasBmTypes[String(bmVals[bi][1] || '')] = true;
      }
      var missingBmRows = cfg.rows.filter(function(r) {
        return !hasBmTypes[String(r[1])];
      });
      if (missingBmRows.length > 0) {
        sh.getRange(sh.getLastRow() + 1, 1, missingBmRows.length, cfg.headers.length).setValues(missingBmRows);
        mutated = true;
      }
    }
    if (cfg.name === 'DB_CaiDat' && sh.getLastRow() >= 2) {
      var setMap = readSettingsMap_(sh);
      var missingSettings = cfg.rows.filter(function(r) {
        return setMap[r[0]] === undefined;
      });
      if (missingSettings.length > 0) {
        sh.getRange(sh.getLastRow() + 1, 1, missingSettings.length, 2).setValues(missingSettings);
        mutated = true;
      }
    }
  });
  if (mutated || !ss.getSheetByName('HDSD')) setupTabHDSD_(ss);
  if (mutated || !ss.getSheetByName('BAOCAO_THUCHI')) setupTabBaoCaoThuChi_(ss);
  if (mutated || !ss.getSheetByName('CONGNO_KH')) setupTabCongNoKH_(ss);
  if (mutated || !ss.getSheetByName('CONGNO_NCC')) setupTabCongNoNCC_(ss);
  if (mutated || !ss.getSheetByName('BAOCAO_XNT')) setupTabBaoCaoXNT_(ss);
}

function setupTabHDSD_(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('HDSD') || ss.insertSheet('HDSD');
  sh.clear();
  sh.setTabColor('#059669');
  sh.setColumnWidth(1, 30);
  sh.setColumnWidth(2, 210);
  sh.setColumnWidth(3, 210);
  sh.setColumnWidth(4, 210);
  sh.setColumnWidth(5, 250);

  var launchUrl = getEffectiveWebAppUrl(ss.getId());
  var btnRange = sh.getRange('B2:D3');
  btnRange.merge()
    .setFormula('=HYPERLINK("' + launchUrl + '", "MỞ ỨNG DỤNG WEB APP ' + APP_VERSION + ' (BẤM VÀO ĐÂY)")')
    .setBackground('#059669')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setFontSize(12)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sh.setRowHeight(2, 28);
  sh.setRowHeight(3, 28);

  sh.getRange('B5:E5').merge()
    .setValue('HƯỚNG DẪN SỬ DỤNG CHO NGƯỜI MỚI — QUẢN TRỊ TÀI CHÍNH MINI ' + APP_VERSION)
    .setFontWeight('bold').setFontSize(11).setFontColor('#0f172a');

  var steps = [
    ['Bước 1: Mở Web App & Cấp Quyền Lần Đầu', 'Bấm nút xanh Mint phía trên để mở Web App (tự gắn đúng file Google Sheet này). Lần đầu chạy sau khi Tạo bản sao, Google sẽ hỏi cấp quyền: bấm "Tiếp tục" -> chọn Gmail của bạn -> bấm "Nâng cao (Advanced)" -> bấm "Chuyển tới... (không an toàn)" -> bấm "Cho phép (Allow)". Chỉ làm đúng 1 lần duy nhất!'],
    ['Bước 2: Nếu Báo Lỗi Quyền Truy Cập', 'Tuyệt đối KHÔNG dùng lại link Web App của file mẫu gốc. Luôn bấm nút xanh Mint trên tab HDSD của file bản sao riêng của bạn (hoặc vào menu "File Đi Làm" -> "Mở Ứng Dụng Trong Google Sheets"). Nếu mở link trần, chỉ cần copy đường link Google Sheet của bạn dán vào ô Kết nối trên màn hình.'],
    ['Bước 3: Cài Đặt Shop & Xóa Mẫu Về Trống', 'Khi mở Web App, bạn có sẵn 134 dòng dữ liệu mẫu để bấm thử cho quen tay. Khi sẵn sàng dùng thật: vào mục "Cài đặt & Thương hiệu" -> nhập Tên shop, Hotline, Ngân hàng + STK + Chủ TK (không dấu) để tạo VietQR, chọn Màu & Logo -> bấm "Lưu Toàn Bộ Cài Đặt & Áp Dụng Theme" -> sau đó bấm "Xóa Dữ Liệu Về Trống".'],
    ['Bước 4: Khai Báo Quỹ, Sản Phẩm & Khách Hàng', 'Nhập số tiền đang có thực tế tại "Quỹ tiền & TK Ngân hàng" (Tiền mặt, Ngân hàng). Vào "Kho hàng & XNT" nhập danh mục sản phẩm (Giá vốn, Giá bán, Tồn đầu). Vào "Danh mục chuẩn hóa" khai báo Khách hàng, Nhà cung cấp, Nhân viên, Kênh bán.'],
    ['Bước 5: Bán Hàng Hàng Ngày & Quét QR Tạm Thu', '• Thu chuyển khoản nhanh: bấm "Tạm Thu QR" -> nhập tiền/chọn SP -> đưa mã VietQR hoặc in Phiếu Tạm Thu cho khách quét -> tiền về TK bấm "Xác Nhận Khách Đã Thanh Toán" để tự ghi Sổ Thu Chi & In Hóa Đơn.\n• Bán sỉ/nợ/nhập hàng: bấm "+ Tạo Đơn" -> bấm "Xuất HĐ/Kho" để tự trừ kho & ghi công nợ.\n• Thu/chi tiền mặt lặt vặt: bấm "+ Ghi Thu / Chi".'],
    ['Bước 6: Bảo Vệ 20 Tab DB_* & 4 Tab Báo Cáo', 'KHÔNG sửa trực tiếp vào 20 tab DB_* (đã ẩn & khóa để chống lỗi công thức). Mọi thao tác nhập/sửa/xóa thực hiện 100% trên Web App. 4 tab BAOCAO_THUCHI, CONGNO_KH, CONGNO_NCC, BAOCAO_XNT cập nhật View-Only tự động theo ngày dd/mm/yyyy.'],
    ['Hỗ Trợ Kỹ Thuật 1-1 FILE ĐI LÀM', 'Xem cẩm nang chi tiết từng nút bấm ngay trong tab "Hướng dẫn" trên Web App. Hotline / Zalo hỗ trợ trực tiếp: ' + DEFAULT_HOTLINE + ' (https://zalo.me/' + DEFAULT_HOTLINE + ').']
  ];
  for (var i = 0; i < steps.length; i++) {
    sh.getRange(7 + i, 2).setValue(steps[i][0]).setFontWeight('bold').setFontColor('#059669').setWrap(true).setVerticalAlignment('top');
    sh.getRange(7 + i, 3, 1, 3).merge().setValue(steps[i][1]).setWrap(true).setVerticalAlignment('top');
    sh.setRowHeight(7 + i, (i === 4 || i === 2) ? 74 : 56);
  }
  protectViewOnly_(sh, 'HDSD View-Only');
}

function setupTabBaoCaoThuChi_(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('BAOCAO_THUCHI') || ss.insertSheet('BAOCAO_THUCHI');
  sh.clear();
  sh.setTabColor('#10b981');

  sh.getRange('A1:N1').merge()
    .setValue('BÁO CÁO THU CHI THEO THÁNG (DÒNG TIỀN) VÀ LỢI NHUẬN CƠ BẢN')
    .setFontWeight('bold').setFontSize(13).setBackground('#0f172a').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(1, 36);

  var yearLookupExpr = 'IFERROR(VLOOKUP("nam_tai_chinh", DB_CaiDat!$A$2:$B$50, 2, FALSE), DB_CaiDat!$B$4)';
  var headers = ['Chỉ tiêu', 'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12', 'TỔNG NĂM'];
  sh.getRange(2, 1, 1, 14).setValues([headers])
    .setBackground('#059669').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(2, 1).setFormula('="Chỉ tiêu (Năm " & ' + yearLookupExpr + ' & ")"');

  var rows = [
    ['TỔNG THU', 'THU', ''],
    ['Doanh thu bán hàng', 'THU', 'Doanh thu bán hàng'],
    ['Hoa hồng', 'THU', 'Hoa hồng'],
    ['Thu công nợ KH', 'THU', 'Thu công nợ KH'],
    ['Doanh thu khác', 'THU', 'Doanh thu khác'],
    ['TỔNG CHI', 'CHI', ''],
    ['Chi phí mua hàng', 'CHI', 'Chi phí mua hàng'],
    ['Chi phí nhân công', 'CHI', 'Chi phí nhân công'],
    ['Chi phí bán hàng', 'CHI', 'Chi phí bán hàng'],
    ['Chi phí marketing', 'CHI', 'Chi phí marketing'],
    ['Trả nợ NCC', 'CHI', 'Trả nợ NCC'],
    ['Chi phí khác', 'CHI', 'Chi phí khác'],
    ['LỢI NHUẬN RÒNG (THU - CHI)', 'NET', '']
  ];

  var labelsCol = [];
  var formulaMatrix = [];
  for (var r = 0; r < rows.length; r++) {
    var rowIdx = 3 + r;
    labelsCol.push([rows[r][0]]);
    var type = rows[r][1];
    var cat = rows[r][2];
    var rowFormulas = [];

    for (var m = 1; m <= 12; m++) {
      var col = 1 + m;
      var colLetter = columnToLetter_(col);
      if (type === 'NET') {
        rowFormulas.push('=' + colLetter + '3-' + colLetter + '8');
      } else if (cat === '') {
        rowFormulas.push('=SUMIFS(DB_GiaoDich!$L$2:$L, DB_GiaoDich!$E$2:$E, "' + type + '", DB_GiaoDich!$C$2:$C, VALUE(' + yearLookupExpr + '), DB_GiaoDich!$D$2:$D, ' + m + ')');
      } else {
        rowFormulas.push('=SUMIFS(DB_GiaoDich!$L$2:$L, DB_GiaoDich!$E$2:$E, "' + type + '", DB_GiaoDich!$C$2:$C, VALUE(' + yearLookupExpr + '), DB_GiaoDich!$F$2:$F, "' + cat + '", DB_GiaoDich!$D$2:$D, ' + m + ')');
      }
    }
    rowFormulas.push('=SUM(B' + rowIdx + ':M' + rowIdx + ')');
    formulaMatrix.push(rowFormulas);

    if (cat === '' || type === 'NET') {
      sh.getRange(rowIdx, 1, 1, 14).setFontWeight('bold').setBackground(type === 'NET' ? '#ecfdf5' : '#f1f5f9');
    }
  }

  sh.getRange(3, 1, rows.length, 1).setValues(labelsCol);
  sh.getRange(3, 2, rows.length, 13).setFormulas(formulaMatrix);
  sh.getRange(3, 2, rows.length, 13).setNumberFormat('#,##0');
  sh.setColumnWidth(1, 230);
  for (var c = 2; c <= 14; c++) sh.setColumnWidth(c, 105);
  protectViewOnly_(sh, 'Báo cáo Thu Chi View-Only');
}

function setupTabCongNoKH_(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('CONGNO_KH') || ss.insertSheet('CONGNO_KH');
  sh.clear();
  sh.setTabColor('#0284c7');

  sh.getRange('A1:K1').merge()
    .setValue('BẢNG THEO DÕI HÓA ĐƠN & CÔNG NỢ KHÁCH HÀNG (VIEW-ONLY)')
    .setFontWeight('bold').setFontSize(12).setBackground('#0f172a').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);

  var headers = ['Mã HĐ', 'Số HĐ', 'Ngày xuất', 'Phân loại', 'Khách hàng', 'Phải thu', 'Đã thu', 'Còn lại', 'Hạn thanh toán', 'Tình trạng', 'Ghi chú'];
  sh.getRange(2, 1, 1, 11).setValues([headers]).setBackground('#0284c7').setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange('A3').setFormula('=IFERROR(QUERY(DB_HoaDonKH!A2:O, "SELECT A, B, C, F, H, I, L, M, K, N, O WHERE A IS NOT NULL", 0), "Chưa có dữ liệu")');
  sh.getRange('C3:C500').setNumberFormat('dd/mm/yyyy');
  sh.getRange('I3:I500').setNumberFormat('dd/mm/yyyy');
  sh.getRange('F3:H500').setNumberFormat('#,##0');
  applyHighlightRule_(sh, 'A3:K500', '=$J3="Quá hạn"', '#fee2e2', '#b91c1c');
  var widthsKH = [115, 145, 110, 150, 180, 125, 120, 125, 120, 130, 200];
  for (var c = 0; c < widthsKH.length; c++) sh.setColumnWidth(c + 1, widthsKH[c]);
  protectViewOnly_(sh, 'Công nợ KH View-Only');
}

function setupTabCongNoNCC_(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('CONGNO_NCC') || ss.insertSheet('CONGNO_NCC');
  sh.clear();
  sh.setTabColor('#d97706');

  sh.getRange('A1:K1').merge()
    .setValue('BẢNG THEO DÕI HÓA ĐƠN & CÔNG NỢ NHÀ CUNG CẤP (VIEW-ONLY)')
    .setFontWeight('bold').setFontSize(12).setBackground('#0f172a').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);

  var headers = ['Mã HĐ', 'Số HĐ', 'Ngày xuất', 'Phân loại', 'Nhà cung cấp', 'Phải trả', 'Đã trả', 'Còn lại', 'Hạn thanh toán', 'Tình trạng', 'Ghi chú'];
  sh.getRange(2, 1, 1, 11).setValues([headers]).setBackground('#d97706').setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange('A3').setFormula('=IFERROR(QUERY(DB_HoaDonNCC!A2:P, "SELECT A, B, C, F, H, K, L, M, N, O, P WHERE A IS NOT NULL", 0), "Chưa có dữ liệu")');
  sh.getRange('C3:C500').setNumberFormat('dd/mm/yyyy');
  sh.getRange('I3:I500').setNumberFormat('dd/mm/yyyy');
  sh.getRange('F3:H500').setNumberFormat('#,##0');
  applyHighlightRule_(sh, 'A3:K500', '=$J3="Quá hạn"', '#fee2e2', '#b91c1c');
  var widthsNCC = [115, 145, 110, 150, 180, 125, 120, 125, 120, 130, 200];
  for (var c = 0; c < widthsNCC.length; c++) sh.setColumnWidth(c + 1, widthsNCC[c]);
  protectViewOnly_(sh, 'Công nợ NCC View-Only');
}

function setupTabBaoCaoXNT_(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('BAOCAO_XNT') || ss.insertSheet('BAOCAO_XNT');
  sh.clear();
  sh.setTabColor('#7c3aed');

  sh.getRange('A1:J1').merge()
    .setValue('XUẤT NHẬP TỒN — DOANH THU — GIÁ TRỊ TỒN KHO (VIEW-ONLY)')
    .setFontWeight('bold').setFontSize(12).setBackground('#0f172a').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);

  var headers = ['Mã SP', 'Tên sản phẩm', 'ĐVT', 'Tồn đầu', 'Nhập kỳ', 'Xuất kỳ', 'Tồn cuối', 'Giá vốn', 'Giá trị tồn', 'Trạng thái'];
  sh.getRange(2, 1, 1, 10).setValues([headers]).setBackground('#7c3aed').setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange('A3').setFormula('=IFERROR(ARRAYFORMULA(IF(DB_SanPham!B2:B="", "", {DB_SanPham!B2:B, DB_SanPham!C2:C, DB_SanPham!D2:D, DB_SanPham!E2:E})), "")');

  var xntRowsCount = 198;
  var xntFormulas = [];
  for (var idx = 0; idx < xntRowsCount; idx++) {
    var r = 3 + idx;
    xntFormulas.push([
      '=IF(A' + r + '="", "", SUMIFS(DB_GiaoDich!$J$2:$J, DB_GiaoDich!$I$2:$I, A' + r + ', DB_GiaoDich!$E$2:$E, "CHI") + SUMIF($K$3:$K$200, A' + r + ', $L$3:$L$200))',
      '=IF(A' + r + '="", "", SUMIFS(DB_GiaoDich!$J$2:$J, DB_GiaoDich!$I$2:$I, A' + r + ', DB_GiaoDich!$E$2:$E, "THU") + SUMIF($K$3:$K$200, A' + r + ', $M$3:$M$200))',
      '=IF(A' + r + '="", "", D' + r + '+E' + r + '-F' + r + '+SUMIF($K$3:$K$200, A' + r + ', $N$3:$N$200))',
      '=IF(A' + r + '="", "", IFERROR(VLOOKUP(A' + r + ', DB_SanPham!$B$2:$I, 5, FALSE), 0))',
      '=IF(A' + r + '="", "", G' + r + '*H' + r + ')',
      '=IF(A' + r + '="", "", IF(G' + r + '<=IFERROR(VLOOKUP(A' + r + ', DB_SanPham!$B$2:$I, 7, FALSE), 5), "Tồn ít", "Còn tồn"))'
    ]);
  }
  sh.getRange(3, 5, xntRowsCount, 6).setFormulas(xntFormulas);
  sh.getRange('D3:I200').setNumberFormat('#,##0');
  var widthsXNT = [95, 210, 75, 95, 95, 95, 95, 115, 135, 110];
  for (var c = 0; c < widthsXNT.length; c++) sh.setColumnWidth(c + 1, widthsXNT[c]);
  syncBaoCaoXntPhieuKho_(ss);
  protectViewOnly_(sh, 'Báo cáo XNT View-Only');
}

function applyHighlightRule_(sh, rangeA1, formula, bgHex, fontHex) {
  try {
    var rule = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(formula)
      .setBackground(bgHex)
      .setFontColor(fontHex)
      .setBold(true)
      .setRanges([sh.getRange(rangeA1)])
      .build();
    sh.setConditionalFormatRules([rule]);
  } catch (e) {}
}

function protectViewOnly_(sh, desc) {
  try {
    var protections = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
    if (protections.length === 0) {
      var p = sh.protect().setDescription(desc);
      p.setWarningOnly(true);
    }
  } catch (e) {}
}

function columnToLetter_(column) {
  var temp, letter = '';
  while (column > 0) {
    temp = (column - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    column = (column - temp - 1) / 26;
  }
  return letter;
}

/* ==========================================================================
 * RPC: INITIAL DATA, RESET SEED, SERIALIZATION
 * ========================================================================== */

function buildInitialDataPayload_(ss) {
  return {
    transactions: readSheetObjects_(ss.getSheetByName('DB_GiaoDich')),
    fundTransfers: readSheetObjects_(ss.getSheetByName('DB_ChuyenQuy')),
    orders: readSheetObjects_(ss.getSheetByName('DB_DonHang')),
    customerInvoices: readSheetObjects_(ss.getSheetByName('DB_HoaDonKH')),
    supplierInvoices: readSheetObjects_(ss.getSheetByName('DB_HoaDonNCC')),
    products: readSheetObjects_(ss.getSheetByName('DB_SanPham')),
    stockSlips: readSheetObjects_(ss.getSheetByName('DB_PhieuKho')),
    recurringPayroll: readSheetObjects_(ss.getSheetByName('DB_ChiPhiDinhKy')),
    discounts: readSheetObjects_(ss.getSheetByName('DB_ChietKhau')),
    partners: readSheetObjects_(ss.getSheetByName('DB_DoiTac')),
    categories: readSheetObjects_(ss.getSheetByName('DB_DanhMuc')),
    funds: readSheetObjects_(ss.getSheetByName('DB_QuyTaiKhoan')),
    warehouses: readSheetObjects_(ss.getSheetByName('DB_KhoHang')),
    staff: readSheetObjects_(ss.getSheetByName('DB_NhanVien')),
    messageTemplates: readSheetObjects_(ss.getSheetByName('DB_TinNhanMau')),
    printTemplates: readSheetObjects_(ss.getSheetByName('DB_BieuMauIn')),
    provisionalReceipts: readSheetObjects_(ss.getSheetByName('DB_PhieuTamThu')),
    workShifts: readSheetObjects_(ss.getSheetByName('DB_CaLamViec')),
    checklists: readSheetObjects_(ss.getSheetByName('DB_Checklist')),
    settings: readSettingsMap_(ss.getSheetByName('DB_CaiDat'))
  };
}

function getInitialData(ssId) {
  try {
    var ss = getTargetSpreadsheet_(ssId);
    var coreSheets = ['DB_GiaoDich', 'DB_HoaDonKH', 'DB_HoaDonNCC', 'DB_SanPham', 'DB_DoiTac', 'DB_DanhMuc', 'DB_CaiDat'];
    var allDbSheets = getDbConfigs_(false).map(function(c) { return c.name; });

    var missingCore = coreSheets.some(function(name) {
      return !ss.getSheetByName(name);
    });
    var txSh = ss.getSheetByName('DB_GiaoDich');
    var isEmptyCore = !txSh || txSh.getLastRow() < 2;
    var settingsMap = readSettingsMap_(ss.getSheetByName('DB_CaiDat'));
    var isClearedSample = String(settingsMap.cleared_sample || '') === '1';

    if (missingCore || (isEmptyCore && !isClearedSample)) {
      withScriptLock_(function() {
        var stillMissingCore = coreSheets.some(function(name) { return !ss.getSheetByName(name); });
        var txCheck = ss.getSheetByName('DB_GiaoDich');
        var cfgCheck = readSettingsMap_(ss.getSheetByName('DB_CaiDat'));
        if (stillMissingCore || ((!txCheck || txCheck.getLastRow() < 2) && String(cfgCheck.cleared_sample || '') !== '1')) {
          setupDatabaseSheetsInternal_(ss);
        }
      });
    } else {
      var visibleReportTabs = ['HDSD', 'BAOCAO_THUCHI', 'CONGNO_KH', 'CONGNO_NCC', 'BAOCAO_XNT'];
      var missingAnyV2 = allDbSheets.concat(visibleReportTabs).some(function(name) {
        return !ss.getSheetByName(name);
      });
      if (missingAnyV2) {
        withScriptLock_(function() {
          ensureMissingV2Schema_(ss);
        });
      }
      refreshOverdueStatuses_(ss);
      refreshProductStockStatuses_(ss);
      syncHdsdLauncherLink_(ss);
    }

    var payload = buildInitialDataPayload_(ss);
    payload.success = true;
    payload.ssId = ss.getId();
    payload.sheetName = ss.getName();
    return payload;
  } catch (e) {
    var noAccess = isPermissionAccessError_(e);
    return {
      success: false,
      code: noAccess ? 'NO_SHEET_ACCESS' : 'LOAD_ERROR',
      message: noAccess
        ? 'Bạn chưa có quyền ghi vào Google Sheet đang liên kết. Vui lòng mở Web App từ menu "File Đi Làm" trong bản sao Google Sheets của bạn hoặc dán link Google Sheet của bạn để kết nối.'
        : ('Lỗi tải dữ liệu Google Sheets: ' + e.message)
    };
  }
}

function resetSampleData(ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      setupDatabaseSheetsInternal_(ss);
      return {
        success: true,
        message: 'Đã nạp lại toàn bộ 134 dòng dữ liệu mẫu ' + APP_VERSION + ' chuẩn.',
        data: buildInitialDataPayload_(ss)
      };
    } catch (e) {
      return { success: false, message: 'Lỗi nạp dữ liệu mẫu: ' + e.message };
    }
  });
}

function clearTransactionalData(ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      var targetSheets = ['DB_GiaoDich', 'DB_HoaDonKH', 'DB_HoaDonNCC', 'DB_DonHang', 'DB_PhieuKho', 'DB_ChiPhiDinhKy', 'DB_ChuyenQuy', 'DB_PhieuTamThu', 'DB_CaLamViec'];
      targetSheets.forEach(function(name) {
        var sh = ss.getSheetByName(name);
        if (sh && sh.getLastRow() > 1) {
          sh.deleteRows(2, sh.getLastRow() - 1);
        }
      });
      var setSh = ss.getSheetByName('DB_CaiDat');
      if (setSh) {
        var rows = setSh.getDataRange().getValues();
        var found = false;
        for (var i = 1; i < rows.length; i++) {
          if (rows[i][0] === 'cleared_sample') {
            setSh.getRange(i + 1, 2).setValue('1');
            found = true;
            break;
          }
        }
        if (!found) setSh.appendRow(['cleared_sample', '1']);
      }
      refreshProductStockStatuses_(ss);
      return {
        success: true,
        message: 'Đã xóa sạch dữ liệu phát sinh về trống để bắt đầu dùng thật.',
        data: buildInitialDataPayload_(ss)
      };
    } catch (e) {
      return { success: false, message: 'Lỗi xóa dữ liệu: ' + e.message };
    }
  });
}

function readSheetObjects_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  var values = sh.getDataRange().getValues();
  var headers = values[0];
  var list = [];
  for (var i = 1; i < values.length; i++) {
    if (!values[i][0]) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var val = values[i][j];
      if ((headers[j] === 'SDT' || headers[j] === 'SoDienThoai' || headers[j] === 'DienThoai') && val !== '' && val !== null) {
        var s = String(val).trim();
        if (/^[35789]\d{8}$/.test(s)) s = '0' + s;
        val = s;
      }
      obj[headers[j]] = (val instanceof Date && !isNaN(val.getTime())) ? formatVNDate_(val) : val;
    }
    list.push(obj);
  }
  return list;
}

function readSettingsMap_(sh) {
  var map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (values[i][0]) map[String(values[i][0])] = values[i][1];
  }
  return map;
}

function ensureSheetHeadersLen_(sh, headers) {
  if (sh.getLastColumn() < headers.length && sh.getLastRow() >= 1) {
    var missing = headers.slice(sh.getLastColumn());
    sh.getRange(1, sh.getLastColumn() + 1, 1, missing.length).setValues([missing]);
  }
}

/* ==========================================================================
 * RPC: CRUD & MULTI-DIMENSIONAL LINKAGE (LOCKED & ATOMIC)
 * ========================================================================== */

function saveTransaction(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu giao dịch trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_GiaoDich');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_GiaoDich.' };
      ensureSheetHeadersLen_(sh, ['ID', 'Ngay', 'Nam', 'Thang', 'Loai', 'HangMuc', 'DoiTacID', 'TenDoiTac', 'SanPhamID', 'SoLuong', 'DonGia', 'SoTien', 'TrangThai', 'GhiChu', 'QuyID', 'PhuongThucTT', 'KenhBan', 'KhoID', 'NhanVienID', 'DonHangID']);

      var ngayDate = parseVNDate_(payload.Ngay || new Date());
      var thang = ngayDate.getMonth() + 1;
      var nam = ngayDate.getFullYear();
      var soLuong = toFiniteNumber_(payload.SoLuong, 0);
      var donGia = toFiniteNumber_(payload.DonGia, 0);
      var soTien = toFiniteNumber_(payload.SoTien, NaN);
      if (isNaN(soLuong) || soLuong < 0) return { success: false, message: 'Số lượng giao dịch không hợp lệ.' };
      if (isNaN(donGia) || donGia < 0) return { success: false, message: 'Đơn giá giao dịch không hợp lệ.' };
      if (isNaN(soTien) || !isFinite(soTien) || soTien <= 0) return { success: false, message: 'Số tiền giao dịch phải lớn hơn 0.' };

      var resolvedPartner = resolvePartner_(ss, payload.DoiTacID, payload.TenDoiTac || 'Khách lẻ');
      var ghiChu = String(payload.GhiChu || '');
      if (payload.HoaDonID && ghiChu.indexOf('[' + payload.HoaDonID + ']') === -1) {
        ghiChu = (ghiChu ? ghiChu + ' ' : '') + '[' + payload.HoaDonID + ']';
      }

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('GDIC', getExistingIdSet_(sh));

      var row = [
        id,
        ngayDate,
        nam,
        thang,
        payload.Loai || 'THU',
        payload.HangMuc || 'Doanh thu bán hàng',
        resolvedPartner.id,
        resolvedPartner.ten || 'Khách lẻ',
        payload.SanPhamID || '',
        soLuong,
        donGia,
        soTien,
        payload.TrangThai || 'Hoàn tất',
        ghiChu,
        String(payload.QuyID || 'QUYT-800101'),
        String(payload.PhuongThucTT || 'Tiền mặt'),
        String(payload.KenhBan || 'Trực tiếp / B2B'),
        String(payload.KhoID || ''),
        String(payload.NhanVienID || ''),
        String(payload.DonHangID || '')
      ];

      var newLinkedInvId = findInvoiceIdByLegacyNote_(ss, ghiChu, row[4]);

      if (existingRowIdx > 0) {
        var prevValues = sh.getRange(existingRowIdx, 1, 1, 14).getValues()[0];
        var oldAmount = Number(prevValues[11] || 0);
        var oldLoai = String(prevValues[4] || '');
        var oldGhiChu = String(prevValues[13] || '');
        var oldLinkedInvId = findInvoiceIdByLegacyNote_(ss, oldGhiChu, oldLoai);

        if (newLinkedInvId && newLinkedInvId === oldLinkedInvId) {
          var deltaSame = soTien - oldAmount;
          if (deltaSame > 0) {
            var sameSnap = getInvoiceSnapshot_(ss, newLinkedInvId);
            if (sameSnap && deltaSame > sameSnap.rem) {
              return { success: false, message: 'Số tiền tăng thêm (' + deltaSame + ') vượt quá số còn lại của hóa đơn ' + newLinkedInvId + ' (' + sameSnap.rem + ').' };
            }
          }
        } else if (newLinkedInvId && newLinkedInvId !== oldLinkedInvId) {
          var targetSnap = getInvoiceSnapshot_(ss, newLinkedInvId);
          if (!targetSnap) return { success: false, message: 'Không tìm thấy hóa đơn liên kết ' + newLinkedInvId + '.' };
          if (soTien > targetSnap.rem) {
            return { success: false, message: 'Số tiền giao dịch (' + soTien + ') vượt quá số còn lại của hóa đơn ' + newLinkedInvId + ' (' + targetSnap.rem + ').' };
          }
        }

        sh.getRange(existingRowIdx, 1, 1, 20).setValues([row]);
        sh.getRange(existingRowIdx, 2).setNumberFormat('dd/mm/yyyy');
        sh.getRange(existingRowIdx, 10, 1, 3).setNumberFormat('#,##0');

        if (oldLinkedInvId && !newLinkedInvId) {
          if (oldAmount > 0) adjustInvoicePaidByDelta_(ss, oldLinkedInvId, -oldAmount);
        } else if (!oldLinkedInvId && newLinkedInvId) {
          adjustInvoicePaidByDelta_(ss, newLinkedInvId, soTien);
        } else if (oldLinkedInvId && newLinkedInvId && oldLinkedInvId === newLinkedInvId) {
          if (soTien !== oldAmount) adjustInvoicePaidByDelta_(ss, newLinkedInvId, soTien - oldAmount);
        } else if (oldLinkedInvId && newLinkedInvId && oldLinkedInvId !== newLinkedInvId) {
          if (oldAmount > 0) adjustInvoicePaidByDelta_(ss, oldLinkedInvId, -oldAmount);
          adjustInvoicePaidByDelta_(ss, newLinkedInvId, soTien);
        }
      } else {
        if (payload.HoaDonID && !newLinkedInvId) newLinkedInvId = String(payload.HoaDonID).trim();
        if (newLinkedInvId) {
          var createSnap = getInvoiceSnapshot_(ss, newLinkedInvId);
          if (!createSnap) return { success: false, message: 'Không tìm thấy hóa đơn liên kết ' + newLinkedInvId + '.' };
          if (soTien > createSnap.rem) {
            return { success: false, message: 'Số tiền giao dịch (' + soTien + ') vượt quá số còn lại của hóa đơn ' + newLinkedInvId + ' (' + createSnap.rem + ').' };
          }
        }

        sh.appendRow(row);
        var lastRow = sh.getLastRow();
        sh.getRange(lastRow, 2).setNumberFormat('dd/mm/yyyy');
        sh.getRange(lastRow, 10, 1, 3).setNumberFormat('#,##0');

        if (newLinkedInvId) adjustInvoicePaidByDelta_(ss, newLinkedInvId, soTien);
      }

      refreshProductStockStatuses_(ss);
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật giao dịch.' : 'Đã lưu giao dịch mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu giao dịch: ' + e.message };
    }
  });
}

function saveFund(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu quỹ tiền trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_QuyTaiKhoan');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_QuyTaiKhoan.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('QUYT', getExistingIdSet_(sh));
      var maQuy = String(payload.MaQuy || id).trim();
      var tenQuy = String(payload.TenQuy || '').trim();
      if (!tenQuy) return { success: false, message: 'Tên quỹ / tài khoản không được để trống.' };
      var soDuDau = toFiniteNumber_(payload.SoDuDau, 0);
      if (isNaN(soDuDau)) return { success: false, message: 'Số dư đầu kỳ không hợp lệ.' };

      var row = [
        id,
        maQuy,
        tenQuy,
        String(payload.LoaiQuy || 'TIEN_MAT'),
        String(payload.SoTaiKhoan || '').trim(),
        String(payload.TenNganHang || '').trim(),
        String(payload.ChuTaiKhoan || '').trim(),
        soDuDau,
        String(payload.TrangThai || 'Đang hoạt động'),
        String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 10).setValues([row]);
        sh.getRange(existingRowIdx, 8).setNumberFormat('#,##0');
      } else {
        sh.appendRow(row);
        sh.getRange(sh.getLastRow(), 8).setNumberFormat('#,##0');
      }
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật quỹ / tài khoản.' : 'Đã thêm quỹ / tài khoản mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu quỹ tiền: ' + e.message };
    }
  });
}

function transferFund(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu chuyển quỹ trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_ChuyenQuy');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_ChuyenQuy.' };

      var tuQuyId = String(payload.TuQuyID || '').trim();
      var denQuyId = String(payload.DenQuyID || '').trim();
      if (!tuQuyId || !denQuyId) return { success: false, message: 'Vui lòng chọn cả quỹ nguồn và quỹ đích.' };
      if (tuQuyId === denQuyId) return { success: false, message: 'Quỹ nguồn và quỹ đích không được trùng nhau.' };
      var validFunds = getExistingIdSet_(ss.getSheetByName('DB_QuyTaiKhoan'));
      if (!validFunds[tuQuyId]) return { success: false, message: 'Quỹ nguồn "' + tuQuyId + '" không tồn tại trong hệ thống.' };
      if (!validFunds[denQuyId]) return { success: false, message: 'Quỹ đích "' + denQuyId + '" không tồn tại trong hệ thống.' };

      var soTien = toFiniteNumber_(payload.SoTien, NaN);
      var phiChuyen = toFiniteNumber_(payload.PhiChuyen, 0);
      if (isNaN(soTien) || soTien <= 0) return { success: false, message: 'Số tiền chuyển quỹ phải lớn hơn 0.' };
      if (isNaN(phiChuyen) || phiChuyen < 0) return { success: false, message: 'Phí chuyển không hợp lệ.' };

      var ngayDate = parseVNDate_(payload.Ngay || new Date());
      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('CQUY', getExistingIdSet_(sh));
      var maPhieu = String(payload.MaPhieu || id).trim();

      var row = [
        id,
        maPhieu,
        ngayDate,
        tuQuyId,
        denQuyId,
        soTien,
        phiChuyen,
        String(payload.NhanVienID || ''),
        String(payload.TrangThai || 'Hoàn tất'),
        String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 10).setValues([row]);
        sh.getRange(existingRowIdx, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(existingRowIdx, 6, 1, 2).setNumberFormat('#,##0');
      } else {
        sh.appendRow(row);
        var lr = sh.getLastRow();
        sh.getRange(lr, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(lr, 6, 1, 2).setNumberFormat('#,##0');
      }
      return { success: true, id: id, message: 'Đã ghi nhận phiếu chuyển quỹ nội bộ.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi chuyển quỹ: ' + e.message };
    }
  });
}

function ensureProvisionalSheet_(ss) {
  var sh = ss.getSheetByName('DB_PhieuTamThu');
  if (!sh) {
    var cfgs = getDbConfigs_(false);
    var cfg = cfgs.filter(function(c) { return c.name === 'DB_PhieuTamThu'; })[0];
    if (cfg) {
      writeDbConfigToSheet_(ss, cfg);
      sh = ss.getSheetByName('DB_PhieuTamThu');
    }
  }
  return sh;
}

function saveProvisionalReceipt(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu phiếu tạm thu trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ensureProvisionalSheet_(ss);
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_PhieuTamThu.' };

      var soTien = toFiniteNumber_(payload.SoTien, NaN);
      if (isNaN(soTien) || !isFinite(soTien) || soTien <= 0) {
        return { success: false, message: 'Số tiền tạm thu phải lớn hơn 0.' };
      }

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('TTHU', getExistingIdSet_(sh));
      var maPhieu = String(payload.MaPhieu || ('TT-' + id.slice(-6))).trim();
      var ngayDate = parseVNDate_(payload.Ngay || new Date());
      var resolvedPt = resolvePartner_(ss, payload.DoiTacID, payload.TenDoiTac || 'Khách lẻ');
      var quyId = String(payload.QuyID || 'QUYT-800102').trim();
      var noiDungCK = String(payload.NoiDungCK || ('TT ' + maPhieu)).trim();
      var donHangId = String(payload.DonHangID || '').trim();
      var hoaDonId = String(payload.HoaDonID || '').trim();
      var linesJson = typeof payload.ChiTietJSON === 'string' ? payload.ChiTietJSON : JSON.stringify(payload.ChiTietJSON || []);
      var trangThai = existingRowIdx > 0 ? String(sh.getRange(existingRowIdx, 12).getValue() || 'Chờ thanh toán QR') : 'Chờ thanh toán QR';
      var gdId = existingRowIdx > 0 ? String(sh.getRange(existingRowIdx, 13).getValue() || '') : '';
      var ngayTT = existingRowIdx > 0 ? sh.getRange(existingRowIdx, 14).getValue() : '';

      var row = [
        id, maPhieu, ngayDate, resolvedPt.id, resolvedPt.ten || 'Khách lẻ',
        soTien, quyId, noiDungCK, donHangId, hoaDonId, linesJson,
        trangThai, gdId, ngayTT, String(payload.NhanVienID || ''), String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 16).setValues([row]);
        sh.getRange(existingRowIdx, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(existingRowIdx, 6).setNumberFormat('#,##0');
      } else {
        sh.appendRow(row);
        var lr = sh.getLastRow();
        sh.getRange(lr, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(lr, 6).setNumberFormat('#,##0');
      }
      return { success: true, id: id, maPhieu: maPhieu, message: 'Đã tạo Phiếu Tạm Thu kèm mã QR.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu phiếu tạm thu: ' + e.message };
    }
  });
}

function confirmProvisionalReceipt(id, options, ssId) {
  return withScriptLock_(function() {
    try {
      if (!id) return { success: false, message: 'Thiếu mã phiếu tạm thu.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ensureProvisionalSheet_(ss);
      if (!sh || sh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy DB_PhieuTamThu.' };
      var rowIdx = findRowById_(sh, id);
      if (rowIdx < 2) return { success: false, message: 'Không tìm thấy phiếu tạm thu ' + id };

      var r = sh.getRange(rowIdx, 1, 1, 16).getValues()[0];
      var maPhieu = String(r[1] || id);
      var curStatus = String(r[11] || '');
      var existingTxId = String(r[12] || '');
      if (curStatus === 'Đã thanh toán' && existingTxId) {
        return { success: true, id: id, txId: existingTxId, alreadyPaid: true, message: 'Phiếu tạm thu ' + maPhieu + ' đã được thanh toán trước đó.', data: buildInitialDataPayload_(ss) };
      }

      var doiTacId = String(r[3] || '');
      var tenDoiTac = String(r[4] || 'Khách lẻ');
      var soTien = Number(r[5] || 0);
      var quyId = String((options && options.QuyID) || r[6] || 'QUYT-800102');
      var noiDungCK = String(r[7] || maPhieu);
      var donHangId = String(r[8] || '').trim();
      var hoaDonId = String(r[9] || '').trim();
      var linesJson = String(r[10] || '[]');
      var nhanVienId = String(r[14] || '');
      var ghiChu = String(r[15] || '');
      var payDate = todayMidnight_();

      var lines = [];
      try { lines = JSON.parse(linesJson); } catch (e) { lines = []; }
      var hasProductLines = !donHangId && Array.isArray(lines) && lines.some(function(l) { return l && l.MaSP && Number(l.SoLuong || 0) > 0; });

      var txSh = ss.getSheetByName('DB_GiaoDich');
      if (!txSh) return { success: false, message: 'Không tìm thấy DB_GiaoDich.' };
      var txId = genId_('GDIC', getExistingIdSet_(txSh));
      var hangMuc = hoaDonId ? 'Thu công nợ KH' : 'Doanh thu bán hàng';
      var noteParts = ['Thu QR ' + maPhieu + ' (' + noiDungCK + ')'];
      if (hoaDonId) noteParts.push('[' + hoaDonId + ']');
      if (ghiChu) noteParts.push(ghiChu);

      txSh.appendRow([
        txId, payDate, payDate.getFullYear(), payDate.getMonth() + 1,
        'THU', hangMuc, doiTacId, tenDoiTac,
        '', 0, 0, soTien, 'Hoàn tất', noteParts.join(' '),
        quyId, String((options && options.PhuongThucTT) || 'Chuyển khoản'), 'Trực tiếp / QR', 'KHOH-810101', nhanVienId, donHangId
      ]);
      var lrTx = txSh.getLastRow();
      txSh.getRange(lrTx, 2).setNumberFormat('dd/mm/yyyy');
      txSh.getRange(lrTx, 10, 1, 3).setNumberFormat('#,##0');

      if (hasProductLines) {
        var pkSh = ss.getSheetByName('DB_PhieuKho');
        if (pkSh) {
          var pkId = genId_('PKHO', getExistingIdSet_(pkSh));
          var spList = readSheetObjects_(ss.getSheetByName('DB_SanPham'));
          var stockLines = lines.filter(function(l) { return l && l.MaSP && Number(l.SoLuong || 0) > 0; }).map(function(l) {
            var sp = spList.filter(function(p) { return p.MaSP === l.MaSP; })[0];
            var giaVon = sp ? Number(sp.GiaVon || 0) : Number(l.DonGia || 0);
            return { MaSP: l.MaSP, TenSP: l.TenSP || (sp ? sp.TenSP : l.MaSP), SoLuong: Number(l.SoLuong || 0), DonGia: giaVon };
          });
          var tongGiaVon = stockLines.reduce(function(s, l) { return s + (l.SoLuong * l.DonGia); }, 0);
          pkSh.appendRow([
            pkId, 'PXK-' + maPhieu, payDate, 'XUAT',
            'KHOH-810101', doiTacId, nhanVienId, JSON.stringify(stockLines), tongGiaVon, 'Đã duyệt',
            'Xuất kho tự động từ Phiếu Tạm Thu ' + maPhieu + ' [' + id + ']'
          ]);
          var lrPk = pkSh.getLastRow();
          pkSh.getRange(lrPk, 3).setNumberFormat('dd/mm/yyyy');
          pkSh.getRange(lrPk, 9).setNumberFormat('#,##0');
          refreshProductStockStatuses_(ss);
        }
      }

      if (hoaDonId) {
        adjustInvoicePaidByDelta_(ss, hoaDonId, soTien);
      }

      if (donHangId) {
        var ordSh = ss.getSheetByName('DB_DonHang');
        var ordIdx = ordSh ? findRowById_(ordSh, donHangId) : -1;
        if (ordIdx >= 2) {
          var ordVals = ordSh.getRange(ordIdx, 1, 1, 21).getValues()[0];
          var ordTotal = Number(ordVals[13] || 0);
          var ordPaid = Number(ordVals[14] || 0);
          var newOrdPaid = Math.min(ordTotal, ordPaid + soTien);
          ordSh.getRange(ordIdx, 15).setValue(newOrdPaid).setNumberFormat('#,##0');
          if (newOrdPaid >= ordTotal && String(ordVals[17] || '') !== 'Hoàn tất') {
            ordSh.getRange(ordIdx, 18).setValue('Hoàn tất');
          }
          if (!hoaDonId && String(ordVals[18] || '').trim()) {
            adjustInvoicePaidByDelta_(ss, String(ordVals[18]).trim(), soTien);
          }
        }
      }

      sh.getRange(rowIdx, 7).setValue(quyId);
      sh.getRange(rowIdx, 12, 1, 3).setValues([['Đã thanh toán', txId, payDate]]);
      sh.getRange(rowIdx, 14).setNumberFormat('dd/mm/yyyy');

      refreshProductStockStatuses_(ss);
      return {
        success: true,
        id: id,
        maPhieu: maPhieu,
        txId: txId,
        message: 'Thanh toán thành công! Đã ghi sổ Thu (' + txId + ') và sẵn sàng in Hóa đơn.',
        data: buildInitialDataPayload_(ss)
      };
    } catch (e) {
      return { success: false, message: 'Lỗi xác nhận thanh toán QR: ' + e.message };
    }
  });
}

function formatTimeHHMM_(d) {
  var dt = d || new Date();
  return pad2_(dt.getHours()) + ':' + pad2_(dt.getMinutes());
}

function ensureSheetByConfigName_(ss, sheetName) {
  var sh = ss.getSheetByName(sheetName);
  if (sh) return sh;
  var cfgs = getDbConfigs_(false);
  for (var i = 0; i < cfgs.length; i++) {
    if (cfgs[i].name === sheetName) {
      writeDbConfigToSheet_(ss, cfgs[i]);
      return ss.getSheetByName(sheetName);
    }
  }
  return null;
}

function quickPosCheckout(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu giỏ hàng trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var lines = [];
      try {
        lines = typeof payload.ChiTietJSON === 'string' ? JSON.parse(payload.ChiTietJSON) : (payload.ChiTietJSON || []);
      } catch (e) { lines = []; }
      if (!Array.isArray(lines) || lines.length === 0) {
        return { success: false, message: 'Giỏ hàng chưa có sản phẩm nào.' };
      }

      var ngayDate = parseVNDate_(payload.Ngay || new Date());
      var resolvedPt = resolvePartner_(ss, payload.DoiTacID, payload.TenDoiTac || 'Khách lẻ');
      var tamTinh = lines.reduce(function(s, l) { return s + (Number(l.SoLuong || 0) * Number(l.DonGia || 0)); }, 0);
      var giamGia = Math.max(0, toFiniteNumber_(payload.GiamGia, 0) || 0);
      var tongThanhToan = Math.max(0, tamTinh - giamGia);
      if (tongThanhToan <= 0) return { success: false, message: 'Tổng tiền đơn phải lớn hơn 0.' };

      var quyId = String(payload.QuyID || 'QUYT-800101');
      var khoId = String(payload.KhoID || 'KHOH-810101');
      var nvId = String(payload.NhanVienID || '');
      var kenhBan = String(payload.KenhBan || 'POS Tại Quầy');
      var pttt = String(payload.PhuongThucTT || 'Tiền mặt');
      var paymentMode = String(payload.PaymentMode || 'PAID_NOW');

      if (paymentMode === 'QR_PENDING') {
        var provSh = ensureProvisionalSheet_(ss);
        var existingProvIds = getExistingIdSet_(provSh);
        var reqProvId = String(payload.ClientProvId || '').trim();
        var provId = (reqProvId && !existingProvIds[reqProvId]) ? reqProvId : genId_('TTHU', existingProvIds);
        var maPhieu = 'TT-' + provId.slice(-6);
        var memo = String(payload.NoiDungCK || ('TT ' + maPhieu)).trim();
        provSh.appendRow([
          provId, maPhieu, ngayDate, resolvedPt.id, resolvedPt.ten || 'Khách lẻ',
          tongThanhToan, quyId === 'QUYT-800101' ? 'QUYT-800102' : quyId, memo,
          '', '', JSON.stringify(lines), 'Chờ thanh toán QR', '', '', nvId,
          String(payload.GhiChu || ('Bán nhanh tại quầy (' + kenhBan + ')')).trim()
        ]);
        var lrP = provSh.getLastRow();
        provSh.getRange(lrP, 3).setNumberFormat('dd/mm/yyyy');
        provSh.getRange(lrP, 6).setNumberFormat('#,##0');
        return {
          success: true,
          mode: 'QR_PENDING',
          id: provId,
          maPhieu: maPhieu,
          message: 'Đã tạo Phiếu Tạm Thu QR ' + maPhieu + '. Mời khách quét mã!',
          data: payload.lightweight ? null : buildInitialDataPayload_(ss)
        };
      }

      var ordSh = ss.getSheetByName('DB_DonHang');
      var pkSh = ss.getSheetByName('DB_PhieuKho');
      var txSh = ss.getSheetByName('DB_GiaoDich');
      if (!ordSh || !txSh) return { success: false, message: 'Thiếu sheet DB_DonHang hoặc DB_GiaoDich.' };

      var existingOrdIds = getExistingIdSet_(ordSh);
      var reqOrdId = String(payload.ClientOrderId || '').trim();
      var ordId = (reqOrdId && !existingOrdIds[reqOrdId]) ? reqOrdId : genId_('DHNG', existingOrdIds);
      var pkId = '';
      if (pkSh) {
        pkId = genId_('PKHO', getExistingIdSet_(pkSh));
        var spList = readSheetObjects_(ss.getSheetByName('DB_SanPham'));
        var stockLines = lines.map(function(l) {
          var sp = spList.filter(function(p) { return p.MaSP === l.MaSP; })[0];
          var giaVon = sp ? Number(sp.GiaVon || 0) : Number(l.DonGia || 0);
          return { MaSP: l.MaSP, TenSP: l.TenSP || (sp ? sp.TenSP : l.MaSP), SoLuong: Number(l.SoLuong || 0), DonGia: giaVon };
        });
        var tongGiaVon = stockLines.reduce(function(s, l) { return s + (l.SoLuong * l.DonGia); }, 0);
        pkSh.appendRow([
          pkId, 'PXK-' + ordId, ngayDate, 'XUAT',
          khoId, resolvedPt.id, nvId, JSON.stringify(stockLines), tongGiaVon, 'Đã duyệt',
          'Xuất bán nhanh tại quầy ' + ordId
        ]);
        var lrPk = pkSh.getLastRow();
        pkSh.getRange(lrPk, 3).setNumberFormat('dd/mm/yyyy');
        pkSh.getRange(lrPk, 9).setNumberFormat('#,##0');
      }

      ordSh.appendRow([
        ordId, ordId, ngayDate, 'DON_LE',
        resolvedPt.id, resolvedPt.ten || 'Khách lẻ', kenhBan, khoId, nvId,
        JSON.stringify(lines), tamTinh, String(payload.ChietKhauID || ''), giamGia,
        tongThanhToan, tongThanhToan, pttt, quyId, 'Hoàn tất', '', pkId,
        String(payload.GhiChu || 'Bán nhanh tại quầy').trim()
      ]);
      var lrOrd = ordSh.getLastRow();
      ordSh.getRange(lrOrd, 3).setNumberFormat('dd/mm/yyyy');
      ordSh.getRange(lrOrd, 11).setNumberFormat('#,##0');
      ordSh.getRange(lrOrd, 13, 1, 3).setNumberFormat('#,##0');

      var txId = genId_('GDIC', getExistingIdSet_(txSh));
      txSh.appendRow([
        txId, ngayDate, ngayDate.getFullYear(), ngayDate.getMonth() + 1,
        'THU', 'Doanh thu bán hàng', resolvedPt.id, resolvedPt.ten || 'Khách lẻ',
        '', 0, 0, tongThanhToan, 'Hoàn tất',
        'Bán nhanh tại quầy ' + ordId + (payload.GhiChu ? (' — ' + payload.GhiChu) : ''),
        quyId, pttt, kenhBan, khoId, nvId, ordId
      ]);
      var lrTx = txSh.getLastRow();
      txSh.getRange(lrTx, 2).setNumberFormat('dd/mm/yyyy');
      txSh.getRange(lrTx, 10, 1, 3).setNumberFormat('#,##0');

      if (!payload.lightweight) {
        refreshProductStockStatuses_(ss);
      }
      return {
        success: true,
        mode: 'PAID_NOW',
        id: ordId,
        txId: txId,
        pkId: pkId,
        message: 'Đã thu tiền ' + ordId + ' (' + pttt + ') và trừ tồn kho xong!',
        data: payload.lightweight ? null : buildInitialDataPayload_(ss)
      };
    } catch (e) {
      return { success: false, message: 'Lỗi thanh toán nhanh tại quầy: ' + e.message };
    }
  });
}

function computeShiftCashSummary_(ss, ngayMo) {
  var startDate = parseVNDate_(ngayMo || new Date());
  var endDate = todayMidnight_();
  var settledTxIds = {};
  var shShift = ss.getSheetByName('DB_CaLamViec');
  if (shShift && shShift.getLastRow() >= 2) {
    var shRows = shShift.getDataRange().getValues();
    for (var i = 1; i < shRows.length; i++) {
      if (String(shRows[i][7] || '') === 'Đã đóng' && shRows[i][19]) {
        try {
          var arr = JSON.parse(String(shRows[i][19]));
          if (Array.isArray(arr)) arr.forEach(function(tid) { settledTxIds[String(tid)] = true; });
        } catch (e) {}
      }
    }
  }
  var thuTienMat = 0, chiTienMat = 0, thuChuyenKhoan = 0;
  var txIds = [];
  var txSh = ss.getSheetByName('DB_GiaoDich');
  if (txSh && txSh.getLastRow() >= 2) {
    var txRows = txSh.getDataRange().getValues();
    for (var t = 1; t < txRows.length; t++) {
      var id = String(txRows[t][0] || '');
      if (!id || settledTxIds[id]) continue;
      var d = parseVNDate_(txRows[t][1]);
      if (d.getTime() < startDate.getTime() || d.getTime() > endDate.getTime()) continue;
      var loai = String(txRows[t][4] || '');
      var amt = Number(txRows[t][11] || 0);
      var pttt = String(txRows[t][15] || '').toLowerCase();
      var quyId = String(txRows[t][14] || '');
      var isCash = pttt.indexOf('tiền mặt') !== -1 || quyId === 'QUYT-800101';
      if (loai === 'THU') {
        if (isCash) thuTienMat += amt;
        else thuChuyenKhoan += amt;
      } else if (loai === 'CHI' && isCash) {
        chiTienMat += amt;
      }
      txIds.push(id);
    }
  }
  return { thuTienMat: thuTienMat, chiTienMat: chiTienMat, thuChuyenKhoan: thuChuyenKhoan, txIds: txIds };
}

function openWorkShift(payload, ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ensureSheetByConfigName_(ss, 'DB_CaLamViec');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_CaLamViec.' };

      if (sh.getLastRow() >= 2) {
        var rows = sh.getDataRange().getValues();
        for (var i = 1; i < rows.length; i++) {
          if (String(rows[i][7] || '') === 'Đang mở') {
            return { success: false, message: 'Đang có ca "' + rows[i][1] + '" chưa đóng. Vui lòng Đóng Ca cũ trước khi Mở Ca mới.' };
          }
        }
      }

      var now = new Date();
      var ngayMo = parseVNDate_((payload && payload.NgayMo) || now);
      var gioMo = String((payload && payload.GioMo) || formatTimeHHMM_(now));
      var id = genId_('SHFT', getExistingIdSet_(sh));
      var maCa = 'CA-' + ngayMo.getFullYear() + pad2_(ngayMo.getMonth() + 1) + pad2_(ngayMo.getDate()) + '-' + id.slice(-3);
      var tienDauCa = Math.max(0, toFiniteNumber_(payload && payload.TienDauCa, 0) || 0);
      var nvId = String((payload && payload.NhanVienMoID) || '');
      var nvName = String((payload && payload.TenNhanVienMo) || 'Quản lý ca');

      sh.appendRow([
        id, maCa, ngayMo, gioMo, nvId, nvName, tienDauCa, 'Đang mở',
        '', '', '', 0, 0, 0, tienDauCa, 0, 0, String((payload && payload.GhiChuBanGiao) || '').trim(), '[]', '[]'
      ]);
      var lr = sh.getLastRow();
      sh.getRange(lr, 3).setNumberFormat('dd/mm/yyyy');
      sh.getRange(lr, 7).setNumberFormat('#,##0');

      return { success: true, id: id, maCa: maCa, message: 'Đã mở ca ' + maCa + ' với tiền đầu ca ' + tienDauCa + 'đ.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi mở ca: ' + e.message };
    }
  });
}

function toggleShiftChecklist(shiftId, itemId, done, byName, ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ensureSheetByConfigName_(ss, 'DB_CaLamViec');
      if (!sh || sh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy DB_CaLamViec.' };
      var rowIdx = findRowById_(sh, shiftId);
      if (rowIdx < 2) return { success: false, message: 'Không tìm thấy ca ' + shiftId };

      var raw = String(sh.getRange(rowIdx, 19).getValue() || '[]');
      var list = [];
      try { list = JSON.parse(raw); } catch (e) { list = []; }
      if (!Array.isArray(list)) list = [];

      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === itemId) { idx = i; break; }
      }
      var entry = { id: itemId, done: Boolean(done), at: formatTimeHHMM_(new Date()), by: String(byName || 'Nhân viên') };
      if (idx !== -1) list[idx] = entry;
      else list.push(entry);

      sh.getRange(rowIdx, 19).setValue(JSON.stringify(list));
      return { success: true, message: done ? 'Đã đánh dấu hoàn thành đầu việc.' : 'Đã bỏ đánh dấu đầu việc.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi cập nhật checklist ca: ' + e.message };
    }
  });
}

function closeWorkShift(shiftId, payload, ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ensureSheetByConfigName_(ss, 'DB_CaLamViec');
      if (!sh || sh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy DB_CaLamViec.' };
      var rowIdx = findRowById_(sh, shiftId);
      if (rowIdx < 2) return { success: false, message: 'Không tìm thấy ca ' + shiftId };

      var r = sh.getRange(rowIdx, 1, 1, 20).getValues()[0];
      if (String(r[7] || '') === 'Đã đóng') {
        return { success: false, message: 'Ca ' + r[1] + ' đã được đóng trước đó.' };
      }
      var tienDauCa = Number(r[6] || 0);
      var summary = computeShiftCashSummary_(ss, r[2]);
      var tienLyThuyet = tienDauCa + summary.thuTienMat - summary.chiTienMat;
      var tienThucTe = Math.max(0, toFiniteNumber_(payload && payload.TienThucTeKet, tienLyThuyet) || 0);
      var chenhLech = tienThucTe - tienLyThuyet;
      var now = new Date();
      var ngayDong = todayMidnight_();
      var gioDong = formatTimeHHMM_(now);
      var nguoiDong = String((payload && payload.NguoiDong) || 'Quản lý ca');
      var ghiChu = String((payload && payload.GhiChuBanGiao) || r[17] || '').trim();

      sh.getRange(rowIdx, 8, 1, 11).setValues([[
        'Đã đóng', ngayDong, gioDong, nguoiDong,
        summary.thuTienMat, summary.chiTienMat, summary.thuChuyenKhoan,
        tienLyThuyet, tienThucTe, chenhLech, ghiChu
      ]]);
      sh.getRange(rowIdx, 20).setValue(JSON.stringify(summary.txIds));
      sh.getRange(rowIdx, 9).setNumberFormat('dd/mm/yyyy');
      sh.getRange(rowIdx, 12, 1, 6).setNumberFormat('#,##0');

      return {
        success: true,
        id: shiftId,
        maCa: String(r[1]),
        chenhLech: chenhLech,
        message: 'Đã chốt Đóng Ca ' + r[1] + (chenhLech === 0 ? ' — Tiền két khớp 100%!' : (' — Chênh lệch két: ' + chenhLech + 'đ')),
        data: buildInitialDataPayload_(ss)
      };
    } catch (e) {
      return { success: false, message: 'Lỗi đóng ca: ' + e.message };
    }
  });
}

function saveChecklistItem(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload || !payload.TenCongViec) return { success: false, message: 'Thiếu tên công việc checklist.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ensureSheetByConfigName_(ss, 'DB_Checklist');
      if (!sh) return { success: false, message: 'Không tìm thấy DB_Checklist.' };

      var existingIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingIdx > 0) ? String(payload.ID) : genId_('CHKL', getExistingIdSet_(sh));
      var row = [
        id,
        String(payload.TenCongViec || '').trim(),
        String(payload.GiaiDoan || 'Đầu ca'),
        String(payload.VaiTroThucHien || 'Nhân viên'),
        payload.BatBuoc === false || payload.BatBuoc === 'false' ? false : true,
        toFiniteNumber_(payload.ThuTu, 10) || 10,
        String(payload.TrangThai || 'Đang áp dụng'),
        String(payload.GhiChu || '').trim()
      ];
      if (existingIdx > 0) {
        sh.getRange(existingIdx, 1, 1, 8).setValues([row]);
      } else {
        sh.appendRow(row);
      }
      return { success: true, id: id, message: existingIdx > 0 ? 'Đã cập nhật checklist.' : 'Đã thêm đầu việc checklist mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu checklist: ' + e.message };
    }
  });
}

function saveOrder(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu đơn hàng trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_DonHang');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_DonHang.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('DHNG', getExistingIdSet_(sh));
      var soDH = String(payload.SoDH || id).trim();
      var ngayDate = parseVNDate_(payload.Ngay || new Date());
      var loaiDH = String(payload.LoaiDH || 'DON_BAN');
      var resolvedPt = resolvePartner_(ss, payload.DoiTacID, payload.TenDoiTac || 'Khách lẻ');

      var lines = [];
      try {
        lines = typeof payload.ChiTietJSON === 'string' ? JSON.parse(payload.ChiTietJSON) : (payload.ChiTietJSON || []);
      } catch (e) { lines = []; }
      if (!Array.isArray(lines) || lines.length === 0) {
        return { success: false, message: 'Đơn hàng phải có ít nhất 1 dòng sản phẩm.' };
      }

      var tamTinh = toFiniteNumber_(payload.TamTinh, NaN);
      if (isNaN(tamTinh) || tamTinh <= 0) {
        tamTinh = lines.reduce(function(s, l) { return s + (Number(l.SoLuong || 0) * Number(l.DonGia || 0)); }, 0);
      }
      var giamGia = Math.max(0, toFiniteNumber_(payload.GiamGia, 0) || 0);
      var tongThanhToan = Math.max(0, tamTinh - giamGia);
      var daThanhToan = Math.min(tongThanhToan, Math.max(0, toFiniteNumber_(payload.DaThanhToan, 0) || 0));

      var hoaDonId = String(payload.HoaDonID || '');
      var phieuKhoId = String(payload.PhieuKhoID || '');
      if (existingRowIdx > 0) {
        var prev = sh.getRange(existingRowIdx, 1, 1, 21).getValues()[0];
        if (!hoaDonId) hoaDonId = String(prev[18] || '');
        if (!phieuKhoId) phieuKhoId = String(prev[19] || '');
      }

      var row = [
        id,
        soDH,
        ngayDate,
        loaiDH,
        resolvedPt.id,
        resolvedPt.ten || 'Khách lẻ',
        String(payload.KenhBan || 'Trực tiếp / B2B'),
        String(payload.KhoID || 'KHOH-810101'),
        String(payload.NhanVienID || ''),
        JSON.stringify(lines),
        tamTinh,
        String(payload.ChietKhauID || ''),
        giamGia,
        tongThanhToan,
        daThanhToan,
        String(payload.PhuongThucTT || 'Chuyển khoản'),
        String(payload.QuyID || 'QUYT-800102'),
        String(payload.TrangThai || (loaiDH === 'BAO_GIA' ? 'Báo giá' : 'Đang xử lý')),
        hoaDonId,
        phieuKhoId,
        String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 21).setValues([row]);
        sh.getRange(existingRowIdx, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(existingRowIdx, 11).setNumberFormat('#,##0');
        sh.getRange(existingRowIdx, 13, 1, 3).setNumberFormat('#,##0');
      } else {
        sh.appendRow(row);
        var lr = sh.getLastRow();
        sh.getRange(lr, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(lr, 11).setNumberFormat('#,##0');
        sh.getRange(lr, 13, 1, 3).setNumberFormat('#,##0');
      }
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật đơn hàng.' : 'Đã tạo đơn hàng mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu đơn hàng: ' + e.message };
    }
  });
}

function convertOrder(orderId, options, ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      var ordSh = ss.getSheetByName('DB_DonHang');
      if (!ordSh || ordSh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy DB_DonHang.' };
      var rowIdx = findRowById_(ordSh, orderId);
      if (rowIdx < 2) return { success: false, message: 'Không tìm thấy đơn hàng ' + orderId };

      var rowVals = ordSh.getRange(rowIdx, 1, 1, 21).getValues()[0];
      var soDH = String(rowVals[1] || orderId);
      var ngayDate = parseVNDate_(rowVals[2] || new Date());
      var loaiDH = String(rowVals[3] || 'DON_BAN');
      var doiTacId = String(rowVals[4] || '');
      var tenDoiTac = String(rowVals[5] || 'Khách lẻ');
      var kenhBan = String(rowVals[6] || 'Trực tiếp / B2B');
      var khoId = String(rowVals[7] || 'KHOH-810101');
      var nhanVienId = String(rowVals[8] || '');
      var linesJson = String(rowVals[9] || '[]');
      var tongThanhToan = Number(rowVals[13] || 0);
      var daThanhToan = Number(rowVals[14] || 0);
      var pttt = String(rowVals[15] || 'Chuyển khoản');
      var quyId = String(rowVals[16] || 'QUYT-800102');
      var trangThai = String(rowVals[17] || '').trim();
      var hoaDonId = String(rowVals[18] || '');
      var phieuKhoId = String(rowVals[19] || '');

      var opts = options || {};
      var isPurchase = loaiDH === 'DON_NHAP';

      var txSh = ss.getSheetByName('DB_GiaoDich');
      var expectedTxLoai = isPurchase ? 'CHI' : 'THU';
      var existingTxTotal = 0;
      if (txSh && txSh.getLastRow() >= 2) {
        var txVals = txSh.getDataRange().getValues();
        for (var t = 1; t < txVals.length; t++) {
          if (String(txVals[t][19] || '').trim() === String(orderId) && String(txVals[t][4] || '') === expectedTxLoai) {
            existingTxTotal += Number(txVals[t][11] || 0);
          }
        }
      }

      if ((loaiDH === 'DON_LE' && trangThai === 'Hoàn tất' && !hoaDonId) || (trangThai === 'Hoàn tất' && !hoaDonId && existingTxTotal > 0)) {
        return { success: false, message: 'Đơn hàng ' + soDH + ' đã hoàn tất và ghi nhận sổ Thu/Chi, không thể chuyển đổi trùng.' };
      }

      if (loaiDH === 'BAO_GIA' && opts.promoteToOrder !== false) {
        loaiDH = 'DON_BAN';
        ordSh.getRange(rowIdx, 4).setValue('DON_BAN');
      }

      // 1. Tạo hóa đơn công nợ nếu chưa có
      if (!hoaDonId && opts.createInvoice !== false) {
        var invShName = isPurchase ? 'DB_HoaDonNCC' : 'DB_HoaDonKH';
        var invSh = ss.getSheetByName(invShName);
        if (invSh) {
          ensureSheetHeadersLen_(invSh, isPurchase
            ? ['ID', 'SoHD', 'NgayXuat', 'Nam', 'Thang', 'PhanLoai', 'NccID', 'TenNCC', 'HanMucNo', 'HanNgay', 'SoTienPhaiTra', 'DaTra', 'ConLai', 'HanThanhToan', 'TinhTrang', 'GhiChu', 'DonHangID', 'NhanVienID', 'QuyID']
            : ['ID', 'SoHD', 'NgayXuat', 'Nam', 'Thang', 'PhanLoai', 'KhachHangID', 'TenKhachHang', 'SoTienDuKien', 'HanNgay', 'HanThanhToan', 'DaThu', 'ConLai', 'TinhTrang', 'GhiChu', 'DonHangID', 'NhanVienID', 'QuyID']);
          hoaDonId = genId_(isPurchase ? 'HDNC' : 'HDKH', getExistingIdSet_(invSh));
          var hanNgay = 15;
          var hanTT = new Date(ngayDate.getFullYear(), ngayDate.getMonth(), ngayDate.getDate() + hanNgay);
          var rem = Math.max(0, tongThanhToan - daThanhToan);
          var st = computeInvoiceStatus_(tongThanhToan, daThanhToan, hanTT);
          var soHD = (isPurchase ? 'PN-' : 'HD-') + soDH;
          if (isPurchase) {
            invSh.appendRow([hoaDonId, soHD, ngayDate, ngayDate.getFullYear(), ngayDate.getMonth() + 1, 'Chi phí mua hàng', doiTacId, tenDoiTac, 0, hanNgay, tongThanhToan, daThanhToan, rem, hanTT, st, 'Chuyển từ đơn ' + soDH, orderId, nhanVienId, quyId]);
            var lrN = invSh.getLastRow();
            invSh.getRange(lrN, 3).setNumberFormat('dd/mm/yyyy');
            invSh.getRange(lrN, 14).setNumberFormat('dd/mm/yyyy');
            invSh.getRange(lrN, 11, 1, 3).setNumberFormat('#,##0');
          } else {
            invSh.appendRow([hoaDonId, soHD, ngayDate, ngayDate.getFullYear(), ngayDate.getMonth() + 1, 'Doanh thu bán hàng', doiTacId, tenDoiTac, tongThanhToan, hanNgay, hanTT, daThanhToan, rem, st, 'Chuyển từ đơn ' + soDH, orderId, nhanVienId, quyId]);
            var lrK = invSh.getLastRow();
            invSh.getRange(lrK, 3).setNumberFormat('dd/mm/yyyy');
            invSh.getRange(lrK, 11).setNumberFormat('dd/mm/yyyy');
            invSh.getRange(lrK, 9).setNumberFormat('#,##0');
            invSh.getRange(lrK, 12, 1, 2).setNumberFormat('#,##0');
          }
          // Ghi thu/chi phần còn chưa hạch toán (chống ghi trùng DB_GiaoDich)
          var amountToPost = Math.max(0, daThanhToan - existingTxTotal);
          if (amountToPost > 0 && txSh) {
            var txId = genId_('GDIC', getExistingIdSet_(txSh));
            txSh.appendRow([
              txId, ngayDate, ngayDate.getFullYear(), ngayDate.getMonth() + 1,
              expectedTxLoai,
              isPurchase ? 'Chi phí mua hàng' : 'Doanh thu bán hàng',
              doiTacId, tenDoiTac, '', 0, 0, amountToPost, 'Hoàn tất',
              'Thanh toán đơn ' + soDH + ' [' + hoaDonId + ']',
              quyId, pttt, kenhBan, khoId, nhanVienId, orderId
            ]);
            var lrTx = txSh.getLastRow();
            txSh.getRange(lrTx, 2).setNumberFormat('dd/mm/yyyy');
            txSh.getRange(lrTx, 10, 1, 3).setNumberFormat('#,##0');
          }
        }
      }

      // 2. Tạo phiếu xuất/nhập kho nếu chưa có
      if (!phieuKhoId && opts.createStockSlip !== false) {
        var pkSh = ss.getSheetByName('DB_PhieuKho');
        if (pkSh) {
          phieuKhoId = genId_('PKHO', getExistingIdSet_(pkSh));
          var loaiPhieu = isPurchase ? 'NHAP' : 'XUAT';
          var spList = readSheetObjects_(ss.getSheetByName('DB_SanPham'));
          var lines = [];
          try { lines = JSON.parse(linesJson); } catch (e) { lines = []; }
          var stockLines = lines.map(function(l) {
            var sp = spList.filter(function(p) { return p.MaSP === l.MaSP; })[0];
            var giaVon = sp ? Number(sp.GiaVon || 0) : Number(l.DonGia || 0);
            return { MaSP: l.MaSP, TenSP: l.TenSP, SoLuong: Number(l.SoLuong || 0), DonGia: giaVon };
          });
          var tongGiaTri = stockLines.reduce(function(s, l) { return s + (l.SoLuong * l.DonGia); }, 0);
          pkSh.appendRow([
            phieuKhoId, (isPurchase ? 'PNK-' : 'PXK-') + soDH, ngayDate, loaiPhieu,
            khoId, doiTacId, nhanVienId, JSON.stringify(stockLines), tongGiaTri, 'Đã duyệt',
            'Tự động sinh từ đơn ' + soDH
          ]);
          var lrPk = pkSh.getLastRow();
          pkSh.getRange(lrPk, 3).setNumberFormat('dd/mm/yyyy');
          pkSh.getRange(lrPk, 9).setNumberFormat('#,##0');
          refreshProductStockStatuses_(ss);
        }
      }

      ordSh.getRange(rowIdx, 18, 1, 3).setValues([['Hoàn tất', hoaDonId, phieuKhoId]]);
      refreshProductStockStatuses_(ss);
      return { success: true, message: 'Đã chuyển đơn ' + soDH + ' sang Hóa đơn, Phiếu kho & Sổ Thu Chi.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi chuyển đổi đơn hàng: ' + e.message };
    }
  });
}

function saveInvoice(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu hóa đơn trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var isKH = payload.target === 'KH';
      var sh = ss.getSheetByName(isKH ? 'DB_HoaDonKH' : 'DB_HoaDonNCC');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet hóa đơn.' };
      ensureSheetHeadersLen_(sh, isKH
        ? ['ID', 'SoHD', 'NgayXuat', 'Nam', 'Thang', 'PhanLoai', 'KhachHangID', 'TenKhachHang', 'SoTienDuKien', 'HanNgay', 'HanThanhToan', 'DaThu', 'ConLai', 'TinhTrang', 'GhiChu', 'DonHangID', 'NhanVienID', 'QuyID']
        : ['ID', 'SoHD', 'NgayXuat', 'Nam', 'Thang', 'PhanLoai', 'NccID', 'TenNCC', 'HanMucNo', 'HanNgay', 'SoTienPhaiTra', 'DaTra', 'ConLai', 'HanThanhToan', 'TinhTrang', 'GhiChu', 'DonHangID', 'NhanVienID', 'QuyID']);

      var rawTotal = payload.TongTien !== undefined ? payload.TongTien : payload.SoTien;
      var total = toFiniteNumber_(rawTotal, NaN);
      if (isNaN(total) || !isFinite(total) || total <= 0) {
        return { success: false, message: 'Tổng tiền hóa đơn phải lớn hơn 0.' };
      }

      var resolvedPartner = resolvePartner_(ss, payload.DoiTacID || payload.KhachHangID || payload.NccID, payload.TenDoiTac || payload.TenKhachHang || payload.TenNCC);
      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_(isKH ? 'HDKH' : 'HDNC', getExistingIdSet_(sh));
      var soHD = String(payload.SoHD || id).trim();

      var existingPaid = 0;
      var existingHanNgay = 15;
      if (existingRowIdx > 0) {
        var existingInvVals = sh.getRange(existingRowIdx, 1, 1, isKH ? 15 : 16).getValues()[0];
        existingPaid = Number(existingInvVals[11] || 0);
        existingHanNgay = Number(existingInvVals[9] || 15);
        if (total < existingPaid) {
          return { success: false, message: 'Tổng tiền hóa đơn (' + total + ') không được nhỏ hơn số đã thanh toán (' + existingPaid + ').' };
        }
      }

      var hasHanNgay = payload.HanNgay !== undefined && payload.HanNgay !== null && String(payload.HanNgay).trim() !== '';
      var hanNgay = hasHanNgay ? toFiniteNumber_(payload.HanNgay, NaN) : (existingRowIdx > 0 ? existingHanNgay : 15);
      if (isNaN(hanNgay) || hanNgay < 0) return { success: false, message: 'Số ngày hạn thanh toán không hợp lệ.' };

      var ngayXuatDate = parseVNDate_(payload.NgayXuat || new Date());
      var hanTTDate = payload.HanThanhToan
        ? parseVNDate_(payload.HanThanhToan)
        : new Date(ngayXuatDate.getFullYear(), ngayXuatDate.getMonth(), ngayXuatDate.getDate() + hanNgay);

      var thang = ngayXuatDate.getMonth() + 1;
      var nam = ngayXuatDate.getFullYear();

      var paid;
      if (existingRowIdx > 0) {
        paid = existingPaid;
      } else {
        var paidInput = toFiniteNumber_(payload.DaThanhToan, 0);
        if (isNaN(paidInput) || !isFinite(paidInput) || paidInput < 0) {
          return { success: false, message: 'Số tiền đã thanh toán ban đầu không hợp lệ.' };
        }
        paid = Math.min(total, paidInput);
      }

      var rem = Math.max(0, total - paid);
      var status = computeInvoiceStatus_(total, paid, hanTTDate);
      var phanLoai = payload.PhanLoai || (isKH ? 'Doanh thu bán hàng' : 'Chi phí mua hàng');
      var ghiChu = String(payload.GhiChu || '');
      var donHangId = String(payload.DonHangID || '');
      var nhanVienId = String(payload.NhanVienID || '');
      var quyId = String(payload.QuyID || 'QUYT-800102');

      if (isKH) {
        var rowKH = [id, soHD, ngayXuatDate, nam, thang, phanLoai, resolvedPartner.id, resolvedPartner.ten, total, hanNgay, hanTTDate, paid, rem, status, ghiChu, donHangId, nhanVienId, quyId];
        if (existingRowIdx > 0) {
          sh.getRange(existingRowIdx, 1, 1, 18).setValues([rowKH]);
          sh.getRange(existingRowIdx, 3).setNumberFormat('dd/mm/yyyy');
          sh.getRange(existingRowIdx, 11).setNumberFormat('dd/mm/yyyy');
          sh.getRange(existingRowIdx, 9).setNumberFormat('#,##0');
          sh.getRange(existingRowIdx, 12, 1, 2).setNumberFormat('#,##0');
        } else {
          sh.appendRow(rowKH);
          var lrKH = sh.getLastRow();
          sh.getRange(lrKH, 3).setNumberFormat('dd/mm/yyyy');
          sh.getRange(lrKH, 11).setNumberFormat('dd/mm/yyyy');
          sh.getRange(lrKH, 9).setNumberFormat('#,##0');
          sh.getRange(lrKH, 12, 1, 2).setNumberFormat('#,##0');
        }
      } else {
        var hanMucNo = toFiniteNumber_(payload.HanMucNo !== undefined ? payload.HanMucNo : (resolvedPartner.hanMucNo || 0), 0);
        if (isNaN(hanMucNo) || hanMucNo < 0) return { success: false, message: 'Hạn mức nợ không hợp lệ.' };
        var rowNCC = [id, soHD, ngayXuatDate, nam, thang, phanLoai, resolvedPartner.id, resolvedPartner.ten, hanMucNo, hanNgay, total, paid, rem, hanTTDate, status, ghiChu, donHangId, nhanVienId, quyId];
        if (existingRowIdx > 0) {
          sh.getRange(existingRowIdx, 1, 1, 19).setValues([rowNCC]);
          sh.getRange(existingRowIdx, 3).setNumberFormat('dd/mm/yyyy');
          sh.getRange(existingRowIdx, 14).setNumberFormat('dd/mm/yyyy');
          sh.getRange(existingRowIdx, 9).setNumberFormat('#,##0');
          sh.getRange(existingRowIdx, 11, 1, 3).setNumberFormat('#,##0');
        } else {
          sh.appendRow(rowNCC);
          var lrNCC = sh.getLastRow();
          sh.getRange(lrNCC, 3).setNumberFormat('dd/mm/yyyy');
          sh.getRange(lrNCC, 14).setNumberFormat('dd/mm/yyyy');
          sh.getRange(lrNCC, 9).setNumberFormat('#,##0');
          sh.getRange(lrNCC, 11, 1, 3).setNumberFormat('#,##0');
        }
      }

      if (existingRowIdx <= 0 && paid > 0) {
        var txSh = ss.getSheetByName('DB_GiaoDich');
        if (txSh) {
          var txId = genId_('GDIC', getExistingIdSet_(txSh));
          txSh.appendRow([
            txId, ngayXuatDate, nam, thang, isKH ? 'THU' : 'CHI',
            isKH ? 'Thu công nợ KH' : 'Trả nợ NCC', resolvedPartner.id, resolvedPartner.ten,
            '', 0, 0, paid, 'Hoàn tất', 'Thanh toán hóa đơn ' + soHD + ' [' + id + ']',
            quyId, String(payload.PhuongThucTT || 'Chuyển khoản'), 'Trực tiếp / B2B', '', nhanVienId, donHangId
          ]);
          var lrTx = txSh.getLastRow();
          txSh.getRange(lrTx, 2).setNumberFormat('dd/mm/yyyy');
          txSh.getRange(lrTx, 10, 1, 3).setNumberFormat('#,##0');
        }
      }

      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật hóa đơn.' : 'Đã lưu hóa đơn công nợ.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu hóa đơn: ' + e.message };
    }
  });
}

function payInvoice(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload || !payload.ID) return { success: false, message: 'Thiếu mã hóa đơn.' };
      var ss = getTargetSpreadsheet_(ssId);
      var isKH = payload.target === 'KH' || String(payload.ID).indexOf('HDKH-') === 0;
      var sh = ss.getSheetByName(isKH ? 'DB_HoaDonKH' : 'DB_HoaDonNCC');
      if (!sh || sh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy dữ liệu hóa đơn.' };

      var values = sh.getDataRange().getValues();
      var rawAmt = payload.amount !== undefined ? payload.amount : payload.SoTien;
      var amount = toFiniteNumber_(rawAmt, NaN);
      if (isNaN(amount) || !isFinite(amount) || amount <= 0) {
        return { success: false, message: 'Số tiền thanh toán phải là số hợp lệ lớn hơn 0.' };
      }

      var foundIdx = -1;
      var partnerId = '';
      var partnerName = '';
      var soHD = '';
      var newPaid = 0;
      var newRem = 0;
      var newStatus = '';

      for (var i = 1; i < values.length; i++) {
        if (String(values[i][0]) === String(payload.ID)) {
          foundIdx = i + 1;
          var totalCol = isKH ? 8 : 10;
          var paidCol = 11;
          var remCol = 12;
          var dueCol = isKH ? 10 : 13;
          var statusCol = isKH ? 13 : 14;

          soHD = String(values[i][1] || '');
          partnerId = String(values[i][6] || '');
          partnerName = String(values[i][7] || '');
          var total = Number(values[i][totalCol] || 0);
          var currentPaid = Number(values[i][paidCol] || 0);
          var currentRem = Math.max(0, total - currentPaid);

          if (currentRem <= 0) return { success: false, message: 'Hóa đơn ' + soHD + ' đã được thanh toán hết.' };
          if (amount > currentRem) return { success: false, message: 'Số tiền thanh toán (' + amount + ') vượt quá số còn lại (' + currentRem + ').' };

          newPaid = currentPaid + amount;
          newRem = Math.max(0, total - newPaid);
          newStatus = computeInvoiceStatus_(total, newPaid, values[i][dueCol]);

          sh.getRange(foundIdx, paidCol + 1, 1, 2).setValues([[newPaid, newRem]]);
          sh.getRange(foundIdx, statusCol + 1).setValue(newStatus);
          sh.getRange(foundIdx, paidCol + 1, 1, 2).setNumberFormat('#,##0');
          break;
        }
      }

      if (foundIdx === -1) return { success: false, message: 'Không tìm thấy hóa đơn mã ' + payload.ID };
      if (!partnerId && partnerName) partnerId = resolvePartner_(ss, '', partnerName).id;

      var txSh = ss.getSheetByName('DB_GiaoDich');
      var payDate = parseVNDate_(payload.ngay || payload.Ngay || new Date());
      var extraNote = payload.ghiChu || payload.GhiChu ? (' — ' + (payload.ghiChu || payload.GhiChu)) : '';
      var note = 'Thanh toán hóa đơn ' + soHD + ' [' + payload.ID + ']' + extraNote;
      var txId = genId_('GDIC', getExistingIdSet_(txSh));

      txSh.appendRow([
        txId, payDate, payDate.getFullYear(), payDate.getMonth() + 1,
        isKH ? 'THU' : 'CHI', isKH ? 'Thu công nợ KH' : 'Trả nợ NCC',
        partnerId, partnerName, '', 0, 0, amount, 'Hoàn tất', note,
        String(payload.QuyID || 'QUYT-800102'),
        String(payload.PhuongThucTT || 'Chuyển khoản'),
        'Trực tiếp / B2B', '', String(payload.NhanVienID || ''), ''
      ]);
      var lastTxRow = txSh.getLastRow();
      txSh.getRange(lastTxRow, 2).setNumberFormat('dd/mm/yyyy');
      txSh.getRange(lastTxRow, 10, 1, 3).setNumberFormat('#,##0');

      return { success: true, id: txId, message: 'Đã ghi nhận thanh toán và đồng bộ Sổ Thu Chi & Quỹ.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi thanh toán hóa đơn: ' + e.message };
    }
  });
}

function saveProduct(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu sản phẩm trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_SanPham');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_SanPham.' };
      ensureSheetHeadersLen_(sh, ['ID', 'MaSP', 'TenSP', 'DVT', 'TonDau', 'GiaVon', 'GiaBan', 'CanhBaoTon', 'TrangThai', 'NhomSP', 'KhoMacDinh']);

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('SPAM', getExistingIdSet_(sh));
      var maSP = String(payload.MaSP || id).trim();
      var tenSP = String(payload.TenSP || '').trim();
      if (!tenSP) return { success: false, message: 'Tên sản phẩm không được để trống.' };

      if (sh.getLastRow() >= 2) {
        var spAllVals = sh.getDataRange().getValues();
        var maLower = maSP.toLowerCase();
        for (var d = 1; d < spAllVals.length; d++) {
          var rowId = String(spAllVals[d][0] || '').trim();
          var rowMa = String(spAllVals[d][1] || '').trim().toLowerCase();
          if (rowMa && rowMa === maLower && rowId !== id) {
            return { success: false, message: 'Mã sản phẩm "' + maSP + '" đã tồn tại. Vui lòng dùng mã khác.' };
          }
        }
      }

      var dvt = String(payload.DVT || 'Cái').trim();
      var tonDau = toFiniteNumber_(payload.TonDau, 0);
      var giaVon = toFiniteNumber_(payload.GiaVon !== undefined ? payload.GiaVon : payload.GiaNhap, 0);
      var giaBan = toFiniteNumber_(payload.GiaBan, 0);
      if (isNaN(tonDau)) return { success: false, message: 'Tồn đầu kỳ không hợp lệ.' };
      if (isNaN(giaVon) || giaVon < 0) return { success: false, message: 'Giá vốn không hợp lệ.' };
      if (isNaN(giaBan) || giaBan < 0) return { success: false, message: 'Giá bán không hợp lệ.' };

      var hasCanhBao = payload.CanhBaoTon !== undefined && payload.CanhBaoTon !== null && String(payload.CanhBaoTon).trim() !== '';
      var canhBaoTon = hasCanhBao ? toFiniteNumber_(payload.CanhBaoTon, NaN) : 5;
      var nhomSP = String(payload.NhomSP || 'Hàng hóa chủ lực').trim();
      var khoMacDinh = String(payload.KhoMacDinh || 'KHOH-810101').trim();

      if (existingRowIdx > 0) {
        var prevRow = sh.getRange(existingRowIdx, 1, 1, 11).getValues()[0];
        var oldMaSP = String(prevRow[1] || '').trim();
        if (!payload.DVT) dvt = String(prevRow[3] || 'Cái');
        if (!hasCanhBao) {
          canhBaoTon = toFiniteNumber_(prevRow[7], 5);
          if (isNaN(canhBaoTon)) canhBaoTon = 5;
        }
        if (isNaN(canhBaoTon) || canhBaoTon < 0) return { success: false, message: 'Ngưỡng cảnh báo tồn không hợp lệ.' };

        sh.getRange(existingRowIdx, 1, 1, 11).setValues([[id, maSP, tenSP, dvt, tonDau, giaVon, giaBan, canhBaoTon, 'Còn tồn', nhomSP, khoMacDinh]]);
        sh.getRange(existingRowIdx, 5, 1, 4).setNumberFormat('#,##0');

        if (oldMaSP && oldMaSP !== maSP) {
          var txSh = ss.getSheetByName('DB_GiaoDich');
          if (txSh && txSh.getLastRow() >= 2) {
            var txVals = txSh.getDataRange().getValues();
            for (var i = 1; i < txVals.length; i++) {
              if (String(txVals[i][8] || '').trim() === oldMaSP) txSh.getRange(i + 1, 9).setValue(maSP);
            }
          }
          cascadeMaSpInJsonCol_(ss, 'DB_DonHang', 9, oldMaSP, maSP, tenSP);
          cascadeMaSpInJsonCol_(ss, 'DB_PhieuKho', 7, oldMaSP, maSP, tenSP);
        }
      } else {
        if (isNaN(canhBaoTon) || canhBaoTon < 0) return { success: false, message: 'Ngưỡng cảnh báo tồn không hợp lệ.' };
        sh.appendRow([id, maSP, tenSP, dvt, tonDau, giaVon, giaBan, canhBaoTon, 'Còn tồn', nhomSP, khoMacDinh]);
        sh.getRange(sh.getLastRow(), 5, 1, 4).setNumberFormat('#,##0');
      }

      refreshProductStockStatuses_(ss);
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu sản phẩm: ' + e.message };
    }
  });
}

function saveStockSlip(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu phiếu kho trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_PhieuKho');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_PhieuKho.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('PKHO', getExistingIdSet_(sh));
      var soPhieu = String(payload.SoPhieu || id).trim();
      var ngayDate = parseVNDate_(payload.Ngay || new Date());
      var loaiPhieu = String(payload.LoaiPhieu || 'KIEM_KE');

      var lines = [];
      try {
        lines = typeof payload.ChiTietJSON === 'string' ? JSON.parse(payload.ChiTietJSON) : (payload.ChiTietJSON || []);
      } catch (e) { lines = []; }
      if (!Array.isArray(lines) || lines.length === 0) {
        return { success: false, message: 'Phiếu kho phải có ít nhất 1 dòng hàng hóa.' };
      }

      var tongGiaTri = lines.reduce(function(s, l) {
        var qty = (loaiPhieu === 'DIEU_CHINH' && l.ChenhLech !== undefined) ? Math.abs(Number(l.ChenhLech || 0)) : Math.abs(Number(l.SoLuong || 0));
        return s + (qty * Number(l.DonGia || 0));
      }, 0);

      var row = [
        id,
        soPhieu,
        ngayDate,
        loaiPhieu,
        String(payload.KhoID || 'KHOH-810101'),
        String(payload.DoiTacID || ''),
        String(payload.NhanVienID || ''),
        JSON.stringify(lines),
        tongGiaTri,
        String(payload.TrangThai || 'Đã duyệt'),
        String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 11).setValues([row]);
        sh.getRange(existingRowIdx, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(existingRowIdx, 9).setNumberFormat('#,##0');
      } else {
        sh.appendRow(row);
        var lr = sh.getLastRow();
        sh.getRange(lr, 3).setNumberFormat('dd/mm/yyyy');
        sh.getRange(lr, 9).setNumberFormat('#,##0');
      }

      refreshProductStockStatuses_(ss);
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật phiếu kho.' : 'Đã lưu phiếu kho & cập nhật tồn kho.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu phiếu kho: ' + e.message };
    }
  });
}

function saveRecurringCost(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu chi phí định kỳ trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_ChiPhiDinhKy');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_ChiPhiDinhKy.' };

      var ten = String(payload.TenChiPhi || '').trim();
      if (!ten) return { success: false, message: 'Tên khoản chi định kỳ / lương không được để trống.' };
      var soTien = toFiniteNumber_(payload.SoTien, NaN);
      if (isNaN(soTien) || soTien <= 0) return { success: false, message: 'Số tiền phải lớn hơn 0.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('CPDK', getExistingIdSet_(sh));
      var ngayDenHan = parseVNDate_(payload.NgayDenHan || new Date());
      var lanGhiCuoi = payload.LanGhiCuoi ? parseVNDate_(payload.LanGhiCuoi) : '';

      var row = [
        id,
        ten,
        String(payload.LoaiChiPhi || 'DINH_KY'),
        String(payload.HangMuc || 'Chi phí khác'),
        soTien,
        String(payload.ChuKy || 'Hàng tháng'),
        ngayDenHan,
        String(payload.QuyID || 'QUYT-800102'),
        String(payload.NhanVienID || ''),
        lanGhiCuoi,
        String(payload.TrangThai || 'Đang áp dụng'),
        String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 12).setValues([row]);
        sh.getRange(existingRowIdx, 5).setNumberFormat('#,##0');
        sh.getRange(existingRowIdx, 7).setNumberFormat('dd/mm/yyyy');
        sh.getRange(existingRowIdx, 10).setNumberFormat('dd/mm/yyyy');
      } else {
        sh.appendRow(row);
        var lr = sh.getLastRow();
        sh.getRange(lr, 5).setNumberFormat('#,##0');
        sh.getRange(lr, 7).setNumberFormat('dd/mm/yyyy');
        sh.getRange(lr, 10).setNumberFormat('dd/mm/yyyy');
      }
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật lịch chi.' : 'Đã thêm khoản chi định kỳ / lương.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu chi phí định kỳ: ' + e.message };
    }
  });
}

function postRecurringCost(id, ssId) {
  return withScriptLock_(function() {
    try {
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_ChiPhiDinhKy');
      if (!sh || sh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy DB_ChiPhiDinhKy.' };
      var rowIdx = findRowById_(sh, id);
      if (rowIdx < 2) return { success: false, message: 'Không tìm thấy khoản chi ' + id };

      var r = sh.getRange(rowIdx, 1, 1, 12).getValues()[0];
      var ten = String(r[1] || '');
      var hangMuc = String(r[3] || 'Chi phí khác');
      var soTien = Number(r[4] || 0);
      var quyId = String(r[7] || 'QUYT-800102');
      var nvId = String(r[8] || '');
      var due = parseVNDate_(r[6] || new Date());
      var today = todayMidnight_();

      var txSh = ss.getSheetByName('DB_GiaoDich');
      if (!txSh) return { success: false, message: 'Không tìm thấy DB_GiaoDich.' };
      var txId = genId_('GDIC', getExistingIdSet_(txSh));
      txSh.appendRow([
        txId, today, today.getFullYear(), today.getMonth() + 1,
        'CHI', hangMuc, '', ten, '', 0, 0, soTien, 'Hoàn tất',
        'Ghi chi định kỳ [' + id + '] - ' + ten,
        quyId, 'Chuyển khoản', 'Nội bộ', '', nvId, ''
      ]);
      var lrTx = txSh.getLastRow();
      txSh.getRange(lrTx, 2).setNumberFormat('dd/mm/yyyy');
      txSh.getRange(lrTx, 10, 1, 3).setNumberFormat('#,##0');

      var nextDue = new Date(due.getFullYear(), due.getMonth() + 1, due.getDate());
      sh.getRange(rowIdx, 7).setValue(nextDue).setNumberFormat('dd/mm/yyyy');
      sh.getRange(rowIdx, 10).setValue(today).setNumberFormat('dd/mm/yyyy');

      return { success: true, id: txId, message: 'Đã ghi sổ CHI (' + ten + ') & dời kỳ hạn tiếp theo.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi ghi chi định kỳ: ' + e.message };
    }
  });
}

function saveDiscount(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu chiết khấu trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_ChietKhau');
      if (!sh) return { success: false, message: 'Không tìm thấy DB_ChietKhau.' };

      var ten = String(payload.TenChuongTrinh || '').trim();
      if (!ten) return { success: false, message: 'Tên chương trình chiết khấu không được để trống.' };
      var giaTri = toFiniteNumber_(payload.GiaTri, 0);
      var donToiThieu = toFiniteNumber_(payload.DonToiThieu, 0);
      if (isNaN(giaTri) || giaTri < 0) return { success: false, message: 'Giá trị chiết khấu không hợp lệ.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('CHKH', getExistingIdSet_(sh));
      var maCK = String(payload.MaCK || id).trim();
      var startD = parseVNDate_(payload.NgayBatDau || new Date());
      var endD = parseVNDate_(payload.NgayKetThuc || new Date());

      var row = [
        id, maCK, ten,
        String(payload.LoaiApDung || 'DON_HANG'),
        String(payload.GiaTriLoai || 'PERCENT'),
        giaTri,
        isNaN(donToiThieu) ? 0 : donToiThieu,
        startD, endD,
        String(payload.TrangThai || 'Đang áp dụng'),
        String(payload.GhiChu || '').trim()
      ];

      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 11).setValues([row]);
        sh.getRange(existingRowIdx, 6, 1, 2).setNumberFormat('#,##0');
        sh.getRange(existingRowIdx, 8, 1, 2).setNumberFormat('dd/mm/yyyy');
      } else {
        sh.appendRow(row);
        var lr = sh.getLastRow();
        sh.getRange(lr, 6, 1, 2).setNumberFormat('#,##0');
        sh.getRange(lr, 8, 1, 2).setNumberFormat('dd/mm/yyyy');
      }
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật chiết khấu.' : 'Đã thêm chính sách chiết khấu.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu chiết khấu: ' + e.message };
    }
  });
}

function savePartner(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu đối tác trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_DoiTac');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_DoiTac.' };
      ensureSheetHeadersLen_(sh, ['ID', 'Loai', 'Ten', 'SDT', 'HanMucNo', 'GhiChu', 'Email', 'DiaChi', 'MST', 'NhomDT']);

      var loai = payload.Loai === 'NCC' ? 'NCC' : 'KH';
      var prefix = loai === 'NCC' ? 'NCCP' : 'KHNG';
      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_(prefix, getExistingIdSet_(sh));
      var ten = String(payload.Ten || '').trim();
      if (!ten) return { success: false, message: 'Tên đối tác không được để trống.' };

      var hanMucNo = toFiniteNumber_(payload.HanMucNo, 0);
      if (isNaN(hanMucNo) || hanMucNo < 0) return { success: false, message: 'Hạn mức nợ không hợp lệ.' };

      var row = [
        id, loai, ten, String(payload.SDT || '').trim(), hanMucNo, String(payload.GhiChu || '').trim(),
        String(payload.Email || '').trim(), String(payload.DiaChi || '').trim(),
        String(payload.MST || '').trim(), String(payload.NhomDT || (loai === 'KH' ? 'Khách lẻ' : 'NCC chính')).trim()
      ];

      if (existingRowIdx > 0) {
        var oldTen = String(sh.getRange(existingRowIdx, 3).getValue() || '').trim();
        sh.getRange(existingRowIdx, 1, 1, 10).setValues([row]);
        sh.getRange(existingRowIdx, 5).setNumberFormat('#,##0');
        if (oldTen && oldTen !== ten) cascadePartnerName_(ss, id, oldTen, ten);
      } else {
        sh.appendRow(row);
        sh.getRange(sh.getLastRow(), 5).setNumberFormat('#,##0');
      }

      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật đối tác.' : 'Đã thêm đối tác mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu đối tác: ' + e.message };
    }
  });
}

function cascadePartnerName_(ss, partnerId, oldName, newName) {
  var txSh = ss.getSheetByName('DB_GiaoDich');
  if (txSh && txSh.getLastRow() >= 2) {
    var txVals = txSh.getDataRange().getValues();
    for (var i = 1; i < txVals.length; i++) {
      var txPtId = String(txVals[i][6] || '').trim();
      var txPtName = String(txVals[i][7] || '').trim();
      if (txPtId === partnerId || (!txPtId && txPtName === oldName)) {
        txSh.getRange(i + 1, 8).setValue(newName);
        if (!txPtId) txSh.getRange(i + 1, 7).setValue(partnerId);
      }
    }
  }
  ['DB_HoaDonKH', 'DB_HoaDonNCC'].forEach(function(invSheetName) {
    var invSh = ss.getSheetByName(invSheetName);
    if (invSh && invSh.getLastRow() >= 2) {
      var invVals = invSh.getDataRange().getValues();
      for (var k = 1; k < invVals.length; k++) {
        var invPtId = String(invVals[k][6] || '').trim();
        var invPtName = String(invVals[k][7] || '').trim();
        if (invPtId === partnerId || (!invPtId && invPtName === oldName)) {
          invSh.getRange(k + 1, 8).setValue(newName);
          if (!invPtId) invSh.getRange(k + 1, 7).setValue(partnerId);
        }
      }
    }
  });
  var ordSh = ss.getSheetByName('DB_DonHang');
  if (ordSh && ordSh.getLastRow() >= 2) {
    var ordVals = ordSh.getDataRange().getValues();
    for (var m = 1; m < ordVals.length; m++) {
      if (String(ordVals[m][4] || '').trim() === partnerId) {
        ordSh.getRange(m + 1, 6).setValue(newName);
      }
    }
  }
}

function saveCategory(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu danh mục trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_DanhMuc');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_DanhMuc.' };
      ensureSheetHeadersLen_(sh, ['ID', 'Loai', 'TenHangMuc', 'GhiChu', 'MaCode']);

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('DMUC', getExistingIdSet_(sh));
      var allowedTypes = ['THU', 'CHI', 'DVT', 'NHOM_SP', 'HTTT', 'KENH_BAN'];
      var loai = allowedTypes.indexOf(String(payload.Loai || '')) !== -1 ? String(payload.Loai) : 'THU';
      var tenHM = String(payload.TenHangMuc || '').trim();
      if (!tenHM) return { success: false, message: 'Tên mục danh mục không được để trống.' };

      var ghiChu = String(payload.GhiChu !== undefined ? payload.GhiChu : (payload.MoTa || '')).trim();
      var maCode = String(payload.MaCode || id).trim();
      var row = [id, loai, tenHM, ghiChu, maCode];

      if (existingRowIdx > 0) {
        var oldRow = sh.getRange(existingRowIdx, 1, 1, 4).getValues()[0];
        var oldLoai = String(oldRow[1] || '');
        var oldTenHM = String(oldRow[2] || '').trim();
        sh.getRange(existingRowIdx, 1, 1, 5).setValues([row]);

        if (oldTenHM && oldTenHM !== tenHM) {
          if (oldLoai === 'THU') {
            cascadeColValue_(ss, 'DB_GiaoDich', 5, oldTenHM, tenHM, 4, 'THU');
            cascadeColValue_(ss, 'DB_HoaDonKH', 5, oldTenHM, tenHM);
          } else if (oldLoai === 'CHI') {
            cascadeColValue_(ss, 'DB_GiaoDich', 5, oldTenHM, tenHM, 4, 'CHI');
            cascadeColValue_(ss, 'DB_HoaDonNCC', 5, oldTenHM, tenHM);
            cascadeColValue_(ss, 'DB_ChiPhiDinhKy', 3, oldTenHM, tenHM);
          } else if (oldLoai === 'DVT') {
            cascadeColValue_(ss, 'DB_SanPham', 3, oldTenHM, tenHM);
          } else if (oldLoai === 'NHOM_SP') {
            cascadeColValue_(ss, 'DB_SanPham', 9, oldTenHM, tenHM);
          } else if (oldLoai === 'HTTT') {
            cascadeColValue_(ss, 'DB_GiaoDich', 15, oldTenHM, tenHM);
            cascadeColValue_(ss, 'DB_DonHang', 15, oldTenHM, tenHM);
          } else if (oldLoai === 'KENH_BAN') {
            cascadeColValue_(ss, 'DB_GiaoDich', 16, oldTenHM, tenHM);
            cascadeColValue_(ss, 'DB_DonHang', 6, oldTenHM, tenHM);
          }
        }
      } else {
        sh.appendRow(row);
      }

      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật danh mục.' : 'Đã thêm mục danh mục mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu danh mục: ' + e.message };
    }
  });
}

function saveWarehouse(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu kho hàng trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_KhoHang');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_KhoHang.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('KHOH', getExistingIdSet_(sh));
      var maKho = String(payload.MaKho || id).trim();
      var tenKho = String(payload.TenKho || '').trim();
      if (!tenKho) return { success: false, message: 'Tên kho hàng không được để trống.' };

      var row = [
        id, maKho, tenKho,
        String(payload.DiaChi || '').trim(),
        String(payload.NguoiPhuTrach || '').trim(),
        String(payload.TrangThai || 'Đang hoạt động'),
        String(payload.GhiChu || '').trim()
      ];
      if (existingRowIdx > 0) sh.getRange(existingRowIdx, 1, 1, 7).setValues([row]);
      else sh.appendRow(row);

      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật kho hàng.' : 'Đã thêm kho hàng mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu kho hàng: ' + e.message };
    }
  });
}

function saveStaff(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu nhân viên trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_NhanVien');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_NhanVien.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('NHAN', getExistingIdSet_(sh));
      var maNV = String(payload.MaNV || id).trim();
      var hoTen = String(payload.HoTen || '').trim();
      if (!hoTen) return { success: false, message: 'Họ tên nhân viên không được để trống.' };

      var luongCoBan = toFiniteNumber_(payload.LuongCoBan, 0);
      var tyLeHoaHong = toFiniteNumber_(payload.TyLeHoaHong, 0);
      if (isNaN(luongCoBan) || luongCoBan < 0 || isNaN(tyLeHoaHong) || tyLeHoaHong < 0) {
        return { success: false, message: 'Lương cơ bản hoặc tỷ lệ hoa hồng không hợp lệ.' };
      }

      var row = [
        id, maNV, hoTen, String(payload.SDT || '').trim(),
        String(payload.VaiTro || 'Nhân viên bán hàng').trim(),
        String(payload.BoPhan || 'Kinh doanh').trim(),
        luongCoBan, tyLeHoaHong,
        String(payload.TrangThai || 'Đang làm việc'),
        String(payload.GhiChu || '').trim()
      ];
      if (existingRowIdx > 0) {
        sh.getRange(existingRowIdx, 1, 1, 10).setValues([row]);
        sh.getRange(existingRowIdx, 7, 1, 2).setNumberFormat('#,##0');
      } else {
        sh.appendRow(row);
        sh.getRange(sh.getLastRow(), 7, 1, 2).setNumberFormat('#,##0');
      }
      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật nhân viên.' : 'Đã thêm nhân viên mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu nhân viên: ' + e.message };
    }
  });
}

function saveMessageTemplate(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu tin nhắn mẫu trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_TinNhanMau');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_TinNhanMau.' };

      var tenMau = String(payload.TenMau || '').trim();
      var noiDung = String(payload.NoiDung || '').trim();
      if (!tenMau || !noiDung) return { success: false, message: 'Tên mẫu và nội dung không được để trống.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('TNMU', getExistingIdSet_(sh));
      var maMau = String(payload.MaMau || id).trim();

      var row = [id, maMau, tenMau, String(payload.NhomMau || 'Nhắc nợ'), noiDung, String(payload.TrangThai || 'Đang dùng')];
      if (existingRowIdx > 0) sh.getRange(existingRowIdx, 1, 1, 6).setValues([row]);
      else sh.appendRow(row);

      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật tin nhắn mẫu.' : 'Đã thêm tin nhắn mẫu mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu tin nhắn mẫu: ' + e.message };
    }
  });
}

function savePrintTemplate(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu biểu mẫu in trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_BieuMauIn');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_BieuMauIn.' };

      var tieuDe = String(payload.TieuDe || '').trim();
      if (!tieuDe) return { success: false, message: 'Tiêu đề biểu mẫu in không được để trống.' };

      var existingRowIdx = payload.ID ? findRowById_(sh, payload.ID) : -1;
      var id = (existingRowIdx > 0) ? String(payload.ID) : genId_('BMAU', getExistingIdSet_(sh));

      var row = [
        id,
        String(payload.LoaiChungTu || 'HOA_DON'),
        tieuDe,
        String(payload.TieuDePhu || '').trim(),
        String(payload.KhoGiayMacDinh || 'A4'),
        payload.HienThiLogo === false || payload.HienThiLogo === 'FALSE' ? false : true,
        payload.HienThiQR === false || payload.HienThiQR === 'FALSE' ? false : true,
        String(payload.ChuKyBenA || 'Người lập phiếu').trim(),
        String(payload.ChuKyBenB || 'Khách hàng / Đối tác').trim(),
        String(payload.ChanTrang || '').trim(),
        String(payload.GhiChu || '').trim()
      ];
      if (existingRowIdx > 0) sh.getRange(existingRowIdx, 1, 1, 11).setValues([row]);
      else sh.appendRow(row);

      return { success: true, id: id, message: existingRowIdx > 0 ? 'Đã cập nhật biểu mẫu in.' : 'Đã thêm biểu mẫu in mới.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu biểu mẫu in: ' + e.message };
    }
  });
}

function saveSettings(payload, ssId) {
  return withScriptLock_(function() {
    try {
      if (!payload) return { success: false, message: 'Dữ liệu cài đặt trống.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName('DB_CaiDat');
      if (!sh) return { success: false, message: 'Không tìm thấy sheet DB_CaiDat.' };

      var logoUri = String(payload.logo_data_uri || '');
      if (logoUri.length > 48000) {
        return { success: false, message: 'Logo vượt quá giới hạn dung lượng 48KB của Google Sheets. Vui lòng chọn ảnh nhỏ hơn.' };
      }

      // Preserve Row 4 = nam_tai_chinh for BAOCAO_THUCHI compatibility
      var standardRows = [
        ['ten_doanh_nghiep', String(payload.ten_doanh_nghiep || 'CÔNG TY TNHH FILE ĐI LÀM')],
        ['hotline', String(payload.hotline || DEFAULT_HOTLINE)],
        ['nam_tai_chinh', String(payload.nam_tai_chinh || '2026')],
        ['heading_1', String(payload.heading_1 || 'FILE ĐI LÀM')],
        ['heading_2', String(payload.heading_2 || 'Quản Trị Tài Chính v2.0')],
        ['primary_color', String(payload.primary_color || '#059669')],
        ['logo_data_uri', logoUri],
        ['dia_chi', String(payload.dia_chi || '')],
        ['ma_so_thue', String(payload.ma_so_thue || '')],
        ['chu_so_huu', String(payload.chu_so_huu || '')],
        ['ngan_hang', String(payload.ngan_hang || '')],
        ['so_tai_khoan', String(payload.so_tai_khoan || '')],
        ['chu_tai_khoan', String(payload.chu_tai_khoan || '')]
      ];
      var standardKeys = {};
      for (var sk = 0; sk < standardRows.length; sk++) {
        standardKeys[standardRows[sk][0]] = true;
      }

      var extraOrder = [];
      var extraMap = {};
      if (sh.getLastRow() >= 2) {
        var curVals = sh.getDataRange().getValues();
        for (var ci = 1; ci < curVals.length; ci++) {
          var ek = String(curVals[ci][0] || '').trim();
          if (ek && !standardKeys[ek]) {
            if (extraMap[ek] === undefined) extraOrder.push(ek);
            extraMap[ek] = String(curVals[ci][1] !== undefined && curVals[ci][1] !== null ? curVals[ci][1] : '');
          }
        }
      }
      var pKeys = Object.keys(payload);
      for (var pi = 0; pi < pKeys.length; pi++) {
        var pk = pKeys[pi];
        if (!standardKeys[pk] && payload[pk] !== undefined && typeof payload[pk] !== 'function') {
          if (extraMap[pk] === undefined) extraOrder.push(pk);
          extraMap[pk] = String(payload[pk]);
        }
      }

      var rows = [['Key', 'Value']].concat(standardRows);
      for (var ei = 0; ei < extraOrder.length; ei++) {
        var kExtra = extraOrder[ei];
        rows.push([kExtra, extraMap[kExtra]]);
      }

      for (var s = 1; s < rows.length; s++) {
        if (String(rows[s][0]).length > 50000 || String(rows[s][1]).length > 50000) {
          return { success: false, message: 'Giá trị cài đặt "' + rows[s][0] + '" vượt quá giới hạn 50.000 ký tự của Google Sheets.' };
        }
      }

      sh.clearContents();
      sh.getRange(1, 1, rows.length, 2).setValues(rows);

      var shFund = ss.getSheetByName('DB_QuyTaiKhoan');
      if (shFund && shFund.getLastRow() >= 2) {
        var fVals = shFund.getDataRange().getValues();
        var fChanged = false;
        for (var fi = 1; fi < fVals.length; fi++) {
          var fid = String(fVals[fi][0] || '').trim();
          if (fid === 'QUYT-800102') {
            if (payload.ngan_hang) fVals[fi][5] = String(payload.ngan_hang).trim().toUpperCase();
            if (payload.so_tai_khoan !== undefined) fVals[fi][4] = String(payload.so_tai_khoan || '').trim();
            if (payload.chu_tai_khoan !== undefined) fVals[fi][6] = String(payload.chu_tai_khoan || '').trim();
            if (payload.ngan_hang) fVals[fi][2] = 'TK Ngân Hàng ' + String(payload.ngan_hang).trim().toUpperCase();
            fChanged = true;
          } else if (fid === 'QUYT-800103' && payload.momo_so_tk !== undefined) {
            fVals[fi][4] = String(payload.momo_so_tk || '').trim();
            fChanged = true;
          } else if (fid === 'QUYT-800101' && payload.quy_tien_mat_dau !== undefined && payload.quy_tien_mat_dau !== '') {
            fVals[fi][7] = Math.max(0, Number(payload.quy_tien_mat_dau || 0));
            fChanged = true;
          }
        }
        if (fChanged) {
          shFund.getRange(1, 1, fVals.length, fVals[0].length).setValues(fVals);
        }
      }

      return { success: true, message: 'Đã lưu cài đặt thương hiệu & đồng bộ Quỹ/VietQR.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi lưu cài đặt: ' + e.message };
    }
  });
}

function cascadeColValue_(ss, sheetName, targetCol0, matchOld, newVal, condCol0, condExpected) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return;
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (condCol0 !== undefined && String(vals[i][condCol0] || '') !== String(condExpected)) continue;
    if (String(vals[i][targetCol0] || '').trim() === matchOld) {
      sh.getRange(i + 1, targetCol0 + 1).setValue(newVal);
    }
  }
}

function cascadeMaSpInJsonCol_(ss, sheetName, jsonCol0, oldMaSP, newMaSP, newTenSP) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return;
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    var raw = String(vals[i][jsonCol0] || '').trim();
    if (!raw) continue;
    try {
      var lines = JSON.parse(raw);
      if (!Array.isArray(lines)) continue;
      var touched = false;
      for (var l = 0; l < lines.length; l++) {
        if (lines[l] && String(lines[l].MaSP || '').trim() === oldMaSP) {
          lines[l].MaSP = newMaSP;
          if (newTenSP) lines[l].TenSP = newTenSP;
          touched = true;
        }
      }
      if (touched) sh.getRange(i + 1, jsonCol0 + 1).setValue(JSON.stringify(lines));
    } catch (e) {}
  }
}

function sheetHasValueInCol_(ss, sheetName, colIdx0, targetVal) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return false;
  var vals = sh.getDataRange().getValues();
  var needle = String(targetVal || '').trim();
  if (!needle) return false;
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][colIdx0] || '').trim() === needle) return true;
  }
  return false;
}

function jsonLinesContainMaSP_(rawJson, targetMaSP) {
  var raw = String(rawJson || '').trim();
  if (!raw || !targetMaSP) return false;
  try {
    var lines = JSON.parse(raw);
    if (!Array.isArray(lines)) return false;
    for (var l = 0; l < lines.length; l++) {
      if (lines[l] && String(lines[l].MaSP || '').trim() === targetMaSP) return true;
    }
  } catch (e) {}
  return false;
}

function sheetJsonHasMaSP_(ss, sheetName, jsonCol0, targetMaSP) {
  var sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2 || !targetMaSP) return false;
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (jsonLinesContainMaSP_(vals[i][jsonCol0], targetMaSP)) return true;
  }
  return false;
}

function clearDanglingOrderLinks_(ss, colIdx0, refId) {
  var ordSh = ss.getSheetByName('DB_DonHang');
  if (!ordSh || ordSh.getLastRow() < 2) return;
  var ordVals = ordSh.getDataRange().getValues();
  var needle = String(refId || '').trim();
  if (!needle) return;
  for (var m = 1; m < ordVals.length; m++) {
    if (String(ordVals[m][colIdx0] || '').trim() === needle) {
      ordSh.getRange(m + 1, colIdx0 + 1).setValue('');
      if (String(ordVals[m][17] || '').trim() === 'Hoàn tất') {
        var revertStatus = String(ordVals[m][3] || '') === 'DON_NHAP' ? 'Đang đặt hàng' : 'Đang xử lý';
        ordSh.getRange(m + 1, 18).setValue(revertStatus);
      }
    }
  }
}

function deleteRecord(sheetName, id, ssId) {
  return withScriptLock_(function() {
    try {
      var allowed = [
        'DB_GiaoDich', 'DB_ChuyenQuy', 'DB_DonHang', 'DB_HoaDonKH', 'DB_HoaDonNCC',
        'DB_SanPham', 'DB_PhieuKho', 'DB_ChiPhiDinhKy', 'DB_ChietKhau', 'DB_DoiTac',
        'DB_DanhMuc', 'DB_QuyTaiKhoan', 'DB_KhoHang', 'DB_NhanVien', 'DB_TinNhanMau', 'DB_BieuMauIn', 'DB_PhieuTamThu',
        'DB_CaLamViec', 'DB_Checklist'
      ];
      if (allowed.indexOf(sheetName) === -1) return { success: false, message: 'Sheet không hợp lệ.' };
      var ss = getTargetSpreadsheet_(ssId);
      var sh = ss.getSheetByName(sheetName);
      if (!sh || sh.getLastRow() < 2) return { success: false, message: 'Không tìm thấy bản ghi để xóa.' };

      var values = sh.getDataRange().getValues();
      var targetIdx = -1;
      for (var i = 1; i < values.length; i++) {
        if (String(values[i][0]) === String(id)) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx === -1) return { success: false, message: 'Không tìm thấy mã bản ghi ' + id };

      // Integrity reference guards
      var targetIdStr = String(id).trim();
      if (sheetName === 'DB_DoiTac') {
        if (
          sheetHasValueInCol_(ss, 'DB_GiaoDich', 6, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_HoaDonKH', 6, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_HoaDonNCC', 6, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_DonHang', 4, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_PhieuKho', 5, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_PhieuTamThu', 3, targetIdStr)
        ) {
          return { success: false, message: 'Không thể xóa đối tác đang phát sinh chứng từ (Thu/Chi, Tạm Thu QR, Hóa đơn, Đơn hàng hoặc Phiếu kho).' };
        }
      } else if (sheetName === 'DB_SanPham') {
        var maSP = String(values[targetIdx][1] || '').trim();
        if (maSP && sheetHasValueInCol_(ss, 'DB_GiaoDich', 8, maSP)) {
          return { success: false, message: 'Không thể xóa sản phẩm "' + maSP + '" vì đang có giao dịch Thu/Chi phát sinh.' };
        }
        if (maSP && (sheetJsonHasMaSP_(ss, 'DB_DonHang', 9, maSP) || sheetJsonHasMaSP_(ss, 'DB_PhieuKho', 7, maSP) || sheetJsonHasMaSP_(ss, 'DB_PhieuTamThu', 10, maSP))) {
          return { success: false, message: 'Không thể xóa sản phẩm "' + maSP + '" vì đang nằm trong chi tiết Đơn hàng, Phiếu kho hoặc Phiếu Tạm Thu.' };
        }
      } else if (sheetName === 'DB_QuyTaiKhoan') {
        if (sheetHasValueInCol_(ss, 'DB_GiaoDich', 14, targetIdStr)) {
          return { success: false, message: 'Không thể xóa quỹ đang gắn với giao dịch trong Sổ Thu Chi.' };
        }
        if (sheetHasValueInCol_(ss, 'DB_ChuyenQuy', 3, targetIdStr) || sheetHasValueInCol_(ss, 'DB_ChuyenQuy', 4, targetIdStr)) {
          return { success: false, message: 'Không thể xóa quỹ đang có phiếu chuyển quỹ nội bộ.' };
        }
        if (
          sheetHasValueInCol_(ss, 'DB_ChiPhiDinhKy', 7, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_DonHang', 16, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_HoaDonKH', 17, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_HoaDonNCC', 18, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_PhieuTamThu', 6, targetIdStr)
        ) {
          return { success: false, message: 'Không thể xóa quỹ đang gắn với Chi phí định kỳ, Đơn hàng, Tạm Thu QR hoặc Hóa đơn.' };
        }
      } else if (sheetName === 'DB_KhoHang') {
        if (
          sheetHasValueInCol_(ss, 'DB_PhieuKho', 4, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_DonHang', 7, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_GiaoDich', 17, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_SanPham', 10, targetIdStr)
        ) {
          return { success: false, message: 'Không thể xóa kho hàng đang được sử dụng trong Sản phẩm, Đơn hàng, Sổ Thu Chi hoặc Phiếu kho.' };
        }
      } else if (sheetName === 'DB_NhanVien') {
        if (
          sheetHasValueInCol_(ss, 'DB_DonHang', 8, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_GiaoDich', 18, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_PhieuKho', 6, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_ChiPhiDinhKy', 8, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_ChuyenQuy', 7, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_HoaDonKH', 16, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_HoaDonNCC', 17, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_PhieuTamThu', 14, targetIdStr) ||
          sheetHasValueInCol_(ss, 'DB_CaLamViec', 4, targetIdStr)
        ) {
          return { success: false, message: 'Không thể xóa nhân viên đang phụ trách chứng từ, ca làm việc hoặc lương/định kỳ.' };
        }
      } else if (sheetName === 'DB_ChietKhau') {
        if (sheetHasValueInCol_(ss, 'DB_DonHang', 11, targetIdStr)) {
          return { success: false, message: 'Không thể xóa chương trình chiết khấu đang được áp dụng trên Đơn hàng.' };
        }
      } else if (sheetName === 'DB_DonHang') {
        var ordHoaDonId = String(values[targetIdx][18] || '').trim();
        var ordPhieuKhoId = String(values[targetIdx][19] || '').trim();
        if (ordHoaDonId || ordPhieuKhoId || sheetHasValueInCol_(ss, 'DB_GiaoDich', 19, targetIdStr)) {
          return { success: false, message: 'Không thể xóa đơn hàng đã xuất Hóa đơn, Phiếu kho hoặc ghi Thu/Chi. Vui lòng xóa chứng từ liên quan trước.' };
        }
      }

      var deletedRow = values[targetIdx];
      sh.deleteRow(targetIdx + 1);

      if (sheetName === 'DB_GiaoDich') {
        var deletedAmount = Number(deletedRow[11] || 0);
        var deletedLoai = String(deletedRow[4] || '');
        var deletedNote = String(deletedRow[13] || '');
        var linkedInvoiceId = findInvoiceIdByLegacyNote_(ss, deletedNote, deletedLoai);
        if (linkedInvoiceId && deletedAmount > 0) {
          adjustInvoicePaidByDelta_(ss, linkedInvoiceId, -deletedAmount);
        }
        var ptSh = ss.getSheetByName('DB_PhieuTamThu');
        if (ptSh && ptSh.getLastRow() >= 2) {
          var ptVals = ptSh.getDataRange().getValues();
          for (var pr = 1; pr < ptVals.length; pr++) {
            if (String(ptVals[pr][12] || '').trim() === targetIdStr) {
              ptSh.getRange(pr + 1, 12, 1, 3).setValues([['Chờ thanh toán QR', '', '']]);
              var ptOrdId = String(ptVals[pr][8] || '').trim();
              if (ptOrdId && deletedAmount > 0) {
                var oSh2 = ss.getSheetByName('DB_DonHang');
                var oIdx2 = oSh2 ? findRowById_(oSh2, ptOrdId) : -1;
                if (oIdx2 >= 2) {
                  var prevPaid2 = Number(oSh2.getRange(oIdx2, 15).getValue() || 0);
                  oSh2.getRange(oIdx2, 15).setValue(Math.max(0, prevPaid2 - deletedAmount));
                  oSh2.getRange(oIdx2, 18).setValue('Đang xử lý');
                }
              }
            }
          }
        }
        refreshProductStockStatuses_(ss);
      } else if (sheetName === 'DB_PhieuTamThu') {
        var delPtStatus = String(deletedRow[11] || '');
        var delPtTxId = String(deletedRow[12] || '').trim();
        var delPtAmt = Number(deletedRow[5] || 0);
        var delPtInvId = String(deletedRow[9] || '').trim();
        var delPtOrdId = String(deletedRow[8] || '').trim();
        if (delPtStatus === 'Đã thanh toán' && delPtTxId) {
          var txShPt = ss.getSheetByName('DB_GiaoDich');
          var txRowPt = txShPt ? findRowById_(txShPt, delPtTxId) : -1;
          if (txRowPt >= 2) txShPt.deleteRow(txRowPt);
          if (delPtInvId && delPtAmt > 0) adjustInvoicePaidByDelta_(ss, delPtInvId, -delPtAmt);
          if (delPtOrdId && delPtAmt > 0) {
            var oShPt = ss.getSheetByName('DB_DonHang');
            var oIdxPt = oShPt ? findRowById_(oShPt, delPtOrdId) : -1;
            if (oIdxPt >= 2) {
              var curPaidPt = Number(oShPt.getRange(oIdxPt, 15).getValue() || 0);
              oShPt.getRange(oIdxPt, 15).setValue(Math.max(0, curPaidPt - delPtAmt));
              oShPt.getRange(oIdxPt, 18).setValue('Đang xử lý');
            }
          }
          var pkShPt = ss.getSheetByName('DB_PhieuKho');
          if (pkShPt && pkShPt.getLastRow() >= 2) {
            var pkValsPt = pkShPt.getDataRange().getValues();
            var ptTag = '[' + targetIdStr + ']';
            for (var pkR = pkValsPt.length - 1; pkR >= 1; pkR--) {
              if (String(pkValsPt[pkR][10] || '').indexOf(ptTag) !== -1) {
                pkShPt.deleteRow(pkR + 1);
              }
            }
          }
        }
        refreshProductStockStatuses_(ss);
      } else if (sheetName === 'DB_PhieuKho') {
        clearDanglingOrderLinks_(ss, 19, targetIdStr);
        refreshProductStockStatuses_(ss);
      } else if (sheetName === 'DB_HoaDonKH' || sheetName === 'DB_HoaDonNCC') {
        var deletedSoHD = String(deletedRow[1] || '').trim();
        var expectedLoai = sheetName === 'DB_HoaDonKH' ? 'THU' : 'CHI';
        var txSh = ss.getSheetByName('DB_GiaoDich');
        if (txSh && txSh.getLastRow() >= 2) {
          var txVals = txSh.getDataRange().getValues();
          var tag = '[' + id + ']';
          var legacyExact = deletedSoHD ? ('Thanh toán hóa đơn ' + deletedSoHD) : '';
          for (var r = txVals.length - 1; r >= 1; r--) {
            var noteStr = String(txVals[r][13] || '').trim();
            var rowLoai = String(txVals[r][4] || '');
            var matchesTag = noteStr.indexOf(tag) !== -1;
            var matchesLegacy = legacyExact && rowLoai === expectedLoai && (noteStr === legacyExact || noteStr.indexOf(legacyExact + ' — ') === 0);
            if (matchesTag || matchesLegacy) {
              txSh.deleteRow(r + 1);
            }
          }
        }
        clearDanglingOrderLinks_(ss, 18, targetIdStr);
      }

      return { success: true, message: 'Đã xóa bản ghi và đồng bộ dữ liệu.', data: buildInitialDataPayload_(ss) };
    } catch (e) {
      return { success: false, message: 'Lỗi xóa dữ liệu: ' + e.message };
    }
  });
}

/* ==========================================================================
 * SAMPLE DATA (134 BUSINESS/CATALOG ROWS + 13 SETTINGS = 147 TOTAL ROWS)
 * SYNCED 100% WITH DEFAULT_MOCK_DATA IN QuanTriTaiChinhMini_Index.html
 * ========================================================================== */

function getSampleTransactions_() {
  var rows = [
    ['GDIC-100201', '12/01/2026', 2026, 1, 'THU', 'Doanh thu bán hàng', 'KHNG-100001', 'Công ty Minh Anh', 'SP01', 40, 1100000, 44000000, 'Hoàn tất', 'Đơn hàng đầu năm', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', 'DHNG-310103'],
    ['GDIC-100202', '18/02/2026', 2026, 2, 'CHI', 'Chi phí mua hàng', 'NCCP-200001', 'Kho Tổng Hà Nội', 'SP02', 100, 130000, 13000000, 'Hoàn tất', 'Nhập phụ kiện T2', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820102', 'DHNG-310109'],
    ['GDIC-100203', '05/03/2026', 2026, 3, 'THU', 'Doanh thu bán hàng', 'KHNG-100002', 'Đại lý Hoàng Long', 'SP03', 60, 450000, 27000000, 'Hoàn tất', 'Đơn sỉ tháng 3', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', ''],
    ['GDIC-100204', '20/04/2026', 2026, 4, 'CHI', 'Chi phí bán hàng', 'NCCP-200003', 'Vận Chuyển Nhanh', '', 0, 0, 18500000, 'Hoàn tất', 'Cước vận chuyển Q2', 'QUYT-800101', 'Tiền mặt', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820104', ''],
    ['GDIC-100205', '15/05/2026', 2026, 5, 'THU', 'Doanh thu bán hàng', 'KHNG-100004', 'Siêu thị EcoMart', 'SP04', 80, 650000, 52000000, 'Hoàn tất', 'Giao lô tháng 5', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', ''],
    ['GDIC-100206', '10/06/2026', 2026, 6, 'CHI', 'Chi phí marketing', 'NCCP-200002', 'Agency Ads Pro', '', 0, 0, 66600000, 'Hoàn tất', 'Chạy chiến dịch Q2', 'QUYT-800102', 'Chuyển khoản', 'Shopee', '', 'NHAN-820101', ''],
    ['GDIC-100207', '22/06/2026', 2026, 6, 'THU', 'Doanh thu khác', 'KHNG-100005', 'Đối tác Thiên An', '', 0, 0, 25000000, 'Hoàn tất', 'Phí dịch vụ tư vấn', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', '', 'NHAN-820101', ''],
    ['GDIC-100208', '05/07/2026', 2026, 7, 'THU', 'Doanh thu bán hàng', 'KHNG-100001', 'Công ty Minh Anh', 'SP01', 100, 1100000, 110000000, 'Hoàn tất', 'Đơn hàng tháng 7', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', ''],
    ['GDIC-100209', '06/07/2026', 2026, 7, 'CHI', 'Chi phí mua hàng', 'NCCP-200001', 'Kho Tổng Hà Nội', 'SP01', 120, 622000, 74640000, 'Hoàn tất', 'Nhập lô hàng đợt 1', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820102', ''],
    ['GDIC-100210', '12/07/2026', 2026, 7, 'THU', 'Hoa hồng', 'KHNG-100002', 'Đại lý Hoàng Long', '', 0, 0, 10000000, 'Hoàn tất', 'Hoa hồng đại lý', 'QUYT-800103', 'Ví MoMo', 'Trực tiếp / B2B', '', 'NHAN-820103', ''],
    ['GDIC-100211', '15/07/2026', 2026, 7, 'CHI', 'Chi phí nhân công', '', 'Nhân sự nội bộ', '', 0, 0, 50000000, 'Hoàn tất', 'Lương tháng 7', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', '', 'NHAN-820102', ''],
    ['GDIC-100212', '25/07/2026', 2026, 7, 'CHI', 'Chi phí khác', 'NCCP-200004', 'Tòa nhà Landmark', '', 0, 0, 22000000, 'Hoàn tất', 'Thuê văn phòng & kho', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', '', 'NHAN-820102', ''],
    ['GDIC-100213', '08/08/2026', 2026, 8, 'THU', 'Doanh thu bán hàng', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 'SP07', 25, 890000, 22250000, 'Hoàn tất', 'Đơn Shopee tháng 8', 'QUYT-800103', 'Ví MoMo', 'Shopee', 'KHOH-810103', 'NHAN-820104', 'DHNG-310106'],
    ['GDIC-100214', '14/08/2026', 2026, 8, 'CHI', 'Chi phí mua hàng', 'NCCP-200005', 'Xưởng Gia Công A', 'SP08', 60, 240000, 14400000, 'Hoàn tất', 'Nhập khay nhựa T8', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820104', ''],
    ['GDIC-100215', '10/09/2026', 2026, 9, 'THU', 'Doanh thu bán hàng', 'KHNG-100006', 'Chuỗi Phương Đông', 'SP09', 30, 1450000, 43500000, 'Hoàn tất', 'Giao lô máy in bill T9', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810102', 'NHAN-820103', ''],
    ['GDIC-100216', '20/09/2026', 2026, 9, 'CHI', 'Chi phí bán hàng', 'NCCP-200003', 'Vận Chuyển Nhanh', '', 0, 0, 9500000, 'Hoàn tất', 'Phí giao hàng TMĐT T9', 'QUYT-800101', 'Tiền mặt', 'TikTok Shop', 'KHOH-810103', 'NHAN-820104', ''],
    ['GDIC-100217', '05/10/2026', 2026, 10, 'THU', 'Doanh thu bán hàng', 'KHNG-100004', 'Siêu thị EcoMart', 'SP05', 50, 310000, 15500000, 'Hoàn tất', 'Bổ sung vật tư Q4', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', ''],
    ['GDIC-100218', '18/10/2026', 2026, 10, 'CHI', 'Chi phí marketing', 'NCCP-200002', 'Agency Ads Pro', '', 0, 0, 28000000, 'Hoàn tất', 'Ads TikTok Shop Q4', 'QUYT-800102', 'Chuyển khoản', 'TikTok Shop', '', 'NHAN-820101', ''],
    ['GDIC-100219', '06/11/2026', 2026, 11, 'THU', 'Doanh thu bán hàng', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 'SP10', 40, 520000, 20800000, 'Hoàn tất', 'Đơn POS cửa hàng T11', 'QUYT-800101', 'Tiền mặt', 'POS Cửa hàng', 'KHOH-810102', 'NHAN-820104', 'DHNG-310108'],
    ['GDIC-100220', '18/11/2026', 2026, 11, 'CHI', 'Chi phí nhân công', '', 'Nhân sự nội bộ', '', 0, 0, 48000000, 'Hoàn tất', 'Lương & hoa hồng T11', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', '', 'NHAN-820102', ''],
    ['GDIC-100221', '02/12/2026', 2026, 12, 'THU', 'Thu công nợ KH', 'KHNG-100005', 'Đối tác Thiên An', '', 0, 0, 35000000, 'Hoàn tất', 'Thanh toán hóa đơn HĐ-05/ThienAn [HDKH-300105]', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', '', 'NHAN-820102', ''],
    ['GDIC-100222', '08/12/2026', 2026, 12, 'CHI', 'Trả nợ NCC', 'NCCP-200004', 'Tòa nhà Landmark', '', 0, 0, 22000000, 'Hoàn tất', 'Thanh toán hóa đơn NCC-04 [HDNC-400104]', 'QUYT-800102', 'Chuyển khoản', 'Trực tiếp / B2B', '', 'NHAN-820102', '']
  ];
  var products = getSampleProducts_();
  var partners = getSamplePartners_();
  var khList = partners.filter(function(p) { return p[1] === 'KH'; });
  var nccList = partners.filter(function(p) { return p[1] === 'NCC'; });
  var channels = ['Trực tiếp / B2B', 'POS Cửa hàng', 'Shopee', 'TikTok Shop'];
  var funds = ['QUYT-800101', 'QUYT-800102', 'QUYT-800103'];
  var payMethods = ['Tiền mặt', 'Chuyển khoản', 'Ví MoMo'];
  var warehouses = ['KHOH-810101', 'KHOH-810102', 'KHOH-810103'];
  var staffs = ['NHAN-820101', 'NHAN-820102', 'NHAN-820103', 'NHAN-820104'];

  for (var i = 23; i <= 60; i++) {
    var mo = ((i - 1) % 12) + 1;
    var day = ((i * 3) % 27) + 1;
    var dateStr = (day < 10 ? '0' + day : '' + day) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026';
    var sp = products[(i - 1) % products.length];
    var isThu = (i % 3 !== 0);
    var qty = 10 + ((i * 5) % 40);
    var fundIdx = i % 3;
    var wh = warehouses[i % warehouses.length];
    var stf = staffs[i % staffs.length];
    if (isThu) {
      var kh = khList[(i - 1) % khList.length];
      var price = sp[6];
      rows.push([
        'GDIC-' + (100200 + i), dateStr, 2026, mo, 'THU',
        (i % 7 === 0 ? 'Hoa hồng' : 'Doanh thu bán hàng'),
        kh[0], kh[2], sp[1], qty, price, qty * price, 'Hoàn tất',
        'Giao dịch bán hàng ' + sp[2] + ' T' + mo,
        funds[fundIdx], payMethods[fundIdx], channels[i % channels.length], wh, stf, ''
      ]);
    } else {
      var ncc = nccList[(i - 1) % nccList.length];
      var cost = sp[5];
      var chiCat = (i % 6 === 0) ? 'Chi phí marketing' : ((i % 9 === 0) ? 'Chi phí bán hàng' : 'Chi phí mua hàng');
      var hasSp = (chiCat === 'Chi phí mua hàng');
      var amt = hasSp ? (qty * cost) : (6000000 + (i % 5) * 2500000);
      rows.push([
        'GDIC-' + (100200 + i), dateStr, 2026, mo, 'CHI', chiCat,
        ncc[0], ncc[2], (hasSp ? sp[1] : ''), (hasSp ? qty : 0), (hasSp ? cost : 0), amt, 'Hoàn tất',
        chiCat + ' T' + mo + ' (' + ncc[2] + ')',
        funds[fundIdx], payMethods[fundIdx], channels[i % channels.length], (hasSp ? wh : ''), stf, ''
      ]);
    }
  }
  return rows;
}

function getSampleFundTransfers_() {
  return [
    ['CQUY-700101', 'CQ-2026-01', '15/03/2026', 'QUYT-800101', 'QUYT-800102', 20000000, 0, 'NHAN-820102', 'Hoàn tất', 'Nộp tiền mặt bán lẻ vào TK Vietcombank'],
    ['CQUY-700102', 'CQ-2026-02', '20/06/2026', 'QUYT-800103', 'QUYT-800102', 15000000, 0, 'NHAN-820102', 'Hoàn tất', 'Rút tiền ví MoMo về tài khoản công ty'],
    ['CQUY-700103', 'CQ-2026-03', '05/09/2026', 'QUYT-800102', 'QUYT-800101', 10000000, 0, 'NHAN-820101', 'Hoàn tất', 'Rút tiền mặt bổ sung quỹ chi tiêu vặt'],
    ['CQUY-700104', 'CQ-2026-04', '10/11/2026', 'QUYT-800101', 'QUYT-800102', 18000000, 0, 'NHAN-820102', 'Hoàn tất', 'Nộp doanh thu POS tháng 11 vào NH']
  ];
}

function getSampleOrders_() {
  var rows = [
    ['DHNG-310101', 'BG-2026-01', '02/12/2026', 'BAO_GIA', 'KHNG-100003', 'Tập đoàn Nam Việt', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', JSON.stringify([{MaSP:'SP01',TenSP:'Sản phẩm chủ lực A',SoLuong:50,DonGia:1100000}]), 55000000, 'CHKH-340101', 2750000, 52250000, 0, 'Chuyển khoản', 'QUYT-800102', 'Báo giá', '', '', 'Chờ khách duyệt báo giá T12'],
    ['DHNG-310102', 'BG-2026-02', '04/12/2026', 'BAO_GIA', 'KHNG-100006', 'Chuỗi Phương Đông', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', JSON.stringify([{MaSP:'SP09',TenSP:'Máy in hóa đơn Bluetooth K80',SoLuong:10,DonGia:1450000}]), 14500000, '', 0, 14500000, 0, 'Chuyển khoản', 'QUYT-800102', 'Báo giá', '', '', 'Báo giá trang bị 10 quầy POS'],
    ['DHNG-310103', 'DB-2026-01', '12/01/2026', 'DON_BAN', 'KHNG-100001', 'Công ty Minh Anh', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', JSON.stringify([{MaSP:'SP01',TenSP:'Sản phẩm chủ lực A',SoLuong:40,DonGia:1100000}]), 44000000, '', 0, 44000000, 44000000, 'Chuyển khoản', 'QUYT-800102', 'Hoàn tất', 'HDKH-300101', 'PKHO-320103', 'Đã giao đủ & thu tiền'],
    ['DHNG-310104', 'DB-2026-02', '03/12/2026', 'DON_BAN', 'KHNG-100002', 'Đại lý Hoàng Long', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', JSON.stringify([{MaSP:'SP04',TenSP:'Thiết bị đóng gói Smart',SoLuong:20,DonGia:650000}]), 13000000, 'CHKH-340102', 650000, 12350000, 5000000, 'Chuyển khoản', 'QUYT-800102', 'Đang xử lý', '', '', 'Đã cọc 5tr, chờ xuất kho'],
    ['DHNG-310105', 'DB-2026-03', '06/12/2026', 'DON_BAN', 'KHNG-100004', 'Siêu thị EcoMart', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820103', JSON.stringify([{MaSP:'SP03',TenSP:'Combo Quà Tặng Cao Cấp',SoLuong:30,DonGia:450000}]), 13500000, '', 0, 13500000, 0, 'Chuyển khoản', 'QUYT-800102', 'Đang xử lý', '', '', 'Đơn sỉ chuẩn bị chuyển hóa đơn'],
    ['DHNG-310106', 'DL-2026-01', '08/08/2026', 'DON_LE', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 'Shopee', 'KHOH-810103', 'NHAN-820104', JSON.stringify([{MaSP:'SP07',TenSP:'Cân điện tử nhà bếp 5kg',SoLuong:25,DonGia:890000}]), 22250000, 'CHKH-340103', 0, 22250000, 22250000, 'Ví MoMo', 'QUYT-800103', 'Hoàn tất', '', 'PKHO-320104', 'Đơn sàn Shopee đã đối soát'],
    ['DHNG-310107', 'DL-2026-02', '01/12/2026', 'DON_LE', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 'TikTok Shop', 'KHOH-810103', 'NHAN-820104', JSON.stringify([{MaSP:'SP08',TenSP:'Khay chia ngăn kéo đa năng',SoLuong:35,DonGia:420000}]), 14700000, '', 0, 14700000, 14700000, 'Chuyển khoản', 'QUYT-800102', 'Đang giao', '', '', 'Đơn livestream TikTok'],
    ['DHNG-310108', 'DL-2026-03', '06/11/2026', 'DON_LE', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 'POS Cửa hàng', 'KHOH-810102', 'NHAN-820104', JSON.stringify([{MaSP:'SP10',TenSP:'Đèn LED quầy thu ngân',SoLuong:40,DonGia:520000}]), 20800000, '', 0, 20800000, 20800000, 'Tiền mặt', 'QUYT-800101', 'Hoàn tất', '', '', 'Bán lẻ trực tiếp tại quầy Q1'],
    ['DHNG-310109', 'DN-2026-01', '18/02/2026', 'DON_NHAP', 'NCCP-200001', 'Kho Tổng Hà Nội', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820102', JSON.stringify([{MaSP:'SP02',TenSP:'Phụ kiện tiêu chuẩn B',SoLuong:100,DonGia:130000}]), 13000000, '', 0, 13000000, 13000000, 'Chuyển khoản', 'QUYT-800102', 'Hoàn tất', 'HDNC-400101', 'PKHO-320101', 'Đã nhập kho tổng'],
    ['DHNG-310110', 'DN-2026-02', '05/12/2026', 'DON_NHAP', 'NCCP-200005', 'Xưởng Gia Công A', 'Trực tiếp / B2B', 'KHOH-810101', 'NHAN-820104', JSON.stringify([{MaSP:'SP06',TenSP:'Linh kiện thay thế K2',SoLuong:60,DonGia:95000}]), 5700000, '', 0, 5700000, 0, 'Chuyển khoản', 'QUYT-800102', 'Đang đặt hàng', '', '', 'Đơn đặt bổ sung hàng tồn ít']
  ];
  var products = getSampleProducts_();
  var partners = getSamplePartners_();
  var khList = partners.filter(function(p) { return p[1] === 'KH'; });
  var nccList = partners.filter(function(p) { return p[1] === 'NCC'; });
  var orderTypes = ['DON_BAN', 'DON_LE', 'BAO_GIA', 'DON_NHAP'];
  var channels = ['Trực tiếp / B2B', 'POS Cửa hàng', 'Shopee', 'TikTok Shop'];
  var warehouses = ['KHOH-810101', 'KHOH-810102', 'KHOH-810103'];
  var staffs = ['NHAN-820101', 'NHAN-820102', 'NHAN-820103', 'NHAN-820104'];

  for (var i = 11; i <= 50; i++) {
    var mo = ((i - 1) % 12) + 1;
    var day = ((i * 2) % 27) + 1;
    var dateStr = (day < 10 ? '0' + day : '' + day) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026';
    var loai = orderTypes[i % orderTypes.length];
    var sp = products[(i - 1) % products.length];
    var qty = 10 + (i % 25);
    var isNhap = (loai === 'DON_NHAP');
    var partner = isNhap ? nccList[(i - 1) % nccList.length] : khList[(i - 1) % khList.length];
    var unitPrice = isNhap ? sp[5] : sp[6];
    var subTotal = qty * unitPrice;
    var status = loai === 'BAO_GIA' ? 'Báo giá' : (i % 4 === 0 ? 'Đang xử lý' : 'Hoàn tất');
    var paid = status === 'Hoàn tất' ? subTotal : (status === 'Đang xử lý' ? Math.round(subTotal * 0.3) : 0);
    var codePrefix = loai === 'BAO_GIA' ? 'BG' : (loai === 'DON_LE' ? 'DL' : (isNhap ? 'DN' : 'DB'));
    rows.push([
      'DHNG-' + (310100 + i), codePrefix + '-2026-' + (i < 10 ? '0' + i : i), dateStr, loai,
      partner[0], partner[2], channels[i % channels.length], warehouses[i % warehouses.length], staffs[i % staffs.length],
      JSON.stringify([{ MaSP: sp[1], TenSP: sp[2], SoLuong: qty, DonGia: unitPrice }]),
      subTotal, '', 0, subTotal, paid, 'Chuyển khoản', 'QUYT-800102', status, '', '', 'Đơn hàng mẫu #' + i
    ]);
  }
  return rows;
}

function getSampleCustomerInvoices_() {
  var rows = [
    ['HDKH-300101', 'Hợp đồng 01', '01/07/2026', 2026, 7, 'Doanh thu bán hàng', 'KHNG-100001', 'Công ty Minh Anh', 200000000, 10, '11/07/2026', 0, 200000000, 'Quá hạn', 'Thanh toán đợt 1', 'DHNG-310103', 'NHAN-820103', 'QUYT-800102'],
    ['HDKH-300102', 'Hợp đồng 02', '01/07/2026', 2026, 7, 'Doanh thu bán hàng', 'KHNG-100002', 'Đại lý Hoàng Long', 500000000, 10, '25/12/2026', 0, 500000000, 'Chờ thanh toán', 'Gia hạn cuối năm', '', 'NHAN-820103', 'QUYT-800102'],
    ['HDKH-300103', 'Hợp đồng thầu 03', '02/07/2026', 2026, 7, 'Doanh thu bán hàng', 'KHNG-100003', 'Tập đoàn Nam Việt', 1000000000, 2, '04/07/2026', 10000000, 990000000, 'Quá hạn', 'Đã cọc 10tr', '', 'NHAN-820103', 'QUYT-800102'],
    ['HDKH-300104', 'HĐ-04/EcoMart', '10/06/2026', 2026, 6, 'Doanh thu bán hàng', 'KHNG-100004', 'Siêu thị EcoMart', 150000000, 15, '25/06/2026', 50000000, 100000000, 'Quá hạn', 'Trễ hẹn đợt 2', '', 'NHAN-820103', 'QUYT-800102'],
    ['HDKH-300105', 'HĐ-05/ThienAn', '15/07/2026', 2026, 7, 'Doanh thu khác', 'KHNG-100005', 'Đối tác Thiên An', 85000000, 15, '30/07/2026', 85000000, 0, 'Đã thanh toán', 'Đã tất toán', '', 'NHAN-820101', 'QUYT-800102'],
    ['HDKH-300106', 'HĐ-06/PhuongDong', '18/11/2026', 2026, 11, 'Doanh thu bán hàng', 'KHNG-100006', 'Chuỗi Phương Đông', 120000000, 40, '28/12/2026', 20000000, 100000000, 'Chờ thanh toán', 'Đợt 2 cuối tháng 12', '', 'NHAN-820103', 'QUYT-800102'],
    ['HDKH-300107', 'HĐ-07/AnNhien', '01/12/2026', 2026, 12, 'Doanh thu bán hàng', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 45000000, 25, '26/12/2026', 15000000, 30000000, 'Chờ thanh toán', 'Thanh toán theo lô', '', 'NHAN-820104', 'QUYT-800103'],
    ['HDKH-300108', 'HĐ-08/MinhAnh', '20/10/2026', 2026, 10, 'Doanh thu bán hàng', 'KHNG-100001', 'Công ty Minh Anh', 68000000, 15, '04/11/2026', 68000000, 0, 'Đã thanh toán', 'Đã thanh toán đủ', '', 'NHAN-820103', 'QUYT-800102']
  ];
  var khList = getSamplePartners_().filter(function(p) { return p[1] === 'KH'; });
  for (var i = 9; i <= 50; i++) {
    var kh = khList[(i - 1) % khList.length];
    var mo = ((i - 1) % 12) + 1;
    var day = ((i * 2) % 20) + 1;
    var dateStr = (day < 10 ? '0' + day : '' + day) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026';
    var dueDay = day + 7;
    var dueStr = (dueDay < 10 ? '0' + dueDay : '' + dueDay) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026';
    var total = (15 + (i % 12) * 5) * 1000000;
    var status = (i % 3 === 0) ? 'Chờ thanh toán' : 'Đã thanh toán';
    var paid = status === 'Đã thanh toán' ? total : Math.round(total * 0.4);
    var remain = total - paid;
    if (status === 'Chờ thanh toán') dueStr = '28/12/2026';
    rows.push([
      'HDKH-' + (300100 + i), 'HĐ-' + i + '/' + kh[0].slice(-3), dateStr, 2026, mo, 'Doanh thu bán hàng',
      kh[0], kh[2], total, 15, dueStr, paid, remain, status, 'Hóa đơn bán hàng #' + i, '', 'NHAN-820103', 'QUYT-800102'
    ]);
  }
  return rows;
}

function getSampleSupplierInvoices_() {
  var rows = [
    ['HDNC-400101', 'NCC-01', '01/12/2026', 2026, 12, 'Chi phí mua hàng', 'NCCP-200001', 'Kho Tổng Hà Nội', 500000000, 25, 74650000, 50000000, 24650000, '26/12/2026', 'Chờ thanh toán', '', 'DHNG-310109', 'NHAN-820102', 'QUYT-800102'],
    ['HDNC-400102', 'NCC-02', '10/06/2026', 2026, 6, 'Chi phí marketing', 'NCCP-200002', 'Agency Ads Pro', 10000000, 3, 66600000, 0, 66600000, '03/07/2026', 'Quá hạn', 'Vượt hạn mức công nợ', '', 'NHAN-820101', 'QUYT-800102'],
    ['HDNC-400103', 'NCC-03', '15/06/2026', 2026, 6, 'Chi phí bán hàng', 'NCCP-200003', 'Vận Chuyển Nhanh', 50000000, 10, 32000000, 0, 32000000, '25/06/2026', 'Quá hạn', 'Cước giao hàng T6', '', 'NHAN-820104', 'QUYT-800101'],
    ['HDNC-400104', 'NCC-04', '20/07/2026', 2026, 7, 'Chi phí khác', 'NCCP-200004', 'Tòa nhà Landmark', 100000000, 10, 22000000, 22000000, 0, '30/07/2026', 'Đã thanh toán', 'Tiền thuê kho T7', '', 'NHAN-820102', 'QUYT-800102'],
    ['HDNC-400105', 'NCC-05', '02/12/2026', 2026, 12, 'Chi phí mua hàng', 'NCCP-200005', 'Xưởng Gia Công A', 200000000, 25, 95000000, 30000000, 65000000, '27/12/2026', 'Chờ thanh toán', 'Lô gia công cuối năm', '', 'NHAN-820102', 'QUYT-800102'],
    ['HDNC-400106', 'NCC-06', '15/11/2026', 2026, 11, 'Chi phí mua hàng', 'NCCP-200001', 'Kho Tổng Hà Nội', 500000000, 15, 42000000, 42000000, 0, '30/11/2026', 'Đã thanh toán', 'Đã tất toán đợt 2', '', 'NHAN-820102', 'QUYT-800102']
  ];
  var nccList = getSamplePartners_().filter(function(p) { return p[1] === 'NCC'; });
  for (var i = 7; i <= 50; i++) {
    var ncc = nccList[(i - 1) % nccList.length];
    var mo = ((i - 1) % 12) + 1;
    var day = ((i * 2) % 20) + 1;
    var dateStr = (day < 10 ? '0' + day : '' + day) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026';
    var total = (12 + (i % 10) * 4) * 1000000;
    var status = (i % 4 === 0) ? 'Chờ thanh toán' : 'Đã thanh toán';
    var paid = status === 'Đã thanh toán' ? total : Math.round(total * 0.5);
    var remain = total - paid;
    var dueStr = status === 'Chờ thanh toán' ? '29/12/2026' : (((day + 7) < 10 ? '0' + (day + 7) : '' + (day + 7)) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026');
    rows.push([
      'HDNC-' + (400100 + i), 'NCC-' + (i < 10 ? '0' + i : i), dateStr, 2026, mo, 'Chi phí mua hàng',
      ncc[0], ncc[2], 300000000, 15, total, paid, remain, dueStr, status, 'Hóa đơn nhập hàng #' + i, '', 'NHAN-820102', 'QUYT-800102'
    ]);
  }
  return rows;
}

function getSampleProducts_() {
  var rows = [
    ['SPAM-500101', 'SP01', 'Sản phẩm chủ lực A', 'Cái', 200, 622000, 1100000, 50, 'Còn tồn', 'Hàng hóa chủ lực', 'KHOH-810101'],
    ['SPAM-500102', 'SP02', 'Phụ kiện tiêu chuẩn B', 'Cái', 150, 130000, 220000, 30, 'Còn tồn', 'Phụ kiện & Vật tư', 'KHOH-810101'],
    ['SPAM-500103', 'SP03', 'Combo Quà Tặng Cao Cấp', 'Hộp', 80, 260000, 450000, 25, 'Tồn ít', 'Hàng hóa chủ lực', 'KHOH-810102'],
    ['SPAM-500104', 'SP04', 'Thiết bị đóng gói Smart', 'Bộ', 120, 410000, 650000, 20, 'Còn tồn', 'Thiết bị Smart', 'KHOH-810101'],
    ['SPAM-500105', 'SP05', 'Vật tư tiêu hao M1', 'Thùng', 40, 180000, 310000, 15, 'Tồn ít', 'Phụ kiện & Vật tư', 'KHOH-810101'],
    ['SPAM-500106', 'SP06', 'Linh kiện thay thế K2', 'Cái', 12, 95000, 175000, 20, 'Tồn ít', 'Phụ kiện & Vật tư', 'KHOH-810101'],
    ['SPAM-500107', 'SP07', 'Cân điện tử nhà bếp 5kg', 'Cái', 75, 480000, 890000, 15, 'Còn tồn', 'Thiết bị Smart', 'KHOH-810103'],
    ['SPAM-500108', 'SP08', 'Khay chia ngăn kéo đa năng', 'Bộ', 90, 240000, 420000, 20, 'Còn tồn', 'Phụ kiện & Vật tư', 'KHOH-810103'],
    ['SPAM-500109', 'SP09', 'Máy in hóa đơn Bluetooth K80', 'Bộ', 55, 890000, 1450000, 10, 'Còn tồn', 'Thiết bị Smart', 'KHOH-810102'],
    ['SPAM-500110', 'SP10', 'Đèn LED quầy thu ngân', 'Cái', 65, 290000, 520000, 15, 'Còn tồn', 'Thiết bị Smart', 'KHOH-810102']
  ];
  var extraNames = [
    ['Máy quét mã vạch 2D không dây', 'Cái', 'Thiết bị Smart'],
    ['Ngăn kéo đựng tiền thu ngân 5 ngăn', 'Cái', 'Thiết bị Smart'],
    ['Giấy in nhiệt K80 (Thùng 50 cuộn)', 'Thùng', 'Phụ kiện & Vật tư'],
    ['Tem nhãn mã vạch decal nhiệt 50x30', 'Hộp', 'Phụ kiện & Vật tư'],
    ['Băng keo trong đóng hàng 4.8cm', 'Thùng', 'Phụ kiện & Vật tư'],
    ['Màng PE quấn pallet 2.4kg', 'Cái', 'Phụ kiện & Vật tư'],
    ['Hộp carton ship COD 20x15x10', 'Thùng', 'Phụ kiện & Vật tư'],
    ['Túi niêm phong gói hàng 28x42', 'Hộp', 'Phụ kiện & Vật tư'],
    ['Kệ trưng bày sản phẩm mica 3 tầng', 'Bộ', 'Hàng hóa chủ lực'],
    ['Bảng menu LED viết tay huỳnh quang', 'Cái', 'Thiết bị Smart'],
    ['Bộ đàm liên lạc nội bộ kho bãi', 'Bộ', 'Thiết bị Smart'],
    ['Camera IP giám sát kho Full HD', 'Cái', 'Thiết bị Smart'],
    ['Cân bàn điện tử kiểm kho 60kg', 'Cái', 'Thiết bị Smart'],
    ['Xe đẩy hàng gấp gọn tải 150kg', 'Cái', 'Hàng hóa chủ lực'],
    ['Thùng nhựa công nghiệp có nắp 60L', 'Cái', 'Phụ kiện & Vật tư'],
    ['Khay nhựa đựng linh kiện xếp tầng', 'Bộ', 'Phụ kiện & Vật tư'],
    ['Máy hàn miệng túi dập tay PFS-300', 'Cái', 'Thiết bị Smart'],
    ['Máy khò màng co nhiệt cầm tay', 'Cái', 'Thiết bị Smart'],
    ['Bộ sạc nhanh đa cổng quầy thu ngân', 'Bộ', 'Thiết bị Smart'],
    ['Giá đỡ điện thoại livestream đa năng', 'Bộ', 'Thiết bị Smart'],
    ['Đèn ring light livestream 36cm', 'Bộ', 'Thiết bị Smart'],
    ['Micro thu âm không dây cài áo', 'Bộ', 'Thiết bị Smart'],
    ['Bình giữ nhiệt quà tặng doanh nghiệp', 'Cái', 'Hàng hóa chủ lực'],
    ['Sổ tay bìa da cao cấp kèm bút ký', 'Bộ', 'Hàng hóa chủ lực'],
    ['Bộ ấm trà gốm sứ quà tặng Tết', 'Hộp', 'Hàng hóa chủ lực'],
    ['Máy pha cà phê văn phòng mini', 'Cái', 'Thiết bị Smart'],
    ['Máy lọc không khí để bàn Smart', 'Cái', 'Thiết bị Smart'],
    ['Quạt tích điện gấp gọn cầm tay', 'Cái', 'Hàng hóa chủ lực'],
    ['Ổ cắm điện thông minh hẹn giờ WiFi', 'Cái', 'Thiết bị Smart'],
    ['Bóng đèn cảm biến chuyển động kho', 'Cái', 'Thiết bị Smart'],
    ['Bộ dụng cụ sửa chữa đa năng 46 chi tiết', 'Bộ', 'Hàng hóa chủ lực'],
    ['Thước đo laser điện tử 40m', 'Cái', 'Thiết bị Smart'],
    ['Găng tay bảo hộ đóng gói chống trượt', 'Hộp', 'Phụ kiện & Vật tư'],
    ['Dao rọc giấy hợp kim kèm 10 lưỡi', 'Hộp', 'Phụ kiện & Vật tư'],
    ['Bút lông dầu ghi mã kiện hàng', 'Hộp', 'Phụ kiện & Vật tư'],
    ['Thẻ treo phân loại kệ kho hàng', 'Hộp', 'Phụ kiện & Vật tư'],
    ['Khóa số an toàn tủ hồ sơ / kho', 'Cái', 'Phụ kiện & Vật tư'],
    ['Túi chống sốc xốp hơi bọc hàng', 'Thùng', 'Phụ kiện & Vật tư'],
    ['Máy hút chân không thực phẩm mini', 'Cái', 'Thiết bị Smart'],
    ['Bộ hộp bảo quản thực phẩm kín khí', 'Bộ', 'Hàng hóa chủ lực']
  ];
  var warehouses = ['KHOH-810101', 'KHOH-810102', 'KHOH-810103'];
  for (var i = 0; i < extraNames.length; i++) {
    var num = 11 + i;
    var item = extraNames[i];
    var tonDau = 45 + ((i * 11) % 140);
    var cost = 85000 + ((i * 37000) % 750000);
    var price = Math.round(cost * 1.65 / 5000) * 5000;
    var warn = 15 + (i % 15);
    var status = (tonDau <= warn + 5 && i % 7 === 0) ? 'Tồn ít' : 'Còn tồn';
    rows.push([
      'SPAM-' + (500100 + num), 'SP' + num, item[0], item[1],
      tonDau, cost, price, warn, status, item[2], warehouses[i % warehouses.length]
    ]);
  }
  return rows;
}

function getSampleStockSlips_() {
  var rows = [
    ['PKHO-320101', 'PNK-2026-01', '18/02/2026', 'NHAP', 'KHOH-810101', 'NCCP-200001', 'NHAN-820104', JSON.stringify([{MaSP:'SP02',TenSP:'Phụ kiện tiêu chuẩn B',SoLuong:20,DonGia:130000}]), 2600000, 'Đã duyệt', 'Nhập bổ sung kệ A2'],
    ['PKHO-320102', 'PNK-2026-02', '10/08/2026', 'NHAP', 'KHOH-810103', 'NCCP-200005', 'NHAN-820104', JSON.stringify([{MaSP:'SP07',TenSP:'Cân điện tử nhà bếp 5kg',SoLuong:15,DonGia:480000}]), 7200000, 'Đã duyệt', 'Nhập hàng bán sàn TMĐT'],
    ['PKHO-320103', 'PXK-2026-01', '12/01/2026', 'XUAT', 'KHOH-810101', 'KHNG-100001', 'NHAN-820104', JSON.stringify([{MaSP:'SP01',TenSP:'Sản phẩm chủ lực A',SoLuong:10,DonGia:622000}]), 6220000, 'Đã duyệt', 'Xuất mẫu kèm đơn sỉ Minh Anh'],
    ['PKHO-320104', 'PXK-2026-02', '08/08/2026', 'XUAT', 'KHOH-810103', 'KHNG-100007', 'NHAN-820104', JSON.stringify([{MaSP:'SP07',TenSP:'Cân điện tử nhà bếp 5kg',SoLuong:10,DonGia:480000}]), 4800000, 'Đã duyệt', 'Xuất giao đơn Shopee'],
    ['PKHO-320105', 'KK-2026-Q3', '30/09/2026', 'KIEM_KE', 'KHOH-810101', '', 'NHAN-820102', JSON.stringify([{MaSP:'SP01',TenSP:'Sản phẩm chủ lực A',TonSoSach:170,TonThucTe:170,ChenhLech:0,DonGia:622000},{MaSP:'SP06',TenSP:'Linh kiện thay thế K2',TonSoSach:12,TonThucTe:12,ChenhLech:0,DonGia:95000}]), 0, 'Đã duyệt', 'Kiểm kê định kỳ cuối Quý 3'],
    ['PKHO-320106', 'DC-2026-11', '25/11/2026', 'DIEU_CHINH', 'KHOH-810102', '', 'NHAN-820104', JSON.stringify([{MaSP:'SP03',TenSP:'Combo Quà Tặng Cao Cấp',TonSoSach:20,TonThucTe:18,ChenhLech:-2,SoLuong:2,DonGia:260000}]), 520000, 'Đã duyệt', 'Điều chỉnh hao hụt vỏ hộp trưng bày']
  ];
  var products = getSampleProducts_();
  var partners = getSamplePartners_();
  var khList = partners.filter(function(p) { return p[1] === 'KH'; });
  var nccList = partners.filter(function(p) { return p[1] === 'NCC'; });
  var warehouses = ['KHOH-810101', 'KHOH-810102', 'KHOH-810103'];
  for (var i = 7; i <= 50; i++) {
    var mo = ((i - 1) % 12) + 1;
    var day = ((i * 2) % 27) + 1;
    var dateStr = (day < 10 ? '0' + day : '' + day) + '/' + (mo < 10 ? '0' + mo : '' + mo) + '/2026';
    var sp = products[(i - 1) % products.length];
    var isNhap = (i % 2 === 1);
    var loai = (i % 10 === 0) ? 'KIEM_KE' : (isNhap ? 'NHAP' : 'XUAT');
    var partner = isNhap ? nccList[(i - 1) % nccList.length] : khList[(i - 1) % khList.length];
    var qty = 5 + (i % 15);
    var prefix = loai === 'NHAP' ? 'PNK' : (loai === 'XUAT' ? 'PXK' : 'KK');
    var detail = loai === 'KIEM_KE'
      ? JSON.stringify([{ MaSP: sp[1], TenSP: sp[2], TonSoSach: sp[4], TonThucTe: sp[4], ChenhLech: 0, DonGia: sp[5] }])
      : JSON.stringify([{ MaSP: sp[1], TenSP: sp[2], SoLuong: qty, DonGia: sp[5] }]);
    rows.push([
      'PKHO-' + (320100 + i), prefix + '-2026-' + (i < 10 ? '0' + i : i), dateStr, loai,
      warehouses[i % warehouses.length], (loai === 'KIEM_KE' ? '' : partner[0]), 'NHAN-820104',
      detail, (loai === 'KIEM_KE' ? 0 : qty * sp[5]), 'Đã duyệt', 'Phiếu kho #' + i + ' (' + sp[2] + ')'
    ]);
  }
  return rows;
}

function getSampleRecurringPayroll_() {
  return [
    ['CPDK-330101', 'Thuê mặt bằng & kho tổng Q3', 'DINH_KY', 'Chi phí khác', 22000000, 'Hàng tháng', '25/12/2026', 'QUYT-800102', 'NHAN-820102', '25/11/2026', 'Đang áp dụng', 'Hợp đồng thuê Tòa nhà Landmark'],
    ['CPDK-330102', 'Internet cáp quang & Phần mềm', 'DINH_KY', 'Chi phí khác', 1850000, 'Hàng tháng', '20/12/2026', 'QUYT-800102', 'NHAN-820102', '20/11/2026', 'Đang áp dụng', 'Gói doanh nghiệp + Cloud'],
    ['CPDK-330103', 'Điện nước kho hàng & cửa hàng', 'DINH_KY', 'Chi phí khác', 3400000, 'Hàng tháng', '28/12/2026', 'QUYT-800101', 'NHAN-820102', '28/11/2026', 'Đang áp dụng', 'Thanh toán tiền mặt'],
    ['CPDK-330104', 'Ngân sách Ads cố định sàn TMĐT', 'DINH_KY', 'Chi phí marketing', 12000000, 'Hàng tháng', '15/12/2026', 'QUYT-800102', 'NHAN-820101', '15/11/2026', 'Đang áp dụng', 'Chạy duy trì Shopee & TikTok'],
    ['CPDK-330105', 'Lương Quản lý (Nguyễn Minh Khôi)', 'LUONG', 'Chi phí nhân công', 18000000, 'Hàng tháng', '30/12/2026', 'QUYT-800102', 'NHAN-820101', '30/11/2026', 'Đang áp dụng', 'Lương cứng + phụ cấp'],
    ['CPDK-330106', 'Lương Kế toán (Trần Thu Hà)', 'LUONG', 'Chi phí nhân công', 12500000, 'Hàng tháng', '30/12/2026', 'QUYT-800102', 'NHAN-820102', '30/11/2026', 'Đang áp dụng', 'Lương cơ bản + trách nhiệm'],
    ['CPDK-330107', 'Lương Sales B2B (Lê Hoàng Nam)', 'LUONG', 'Chi phí nhân công', 10000000, 'Hàng tháng', '30/12/2026', 'QUYT-800102', 'NHAN-820103', '30/11/2026', 'Đang áp dụng', 'Chưa tính hoa hồng doanh số'],
    ['CPDK-330108', 'Lương Kho & Online (Phạm Thảo Vy)', 'LUONG', 'Chi phí nhân công', 9500000, 'Hàng tháng', '30/12/2026', 'QUYT-800102', 'NHAN-820104', '30/11/2026', 'Đang áp dụng', 'Chăm sóc đơn TMĐT & kho']
  ];
}

function getSampleDiscounts_() {
  return [
    ['CHKH-340101', 'VIP5', 'Chiết khấu Khách VIP 5%', 'KHACH_HANG', 'PERCENT', 5, 20000000, '01/01/2026', '31/12/2026', 'Đang áp dụng', 'Áp dụng đơn từ 20 triệu'],
    ['CHKH-340102', 'SI500', 'Giảm 5% đơn sỉ đại lý', 'DON_HANG', 'PERCENT', 5, 10000000, '01/06/2026', '31/12/2026', 'Đang áp dụng', 'Áp dụng đơn sỉ từ 10 triệu'],
    ['CHKH-340103', 'SHOPEE50K', 'Voucher sàn Shopee 50.000đ', 'KENH_BAN', 'AMOUNT', 50000, 500000, '01/07/2026', '31/12/2026', 'Đang áp dụng', 'Hỗ trợ phí ship đơn Shopee'],
    ['CHKH-340104', 'SUMMER26', 'Khuyến mãi Hè 2026 (Hết hạn)', 'NHOM_SP', 'PERCENT', 10, 5000000, '01/05/2026', '31/08/2026', 'Tạm dừng', 'Đã kết thúc chiến dịch hè']
  ];
}

function getSamplePartners_() {
  var rows = [
    ['KHNG-100001', 'KH', 'Công ty Minh Anh', '0901112233', 300000000, 'Khách VIP', 'ketoan@minhanh.vn', '12 Lê Lợi, Q.1, TP.HCM', '0312001122', 'Khách VIP'],
    ['KHNG-100002', 'KH', 'Đại lý Hoàng Long', '0902223344', 500000000, 'Đại lý cấp 1', 'hoanglong@dl.vn', '88 Trần Hưng Đạo, TP.HCM', '0312002233', 'Đại lý'],
    ['KHNG-100003', 'KH', 'Tập đoàn Nam Việt', '0903334455', 1000000000, 'Khách dự án', 'finance@namviet.vn', '200 Nguyễn Văn Linh, Q.7', '0312003344', 'Doanh nghiệp'],
    ['KHNG-100004', 'KH', 'Siêu thị EcoMart', '0904445566', 250000000, 'Chuỗi bán lẻ', 'muahang@ecomart.vn', '45 Cộng Hòa, Tân Bình', '0312004455', 'Đại lý'],
    ['KHNG-100005', 'KH', 'Đối tác Thiên An', '0905556677', 150000000, '', 'info@thienan.vn', '19 Võ Văn Tần, Q.3', '0312005566', 'Doanh nghiệp'],
    ['KHNG-100006', 'KH', 'Chuỗi Phương Đông', '0906667788', 200000000, '', 'pos@phuongdong.vn', '310 Phan Xích Long, Phú Nhuận', '0312006677', 'Đại lý'],
    ['KHNG-100007', 'KH', 'Shop Gia Dụng An Nhiên', '0907778899', 80000000, 'Kênh sỉ & TMĐT', 'annhien.shop@gmail.com', '56 Quang Trung, Gò Vấp', '', 'Khách lẻ'],
    ['NCCP-200001', 'NCC', 'Kho Tổng Hà Nội', '0988776655', 500000000, 'Nguồn hàng chính', 'sales@khotonghn.vn', 'KCN Long Biên, Hà Nội', '0108991122', 'NCC chính'],
    ['NCCP-200002', 'NCC', 'Agency Ads Pro', '0977665544', 10000000, 'Đối tác truyền thông', 'billing@adspro.vn', '72 Hai Bà Trưng, Q.1', '0315667788', 'Dịch vụ'],
    ['NCCP-200003', 'NCC', 'Vận Chuyển Nhanh', '0966554433', 50000000, 'Logistics & Giao nhận', 'ops@vcnhanh.vn', '14 Trường Sơn, Tân Bình', '0314556677', 'Vận chuyển'],
    ['NCCP-200004', 'NCC', 'Tòa nhà Landmark', '0955443322', 100000000, 'Mặt bằng & kho bãi', 'ql@landmark.vn', '208 Nguyễn Hữu Cảnh, Bình Thạnh', '0313445566', 'Mặt bằng'],
    ['NCCP-200005', 'NCC', 'Xưởng Gia Công A', '0944332211', 200000000, 'Gia công & phụ kiện', 'xuonga@giacong.vn', 'KCN Tân Tạo, Bình Tân', '0316778899', 'NCC chính']
  ];
  var khNames = [
    'Công ty TNHH Hưng Thịnh', 'Cửa hàng Tiện Lợi 24h', 'Đại lý Miền Tây', 'Siêu thị Mini Bảo An',
    'Công ty CP Ánh Dương', 'Nhà phân phối Kim Long', 'Chuỗi Cửa hàng Sống Xanh', 'Công ty TM Đại Phát',
    'Shop Mẹ & Bé Thảo Nguyên', 'Công ty Nội Thất Hòa Bình', 'Đại lý Điện Máy Xanh Phát', 'Hộ KD Bách Hóa Cô Tư',
    'Công ty Sự Kiện Sao Việt', 'Trung tâm Đào Tạo Trí Tuệ', 'Nhà hàng Bếp Việt', 'Chuỗi Cà Phê Phố Cổ',
    'Công ty In Ấn Sắc Màu', 'Shop Thời Trang Urban', 'Đại lý Vật Tư Nông Nghiệp', 'Công ty Logistics Sài Gòn',
    'Hợp tác xã Nông Sản Sạch', 'Phòng khám Đa khoa Tâm Đức', 'Công ty Dược Phẩm An Khang'
  ];
  var khGroups = ['Khách VIP', 'Đại lý', 'Doanh nghiệp', 'Khách lẻ'];
  for (var i = 0; i < khNames.length; i++) {
    var num = 8 + i;
    var suffix = num < 10 ? '0' + num : '' + num;
    rows.push([
      'KHNG-1000' + suffix, 'KH', khNames[i], '091' + (1000000 + num * 12345).toString().slice(0, 7),
      100000000 + (i % 5) * 50000000, 'Khách hàng định kỳ', 'contact' + num + '@khachhang.vn',
      (10 + num * 3) + ' Nguyễn Trãi, TP.HCM', '0318000' + suffix, khGroups[i % khGroups.length]
    ]);
  }
  var nccNames = [
    'Xưởng Bao Bì Bình Minh', 'Công ty Nhựa Duy Tân', 'Tổng Kho Phụ Kiện Miền Nam', 'Đơn vị Chuyển Phát GHTK',
    'Công ty Thiết Bị POS Việt', 'Nhà máy Giấy Bãi Bằng', 'Kho Sỉ Gia Dụng Thủ Đức', 'Xưởng In Tem Nhãn Pro',
    'Công ty Viễn Thông VNPT', 'Điện lực TP.HCM (EVN)', 'Công ty Phần Mềm MISA', 'Xưởng Cơ Khí Tân Tiến',
    'Nhà cung cấp Sỉ Linh Kiện 365', 'Công ty Bảo Vệ An Ninh', 'Dịch vụ Vệ Sinh Công Nghiệp'
  ];
  var nccGroups = ['NCC chính', 'Vận chuyển', 'Dịch vụ', 'Mặt bằng'];
  for (var j = 0; j < nccNames.length; j++) {
    var nNum = 6 + j;
    var nSuffix = nNum < 10 ? '0' + nNum : '' + nNum;
    rows.push([
      'NCCP-2000' + nSuffix, 'NCC', nccNames[j], '098' + (2000000 + nNum * 11111).toString().slice(0, 7),
      150000000 + (j % 4) * 50000000, 'Nhà cung cấp uy tín', 'sales' + nNum + '@nhacungcap.vn',
      'KCN Sóng Thần, Bình Dương', '0319000' + nSuffix, nccGroups[j % nccGroups.length]
    ]);
  }
  return rows;
}

function getSampleCategories_() {
  return [
    ['DMUC-600101', 'THU', 'Doanh thu bán hàng', 'Bán lẻ, sỉ & hợp đồng', 'THU-BH'],
    ['DMUC-600102', 'THU', 'Hoa hồng', 'Hoa hồng đại lý / sàn', 'THU-HH'],
    ['DMUC-600103', 'THU', 'Thu công nợ KH', 'Tự động sinh khi thu tiền hóa đơn', 'THU-CN'],
    ['DMUC-600104', 'THU', 'Doanh thu khác', 'Phí dịch vụ & thu nhập khác', 'THU-KHAC'],
    ['DMUC-600105', 'CHI', 'Chi phí mua hàng', 'Nhập kho hàng hóa', 'CHI-MH'],
    ['DMUC-600106', 'CHI', 'Chi phí nhân công', 'Lương, thưởng & hoa hồng NV', 'CHI-NC'],
    ['DMUC-600107', 'CHI', 'Chi phí bán hàng', 'Vận chuyển, đóng gói & sàn', 'CHI-BH'],
    ['DMUC-600108', 'CHI', 'Chi phí marketing', 'Quảng cáo & khuyến mãi', 'CHI-MKT'],
    ['DMUC-600109', 'CHI', 'Trả nợ NCC', 'Tự động sinh khi trả nợ NCC', 'CHI-CN'],
    ['DMUC-600110', 'CHI', 'Chi phí khác', 'Thuê mặt bằng, điện nước & khác', 'CHI-KHAC'],
    ['DMUC-600111', 'DVT', 'Cái', 'Đơn vị đếm từng chiếc', 'CAI'],
    ['DMUC-600112', 'DVT', 'Hộp', 'Đóng gói theo hộp', 'HOP'],
    ['DMUC-600113', 'DVT', 'Bộ', 'Combo hoặc bộ thiết bị', 'BO'],
    ['DMUC-600114', 'DVT', 'Thùng', 'Thùng hàng lớn', 'THUNG'],
    ['DMUC-600115', 'NHOM_SP', 'Hàng hóa chủ lực', 'Sản phẩm doanh số chính', 'NSP-CHULUC'],
    ['DMUC-600116', 'NHOM_SP', 'Phụ kiện & Vật tư', 'Phụ kiện bổ sung & tiêu hao', 'NSP-PHUKIEN'],
    ['DMUC-600117', 'NHOM_SP', 'Thiết bị Smart', 'Thiết bị điện tử & POS', 'NSP-SMART'],
    ['DMUC-600118', 'HTTT', 'Tiền mặt', 'Thu chi tại két tiền mặt', 'TM'],
    ['DMUC-600119', 'HTTT', 'Chuyển khoản', 'Chuyển khoản ngân hàng / VietQR', 'CK'],
    ['DMUC-600120', 'HTTT', 'Ví MoMo', 'Ví điện tử / Thẻ POS', 'MOMO'],
    ['DMUC-600121', 'KENH_BAN', 'Trực tiếp / B2B', 'Khách doanh nghiệp & đại lý', 'KB-B2B'],
    ['DMUC-600122', 'KENH_BAN', 'POS Cửa hàng', 'Khách mua trực tiếp tại shop', 'KB-POS'],
    ['DMUC-600123', 'KENH_BAN', 'Shopee', 'Gian hàng TMĐT Shopee', 'KB-SHOPEE'],
    ['DMUC-600124', 'KENH_BAN', 'TikTok Shop', 'Bán hàng livestream TikTok', 'KB-TIKTOK']
  ];
}

function getSampleFunds_() {
  return [
    ['QUYT-800101', 'TM-01', 'Quỹ Tiền Mặt Tại Quầy', 'TIEN_MAT', '', '', 'Thủ quỹ Minh Khôi', 35000000, 'Đang hoạt động', 'Chi tiêu vặt & thu tiền mặt POS'],
    ['QUYT-800102', 'VCB-01', 'TK Ngân Hàng Vietcombank', 'NGAN_HANG', '0071001234567', 'VCB', 'CONG TY TNHH FILE DI LAM', 180000000, 'Đang hoạt động', 'Tài khoản nhận chuyển khoản & VietQR chính'],
    ['QUYT-800103', 'MOMO-01', 'Ví Điện Tử MoMo Business', 'VI_DIEN_TU', '0938134576', 'MoMo', 'FILE DI LAM SHOP', 12000000, 'Đang hoạt động', 'Đối soát đơn Shopee & QR tại quầy']
  ];
}

function getSampleWarehouses_() {
  return [
    ['KHOH-810101', 'KHO-TONG', 'Kho Tổng HCM', 'KCN Tân Bình, TP.HCM', 'Phạm Thảo Vy', 'Đang hoạt động', 'Kho chính nhập hàng sỉ'],
    ['KHOH-810102', 'KHO-Q1', 'Kho Cửa Hàng Q1', '128 Nguyễn Thị Minh Khai, Q.3', 'Lê Hoàng Nam', 'Đang hoạt động', 'Kho trưng bày & bán POS'],
    ['KHOH-810103', 'KHO-ONL', 'Kho Hàng Online TMĐT', '56 Quang Trung, Gò Vấp', 'Phạm Thảo Vy', 'Đang hoạt động', 'Kho đóng gói Shopee & TikTok']
  ];
}

function getSampleStaff_() {
  return [
    ['NHAN-820101', 'NV01', 'Nguyễn Minh Khôi', '0938134576', 'Quản lý', 'Ban Giám Đốc', 18000000, 0, 'Đang làm việc', 'Chủ sở hữu & phê duyệt chi'],
    ['NHAN-820102', 'NV02', 'Trần Thu Hà', '0912345678', 'Kế toán trưởng', 'Kế Toán', 12500000, 0, 'Đang làm việc', 'Quản lý quỹ, công nợ & chốt sổ'],
    ['NHAN-820103', 'NV03', 'Lê Hoàng Nam', '0913456789', 'Sales B2B', 'Kinh Doanh', 10000000, 3, 'Đang làm việc', 'Hoa hồng 3% doanh số B2B'],
    ['NHAN-820104', 'NV04', 'Phạm Thảo Vy', '0914567890', 'NV Kho & Online', 'Vận Hành', 9500000, 2, 'Đang làm việc', 'Phụ trách đơn TMĐT & kiểm kê kho']
  ];
}

function getSampleMessageTemplates_() {
  return [
    ['TNMU-830101', 'NHAC_NO_NHE', 'Nhắc nợ đến hạn nhẹ nhàng', 'Nhắc nợ', 'Chào {{ten_doi_tac}}, bên {{ten_cong_ty}} xin gửi thông tin hóa đơn {{ma_chung_tu}} (ngày {{ngay_chung_tu}}) còn lại {{so_tien_con_lai}}, hạn thanh toán {{han_thanh_toan}}. Nhờ anh/chị kiểm tra và chuyển khoản giúp bên em theo {{thong_tin_ck}}. Cần hỗ trợ vui lòng gọi {{hotline}}. Xin cảm ơn!', 'Đang dùng'],
    ['TNMU-830102', 'NHAC_NO_QUA_HAN', 'Nhắc nợ quá hạn khẩn', 'Nhắc nợ', 'Kính gửi {{ten_doi_tac}}, hóa đơn {{ma_chung_tu}} số tiền còn lại {{so_tien_con_lai}} đã quá hạn thanh toán {{so_ngay_tre}} ngày (hạn {{han_thanh_toan}}). Rất mong quý đối tác ưu tiên tất toán sớm về {{thong_tin_ck}} để không gián đoạn đơn hàng tiếp theo. LH: {{hotline}}.', 'Đang dùng'],
    ['TNMU-830103', 'GUI_BAO_GIA', 'Gửi báo giá / Xác nhận đơn hàng', 'Đơn hàng', 'Chào {{ten_doi_tac}}, {{ten_cong_ty}} gửi xác nhận đơn hàng/báo giá {{ma_chung_tu}} ngày {{ngay_chung_tu}} với tổng giá trị {{tong_tien}} (đã cọc {{da_thanh_toan}}, còn lại {{so_tien_con_lai}}). Thông tin thanh toán: {{thong_tin_ck}}. Hotline hỗ trợ: {{hotline}}.', 'Đang dùng'],
    ['TNMU-830104', 'XAC_NHAN_THU', 'Xác nhận đã nhận thanh toán', 'CSKH', '{{ten_cong_ty}} xác nhận đã nhận đủ khoản thanh toán cho chứng từ {{ma_chung_tu}} từ {{ten_doi_tac}}. Số dư còn lại: {{so_tien_con_lai}}. Chân thành cảm ơn quý khách đã đồng hành!', 'Đang dùng'],
    ['TNMU-830105', 'CHAM_SOC_DON', 'Cảm ơn & Mời đặt lại', 'CSKH', 'Chào {{ten_doi_tac}}, cảm ơn anh/chị đã tin tưởng sản phẩm của {{ten_cong_ty}}. Nếu cần bổ sung hàng hoặc xuất hóa đơn mới, nhắn Zalo hoặc gọi {{hotline}} để được ưu tiên xuất kho ngay nhé!', 'Đang dùng']
  ];
}

function getSamplePrintTemplates_() {
  return [
    ['BMAU-840101', 'PHIEU_THU', 'PHIẾU THU TIỀN', 'Liên 1: Lưu Kế toán / Giao khách hàng', 'A5', true, true, 'Người lập phiếu', 'Người nộp tiền', 'Chứng từ được xuất tự động từ Hệ thống Quản Trị Tài Chính Mini v2.0.0 — FILE ĐI LÀM.', 'Mẫu chuẩn Phiếu Thu A5/A4'],
    ['BMAU-840102', 'PHIEU_CHI', 'PHIẾU CHI TIỀN', 'Liên 1: Lưu Kế toán / Thủ quỹ', 'A5', true, false, 'Người lập phiếu', 'Người nhận tiền', 'Vui lòng kiểm tra kỹ số tiền và nội dung chi trước khi ký nhận.', 'Mẫu chuẩn Phiếu Chi A5/A4'],
    ['BMAU-840103', 'HOA_DON', 'HÓA ĐƠN BÁN HÀNG & ĐƠN ĐẶT HÀNG', 'Kiêm phiếu giao nhận hàng hóa', 'A4', true, true, 'Đại diện bên bán', 'Khách hàng ký nhận', 'Quét mã VietQR để thanh toán chính xác số tiền. Hỗ trợ bảo hành & đối soát: ' + DEFAULT_HOTLINE, 'Mẫu chuẩn Hóa đơn A4/A5'],
    ['BMAU-840104', 'DOI_CHIEU_CONG_NO', 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', 'Tổng hợp các hóa đơn chưa tất toán', 'A4', true, true, 'Kế toán công nợ', 'Đại diện đối tác', 'Hai bên xác nhận số dư công nợ là chính xác đến ngày lập biên bản.', 'Mẫu Đối chiếu công nợ A4'],
    ['BMAU-840105', 'PHIEU_KHO', 'PHIẾU XUẤT / NHẬP / KIỂM KÊ KHO', 'Chứng từ biến động hàng hóa trong kho', 'A4', true, false, 'Thủ kho / Người lập', 'Người giao / Nhận hàng', 'Số lượng thực tế được đối chiếu và cập nhật trực tiếp vào báo cáo XNT.', 'Mẫu Phiếu Kho A4/A5'],
    ['BMAU-840106', 'PHIEU_TAM_THU', 'PHIẾU TẠM THU & MÃ QR THANH TOÁN', 'Quét mã VietQR để thanh toán nhanh cho đơn hàng', 'A5', true, true, 'Nhân viên bán hàng', 'Khách hàng xác nhận', 'Quét mã VietQR đúng số tiền và nội dung để hệ thống xuất Hóa đơn chính thức.', 'Mẫu Phiếu Tạm Thu kèm QR A5/A4'],
    ['BMAU-840107', 'PHIEU_KET_CA', 'PHIẾU BÀN GIAO & KẾT CA LÀM VIỆC', 'Đối soát tiền mặt trong két & chuyển khoản QR theo ca', 'A5', true, false, 'Trưởng ca / Quản lý', 'Chủ cửa hàng kiểm tra', 'Quản lý kiểm đếm tiền két thực tế trước khi ký bàn giao ca.', 'Mẫu Phiếu Kết Ca A5/K80']
  ];
}

function getSampleProvisionalReceipts_() {
  return [
    ['TTHU-350101', 'TT-2026-01', '06/12/2026', 'KHNG-100004', 'Siêu thị EcoMart', 13500000, 'QUYT-800102', 'TT TT-2026-01 DB-2026-03', 'DHNG-310105', '', JSON.stringify([{MaSP:'SP03',TenSP:'Combo Quà Tặng Cao Cấp',SoLuong:30,DonGia:450000}]), 'Chờ thanh toán QR', '', '', 'NHAN-820103', 'Quét QR thanh toán đơn sỉ T12'],
    ['TTHU-350102', 'TT-2026-02', '07/12/2026', 'KHNG-100002', 'Đại lý Hoàng Long', 7350000, 'QUYT-800102', 'TT TT-2026-02 DB-2026-02', 'DHNG-310104', '', JSON.stringify([{MaSP:'SP04',TenSP:'Thiết bị đóng gói Smart',SoLuong:20,DonGia:650000}]), 'Chờ thanh toán QR', '', '', 'NHAN-820103', 'Thu phần tiền hàng còn lại qua QR'],
    ['TTHU-350103', 'TT-2026-03', '02/12/2026', 'KHNG-100005', 'Đối tác Thiên An', 35000000, 'QUYT-800102', 'TT TT-2026-03 HD-05', '', 'HDKH-300105', JSON.stringify([]), 'Đã thanh toán', 'GDIC-100221', '02/12/2026', 'NHAN-820102', 'Khách đã quét QR thanh toán thành công'],
    ['TTHU-350104', 'TT-2026-04', '06/11/2026', 'KHNG-100007', 'Shop Gia Dụng An Nhiên', 20800000, 'QUYT-800102', 'TT TT-2026-04 DL-2026-03', 'DHNG-310108', '', JSON.stringify([{MaSP:'SP10',TenSP:'Đèn LED quầy thu ngân',SoLuong:40,DonGia:520000}]), 'Đã thanh toán', 'GDIC-100219', '06/11/2026', 'NHAN-820104', 'Đã xuất hóa đơn bán hàng']
  ];
}

function getSampleWorkShifts_() {
  return [
    ['SHFT-910101', 'CA-20261206-SANG', '06/12/2026', '07:30', 'NHAN-820103', 'Lê Minh Tuấn', 1000000, 'Đã đóng', '06/12/2026', '14:00', 'Trần Thu Hà', 3200000, 350000, 4800000, 3850000, 3850000, 0, 'Ca sáng khớp 100% tiền két, đã lau dọn quầy.', JSON.stringify([{id:'CHKL-920101',done:true,at:'07:35',by:'Lê Minh Tuấn'},{id:'CHKL-920102',done:true,at:'07:40',by:'Lê Minh Tuấn'}]), JSON.stringify([])],
    ['SHFT-910102', 'CA-20261207-CHIEU', '07/12/2026', '14:00', 'NHAN-820104', 'Phạm Ngọc Lan', 1000000, 'Đang mở', '', '', '', 0, 0, 0, 1000000, 0, 0, 'Ca bán hàng hiện tại đang mở', JSON.stringify([{id:'CHKL-920101',done:true,at:'14:05',by:'Phạm Ngọc Lan'}]), JSON.stringify([])]
  ];
}

function getSampleChecklists_() {
  return [
    ['CHKL-920101', 'Đếm tiền lẻ đầu ca & kiểm tra kết nối máy/QR', 'Đầu ca', 'Nhân viên', true, 1, 'Đang áp dụng', 'Đảm bảo đủ tiền thối cho khách'],
    ['CHKL-920102', 'Lau dọn quầy thu ngân, dụng cụ và kiểm tra hàng trưng bày', 'Đầu ca', 'Nhân viên', true, 2, 'Đang áp dụng', 'Sẵn sàng trước giờ mở cửa'],
    ['CHKL-920103', 'Kiểm tra nguyên liệu / hàng tồn sắp hết để báo Quản lý', 'Trong ca', 'Nhân viên', false, 3, 'Đang áp dụng', 'Báo trước khi hết giờ cao điểm'],
    ['CHKL-920104', 'Xác nhận đủ toàn bộ Phiếu Tạm Thu QR đã thu tiền trong ca', 'Đóng ca', 'Quản lý', true, 4, 'Đang áp dụng', 'Không bỏ sót bill khách đã chuyển khoản'],
    ['CHKL-920105', 'Kiểm đếm tiền mặt trong két, nhập số thực tế & đóng ca bàn giao', 'Đóng ca', 'Quản lý', true, 5, 'Đang áp dụng', 'Chụp ảnh hoặc ký phiếu kết ca gửi Chủ']
  ];
}

function getSampleSettingsRows_() {
  return [
    ['ten_doanh_nghiep', 'CÔNG TY TNHH FILE ĐI LÀM'],
    ['hotline', DEFAULT_HOTLINE],
    ['nam_tai_chinh', '2026'],
    ['heading_1', 'FILE ĐI LÀM'],
    ['heading_2', 'Quản Trị Tài Chính Mini'],
    ['primary_color', '#059669'],
    ['logo_data_uri', ''],
    ['dia_chi', '128 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh'],
    ['ma_so_thue', '0316889922'],
    ['chu_so_huu', 'Nguyễn Minh Khôi'],
    ['ngan_hang', 'VCB'],
    ['so_tai_khoan', '0071001234567'],
    ['chu_tai_khoan', 'CONG TY TNHH FILE DI LAM'],
    ['pin_owner', '1234'],
    ['pin_manager', '1111'],
    ['pin_staff', '0000'],
    ['default_role', 'OWNER'],
    ['default_paper_size', 'K80']
  ];
}
