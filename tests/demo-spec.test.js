'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process'),path=require('node:path');
const build=()=>JSON.parse(cp.execFileSync(process.execPath,[path.resolve(__dirname,'../tools/build-demo-spec.js')],{encoding:'utf8',maxBuffer:4*1024*1024}));
test('portable demo defines 17 unique sandbox tabs and no production workbook IDs',()=>{
 const spec=build(),sheets=spec.create.map(x=>x.addSheet.properties);
 assert.equal(sheets.length,17);assert.equal(new Set(sheets.map(x=>x.sheetId)).size,17);
 for(const n of ['START HERE','LIVE ANALYTICS','DECISIONS','FINALIST MEMBERS','EMAIL PREVIEW','TIMELINE INPUT','TIMELINE'])assert.ok(sheets.some(s=>s.title===n));
 assert.ok(!JSON.stringify(spec).match(/docs\.google\.com\/spreadsheets\/d\/|script\.google\.com\/.*projects\/|@gmail\.com|@bvcoenm\.edu\.in/));
});
test('demo includes editable decisions, scoped email previews and collision calculation',()=>{
 const spec=build(),formulas=spec.write.flatMap(x=>(x.updateCells?.rows||[]).flatMap(r=>r.values||[])).map(v=>v.userEnteredValue?.formulaValue).filter(Boolean);
 assert.ok(spec.write.some(r=>r.setDataValidation?.range.sheetId===91004));
 assert.ok(formulas.some(x=>x.includes('DEMO-')||x.includes('FINALISTS')));
 assert.ok(formulas.some(x=>x.includes('CONFLICT')));
 assert.ok(formulas.some(x=>x.includes('SUBMISSIONS')&&x.includes('"Eligible"')));
 assert.ok(formulas.some(x=>x.includes('COUNTIF')&&x.includes('" ?*"'.trim())||x.includes('"?*"')));
 assert.ok(!formulas.some(x=>x.includes('IMPORTHTML')||x.includes('IMPORTDATA')));
});
