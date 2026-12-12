import {DatabaseSync} from 'node:sqlite';
import {configureDatabase} from '../../../packages/persistence/src/sqlite.ts';
import {ensureSchema} from '../../../packages/persistence/src/migrate.ts';
import {providerCatalog} from './provider-catalog.mjs';
export function openSessions(path){
 let db;
 try{db=new DatabaseSync(path);configureDatabase(db);ensureSchema(db,'cli_sessions',1,'CREATE TABLE cli_sessions(id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, history TEXT NOT NULL)');}catch{try{db?.close();}catch{}throw Error('Invalid session database');}
 const validate=(id,provider,model,history)=>{
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(id)||!Object.hasOwn(providerCatalog,provider)||!/^[A-Za-z0-9._:-]{1,128}$/.test(model)||!Array.isArray(history)||history.length>126||history.length%2||history.some((m,i)=>!m||m.role!==(i%2?'assistant':'user')||typeof m.content!=='string')||Buffer.byteLength(JSON.stringify(history))>4000000)throw Error('Invalid session');
 };
 return {
  load(id,provider,model){validate(id,provider,model,[]);const row=db.prepare('SELECT * FROM cli_sessions WHERE id=?').get(id);if(!row)return [];if(row.provider!==provider||row.model!==model)throw Error('Session provider/model mismatch');const h=JSON.parse(row.history);validate(id,provider,model,h);return h;},
   save(id,provider,model,history){validate(id,provider,model,history);const result=db.prepare('INSERT INTO cli_sessions VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET history=excluded.history WHERE provider=excluded.provider AND model=excluded.model').run(id,provider,model,JSON.stringify(history));if(result.changes!==1)throw Error('Session provider/model mismatch');},
   list(){return db.prepare('SELECT id,provider,model FROM cli_sessions ORDER BY id').all().map(({id,provider,model})=>({id,provider,model}));},
  close(){db.close();}
 };
}
