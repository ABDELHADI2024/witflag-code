import {assess} from "../../testing/src/index.ts";
import type {TestPlan,Execution,Verdict} from "../../testing/src/index.ts";
import type {AgentDefinition} from "./definition.ts";
type Review={plan:TestPlan;run?:Execution;reviewerId:string};
type Scope={missionId:string;taskId:string;revision:string;producerId:string;plans:readonly TestPlan[];reviewerIds:readonly string[]};
export function verifyIndependent(scope:Scope,agents:readonly AgentDefinition[],reviews:readonly Review[]){
 const s=structuredClone(scope),a=structuredClone(agents),r=structuredClone(reviews);
 if(!s.missionId.trim()||!s.taskId.trim()||!s.revision.trim()||s.plans.length<1||s.plans.length>128||a.length>128||r.length>s.plans.length||new Set(a.map(x=>x.id)).size!==a.length||new Set(s.plans.map(x=>x.id)).size!==s.plans.length||new Set(r.map(x=>x.plan.id)).size!==r.length||s.plans.some(p=>p.taskId!==s.taskId||p.revision!==s.revision)||r.some(x=>!s.plans.some(p=>p.id===x.plan.id)))throw Error("Invalid review scope");
 if(!a.some(x=>x.id===s.producerId&&x.missionId===s.missionId))throw Error("Unknown producer");
 const results=s.plans.map(p=>{
  const review=r.find(x=>x.plan.id===p.id);
  let verdict:Verdict="NOT_RUN";
  if(review){
   const reviewer=a.find(x=>x.id===review.reviewerId);
   if(!reviewer||reviewer.id===s.producerId||reviewer.missionId!==s.missionId||!s.reviewerIds.includes(reviewer.id)||!["tester","reviewer"].includes(reviewer.role))verdict="BLOCKED";
   else verdict=assess(p,review.run);
  }
  return {testId:p.id,verdict};
 });
 return {taskId:s.taskId,revision:s.revision,results,verdict:results.every(x=>x.verdict==="PASS")?"PASS":results.some(x=>x.verdict==="FAIL")?"FAIL":results.some(x=>x.verdict==="BLOCKED")?"BLOCKED":"NOT_RUN"};
}
