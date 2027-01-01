/** @OnlyCurrentDoc
 * LOOP Ops — deliberately sandbox-only adapter.
 * The public version never sends mail or downloads external files.
 */
const SANDBOX_NAME = 'LOOP Ops Sandbox';
const STAGES = ['REGISTRATIONS','SUBMISSIONS','EVALUATION','TOP 50','WAITLIST','FINALISTS','FINALIST MEMBERS','ANALYTICS','ARCHIVE PLAN'];
const DECISION_COLS = ['team_id','shortlist','evaluation','waitlist','payment','withdrawn'];
const ORGANIZER_TABS = {
  'ORGANISING TEAM':['name','department','year','roles'],
  'DIGITAL':['task','status'],
  'SOCIAL MEDIA':['task','status'],
  'JUDGES & MENTORS':['name','role','stage'],
  'PR TRACKER':['college','date'],
  'ROOMS':['room','type','capacity']
};

function sandbox_(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss||ss.getName()!==SANDBOX_NAME)throw new Error('Use a NEW spreadsheet named "'+SANDBOX_NAME+'". Live workbooks are not supported.');
  const p=PropertiesService.getDocumentProperties();
  if(p.getProperty('BOOTSTRAPPED')!==ss.getId())throw new Error('Run Initialize sandbox first.');
  return ss;
}
function onOpen(){
  SpreadsheetApp.getUi().createMenu('LOOP Ops')
    .addItem('Initialize sandbox','initializeSandbox')
    .addItem('Upload CSV snapshot','showCsvUpload')
    .addItem('Refresh pipeline views','refreshPipeline')
    .addItem('Preview synthetic email','previewDemoEmail')
    .addItem('Refresh organizer dashboard','refreshOrganizer')
    .addToUi();
}
function initializeSandbox(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(ss.getName()!==SANDBOX_NAME)throw new Error('Create a NEW spreadsheet named "'+SANDBOX_NAME+'".');
  const p=PropertiesService.getDocumentProperties();
  if(p.getProperty('BOOTSTRAPPED')===ss.getId())return;
  if(ss.getSheets().some(s=>s.getLastRow()>0))throw new Error('Initialization requires an empty workbook.');
  for(const name of [...STAGES,'DECISIONS',...Object.keys(ORGANIZER_TABS),'ORGANIZER DASHBOARD','TIMELINE'])if(!ss.getSheetByName(name))ss.insertSheet(name);
  writeRows_(ss.getSheetByName('DECISIONS'),DECISION_COLS,[]);
  for(const [name,headers] of Object.entries(ORGANIZER_TABS))writeRows_(ss.getSheetByName(name),headers,[]);
  p.setProperty('BOOTSTRAPPED',ss.getId());
  setupTimeline_(ss.getSheetByName('TIMELINE'));
  refreshOrganizer();
  ss.toast('Sandbox ready. Import synthetic fixtures only.','LOOP Ops',5);
}
function styleHeader_(sheet,n){
  if(!n)return;
  sheet.setFrozenRows(1);sheet.setHiddenGridlines(true);
  sheet.getRange(1,1,1,n).setFontFamily('Verdana').setFontWeight('bold').setFontSize(11)
    .setBackground('#edf2f5').setFontColor('#223742').setVerticalAlignment('middle').setBorder(true,true,true,true,true,true,'#bdc7cc',SpreadsheetApp.BorderStyle.SOLID);
  sheet.setRowHeight(1,34);sheet.autoResizeColumns(1,n);
}
function writeRows_(sheet,headers,rows){
  const count=headers.length, needed=rows.length+1;
  if(sheet.getMaxRows()<needed)sheet.insertRowsAfter(sheet.getMaxRows(),needed-sheet.getMaxRows());
  if(sheet.getMaxColumns()<count)sheet.insertColumnsAfter(sheet.getMaxColumns(),count-sheet.getMaxColumns());
  if(sheet.getLastRow()>0)sheet.getDataRange().clearContent();
  const matrix=[headers,...rows.map(r=>headers.map(h=>LoopOps.sheetLiteral(r[h]??'')))];
  sheet.getRange(1,1,matrix.length,count).setNumberFormat('@').setValues(matrix).setFontFamily('Lato').setFontSize(11).setWrap(true);
  styleHeader_(sheet,count);
}
function readRows_(sheet){
  if(!sheet||sheet.getLastRow()<2)return [];
  const values=sheet.getDataRange().getDisplayValues(),headers=values.shift();
  return values.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||''])));
}
function prop_(){return PropertiesService.getDocumentProperties();}
function latest_(ss,kind){
  const name=prop_().getProperty('SNAPSHOT_'+kind);
  return name?readRows_(ss.getSheetByName(name)):[];
}
function existingDecisions_(ss){
  return Object.fromEntries(readRows_(ss.getSheetByName('DECISIONS')).map(r=>[r.team_id,{
    shortlist:r.shortlist||'Pending',evaluation:r.evaluation||'Pending',waitlist:r.waitlist||'Waitlist',payment:r.payment||'Pending',withdrawn:r.withdrawn==='true'
  }]));
}
function showCsvUpload(){
  sandbox_();
  const html=HtmlService.createHtmlOutput('<!doctype html><html><head><base target="_top"><style>body{font:14px Arial;padding:16px;color:#223742}label{display:block;margin:10px 0}button{padding:10px 16px;background:#dbead5;border:1px solid #77916e;border-radius:8px;font-weight:bold}#result{white-space:pre-wrap}</style></head><body><h2>Upload synthetic CSV</h2><p>Validate first; keep previous snapshot if validation fails.</p><label>Export type <select id="type"><option value="REG">Registration</option><option value="SUB">Submission</option></select></label><label>CSV <input id="file" type="file" accept=".csv"></label><button id="upload">Import snapshot</button><p id="result"></p><script>document.getElementById("upload").onclick=async()=>{const f=document.getElementById("file").files[0],out=document.getElementById("result");if(!f){out.textContent="Select a CSV";return}document.getElementById("upload").disabled=true;out.textContent="Validating...";google.script.run.withSuccessHandler(x=>{out.textContent=x;document.getElementById("upload").disabled=false}).withFailureHandler(e=>{out.textContent=e.message;document.getElementById("upload").disabled=false}).importSnapshot(document.getElementById("type").value,await f.text());};</script></body></html>').setWidth(440).setHeight(330);
  SpreadsheetApp.getUi().showModalDialog(html,'LOOP Ops / Intake');
}
function importSnapshot(kind,csv){
  const ss=sandbox_();
  if(!['REG','SUB'].includes(kind))throw new Error('Invalid export type');
  const headers=kind==='REG'?LoopOps.REG_HEADER:LoopOps.SUB_HEADER;
  const parsed=LoopOps.parseCsv(csv,headers);
  const lock=LockService.getDocumentLock();lock.waitLock(5000);
  try{
    const reg=kind==='REG'?parsed:latest_(ss,'REG');
    const sub=kind==='SUB'?parsed:latest_(ss,'SUB');
    // Validate the entire candidate pipeline before touching snapshot storage.
    LoopOps.pipeline(reg,sub,existingDecisions_(ss));
    const name='_SNAP_'+kind+'_'+Utilities.getUuid().slice(0,12);
    const snapshot=ss.insertSheet(name);
    writeRows_(snapshot,headers,parsed);snapshot.hideSheet();
    prop_().setProperty('SNAPSHOT_'+kind,name);
    renderPipeline_(ss);
    return 'Accepted '+parsed.length+' rows. Previous snapshot retained. No emails sent.';
  }finally{lock.releaseLock();}
}
function state_(ss){return LoopOps.pipeline(latest_(ss,'REG'),latest_(ss,'SUB'),existingDecisions_(ss));}
function refreshPipeline(){
  const ss=sandbox_(),lock=LockService.getDocumentLock();lock.waitLock(5000);
  try{renderPipeline_(ss);}finally{lock.releaseLock();}
}
function renderPipeline_(ss){
  const s=state_(ss),summary=t=>({team_id:t.team_id,team_name:t.team_name,domain:t.domain,submission_status:t.submission_status,issues:t.issues.join(', '),shortlist:t.decision.shortlist,evaluation:t.decision.evaluation,waitlist:t.decision.waitlist,payment:t.decision.payment});
  const regHeaders=['team_id','team_name','institute','domain','registration_status','members'];
  writeRows_(ss.getSheetByName('REGISTRATIONS'),regHeaders,s.registrations.map(t=>({...t,members:t.members.length})));
  const stageHeaders=['team_id','team_name','domain','submission_status','issues','shortlist','evaluation','waitlist','payment'];
  for(const [name,rows] of [['SUBMISSIONS',s.submissions],['EVALUATION',s.evaluation],['TOP 50',s.top50],['WAITLIST',s.waitlist],['FINALISTS',s.finalists]])writeRows_(ss.getSheetByName(name),stageHeaders,rows.map(summary));
  writeRows_(ss.getSheetByName('FINALIST MEMBERS'),['team_id','team_name','domain','member_name','email','phone'],s.finalistMembers);
  writeRows_(ss.getSheetByName('ANALYTICS'),['metric','count'],Object.entries(s.metrics).map(([metric,count])=>({metric,count})));
  writeRows_(ss.getSheetByName('DECISIONS'),DECISION_COLS,Object.entries(s.decisions).map(([team_id,d])=>({team_id,...d})));
  const decisions=ss.getSheetByName('DECISIONS');
  if(Object.keys(s.decisions).length){
    const size=Object.keys(s.decisions).length;
    for(const [col,opts] of [[2,['Yes','No','Pending']],[3,['Pending','Selected','Not Selected','Waitlist']],[4,['Waitlist','Promoted','Withdrawn']],[5,['Pending','Paid']],[6,['true','false']]])decisions.getRange(2,col,size,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(opts,true).setAllowInvalid(false).build());
  }
  writeRows_(ss.getSheetByName('ARCHIVE PLAN'),['key','domain','filename','url'],LoopOps.archivePlan(s.submissions).files);
}
function digest_(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(b=>(b&255).toString(16).padStart(2,'0')).join('');}
function previewDemoEmail(){
  const ss=sandbox_(),s=state_(ss);
  const p=LoopOps.emailPlan(s,{group:'complete',subject:'Registration confirmed: {{team_name}}',body:'Hi {{leader_name}},\nYour team {{team_id}} is registered.'},{},digest_,{allowSynthetic:true});
  const example=p.batch[0];
  const html=HtmlService.createHtmlOutput('<body style="font:14px Helvetica,Arial;padding:18px"><h2>Dry-run preview</h2><p>No emails will be sent. Batch: '+p.batch.length+'</p>'+(example?'<b>'+String(example.subject).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))+'</b>'+example.html:'<p>No eligible team leaders.</p>')+'</body>').setWidth(480).setHeight(310);
  SpreadsheetApp.getUi().showModalDialog(html,'LOOP Ops / Preview');
}
function refreshOrganizer(){
  const ss=sandbox_(),rows=name=>readRows_(ss.getSheetByName(name));
  const m=LoopOps.organizerMetrics({roster:rows('ORGANISING TEAM').map(x=>({...x,roles:x.roles.split(',').map(v=>v.trim()).filter(Boolean)})),digital:rows('DIGITAL'),social:rows('SOCIAL MEDIA'),judges:rows('JUDGES & MENTORS'),visits:rows('PR TRACKER'),rooms:rows('ROOMS')});
  const asRows=Object.entries(m).map(([metric,count])=>({metric,count:typeof count==='object'?JSON.stringify(count):count}));
  writeRows_(ss.getSheetByName('ORGANIZER DASHBOARD'),['metric','value'],asRows);
}
const SLOTS=96, FIRST_ROW=5;
function slotLabel_(n){
  const mins=(n%48)*30;return 'Day '+(Math.floor(n/48)+1)+' · '+String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');
}
function setupTimeline_(sh){
  sh.getRange('A1:F1').setValues([['Event / Activity','From','To','Column','Action','Apply']]).setFontWeight('bold').setFontFamily('Verdana').setBackground('#edf2f5');
  sh.getRange('B2:C2').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Array.from({length:SLOTS+1},(_,n)=>slotLabel_(n)),true).setAllowInvalid(false).build());
  sh.getRange('D2').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(LoopOps.SCHEDULE_COLUMNS,true).setAllowInvalid(false).build());
  sh.getRange('E2').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Add','Reschedule','Remove'],true).setAllowInvalid(false).build()).setValue('Add');
  sh.getRange('F2').insertCheckboxes();
  sh.getRange('A4:I4').setValues([['Time',...LoopOps.SCHEDULE_COLUMNS]]).setFontFamily('Verdana').setFontWeight('bold').setBackground('#edf2f5');
  sh.getRange(FIRST_ROW,1,SLOTS,1).setValues(Array.from({length:SLOTS},(_,i)=>[slotLabel_(i)])).setFontFamily('Lato');
  sh.setFrozenRows(4);sh.setHiddenGridlines(true);sh.setColumnWidths(2,8,175);sh.setColumnWidth(1,160);
  prop_().setProperty('EVENTS','[]');renderTimeline_(sh,[]);
}
function events_(){return JSON.parse(prop_().getProperty('EVENTS')||'[]');}
function renderTimeline_(sh,events){
  const grid=sh.getRange(FIRST_ROW,2,SLOTS,8);
  grid.breakApart().clearContent().setBackground('#ffffff').setFontFamily('Lato').setWrap(true).setVerticalAlignment('middle').setHorizontalAlignment('center').setBorder(true,true,true,true,true,true,'#cbd5db',SpreadsheetApp.BorderStyle.SOLID);
  const colors=['#dde8f6','#fff2cc','#e3edde','#e5edf6','#e4f0ed','#e9edf4','#f6dfdc','#e7eddb'];
  for(const e of events){for(const c of e.columns){const j=LoopOps.SCHEDULE_COLUMNS.indexOf(c);const r=sh.getRange(FIRST_ROW+e.from,2+j,e.to-e.from,1);if(e.to-e.from>1)r.merge();r.setValue(LoopOps.sheetLiteral(e.title)).setBackground(colors[j]).setFontWeight('bold');}}
}
function onSelectionChange(e){
  if(!e||!e.range||e.range.getSheet().getName()!=='TIMELINE')return;
  try{sandbox_();}catch(_){return;}
  const sh=e.range.getSheet(),mode=sh.getRange('E2').getDisplayValue(),slot=e.range.getRow()-FIRST_ROW,column=LoopOps.SCHEDULE_COLUMNS[e.range.getColumn()-2];
  if(!['Reschedule','Remove'].includes(mode)||slot<0||!column)return;
  const event=events_().find(x=>x.from<=slot&&x.to>slot&&x.columns.includes(column));
  if(!event){prop_().deleteProperty('SELECTED');sh.getRange('A2:D2').clearContent();return;}
  prop_().setProperty('SELECTED',LoopOps.eventFingerprint(event));
  sh.getRange('A2:D2').setValues([[LoopOps.sheetLiteral(event.title),slotLabel_(event.from),slotLabel_(event.to),event.columns[0]]]);
  sh.getRange('A3').setValue('Selected: '+event.title);
}
function onEdit(e){
  if(!e||!e.range)return;
  try{sandbox_();}catch(_){return;}
  const sh=e.range.getSheet();
  if(sh.getName()!=='TIMELINE')return;
  if(e.range.getA1Notation()==='E2'&&String(e.value)==='Add'){prop_().deleteProperty('SELECTED');sh.getRange('A2:D2').clearContent();return;}
  if(e.range.getA1Notation()!=='F2'||String(e.value)!=='TRUE')return;
  const lock=LockService.getDocumentLock();if(!lock.tryLock(2000)){sh.getRange('F2').setValue(false);return;}
  try{
    const [title,from,to,col,action]=sh.getRange('A2:E2').getDisplayValues()[0],events=events_(),expected=prop_().getProperty('SELECTED');
    const src=expected?events.find(x=>LoopOps.eventFingerprint(x)===expected):null;
    const slot=x=>Array.from({length:SLOTS+1},(_,i)=>slotLabel_(i)).indexOf(x);
    const op={action:action.toLowerCase(),id:src?.id,expected,event:{id:src?.id||Utilities.getUuid(),title,from:slot(from),to:slot(to),columns:src&&src.columns.includes(col)?src.columns:[col]}};
    const revised=LoopOps.updateTimeline(events,op,SLOTS);
    try{renderTimeline_(sh,revised);prop_().setProperty('EVENTS',JSON.stringify(revised));}catch(err){renderTimeline_(sh,events);throw err;}
    prop_().deleteProperty('SELECTED');sh.getRange('A2:D2').clearContent();sh.getRange('E2').setValue('Add');sh.getRange('A3').setValue('Applied successfully.');
  }catch(err){sh.getRange('A3').setValue('Not completed: '+String(err.message||err));}
  finally{sh.getRange('F2').setValue(false);lock.releaseLock();}
}
