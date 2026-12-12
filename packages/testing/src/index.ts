import type {Manifest} from "../../artifacts/src/index.ts";
import {verifyArtifact} from "../../artifacts/src/index.ts";
export type Verdict="PASS"|"FAIL"|"BLOCKED"|"NOT_RUN"|"STATIC_REVIEW_ONLY";
export interface TestPlan {id:string;taskId:string;revision:string;kind:"unit"|"integration"|"e2e"|"regression"|"security"|"performance"|"accessibility";assertions:readonly string[]}
export interface Execution {revision:string;testId:string;exitCode:number|null;timedOut:boolean;assertions:readonly {id:string;passed:boolean}[];artifacts:readonly {manifest:Manifest;data:Uint8Array}[]}
export function assess(plan:TestPlan,run?:Execution):Verdict{
 if(!run)return "NOT_RUN";
 if(run.revision!==plan.revision||run.testId!==plan.id)return "BLOCKED";
 if(run.timedOut||run.exitCode!==0)return "FAIL";
 if(!plan.assertions.length||new Set(plan.assertions).size!==plan.assertions.length)return "BLOCKED";
 if(run.assertions.some(a=>a.passed!==true))return "FAIL";
 if(run.assertions.length!==plan.assertions.length||new Set(run.assertions.map(a=>a.id)).size!==plan.assertions.length||!plan.assertions.every(id=>run.assertions.some(a=>a.id===id)))return "BLOCKED";
 if(!run.artifacts.some(a=>a.manifest.kind==="result")||!run.artifacts.every(a=>a.manifest.revision===plan.revision&&a.manifest.taskId===plan.taskId&&verifyArtifact(a.manifest,a.data)))return "BLOCKED";
 return "PASS";
}
export function summarize(results:readonly {id:string;verdict:Verdict}[]){
 const counts:Record<Verdict,number>={PASS:0,FAIL:0,BLOCKED:0,NOT_RUN:0,STATIC_REVIEW_ONLY:0};
 for(const r of results)counts[r.verdict]++;
 return {total:results.length,counts,passRate:results.length?counts.PASS/results.length:0};
}
export function reportJson(revision:string,results:readonly {id:string;verdict:Verdict}[]):string{return JSON.stringify({revision,...summarize(results),results},null,2);}
