import {validateGraph} from "../../core/src/index.ts";
import {profiles} from "../../agents/src/index.ts";
import type {AgentTask} from "../../agents/src/index.ts";
import type {Evidence,TaskState} from "../../contracts/src/index.ts";
export interface PlannedTask extends AgentTask {title:string;parentId?:string;acceptance:readonly string[];risk:"routine"|"sensitive"}
export interface Plan {projectId:string;missionId:string;revision:number;goal:string;tasks:readonly PlannedTask[]}
export interface Approval {missionId:string;revision:number;taskIds:readonly string[]}
export function validatePlan(p:Plan):void{
 if(!p.projectId.trim()||!p.missionId.trim()||!p.goal.trim()||!Number.isSafeInteger(p.revision)||p.revision<1||p.tasks.length>1000)throw Error("Invalid plan");
 validateGraph(p.tasks);
 const map=new Map(p.tasks.map(t=>[t.id,t]));
 for(const t of p.tasks){
  if(!t.title.trim()||!t.acceptance.length||t.acceptance.some(a=>!a.trim())||!Object.hasOwn(profiles,t.role)||!["routine","sensitive"].includes(t.risk)||t.state!=="pending")throw Error("Invalid planned task");
  const seen=new Set([t.id]);let parent=t.parentId;
  while(parent!==undefined){if(seen.has(parent)||!map.has(parent))throw Error("Invalid task hierarchy");seen.add(parent);parent=map.get(parent)!.parentId;}
 }
}
export function approve(p:Plan,selected:readonly string[],mode:"selected"|"all"|"auto",maxAuto=0):Approval{
 validatePlan(p);
 if(!["selected","all","auto"].includes(mode))throw Error("Invalid approval mode");
 const ids=new Set(selected);
 if(selected.some(id=>!p.tasks.some(t=>t.id===id)))throw Error("Unknown task");
 if(mode==="auto"&&(!Number.isSafeInteger(maxAuto)||maxAuto<0))throw Error("Invalid auto limit");
 const tasks=p.tasks.filter(t=>mode==="all"||mode==="selected"&&ids.has(t.id)||mode==="auto"&&t.risk==="routine");
 if(mode==="auto"&&tasks.length>maxAuto)throw Error("Auto approval limit exceeded");
 return {missionId:p.missionId,revision:p.revision,taskIds:tasks.map(t=>t.id)};
}
export function approvedIds(p:Plan,a:Approval):ReadonlySet<string>{
 validatePlan(p);
 if(a.missionId!==p.missionId||a.revision!==p.revision||a.taskIds.some(id=>!p.tasks.some(t=>t.id===id)))throw Error("Stale approval");
 return new Set(a.taskIds);
}
export function revise(p:Plan,tasks:readonly PlannedTask[]):Plan{
 const next={...p,revision:p.revision+1,tasks:tasks.map(t=>({...t,dependencies:[...t.dependencies],resources:[...t.resources],acceptance:[...t.acceptance]}))};validatePlan(next);return next;
}
export interface CriterionEvidence extends Evidence {criterion:string}
export function progress(p:Plan,revision:string,evidence:readonly CriterionEvidence[]){
 let total=0,passed=0;
 for(const t of p.tasks)for(const criterion of new Set(t.acceptance)){
  total++;const records=evidence.filter(e=>e.revision===revision&&e.taskId===t.id&&e.criterion===criterion);
  if(records.length&&records.every(e=>e.verdict==="PASS"&&e.artifactIds.length>0))passed++;
 }
 return {total,passed,percent:total?100*passed/total:0};
}
export function kanban(tasks:readonly AgentTask[]):Record<TaskState,string[]>{
 const columns:Record<TaskState,string[]>={pending:[],running:[],succeeded:[],failed:[],blocked:[],cancelled:[]};
 for(const t of tasks)columns[t.state].push(t.id);return columns;
}
