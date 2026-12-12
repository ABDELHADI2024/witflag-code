import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function openGitCheckpoints(database){
 const db=new DatabaseSync(database);
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS cli_git_checkpoint(id TEXT PRIMARY KEY, root TEXT NOT NULL, head TEXT NOT NULL, clean INTEGER NOT NULL, entries TEXT NOT NULL, created INTEGER NOT NULL)');
 return {
  save(snapshot){
   if(typeof snapshot?.root!=='string'||!snapshot.root||! /^[a-f0-9]{40,64}$/.test(snapshot.head)||typeof snapshot.clean!=='boolean'||!Array.isArray(snapshot.entries)||snapshot.entries.some(x=>typeof x!=='string')||snapshot.clean!==(snapshot.entries.length===0))throw Error('Invalid checkpoint');
   const entries=JSON.stringify(snapshot.entries);
   if(Buffer.byteLength(entries)>262144)throw Error('Checkpoint too large');
   const id=randomUUID();
   db.prepare('INSERT INTO cli_git_checkpoint VALUES(?,?,?,?,?,?)').run(id,snapshot.root,snapshot.head,Number(snapshot.clean),entries,Date.now());
   return id;
  },
  list(root){return db.prepare('SELECT * FROM cli_git_checkpoint WHERE root=? ORDER BY created DESC LIMIT 100').all(root).map(r=>({...r,clean:!!r.clean,entries:JSON.parse(r.entries)}));},
  get(id){const r=db.prepare('SELECT * FROM cli_git_checkpoint WHERE id=?').get(id);return r?{...r,clean:!!r.clean,entries:JSON.parse(r.entries)}:null;},
  close(){db.close();}
 };
}
