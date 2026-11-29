import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {SOURCES,SEED,suggest,candidates,state,fields,canVerify} from './domain.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8'],'/logo.svg':['logo.svg','image/svg+xml']};
const locks="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
class RequestError extends Error {constructor(status,message){super(message);this.status=status}}
export function makeApp({dbPath=process.env.RELIEFMERGE_DB||resolve(root,'data/reliefmerge.sqlite')}={}){
 if(dbPath!==':memory:')mkdirSync(dirname(dbPath),{recursive:true});
 const db=new DatabaseSync(dbPath);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS reports (seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE,source TEXT NOT NULL,note TEXT NOT NULL,type TEXT NOT NULL,village TEXT NOT NULL,groupRef TEXT NOT NULL,item TEXT NOT NULL,quantity INTEGER,status TEXT NOT NULL,linked TEXT REFERENCES reports(id),received TEXT NOT NULL); CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
 const all=()=>db.prepare('SELECT * FROM reports ORDER BY seq').all().map(({seq,...other})=>other);
 const byId=id=>db.prepare('SELECT * FROM reports WHERE id=?').get(id);
 const put=db.prepare('INSERT INTO reports (id,source,note,type,village,groupRef,item,quantity,status,linked,received) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
 const putRecord=r=>put.run(r.id,r.source,r.note,r.type,r.village,r.groupRef,r.item,r.quantity,r.status,r.linked,r.received);
 function reset(){
   db.exec('BEGIN IMMEDIATE');
   try{db.exec('UPDATE reports SET linked=NULL; DELETE FROM reports; DELETE FROM sqlite_sequence WHERE name=\'reports\';');for(const r of SEED)putRecord(r);db.prepare("INSERT OR IGNORE INTO settings VALUES ('seeded','1')").run();db.exec('COMMIT');}
   catch(e){db.exec('ROLLBACK');throw e;}
 }
 if(!db.prepare("SELECT value FROM settings WHERE key='seeded'").get())reset();
 const body=async req=>{
   if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new RequestError(415,'Expected a JSON request.');
   const chunks=[];let len=0;
   for await(const chunk of req){len+=chunk.length;if(len>16000)throw new RequestError(413,'Report is too long.');chunks.push(chunk);}
   try{const v=JSON.parse(Buffer.concat(chunks).toString());if(!v||Array.isArray(v)||typeof v!=='object')throw Error();return v;}
   catch{throw new RequestError(400,'Invalid data.');}
 };
 function response(res,status,data,type='application/json; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':locks,'Referrer-Policy':'no-referrer'});
  res.end(type.startsWith('application/json')?JSON.stringify(data):data);
 }
 const output=(res,extra={})=>response(res,200,{...state(all()),...extra});
 const server=createServer(async(req,res)=>{
   try{
    const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname,m=req.method;
    if(m==='GET'&&Object.hasOwn(staticFiles,p)){const [name,mime]=staticFiles[p];return response(res,200,readFileSync(resolve(root,'public',name)),mime);}
    if(m==='GET'&&p==='/api/state')return output(res);
    if(m==='POST'&&p==='/api/reset'){const b=await body(req);if(b.confirm!==true)throw new RequestError(400,'Confirm the demo reset first.');reset();return output(res);}
    if(m==='POST'&&p==='/api/reports'){
      const b=await body(req);const note=typeof b.note==='string'?b.note:'';
      if(!SOURCES.includes(b.source)||!note.trim()||note.length>1800)throw new RequestError(400,'Choose a source and enter a note from 1 to 1,800 characters.');
      const seq=db.prepare('SELECT COALESCE(MAX(seq),0)+1 n FROM reports').get().n;
      const r={id:'R'+String(seq).padStart(2,'0'),source:b.source,note,...suggest(note),status:'pending',linked:null,received:new Date().toISOString()};
      putRecord(r);return output(res,{selected:r.id});
    }
    const match=p.match(/^\/api\/reports\/(R\d+)\/(details|decision)$/);
    if(m==='POST'&&match){
      const b=await body(req),[,id,act]=match,n=byId(id);
      if(!n)throw new RequestError(404,'Report not found.');
      if(n.status!=='pending')throw new RequestError(409,'This report has already been reviewed.');
      if(act==='details'){
        let f;try{f=fields(b);}catch(e){throw new RequestError(400,e.message);}
        db.prepare('UPDATE reports SET type=?,village=?,groupRef=?,item=?,quantity=? WHERE id=?').run(f.type,f.village,f.groupRef,f.item,f.quantity,id);
        return output(res,{selected:id});
      }
      const {action,target}=b;
      if(action==='question'){
        db.prepare("UPDATE reports SET type='question',quantity=NULL,status='question' WHERE id=?").run(id);
      }else if(action==='duplicate'){
        if(!candidates(n,all()).some(o=>o.id===target))throw new RequestError(409,'This match is no longer available. Check both originals again.');
        db.prepare("UPDATE reports SET status='duplicate',linked=? WHERE id=?").run(target,id);
      }else if(action==='verify'){
        if(!canVerify(n))throw new RequestError(400,'Choose Request and fill in location, item and quantity before verifying.');
        if(candidates(n,all()).length&&b.keepSeparate!==true)throw new RequestError(409,'Review the possible duplicate before verifying.');
        db.prepare("UPDATE reports SET status='verified' WHERE id=?").run(id);
      }else throw new RequestError(400,'Unknown review action.');
      return output(res,{selected:id});
    }
    return response(res,404,{error:'Not found.'});
   }catch(e){
    if(!e.status)console.error(e);
    if(!res.headersSent)return response(res,e.status||500,{error:e.status?e.message:'Something went wrong. No decision was saved.'});
    res.end();
   }
 });
 server.once('close',()=>db.close());
 return {server,db};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const {server}=makeApp();const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||4173);
 server.listen(port,host,()=>console.log('ReliefMerge AI: http://'+host+':'+server.address().port));
}
