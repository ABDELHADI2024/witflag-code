import {DatabaseSync} from 'node:sqlite';
import {realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export async function openProjectMemory(database,workspace){
 const root=await realpath(workspace);
 const scope=createHash('sha256').update(root).digest('hex');
 const db=new DatabaseSync(database);
 try{
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS cli_project_memory(scope TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(scope,key))');
 const validKey=k=>{if(typeof k!=='string'||!/^[a-zA-Z0-9_.-]{1,80}$/.test(k))throw Error('Invalid memory key');};
 return {
  remember(key,value){
   validKey(key);
   if(typeof value!=='string'||!value.trim()||Buffer.byteLength(value)>4096)throw Error('Invalid memory value');
   db.exec('BEGIN IMMEDIATE');
   try{
    const exists=db.prepare('SELECT 1 FROM cli_project_memory WHERE scope=? AND key=?').get(scope,key);
    if(!exists&&db.prepare('SELECT count(*) AS n FROM cli_project_memory WHERE scope=?').get(scope).n>=100)throw Error('Memory capacity reached');
    db.prepare('INSERT INTO cli_project_memory VALUES(?,?,?,?) ON CONFLICT(scope,key) DO UPDATE SET value=excluded.value,updated=excluded.updated').run(scope,key,value,Date.now());
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  list(){return db.prepare('SELECT key,value,updated FROM cli_project_memory WHERE scope=? ORDER BY updated DESC,key LIMIT 100').all(scope);},
  forget(key){validKey(key);return db.prepare('DELETE FROM cli_project_memory WHERE scope=? AND key=?').run(scope,key).changes===1;},
  close(){db.close();}
 };
 }catch(e){db.close();throw e;}
}
