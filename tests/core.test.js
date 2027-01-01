'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),c=require('../src/core');
const read=n=>fs.readFileSync(path.join(__dirname,'..','fixtures',n),'utf8');
const base=()=>[c.parseCsv(read('registrations.csv'),c.REG_HEADER),c.parseCsv(read('submissions.csv'),c.SUB_HEADER),JSON.parse(read('decisions.json'))];
const state=()=>c.pipeline(...base());
const digest=v=>crypto.createHash('sha256').update(v).digest('hex');
const draft={group:'shortlisted',subject:'Review {{team_name}}',body:'Hi {{leader_name}}, ID: {{team_id}}'};
test('CSV handles BOM, CRLF, commas, embedded newline and escaped quotes',()=>{
  assert.deepEqual(c.parseCsv('\uFEFFa,b\r\n"id","x, ""quote""\nsecond"\r\n',['a','b']),[{a:'id',b:'x, "quote"\nsecond'}]);
});
test('CSV rejects blank exports, duplicate or absent headers and malformed records',()=>{
  for(const csv of ['a,b\n','a,a\nx,y','a,c\nx,y','a,b\nx','a,b\nx,"unterminated','a,b\nx,"t"junk'])assert.throws(()=>c.parseCsv(csv,['a','b']));
});
test('registrations group by Team ID while retaining each member',()=>{const s=state();assert.equal(s.metrics.registeredTeams,6);assert.equal(s.metrics.participants,13);assert.equal(s.metrics.complete,5);assert.equal(s.registrations.find(t=>t.team_id==='DEMO-004').registration_status,'Incomplete');});
test('rejects duplicate leaders and missing leaders',()=>{let [r]=base();assert.throws(()=>c.registrations([...r,{...r[0],member_name:'Another',email:'another@example.invalid'}]),/Duplicate leaders/);assert.throws(()=>c.registrations(r.filter(x=>x!==r[0])),/Missing leader/);});
test('rejects duplicate submissions and malformed IDs',()=>{let [,s]=base();assert.throws(()=>c.submissions([...s,s[0]]),/Duplicate submission/);assert.throws(()=>c.submissions([{...s[0],team_id:'__proto__'}]),/Team ID/);});
test('invalid contact means incomplete, not fabricated identity',()=>{let [r]=base();r[0].email='bad address';assert.equal(c.registrations(r)[0].registration_status,'Incomplete');});
test('joining on Team ID flags domain mismatch and prevents evaluation routing',()=>{const s=state();assert.deepEqual(s.submissions.find(t=>t.team_id==='DEMO-005').issues,['domain_mismatch']);assert.ok(!s.evaluation.some(t=>t.team_id==='DEMO-005'));assert.equal(s.pools.EdTech.length,1);});
test('resync preserves all manual decisions by ID despite crop or reorder',()=>{let [r,s,d]=base();let first=c.pipeline(r,s,d);let second=c.pipeline([...r].reverse(),s.filter(x=>x.team_id!=='DEMO-001').reverse(),first.decisions);assert.deepEqual(second.decisions['DEMO-001'],first.decisions['DEMO-001']);assert.deepEqual(second.decisions['DEMO-002'],first.decisions['DEMO-002']);});
test('finalists require payment and contain participant-level roster',()=>{const s=state();assert.equal(s.top50.length,2);assert.equal(s.finalists.length,1);assert.equal(s.finalistMembers.length,3);assert.ok(s.finalistMembers.every(x=>x.team_id==='DEMO-001'));});
test('waitlist promotion is explicit, withdrawn never becomes finalist',()=>{let [r,s,d]=base();let first=c.pipeline(r,s,d);let dec=c.applyDecision(first.decisions,'DEMO-003',{waitlist:'Promoted',payment:'Paid'});assert.equal(c.pipeline(r,s,dec).finalists.length,2);dec=c.applyDecision(dec,'DEMO-003',{waitlist:'Withdrawn'});assert.equal(c.pipeline(r,s,dec).finalists.length,1);});
test('unknown Team ID and invalid state transitions rejected',()=>{assert.throws(()=>c.applyDecision(state().decisions,'UNKNOWN',{payment:'Paid'}));assert.throws(()=>c.applyDecision(state().decisions,'DEMO-001',{payment:'Maybe'}));});
test('archive retains PDF and PPTX while deduplicating same team and kind',()=>{const s=state(),p=c.archivePlan(s.submissions);assert.equal(p.files.filter(x=>x.key.startsWith('DEMO-006')).length,2);assert.deepEqual(c.archivePlan([...s.submissions,...s.submissions]).files,p.files);const existing=Object.fromEntries(p.files.map(x=>[x.key,x]));assert.equal(c.archivePlan(s.submissions,existing).files.length,0);});
test('changed archive source is flagged for manual review',()=>{let teams=state().submissions,old=c.archivePlan(teams).files[0];let p=c.archivePlan([{...teams[0],pdf_url:'https://example.invalid/new.pdf'}],{[old.key]:old});assert.equal(p.conflicts.length,1);assert.equal(p.files.length,0);});
test('demo recipients excluded by default; explicit dry-run can show synthetic batch',()=>{let s=state();assert.equal(c.emailPlan(s,draft,{},digest).batch.length,0);assert.equal(c.emailPlan(s,draft,{},digest,{allowSynthetic:true}).batch.length,4);});
test('placeholders resolve and unknown markers fail',()=>{assert.equal(c.renderTemplate('Hi {{leader_name}}',{leader_name:'Demo'}),'Hi Demo');assert.throws(()=>c.renderTemplate('{{unrecognised}}',{}));assert.throws(()=>c.renderTemplate('{{x',{x:'y'}));});
test('HTML escapes untrusted participant/message content',()=>{assert.match(c.renderHtml('<img src=x onerror=alert(1)>'),/&lt;img/);assert.ok(!c.renderHtml('<script>').includes('<script>'));});
test('formula-like input is written literally',()=>{for(const val of ['=1+1','+99000','-1','@foo','\t=2'])assert.ok(c.sheetLiteral(val).startsWith("'"));assert.equal(c.sheetLiteral('ordinary'),'ordinary');});
function mailState(n=3){
  // Reserved local-only addresses; every test uses an in-memory transport.
  const r=Array.from({length:n},(_,i)=>({team_id:'MOCK-'+i,team_name:'Team '+i,institute:'Demo',domain:'EdTech',member_name:'Member '+i,email:'member'+i+'@mock.localdomain',phone:'+990000000000',is_leader:'yes',registration_status:'Complete'}));
  return c.pipeline(r,[],{});
}
const completeDraft={group:'complete',subject:'Hi {{team_name}}',body:'Registration confirmed for {{leader_name}}'};
function transport(state,draft,overrides={}){
  const ledger={},messages=[];
  return {state,draft,sender:'ops@mock.localdomain',expectedSender:'ops@mock.localdomain',enabled:true,quota:100,ledger,digest,saveRecord:(k,v)=>{ledger[k]=v},send:m=>messages.push(m),withLock:f=>f(),reviewDigest:c.emailPlan(state,draft,ledger,digest).reviewDigest,messages,...overrides};
}
test('reviewed batch caps at 40; quota and sender guard prevent any send',()=>{
  let s=mailState(45);let p=c.emailPlan(s,completeDraft,{},digest);assert.equal(p.batch.length,40);
  for(const override of [{quota:39},{sender:'other@mock.localdomain'},{enabled:false},{reviewDigest:'stale'}]){
    const a=transport(s,completeDraft,override);assert.throws(()=>c.sendReviewedBatch(a));assert.equal(a.messages.length,0);
  }
});
test('review digest changes if content or recipients change',()=>{let plan=c.emailPlan(mailState(),completeDraft,{},digest);assert.notEqual(c.emailPlan(mailState(2),completeDraft,{},digest).reviewDigest,plan.reviewDigest);assert.notEqual(c.emailPlan(mailState(),{...completeDraft,body:'Changed'}, {},digest).reviewDigest,plan.reviewDigest);});
test('reviewed batch sends once; repeated preview suppresses sent records',()=>{const a=transport(mailState(),completeDraft);assert.equal(c.sendReviewedBatch(a).sent,3);assert.equal(a.messages.length,3);assert.equal(c.emailPlan(a.state,a.draft,a.ledger,digest).batch.length,0);assert.throws(()=>c.sendReviewedBatch(a));});
test('uncertain send blocks automatic duplicate retry and stops batch',()=>{const a=transport(mailState(),completeDraft,{send:()=>{throw Error('ambiguous timeout')}});const r=c.sendReviewedBatch(a);assert.equal(r.stopped,true);assert.equal(r.sent,0);assert.equal(Object.values(a.ledger)[0].status,'Uncertain');assert.equal(c.emailPlan(a.state,a.draft,a.ledger,digest).batch.length,2);});
test('specific team and domain filtering',()=>{let p=c.emailPlan(state(),{...draft,domain:'Agritech',team_ids:['DEMO-002']},{},digest,{allowSynthetic:true});assert.equal(p.batch.length,1);assert.equal(p.batch[0].team_id,'DEMO-002');});
test('timeline accepts adjacency, rejects overlap in same column',()=>{const ev=JSON.parse(read('timeline.json'));let p=c.updateTimeline(ev,{action:'add',event:{id:'EV-X',title:'Adjacent',from:19,to:20,columns:['Main Event']}},96);assert.equal(p.length,ev.length+1);assert.throws(()=>c.updateTimeline(ev,{action:'add',event:{id:'EV-X',title:'Collision',from:15,to:16,columns:['Main Event']}},96),/conflict/);});
test('timeline resolves overnight slot, move, remove and stale event',()=>{const ev=JSON.parse(read('timeline.json')),src=ev.find(e=>e.id==='EV-06');let p=c.updateTimeline(ev,{action:'reschedule',id:src.id,expected:c.eventFingerprint(src),event:{...src,from:49,to:52}},96);assert.equal(p.find(e=>e.id===src.id).to,52);assert.throws(()=>c.updateTimeline(p,{action:'remove',id:src.id,expected:c.eventFingerprint(src)},96),/changed/);p=c.updateTimeline(p,{action:'remove',id:src.id,expected:c.eventFingerprint(p.find(e=>e.id===src.id))},96);assert.equal(p.length,ev.length-1);assert.equal(ev.find(e=>e.id===src.id).from,47);});
test('multi-column collision prevents editing existing schedule',()=>{const ev=JSON.parse(read('timeline.json'));const x=ev.find(e=>e.id==='EV-01');assert.throws(()=>c.updateTimeline(ev,{action:'reschedule',id:x.id,expected:c.eventFingerprint(x),event:{...x,from:23,to:24,columns:['Judging Rounds','Team']}},96),/conflict/);assert.equal(x.from,14);});
test('organizer metrics count dual roles, distinct colleges and room capacity',()=>{const m=c.organizerMetrics(JSON.parse(read('organizer.json')));assert.equal(m.members,4);assert.equal(m.roles.Digital,1);assert.equal(m.roles['Social Media'],1);assert.equal(m.digital.remaining,1);assert.equal(m.onlineJudges,2);assert.equal(m.onlineMentors,1);assert.equal(m.collegeVisits,3);assert.equal(m.uniqueColleges,2);assert.equal(m.rooms,2);assert.equal(m.capacity,50);});
