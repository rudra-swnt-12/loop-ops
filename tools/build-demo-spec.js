'use strict';
// Build a reusable Google Sheets batchUpdate specification. No live ID, credentials or API calls.
const fs=require('node:fs'),path=require('node:path'),c=require('../src/core');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'fixtures',n),'utf8');
const reg=c.parseCsv(read('registrations.csv'),c.REG_HEADER),sub=c.parseCsv(read('submissions.csv'),c.SUB_HEADER);
const decisions=JSON.parse(read('decisions.json')),org=JSON.parse(read('organizer.json')),timeline=JSON.parse(read('timeline.json'));
const titles=['START HERE','LIVE ANALYTICS','RAW REGISTRATIONS','RAW SUBMISSIONS','DECISIONS','REGISTRATION','SUBMISSIONS','EVALUATION','TOP 50','WAITLIST','FINALISTS','FINALIST MEMBERS','EMAIL PREVIEW','ARCHIVE PLAN','ORGANIZER','TIMELINE INPUT','TIMELINE'];
const ids=Object.fromEntries(titles.map((t,i)=>[t,91000+i]));
const FR=5,LR=64, rgb=h=>({red:parseInt(h.slice(1,3),16)/255,green:parseInt(h.slice(3,5),16)/255,blue:parseInt(h.slice(5,7),16)/255});
const palette={ink:rgb('#223742'),border:rgb('#bdc7cc'),white:rgb('#ffffff'),navy:rgb('#dde8f6'),green:rgb('#e2eeda'),amber:rgb('#fff2cc'),red:rgb('#f6dddd'),gray:rgb('#edf2f5'),muted:rgb('#667784')};
const create=titles.map((title,index)=>({addSheet:{properties:{sheetId:ids[title],title,index,gridProperties:{rowCount:title==='TIMELINE'?110:70,columnCount:title==='ORGANIZER'?21:title==='SUBMISSIONS'?17:title==='LIVE ANALYTICS'?16:Math.max(10,title==='REGISTRATION'?9:12),frozenRowCount:4,hideGridlines:true}}}}));
const write=[];
const range=(t,r0,r1,c0,c1)=>({sheetId:ids[t],startRowIndex:r0,endRowIndex:r1,startColumnIndex:c0,endColumnIndex:c1});
const cell=v=>typeof v==='number'?{userEnteredValue:{numberValue:v}}:v&&typeof v==='object'&&v.formula?{userEnteredValue:{formulaValue:v.formula}}:{userEnteredValue:{stringValue:String(v??'')}};
const f=formula=>({formula});
function values(t,r,c,rows){write.push({updateCells:{start:{sheetId:ids[t],rowIndex:r,columnIndex:c},rows:rows.map(row=>({values:row.map(cell)})),fields:'userEnteredValue'}})}
function format(t,r0,r1,c0,c1,fmt){write.push({repeatCell:{range:range(t,r0,r1,c0,c1),cell:{userEnteredFormat:fmt},fields:'userEnteredFormat'}})}
function merge(t,r0,r1,c0,c1){write.push({mergeCells:{range:range(t,r0,r1,c0,c1),mergeType:'MERGE_ALL'}})}
function width(t,c,w){write.push({updateDimensionProperties:{range:{sheetId:ids[t],dimension:'COLUMNS',startIndex:c,endIndex:c+1},properties:{pixelSize:w},fields:'pixelSize'}})}
function height(t,r0,r1,h){write.push({updateDimensionProperties:{range:{sheetId:ids[t],dimension:'ROWS',startIndex:r0,endIndex:r1},properties:{pixelSize:h},fields:'pixelSize'}})}
const thin={style:'SOLID',color:palette.border},dark={style:'SOLID_MEDIUM',color:palette.ink};
function borders(t,a,b,c,d,edge=thin){write.push({updateBorders:{range:range(t,a,b,c,d),top:edge,bottom:edge,left:edge,right:edge,innerHorizontal:thin,innerVertical:thin}})}
const body={backgroundColor:palette.white,textFormat:{fontFamily:'Lato',fontSize:11,foregroundColor:palette.ink},verticalAlignment:'MIDDLE',wrapStrategy:'WRAP',padding:{top:3,bottom:3,left:7,right:7}};
const head={...body,textFormat:{fontFamily:'Verdana',fontSize:10,bold:true,foregroundColor:palette.ink},backgroundColor:palette.gray,horizontalAlignment:'CENTER'};
function base(t,headers,widths,subtitle,bodyRows=60){
  const n=headers.length;format(t,0,Math.min(t==='TIMELINE'?110:70,bodyRows+4),0,n,body);
  merge(t,1,2,0,n);merge(t,2,3,0,n);
  format(t,1,2,0,n,{...body,backgroundColor:palette.white,textFormat:{fontFamily:'Verdana',fontSize:20,bold:true,foregroundColor:palette.ink}});
  format(t,2,3,0,n,{...body,backgroundColor:palette.gray,textFormat:{fontFamily:'Lato',fontSize:11,foregroundColor:palette.muted}});
  values(t,1,0,[['LOOP OPS / '+t], [subtitle],headers]);
  format(t,3,4,0,n,head);borders(t,3,4,0,n,dark);borders(t,4,bodyRows+4,0,n);
  height(t,1,2,50);height(t,2,3,28);height(t,3,4,42);height(t,4,bodyRows+4,34);
  widths.forEach((w,i)=>width(t,i,w));
}
function validation(t,c,opts,r0=4,r1=64){write.push({setDataValidation:{range:range(t,r0,r1,c,c+1),rule:{condition:{type:'ONE_OF_LIST',values:opts.map(userEnteredValue=>({userEnteredValue}))},strict:true,showCustomUi:true,customUiMode:'ARROW'}}})}
function colorEq(t,c,labels,r0=4,r1=64){for(const [val,col] of Object.entries(labels))write.push({addConditionalFormatRule:{index:0,rule:{ranges:[range(t,r0,r1,c,c+1)],booleanRule:{condition:{type:'TEXT_EQ',values:[{userEnteredValue:val}]},format:{backgroundColor:palette[col],textFormat:{bold:true,foregroundColor:palette.ink}}}}}})}
const Q=t=>"'"+t+"'";
const ref=(t,col)=>Q(t)+'!'+col+FR+':'+col+LR;
const pos=t=>Q(t)+'!A'+FR+':'+LR;
const status={Complete:'green',Incomplete:'amber',Submitted:'green',Draft:'amber','Not Submitted':'gray',Yes:'green',No:'red',Pending:'amber',Selected:'green','Not Selected':'red',Waitlist:'amber',Promoted:'green',Withdrawn:'red',Paid:'green',Eligible:'green',Review:'red',OK:'green',CONFLICT:'red',INVALID:'red'};
const domainColors={EdTech:'navy',FinTech:'amber',Healthcare:'red',Agritech:'green'};

// START HERE — no script privileges and no real records.
base('START HERE',['Step','What to try'],[135,820],'Interactive formula demo • fully synthetic records • no email sending or external downloads',12);
values('START HERE',4,0,[
 ['01 · Review','Open LIVE ANALYTICS. Baseline: 6 registered teams, 5 complete, 5 submitted, 4 shortlisted, 2 selected, 1 paid finalist team.'],
 ['02 · Source','RAW REGISTRATIONS and RAW SUBMISSIONS contain editable, synthetic CSV-shaped tables. TEAM ID is the stable join key.'],
 ['03 · Review','SUBMISSIONS flags a domain mismatch and incomplete registration. Evaluation queues only include eligible, shortlisted teams.'],
 ['04 · Decide','In DECISIONS, change DEMO-002 Payment from Pending to Paid. Verify LIVE ANALYTICS and FINALISTS, then change it back.'],
 ['05 · Waitlist','Change DEMO-003 Waitlist from Waitlist to Promoted, with Evaluation = Waitlist. TOP 50 updates. Mark Paid only to try the finalist gate. Restore the original decisions afterwards.'],
 ['06 · Preview','Choose Group and Domain in EMAIL PREVIEW to view synthetic recipients and personalized messages. No message is ever sent.'],
 ['07 · Archive','ARCHIVE PLAN lists planned PDF/PPTX names and reference URLs. Links intentionally use an invalid example domain; no file is fetched.'],
 ['08 · Organize','ORGANIZER contains toy people/tasks/judges/visits/rooms. Update status or add a synthetic entry; organizer metrics update.'],
 ['09 · Schedule','Change start/end slots or column in TIMELINE INPUT. TIMELINE shows half-hour blocks and the input table reports collisions.'],
 ['10 · Scope','This workbook uses Google Sheets formulas and native dropdowns for a no-authorization demo. The repository includes the separate Apps Script sandbox adapter. It is not connected to the real LOOP files.'],
 ['11 · Reset','Restore fixture values or make a fresh copy using the generated demo specification. Use only synthetic data.']
]);height('START HERE',4,15,58);

// Raw inputs and immutable decision keys.
base('RAW REGISTRATIONS',c.REG_HEADER,[125,180,185,115,160,225,165,105,155],'Synthetic member-level import • 1 row per participant • prepared input rows',60);
values('RAW REGISTRATIONS',4,0,reg.map(r=>c.REG_HEADER.map(h=>r[h])));
validation('RAW REGISTRATIONS',3,c.DOMAINS);validation('RAW REGISTRATIONS',7,['yes','no']);validation('RAW REGISTRATIONS',8,['Complete','Incomplete']);colorEq('RAW REGISTRATIONS',3,domainColors);colorEq('RAW REGISTRATIONS',8,status);
base('RAW SUBMISSIONS',c.SUB_HEADER,[125,180,120,155,270,255,255],'Synthetic team-level export • a missing or mismatched field is not fabricated',60);
values('RAW SUBMISSIONS',4,0,sub.map(r=>c.SUB_HEADER.map(h=>r[h])));
validation('RAW SUBMISSIONS',2,c.DOMAINS);validation('RAW SUBMISSIONS',3,['Submitted','Draft','Not Submitted']);colorEq('RAW SUBMISSIONS',2,domainColors);colorEq('RAW SUBMISSIONS',3,status);
base('DECISIONS',['Team ID','Shortlist','Evaluation','Waitlist','Payment','Withdrawn'],[145,145,160,150,145,135],'Editable manual decisions • change status, not identity • preserved across reorder',60);
const distinct=[...new Set(reg.map(r=>r.team_id))];
values('DECISIONS',4,0,distinct.map(id=>{const d={shortlist:'Pending',evaluation:'Pending',waitlist:'Waitlist',payment:'Pending',withdrawn:false,...decisions[id]};return[id,d.shortlist,d.evaluation,d.waitlist,d.payment,String(d.withdrawn)]}));
[[1,['Yes','No','Pending']],[2,['Pending','Selected','Not Selected','Waitlist']],[3,['Waitlist','Promoted','Withdrawn']],[4,['Pending','Paid']],[5,['false','true']]].forEach(([col,opts])=>{validation('DECISIONS',col,opts);colorEq('DECISIONS',col,status)});

// Unique registrations and completeness checks
const rid=ref('RAW REGISTRATIONS','A'),lead=ref('RAW REGISTRATIONS','H'),rstat=ref('RAW REGISTRATIONS','I'),rmember=ref('RAW REGISTRATIONS','E');
base('REGISTRATION',['Team ID','Team Name','Institute','Domain','Team Leader','Email','Contact','Members','Status'],[125,185,175,115,150,225,165,95,145],'Derived team view • grouped by stable Team ID • no invented identities',60);
values('REGISTRATION',4,0,[[f('=IFERROR(SORT(UNIQUE(FILTER('+rid+','+rid+'<>""))),"")')]]);
const leaderValue=(col,r)=>'IF(A'+r+'="","",IFERROR(INDEX(FILTER('+ref('RAW REGISTRATIONS',col)+','+rid+'=A'+r+',LOWER('+lead+')="yes"),1),""))';
let regForm=[];
for(let r=FR;r<=LR;r++){
 const statusFormula='=IF(A'+r+'="","",IF(AND(COUNTIFS('+rid+',A'+r+','+lead+',"yes")=1,B'+r+'<>"",C'+r+'<>"",OR(D'+r+'="EdTech",D'+r+'="FinTech",D'+r+'="Healthcare",D'+r+'="Agritech"),E'+r+'<>"",REGEXMATCH(F'+r+',"^[^ @]+@[^ @]+\\.[^ @]+$"),REGEXMATCH(REGEXREPLACE(TO_TEXT(G'+r+'),"[^0-9]",""),"^[0-9]{10,15}$"),COUNTIFS('+rid+',A'+r+','+rstat+',"<>"&"Complete")=0,COUNTIFS('+rid+',A'+r+','+rmember+',"")=0),"Complete","Incomplete"))';
 regForm.push([...['B','C','D','E','F','G'].map(col=>f('='+leaderValue(col,r))),f('=IF(A'+r+'="","",COUNTIF('+rid+',A'+r+'))'),f(statusFormula)]);
}
values('REGISTRATION',4,1,regForm);colorEq('REGISTRATION',3,domainColors);colorEq('REGISTRATION',8,status);

// Submissions reconciliation and decision gates. Data rows stay linked to raw rows.
base('SUBMISSIONS',['Team ID','Team Name','Domain','Submission Status','Title','PDF URL','PPTX URL','Registration','Leader','Email','Data Checks','Shortlist','Evaluation','Waitlist','Payment','Withdrawn','Eligibility'],[125,185,115,150,220,235,235,145,165,225,275,120,140,125,115,110,125],'Team ID join • QC flags prevent shortlist routing when data conflicts',60);
const rr=Q('REGISTRATION')+'!$A$5:$I$64',dr=Q('DECISIONS')+'!$A$5:$F$64';
const look=(row,table,col,def='')=>'IFERROR(VLOOKUP(A'+row+','+table+','+col+',FALSE),"'+def+'")';
let subForm=[];for(let r=FR;r<=LR;r++){
 const rawCols=['A','B','C','D','E','F','G'].map(col=>f('=IF('+Q('RAW SUBMISSIONS')+'!A'+r+'="","",'+Q('RAW SUBMISSIONS')+'!'+col+r+')'));
 const stat=look(r,rr,9),rl=look(r,rr,5),em=look(r,rr,6),regdomain=look(r,rr,4),regname=look(r,rr,2);
 const issues='=IF(A'+r+'="","",TEXTJOIN(", ",TRUE,IF(H'+r+'="","Registration missing",IF(H'+r+'<>"Complete","Registration incomplete","")),IF(AND(H'+r+'<>"",LOWER('+regdomain+')<>LOWER(C'+r+')),"Domain mismatch",""),IF(AND(H'+r+'<>"",LOWER('+regname+')<>LOWER(B'+r+')),"Team name mismatch",""),IF(NOT(OR(C'+r+'="EdTech",C'+r+'="FinTech",C'+r+'="Healthcare",C'+r+'="Agritech")),"Domain missing",""),IF(AND(D'+r+'="Submitted",F'+r+'="",G'+r+'=""),"File missing",""),IF(COUNTIF('+ref('RAW SUBMISSIONS','A')+',A'+r+')>1,"Duplicate Team ID","")))';
 const elig='=IF(A'+r+'="","",IF(AND(D'+r+'="Submitted",K'+r+'="",LOWER(TO_TEXT(P'+r+'))<>"true",N'+r+'<>"Withdrawn"),"Eligible","Review"))';
 subForm.push([...rawCols,f('=IF(A'+r+'="","",'+stat+')'),f('=IF(A'+r+'="","",'+rl+')'),f('=IF(A'+r+'="","",'+em+')'),f(issues),...[[2,'Pending'],[3,'Pending'],[4,'Waitlist'],[5,'Pending'],[6,'false']].map(([col,def])=>f('=IF(A'+r+'="","",'+look(r,dr,col,def)+')')),f(elig)]);
}
values('SUBMISSIONS',4,0,subForm);colorEq('SUBMISSIONS',2,domainColors);[3,7,11,12,13,14,16].forEach(c=>colorEq('SUBMISSIONS',c,status));
write.push({addConditionalFormatRule:{index:0,rule:{ranges:[range('SUBMISSIONS',4,64,10,11)],booleanRule:{condition:{type:'NOT_BLANK'},format:{backgroundColor:palette.red}}}}});

const stageCols=['A','B','C','D','E','F','G','K','M','N','O'];
const stageHeads=['Team ID','Team Name','Domain','Submission Status','Title','PDF URL','PPTX URL','Data Checks','Evaluation','Waitlist','Payment'];
const eligible='('+ref('SUBMISSIONS','Q')+'="Eligible")',short='('+ref('SUBMISSIONS','L')+'="Yes")';
const selected='(('+ref('SUBMISSIONS','M')+'="Selected")+(('+ref('SUBMISSIONS','M')+'="Waitlist")*('+ref('SUBMISSIONS','N')+'="Promoted"))>0)';
const waiting='(('+ref('SUBMISSIONS','M')+'="Waitlist")*('+ref('SUBMISSIONS','N')+'="Waitlist"))';
const paid='('+ref('SUBMISSIONS','O')+'="Paid")';
const stageRows='{'+stageCols.map(col=>ref('SUBMISSIONS',col)).join(',')+'}';
for(const [t,cond,subtitle] of [['EVALUATION',eligible+'*'+short,'One queue, domain-tagged • eligible + shortlist Yes'],['TOP 50',eligible+'*'+short+'*'+selected,'Selected or explicitly promoted • payment still separate'],['WAITLIST',eligible+'*'+short+'*'+waiting,'No automatic promotion'],['FINALISTS',eligible+'*'+short+'*'+selected+'*'+paid,'Payment-confirmed only • withdrawn excluded']]){
 base(t,stageHeads,[125,185,115,150,240,235,235,220,145,125,115],subtitle,60);
 values(t,4,0,[[f('=IFERROR(FILTER('+stageRows+','+cond+'),"")')]]);colorEq(t,2,domainColors);[3,8,9,10].forEach(c=>colorEq(t,c,status));
}
base('FINALIST MEMBERS',['Team ID','Team Name','Domain','Member Name','Email','Contact','Leader'],[125,185,115,175,225,165,95],'Participant-level details exclusively from the registration export; payment-confirmed teams only.',60);
values('FINALIST MEMBERS',4,0,[[f('=IFERROR(FILTER({'+['A','B','D','E','F','G','H'].map(col=>ref('RAW REGISTRATIONS',col)).join(',')+'},'+rid+'<>"",ARRAYFORMULA(COUNTIF('+ref('FINALISTS','A')+','+rid+')>0)),"")')]]);

// Dry-run communication preview: filter live roster views; no sends.
base('EMAIL PREVIEW',['Team ID','Team Name','Domain','Leader','Recipient','Subject','Message'],[125,185,115,165,225,270,440],'Preview-only formula demo • example.invalid addresses • no email API',60);
// Row 3 title is merged in base() — unmerge before writing selector controls.
write.push({unmergeCells:{range:range('EMAIL PREVIEW',2,3,0,7)}});
values('EMAIL PREVIEW',2,0,[['Group','Shortlisted','','Domain','All','DRY RUN ONLY','']]);validation('EMAIL PREVIEW',1,['Complete','Incomplete','Shortlisted','Selected','Finalists'],2,3);validation('EMAIL PREVIEW',4,['All',...c.DOMAINS],2,3);
const ra=ref('REGISTRATION','A'),group='IF($B$3="Complete",'+ref('REGISTRATION','I')+'="Complete",IF($B$3="Incomplete",'+ref('REGISTRATION','I')+'="Incomplete",IF($B$3="Shortlisted",ARRAYFORMULA(COUNTIF('+ref('EVALUATION','A')+','+ra+')>0),IF($B$3="Selected",ARRAYFORMULA(COUNTIF('+ref('TOP 50','A')+','+ra+')>0),ARRAYFORMULA(COUNTIF('+ref('FINALISTS','A')+','+ra+')>0)))))';
values('EMAIL PREVIEW',4,0,[[f('=IFERROR(FILTER({'+['A','B','D','E','F'].map(col=>ref('REGISTRATION',col)).join(',')+'},'+ra+'<>"",'+group+',IF($E$3="All",'+ra+'<>"",'+ref('REGISTRATION','D')+'=$E$3)),"")')]]);
values('EMAIL PREVIEW',4,5,Array.from({length:60},(_,i)=>{let r=i+5;return[f('=IF(A'+r+'="","","LOOP Ops: "&$B$3&" • "&B'+r+')'),f('=IF(A'+r+'="","","Hi "&D'+r+'&", team "&A'+r+'&" ("&B'+r+'&") is in the "&LOWER($B$3)&" group. [Synthetic preview; not sent]")')]}));

// Archive plan distinguishes file format per Team ID.
base('ARCHIVE PLAN',['Team ID / format','Domain','Planned Filename','Source URL'],[160,125,265,420],'Plan only • unique Team ID and format • URLs are intentionally non-routable .invalid examples',60);
const archivePart=(col,ext)=>'{ARRAYFORMULA('+ref('SUBMISSIONS','A')+'&":'+ext+'"),'+ref('SUBMISSIONS','C')+',ARRAYFORMULA('+ref('SUBMISSIONS','A')+'&" - "&'+ref('SUBMISSIONS','B')+'&".'+ext+'"),'+ref('SUBMISSIONS',col)+'}';
values('ARCHIVE PLAN',4,0,[[f('=IFERROR(QUERY({'+archivePart('F','pdf').slice(1,-1)+';'+archivePart('G','pptx').slice(1,-1)+'},"select Col1,Col2,Col3,Col4 where Col4 is not null and Col4 <> \'\' ",0),"")')]]);

// Organizer tracker: separate compact tables in one synthetic demo tab.
const ot='ORGANIZER',headers=['Name','Department','Roles','','Design task','Status','','Social content','Status','','Reviewer','Role','Stage','','College','Visit date','','Room','Type','Capacity',''];
base(ot,headers,[160,115,185,26,220,120,26,220,125,26,160,145,165,26,185,125,26,100,145,105,26],'Editable synthetic people and work trackers • dashboard uses unique members, dated visits and deduplicated room capacity',24);
for(const [col,rows] of [[0,org.roster.map(x=>[x.name,x.department,x.roles.join(', ')])],[4,org.digital.map(x=>[x.task,x.status])],[7,org.social.map(x=>[x.task,x.status])],[10,org.judges.map(x=>[x.name,x.role,x.stage])],[14,org.visits.map(x=>[x.college,x.date])],[17,org.rooms.map(x=>[x.room,x.type,x.capacity])]])values(ot,4,col,rows);
validation(ot,1,['Comps','IT','EXTC','IS','MECH'],4,28);validation(ot,5,['Pending','Completed'],4,28);validation(ot,8,['Pending','Posted'],4,28);validation(ot,11,['Judge','Mentor','Judge & Mentor'],4,28);validation(ot,12,['Online Evaluation','Hackathon Day','Both'],4,28);validation(ot,18,['Main Room','Reserve Room','Food','Team'],4,28);
colorEq(ot,5,{Pending:'amber',Completed:'green'},4,28);colorEq(ot,8,{Pending:'amber',Posted:'green'},4,28);

// Timeline: each assignment maps one event to a column; collision indicators and live grid formula.
base('TIMELINE INPUT',['Assignment ID','Event','From slot','To slot','Column','From','To','Check'],[145,220,115,115,180,160,160,125],'Slots 0–95; end is exclusive, 96 = end of Day 2 • move or add synthetic events to test collisions.',60);
const assignments=timeline.flatMap(e=>e.columns.map((col,i)=>[e.id+'-'+(i+1),e.title,e.from,e.to,col]));
values('TIMELINE INPUT',4,0,assignments);validation('TIMELINE INPUT',4,c.SCHEDULE_COLUMNS);
for(const col of [2,3])write.push({setDataValidation:{range:range('TIMELINE INPUT',4,64,col,col+1),rule:{condition:{type:'NUMBER_BETWEEN',values:[{userEnteredValue:'0'},{userEnteredValue:'96'}]},strict:true,showCustomUi:true}}});
const slotLabel=cell=>'IF('+cell+'="","","Day "&(QUOTIENT('+cell+',48)+1)&" · "&TEXT(MOD('+cell+',48)/48,"hh:mm"))';
values('TIMELINE INPUT',4,5,Array.from({length:60},(_,i)=>{const r=i+FR;return[f('=IF(A'+r+'="","",'+slotLabel('C'+r)+')'),f('=IF(A'+r+'="","",'+slotLabel('D'+r)+')'),f('=IF(A'+r+'="","",IF(OR(B'+r+'="",E'+r+'="",NOT(ISNUMBER(C'+r+')),NOT(ISNUMBER(D'+r+')),C'+r+'<0,D'+r+'>96,C'+r+'>=D'+r+'),"INVALID",IF(COUNTIFS($E$5:$E$64,E'+r+',$C$5:$C$64,"<"&D'+r+',$D$5:$D$64,">"&C'+r+',$A$5:$A$64,"<>")>1,"CONFLICT","OK")))')]}));
colorEq('TIMELINE INPUT',7,status);
base('TIMELINE',['Time',...c.SCHEDULE_COLUMNS],[155,185,160,185,185,185,185,180,155],'Live half-hour grid • edits in TIMELINE INPUT flow here • duplicate titles may overlap only in different columns.',96);
const tinput=Q('TIMELINE INPUT')+'!';
values('TIMELINE',4,0,Array.from({length:96},(_,n)=>{
 const m=(n%48)*30,label='Day '+(Math.floor(n/48)+1)+' · '+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 return[label,...c.SCHEDULE_COLUMNS.map((cat,j)=>f('=IFERROR(TEXTJOIN(" / ",TRUE,FILTER('+tinput+'$B$5:$B$64,'+tinput+'$E$5:$E$64='+String.fromCharCode(66+j)+'$4,'+tinput+'$A$5:$A$64<>"",'+tinput+'$C$5:$C$64<='+n+','+tinput+'$D$5:$D$64>'+n+')),"")'))];
}));
const tColors=['navy','amber','green','gray','green','gray','red','green'];
tColors.forEach((col,i)=>write.push({addConditionalFormatRule:{index:0,rule:{ranges:[range('TIMELINE',4,100,i+1,i+2)],booleanRule:{condition:{type:'NOT_BLANK'},format:{backgroundColor:palette[col],textFormat:{bold:true,foregroundColor:palette.ink}}}}}}));

// Dashboard cards: formulas count real referenced rows, not hard-coded numbers.
const dt='LIVE ANALYTICS';
format(dt,0,27,0,16,body);merge(dt,1,2,0,16);merge(dt,2,3,0,16);
format(dt,1,2,0,16,{...body,textFormat:{fontFamily:'Verdana',fontSize:22,bold:true,foregroundColor:palette.ink}});format(dt,2,3,0,16,{...body,backgroundColor:palette.gray,textFormat:{fontFamily:'Lato',fontSize:11,foregroundColor:palette.muted}});
values(dt,1,0,[['LOOP OPS / LIVE ANALYTICS'],['SYNTHETIC DEMO • edit decisions to see live formulas recalculate. No real data, emails or file downloads.']]);height(dt,1,2,56);height(dt,2,3,30);for(let i=0;i<16;i++)width(dt,i,67);
function section(r,title){merge(dt,r,r+1,0,16);format(dt,r,r+1,0,16,head);values(dt,r,0,[[title]]);borders(dt,r,r+1,0,16,dark);height(dt,r,r+1,30)}
function card(r,c,w,label,formula,note,color){for(let k=0;k<4;k++)merge(dt,r+k,r+k+1,c,c+w);format(dt,r,r+4,c,c+w,{...body,backgroundColor:palette[color],horizontalAlignment:'CENTER'});format(dt,r,r+1,c,c+w,{...body,backgroundColor:palette[color],horizontalAlignment:'CENTER',textFormat:{fontFamily:'Verdana',fontSize:10,bold:true,foregroundColor:palette.ink}});format(dt,r+1,r+2,c,c+w,{...body,backgroundColor:palette[color],horizontalAlignment:'CENTER',textFormat:{fontFamily:'Lato',fontSize:30,bold:true,foregroundColor:palette.ink}});values(dt,r,c,[[label],[f(formula)],[note],['']]);borders(dt,r,r+4,c,c+w);height(dt,r,r+1,30);height(dt,r+1,r+2,62);height(dt,r+2,r+3,28);height(dt,r+3,r+4,10)}
const count=t=>'COUNTIF('+ref(t,'A')+',"?*")';
section(4,'01   REGISTRATION & SUBMISSIONS');
[['REGISTERED TEAMS','='+count('REGISTRATION'),'Unique Team IDs','navy'],['COMPLETE','=COUNTIF('+ref('REGISTRATION','I')+',"Complete")','Validated teams','green'],['INCOMPLETE','=COUNTIF('+ref('REGISTRATION','I')+',"Incomplete")','Needs follow-up','amber'],['SUBMITTED','=COUNTIF('+ref('SUBMISSIONS','D')+',"Submitted")','Presentation entries','gray']].forEach((a,i)=>card(5,i*4,4,...a));
section(10,'02   EVALUATION & FINALISTS');
[['SHORTLISTED','='+count('EVALUATION'),'Domain queues','navy'],['SELECTED','='+count('TOP 50'),'Explicit decisions','green'],['WAITLIST','='+count('WAITLIST'),'Promotion required','amber'],['PAID FINALISTS','='+count('FINALISTS'),'Payment confirmed','green']].forEach((a,i)=>card(11,i*4,4,...a));
section(16,'03   ORGANIZER & DATA QUALITY');
[['UNIQUE MEMBERS','=IFERROR(COUNTUNIQUE(FILTER(ORGANIZER!A5:A28,ORGANIZER!A5:A28<>"")),0)','Roster','navy'],['PENDING DESIGNS','=COUNTIFS(ORGANIZER!E5:E28,"?*",ORGANIZER!F5:F28,"<>Completed")','Digital work','amber'],['PENDING POSTS','=COUNTIFS(ORGANIZER!H5:H28,"?*",ORGANIZER!I5:I28,"<>Posted")','Social content','red'],['QC FLAGS','=COUNTIF('+ref('SUBMISSIONS','K')+',"?*")','Review required','red']].forEach((a,i)=>card(17,i*4,4,...a));
section(22,'04   PARTICIPANTS & EVALUATION');
[['REGISTRANTS','='+count('RAW REGISTRATIONS'),'Participant rows','gray'],['FINALIST MEMBERS','='+count('FINALIST MEMBERS'),'From registration','green'],['COLLEGES VISITED','=IFERROR(COUNTUNIQUE(FILTER(ORGANIZER!O5:O28,ORGANIZER!O5:O28<>"",ORGANIZER!P5:P28<>"")),0)','Unique dated visits','navy'],['TOTAL CAPACITY','=IFERROR(SUM(MAP(UNIQUE(FILTER(ORGANIZER!R5:R28,ORGANIZER!R5:R28<>"")),LAMBDA(r,MAXIFS(ORGANIZER!T5:T28,ORGANIZER!R5:R28,r)))),0)','Count each room once','green']].forEach((a,i)=>card(23,i*4,4,...a));
console.log(JSON.stringify({create,write}));
