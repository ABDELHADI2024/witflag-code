import {realpathSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {configureDatabase} from '../../../packages/persistence/src/sqlite.ts';
import {ensureSchema} from '../../../packages/persistence/src/migrate.ts';
import {providerCatalog} from './provider-catalog.mjs';
export function openSessions(path,workspace){
 const project=workspace===undefined ? "" : realpathSync.native(workspace);
 let db;
 try{db=new DatabaseSync(path);configureDatabase(db);ensureSchema(db,'cli_sessions',2,'CREATE TABLE cli_sessions(id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, history TEXT NOT NULL)', [[
   'ALTER TABLE cli_sessions RENAME TO cli_sessions_v1',
   "CREATE TABLE cli_sessions(project TEXT NOT NULL,id TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,history TEXT NOT NULL,meta TEXT NOT NULL DEFAULT '{}',revision INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(project,id))",
   "INSERT INTO cli_sessions(project,id,provider,model,history) SELECT '',id,provider,model,history FROM cli_sessions_v1",
   'DROP TABLE cli_sessions_v1'
 ]]);}catch{try{db?.close();}catch{}throw Error('Invalid session database');}
 const validate=(id,provider,model,history)=>{
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(id)||!Object.hasOwn(providerCatalog,provider)||!/^[A-Za-z0-9._:/-]{1,256}$/.test(model)||!Array.isArray(history)||history.length>126||history.length%2||history.some((m,i)=>!m||m.role!==(i%2?'assistant':'user')||typeof m.content!=='string')||Buffer.byteLength(JSON.stringify(history))>4000000)throw Error('Invalid session');
 };
 const parseStoredJson=(value,kind)=>{
  // Bound persisted input before JSON.parse to prevent oversized corrupt rows
  // from forcing an unbounded allocation before structural validation.
  if(typeof value!=='string'||Buffer.byteLength(value)>4000000)throw Error('Invalid session '+kind);
  try{return JSON.parse(value);}catch{throw Error('Invalid session '+kind);}
 };
 const parseMeta=(value)=>{
  const meta=parseStoredJson(value,'metadata');
  if(!meta||typeof meta!=='object'||Array.isArray(meta))throw Error('Invalid session metadata');
  return meta;
 };
 const list=()=>db.prepare('SELECT id,provider,model FROM cli_sessions WHERE project=? ORDER BY id').all(project).map(r=>({...r}));
 function read(id,provider,model){
   validate(id,provider,model,[]);
   const row=db.prepare('SELECT * FROM cli_sessions WHERE project=? AND id=?').get(project,id);
   if(!row)return {history:[],meta:{},revision:0};
   if(row.provider!==provider||row.model!==model)throw Error('Session provider/model mismatch');
   const history=parseStoredJson(row.history,'history');
   validate(id,provider,model,history);
   return {history,meta:parseMeta(row.meta),revision:row.revision};
 }
 // A single SQLite statement commits the transcript and its checkpoint together.
 function write(id,provider,model,history,meta,revision){
   validate(id,provider,model,history);
   if(!meta||typeof meta!=='object'||Array.isArray(meta))throw Error('Invalid session metadata');
   const data=JSON.stringify(meta);
   if(Buffer.byteLength(data)>4000000)throw Error('Invalid session metadata');
   const result=revision===0
     ? db.prepare('INSERT INTO cli_sessions(project,id,provider,model,history,meta) VALUES(?,?,?,?,?,?) ON CONFLICT(project,id) DO NOTHING')
       .run(project,id,provider,model,JSON.stringify(history),data)
     : db.prepare('UPDATE cli_sessions SET history=?,meta=?,revision=revision+1 WHERE project=? AND id=? AND provider=? AND model=? AND revision=?')
       .run(JSON.stringify(history),data,project,id,provider,model,revision);
   if(!result.changes)throw Error('Session changed elsewhere. Reload with /resume');
 }
 function bind(initial,provider,model){
   let id=initial,current;
   function loadById(next){
     const snapshot=read(next,provider,model);
     if(next!==initial&&!snapshot.revision)throw Error('Session not found');
     id=next;
     current=snapshot;
     return current.history;
   }
   return {
     get id(){return id},get meta(){return current?.meta},list,loadById,
     load:()=>loadById(id),
     save(history,meta=history.length ? current?.meta??{} : {}){
       if(!current)throw Error('Load session before saving');
       write(id,provider,model,history,meta,current.revision);
       current={history,meta,revision:current.revision+1};
     }
   };
 }
 const snapshots=new Map();
 return {
   bind,list,
   importLegacy(id){
     if(!project)throw Error('Project required');
     const row=db.prepare("SELECT * FROM cli_sessions WHERE project='' AND id=?").get(id);
     if(!row)throw Error('Legacy session not found');
     write(id,row.provider,row.model,parseStoredJson(row.history,'history'),{},0);
   },
   load(id,provider,model){
     const row=read(id,provider,model);
     snapshots.set(id,row);
     return row.history;
   },
   save(id,provider,model,history){
     const row=snapshots.get(id)??read(id,provider,model);
     write(id,provider,model,history,row.meta,row.revision);
     snapshots.delete(id);
   },
   close(){db.close();}
 };
}
