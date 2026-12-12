import {suggestAssignments} from "./assignment.ts";
import {blockedTasks,transition} from "../../core/src/index.ts";
import type {AgentTask} from "./index.ts";
type Inputs=Parameters<typeof suggestAssignments>;
type Job={task:AgentTask;agentId:string;requirement:Inputs[2][number]};
export async function runParallel(missionId:string,input:Inputs[1],requirements:Inputs[2],candidates:Inputs[3],approved:Inputs[4],concurrency:number,signal:AbortSignal,execute:(job:Job,signal:AbortSignal)=>Promise<void>){
 if(!Number.isSafeInteger(concurrency)||concurrency<1||concurrency>32)throw Error("Invalid concurrency");
 const tasks=structuredClone([...input]),req=structuredClone(requirements),agents=structuredClone([...candidates]),allow=structuredClone(approved);
 if(tasks.some(t=>t.state==="running"||t.resources.some(r=>!r.trim())))throw Error("Invalid initial task");
 suggestAssignments(missionId,tasks,req,agents,allow);
 const active=new Map<string,Promise<void>>();
 const events:{taskId:string;agentId:string;state:string}[]=[];
 while(true){
  if(signal.aborted){for(const t of tasks)if(t.state==="pending")Object.assign(t,transition(t,"cancelled"));}
  else{
   for(const t of blockedTasks(tasks))Object.assign(t,transition(t,"blocked"));
   const batch=suggestAssignments(missionId,tasks,req,agents,allow).slice(0,concurrency-active.size);
   for(const a of batch){
    const t=tasks.find(t=>t.id===a.taskId)!;
    const c=agents.find(c=>c.agent.id===a.agentId)!;
    const q=req.find(q=>q.taskId===t.id)!;
    c.available=false;c.remainingMicros-=q.costMicros;c.remainingTokens-=q.tokens;
    Object.assign(t,transition(t,"running"));events.push({...a,state:"running"});
    const job=structuredClone({task:t,agentId:a.agentId,requirement:q});
    const p=Promise.resolve().then(()=>{signal.throwIfAborted();return execute(job,signal);}).then(()=>signal.aborted?"cancelled" as const:"succeeded" as const,()=>signal.aborted?"cancelled" as const:"failed" as const).then(state=>{Object.assign(t,transition(t,state));events.push({...a,state});}).finally(()=>{c.available=true;active.delete(t.id);});
    active.set(t.id,p);
   }
  }
  if(!active.size)break;
  await Promise.race(active.values());
 }
 return {tasks,events,candidates:agents};
}
