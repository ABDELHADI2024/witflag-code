import {runParallel} from "./parallel.ts";
import {verifyIndependent} from "./verification.ts";
type Inputs=Parameters<typeof runParallel>;
type Scope=Parameters<typeof verifyIndependent>[0];
type Reviews=Parameters<typeof verifyIndependent>[2];
type Job=Parameters<Inputs[7]>[0];
export async function runVerified(missionId:string,tasks:Inputs[1],requirements:Inputs[2],candidates:Inputs[3],approved:Inputs[4],concurrency:number,signal:AbortSignal,scopes:readonly Omit<Scope,"producerId"|"missionId">[],execute:Inputs[7],review:(job:Job,scope:Scope,signal:AbortSignal)=>Promise<Reviews>){
 const plans=structuredClone(scopes),agents=structuredClone(candidates.map(c=>c.agent));
 if(plans.length!==tasks.length||new Set(plans.map(p=>p.taskId)).size!==plans.length||tasks.some(t=>!plans.some(p=>p.taskId===t.id))||tasks.some(t=>t.state!=="pending"))throw Error("Invalid verification coverage");
 const verification:{taskId:string;verdict:string}[]=[];
 const result=await runParallel(missionId,tasks,requirements,candidates,approved,concurrency,signal,async(job,s)=>{
  const scope={...plans.find(p=>p.taskId===job.task.id)!,missionId,producerId:job.agentId};
  await execute(structuredClone(job),s);s.throwIfAborted();
  const reviews=await review(structuredClone(job),structuredClone(scope),s);s.throwIfAborted();
  const v=verifyIndependent(scope,agents,reviews);
  verification.push({taskId:job.task.id,verdict:v.verdict});
  if(v.verdict!=="PASS")throw Error("Independent verification required");
 });
 return {...result,verification};
}
