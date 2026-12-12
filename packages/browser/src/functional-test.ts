import {browserScope} from "./session-contract.ts";
import type {BrowserScope} from "./session-contract.ts";
import {assess} from "../../testing/src/index.ts";
import type {TestPlan,Execution,Verdict} from "../../testing/src/index.ts";
type Scenario={scope:BrowserScope;plan:TestPlan;roleId:string;steps:readonly {id:string;assertionId:string}[]};
type Run={scope:BrowserScope;roleId:string;execution:Execution;completedSteps:readonly string[]};
const validId=(s:string)=>typeof s==="string"&&/^[A-Za-z0-9_.-]{1,128}$/.test(s);
export function assessFunctional(s:Scenario,run?:Run):Verdict{
 const scope=browserScope(s.scope);
 if(!validId(s.roleId)||!validId(s.plan.id)||!validId(s.plan.taskId)||s.plan.kind!=="e2e"||typeof s.plan.revision!=="string"||!s.plan.revision.trim()||Buffer.byteLength(s.plan.revision)>512||s.steps.length<1||s.steps.length>64||s.plan.assertions.length!==s.steps.length)return "BLOCKED";
 const ids=s.steps.map(x=>x.id), assertions=s.steps.map(x=>x.assertionId);
 if(!ids.every(validId)||!assertions.every(validId)||new Set(ids).size!==ids.length||new Set(assertions).size!==assertions.length||!assertions.every(id=>s.plan.assertions.includes(id)))return "BLOCKED";
 if(!run)return "NOT_RUN";
 if(JSON.stringify(browserScope(run.scope))!==JSON.stringify(scope)||run.roleId!==s.roleId||run.completedSteps.length>ids.length||!run.completedSteps.every((id,i)=>id===ids[i]))return "BLOCKED";
 const verdict=assess(s.plan,run.execution);
 if(verdict==="PASS"&&run.completedSteps.length!==ids.length)return "BLOCKED";
 return verdict;
}
