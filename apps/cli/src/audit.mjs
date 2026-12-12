import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function openAudit(path){
 const db=new DatabaseSync(path);
 try{db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS cli_audit (seq INTEGER PRIMARY KEY, id TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, tool TEXT NOT NULL, status TEXT NOT NULL, cost INTEGER NOT NULL)");}
 catch(e){db.close();throw e;}
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.-]{1,128}$/.test(s);
 return {
  async record(e){
   if(!valid(e.id)||!valid(e.actor)||!valid(e.toolId)||!['denied','started','returned','failed'].includes(e.status)||!Number.isSafeInteger(e.costMicros)||e.costMicros<0)throw Error('Invalid audit event');
   db.prepare('INSERT INTO cli_audit(id,at,actor,tool,status,cost) VALUES(?,?,?,?,?,?)').run(e.id,new Date().toISOString(),e.actor,e.toolId,e.status,e.costMicros);
  },
  list(limit=100){if(!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid audit limit');return db.prepare('SELECT * FROM cli_audit ORDER BY seq DESC LIMIT ?').all(limit);},
  close(){db.close();}
 };
}

export async function auditOperation(audit,toolId,approved,run){
 const id=randomUUID();
 const record=status=>audit({id,actor:'cli',toolId,status,costMicros:0});
 if(!approved){await record('denied');throw Error('Explicit write approval required');}
 await record('started');
 let result;
 try{result=await run();}catch(e){await record('failed');throw e;}
 await record('returned');
 return result;
}
