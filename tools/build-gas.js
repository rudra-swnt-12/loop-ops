'use strict';
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'..'),dst=path.join(base,'dist','apps-script');
fs.mkdirSync(dst,{recursive:true});
for(const f of ['Code.gs','appsscript.json'])fs.copyFileSync(path.join(base,'apps-script',f),path.join(dst,f));
const core=fs.readFileSync(path.join(base,'src','core.js'),'utf8').replace(/^if\(typeof module.*$/m,'');
fs.writeFileSync(path.join(dst,'Core.gs'),core);
console.log('Built sandbox-only Apps Script bundle in dist/apps-script');
