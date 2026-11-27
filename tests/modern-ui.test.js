'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),contract=require('./ui-contract-v8.json');
for(const [file,c] of Object.entries(contract)){
 const html=fs.readFileSync(path.join(root,file),'utf8');const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,file+' duplicate IDs');for(const id of c.ids)assert.ok(ids.includes(id),file+' missing '+id);
 const scripts=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(scripts.filter(x=>x!=='/js/interactive-ui.js'),[...c.scripts,'/js/modern-ui.js'],file+' scripts');assert.equal(scripts.filter(x=>x==='/js/interactive-ui.js').length,1);
 const css=[...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(css,[...c.links.filter(x=>x!=='/css/auth-portals.css'),'/css/modern-ui.css','/css/interactive-ui.css',...c.links.filter(x=>x==='/css/auth-portals.css')],file+' CSS');
 for(const f of [...scripts,...css])assert.ok(fs.existsSync(path.join(root,'public',f)),file+' missing '+f);
 assert.match(html,/dir="rtl"/);assert.match(html,/id="main-content"/);
 console.log('PASS UI CONTRACT '+file);
}
console.log('MODERN UI CONTRACT: '+Object.keys(contract).length+'/'+Object.keys(contract).length+' pages.');
