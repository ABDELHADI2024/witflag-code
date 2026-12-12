import {DatabaseSync} from "node:sqlite";
import type {Audit} from "../../gateway/src/index.ts";
import {ensureSchema} from "./migrate.ts";
import {configureDatabase} from "./sqlite.ts";
export class ActionJournal{
 private db:DatabaseSync;
 constructor(trustedPath:string){
  this.db=new DatabaseSync(trustedPath);
  try{configureDatabase(this.db);ensureSchema(this.db,"action_journal",1,"CREATE TABLE IF NOT EXISTS action_journal(id TEXT PRIMARY KEY,actor TEXT NOT NULL,tool TEXT NOT NULL,status TEXT NOT NULL,cost INTEGER NOT NULL,updated TEXT NOT NULL);");}catch(error){this.db.close();throw error;}
 }
 async record(e:Audit):Promise<void>{
  if(![e.id,e.actor,e.toolId].every(v=>typeof v==="string"&&/^[a-zA-Z0-9_.-]{1,128}$/.test(v))||!Number.isSafeInteger(e.costMicros)||e.costMicros<0||!["started","denied","returned","failed"].includes(e.status))throw Error("Invalid audit event");
  const at=new Date().toISOString();
  const result=e.status==="started"||e.status==="denied"
   ?this.db.prepare("INSERT INTO action_journal SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM action_journal)<100000").run(e.id,e.actor,e.toolId,e.status,e.costMicros,at)
   :this.db.prepare("UPDATE action_journal SET status=?,updated=? WHERE id=? AND actor=? AND tool=? AND cost=? AND status='started'").run(e.status,at,e.id,e.actor,e.toolId,e.costMicros);
  if(result.changes!==1)throw Error("Journal transition rejected");
 }
 uncertain(){return this.db.prepare("SELECT id,actor,tool,cost,updated FROM action_journal WHERE status='started' ORDER BY updated,id LIMIT 1000").all();}
 close(){this.db.close();}
}
