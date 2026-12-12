import type {Task,MissionEvent,TaskState} from "../../contracts/src/index.ts";
import {validateGraph,readyTasks,blockedTasks,transition} from "../../core/src/index.ts";
import type {Capability} from "../../policy/src/index.ts";
import type {Route} from "../../providers/src/index.ts";
import type {AgentDefinition} from "./definition.ts";
import {defineAgent} from "./definition.ts";
export const profiles = Object.freeze({
 planner:["requirements","product","task","risk"],architect:["system","database","api","uiux"],executor:["frontend","backend","database","devops"],browser:["navigation","visual","accessibility","research"],tester:["unit","integration","e2e","performance"],debugger:["error","root-cause","auto-fix","regression"],reviewer:["code","security","architecture","compliance"],documentation:["technical","api","release","knowledge"]
} as const);
export type Role=keyof typeof profiles;
export type Specialty<Role extends keyof typeof profiles>=(typeof profiles)[Role][number];
export type ProfileId=`${Role & string}.${string}`;
export const PROFILE_COUNT=Object.keys(profiles).length*4;
export const defaultCapabilities:Readonly<Record<Role,readonly Capability[]>>=Object.freeze({
 planner:["workspace.read","browser.navigate","network.request"],
 architect:["workspace.read","network.request"],
 executor:["workspace.read","workspace.write","terminal.execute"],
 browser:["browser.navigate","browser.interact","network.request"],
 tester:["workspace.read","network.request"],
 debugger:["workspace.read","terminal.execute","network.request"],
 reviewer:["workspace.read","network.request"],
 documentation:["workspace.read"],
});
export function listProfiles():readonly ProfileId[]{
 const out:ProfileId[]=[];for(const role of Object.keys(profiles) as Role[])for(const specialty of profiles[role])out.push(`${role}.${specialty}` as ProfileId);return Object.freeze(out);
}
export function profileCapabilities(profileId:ProfileId):readonly Capability[]{
 const [role,specialty]=profileId.split(".") as [Role,string];if(!Object.hasOwn(profiles,role)||!(profiles[role] as readonly string[]).includes(specialty))throw Error("Unknown profile");return defaultCapabilities[role];
}
export function connectProfileToRoute(profileId:ProfileId,route:Route,limits:{missionId:string;routes:readonly Route[];capabilities:readonly Capability[];budgetMicros:number;tokenLimit:number}):AgentDefinition{
 const caps=profileCapabilities(profileId);const [role,specialty]=profileId.split(".") as [Role,string];return defineAgent({id:profileId,missionId:limits.missionId,role,specialty,route,capabilities:caps,budgetMicros:limits.budgetMicros,tokenLimit:limits.tokenLimit},limits);
}
export interface AgentTask extends Task {role:Role; resources:readonly string[]}
export interface RunOptions {missionId:string; concurrency:number; signal:AbortSignal; approved:ReadonlySet<string>; execute:(task:AgentTask,signal:AbortSignal)=>Promise<void>; onTransition?:(event:MissionEvent,tasks:readonly AgentTask[])=>void; onComplete?:(result:RunResult)=>void|Promise<void>}
export interface RunResult {tasks:AgentTask[]; events:MissionEvent[]}
export async function runMission(input:readonly AgentTask[],options:RunOptions):Promise<RunResult>{
 if(!Number.isSafeInteger(options.concurrency)||options.concurrency<1||options.concurrency>32)throw new Error("Invalid concurrency");
 const tasks:AgentTask[]=input.map(t=>({...t,dependencies:[...t.dependencies],resources:[...t.resources]}));
 validateGraph(tasks);
 if(tasks.some(t=>t.state==="running"||!Object.hasOwn(profiles,t.role)||t.resources.some(r=>!r.trim())))throw new Error("Invalid initial task");
 const events:MissionEvent[]=[];
 const active=new Map<string,{promise:Promise<void>;resources:readonly string[]}>();
 const set=(id:string,state:TaskState)=>{
  const i=tasks.findIndex(t=>t.id===id);const t=tasks[i];
  tasks[i]={...t,...transition(t,state)};
  const event={missionId:options.missionId,taskId:id,state,at:new Date().toISOString()};events.push(event);
  options.onTransition?.(structuredClone(event),structuredClone(tasks));
 };
 while(true){
  if(options.signal.aborted){for(const t of tasks)if(t.state==="pending")set(t.id,"cancelled");}
  else {
   for(const t of blockedTasks(tasks))set(t.id,"blocked");
   for(const t of readyTasks(tasks)){
    if(active.size>=options.concurrency)break;
    if(!options.approved.has(t.id))continue;
    const job=tasks.find(x=>x.id===t.id)!;
    if([...active.values()].some(a=>a.resources.some(r=>job.resources.includes(r))))continue;
    set(t.id,"running");
    const snapshot={...job,state:"running" as const,dependencies:[...job.dependencies],resources:[...job.resources]};
    const promise=Promise.resolve().then(()=>{options.signal.throwIfAborted();return options.execute(snapshot,options.signal);}).then(()=>set(t.id,options.signal.aborted?"cancelled":"succeeded"),()=>set(t.id,options.signal.aborted?"cancelled":"failed")).finally(()=>{active.delete(t.id);});
    active.set(t.id,{promise,resources:job.resources});
   }
  }
  if(!active.size)break;
  await Promise.race([...active.values()].map(a=>a.promise));
 }
 const result={tasks,events};await options.onComplete?.(structuredClone(result));return result;
}
