'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),c=require('../src/core');
const root=path.join(__dirname,'..','fixtures'),read=n=>fs.readFileSync(path.join(root,n),'utf8');
const digest=v=>crypto.createHash('sha256').update(v).digest('hex');
const st=c.pipeline(c.parseCsv(read('registrations.csv'),c.REG_HEADER),c.parseCsv(read('submissions.csv'),c.SUB_HEADER),JSON.parse(read('decisions.json')));
const preview=c.emailPlan(st,{group:'shortlisted',subject:'Evaluation: {{team_name}}',body:'Hi {{leader_name}}, your team {{team_id}} is shortlisted in {{domain}}.'},{},digest,{allowSynthetic:true});
const ops=c.organizerMetrics(JSON.parse(read('organizer.json')));
console.log(JSON.stringify({pipeline:st.metrics,domainPools:Object.fromEntries(Object.entries(st.pools).map(([d,rows])=>[d,rows.length])),flagged:st.submissions.filter(t=>t.issues.length).map(t=>({team_id:t.team_id,issues:t.issues})),archive:c.archivePlan(st.submissions).files.map(t=>t.filename),preview:{batch:preview.batch.length,liveDelivery:false},organizer:ops},null,2));
