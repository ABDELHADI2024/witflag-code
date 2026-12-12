import {readyTasks} from "../../core/src/index.ts";
import {profiles} from "./index.ts";
import type {AgentTask} from "./index.ts";
import type {AgentDefinition} from "./definition.ts";
import type {Capability} from "../../policy/src/index.ts";
type Candidate={agent:AgentDefinition;available:boolean;remainingMicros:number;remainingTokens:number};
type Requirement={taskId:string;specialty?:string;capabilities:readonly Capability[];costMicros:number;tokens:number};
const amount=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function suggestAssignments(missionId:string,tasks:readonly AgentTask[],requirements:readonly Requirement[],candidates:readonly Candidate[],approved:readonly string[]){
 const t=structuredClone(tasks),q=structuredClone(requirements),c=structuredClone(candidates),allowed=new Set(approved);
 if(t.length>1000||c.length>128||q.length!==t.length||new Set(q.map(x=>x.taskId)).size!==q.length||new Set(c.map(x=>x.agent.id)).size!==c.length)throw Error("Invalid assignment inputs");
 const byId=new Map(q.map(x=>[x.taskId,x]));
 for(const job of t){const x=byId.get(job.id);if(!x||!Object.hasOwn(profiles,job.role)||!amount(x.costMicros)||!amount(x.tokens)||x.tokens===0||(x.specialty!==undefined&&!(profiles[job.role] as readonly string[]).includes(x.specialty)))throw Error("Invalid task requirement");}
 for(const x of c){if(!amount(x.remainingMicros)||!amount(x.remainingTokens)||!amount(x.agent.budgetMicros)||!amount(x.agent.tokenLimit)||x.remainingMicros>x.agent.budgetMicros||x.remainingTokens>x.agent.tokenLimit)throw Error("Invalid candidate resources");}
 const used=new Set<string>(),resources=new Set(t.filter(x=>x.state==="running").flatMap(x=>[...x.resources]));
 const assignments:{taskId:string;agentId:string}[]=[];
 for(const job of readyTasks(t)){
  if(!allowed.has(job.id)||job.resources.some(x=>resources.has(x)))continue;
  const req=byId.get(job.id)!;
  const eligible=c.filter(x=>x.available===true&&!used.has(x.agent.id)&&x.agent.missionId===missionId&&x.agent.role===job.role&&(req.specialty===undefined||x.agent.specialty===req.specialty)&&req.capabilities.every(p=>x.agent.capabilities.includes(p))&&(req.costMicros===0||x.agent.capabilities.includes("spending.incur"))&&x.remainingMicros>=req.costMicros&&x.remainingTokens>=req.tokens);
  eligible.sort((a,b)=>b.remainingTokens-a.remainingTokens||(a.agent.id<b.agent.id?-1:a.agent.id>b.agent.id?1:0));
  if(!eligible.length)continue;
  const agentId=eligible[0].agent.id;used.add(agentId);for(const resource of job.resources)resources.add(resource);assignments.push({taskId:job.id,agentId});
 }
 return assignments;
}
