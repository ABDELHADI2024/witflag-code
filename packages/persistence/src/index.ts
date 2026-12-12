import {DatabaseSync} from "node:sqlite";
import {configureDatabase} from "./sqlite.ts";
import {ensureSchema} from "./migrate.ts";
export {MissionStore} from "./mission-store.ts";
export type {MissionEventRecord} from "./mission-store.ts";
export interface Checkpoint {workspaceId:string;missionId:string;revision:string;fingerprint:string;sequence:number;tasks:readonly {id:string;state:"pending"|"running"|"succeeded"|"failed"|"blocked"|"cancelled"}[]}
const states=new Set(["pending","running","succeeded","failed","blocked","cancelled"]);
export function validate(c:Checkpoint):void{
 if(![c.workspaceId,c.missionId,c.revision,c.fingerprint].every(x=>typeof x==="string"&&x.trim()&&x.length<=512)||!Number.isSafeInteger(c.sequence)||c.sequence<1||!Array.isArray(c.tasks)||c.tasks.length>1000)throw Error("Invalid checkpoint");
 const ids=new Set<string>();for(const t of c.tasks){if(typeof t.id!=="string"||!t.id.trim()||t.id.length>512||ids.has(t.id)||!states.has(t.state))throw Error("Invalid task");ids.add(t.id);}
}
export class CheckpointStore{
 private readonly db:DatabaseSync;
 constructor(trustedPath:string){
  this.db=new DatabaseSync(trustedPath);
  try{configureDatabase(this.db);ensureSchema(this.db,"checkpoints",1,"CREATE TABLE IF NOT EXISTS checkpoints(workspace TEXT NOT NULL, mission TEXT NOT NULL, seq INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(workspace,mission));");}catch(error){this.db.close();throw error;}
 }
 save(c:Checkpoint):void{
  validate(c);
  const payload=JSON.stringify({workspaceId:c.workspaceId,missionId:c.missionId,revision:c.revision,fingerprint:c.fingerprint,sequence:c.sequence,tasks:c.tasks.map(t=>({id:t.id,state:t.state}))});
  const result=this.db.prepare("INSERT INTO checkpoints(workspace,mission,seq,payload) SELECT ?,?,?,? WHERE ?=1 OR EXISTS(SELECT 1 FROM checkpoints WHERE workspace=? AND mission=?) ON CONFLICT(workspace,mission) DO UPDATE SET seq=excluded.seq,payload=excluded.payload WHERE excluded.seq=checkpoints.seq+1").run(c.workspaceId,c.missionId,c.sequence,payload,c.sequence,c.workspaceId,c.missionId);
  if(result.changes===0)throw Error("Stale or skipped checkpoint");
 }
 load(workspaceId:string,missionId:string):Checkpoint|undefined{
  const row=this.db.prepare("SELECT seq,payload FROM checkpoints WHERE workspace=? AND mission=?").get(workspaceId,missionId);
  if(!row)return undefined;
  const c=JSON.parse(String(row.payload)) as Checkpoint;validate(c);
  if(c.sequence!==row.seq||c.workspaceId!==workspaceId||c.missionId!==missionId)throw Error("Checkpoint scope mismatch");return c;
 }
 close():void{this.db.close();}
}
export function assessResume(c:Checkpoint,current:{workspaceId:string;revision:string;fingerprint:string}){
 validate(c);
 if(c.workspaceId!==current.workspaceId||c.revision!==current.revision||c.fingerprint!==current.fingerprint)return {status:"review_required" as const,reason:"workspace_changed",pending:[],uncertain:[]};
 const uncertain=c.tasks.filter(t=>t.state==="running").map(t=>t.id);
 return {status:uncertain.length?"review_required" as const:"eligible" as const,reason:uncertain.length?"interrupted_operation":"matching_checkpoint",pending:c.tasks.filter(t=>t.state==="pending").map(t=>t.id),uncertain};
}
