import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {makeApp} from '../server.mjs';
import {suggest,candidates,SEED} from '../domain.mjs';
async function boot(dbPath){
 const {server}=makeApp({dbPath});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 async function api(path,payload,status=200){
  const r=await fetch(url+path,payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  assert.equal(r.status,status);
  return r.json();
 }
 return {api,url,stop:()=>new Promise(resolve=>server.close(resolve))};
}
test('rule-based suggestions preserve uncertainty and normalize supported digits',()=>{
 assert.deepEqual(suggest('Chak 45 North mein Group A ko ۵۰ ration packs chahiye.'),{type:'request',village:'Chak 45 North',groupRef:'A',item:'ration packs',quantity:50});
 assert.equal(suggest('Ration distribution kis waqt shuru hogi?').type,'question');
 assert.equal(suggest('Help, please.').type,'unknown');
 assert.deepEqual(candidates(SEED[1],SEED).map(x=>x.id),['R01']);
 assert.deepEqual(candidates({...SEED[1],groupRef:''},SEED),[]);
 assert.deepEqual(candidates({...SEED[1],groupRef:'B',quantity:50},SEED),[]);
});
test('verified totals, both human decisions, and input safeguards',async t=>{
 const app=await boot(':memory:');t.after(app.stop);
 const init=await app.api('/api/state');
 assert.equal(init.totals[0].quantity,80);
 assert.equal(init.counts.questions,1);
 await app.api('/api/reports/R02/decision',{action:'duplicate',target:'R03'},409);
 await app.api('/api/reports/R02/decision',{action:'verify'},409);
 let d=await app.api('/api/reports/R02/decision',{action:'duplicate',target:'R01'});
 assert.equal(d.totals[0].quantity,80);assert.equal(d.counts.duplicates,1);
 const duplicate=d.reports.find(n=>n.id==='R02');
 assert.equal(duplicate.linked,'R01');assert.equal(duplicate.note,SEED[1].note);
 await app.api('/api/reports/R02/details',{type:'request'},409);
 await app.api('/api/reset',{confirm:false},400);
 await app.api('/api/reset',{confirm:true});
 d=await app.api('/api/reports/R02/decision',{action:'verify',keepSeparate:true});
 assert.equal(d.totals[0].quantity,130);assert.equal(d.counts.questions,1);
 await app.api('/api/reports',{source:'invalid',note:'text'},400);
 await app.api('/api/reports',{source:'Field desk',note:'   '},400);
});
test('original note, source, classification and decisions survive server restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'reliefmerge-test-'));const path=join(dir,'test.sqlite');let a;
 t.after(async()=>{if(a)await a.stop();rmSync(dir,{recursive:true,force:true});});
 a=await boot(path);
 const note='  Chak 52 needs 20 water kits.\nPlease send them to the community centre. ';
 const first=await a.api('/api/reports',{source:'Field desk',note});
 assert.equal(first.selected,'R05');
 assert.equal(first.reports.find(r=>r.id==='R05').status,'pending');
 await a.api('/api/reports/R05/decision',{action:'verify'});
 await a.stop();a=null;
 a=await boot(path);
 const result=await a.api('/api/state');
 const orig=result.reports.find(r=>r.id==='R05');
 assert.equal(orig.note,note);assert.equal(orig.source,'Field desk');assert.equal(orig.quantity,20);
 assert.equal(result.totals.find(x=>x.item==='water kits').quantity,20);
 assert.equal(result.totals.find(x=>x.item==='ration packs').quantity,80);
 const page=await fetch(a.url);
 assert.equal(page.status,200);assert.match(await page.text(),/LOCAL WORKING DEMO/);
 assert.match(page.headers.get('Content-Security-Policy'),/script-src 'self'/);
});
