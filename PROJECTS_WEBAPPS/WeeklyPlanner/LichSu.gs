/** FILE ĐI LÀM — WEEKLY PLANNER STABLE 2.0 — DATA ENGINE
 * CHỈ chạy trên bản sao. Chạy wpAudit, sau đó wpSetup đúng một lần.
 * DB cũ chỉ đọc, không bao giờ xóa. DB mới WP_HISTORY_STABLE.
 */
const WP={main:'Weekly Planner',db:'WP_HISTORY_STABLE',backup:'WP_BACKUP_BEFORE_FIX',
  prop:'WP_ACTIVE_WEEK',cols:[11,14,17,20,23,26,29],tz:'Asia/Ho_Chi_Minh',
  old:['DB_WEEKLY_HISTORY_V51','DB_WEEKLY_HISTORY_V42','DB_WEEKLY_HISTORY_V45','DB_WEEKLY_HISTORY_V371','DB_WEEKLY_HISTORY']};
function wpSheet(){const sh=SpreadsheetApp.getActive().getSheetByName(WP.main);if(!sh)throw Error('Thiếu sheet Weekly Planner');return sh;}
function wpMonday(d){if(!(d instanceof Date)||isNaN(d.getTime()))throw Error('Ngày không hợp lệ');const x=new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);x.setDate(x.getDate()-(x.getDay()+6)%7);return x;}
function wpKey(d){return Utilities.formatDate(wpMonday(d),WP.tz,'yyyy-MM-dd');}
function wpFromKey(k){if(!/^\d{4}-\d{2}-\d{2}$/.test(k||''))throw Error('Mã tuần không hợp lệ: '+k);const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d,12);}
function wpCheckRule(v){return !!v&&v.getCriteriaType()===SpreadsheetApp.DataValidationCriteria.CHECKBOX;}
function wpStr(v){if(v===null||v===undefined||typeof v==='boolean'||String(v).toUpperCase()==='FALSE')return '';if(v instanceof Date)return Utilities.formatDate(v,WP.tz,'HH:mm');return String(v);}
function wpBlank(){
 const cfg=wpLayout_();
 return {schema:4,days:WP.cols.map(()=>({focus:'',checks:Array(cfg.tasks).fill(false),tasks:Array(cfg.tasks).fill(''),times:Array(cfg.tasks).fill(''),note:'',noteDetails:Array(cfg.notes).fill('')})),habitNames:Array(5).fill(''),habits:Array.from({length:5},()=>Array(7).fill(false)),goalChecks:Array(cfg.goals).fill(false),goalTexts:Array(cfg.goals).fill('')};
}
function wpAudit(){return wpAuditFullStructure();}
function wpRead(sh){
 const cfg=wpLayout_(),x=wpBlank(),all=sh.getRange(16,11,cfg.tasks,21).getValues();
 WP.cols.forEach((c,i)=>{const j=c-11,d=x.days[i];for(let r=0;r<cfg.tasks;r++){
  d.checks[r]=all[r][j]===true;d.tasks[r]=wpStr(all[r][j+1]);d.times[r]=wpStr(all[r][j+2]);
 }d.focus=wpStr(sh.getRange(13,c).getValue());d.note=wpStr(sh.getRange(cfg.noteHead,c).getValue());d.noteDetails=wpReadNoteDetails_(sh,c);});
 x.habitNames=sh.getRange('B22:B26').getValues().map(r=>wpStr(r[0]));
 x.habits=sh.getRange('C22:I26').getValues().map(r=>r.map(v=>v===true));
 x.goalChecks=sh.getRange(cfg.goalStart,2,cfg.goals,1).getValues().map(r=>r[0]===true);
 x.goalTexts=sh.getRange(cfg.goalStart,3,cfg.goals,1).getValues().map(r=>wpStr(r[0]));return x;
}
function wpWrite(sh,x){
 wpV9AssertReady_();
 const cfg=wpLayout_();if(!x||!Array.isArray(x.days)||x.days.length!==7)throw Error('Dữ liệu tuần không hợp lệ');
 WP.cols.forEach((c,i)=>{const d=x.days[i];if(!d||!Array.isArray(d.tasks))throw Error('Thiếu dữ liệu ngày '+i);
  const rows=Array.from({length:cfg.tasks},(_,r)=>[Array.isArray(d.checks)&&d.checks[r]===true,wpStr(d.tasks[r]),wpStr((d.times||[])[r])]);
  sh.getRange(16,c,cfg.tasks,3).setValues(rows);
  sh.getRange(13,c).setValue(wpStr(d.focus));sh.getRange(cfg.noteHead,c).setValue(wpStr(d.note));wpWriteNoteDetails_(sh,c,d.noteDetails);
 });
 sh.getRange('B22:B26').setValues(Array.from({length:5},(_,i)=>[wpStr((x.habitNames||[])[i])]));
 sh.getRange('C22:I26').setValues(Array.from({length:5},(_,i)=>Array.from({length:7},(_,j)=>!!((x.habits||[])[i]||[])[j])));
 sh.getRange(cfg.goalStart,2,cfg.goals,1).setValues(Array.from({length:cfg.goals},(_,i)=>[!!(x.goalChecks||[])[i]]));
 sh.getRange(cfg.goalStart,3,cfg.goals,1).setValues(Array.from({length:cfg.goals},(_,i)=>[wpStr((x.goalTexts||[])[i])]));
}
function wpDB(){const ss=SpreadsheetApp.getActive();let sh=ss.getSheetByName(WP.db);if(!sh){sh=ss.insertSheet(WP.db);sh.getRange('A1:C1').setValues([['WEEK_START','SAVED_AT','PAYLOAD_JSON']]);}return sh;}
function wpFindRow(sh,key){const n=sh.getLastRow()-1;if(n<=0)return 0;const keys=sh.getRange(2,1,n,1).getValues();for(let i=0;i<n;i++){const k=keys[i][0] instanceof Date?wpKey(keys[i][0]):String(keys[i][0]);if(k===key)return i+2;}return 0;}
function wpGet(key){const db=wpDB(),r=wpFindRow(db,key);if(!r)return null;return JSON.parse(db.getRange(r,3).getValue());}
function wpPut(key,x){
 const db=wpDB(),r=wpFindRow(db,key)||db.getLastRow()+1;
 if(r<=db.getLastRow()){
  try{const old=JSON.parse(db.getRange(r,3).getValue());
   if(old&&Array.isArray(old.days)&&old.days.length===7){
    x.days.forEach((d,i)=>{const prior=old.days[i]||{};
     for(const k of ['tasks','times','checks','noteDetails']){
      if(Array.isArray(prior[k])&&Array.isArray(d[k])&&prior[k].length>d[k].length)d[k]=d[k].concat(prior[k].slice(d[k].length));
     }
    });
    for(const k of ['goalTexts','goalChecks'])if(Array.isArray(old[k])&&Array.isArray(x[k])&&old[k].length>x[k].length)x[k]=x[k].concat(old[k].slice(x[k].length));
   }
  }catch(e){throw Error('Không đọc được lịch sử cũ tuần '+key+': '+e.message);}
 }
 db.getRange(r,1,1,3).setValues([[key,new Date(),JSON.stringify(x)]]);
}
function wpLegacyArray(v,n){if(!Array.isArray(v))return Array(n).fill('');return v.map(a=>Array.isArray(a)?a[0]:a);}
function wpNormalizeOld(raw){if(!raw||!Array.isArray(raw.days)||raw.days.length!==7)return null;const x=wpBlank();
  raw.days.forEach((d,i)=>{const dst=x.days[i];dst.focus=wpStr(d.focus);dst.note=wpStr(d.note);dst.noteDetails=Array.isArray(d.noteDetails)?d.noteDetails.slice(0,6).map(wpStr):Array(6).fill('');
    const ts=wpLegacyArray(d.tasks||[],12),cs=wpLegacyArray(d.checks||[],12),times=wpLegacyArray(d.times||[],12);
    // Lịch sử rất cũ lưu cả tiêu đề trong 4 dòng đầu; bỏ 4 dòng đầu khi có dấu hiệu đó.
    const shift=ts.length>=16&&ts.slice(0,4).some(v=>/today tasks|main focus|time/i.test(String(v)))?4:0;
    for(let r=0;r<12;r++){dst.tasks[r]=wpStr(ts[r+shift]);dst.times[r]=wpStr(times[r+shift]);dst.checks[r]=cs[r+shift]===true;}
  });
  if(Array.isArray(raw.habitNames))x.habitNames=wpLegacyArray(raw.habitNames,5).slice(0,5).map(wpStr);
  if(Array.isArray(raw.habits))x.habits=raw.habits.slice(0,5).map(r=>wpLegacyArray(r,7).slice(0,7).map(v=>v===true));
  if(Array.isArray(raw.goalChecks))x.goalChecks=wpLegacyArray(raw.goalChecks,7).slice(0,7).map(v=>v===true);
  if(Array.isArray(raw.goalTexts))x.goalTexts=wpLegacyArray(raw.goalTexts,7).slice(0,7).map(wpStr);
  return x;}
function wpCount(x){return x.days.reduce((n,d)=>n+d.tasks.filter(t=>!!wpStr(t)).length,0);}
function wpLegacy(key){const ss=SpreadsheetApp.getActive();let best=null,score=-1;
  for(const name of WP.old){const db=ss.getSheetByName(name);if(!db)continue;const r=wpFindRow(db,key);if(!r)continue;
    try{const x=wpNormalizeOld(JSON.parse(db.getRange(r,3).getValue()));if(!x)continue;
      const n=wpCount(x);if(n>score){best=x;score=n;}
    }catch(err){console.log('Bỏ qua lịch sử lỗi '+name+': '+err.message);}}
  return best;}
/** DEMO 3 TUẦN CỐ ĐỊNH 02/11, 09/11, 16/11/2026. 12 task/ngày, khác nhau mỗi tuần. */
function wpDemo(key){
 const x=wpBlank();const weeks=['2026-11-02','2026-11-09','2026-11-16'];
 const wi=Math.max(0,weeks.indexOf(key));
 const daily=[
  ['Lập kế hoạch tuần','Kiểm tra email quan trọng','Sắp xếp công việc ưu tiên','Xử lý hồ sơ tồn','Tập trung dự án chính','Trao đổi với đồng nghiệp','Cập nhật tiến độ','Kiểm tra lịch họp','Đọc tài liệu chuyên môn','Dọn hộp thư','Tổng kết công việc','Chuẩn bị ngày mai'],
  ['Rà soát mục tiêu','Đọc tin chuyên ngành','Hoàn thiện bản nháp','Kiểm tra chất lượng','Họp trao đổi công việc','Xử lý phản hồi','Cập nhật bảng theo dõi','Học kỹ năng mới','Kiểm tra lịch hẹn','Lưu tài liệu','Đánh giá hiệu suất','Lập danh sách ngày sau'],
  ['Chuẩn bị tài liệu','Kiểm tra lịch trình','Thực hiện đầu việc chính','Rà soát tiến độ nhóm','Giải quyết vấn đề tồn','Phối hợp công việc','Gửi báo cáo giữa ngày','Cập nhật dữ liệu','Nghiên cứu giải pháp','Đối chiếu kết quả','Ghi chú cải tiến','Lên kế hoạch tiếp theo'],
  ['Xác định ưu tiên','Kiểm tra công việc chờ','Tập trung hoàn thiện dự án','Trao đổi với đối tác','Đối soát số liệu','Chỉnh sửa tài liệu','Gửi cập nhật tiến độ','Kiểm tra deadline','Học 30 phút','Sắp xếp hồ sơ','Tổng kết đầu việc','Chuẩn bị lịch ngày mai'],
  ['Tổng hợp kết quả tuần','Kiểm tra việc chưa xong','Hoàn thiện báo cáo','Gửi bàn giao','Cập nhật kế hoạch','Họp tổng kết','Kiểm tra tài chính','Sắp xếp tài liệu','Lưu bản sao dữ liệu','Dọn bàn làm việc','Lên mục tiêu tuần tới','Đánh giá tuần'],
  ['Tập thể dục buổi sáng','Dọn dẹp phòng','Giặt giũ quần áo','Mua thực phẩm','Chuẩn bị bữa trưa','Đọc sách','Gặp gỡ bạn bè','Đi dạo','Sắp xếp góc làm việc','Xem phim','Ghi chép chi tiêu','Nghỉ ngơi đúng giờ'],
  ['Dậy sớm thư giãn','Đi bộ nhẹ','Ăn sáng cùng gia đình','Lên thực đơn tuần mới','Kiểm tra lịch cá nhân','Sắp xếp quần áo','Đọc sách 30 phút','Lập ngân sách tuần','Chuẩn bị đồ dùng','Lên lịch tuần sau','Viết nhật ký','Ngủ sớm']
 ];
 const times=['07:30','08:00','08:45','09:30','10:30','11:30','13:30','14:30','15:30','17:00','19:30','21:00'];
 const focus=[
  ['Khởi động tuần hiệu quả','Rèn luyện sự tập trung','Hoàn thành công việc quan trọng','Giữ nhịp tiến độ','Tổng kết và bàn giao','Chăm sóc bản thân','Phục hồi năng lượng'],
  ['Ưu tiên đúng việc','Phát triển kỹ năng','Đảm bảo chất lượng','Giải quyết việc tồn','Hoàn thành mục tiêu tuần','Cân bằng cuộc sống','Chuẩn bị tuần mới'],
  ['Lập kế hoạch rõ ràng','Làm việc chủ động','Nâng cao hiệu suất','Hoàn thiện dự án','Đánh giá kết quả','Dành thời gian gia đình','Tái tạo năng lượng']
 ];
 x.days.forEach((day,i)=>{
  day.focus=focus[wi][i];
  for(let r=0;r<12;r++){
   day.tasks[r]=daily[i][(r+wi*3)%12];day.times[r]=times[r];
   day.checks[r]=r < [4,7,9][wi] && (r+i)%5!==0;
  }
  // Không tự tạo ghi chú mẫu cho các tuần demo.
  day.note='';
 });
 x.habitNames=['Đọc sách 30 phút','Tập thể dục / Gym','Uống đủ nước','Học kỹ năng mới','Viết nhật ký'];
 x.habits=x.habits.map((row,r)=>row.map((_,d)=>(r+d+wi)%4!==0));
 x.goalTexts=[
  'Hoàn thành các đầu việc quan trọng','Duy trì thói quen đọc sách',
  'Vận động ít nhất 4 ngày','Theo dõi chi tiêu cá nhân',
  'Học thêm một kỹ năng','Dành thời gian cho gia đình','Tổng kết và lập kế hoạch tuần sau'
 ].map((s,i)=>s+(wi===0?'':wi===1?' — tuần tăng tốc':' — tuần hoàn thiện'));
 x.goalChecks=x.goalChecks.map((_,i)=>i<[2,4,5][wi]);
 return x;
}
function wpFillBlanks(base,demo){
 base.days.forEach((d,i)=>{const s=demo.days[i];if(!d.focus)d.focus=s.focus;
  for(let r=0;r<12;r++)if(!d.tasks[r]&&!d.times[r]){d.tasks[r]=s.tasks[r];d.times[r]=s.times[r];d.checks[r]=s.checks[r];}
  // Notes là dữ liệu cá nhân, không tự điền khi seed demo.
  });
 for(let i=0;i<5;i++)if(!base.habitNames[i])base.habitNames[i]=demo.habitNames[i];
 for(let i=0;i<7;i++)if(!base.goalTexts[i]){base.goalTexts[i]=demo.goalTexts[i];base.goalChecks[i]=demo.goalChecks[i];}
 return base;
}
function wpBackup(){const ss=SpreadsheetApp.getActive();if(ss.getSheetByName(WP.backup))return;
  const original=wpSheet(),backup=original.copyTo(ss).setName(WP.backup);backup.hideSheet();}
function wpFixHeaders(){const sh=wpSheet();for(const c of WP.cols){
  const h12=sh.getRange(12,c),focus=sh.getRange(13,c),h14=sh.getRange(14,c);
  if(typeof h12.getValue()==='boolean'||!h12.getValue())h12.setValue('MAIN FOCUS');
  if(typeof focus.getValue()==='boolean')focus.clearContent();
  if(typeof h14.getValue()==='boolean')h14.clearContent();
  const r=sh.getRange(15,c,1,3);const v=r.getValues()[0];
  if(v.some(a=>typeof a==='boolean'||a===''))r.setValues([['✓','TODAY TASKS','TIME']]);
  }
  for(let r=28;r<=30;r++){const cell=sh.getRange(r,2);if(typeof cell.getValue()==='boolean'&&!wpCheckRule(cell.getDataValidation()))cell.clearContent();}
  const title=sh.getRange('B31');if(typeof title.getValue()==='boolean'||!title.getValue())title.setValue('MỤC TIÊU CỐT LÕI CỦA TUẦN');
  sh.getRange('B5:B10').setBackground('#FFFFFF');}
function wpEnsureChecks(){const sh=wpSheet();for(const c of WP.cols){const rg=sh.getRange(16,c,12,1),rules=rg.getDataValidations();for(let i=0;i<12;i++)if(!wpCheckRule(rules[i][0]))rg.getCell(i+1,1).insertCheckboxes();}
  for(const a1 of ['C22:I26','B32:B38']){const rg=sh.getRange(a1),rules=rg.getDataValidations();for(let i=0;i<rg.getNumRows();i++)for(let j=0;j<rg.getNumColumns();j++)if(!wpCheckRule(rules[i][j]))rg.getCell(i+1,j+1).insertCheckboxes();}}
function wpUpdateDashboard(){
 const ss=SpreadsheetApp.getActive(),sh=wpSheet(),db=ss.getSheetByName('DB_PLANNER');if(!db)return;
 const cfg=wpLayout_(),all=sh.getRange(16,11,cfg.tasks,21).getValues(),stats=[];
 WP.cols.forEach(c=>{const j=c-11;let total=0,done=0;for(let r=0;r<cfg.tasks;r++){
  if(wpStr(all[r][j+1])){total++;if(all[r][j]===true)done++;}
 }stats.push({done,total,pending:total-done,rate:total?done/total:0});});
 db.getRange(2,3,7,4).setValues(stats.map(s=>[s.rate,s.done,s.pending,s.total]));
 stats.forEach((s,i)=>{const r=2+i*4;db.getRange(r,11).setValue(s.done);db.getRange(r+1,11).setValue(s.pending);});
 db.getRange('C2:C8').setNumberFormat('0%');
}
function wpSetup(){
 if(PropertiesService.getDocumentProperties().getProperty('WP_EXPANDED_V4')==='1')throw Error('Hàm bảo trì cũ không dùng sau khi mở rộng V4.');const lock=LockService.getDocumentLock();if(!lock.tryLock(10000))throw Error('File đang bận');try{
  const p=PropertiesService.getDocumentProperties();if(p.getProperty('WP_SETUP_DONE')){SpreadsheetApp.getActive().toast('Đã setup trước đó; không chạy lại.','FILE ĐI LÀM',7);return;}
  const sh=wpSheet(),v=sh.getRange('B3').getValue();if(!(v instanceof Date))throw Error('B3 phải là ngày hợp lệ');
  const active=wpKey(v),current=wpRead(sh);
  wpBackup();wpDB();
  // Luôn lưu trạng thái màn hình nguyên bản trước khi sửa bất kỳ ô nào.
  wpPut(active,current);
  // Demo cố định, không phụ thuộc tháng B3. Giữ bản ghi đã có.
  for(const key of ['2026-11-02','2026-11-09','2026-11-16']){
    const saved=wpGet(key);
    if(saved){wpPut(key,wpFillBlanks(saved,wpDemo(key)));}
    else {const legacy=wpLegacy(key);wpPut(key,legacy&&wpCount(legacy)>0?wpFillBlanks(legacy,wpDemo(key)):wpDemo(key));}
  }
  wpRemoveStrayChecks_(sh);wpFixHeaders();wpEnsureChecks();
  // Hiển thị đúng bản tuần sau khi ghép mẫu vào ô trống; giữ nội dung người dùng.
  wpWrite(sh,wpGet(active));wpRenderDate(wpFromKey(active));wpUpdateDashboard();
  p.setProperty(WP.prop,active);p.setProperty('WP_SETUP_DONE','1');SpreadsheetApp.flush();
  SpreadsheetApp.getActive().toast('Đã setup và tạo 3 tuần demo. Dữ liệu gốc có bản sao ẩn.','FILE ĐI LÀM',8);
 }finally{lock.releaseLock();}}
function wpActive(){return wpCS5Week_();}
function wpSave(){const lock=LockService.getDocumentLock();if(!lock.tryLock(10000))throw Error('File đang bận');try{wpCS5AssertScreen_();wpV9AssertReady_();const k=wpActive();wpPut(k,wpRead(wpSheet()));wpUpdateDashboard();SpreadsheetApp.getActive().toast('Đã lưu '+k,'FILE ĐI LÀM',4);}finally{lock.releaseLock();}}
/** V13: preflight trước mọi ghi; không tự kiểm tra lại geometry sau khi thay nội dung tuần. */
function wpSwitch(date){
 const key=wpKey(date),lock=LockService.getDocumentLock();
 if(!lock.tryLock(10000))throw Error('Đang chuyển tuần');
 try{
  // B3 có thể đã đổi bởi người dùng; KHÔNG dùng B3 để xác định tuần nguồn.
  const old=wpCS5Week_();wpV9AssertReady_();
  const sh=wpSheet(),props=PropertiesService.getDocumentProperties();
  if(key===old){wpRenderDate(date);return;}
  const current=wpRead(sh),next=wpGet(key)||wpBlank();
  if(!next||!Array.isArray(next.days)||next.days.length!==7)throw Error('Lịch sử tuần đích không hợp lệ');
  // Lưu tuần nguồn bằng state sheet, không bao giờ lấy tuần nguồn từ B3.
  wpPut(old,current);
  try{
   wpWrite(sh,next);wpRenderDate(date);wpUpdateDashboard();SpreadsheetApp.flush();
   wpCS5Commit_(key); // Chỉ cập nhật trạng thái sau khi đã ghi màn hình thành công.
   props.setProperty(WP.prop,key);
  }catch(err){
   try{wpWrite(sh,current);wpRenderDate(wpFromKey(old));wpUpdateDashboard();wpCS5Commit_(old);props.setProperty(WP.prop,old);SpreadsheetApp.flush();}
   catch(rollback){console.error('Rollback failed: '+rollback.stack);}
   throw err;
  }
 }finally{lock.releaseLock();}
}

function wpPrevious(){const d=wpFromKey(wpActive());d.setDate(d.getDate()-7);wpSwitch(d);}
function wpNext(){const d=wpFromKey(wpActive());d.setDate(d.getDate()+7);wpSwitch(d);}
function wpToday(){wpSwitch(new Date());}
function wpChoose(){const ui=SpreadsheetApp.getUi(),r=ui.prompt('Chọn ngày','Nhập DD/MM/YYYY',ui.ButtonSet.OK_CANCEL);if(r.getSelectedButton()!==ui.Button.OK)return;
  const m=r.getResponseText().trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)throw Error('Sai định dạng DD/MM/YYYY');
  const d=new Date(+m[3],+m[2]-1,+m[1],12);if(d.getDate()!==+m[1]||d.getMonth()!==+m[2]-1)throw Error('Ngày không tồn tại');wpSwitch(d);}

/** V2 — CHỈ SỬA CẤU TRÚC, KHÔNG THAY NỘI DUNG TUẦN */
function wpFixChartAxis_(sh){
  const charts=sh.getCharts();let updated=0;
  charts.forEach(chart=>{
    const type=String(chart.getType());
    if(!/COLUMN|BAR/i.test(type))return;
    const revised=chart.modify()
      .setOption('vAxis.viewWindowMode','explicit')
      .setOption('vAxis.viewWindow',{min:0,max:1})
      .setOption('vAxis.minValue',0)
      .setOption('vAxis.maxValue',1)
      .setOption('vAxis.format','percent')
      .build();
    sh.updateChart(revised);updated++;
  });
  return updated;
}
function wpRemoveStrayChecks_(sh){
  // Chỉ vùng task/tiêu đề + vùng dưới Goals; không đụng habit hay goal hợp lệ.
  const rg=sh.getRange(12,11,36,21),rules=rg.getDataValidations();
  let removed=0,cleared=0;
  for(let r=12;r<=47;r++)for(let c=11;c<=31;c++){
    if(r>=16&&r<=27&&WP.cols.indexOf(c)>=0)continue;
    if(!wpCheckRule(rules[r-12][c-11]))continue;
    const cell=sh.getRange(r,c),v=cell.getValue();
    cell.clearDataValidations();removed++;
    // Chỉ xóa TRUE/FALSE vốn là trạng thái checkbox thừa, giữ mọi nội dung chữ/số.
    if(typeof v==='boolean'){cell.clearContent();cleared++;}
  }
  for(let r=39;r<=47;r++){
    const cell=sh.getRange(r,2);
    if(wpCheckRule(cell.getDataValidation())){
      const v=cell.getValue();cell.clearDataValidations();removed++;
      if(typeof v==='boolean'){cell.clearContent();cleared++;}
    }
  }
  return {removed,cleared};
}
function wpRepairStable(){
 if(PropertiesService.getDocumentProperties().getProperty('WP_EXPANDED_V4')==='1')throw Error('Hàm bảo trì cũ không dùng sau khi mở rộng V4.');
  const lock=LockService.getDocumentLock();if(!lock.tryLock(10000))throw Error('File đang bận');
  try{
    const ss=SpreadsheetApp.getActive(),p=PropertiesService.getDocumentProperties(),sh=wpSheet();
    const active=p.getProperty(WP.prop);
    if(!active||!p.getProperty('WP_SETUP_DONE'))throw Error('File chưa setup; không chạy Repair. Hãy dùng wpAudit trước.');
    const b3=sh.getRange('B3').getValue();
    if(!(b3 instanceof Date)||wpKey(b3)!==active)throw Error('B3 và WP_ACTIVE_WEEK không khớp. Dừng để tránh lưu nhầm tuần.');
    // Snapshot không ghi đè DB cũ và không thay thế bản backup đã tồn tại.
    const snap='WP_SNAPSHOT_V2';
    if(!ss.getSheetByName(snap)){const copy=sh.copyTo(ss);copy.setName(snap);copy.hideSheet();}
    const before=wpRead(sh);wpPut(active,before);
    const stray=wpRemoveStrayChecks_(sh);
    wpFixHeaders();wpEnsureChecks();
    const charts=wpFixChartAxis_(sh);
    wpUpdateDashboard();SpreadsheetApp.flush();
    const after=wpRead(sh);
    if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Dữ liệu nhập thay đổi ngoài ý muốn. Xem WP_SNAPSHOT_V2 và dừng.');
    p.setProperty('WP_REPAIR_V2','1');
    const result={active,stray,charts};console.log(JSON.stringify(result));
    ss.toast('Đã sửa checkbox thừa và trục chart. Dữ liệu tuần giữ nguyên.','FILE ĐI LÀM',8);return result;
  }finally{lock.releaseLock();}
}
function wpHistoryAudit(){
  const ss=SpreadsheetApp.getActive(),active=PropertiesService.getDocumentProperties().getProperty(WP.prop);
  const weeks=active?[wpKey(new Date(wpFromKey(active).getTime()-7*86400000)),active,wpKey(new Date(wpFromKey(active).getTime()+7*86400000))]:[];
  const result=weeks.map(key=>{
    const stable=wpGet(key),old=wpLegacy(key);
    return {week:key,stableTasks:stable?wpCount(stable):null,legacyTasks:old?wpCount(old):null};
  });
  console.log(JSON.stringify(result));ss.toast('Đã kiểm tra lịch sử. Xem nhật ký; không thay dữ liệu.','FILE ĐI LÀM',7);return result;
}

/** Chỉ thêm dữ liệu demo vào các ô còn trống, không thay nội dung đã nhập.
 * Nếu bản đã setup: lưu màn hình hiện tại rồi seed 3 tuần, sau đó nạp lại tuần hiện tại.
 * Nếu chưa setup: chạy wpSetup (đã tích hợp seed).
 */
function wpSeedThreeWeeks(){
 if(PropertiesService.getDocumentProperties().getProperty('WP_EXPANDED_V4')==='1')throw Error('Hàm bảo trì cũ không dùng sau khi mở rộng V4.');
 const lock=LockService.getDocumentLock();if(!lock.tryLock(10000))throw Error('File đang bận');
 try{
  const ss=SpreadsheetApp.getActive(),p=PropertiesService.getDocumentProperties(),sh=wpSheet();
  const active=p.getProperty(WP.prop);
  if(!active)throw Error('Chưa setup. Chạy wpAudit, sau đó wpSetup trước.');
  const d=sh.getRange('B3').getValue();if(!(d instanceof Date)||wpKey(d)!==active)throw Error('B3 khác tuần đang lưu. Dừng để bảo vệ dữ liệu.');
  wpBackup();wpPut(active,wpRead(sh));
  const result=[];
  for(const key of ['2026-11-02','2026-11-09','2026-11-16']){
   const existing=wpGet(key),legacy=existing?null:wpLegacy(key);
   const base=existing||(legacy&&wpCount(legacy)>0?legacy:wpBlank());
   const updated=wpFillBlanks(base,wpDemo(key));wpPut(key,updated);
   result.push({week:key,tasks:wpCount(updated)});
  }
  // Nếu đang xem 1 trong 3 tuần demo, nạp lại dữ liệu đã được ghép.
  if(result.some(x=>x.week===active))wpWrite(sh,wpGet(active));
  wpUpdateDashboard();SpreadsheetApp.flush();
  console.log(JSON.stringify(result));ss.toast('Đã bổ sung mẫu 3 tuần; không ghi đè ô có nội dung.','FILE ĐI LÀM',8);
  return result;
 }finally{lock.releaseLock();}
}


function wpRepairTaskFormatting(){
 const sh=wpSheet(),cfg=wpLayout_(),old=sh.getConditionalFormatRules();
 const cols=['K','N','Q','T','W','Z','AC'];
 const kept=old.filter(rule=>{const cond=rule.getBooleanCondition();if(!cond)return true;
  const v=cond.getCriteriaValues(),f=String(v[0]||'').replace(/\s/g,'').toUpperCase();
  return !cols.some(col=>f===`=$${col}14=TRUE`||f===`=$${col}16=TRUE`);
 });
 const added=WP.cols.map((c,i)=>SpreadsheetApp.newConditionalFormatRule()
  .whenFormulaSatisfied(`=$${cols[i]}16=TRUE`).setFontColor('#9575B2').setStrikethrough(true)
  .setRanges([sh.getRange(16,c+1,cfg.tasks,2)]).build());
 sh.setConditionalFormatRules([...kept,...added]);
 console.log(JSON.stringify({before:old.length,after:kept.length+added.length,taskRows:cfg.tasks}));
}


/** NOTES V3: Hàng 32 là ghi chú ngắn; hàng 34-39 là 6 ghi chú chi tiết.
 * Mỗi ngày dùng cột đầu của khối 3 cột (K,N,Q,T,W,Z,AC).
 * Chỉ thay giá trị ô; không đổi merge, màu, font, checkbox hoặc chart.
 */
function wpReadNoteDetails_(sh,col){
 const cfg=wpLayout_();return Array.from({length:cfg.notes},(_,i)=>wpStr(sh.getRange(cfg.noteDetailStart+i,col).getValue()));
}
function wpWriteNoteDetails_(sh,col,values){
 const cfg=wpLayout_(),arr=Array.isArray(values)?values:[];
 for(let i=0;i<cfg.notes;i++)sh.getRange(cfg.noteDetailStart+i,col).setValue(wpStr(arr[i]));
}

/** Chạy đúng một lần trên BẢN SAO sau khi thay code.
 * Chỉ chấp nhận màn hình đang có bộ ghi chú bị lặp đã xác nhận.
 * Snapshot nguyên sheet và DB trước khi đụng dữ liệu.
 */
function wpMigrateNotesV3(){
 if(PropertiesService.getDocumentProperties().getProperty('WP_EXPANDED_V4')==='1')throw Error('Notes V3 đã được chuyển trước đó; không chạy lại sau V4.');
  const lock=LockService.getDocumentLock();
  if(!lock.tryLock(10000))throw Error('File đang bận, thử lại sau');
  try{
    const ss=SpreadsheetApp.getActive(),sh=wpSheet(),props=PropertiesService.getDocumentProperties();
    if(props.getProperty('WP_NOTES_V3_MIGRATED')==='1')throw Error('Đã chuyển Notes V3 trước đó. Không chạy lại.');
    const active=wpActive(),date=sh.getRange('B3').getValue(),target='2026-11-02';
    if(!(date instanceof Date)||wpKey(date)!==active)throw Error('B3 khác tuần đang hoạt động. Dừng để bảo vệ dữ liệu.');
    const first=wpGet(target);
    if(!first||!Array.isArray(first.days)||first.days.length!==7)throw Error('Không tìm thấy lịch sử tuần 02/11/2026.');
    const screen=WP.cols.map(c=>wpReadNoteDetails_(sh,c));
    const populated=screen.flat().filter(t=>t.trim()).length;
    if(populated<7)throw Error('Không thấy đủ ghi chú dài bị lặp trên màn hình; chưa thay đổi gì.');
    // Dấu hiệu bộ ghi chú dài người dùng cung cấp, tránh lấy nhầm ghi chú của tuần khác.
    if(!screen[0].some(t=>t.includes('Họp khởi động dự án')) ||
       !screen[1].some(t=>t.includes('PivotTable')))
      throw Error('Ghi chú trên màn hình không khớp bộ Notes cần chuyển. Dừng để tránh ghi đè.');
    const snapName='WP_NOTES_SCREEN_V3',dbSnapName='WP_NOTES_DB_V3';
    if(ss.getSheetByName(snapName)||ss.getSheetByName(dbSnapName))
      throw Error('Đã có sheet sao lưu Notes V3; kiểm tra trước khi chạy lại.');
    // Snapshot cả màn hình lẫn DB, trước khi sửa.
    const screenCopy=sh.copyTo(ss).setName(snapName);
    const dbCopy=wpDB().copyTo(ss).setName(dbSnapName);
    screenCopy.hideSheet();dbCopy.hideSheet();
    // Đặt ghi chú dài về đúng tuần 02/11.
    first.days.forEach((day,i)=>day.noteDetails=screen[i].slice());
    wpPut(target,first);
    // Không ghi đè dữ liệu người dùng trong các tuần khác nếu đã có noteDetails riêng.
    // Xóa các ghi chú ngắn demo giống hệt tuần 02/11 ở những tuần còn lại.
    const db=wpDB();let clearedShort=0;
    const n=db.getLastRow()-1;
    if(n>0){
      const rows=db.getRange(2,1,n,3).getValues();
      rows.forEach((row,idx)=>{
        const key=row[0] instanceof Date?wpKey(row[0]):String(row[0]);
        if(key===target)return;
        let data;
        try{data=JSON.parse(row[2]);}catch(e){return;}
        if(!data||!Array.isArray(data.days)||data.days.length!==7)return;
        let changed=false;
        data.days.forEach((day,i)=>{
          const short=wpStr(day.note).trim();
          if(short===`Ghi chú cho ${['Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy','Chủ nhật'][i]}.`){
            day.note='';clearedShort++;changed=true;
          }
        });
        if(changed)db.getRange(idx+2,3).setValue(JSON.stringify(data));
      });
    }
    // Nếu đang ở tuần khác, bỏ đúng 6 hàng ghi chú lặp trên màn hình;
    // tuyệt đối không ghi chúng vào lịch sử tuần đang xem.
    if(active!==target){
      WP.cols.forEach(c=>wpWriteNoteDetails_(sh,c,[]));
      const current=wpGet(active);
      if(current&&Array.isArray(current.days)){
        WP.cols.forEach((c,i)=>sh.getRange(32,c).setValue(wpStr(current.days[i].note)));
      }
    }
    SpreadsheetApp.flush();
    props.setProperty('WP_NOTES_V3_MIGRATED','1');
    const result={status:'OK',savedTo:target,detailCells:populated,activeWeek:active,shortDemoCleared:clearedShort,backups:[snapName,dbSnapName]};
    console.log(JSON.stringify(result));
    ss.toast('Đã lưu Notes dài về tuần 02/11 và bật lưu Notes theo tuần.','FILE ĐI LÀM',8);
    return result;
  }finally{lock.releaseLock();}
}

/** Kiểm tra chỉ đọc, không sửa dữ liệu. */
function wpAuditNotesV3(){
  const sh=wpSheet(),active=wpActive(),saved=wpGet(active);
  const out={active,screen:WP.cols.map((c,i)=>({day:i+1,short:wpStr(sh.getRange(wpLayout_().noteHead,c).getValue()),details:wpReadNoteDetails_(sh,c)})),
    saved: saved&&saved.days?saved.days.map((d,i)=>({day:i+1,short:wpStr(d.note),details:Array.isArray(d.noteDetails)?d.noteDetails:[]})):null};
  console.log(JSON.stringify(out,null,2));return out;
}


function wpAuditFullStructure(){
 const sh=wpSheet(),cfg=wpLayout_(),rows=sh.getMaxRows(),cols=sh.getMaxColumns();
 const validation=sh.getRange(1,1,rows,cols).getDataValidations(),outside=[];let count=0;
 for(let r=1;r<=rows;r++)for(let c=1;c<=cols;c++)if(wpCheckRule(validation[r-1][c-1])){
  count++;const task=r>=16&&r<16+cfg.tasks&&WP.cols.includes(c);
  const habit=r>=22&&r<=28&&c>=3&&c<=9;
  const goal=r>=cfg.goalStart&&r<cfg.goalStart+cfg.goals&&c===2;
  if(!task&&!habit&&!goal)outside.push(sh.getRange(r,c).getA1Notation());
 }
 const result={rows,columns:cols,layout:cfg,totalCheckboxes:count,checkboxesOutsideKnownAreas:outside};
 console.log(JSON.stringify(result,null,2));return result;
}


/** V4 — one-time controlled expansion, preserves weekly history and screen. */
function wpLayout_(){
 const state=wpCS5State_();if(state)return state.layout;
 const p=PropertiesService.getDocumentProperties();
 if(p.getProperty('WP_V12_READY')==='1')return JSON.parse(p.getProperty('WP_LAYOUT_V12'));
 const saved=p.getProperty('WP_LAYOUT_V10');if(saved)return JSON.parse(saved);
 const old=p.getProperty('WP_LAYOUT_V9')||p.getProperty('WP_LAYOUT_V5');
 return old?JSON.parse(old):{tasks:12,notes:6,goals:7,noteHead:32,noteDetailStart:34,goalStart:32};
}

function wpExpandThreeAll(){
 const lock=LockService.getDocumentLock();if(!lock.tryLock(10000))throw Error('File đang bận');
 try{
  const ss=SpreadsheetApp.getActive(),sh=wpSheet(),p=PropertiesService.getDocumentProperties();
  if(p.getProperty('WP_EXPANDED_V4')==='1')throw Error('Đã mở rộng V4. Không chạy lần hai.');
  if(p.getProperty('WP_EXPAND_V4_STARTED')==='1')throw Error('Lần chạy trước có thể bị gián đoạn. Kiểm tra bản sao lưu trước.');
  const active=wpActive(),date=sh.getRange('B3').getValue();
  if(!(date instanceof Date)||wpKey(date)!==active)throw Error('B3 và tuần hoạt động không khớp.');
  if(sh.getMaxRows()!==39||sh.getMaxColumns()<31)throw Error('Bố cục không còn 39 hàng; dừng để tránh chèn nhầm.');
  if(String(sh.getRange('B31').getDisplayValue()).indexOf('MỤC TIÊU')<0)throw Error('Không thấy tiêu đề mục tiêu ở B31.');
  // Critical: preserve original row 28 and row 39 if they already contain valid inputs.
  const screen=wpRead(sh);
  const extraTasks=WP.cols.map(c=>sh.getRange(28,c,1,3).getValues()[0]);
  const extraGoal=sh.getRange('B39:C39').getValues()[0];
  const history=wpDB(),historyRows=history.getLastRow();
  const stamp=Utilities.formatDate(new Date(),WP.tz,'MMdd_HHmmss');
  const screenName='WP_BAK_V4_'+stamp,dbName='WP_DB_BAK_V4_'+stamp;
  const snap=sh.copyTo(ss).setName(screenName),dbSnap=history.copyTo(ss).setName(dbName);
  snap.hideSheet();dbSnap.hideSheet();
  // Save active week in legacy layout BEFORE moving any physical cells.
  wpPut(active,screen);
  p.setProperty('WP_EXPAND_V4_STARTED','1');
  // Insert three full rows at 29, and three full rows after old row 39 (now row 42).
  sh.insertRowsBefore(29,3);
  sh.getRange(28,1,1,sh.getMaxColumns()).copyFormatToRange(sh,1,sh.getMaxColumns(),29,31);
  sh.getRange(29,1,3,sh.getMaxColumns()).clearContent().clearDataValidations();
  for(const c of WP.cols)sh.getRange(29,c,3,1).insertCheckboxes();
  sh.insertRowsAfter(42,3);
  // Copy formatting from last note/goal row without copying any data.
  sh.getRange(42,1,1,sh.getMaxColumns()).copyFormatToRange(sh,1,sh.getMaxColumns(),43,45);
  sh.getRange(43,1,3,sh.getMaxColumns()).clearContent().clearDataValidations();
  for(let r=43;r<=45;r++){
   for(const c of WP.cols){
    const rg=sh.getRange(r,c,1,3);
    if(!rg.isPartOfMerge())rg.mergeAcross();
   }
   sh.getRange(r,2).insertCheckboxes();
  }
  // Preserve original checkbox/input at row 28 and original goal at row 39, now row 42.
  // Expand legacy records before switching on new read/write dimensions.
  const count=history.getLastRow()-1;
  if(count>0){
   const records=history.getRange(2,1,count,3).getValues();
   records.forEach((record,i)=>{
    let data;try{data=JSON.parse(record[2]);}catch(e){throw Error('JSON lịch sử lỗi tại hàng '+(i+2));}
    if(!data||!Array.isArray(data.days)||data.days.length!==7)throw Error('Lịch sử thiếu 7 ngày tại hàng '+(i+2));
    data.days.forEach((d,day)=>{
     const tasks=(d.tasks||[]).slice(),checks=(d.checks||[]).slice(),times=(d.times||[]).slice();
     if((record[0] instanceof Date?wpKey(record[0]):String(record[0]))===active){
      const e=extraTasks[day];tasks[12]=wpStr(e[1]);checks[12]=e[0]===true;times[12]=wpStr(e[2]);
     }
     d.tasks=Array.from({length:16},(_,k)=>wpStr(tasks[k]));
     d.times=Array.from({length:16},(_,k)=>wpStr(times[k]));
     d.checks=Array.from({length:16},(_,k)=>checks[k]===true);
     d.noteDetails=Array.from({length:9},(_,k)=>wpStr((d.noteDetails||[])[k]));
    });
    const goals=(data.goalTexts||[]).slice(),checks=(data.goalChecks||[]).slice();
    if((record[0] instanceof Date?wpKey(record[0]):String(record[0]))===active){goals[7]=wpStr(extraGoal[1]);checks[7]=extraGoal[0]===true;}
    data.goalTexts=Array.from({length:11},(_,k)=>wpStr(goals[k]));
    data.goalChecks=Array.from({length:11},(_,k)=>checks[k]===true);
    data.schema=4;history.getRange(i+2,3).setValue(JSON.stringify(data));
   });
  }
  // All edits above are committed; new layout becomes authoritative.
  p.setProperty('WP_EXPANDED_V4','1');
  wpRepairTaskFormatting();
  wpWrite(sh,wpGet(active));wpUpdateDashboard();SpreadsheetApp.flush();
  p.deleteProperty('WP_EXPAND_V4_STARTED');
  const result={status:'OK',week:active,taskRows:16,noteRows:9,goalRows:11,backup:[screenName,dbName],historyRows};
  console.log(JSON.stringify(result));ss.toast('Đã mở rộng Planner. Kiểm tra 3 vùng và chuyển tuần.','FILE ĐI LÀM',8);return result;
 }finally{lock.releaseLock();}
}





/** V9 — Native row insertion with invisible row IDs in hidden helper column AG.
 *  Fail closed: unknown edits/structural changes BLOCK save and week switching.
 *  No visible controls, no writes to titles, no destructive FALSE cleanup.
 */
const WP9={col:33,tag:'WP9:',flag:'WP_V9_INSTALLED',state:'WP_V9_ROWS',layout:'WP_LAYOUT_V9',busy:'WP_V9_BLOCKED'};
function wpV9Prop_(){return PropertiesService.getDocumentProperties();}
function wpV9Header_(sh){
 const vals=sh.getRange(1,2,sh.getMaxRows(),1).getDisplayValues();
 const found=[];vals.forEach((a,i)=>{if(String(a[0]).toUpperCase().includes('MỤC TIÊU CỐT LÕI'))found.push(i+1);});
 if(found.length!==1)throw Error('Không xác định duy nhất tiêu đề MỤC TIÊU: '+JSON.stringify(found));
 return found[0];
}
/** V13: Kiểm tra ranh giới CỐ ĐỊNH, không suy đoán lại bố cục theo checkbox sau mỗi lần ghi. */
function wpV9AssertReady_(){
 const p=PropertiesService.getDocumentProperties(),sh=wpSheet();
 if(!wpCS5State_() && p.getProperty('WP_V12_READY')!=='1')throw Error('Chưa kích hoạt bố cục V12.');
 const cfg=wpLayout_(),h=wpV9Header_(sh),max=sh.getMaxRows();
 if(!cfg||!Number.isInteger(cfg.tasks)||!Number.isInteger(cfg.goals)||!Number.isInteger(cfg.notes))throw Error('Cấu hình không hợp lệ.');
 if(wpCS5State_()?h!==31:p.getProperty('WP_V12_HEADER')!==String(h))throw Error('Vị trí tiêu đề đã thay đổi; dừng để bảo vệ dữ liệu.');
 // Chỉ số hàng tổng có thể tăng do thêm hàng trống ở cuối; không dùng nó làm tiêu chí chặn.
 // Ranh giới và checkbox thực tế vẫn được kiểm tra nghiêm ngặt bên dưới.
 if(cfg.goalStart!==h+1||cfg.noteHead!==h+1||cfg.noteDetailStart!==h+3||cfg.tasks<1||16+cfg.tasks>h||cfg.goals<1||cfg.goalStart+cfg.goals-1>max||cfg.notes<1||cfg.noteDetailStart+cfg.notes-1>max)throw Error('Phạm vi dữ liệu chồng lấn hoặc vượt giới hạn.');
 for(const c of WP.cols){
  if(!/NOTES|SỰ KIỆN/i.test(String(sh.getRange(h,c).getDisplayValue())))throw Error('Sai tiêu đề NOTES '+sh.getRange(h,c).getA1Notation());
  for(let r=16;r<16+cfg.tasks;r++)if(!wpCheckRule(sh.getRange(r,c).getDataValidation()))throw Error('Thiếu checkbox TASK '+sh.getRange(r,c).getA1Notation());
 }
 for(let r=cfg.goalStart;r<cfg.goalStart+cfg.goals;r++)if(!wpCheckRule(sh.getRange(r,2).getDataValidation()))throw Error('Thiếu checkbox MỤC TIÊU B'+r);
 return true;
}

function wpV9Audit(){
 const sh=wpSheet(),p=wpV9Prop_(),cfg=wpLayout_(),n=sh.getMaxRows();
 const markers=sh.getMaxColumns()>=WP9.col?sh.getRange(1,WP9.col,n,1).getValues().map(x=>String(x[0])):[];
 const missing=[];markers.forEach((v,i)=>{if(!v.startsWith(WP9.tag))missing.push(i+1);});
 const out={installed:p.getProperty(WP9.flag),blocked:p.getProperty(WP9.busy),rows:n,tracked:p.getProperty(WP9.state),header:wpV9Header_(sh),expectedHeader:cfg.goalStart-1,layout:cfg,missingMarkerRows:missing,visibleControls:[['K1','L1'],['Q1','R1'],['W1','X1']].map(a=>a.map(x=>sh.getRange(x).getDisplayValue()))};
 console.log(JSON.stringify(out,null,2));return out;
}
function wpV9Backup_(prefix){
 const ss=SpreadsheetApp.getActive(),sh=wpSheet(),db=wpDB(),stamp=Utilities.formatDate(new Date(),WP.tz,'yyyyMMdd_HHmmss');
 const suffix=Utilities.getUuid().slice(0,5),a=(prefix+'_S_'+stamp+'_'+suffix).slice(0,99),b=(prefix+'_D_'+stamp+'_'+suffix).slice(0,99);
 sh.copyTo(ss).setName(a).hideSheet();db.copyTo(ss).setName(b).hideSheet();return [a,b];
}
function wpV9DropOldTriggers_(){
 const handlers=['wpSheetButtonEditV6','wpSheetButtonEditV7','wpV8OnChange','wpV9OnChange'];
 ScriptApp.getProjectTriggers().forEach(t=>{if(handlers.includes(t.getHandlerFunction()))ScriptApp.deleteTrigger(t);});
}
function wpV9RemoveOldControls_(){
 const sh=wpSheet(),labels=['＋ THÊM 3 TASKS','＋ THÊM 3 NOTES','＋ THÊM 3 MỤC TIÊU','+ THÊM 3 TASKS','+ THÊM 3 NOTES','+ THÊM 3 MỤC TIÊU'];
 // Only known UI cells. Never touch any other area.
 for(const [r,c] of [[1,11],[1,17],[1,23]]){
  const control=sh.getRange(r,c),label=sh.getRange(r,c+1);
  if(labels.includes(String(label.getValue()).trim())){
   if(wpCheckRule(control.getDataValidation()))control.clearDataValidations();
   if(typeof control.getValue()==='boolean')control.clearContent();
   label.clearContent();control.setBackground(null);label.setBackground(null);
  }
 }
}


function wpV9ExpandPayload_(data,section,index,count,cfg){
 if(!data||!Array.isArray(data.days)||data.days.length!==7)throw Error('Lịch sử không đủ 7 ngày.');
 const ins=(a,fill)=>{const b=Array.isArray(a)?a.slice():[];while(b.length<index)b.push(fill);b.splice(index,0,...Array(count).fill(fill));return b;};
 if(section==='tasks')data.days.forEach(d=>{d.tasks=ins(d.tasks,'');d.times=ins(d.times,'');d.checks=ins(d.checks,false);});
 else{
  data.days.forEach(d=>{d.noteDetails=ins(d.noteDetails,'');});
  // Goal arrays are inserted separately using goalStart offset.
 }
 data.schema=9;return data;
}
function wpV9SyncRows_(){
 const lock=LockService.getDocumentLock();if(!lock.tryLock(15000))throw Error('Planner đang bận');
 try{
  const sh=wpSheet(),p=wpV9Prop_(),ss=SpreadsheetApp.getActive();
  if(p.getProperty(WP9.flag)!=='1')throw Error('V9 chưa được cài.');
  const oldRows=Number(p.getProperty(WP9.state)),newRows=sh.getMaxRows(),delta=newRows-oldRows,cfg=wpLayout_();
  if(delta<=0)return {status:'NO_INSERT'};
  if(delta>20)throw Error('Chèn quá 20 hàng một lần; không tự đồng bộ.');
  const ids=sh.getRange(1,WP9.col,newRows,1).getValues().map(x=>String(x[0]));
  const missing=[];ids.forEach((x,i)=>{if(!x.startsWith(WP9.tag))missing.push(i+1);});
  if(missing.length!==delta||missing[missing.length-1]-missing[0]+1!==delta)
   throw Error('Không nhận diện được chính xác một khối hàng vừa chèn: '+JSON.stringify(missing));
  const at=missing[0],header=wpV9Header_(sh),oldHeader=cfg.goalStart-1;
  const section=at>=16&&at<=16+cfg.tasks&&header===oldHeader+delta?'tasks':
   at>=cfg.noteDetailStart&&at<=cfg.noteDetailStart+cfg.notes&&header===oldHeader?'notes_goals':null;
  if(!section)throw Error('Chèn ngoài vùng hỗ trợ hoặc tiêu đề bị dịch chuyển không hợp lệ (hàng '+at+').');
  const active=wpActive(),date=sh.getRange('B3').getValue();
  if(!(date instanceof Date)||wpKey(date)!==active)throw Error('B3 khác tuần đang lưu.');
  const next={...cfg};
  if(section==='tasks'){next.tasks+=delta;next.noteHead+=delta;next.noteDetailStart+=delta;next.goalStart+=delta;}
  else{next.notes+=delta;next.goals+=delta;}
  const idx=section==='tasks'?at-16:at-cfg.noteDetailStart;
  // Important: NOTES starts at noteDetailStart, while GOALS starts earlier.
  // Therefore goal insertion index must be measured from goalStart, not notes start.
  const goalIndex=at-cfg.goalStart;
  if(section==='notes_goals'&&goalIndex<0)throw Error('Vị trí mục tiêu không hợp lệ.');
  // Backup BEFORE changing any data, then migrate EVERY historical week.
  const backups=wpV9Backup_('WP9_INSERT');
  const db=wpDB(),countRows=db.getLastRow()-1,records=countRows>0?db.getRange(2,1,countRows,3).getValues():[];
  const migrated=records.map((record,i)=>{
   let obj;try{obj=JSON.parse(record[2]);}catch(e){throw Error('JSON lỗi ở lịch sử hàng '+(i+2));}
   if(section==='notes_goals'){
    wpV9ExpandPayload_(obj,'notes_goals',idx,delta,cfg);
    const g=Array.isArray(JSON.parse(record[2]).goalTexts)?JSON.parse(record[2]).goalTexts:[];
    const gc=Array.isArray(JSON.parse(record[2]).goalChecks)?JSON.parse(record[2]).goalChecks:[];
    g.splice(goalIndex,0,...Array(delta).fill(''));gc.splice(goalIndex,0,...Array(delta).fill(false));
    obj.goalTexts=g;obj.goalChecks=gc;
   }else wpV9ExpandPayload_(obj,'tasks',idx,delta,cfg);
   return JSON.stringify(obj);
  });
  // Check new row content BEFORE any write. Only blank rows can be initialized.
  for(const r of missing){
   const vals=sh.getRange(r,1,1,31).getValues()[0];
   if(vals.some(v=>v!==''&&v!==null))throw Error('Hàng mới '+r+' không trống; không tự ghi đè.');
  }
  // New rows only: copy format from a neighboring row (never copy content).
  const source=at>1?at-1:at+delta;
  sh.getRange(source,1,1,31).copyFormatToRange(sh,1,31,at,at+delta-1);
  if(section==='tasks'){
   for(const c of WP.cols)for(const r of missing)sh.getRange(r,c).insertCheckboxes();
  }else{
   for(const r of missing){sh.getRange(r,2).insertCheckboxes();for(const c of WP.cols){
    const rg=sh.getRange(r,c,1,3);if(!rg.isPartOfMerge())rg.mergeAcross();
   }}
  }
  // Complete all data migration, then make new layout authoritative.
  migrated.forEach((v,i)=>db.getRange(i+2,3).setValue(v));
  p.setProperty(WP9.layout,JSON.stringify(next));
  for(const r of missing)sh.getRange(r,WP9.col).setValue(WP9.tag+Utilities.getUuid());
  p.setProperty(WP9.state,String(newRows));
  // Capture the current visible week with the NEW layout; otherwise new-row values could be lost on switch.
  wpPut(active,wpRead(sh));
  if(section==='tasks')wpRepairTaskFormatting();
  wpUpdateDashboard();SpreadsheetApp.flush();p.deleteProperty(WP9.busy);
  const result={status:'OK',section,at,added:delta,layout:next,backups};console.log(JSON.stringify(result));return result;
 }finally{lock.releaseLock();}
}

/** Targeted repair of V8 FALSE artifacts; run only after inspecting wpV9Audit. */
function wpV9RepairFalse(){
 const lock=LockService.getDocumentLock();if(!lock.tryLock(15000))throw Error('Planner đang bận');
 try{
  const sh=wpSheet(),header=wpV9Header_(sh),targets=[];
  for(const c of WP.cols)for(const r of [header-2,header-1,header]){
   const cell=sh.getRange(r,c),v=cell.getValue();
   if((v===false||String(v).toUpperCase()==='FALSE')&&!wpCheckRule(cell.getDataValidation()))
    targets.push({r,c,a1:cell.getA1Notation()});
  }
  if(!targets.length)return {status:'NO_FALSE_FOUND'};
  const backups=wpV9Backup_('WP9_FALSE');
  for(const t of targets){
   const cell=sh.getRange(t.r,t.c);
   if(t.r===header)cell.setValue('NOTES, SỰ KIỆN');else cell.clearContent();
  }
  const out={status:'REPAIRED',cells:targets.map(t=>t.a1),backups};
  console.log(JSON.stringify(out));return out;
 }finally{lock.releaseLock();}
}

/** V10 recovery: restores SAFE geometry and prevents all-week FALSE recurrence.
 * Explicitly DOES NOT auto-migrate historical records or enable row insertion.
 * All existing DB payloads remain untouched; no invented data restoration.
 */
function wpV10Audit(){
 const sh=wpSheet(),p=PropertiesService.getDocumentProperties(),h=wpV9Header_(sh);
 const cols=WP.cols,issues=[];
 for(const c of cols)for(let r=16;r<h;r++){
  const cell=sh.getRange(r,c),v=cell.getValue();
  if((v===false||String(v).toUpperCase()==='FALSE')&&!wpCheckRule(cell.getDataValidation()))issues.push(cell.getA1Notation());
 }
 const out={header:h,rows:sh.getMaxRows(),currentConfig:wpLayout_(),falseCells:issues,
   candidate:{tasks:h-19,goals:11,noteHead:h+4,noteDetailStart:h+6,goalStart:h+1,notes:6},
   ready:p.getProperty('WP_V10_READY')};
 console.log(JSON.stringify(out,null,2));return out;
}
function wpV10Recover(){
 const lock=LockService.getDocumentLock();if(!lock.tryLock(15000))throw Error('Đang bận');
 try{
  const ss=SpreadsheetApp.getActive(),sh=wpSheet(),p=PropertiesService.getDocumentProperties();
  if(p.getProperty('WP_V10_READY')==='1')throw Error('Đã phục hồi V10; không chạy lại.');
  const h=wpV9Header_(sh),cfg={tasks:h-19,goals:11,noteHead:h+4,noteDetailStart:h+6,goalStart:h+1,notes:6};
  // Only recover the precisely observed layout; reject other shapes.
  if(h!==35||cfg.tasks!==16||sh.getMaxRows()<46)throw Error('Bố cục khác ảnh đã xác nhận. Không sửa. Hãy xem wpV10Audit.');
  if(!(sh.getRange('B3').getValue() instanceof Date)||wpKey(sh.getRange('B3').getValue())!==wpActive())throw Error('B3 không khớp tuần đang mở.');
  const backup=wpV9Backup_('WP10_BEFORE_RECOVERY');
  // Never write corrupted on-screen content to history during repair.
  for(const c of WP.cols){
   for(let r=32;r<=h+1;r++){
    const cell=sh.getRange(r,c),v=cell.getValue();
    if((v===false||String(v).toUpperCase()==='FALSE')&&!wpCheckRule(cell.getDataValidation())){
     if(r===h)cell.setValue('NOTES, SỰ KIỆN');else cell.clearContent();
    }
   }
   const title=sh.getRange(h,c);if(title.getValue()===''&&!wpCheckRule(title.getDataValidation()))title.setValue('NOTES, SỰ KIỆN');
  }
  // Remove only old V8/V9 structural triggers. No new automatic insertion until verified.
  wpV9DropOldTriggers_();
  p.setProperty('WP_LAYOUT_V10',JSON.stringify(cfg));p.setProperty('WP_V10_ROWS',String(sh.getMaxRows()));
  p.setProperty('WP_V10_READY','1');p.deleteProperty('WP_V9_INSTALLED');p.deleteProperty('WP_V9_BLOCKED');
  for(const k of ['WP_V8_ROWS','WP_V8_HEADER','WP_V8_SIG'])p.deleteProperty(k);
  const result={status:'RECOVERED',layout:cfg,backup,historyChanged:false,nativeInsertEnabled:false};
  console.log(JSON.stringify(result));return result;
 }finally{lock.releaseLock();}
}
function wpV10CheckWeeks(){
 wpV9AssertReady_();const db=wpDB(),n=db.getLastRow()-1,issues=[],stats=[];
 if(n>0)db.getRange(2,1,n,3).getValues().forEach((row,i)=>{
  const key=String(row[0]);try{
   const x=JSON.parse(row[2]);if(!x||!Array.isArray(x.days)||x.days.length!==7)throw Error('days không đủ 7');
   const contaminated=x.days.some(d=>(d.tasks||[]).slice(16).some(v=>v!==''&&v!==null&&v!==false)||
    (d.noteDetails||[]).some(v=>String(v).toUpperCase()==='FALSE'));
   stats.push({week:key,tasks:x.days[0].tasks?.length||0,notes:x.days[0].noteDetails?.length||0,goals:x.goalTexts?.length||0,contaminated});
  }catch(e){issues.push({row:i+2,error:e.message});}
 });
 const out={status:'READ_ONLY',weeks:stats,issues};console.log(JSON.stringify(out,null,2));return out;
}
// Disable unsafe V9 insertion. It cannot safely migrate all historical weeks.
function wpV9Install(){throw Error('Đã vô hiệu hóa V9 chèn hàng: chưa đạt QC dữ liệu nhiều tuần.');}
function wpV9OnChange(e){console.error('V9 trigger obsolete; run wpV10Recover to remove it.');}

/** V11: repair calendar geometry on the CURRENT sheet without rewriting historical records.
 * Supports only two visually audited layouts: header 31 (12 tasks), header 35 (16 tasks).
 */
function wpV11Audit(){
 const sh=wpSheet(),h=wpV9Header_(sh),p=PropertiesService.getDocumentProperties(),cfg=wpV11Geometry_(sh,h),errors=[];
 if(cfg.tasks<12||cfg.tasks>18)errors.push('TASKS phải có 12–18 hàng checkbox liên tục');
 if(16+cfg.tasks>h)errors.push('TASKS chồng lên tiêu đề');
 if(cfg.goals<1)errors.push('Không tìm thấy checkbox MỤC TIÊU');
 if(cfg.notes<1)errors.push('Không đủ hàng ghi chú chi tiết');
 for(const c of WP.cols){if(!/NOTES|SỰ KIỆN/i.test(String(sh.getRange(h,c).getDisplayValue())))errors.push('Tiêu đề NOTES sai: '+sh.getRange(h,c).getA1Notation());}
 const active=p.getProperty(WP.prop),date=sh.getRange('B3').getValue();
 if(!(date instanceof Date)||!active||wpKey(date)!==active)errors.push('B3 khác tuần đang hoạt động');
 const out={status:errors.length?'BLOCKED':'READY_TO_FIX',header:h,layout:cfg,errors};console.log(JSON.stringify(out,null,2));return out;
}
function wpV11FixCalendar(){
 const lock=LockService.getDocumentLock();if(!lock.tryLock(15000))throw Error('File đang bận');
 try{
  const check=wpV11Audit();if(check.errors.length)throw Error('Chưa an toàn: '+check.errors.join('; '));
  const p=PropertiesService.getDocumentProperties(),sh=wpSheet();
  const backups=wpV9Backup_('WP12_BEFORE_CALENDAR');wpV9DropOldTriggers_();
  p.setProperty('WP_LAYOUT_V12',JSON.stringify(check.layout));
  p.setProperty('WP_V12_ROWS',String(sh.getMaxRows()));p.setProperty('WP_V12_HEADER',String(check.header));
  p.setProperty('WP_V12_READY','1');p.deleteProperty('WP_V11_READY');
  const result={status:'READY',layout:check.layout,backups,historyChanged:false};console.log(JSON.stringify(result));return result;
 }finally{lock.releaseLock();}
}

function wpV11Geometry_(sh,h){
 // Layout based on actual sheet capacity, never assumes 11 goals/9 notes.
 const max=sh.getMaxRows();let tasks=0;
 for(let r=16;r<h;r++){
  if(WP.cols.every(c=>wpCheckRule(sh.getRange(r,c).getDataValidation())))tasks++;
  else break;
 }
 let goals=0;for(let r=h+1;r<=max;r++){
  if(wpCheckRule(sh.getRange(r,2).getDataValidation()))goals++;else break;
 }
 // Notes: the first note is a short note, details start 3 rows below header.
 const noteHead=h+1,noteDetailStart=h+3;
 const notes=Math.max(0,Math.min(9,max-noteDetailStart+1));
 return {tasks,goals,noteHead,noteDetailStart,goalStart:h+1,notes};
}

function tasksGuard_(n){return n<12||n>18;}

/** V13 HOTFIX — READ ONLY. Never writes to sheet, DB or properties. */
function wpV13AuditSafe(){
 const sh=wpSheet(),p=PropertiesService.getDocumentProperties(),errors=[];
 const h=wpV9Header_(sh),cfg=wpLayout_(),max=sh.getMaxRows();
 const ready=p.getProperty('WP_V12_READY')==='1';
 const expectedHeader=p.getProperty('WP_V12_HEADER');
 if(!ready)errors.push('Chưa kích hoạt V12');
 if(expectedHeader!==String(h))errors.push('Tiêu đề thay đổi: '+expectedHeader+' -> '+h);
 if(!cfg||!Number.isInteger(cfg.tasks)||!Number.isInteger(cfg.goals)||!Number.isInteger(cfg.notes))errors.push('Layout không hợp lệ');
 else {
  if(cfg.goalStart!==h+1||cfg.noteHead!==h+1||cfg.noteDetailStart!==h+3)errors.push('Sai ranh giới NOTES/GOALS');
  if(cfg.tasks<1||16+cfg.tasks>h)errors.push('TASKS chồng lên tiêu đề');
  if(cfg.goals<1||cfg.goalStart+cfg.goals-1>max||cfg.notes<1||cfg.noteDetailStart+cfg.notes-1>max)errors.push('Thiếu hàng nội dung');
  for(const c of WP.cols){
   if(!/NOTES|SỰ KIỆN/i.test(String(sh.getRange(h,c).getDisplayValue())))errors.push('Sai tiêu đề '+sh.getRange(h,c).getA1Notation());
   for(let r=16;r<16+cfg.tasks;r++)if(!wpCheckRule(sh.getRange(r,c).getDataValidation()))errors.push('Thiếu checkbox '+sh.getRange(r,c).getA1Notation());
  }
  for(let r=cfg.goalStart;r<cfg.goalStart+cfg.goals;r++)if(!wpCheckRule(sh.getRange(r,2).getDataValidation()))errors.push('Thiếu checkbox B'+r);
 }
 const active=p.getProperty(WP.prop),date=sh.getRange('B3').getValue();
 if(!(date instanceof Date)||!active||wpKey(date)!==active)errors.push('B3 khác tuần đang hoạt động');
 const out={status:errors.length?'BLOCKED':'READY',active,header:h,expectedHeader,
  rows:max,oldRows:p.getProperty('WP_V12_ROWS'),layout:cfg,errors};
 console.log(JSON.stringify(out,null,2));return out;
}
/** Only repairs stale row-count metadata; never changes layout or history. */
function wpV13ActivateSafe(){
 const lock=LockService.getDocumentLock();if(!lock.tryLock(15000))throw Error('Đang bận');
 try{
  const audit=wpV13AuditSafe();
  if(audit.errors.length)throw Error('Không kích hoạt vì audit chưa đạt: '+audit.errors.join('; '));
  const p=PropertiesService.getDocumentProperties();
  // No changes to cells, weeks, JSON history, formatting, charts, or triggers.
  p.setProperty('WP_V12_ROWS',String(audit.rows));
  const result={status:'ACTIVATED',active:audit.active,header:audit.header,rows:audit.rows,historyChanged:false};
  console.log(JSON.stringify(result));return result;
 }finally{lock.releaseLock();}
}

/** V13.1 — ONLY repair the verified 38 -> 41 missing tail rows. */
function wpV131RepairMissingTail(){
 const lock=LockService.getDocumentLock();
 if(!lock.tryLock(15000))throw Error('File đang bận');
 try{
  const ss=SpreadsheetApp.getActive(),sh=wpSheet(),p=PropertiesService.getDocumentProperties();
  const cfg=wpLayout_(),h=wpV9Header_(sh),active=p.getProperty(WP.prop),date=sh.getRange('B3').getValue();
  if(sh.getMaxRows()!==38||h!==31||p.getProperty('WP_V12_HEADER')!=='31'||p.getProperty('WP_V12_ROWS')!=='41')throw Error('Bố cục không khớp tình huống 38/41; không sửa.');
  if(JSON.stringify(cfg)!==JSON.stringify({tasks:14,goals:10,noteHead:32,noteDetailStart:34,goalStart:32,notes:8}))throw Error('Cấu hình khác nhật ký; không sửa.');
  if(!(date instanceof Date)||!active||wpKey(date)!==active)throw Error('B3 và tuần đang hoạt động không khớp.');
  for(const c of WP.cols){
   if(!/NOTES|SỰ KIỆN/i.test(String(sh.getRange(h,c).getDisplayValue())))throw Error('Tiêu đề NOTES không hợp lệ '+sh.getRange(h,c).getA1Notation());
   for(let r=16;r<30;r++)if(!wpCheckRule(sh.getRange(r,c).getDataValidation()))throw Error('Thiếu checkbox TASK '+sh.getRange(r,c).getA1Notation());
  }
  for(let r=32;r<=38;r++)if(!wpCheckRule(sh.getRange(r,2).getDataValidation()))throw Error('Thiếu checkbox B'+r);
  const db=ss.getSheetByName(WP.db);if(!db)throw Error('Không thấy DB lịch sử; dừng.');
  const stamp=Utilities.formatDate(new Date(),WP.tz,'yyyyMMdd_HHmmss')+'_'+Utilities.getUuid().slice(0,5);
  const backupSheet=sh.copyTo(ss).setName('WP131_SCREEN_'+stamp).hideSheet();
  const backupDb=db.copyTo(ss).setName('WP131_DB_'+stamp).hideSheet();
  // Append only, never insert inside existing content.
  sh.insertRowsAfter(38,3);
  const maxCol=sh.getMaxColumns();
  sh.getRange(38,1,1,maxCol).copyFormatToRange(sh,1,maxCol,39,41);
  sh.getRange(39,1,3,maxCol).clearContent().clearDataValidations();
  for(let r=39;r<=41;r++){
   sh.getRange(r,2).insertCheckboxes();
   for(const c of WP.cols){const rg=sh.getRange(r,c,1,3);if(!rg.isPartOfMerge())rg.mergeAcross();}
  }
  SpreadsheetApp.flush();
  const result=wpV13AuditSafe();
  if(result.errors.length)throw Error('Đã thêm hàng nhưng QC chưa đạt: '+result.errors.join('; ')+'; xem bản sao '+backupSheet.getName());
  // Existing 41-row metadata remains valid; no DB or payload writes.
  const out={status:'REPAIRED',rows:sh.getMaxRows(),addedRows:3,backups:[backupSheet.getName(),backupDb.getName()],historyChanged:false,layoutChanged:false};
  console.log(JSON.stringify(out,null,2));return out;
 }finally{lock.releaseLock();}
}
