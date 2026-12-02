/** FILE ĐI LÀM — WEEKLY PLANNER V13 — UI + TRIGGERS
 * Cài cùng LichSu.gs; KHÔNG giữ các file .gs cũ trong cùng dự án.
 * Không dựng lại bố cục, không xóa chart, không thay màu ngoại trừ B5:B10.
 */
function onOpen(){
  // Không cần chạy khởi tạo trên onOpen: sheet trạng thái là nguồn sự thật.
 SpreadsheetApp.getUi().createMenu('FILE ĐI LÀM — WEEKLY')
  .addItem('01 · Kiểm tra bố cục (chỉ đọc)','wpV13AuditSafe')
  .addItem('02 · Sửa thiếu 3 hàng (38 → 41)','wpV131RepairMissingTail')
  .addItem('03 · Kích hoạt lịch an toàn','wpV13ActivateSafe')
  .addItem('03 · Kiểm tra dữ liệu mọi tuần','wpV10CheckWeeks')
  .addSeparator().addItem('Lưu tuần','wpSave')
  .addItem('Tuần trước','wpPrevious').addItem('Tuần sau','wpNext')
  .addItem('Về tuần hiện tại','wpToday').addItem('Chọn ngày...','wpChoose').addToUi();
}

function onEdit(e) {
  if (!e || !e.range || e.range.getSheet().getName() !== 'Weekly Planner') return;
  const rg=e.range;
  if (rg.getRow()===3 && rg.getColumn()===2) {
    const date=rg.getValue();
    if (!(date instanceof Date) || isNaN(date.getTime())) return;
    try { wpSwitch(date); }
    catch(err) {
      console.error('Chuyển tuần từ B3: '+err.stack);
      // Không để lỗi đọc state che mất lỗi chuyển tuần ban đầu.
      try {
        const old=wpCS5Week_();
        if(old) rg.setValue(wpFromKey(old));
      } catch(stateErr) { console.error('Không thể khôi phục B3: '+stateErr.message); }
      SpreadsheetApp.getActive().toast(err.message,'FILE ĐI LÀM — LỖI',10);
    }
    return;
  }

  // Chỉ cập nhật số liệu; không tự lưu khi đang nhập dở.
  if ((rg.getRow()>=16 && rg.getRow()<16+wpLayout_().tasks && rg.getColumn()>=11 && rg.getColumn()<=31)) {
    try { wpUpdateDashboard(); } catch(err) {console.error(err.message);}
  }
}
function onSelectionChange(e) {
  if(!e || !e.range || e.range.getSheet().getName()!=='Weekly Planner')return;
  const rg=e.range,r=rg.getRow(),c=rg.getColumn();
  if(r<5||r>10||c<3||c>9||rg.getNumRows()!==1||rg.getNumColumns()!==1)return;
  const n=Number(rg.getDisplayValue());
  if(!Number.isInteger(n)||n<1||n>31)return;
  const p=PropertiesService.getDocumentProperties();
  if(!wpCS5Week_())return;
  const monthKey=p.getProperty('WP_CAL_MONTH') || wpCS5Month_();
  if(!/^\d{4}-\d{2}$/.test(monthKey||''))return;
  const [y,m]=monthKey.split('-').map(Number),d=new Date(y,m-1,n,12);
  if(d.getMonth()!==m-1)return;
  try{wpSwitch(d);}catch(err){SpreadsheetApp.getActive().toast(err.message,'Lỗi chuyển tuần',8);}
}
function wpRenderDate(date) {
  const sh=SpreadsheetApp.getActive().getSheetByName('Weekly Planner');
  const d=new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
  const monday=wpMonday(d);
  sh.getRange('B3').setValue(monday);
  sh.getRange('F3').setValue('Tháng '+(d.getMonth()+1)+' - '+d.getFullYear());
  const first=new Date(d.getFullYear(),d.getMonth(),1,12);
  const offset=(first.getDay()+6)%7,days=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  const grid=Array.from({length:6},(_,r)=>[String(r+1),...Array.from({length:7},(_,c)=>{
    const x=r*7+c-offset+1;return x>=1&&x<=days?String(x):'';
  })]);
  const rg=sh.getRange('B5:I10');rg.setValues(grid);
  const bg=grid.map(row=>row.map((v,c)=>c===0?'#FFFFFF':Number(v)===d.getDate()&&v?'#FFD1DC':'#FFFFFF'));
  rg.setBackgrounds(bg);
  PropertiesService.getDocumentProperties().setProperty('WP_CAL_MONTH',Utilities.formatDate(d,'Asia/Ho_Chi_Minh','yyyy-MM'));
}
// Vô hiệu hóa các hàm cũ nguy hiểm, nếu ai chọn nhầm.
function buildWeeklyPlanner(){throw Error('Đã khóa dựng lại bảng để bảo vệ dữ liệu.');}
function rebuildCharts(){throw Error('Không dựng lại biểu đồ; dữ liệu chart được cập nhật tự động.');}
function clearPlannerData(){throw Error('Không cho phép xóa dữ liệu hàng loạt.');}
