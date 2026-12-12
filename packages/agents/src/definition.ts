import {profiles} from "./index.ts";
import type {Role} from "./index.ts";
import type {Route} from "../../providers/src/index.ts";
import type {Capability} from "../../policy/src/index.ts";
const caps:readonly Capability[]=["workspace.read","workspace.write","terminal.execute","browser.navigate","browser.interact","network.request","external.publish","spending.incur"];
const id=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_.-]{1,128}$/.test(s);
const model=(s:unknown):s is string=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=256&&!/[\x00-\x1f\x7f]/.test(s);
export interface AgentDefinition {id:string;missionId:string;role:Role;specialty:string;route:Route;capabilities:readonly Capability[];budgetMicros:number;tokenLimit:number}
export function defineAgent(input:AgentDefinition,limits:{missionId:string;routes:readonly Route[];capabilities:readonly Capability[];budgetMicros:number;tokenLimit:number}):AgentDefinition{
 const a=structuredClone(input),l=structuredClone(limits);
 const amount=(n:number)=>Number.isSafeInteger(n)&&n>=0;
 if(!id(a.id)||!id(a.missionId)||a.missionId!==l.missionId||!Object.hasOwn(profiles,a.role)||!(profiles[a.role] as readonly string[]).includes(a.specialty)||!id(a.route.providerId)||!model(a.route.modelId)||!l.routes.some(r=>r.providerId===a.route.providerId&&r.modelId===a.route.modelId))throw Error("Invalid agent identity or route");
 if(!Array.isArray(a.capabilities)||a.capabilities.length>caps.length||new Set(a.capabilities).size!==a.capabilities.length||a.capabilities.some(c=>!caps.includes(c)||!l.capabilities.includes(c)))throw Error("Agent capability denied");
 if(!amount(a.budgetMicros)||!amount(l.budgetMicros)||a.budgetMicros>l.budgetMicros||!amount(a.tokenLimit)||a.tokenLimit===0||!amount(l.tokenLimit)||a.tokenLimit>l.tokenLimit)throw Error("Invalid agent limits");
 if(a.budgetMicros>0&&!a.capabilities.includes("spending.incur"))throw Error("Spending capability required");
 return {id:a.id,missionId:a.missionId,role:a.role,specialty:a.specialty,route:{providerId:a.route.providerId,modelId:a.route.modelId},capabilities:[...a.capabilities],budgetMicros:a.budgetMicros,tokenLimit:a.tokenLimit};
}
