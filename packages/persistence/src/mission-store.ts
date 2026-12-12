import {DatabaseSync} from "node:sqlite";
import {configureDatabase} from "./sqlite.ts";
import {ensureSchema} from "./migrate.ts";
const taskStates=new Set(["pending","running","succeeded","failed","blocked","cancelled"]);
const terminal=new Set(["succeeded","failed","blocked","cancelled"]);
export interface MissionEventRecord {sequence:number;event:{missionId:string;taskId:string;state:string;at:string}}
export class MissionStore{
 #db:DatabaseSync;
 constructor(path:string){
  this.#db=new DatabaseSync(path);
  try{configureDatabase(this.#db);ensureSchema(this.#db,"agent_missions",1,"CREATE TABLE IF NOT EXISTS agent_missions(workspace TEXT NOT NULL,mission TEXT NOT NULL,revision INTEGER NOT NULL,plan TEXT,tasks TEXT NOT NULL,state TEXT NOT NULL,result TEXT,updated_at TEXT NOT NULL,PRIMARY KEY(workspace,mission));CREATE TABLE IF NOT EXISTS agent_mission_events(workspace TEXT NOT NULL,mission TEXT NOT NULL,seq INTEGER NOT NULL,task_id TEXT NOT NULL,state TEXT NOT NULL,at TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(workspace,mission,seq),FOREIGN KEY(workspace,mission) REFERENCES agent_missions(workspace,mission) ON DELETE CASCADE);");}catch(error){this.#db.close();throw error;}
 }
 #scope(workspace:string,mission:string){if(typeof workspace!=="string"||!workspace.trim()||workspace.length>512||typeof mission!=="string"||!mission.trim()||mission.length>512)throw Error("Invalid mission scope");}
 savePlan(workspace:string,plan:any):void{
  this.#scope(workspace,plan?.missionId);
  if(!Number.isSafeInteger(plan?.revision)||plan.revision<1||!Array.isArray(plan.tasks)||plan.tasks.length>1000)throw Error("Invalid mission plan");
  const json=JSON.stringify(plan);if(Buffer.byteLength(json)>1048576)throw Error("Mission plan too large");
  this.#db.prepare("INSERT INTO agent_missions(workspace,mission,revision,plan,tasks,state,result,updated_at) VALUES(?,?,?,?,?,'planned',NULL,?) ON CONFLICT(workspace,mission) DO UPDATE SET revision=excluded.revision,plan=excluded.plan,tasks=CASE WHEN excluded.revision>agent_missions.revision THEN excluded.tasks ELSE agent_missions.tasks END,state=CASE WHEN excluded.revision>agent_missions.revision THEN 'planned' ELSE agent_missions.state END,result=CASE WHEN excluded.revision>agent_missions.revision THEN NULL ELSE agent_missions.result END,updated_at=excluded.updated_at WHERE excluded.revision>=agent_missions.revision").run(workspace,plan.missionId,plan.revision,json,JSON.stringify(plan.tasks),new Date().toISOString());
  const saved=this.#db.prepare("SELECT revision FROM agent_missions WHERE workspace=? AND mission=?").get(workspace,plan.missionId) as {revision:number}|undefined;
  if(!saved||Number(saved.revision)!==plan.revision)throw Error("Stale mission plan");
 }
 recordTransition(workspace:string,event:{missionId:string;taskId:string;state:string;at:string},tasks:readonly any[]):void{
  this.#scope(workspace,event?.missionId);
  if(typeof event.taskId!=="string"||!event.taskId.trim()||!taskStates.has(event.state)||!Number.isFinite(Date.parse(event.at))||!Array.isArray(tasks)||tasks.length>1000||tasks.some(t=>!t||typeof t.id!=="string"||!taskStates.has(t.state)))throw Error("Invalid mission transition");
  const snapshot=JSON.stringify(tasks);if(Buffer.byteLength(snapshot)>1048576)throw Error("Mission snapshot too large");
  this.#db.exec("BEGIN IMMEDIATE");
  try{
   const row=this.#db.prepare("SELECT state FROM agent_missions WHERE workspace=? AND mission=?").get(workspace,event.missionId);
   if(!row)throw Error("Mission plan must be saved before execution");
   const prior=Number((this.#db.prepare("SELECT COALESCE(MAX(seq),0) AS n FROM agent_mission_events WHERE workspace=? AND mission=?").get(workspace,event.missionId) as {n:number}).n),seq=prior+1;
   const complete=tasks.every(t=>terminal.has(t.state));
   const state=complete?(tasks.some(t=>t.state==="failed")?"failed":tasks.some(t=>t.state==="cancelled")?"cancelled":"completed"):"running";
   this.#db.prepare("INSERT INTO agent_mission_events(workspace,mission,seq,task_id,state,at,payload) VALUES(?,?,?,?,?,?,?)").run(workspace,event.missionId,seq,event.taskId,event.state,event.at,JSON.stringify(event));
   this.#db.prepare("UPDATE agent_missions SET tasks=?,state=?,updated_at=? WHERE workspace=? AND mission=?").run(snapshot,state,event.at,workspace,event.missionId);
   this.#db.exec("COMMIT");
  }catch(error){try{this.#db.exec("ROLLBACK");}catch{}throw error;}
 }
 recordResult(workspace:string,missionId:string,result:any):void{
  this.#scope(workspace,missionId);
  if(!result||!Array.isArray(result.tasks)||result.tasks.length>1000||result.tasks.some((t:any)=>!t||!taskStates.has(t.state)))throw Error("Invalid mission result");
  const payload=JSON.stringify(result),tasks=JSON.stringify(result.tasks);if(Buffer.byteLength(payload)>1048576||Buffer.byteLength(tasks)>1048576)throw Error("Mission result too large");
  const complete=result.tasks.every((t:any)=>terminal.has(t.state));
  const state=complete?(result.tasks.some((t:any)=>t.state==="failed")?"failed":result.tasks.some((t:any)=>t.state==="cancelled")?"cancelled":"completed"):"interrupted";
  const update=this.#db.prepare("UPDATE agent_missions SET tasks=?,result=?,state=?,updated_at=? WHERE workspace=? AND mission=?").run(tasks,payload,state,new Date().toISOString(),workspace,missionId);
  if(!update.changes)throw Error("Unknown mission");
 }
 load(workspace:string,missionId:string){
  this.#scope(workspace,missionId);
  const row=this.#db.prepare("SELECT revision,plan,tasks,state,result,updated_at FROM agent_missions WHERE workspace=? AND mission=?").get(workspace,missionId) as any;
  if(!row)return undefined;
  const events=this.#db.prepare("SELECT seq,payload FROM agent_mission_events WHERE workspace=? AND mission=? ORDER BY seq").all(workspace,missionId).map((e:any)=>({sequence:Number(e.seq),event:JSON.parse(String(e.payload))}));
  return {workspaceId:workspace,missionId,revision:Number(row.revision),plan:row.plan?JSON.parse(String(row.plan)):undefined,tasks:JSON.parse(String(row.tasks)),state:String(row.state),result:row.result?JSON.parse(String(row.result)):undefined,updatedAt:String(row.updated_at),events};
 }
  list(workspace:string){
   if(typeof workspace!=="string"||!workspace.trim()||workspace.length>512)throw Error("Invalid mission scope");
   return this.#db.prepare("SELECT mission,revision,state,updated_at FROM agent_missions WHERE workspace=? ORDER BY updated_at DESC,mission").all(workspace).map((r:any)=>({mission:String(r.mission),revision:Number(r.revision),state:String(r.state),updatedAt:String(r.updated_at)}));
  }
  latest(workspace:string){
  if(typeof workspace!=="string"||!workspace.trim()||workspace.length>512)throw Error("Invalid mission scope");
  const row=this.#db.prepare("SELECT mission FROM agent_missions WHERE workspace=? AND plan IS NOT NULL ORDER BY updated_at DESC,mission LIMIT 1").get(workspace) as {mission:string}|undefined;
  return row?this.load(workspace,String(row.mission)):undefined;
 }
 close():void{this.#db.close();}
}
