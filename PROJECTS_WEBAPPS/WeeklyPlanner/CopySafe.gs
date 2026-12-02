/** FILE ĐI LÀM — COPYSAFE V6 — COPY-PERSISTENT WEEK STATE.
 * Chỉ dùng sheet WP_COPYSAFE_STATE đã tồn tại; KHÔNG tự tạo/seed/repair.
 * Chuyển tuần dựa vào B2 của sheet ẩn; không dựa vào DocumentProperties.
 */
const WPCS5={state:'WP_COPYSAFE_STATE',main:'Weekly Planner',db:'WP_HISTORY_STABLE',
 layout:{tasks:14,goals:10,noteHead:32,noteDetailStart:34,goalStart:32,notes:8}};

/** Đọc mã tuần từ Date hoặc text; tuyệt đối không sửa dữ liệu. */
function wpCS5ParseWeek_(value){
 let key;
 if(value instanceof Date && !isNaN(value.getTime())){
  key=Utilities.formatDate(value,'Asia/Ho_Chi_Minh','yyyy-MM-dd');
 }else if(typeof value==='string'){
  key=value.trim();
 }else{return null;}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
 const a=key.split('-').map(Number),d=new Date(a[0],a[1]-1,a[2],12);
 if(d.getFullYear()!==a[0]||d.getMonth()!==a[1]-1||d.getDate()!==a[2])return null;
 if(d.getDay()!==1)return null; // Tuần bắt đầu thứ hai.
 return key;
}

/** Đọc trạng thái đã được sao chép cùng file; fail-closed nếu sai. */
function wpCS5State_(){
 const ss=SpreadsheetApp.getActiveSpreadsheet(),s=ss.getSheetByName(WPCS5.state);
 if(!s)return null;
 const v=s.getRange('A1:B4').getValues();
 const marker=String(v[0][0]).trim();
 if(marker!=='COPYSAFE_V4'&&marker!=='COPYSAFE_V5'&&marker!=='COPYSAFE_V6')
  throw Error('COPYSAFE: A1 sai dấu trạng thái: '+JSON.stringify(marker));
 for(const [i,expected] of [[1,'ACTIVE_WEEK'],[2,'LAYOUT_JSON'],[3,'HEADER']]){
  if(String(v[i][0]).trim()!==expected)
   throw Error('COPYSAFE: A'+(i+1)+' cần '+expected+', thực tế '+JSON.stringify(v[i][0]));
 }
 const week=wpCS5ParseWeek_(v[1][1]);
 if(!week)throw Error('COPYSAFE: B2 không phải mã thứ hai YYYY-MM-DD hợp lệ; kiểu='+Object.prototype.toString.call(v[1][1]));
 const header=Number(v[3][1]);
 if(header!==31)throw Error('COPYSAFE: B4 HEADER cần 31, thực tế '+JSON.stringify(v[3][1]));
 let layout;
 try{layout=JSON.parse(String(v[2][1]));}catch(e){throw Error('COPYSAFE: B3 LAYOUT_JSON không phải JSON hợp lệ: '+e.message);}
 if(!layout||typeof layout!=='object')throw Error('COPYSAFE: B3 LAYOUT_JSON không phải object.');
 for(const k of Object.keys(WPCS5.layout)){
  if(layout[k]!==WPCS5.layout[k])throw Error('COPYSAFE: layout '+k+' cần '+WPCS5.layout[k]+', thực tế '+JSON.stringify(layout[k]));
 }
 return {sheet:s,week,layout};
}
function wpCS5Week_(){
 const state=wpCS5State_();
 if(!state)throw Error('COPYSAFE: thiếu WP_COPYSAFE_STATE. Không thể tự xác định tuần đang hiển thị.');
 return state.week;
}
function wpCS5Month_(){
 const d=wpSheet().getRange('B3').getValue();
 if(!(d instanceof Date)||isNaN(d.getTime()))return null;
 return Utilities.formatDate(d,'Asia/Ho_Chi_Minh','yyyy-MM');
}
function wpCS5AssertScreen_(){
 const week=wpCS5Week_(),d=wpSheet().getRange('B3').getValue();
 if(!(d instanceof Date)||isNaN(d.getTime())||wpKey(d)!==week)
  throw Error('COPYSAFE: B3 lệch tuần trong trạng thái; dừng lưu để tránh ghi nhầm.');
 return week;
}
function wpCS5Commit_(week){
 const state=wpCS5State_();if(!state)throw Error('COPYSAFE: thiếu sheet trạng thái.');
 if(wpCS5ParseWeek_(week)!==week)throw Error('COPYSAFE: mã tuần mới không hợp lệ.');
 const cell=state.sheet.getRange('B2');
 cell.setNumberFormat('@'); // Bắt buộc: Google Sheets không tự đổi YYYY-MM-DD thành Date nữa.
 cell.setValue(week);
}

/** Audit chỉ đọc: không ghi ô, metadata, lịch sử hoặc cấu trúc. */
function wpCS5Audit(){
 const ss=SpreadsheetApp.getActiveSpreadsheet(),sh=ss.getSheetByName(WPCS5.main),
  db=ss.getSheetByName(WPCS5.db),stateSheet=ss.getSheetByName(WPCS5.state);
 const out={spreadsheetId:ss.getId(),stateSheetExists:!!stateSheet,
  historyRows:db?Math.max(0,db.getLastRow()-1):null,readOnly:true};
 if(stateSheet){
  const raw=stateSheet.getRange('A1:B4').getValues();
  out.marker=String(raw[0][0]);out.rawWeekType=Object.prototype.toString.call(raw[1][1]);
  out.rawWeek=raw[1][1] instanceof Date?Utilities.formatDate(raw[1][1],'Asia/Ho_Chi_Minh','yyyy-MM-dd'):String(raw[1][1]);
  out.headerValue=raw[3][1];out.parsedWeek=wpCS5ParseWeek_(raw[1][1]);
 }
 try{
  const state=wpCS5State_();out.stateWeek=state?state.week:null;
  const d=sh?sh.getRange('B3').getValue():null;
  out.b3Week=d instanceof Date&&!isNaN(d.getTime())?wpKey(d):null;
  out.status=!sh?'MISSING_PLANNER':!db?'MISSING_HISTORY':!state?'MISSING_STATE':
   out.b3Week===state.week?'CONSISTENT':'B3_MISMATCH';
 }catch(e){out.status='INVALID_STATE';out.error=e.message;}
 console.log(JSON.stringify(out,null,2));return out;
}

/** FILE ĐI LÀM — Khôi phục DUY NHẤT tuần 02–08/11/2026 trên DEV FIX.
 * Dán vào CUỐI CopySafe.gs hiện có. KHÔNG thay Ma.gs / LichSu.gs.
 * Chạy wpRestore0208DevOnly một lần; chỉ sửa JSON DB, không nạp màn hình.
 */
function wpRestore0208DevOnly() {
  const ID = '18f7FMoy7oryW0n6QLy9y_y_F4rgmCg-NSl8O7qnu5VI';
  const KEY = '2026-11-02';
  const SOURCE = 'WP_CS4_DB_20261113_164800_5ffe3';
  const DEST = 'WP_HISTORY_STABLE';
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getId() !== ID) throw Error('DỪNG: Sai file. Chỉ chạy trên WEEKLY PLANNER — DEV FIX. ID hiện tại: ' + ss.getId());
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(20000)) throw Error('DỪNG: Không lấy được khóa.');
  try {
    const src = ss.getSheetByName(SOURCE), dst = ss.getSheetByName(DEST);
    if (!src || !dst) throw Error('DỪNG: Thiếu DB nguồn hoặc đích.');
    function rowOf(sh) {
      const n = sh.getLastRow() - 1;
      if (n < 1) throw Error('DỪNG: DB rỗng: ' + sh.getName());
      const vals = sh.getRange(2, 1, n, 1).getValues();
      const hits = [];
      vals.forEach((r, i) => { if (wpCS5ParseWeek_(r[0]) === KEY) hits.push(i + 2); });
      if (hits.length !== 1) throw Error('DỪNG: Cần đúng một bản ghi ' + KEY + ' tại ' + sh.getName() + ', tìm thấy ' + hits.length);
      return hits[0];
    }
    function counts(x) {
      const filled = v => v !== null && v !== undefined && String(v).trim() !== '';
      return {
        tasks: x.days.reduce((n, d) => n + (Array.isArray(d.tasks) ? d.tasks.filter(filled).length : 0), 0),
        notes: x.days.reduce((n, d) => n + (Array.isArray(d.noteDetails) ? d.noteDetails.filter(filled).length : 0), 0),
        goals: Array.isArray(x.goalTexts) ? x.goalTexts.filter(filled).length : 0
      };
    }
    const sr = rowOf(src), dr = rowOf(dst);
    const original = String(src.getRange(sr, 3).getValue());
    const current = String(dst.getRange(dr, 3).getValue());
    let a, b;
    try { a = JSON.parse(original); b = JSON.parse(current); }
    catch (e) { throw Error('DỪNG: JSON không hợp lệ: ' + e.message); }
    if (!a || !b || !Array.isArray(a.days) || a.days.length !== 7 || !Array.isArray(b.days) || b.days.length !== 7)
      throw Error('DỪNG: JSON không đủ 7 ngày.');
    const sourceCounts = counts(a), targetCounts = counts(b);
    if (sourceCounts.tasks !== 84 || sourceCounts.notes !== 42 || sourceCounts.goals !== 8)
      throw Error('DỪNG: Nguồn không khớp 84 tasks / 42 notes / 8 goals: ' + JSON.stringify(sourceCounts));
    if (targetCounts.tasks || targetCounts.notes || targetCounts.goals)
      throw Error('DỪNG: DB đích đã có dữ liệu; không ghi đè: ' + JSON.stringify(targetCounts));
    if (current === original) return {status: 'ALREADY_RESTORED', week: KEY};
    const stamp = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss');
    const backup = dst.copyTo(ss).setName('WP_RESTORE_BACKUP_' + stamp);
    backup.hideSheet();
    dst.getRange(dr, 3).setValue(original);
    SpreadsheetApp.flush();
    if (String(dst.getRange(dr, 3).getValue()) !== original)
      throw Error('QC KHÔNG ĐẠT. Bản sao lưu: ' + backup.getName());
    const result = {status: 'RESTORED_DB_ONLY', spreadsheetId: ss.getId(), week: KEY,
      backup: backup.getName(), counts: sourceCounts, otherWeeksModified: false};
    console.log(JSON.stringify(result, null, 2));
    return result;
  } finally { lock.releaseLock(); }
}
