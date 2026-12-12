import {DatabaseSync} from "node:sqlite";
import {createMemory,memoryScope,verifyMemory} from "../../context/src/memory.ts";
import type {MemoryInput,MemoryRecord} from "../../context/src/memory.ts";
import {ensureSchema} from "./migrate.ts";
import {configureDatabase} from "./sqlite.ts";
type Entry=Omit<MemoryInput,"scope">;
export class ProjectMemory{
 #db:DatabaseSync;
 #workspace:string;
 constructor(trustedPath:string,workspaceId:string){
  this.#workspace=memoryScope({workspaceId,visibility:"project"}).workspaceId;
  this.#db=new DatabaseSync(trustedPath);
  try{configureDatabase(this.#db);
  ensureSchema(this.#db,"project_memory_v1",1,"CREATE TABLE IF NOT EXISTS project_memory_v1(workspace TEXT NOT NULL,id TEXT NOT NULL,revision TEXT NOT NULL,payload TEXT NOT NULL,bytes INTEGER NOT NULL,PRIMARY KEY(workspace,id));");}catch(e){this.#db.close();throw e;}
 }
 #check(workspace:string){if(workspace!==this.#workspace)throw Error("Memory access denied");}
 append(workspace:string,input:Entry):MemoryRecord{
  this.#check(workspace);
  const record=createMemory({...input,scope:{workspaceId:workspace,visibility:"project"}});
  const payload=JSON.stringify(record),bytes=Buffer.byteLength(payload);
  this.#db.exec("BEGIN IMMEDIATE");
  try{
   const usage=this.#db.prepare("SELECT COUNT(*) AS n,COALESCE(SUM(bytes),0) AS b FROM project_memory_v1").get()!;
   if(Number(usage.n)>=4096||Number(usage.b)+bytes>16777216)throw Error("Memory capacity exceeded");
   this.#db.prepare("INSERT INTO project_memory_v1 VALUES(?,?,?,?,?)").run(workspace,record.id,record.revision,payload,bytes);
   this.#db.exec("COMMIT");
  }catch(e){this.#db.exec("ROLLBACK");throw e;}
  return record;
 }
 list(workspace:string,revision:string,limit=128):MemoryRecord[]{
  this.#check(workspace);
  if(typeof revision!=="string"||!revision.trim()||Buffer.byteLength(revision)>512||!Number.isSafeInteger(limit)||limit<1||limit>256)throw Error("Invalid query");
  return this.#db.prepare("SELECT id,payload FROM project_memory_v1 WHERE workspace=? AND revision=? ORDER BY id LIMIT ?").all(workspace,revision,limit).map(row=>{
   if(typeof row.payload!=="string"||Buffer.byteLength(row.payload)>131072)throw Error("Invalid stored payload");
   const record=JSON.parse(row.payload) as MemoryRecord;
   if(!verifyMemory(record)||record.id!==row.id||record.revision!==revision||record.scope.workspaceId!==workspace||record.scope.visibility!=="project")throw Error("Invalid stored memory");
   return createMemory(record);
  });
 }
 close(){this.#db.close();}
}
