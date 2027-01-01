/* LOOP Ops — portable workflow engine. No network or Google services here. */
'use strict';

const LoopOps = (() => {
  const DOMAINS = ['EdTech', 'FinTech', 'Healthcare', 'Agritech'];
  const SCHEDULE_COLUMNS = ['Main Event', 'Food', 'Activity/Event 1', 'Activity/Event 2', 'Activity/Event 3', 'Mentoring Sessions', 'Judging Rounds', 'Team'];
  const REG_HEADER = ['team_id','team_name','institute','domain','member_name','email','phone','is_leader','registration_status'];
  const SUB_HEADER = ['team_id','team_name','domain','submission_status','submission_title','pdf_url','pptx_url'];
  const trim = value => String(value ?? '').trim();
  const norm = value => trim(value).toLowerCase();
  const domain = value => DOMAINS.find(d => norm(d) === norm(value)) || '';
  const bool = val => /^(true|yes|1)$/i.test(trim(val));
  const validEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trim(email));
  const validPhone = phone => /^\+?[\d ()-]+$/.test(trim(phone)) && trim(phone).replace(/\D/g,'').length >= 10 && trim(phone).replace(/\D/g,'').length <= 15;
  const safeUrl = value => /^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/i.test(trim(value)) ? trim(value) : '';
  const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
  const keyOf = row => { const id=trim(row.team_id); requireThat(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id),'Missing or invalid Team ID'); return id; };
  const lowerEmail = email => norm(email);
  const isExampleEmail = email => /(?:@[^@]*\.(?:invalid|test|example)|@(?:[^@.]+\.)*example\.(?:com|org|net)|@localhost)$/i.test(email);

  // Strict CSV state machine: supports commas, escaped quotes and line breaks in quoted fields.
  function parseCsv(text, required) {
    const input = String(text).replace(/^\uFEFF/, '');
    const rows = []; let row = [], field = '', quoted = false, closed = false;
    const emit = () => { row.push(field); field=''; closed=false; };
    const finish = () => { emit(); if (row.some(v => v !== '')) rows.push(row); row=[]; };
    for (let i=0; i<input.length; i++) {
      const ch=input[i];
      if (quoted) {
        if (ch === '"' && input[i+1] === '"') { field+='"'; i++; }
        else if (ch === '"') { quoted=false; closed=true; }
        else field+=ch;
        continue;
      }
      if (ch === ',' ) { emit(); continue; }
      if (ch === '\r' || ch === '\n') { if(ch==='\r' && input[i+1]==='\n') i++; finish(); continue; }
      requireThat(!closed, 'Unexpected character after quoted CSV field');
      if(ch === '"') { requireThat(field==='','Unexpected quote in CSV field'); quoted=true; }
      else field+=ch;
    }
    requireThat(!quoted,'Unterminated quoted CSV field');
    if(field!=='' || row.length || closed) finish();
    requireThat(rows.length>1,'A nonempty full CSV export is required');
    const header=rows.shift().map(h => norm(h).replace(/\s+/g,'_'));
    requireThat(header.every(Boolean),'Blank header');
    requireThat(new Set(header).size===header.length,'Duplicate header');
    required.forEach(h=>requireThat(header.includes(h),'Missing header: '+h));
    return rows.map((r,i)=>{
      requireThat(r.length===header.length,'Unexpected CSV width on data row '+(i+1));
      return Object.fromEntries(header.map((h,j)=>[h,trim(r[j])]));
    });
  }

  function registrations(rows) {
    const teams=new Map(), memberPairs=new Set(), leaders=new Map();
    for(const row of rows) {
      const id=keyOf(row); requireThat(id,'Missing Team ID');
      const email=lowerEmail(row.email), member=trim(row.member_name), key=id+'\0'+(email||member);
      requireThat(!memberPairs.has(key),'Duplicate member in Team ID '+id);
      memberPairs.add(key);
      if(!teams.has(id))teams.set(id,{team_id:id,members:[],leader:null});
      const team=teams.get(id), item={name:member,email,phone:trim(row.phone),status:norm(row.registration_status),team_name:trim(row.team_name),institute:trim(row.institute),domain:domain(row.domain)};
      team.members.push(item);
      if(bool(row.is_leader)) {
        requireThat(!team.leader,'Duplicate leaders for Team ID '+id);
        if(validEmail(email)){
          requireThat(!leaders.has(email),'Leader email assigned to multiple teams');
          leaders.set(email,id);
        }
        team.leader=item;
      }
    }
    return [...teams.values()].map(t=>{
      requireThat(t.leader,'Missing leader for Team ID '+t.team_id);
      const l=t.leader, complete=Boolean(l.name&&l.team_name&&l.institute&&l.domain&&validEmail(l.email)&&validPhone(l.phone)&&t.members.every(m=>m.name&&m.status==='complete'));
      return {...t,team_name:l.team_name,institute:l.institute,domain:l.domain,registration_status:complete?'Complete':'Incomplete'};
    });
  }

  function submissions(rows) {
    const seen=new Set();
    return rows.map(row=>{
      const id=keyOf(row); requireThat(id,'Submission missing Team ID');
      requireThat(!seen.has(id),'Duplicate submission Team ID '+id);seen.add(id);
      const st=norm(row.submission_status).replace(/\s+/g,' ');
      requireThat(['submitted','draft','not submitted'].includes(st),'Unknown submission status for '+id);
      return {team_id:id,team_name:trim(row.team_name),domain:domain(row.domain),submission_status:st,submission_title:trim(row.submission_title),pdf_url:safeUrl(row.pdf_url),pptx_url:safeUrl(row.pptx_url)};
    });
  }

  function emptyDecision(){return {shortlist:'Pending',evaluation:'Pending',waitlist:'Waitlist',payment:'Pending',withdrawn:false};}
  function normalizeDecision(d) {
    const x={...emptyDecision(),...d};
    requireThat(['Yes','No','Pending'].includes(x.shortlist),'Invalid shortlist state');
    requireThat(['Pending','Selected','Not Selected','Waitlist'].includes(x.evaluation),'Invalid evaluation state');
    requireThat(['Waitlist','Promoted','Withdrawn'].includes(x.waitlist),'Invalid waitlist state');
    requireThat(['Pending','Paid'].includes(x.payment),'Invalid payment state');
    return {shortlist:x.shortlist,evaluation:x.evaluation,waitlist:x.waitlist,payment:x.payment,withdrawn:x.withdrawn===true};
  }

  // Decision records are independent of imported snapshots and never silently deleted.
  function pipeline(regRows,subRows,previous={}) {
    const regs=registrations(regRows), subs=submissions(subRows), regById=new Map(regs.map(x=>[x.team_id,x]));
    const decisions=Object.fromEntries(Object.entries(previous).map(([id,d])=>[id,normalizeDecision(d)]));
    const joined=subs.map(s=>{
      const t=regById.get(s.team_id), issues=[];
      if(!t)issues.push('registration_missing');
      else if(t.registration_status!=='Complete')issues.push('registration_incomplete');
      if(!s.domain)issues.push('submission_domain_missing');
      if(t&&t.domain&&s.domain&&t.domain!==s.domain)issues.push('domain_mismatch');
      if(t&&t.team_name&&s.team_name&&norm(t.team_name)!==norm(s.team_name))issues.push('team_name_mismatch');
      if(s.submission_status==='submitted'&&!s.pdf_url&&!s.pptx_url)issues.push('submission_file_missing');
      if(!Object.prototype.hasOwnProperty.call(decisions,s.team_id))decisions[s.team_id]=emptyDecision();
      return {...s,registration:t||null,issues,decision:decisions[s.team_id]};
    });
    const eligible=t=>t.submission_status==='submitted'&&t.issues.length===0&&!t.decision.withdrawn&&t.decision.waitlist!=='Withdrawn';
    const evaluation=joined.filter(t=>eligible(t)&&t.decision.shortlist==='Yes');
    const top50=evaluation.filter(t=>t.decision.evaluation==='Selected'||(t.decision.evaluation==='Waitlist'&&t.decision.waitlist==='Promoted'));
    const waitlist=evaluation.filter(t=>t.decision.evaluation==='Waitlist'&&t.decision.waitlist==='Waitlist');
    const finalists=top50.filter(t=>t.decision.payment==='Paid');
    const finalistMembers=finalists.flatMap(t=>t.registration.members.map(m=>({team_id:t.team_id,team_name:t.team_name,domain:t.domain,member_name:m.name,email:m.email,phone:m.phone})));
    const pools=Object.fromEntries(DOMAINS.map(d=>[d,evaluation.filter(t=>t.domain===d)]));
    return {registrations:regs,submissions:joined,decisions,evaluation,pools,top50,waitlist,finalists,finalistMembers,
      metrics:{registeredTeams:regs.length,participants:regs.reduce((sum,t)=>sum+t.members.length,0),complete:regs.filter(t=>t.registration_status==='Complete').length,incomplete:regs.filter(t=>t.registration_status==='Incomplete').length,submitted:subs.filter(t=>t.submission_status==='submitted').length,shortlisted:evaluation.length,selected:top50.length,waitlisted:waitlist.length,paid:finalists.length,paymentPending:top50.length-finalists.length,finalistMembers:finalistMembers.length,flagged:joined.filter(t=>t.issues.length).length}};
  }

  // Stage decisions are applied by immutable Team ID, not by a sorted row index.
  function applyDecision(decisions,id,patch) {
    requireThat(trim(id),'Missing Team ID');requireThat(Object.prototype.hasOwnProperty.call(decisions,id),'Unknown Team ID');
    const allowed=Object.keys(emptyDecision());Object.keys(patch).forEach(k=>requireThat(allowed.includes(k),'Unknown decision field '+k));
    return {...decisions,[id]:normalizeDecision({...decisions[id],...patch})};
  }

  function archivePlan(teams,existing={}) {
    const files=[],conflicts=[],seen=new Map();
    for(const t of teams)for(const [field,extension] of [['pdf_url','pdf'],['pptx_url','pptx']]){
      const url=safeUrl(t[field]);if(!url||!t.domain)continue;
      const key=t.team_id+':'+extension, prior=existing[key]||seen.get(key);
      if(prior){if(prior.url!==url)conflicts.push({key,reason:'source_changed_review_required'});continue;}
      const stem=(t.team_id+' - '+t.team_name).replace(/[^a-z0-9 _.-]/gi,'_').slice(0,100);
      const record={key,domain:t.domain,url,filename:stem+'.'+extension};files.push(record);seen.set(key,record);
    }
    return {files,conflicts};
  }

  const htmlEscape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function renderTemplate(template, data){
    const result=String(template??'').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi,(_,k)=>{
      requireThat(Object.prototype.hasOwnProperty.call(data,k),'Unknown placeholder: '+k);return String(data[k]??'');
    });
    requireThat(!/\{\{|\}\}/.test(result),'Unresolved template placeholder');return result;
  }
  function renderHtml(body){return '<div style="font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#223742">'+htmlEscape(body).replace(/\r?\n/g,'<br>')+'</div>'; }
  const mailGroups=['complete','incomplete','submitted','pending','shortlisted','selected','paid','payment_pending'];

  function emailPlan(state,draft,ledger,digest,options={}){
    requireThat(mailGroups.includes(draft.group),'Invalid recipient group');
    requireThat(trim(draft.subject)&&trim(draft.body),'Subject and message required');
    requireThat(!/[\r\n]/.test(draft.subject),'Subject must be one line');
    requireThat(!draft.domain||DOMAINS.includes(draft.domain),'Invalid domain');
    const candidates=['complete','incomplete'].includes(draft.group)
      ? state.registrations.filter(t=>norm(t.registration_status)===draft.group)
      : draft.group==='submitted'?state.submissions.filter(t=>t.submission_status==='submitted')
      : draft.group==='pending'?state.submissions.filter(t=>t.submission_status!=='submitted')
      : draft.group==='shortlisted'?state.evaluation
      : draft.group==='selected'?state.top50
      : draft.group==='paid'?state.finalists
      : state.top50.filter(t=>t.decision.payment!=='Paid');
    const ids=draft.team_ids?.length?new Set(draft.team_ids):null;
    const messages=[],seen=new Set(),excluded={invalid:0,dummy:0,duplicate:0,already_attempted:0};
    for(const t of candidates){
      if(draft.domain&&t.domain!==draft.domain||ids&&!ids.has(t.team_id))continue;
      const r=t.registration||t, email=lowerEmail(r.leader?.email);
      if(!validEmail(email)){excluded.invalid++;continue;}
      if(isExampleEmail(email)&&!options.allowSynthetic){excluded.dummy++;continue;}
      if(seen.has(email)){excluded.duplicate++;continue;}seen.add(email);
      const ctx={leader_name:r.leader?.name||'',team_name:t.team_name||r.team_name||'',team_id:t.team_id,domain:t.domain||r.domain||''};
      const subject=renderTemplate(draft.subject,ctx),body=renderTemplate(draft.body,ctx);
      requireThat(!/[\r\n]/.test(subject),'Rendered subject must be one line');
      const key=digest(JSON.stringify([email,subject,body]));
      if(ledger[key]){excluded.already_attempted++;continue;}
      messages.push({key,team_id:t.team_id,email,subject,body,html:renderHtml(body)});
    }
    const batch=messages.slice(0,Math.min(40,Math.max(1,options.batchSize||40)));
    return {batch,pending:messages.length,excluded,reviewDigest:digest(JSON.stringify({draft,batch:batch.map(x=>[x.email,x.subject,x.body])}))};
  }

  // Caller provides a durable ledger and a lock. Pending is persisted before the send.
  // An ambiguous exception is never retried automatically.
  function sendReviewedBatch({state,draft,reviewDigest,sender,expectedSender,enabled,quota,ledger,digest,saveRecord,send,withLock}){
    requireThat(enabled===true,'Live sending disabled');
    requireThat(validEmail(expectedSender)&&norm(sender)===norm(expectedSender),'Unauthorised sender');
    return withLock(()=>{
      const plan=emailPlan(state,draft,ledger,digest);
      requireThat(plan.reviewDigest===reviewDigest,'Draft or recipients changed; preview again');
      requireThat(plan.batch.length>0,'No unsent recipients');
      requireThat(quota>=plan.batch.length,'Insufficient daily quota');
      let sent=0;
      for(const msg of plan.batch){
        saveRecord(msg.key,{status:'Pending'});ledger[msg.key]={status:'Pending'};
        try{send(msg);saveRecord(msg.key,{status:'Sent'});ledger[msg.key]={status:'Sent'};sent++;}
        catch(err){try{saveRecord(msg.key,{status:'Uncertain'});ledger[msg.key]={status:'Uncertain'};}finally{return {sent,stopped:true,reason:'Review uncertain delivery manually'};}}
      }
      return {sent,stopped:false};
    });
  }

  // Slots use integer half-hour indices so overnight intervals are unambiguous.
  function validateEvent(e,slotCount){
    requireThat(trim(e.id)&&trim(e.title),'Event ID and title required');
    requireThat(Number.isInteger(e.from)&&Number.isInteger(e.to)&&e.from>=0&&e.to<=slotCount&&e.from<e.to,'Invalid time range');
    requireThat(Array.isArray(e.columns)&&e.columns.length&&e.columns.every(c=>SCHEDULE_COLUMNS.includes(c))&&new Set(e.columns).size===e.columns.length,'Invalid event column');
    return {...e,title:trim(e.title),columns:[...e.columns]};
  }
  const overlaps=(a,b)=>a.from<b.to&&b.from<a.to&&a.columns.some(c=>b.columns.includes(c));
  const eventFingerprint=e=>JSON.stringify([e.id,e.title,e.from,e.to,e.columns]);
  function updateTimeline(events,op,slotCount){
    const current=events.map(e=>validateEvent(e,slotCount)), ids=new Set(current.map(e=>e.id));
    requireThat(ids.size===current.length,'Duplicate event ID');
    requireThat(['add','reschedule','remove'].includes(op.action),'Invalid action');
    let source=null;
    if(op.action!=='add'){
      source=current.find(e=>e.id===op.id);
      requireThat(source&&eventFingerprint(source)===op.expected,'Event changed; select again');
    }
    if(op.action==='remove')return current.filter(e=>e.id!==source.id);
    const dest=validateEvent({...op.event,id:source?.id||op.event.id},slotCount);
    requireThat(source||!ids.has(dest.id),'Duplicate event ID');
    requireThat(!current.some(e=>e.id!==source?.id&&overlaps(e,dest)),'Time/column conflict');
    return source?current.map(e=>e.id===source.id?dest:e):[...current,dest];
  }
  function organizerMetrics({roster=[],digital=[],social=[],judges=[],visits=[],rooms=[]}){
    const members=roster.filter(r=>trim(r.name)), roles={},depts={};
    members.forEach(r=>{if(r.department)depts[r.department]=(depts[r.department]||0)+1;for(const role of r.roles||[])roles[role]=(roles[role]||0)+1;});
    const task=(rows,status)=>{const active=rows.filter(r=>trim(r.task));return {total:active.length,remaining:active.filter(r=>r.status!==status).length};};
    const stageCount=(stage,role)=>judges.filter(p=>trim(p.name)&&(p.stage===stage||p.stage==='Both')&&(p.role===role||p.role==='Judge & Mentor')).length;
    const dated=visits.filter(v=>trim(v.college)&&trim(v.date)), distinctRoom=new Map();
    for(const r of rooms){if(trim(r.room)){let cap=Number(r.capacity);if(!Number.isFinite(cap)||cap<0)cap=0;distinctRoom.set(trim(r.room),Math.max(distinctRoom.get(trim(r.room))||0,cap));}}
    return {members:new Set(members.map(r=>r.id||norm(r.name))).size,roles,depts,digital:task(digital,'Completed'),social:task(social,'Posted'),onlineJudges:stageCount('Online Evaluation','Judge'),onlineMentors:stageCount('Online Evaluation','Mentor'),dayJudges:stageCount('Hackathon Day','Judge'),dayMentors:stageCount('Hackathon Day','Mentor'),collegeVisits:dated.length,uniqueColleges:new Set(dated.map(v=>norm(v.college))).size,rooms:distinctRoom.size,capacity:[...distinctRoom.values()].reduce((a,b)=>a+b,0)};
  }
  // Treat arbitrary input as text, preventing spreadsheet formula injection.
  function sheetLiteral(value){const text=String(value??'');return /^[=+\-@\t\r]/.test(text)?"'"+text:text;}
  return {DOMAINS,SCHEDULE_COLUMNS,REG_HEADER,SUB_HEADER,parseCsv,registrations,submissions,pipeline,applyDecision,archivePlan,renderTemplate,renderHtml,emailPlan,sendReviewedBatch,updateTimeline,eventFingerprint,organizerMetrics,sheetLiteral};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=LoopOps;
