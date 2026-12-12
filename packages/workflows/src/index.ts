import {runMission} from "../../agents/src/index.ts";
import type {AgentTask} from "../../agents/src/index.ts";
import {validateGraph} from "../../core/src/index.ts";
import type {ToolRegistry,Tool} from "../../extensions/src/index.ts";
export interface Step {id:string;dependencies:readonly string[];toolId:string;args:unknown}
export interface Workflow {id:string;revision:number;steps:readonly Step[]}
export type Authorize=(tool:Tool,input:unknown)=>Promise<boolean>;
export async function runWorkflow(input:Workflow,registry:ToolRegistry,authorize:Authorize,signal:AbortSignal,approve:(workflow:Workflow)=>Promise<boolean>){
 const w=structuredClone(input);
 if(!/^[a-z][a-z0-9-]{0,63}$/.test(w.id)||!Number.isSafeInteger(w.revision)||w.revision<1||!w.steps.length||w.steps.length>64)throw Error("Invalid workflow");
 const tasks:AgentTask[]=w.steps.map(s=>({id:s.id,dependencies:s.dependencies,state:"pending",role:"executor",resources:[]}));
 validateGraph(tasks);
 if(w.steps.some(s=>!registry.list().some(t=>t.id===s.toolId)))throw Error("Unknown workflow tool");
 signal.throwIfAborted();
 if(!await approve(structuredClone(w)))throw Error("Workflow denied");
 signal.throwIfAborted();
 return runMission(tasks,{missionId:w.id,concurrency:1,approved:new Set(tasks.map(t=>t.id)),signal,execute:async(t,signal)=>{
  const s=w.steps.find(s=>s.id===t.id)!;
  await registry.call(s.toolId,s.args,authorize,signal);
 }});
}
export type HookEvent="mission.completed"|"test.failed"|"checkpoint.saved";
export interface Hook {id:string;event:HookEvent;workflowId:string}
export class HookEngine{
 private hooks=new Map<string,Hook>();private busy=false;
 register(h:Hook){
  if(!/^[a-z][a-z0-9-]{0,63}$/.test(h.id)||!["mission.completed","test.failed","checkpoint.saved"].includes(h.event)||!h.workflowId.trim()||this.hooks.has(h.id)||this.hooks.size>=32)throw Error("Invalid hook");
  this.hooks.set(h.id,{...h});
 }
 remove(id:string){this.hooks.delete(id);}
 async dispatch(event:HookEvent,depth:number,run:(workflowId:string)=>Promise<void>,signal:AbortSignal){
  if(depth!==0||this.busy)throw Error("Nested or concurrent hook dispatch denied");
  this.busy=true;const results:{id:string;status:"completed"|"failed"}[]=[];
  try{for(const h of [...this.hooks.values()].filter(h=>h.event===event)){
   signal.throwIfAborted();if(this.hooks.get(h.id)!==h)continue;
   try{await run(h.workflowId);results.push({id:h.id,status:"completed"});}catch{results.push({id:h.id,status:"failed"});}
  }return results;}finally{this.busy=false;}
 }
}
