/**
 * ============================================================================
 * FILE ĐI LÀM — WEEKLY PLANNER & ROUTINE DASHBOARD (UNIFIED CLEAN EDITION)
 * ============================================================================
 * Gộp toàn bộ logic từ Mã.gs, LichSu.gs và CopySafe.gs thành 1 file duy nhất.
 * - Lược bỏ toàn bộ code vá/migration đời cũ (V2–V13) và hàm dev hardcode.
 * - Menu gọn gàng cho người dùng cuối.
 * - Chọn ngày thông minh: Date Picker tại B3 + Click lịch mini B5:I10 (không phụ thuộc DocumentProperties).
 * - Lưu lịch sử đa tuần tự động vào sheet ẩn WP_HISTORY_STABLE.
 * - Tương thích 100% khi khách nhân bản file (/copy) nhờ sheet trạng thái WP_COPYSAFE_STATE.
 * - Tích hợp hàm wpReleaseCleanAndPolish() để dọn sạch sheet ẩn rác & chuẩn hóa format trước khi bàn giao.
 */

const WP = {
  main: 'Weekly Planner',
  db: 'DB_PLANNER',
  history: 'WP_HISTORY_STABLE',
  state: 'WP_COPYSAFE_STATE',
  tz: 'Asia/Ho_Chi_Minh',
  cols: [11, 14, 17, 20, 23, 26, 29], // K, N, Q, T, W, Z, AC
  colLetters: ['K', 'N', 'Q', 'T', 'W', 'Z', 'AC'],
  defaultLayout: {
    tasks: 14,
    goals: 10,
    noteHead: 32,
    noteDetailStart: 34,
    goalStart: 32,
    notes: 8
  }
};

/* ============================================================================
 * 1. TRIGGERS TỰ ĐỘNG (ẨN HOÀN TOÀN MENU TRÊN THANH CÔNG CỤ)
 * ============================================================================ */

function onEdit(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== WP.main) return;

  const rg = e.range;
  const r = rg.getRow();
  const c = rg.getColumn();

  // 1. Thay đổi ngày tại ô B3 -> Tự lưu tuần cũ & nhảy sang tuần chứa ngày mới
  if (r === 3 && c === 2) {
    const date = wpParseAnyDate_(rg.getValue());
    if (!date) return;
    try {
      wpSwitch(date);
    } catch (err) {
      console.error('Chuyển tuần từ B3: ' + (err.stack || err.message));
      try {
        const oldKey = wpStateWeek_();
        if (oldKey) rg.setValue(wpFromKey(oldKey));
      } catch (restoreErr) {
        console.error('Không thể khôi phục B3: ' + restoreErr.message);
      }
      SpreadsheetApp.getActive().toast(err.message, 'FILE ĐI LÀM — LỖI', 8);
    }
    return;
  }

  // 1b. Chọn Tuần từ Dropdown F3 -> Tự lưu tuần cũ & nhảy sang tuần mới
  if (r === 3 && c === 6) {
    const val = String(rg.getDisplayValue() || '').trim();
    const m = val.match(/^(\d{1,2})\/(\d{1,2})\s*[–-]\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return;
    let startYear = Number(m[5]);
    const startMonth = Number(m[2]);
    const endMonth = Number(m[4]);
    if (startMonth === 12 && endMonth === 1) startYear -= 1; // Tuần giao thừa năm cũ -> năm mới
    const targetDate = new Date(startYear, startMonth - 1, Number(m[1]), 12);
    if (isNaN(targetDate.getTime())) return;
    try {
      wpSwitch(targetDate);
    } catch (err) {
      console.error('Chuyển tuần từ F3: ' + (err.stack || err.message));
      SpreadsheetApp.getActive().toast(err.message, 'FILE ĐI LÀM — LỖI', 8);
    }
    return;
  }

  // 2. Sửa Task / Checkbox -> Cập nhật Dashboard & biểu đồ tức thì
  const cfg = wpLayout_();
  if (r >= 16 && r < 16 + cfg.tasks && c >= 11 && c <= 31) {
    try {
      wpUpdateDashboard();
    } catch (err) {
      console.error('Cập nhật Dashboard: ' + err.message);
    }
  }
}

function onSelectionChange(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== WP.main) return;

  const rg = e.range;
  const r = rg.getRow();
  const c = rg.getColumn();

  // Click vào 1 ô ngày trong lịch mini C5:I10
  if (r < 5 || r > 10 || c < 3 || c > 9 || rg.getNumRows() !== 1 || rg.getNumColumns() !== 1) return;

  const dayNum = Number(rg.getDisplayValue());
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) return;

  // Suy tháng/năm trực tiếp từ F3 hoặc B3 (không phụ thuộc DocumentProperties khi /copy)
  const ym = wpResolveCalendarMonth_(sh);
  if (!ym) return;

  const targetDate = new Date(ym.year, ym.month - 1, dayNum, 12);
  if (targetDate.getMonth() !== ym.month - 1) return;

  try {
    wpSwitch(targetDate);
  } catch (err) {
    SpreadsheetApp.getActive().toast(err.message, 'Lỗi chuyển tuần', 6);
  }
}

/* ============================================================================
 * 2. ĐIỀU HƯỚNG TUẦN & HIỂN THỊ LỊCH MINI THÔNG MINH
 * ============================================================================ */

function wpSave() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) throw Error('File đang bận, vui lòng thử lại.');
  try {
    const sh = wpSheet_();
    const activeKey = wpAssertScreenMatchesState_(sh);
    wpPut_(activeKey, wpRead_(sh));
    wpUpdateDashboard();
    SpreadsheetApp.flush();
    SpreadsheetApp.getActive().toast('Đã lưu dữ liệu tuần ' + wpFormatVN_(wpFromKey(activeKey)), 'FILE ĐI LÀM', 4);
  } finally {
    lock.releaseLock();
  }
}

function wpPrevious() {
  const d = wpFromKey(wpStateWeek_());
  d.setDate(d.getDate() - 7);
  wpSwitch(d);
}

function wpNext() {
  const d = wpFromKey(wpStateWeek_());
  d.setDate(d.getDate() + 7);
  wpSwitch(d);
}

function wpToday() {
  wpSwitch(new Date());
}

function wpChoose() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Chọn ngày / Tuần', 'Nhập ngày theo định dạng DD/MM/YYYY (VD: 15/11/2026):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;

  const parsed = wpParseAnyDate_(res.getResponseText().trim());
  if (!parsed) {
    ui.alert('Định dạng ngày không hợp lệ. Vui lòng nhập đúng DD/MM/YYYY.');
    return;
  }
  wpSwitch(parsed);
}

function wpSwitch(date) {
  const targetDate = wpParseAnyDate_(date);
  if (!targetDate) throw Error('Ngày không hợp lệ.');

  const targetKey = wpKey(targetDate);
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) throw Error('Đang chuyển tuần, vui lòng đợi...');

  try {
    const sh = wpSheet_();
    const oldKey = wpStateWeek_();

    if (targetKey === oldKey) {
      wpRenderDate(targetDate);
      return;
    }

    const currentData = wpRead_(sh);
    const nextData = wpGet_(targetKey) || wpBlank_();

    // Lưu tuần hiện tại trước khi chuyển
    wpPut_(oldKey, currentData);

    try {
      wpWrite_(sh, nextData);
      wpRenderDate(targetDate);
      wpUpdateDashboard();
      SpreadsheetApp.flush();
      wpStateCommit_(targetKey);
    } catch (err) {
      // Rollback an toàn nếu ghi màn hình lỗi
      try {
        wpWrite_(sh, currentData);
        wpRenderDate(wpFromKey(oldKey));
        wpUpdateDashboard();
        wpStateCommit_(oldKey);
        SpreadsheetApp.flush();
      } catch (rollbackErr) {
        console.error('Rollback thất bại: ' + (rollbackErr.stack || rollbackErr.message));
      }
      throw err;
    }
  } finally {
    lock.releaseLock();
  }
}

function wpRenderDate(date) {
  const sh = wpSheet_();
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const monday = wpMonday(d);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6, 12);

  // Cập nhật B3 (ngày đầu tuần ở 00:00:00 để không hiện 12:00:00) & F3 (Dropdown chọn Tuần)
  const b3 = sh.getRange('B3');
  b3.setNumberFormat('dd/MM/yyyy');
  b3.setValue(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate()));
  wpSetupWeekDropdown_(sh, monday);

  // Dựng lưới lịch tháng B5:I10 (cột B là số thứ tự tuần 1..6, C..I là T2..CN)
  const first = new Date(d.getFullYear(), d.getMonth(), 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

  const grid = Array.from({ length: 6 }, (_, r) => [
    String(r + 1),
    ...Array.from({ length: 7 }, (_, c) => {
      const dayNum = r * 7 + c - offset + 1;
      return dayNum >= 1 && dayNum <= daysInMonth ? String(dayNum) : '';
    })
  ]);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);

  const bg = grid.map(row =>
    row.map((val, c) => {
      if (c === 0 || !val) return '#FFFFFF';
      const dayNum = Number(val);
      const cellDate = new Date(d.getFullYear(), d.getMonth(), dayNum, 12);
      if (dayNum === d.getDate()) return '#FFD1DC'; // Ngày đang chọn
      if (cellDate.getTime() === today.getTime()) return '#FEF3C7'; // Hôm nay (vàng kem nổi bật)
      if (cellDate >= monday && cellDate <= sunday) return '#E9F5F2'; // Tuần đang active (Mint nhạt)
      return '#FFFFFF';
    })
  );

  const rg = sh.getRange('B5:I10');
  rg.setValues(grid);
  rg.setBackgrounds(bg);
}

function wpWeekLabel_(monday, currentWeekKey) {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6, 12);
  const startStr = Utilities.formatDate(monday, WP.tz, 'dd/MM');
  const endStr = Utilities.formatDate(sunday, WP.tz, 'dd/MM/yyyy');
  const label = startStr + ' – ' + endStr;
  return wpKey(monday) === currentWeekKey ? label + ' (Tuần này)' : label;
}

function wpSetupWeekDropdown_(sh, monday) {
  const currentWeekKey = wpKey(new Date());
  const currentLabel = wpWeekLabel_(monday, currentWeekKey);
  const weeks = [];
  let hasCurrent = false;
  for (let offset = -8; offset <= 16; offset++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset * 7, 12);
    if (wpKey(dt) === currentWeekKey) hasCurrent = true;
    weeks.push(wpWeekLabel_(dt, currentWeekKey));
  }
  if (!hasCurrent) {
    weeks.unshift(wpWeekLabel_(wpFromKey(currentWeekKey), currentWeekKey));
  }
  const f3 = sh.getRange('F3');
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(weeks, true)
    .setAllowInvalid(true)
    .build();
  f3.setDataValidation(rule);
  f3.setValue(currentLabel);
}

/* ============================================================================
 * 3. ĐỌC / GHI DỮ LIỆU TUẦN & LƯU LỊCH SỬ (WP_HISTORY_STABLE)
 * ============================================================================ */

function wpBlank_() {
  const cfg = wpLayout_();
  return {
    schema: 4,
    days: WP.cols.map(() => ({
      focus: '',
      checks: Array(cfg.tasks).fill(false),
      tasks: Array(cfg.tasks).fill(''),
      times: Array(cfg.tasks).fill(''),
      note: '',
      noteDetails: Array(cfg.notes).fill('')
    })),
    habitNames: Array(5).fill(''),
    habits: Array.from({ length: 5 }, () => Array(7).fill(false)),
    goalChecks: Array(cfg.goals).fill(false),
    goalTexts: Array(cfg.goals).fill('')
  };
}

function wpRead_(sh) {
  const cfg = wpLayout_();
  const data = wpBlank_();
  const allTasks = sh.getRange(16, 11, cfg.tasks, 21).getValues();

  WP.cols.forEach((col, i) => {
    const j = col - 11;
    const day = data.days[i];
    for (let r = 0; r < cfg.tasks; r++) {
      day.checks[r] = allTasks[r][j] === true;
      day.tasks[r] = wpStr_(allTasks[r][j + 1]);
      day.times[r] = wpStr_(allTasks[r][j + 2]);
    }
    day.focus = wpStr_(sh.getRange(13, col).getValue());
    day.note = wpStr_(sh.getRange(cfg.noteHead, col).getValue());
    day.noteDetails = sh.getRange(cfg.noteDetailStart, col, cfg.notes, 1).getValues().map(r => wpStr_(r[0]));
  });

  data.habitNames = sh.getRange('B22:B26').getValues().map(r => wpStr_(r[0]));
  data.habits = sh.getRange('C22:I26').getValues().map(r => r.map(v => v === true));
  data.goalChecks = sh.getRange(cfg.goalStart, 2, cfg.goals, 1).getValues().map(r => r[0] === true);
  data.goalTexts = sh.getRange(cfg.goalStart, 3, cfg.goals, 1).getValues().map(r => wpStr_(r[0]));
  return data;
}

function wpWrite_(sh, data) {
  if (!data || !Array.isArray(data.days) || data.days.length !== 7) {
    throw Error('Dữ liệu tuần không hợp lệ.');
  }
  const cfg = wpLayout_();

  WP.cols.forEach((col, i) => {
    const day = data.days[i] || {};
    const rows = Array.from({ length: cfg.tasks }, (_, r) => [
      Array.isArray(day.checks) && day.checks[r] === true,
      wpStr_((day.tasks || [])[r]),
      wpStr_((day.times || [])[r])
    ]);
    sh.getRange(16, col, cfg.tasks, 3).setValues(rows);
    sh.getRange(13, col).setValue(wpStr_(day.focus));
    sh.getRange(cfg.noteHead, col).setValue(wpStr_(day.note));

    const details = Array.from({ length: cfg.notes }, (_, k) => [wpStr_((day.noteDetails || [])[k])]);
    sh.getRange(cfg.noteDetailStart, col, cfg.notes, 1).setValues(details);
  });

  sh.getRange('B22:B26').setValues(Array.from({ length: 5 }, (_, i) => [wpStr_((data.habitNames || [])[i])]));
  sh.getRange('C22:I26').setValues(
    Array.from({ length: 5 }, (_, i) => Array.from({ length: 7 }, (_, j) => !!((data.habits || [])[i] || [])[j]))
  );
  sh.getRange(cfg.goalStart, 2, cfg.goals, 1).setValues(
    Array.from({ length: cfg.goals }, (_, i) => [!!(data.goalChecks || [])[i]])
  );
  sh.getRange(cfg.goalStart, 3, cfg.goals, 1).setValues(
    Array.from({ length: cfg.goals }, (_, i) => [wpStr_((data.goalTexts || [])[i])])
  );
}

function wpHistorySheet_() {
  const ss = SpreadsheetApp.getActive();
  let db = ss.getSheetByName(WP.history);
  if (!db) {
    db = ss.insertSheet(WP.history);
    db.getRange('A1:C1').setValues([['WEEK_START', 'SAVED_AT', 'PAYLOAD_JSON']]);
    db.hideSheet();
  }
  return db;
}

function wpFindWeekRow_(db, key) {
  const n = db.getLastRow() - 1;
  if (n <= 0) return 0;
  const keys = db.getRange(2, 1, n, 1).getValues();
  for (let i = 0; i < n; i++) {
    const k = keys[i][0] instanceof Date ? wpKey(keys[i][0]) : String(keys[i][0]).trim();
    if (k === key) return i + 2;
  }
  return 0;
}

function wpGet_(key) {
  const db = wpHistorySheet_();
  const row = wpFindWeekRow_(db, key);
  if (!row) return null;
  try {
    return JSON.parse(db.getRange(row, 3).getValue());
  } catch (e) {
    console.error('Lỗi đọc JSON tuần ' + key + ': ' + e.message);
    return null;
  }
}

function wpPut_(key, data) {
  const db = wpHistorySheet_();
  const row = wpFindWeekRow_(db, key) || db.getLastRow() + 1;
  const cellKey = db.getRange(row, 1);
  cellKey.setNumberFormat('@');
  db.getRange(row, 1, 1, 3).setValues([[key, new Date(), JSON.stringify(data)]]);
}

/* ============================================================================
 * 4. CẬP NHẬT DASHBOARD & BIỂU ĐỒ (DB_PLANNER)
 * ============================================================================ */

function wpUpdateDashboard() {
  const ss = SpreadsheetApp.getActive();
  const db = ss.getSheetByName(WP.db);
  if (!db) return;

  const sh = wpSheet_();
  const cfg = wpLayout_();
  const all = sh.getRange(16, 11, cfg.tasks, 21).getValues();

  const stats = WP.cols.map(col => {
    const j = col - 11;
    let total = 0;
    let done = 0;
    for (let r = 0; r < cfg.tasks; r++) {
      if (wpStr_(all[r][j + 1])) {
        total++;
        if (all[r][j] === true) done++;
      }
    }
    return { done, total, pending: total - done, rate: total ? done / total : 0 };
  });

  db.getRange(2, 3, 7, 4).setValues(stats.map(s => [s.rate, s.done, s.pending, s.total]));
  stats.forEach((s, i) => {
    const r = 2 + i * 4;
    db.getRange(r, 11).setValue(s.done);
    db.getRange(r + 1, 11).setValue(s.pending);
  });
  db.getRange('C2:C8').setNumberFormat('0%');
}

/* ============================================================================
 * 5. COPYSAFE STATE (GIỮ TRẠNG THÁI TUẦN KHI NHÂN BẢN FILE /COPY)
 * ============================================================================ */

function wpStateRead_() {
  const ss = SpreadsheetApp.getActive();
  const s = ss.getSheetByName(WP.state);
  if (!s) return null;

  const v = s.getRange('A1:B4').getValues();
  const week = wpParseWeekKey_(v[1][1]);
  let layout = WP.defaultLayout;
  try {
    const parsed = JSON.parse(String(v[2][1] || ''));
    if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.tasks)) {
      layout = parsed;
    }
  } catch (e) {
    // Fallback layout mặc định
  }
  return { sheet: s, week, layout };
}

function wpStateWeek_() {
  const st = wpStateRead_();
  if (st && st.week) return st.week;
  // Fallback từ B3 nếu file chưa có WP_COPYSAFE_STATE
  const d = wpParseAnyDate_(wpSheet_().getRange('B3').getValue());
  if (!d) throw Error('Không xác định được tuần đang hiển thị tại ô B3.');
  return wpKey(d);
}

function wpStateCommit_(weekKey) {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(WP.state);
  if (!s) {
    s = ss.insertSheet(WP.state);
    s.hideSheet();
  }
  const cfg = wpLayout_();
  s.getRange('A1:A4').setValues([['COPYSAFE_V6'], ['ACTIVE_WEEK'], ['LAYOUT_JSON'], ['HEADER']]);
  const b2 = s.getRange('B2');
  b2.setNumberFormat('@');
  b2.setValue(weekKey);
  s.getRange('B3').setValue(JSON.stringify(cfg));
  s.getRange('B4').setValue(cfg.goalStart - 1);
}

function wpAssertScreenMatchesState_(sh) {
  const week = wpStateWeek_();
  const b3 = wpParseAnyDate_(sh.getRange('B3').getValue());
  if (!b3 || wpKey(b3) !== week) {
    throw Error('Ô B3 đang lệch với tuần hoạt động (' + week + '). Vui lòng chuyển tuần qua menu hoặc ô B3.');
  }
  return week;
}

function wpLayout_() {
  const st = wpStateRead_();
  return st && st.layout ? st.layout : WP.defaultLayout;
}

/* ============================================================================
 * 6. DỌN DẸP BẢN PHÁT HÀNH & CHUẨN HÓA FORMAT (CHẠY 1 LẦN KHI ĐÓNG GÓI)
 * ============================================================================ */

function wpReleaseCleanAndPolish() {
  const ui = SpreadsheetApp.getUi();
  const confirm = ui.alert(
    'Chuẩn hóa & Dọn dẹp bản phát hành',
    'Thao tác này sẽ:\n' +
    '1. Xóa toàn bộ các sheet backup/lịch sử cũ bị ẩn (chỉ giữ lại Weekly Planner, DB_PLANNER, WP_HISTORY_STABLE, WP_COPYSAFE_STATE).\n' +
    '2. Khóa bảo vệ & ẩn 3 sheet hệ thống.\n' +
    '3. Gắn Date Picker cho ô B3, chuẩn hóa checkbox, gạch ngang task hoàn thành và trục biểu đồ 0%-100%.\n\n' +
    'Bạn có muốn tiếp tục?',
    ui.ButtonSet.YES_NO
  );
  if (confirm !== ui.Button.YES) return;

  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(15000)) throw Error('File đang bận, thử lại sau.');

  try {
    const ss = SpreadsheetApp.getActive();
    const sh = wpSheet_();
    const cfg = wpLayout_();

    // 1. Lưu tuần hiện tại trước khi dọn
    const b3Date = wpParseAnyDate_(sh.getRange('B3').getValue()) || new Date();
    const activeKey = wpKey(b3Date);
    wpStateCommit_(activeKey);
    wpPut_(activeKey, wpRead_(sh));

    // 2. Xóa các sheet rác/backup ẩn cũ (giữ đúng 4 sheet chuẩn)
    const keep = new Set([WP.main, WP.db, WP.history, WP.state]);
    const deleted = [];
    ss.getSheets().forEach(s => {
      const name = s.getName();
      if (!keep.has(name)) {
        ss.deleteSheet(s);
        deleted.push(name);
      }
    });

    // 3. Ẩn & khóa bảo vệ 3 sheet hệ thống, hiển thị duy nhất Weekly Planner
    sh.showSheet();
    ss.setActiveSheet(sh);
    [WP.db, WP.history, WP.state].forEach(name => {
      const sys = ss.getSheetByName(name);
      if (sys) {
        sys.hideSheet();
        sys.protect().setDescription('Hệ thống FILE ĐI LÀM — Không chỉnh sửa').setWarningOnly(true);
      }
    });

    // 4. Gắn Date Picker tại B3 & chuẩn hóa checkbox + format
    sh.getRange('B3')
      .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build())
      .setNumberFormat('dd/MM/yyyy');

    wpEnsureCheckboxes_(sh, cfg);
    wpPolishTaskFormatting_(sh, cfg);
    wpFixChartAxis_(sh);
    wpRenderDate(b3Date);
    wpUpdateDashboard();
    SpreadsheetApp.flush();

    ui.alert(
      'Hoàn tất chuẩn hóa!',
      'Đã dọn ' + deleted.length + ' sheet cũ bị ẩn.\n' +
      'Hệ thống chỉ còn 1 tab hiển thị (Weekly Planner) và 3 sheet dữ liệu ẩn được bảo vệ.',
      ui.ButtonSet.OK
    );
  } finally {
    lock.releaseLock();
  }
}

function wpEnsureCheckboxes_(sh, cfg) {
  for (const col of WP.cols) {
    const rg = sh.getRange(16, col, cfg.tasks, 1);
    const rules = rg.getDataValidations();
    for (let i = 0; i < cfg.tasks; i++) {
      if (!wpIsCheckbox_(rules[i][0])) rg.getCell(i + 1, 1).insertCheckboxes();
    }
  }
  const habitRg = sh.getRange('C22:I26');
  const habitRules = habitRg.getDataValidations();
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 7; c++) {
      if (!wpIsCheckbox_(habitRules[r][c])) habitRg.getCell(r + 1, c + 1).insertCheckboxes();
    }
  }
  const goalRg = sh.getRange(cfg.goalStart, 2, cfg.goals, 1);
  const goalRules = goalRg.getDataValidations();
  for (let i = 0; i < cfg.goals; i++) {
    if (!wpIsCheckbox_(goalRules[i][0])) goalRg.getCell(i + 1, 1).insertCheckboxes();
  }
}

function wpPolishTaskFormatting_(sh, cfg) {
  const old = sh.getConditionalFormatRules();
  const kept = old.filter(rule => {
    const cond = rule.getBooleanCondition();
    if (!cond) return true;
    const f = String((cond.getCriteriaValues() || [])[0] || '').replace(/\s/g, '').toUpperCase();
    return !WP.colLetters.some(col => f === `=$${col}14=TRUE` || f === `=$${col}16=TRUE`);
  });
  const added = WP.cols.map((col, i) =>
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(`=$${WP.colLetters[i]}16=TRUE`)
      .setFontColor('#9575B2')
      .setStrikethrough(true)
      .setRanges([sh.getRange(16, col + 1, cfg.tasks, 2)])
      .build()
  );
  sh.setConditionalFormatRules([...kept, ...added]);
}

function wpFixChartAxis_(sh) {
  sh.getCharts().forEach(chart => {
    if (!/COLUMN|BAR/i.test(String(chart.getType()))) return;
    const revised = chart.modify()
      .setOption('vAxis.viewWindowMode', 'explicit')
      .setOption('vAxis.viewWindow', { min: 0, max: 1 })
      .setOption('vAxis.minValue', 0)
      .setOption('vAxis.maxValue', 1)
      .setOption('vAxis.format', 'percent')
      .build();
    sh.updateChart(revised);
  });
}

/* ============================================================================
 * 7. HELPERS & KHÓA CÁC HÀM NGUY HIỂM CŨ
 * ============================================================================ */

function wpSheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(WP.main);
  if (!sh) throw Error('Thiếu sheet "' + WP.main + '".');
  return sh;
}

function wpMonday(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function wpKey(d) {
  return Utilities.formatDate(wpMonday(d), WP.tz, 'yyyy-MM-dd');
}

function wpFromKey(k) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(k || '')) throw Error('Mã tuần không hợp lệ: ' + k);
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

function wpFormatVN_(d) {
  return Utilities.formatDate(d, WP.tz, 'dd/MM/yyyy');
}

function wpParseWeekKey_(val) {
  let key = null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    key = Utilities.formatDate(val, WP.tz, 'yyyy-MM-dd');
  } else if (typeof val === 'string') {
    key = val.trim();
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return null;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt.getDay() === 1 ? key : null;
}

function wpParseAnyDate_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return new Date(val.getFullYear(), val.getMonth(), val.getDate(), 12);
  }
  if (typeof val === 'string') {
    const s = val.trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) {
      const d = new Date(+m[3], +m[2] - 1, +m[1], 12);
      return d.getDate() === +m[1] && d.getMonth() === +m[2] - 1 ? d : null;
    }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3], 12);
      return d.getDate() === +m[3] && d.getMonth() === +m[2] - 1 ? d : null;
    }
  }
  return null;
}

function wpResolveCalendarMonth_(sh) {
  const f3 = String(sh.getRange('F3').getDisplayValue() || '');
  const m = f3.match(/(\d{1,2})\s*[-/]\s*(\d{4})/);
  if (m) {
    const month = Number(m[1]);
    const year = Number(m[2]);
    if (month >= 1 && month <= 12) return { month, year };
  }
  const b3 = wpParseAnyDate_(sh.getRange('B3').getValue());
  return b3 ? { month: b3.getMonth() + 1, year: b3.getFullYear() } : null;
}

function wpIsCheckbox_(rule) {
  return !!rule && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX;
}

function wpStr_(v) {
  if (v === null || v === undefined || typeof v === 'boolean' || String(v).toUpperCase() === 'FALSE') return '';
  if (v instanceof Date) return Utilities.formatDate(v, WP.tz, 'HH:mm');
  return String(v);
}

// Vô hiệu hóa các hàm cũ nguy hiểm nếu lỡ gọi nhầm
function buildWeeklyPlanner() { throw Error('Đã khóa dựng lại bảng để bảo vệ dữ liệu.'); }
function rebuildCharts() { throw Error('Không dựng lại biểu đồ; dữ liệu chart được cập nhật tự động.'); }
function clearPlannerData() { throw Error('Không cho phép xóa dữ liệu hàng loạt.'); }
