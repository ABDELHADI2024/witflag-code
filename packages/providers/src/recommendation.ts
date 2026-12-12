import type {Registry,Route,Capability} from "./index.ts";
export interface Candidate extends Route{
 observedAt:number; availability:"ready"|"limited"|"unknown"; quotaTokens:number|null;
 contextTokens:number; estimatedCostMicros:number|null; quality:number; preference:number;
}
export function recommendModels(registry:Registry,candidates:readonly Candidate[],options:{required:readonly Capability[];authorizedRoutes:readonly Route[];excludedRoutes:readonly Route[];now:number;maxAgeMs:number;requiredTokens:number;budgetMicros:number;preferFree:boolean}){
 const o=structuredClone(options);
 const integer=(v:number,min:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 if(!integer(o.now,0)||!integer(o.maxAgeMs,1,3600000)||!integer(o.requiredTokens,1)||!integer(o.budgetMicros,0)||candidates.length>256||o.authorizedRoutes.length>256||o.excludedRoutes.length>256||typeof o.preferFree!=="boolean"||o.required.some(c=>!["text","vision","tools","stream"].includes(c)))throw Error("Invalid recommendation limits");
 const key=(r:Route)=>JSON.stringify([r.providerId,r.modelId]);
 const allowed=new Set(o.authorizedRoutes.map(key)),excluded=new Set(o.excludedRoutes.map(key)),seen=new Set<string>();
 const eligible:{route:Route;estimatedCostMicros:number;quality:number;preference:number}[]=[];
 for(const c of structuredClone(candidates)){
  const k=key(c);if(seen.has(k))throw Error("Duplicate candidate");seen.add(k);
  if(!allowed.has(k)||excluded.has(k)||c.availability!=="ready"||!integer(c.observedAt,0,o.now)||o.now-c.observedAt>o.maxAgeMs||!integer(c.contextTokens,o.requiredTokens)||c.quotaTokens===null||!integer(c.quotaTokens,o.requiredTokens)||c.estimatedCostMicros===null||!integer(c.estimatedCostMicros,0,o.budgetMicros)||!integer(c.quality,0,100)||!integer(c.preference,0,100))continue;
  try{registry.resolve(c.providerId,c.modelId,[...new Set<Capability>(["text",...o.required])]);}catch{continue;}
  eligible.push({route:{providerId:c.providerId,modelId:c.modelId},estimatedCostMicros:c.estimatedCostMicros,quality:c.quality,preference:c.preference});
 }
 return eligible.sort((a,b)=>(o.preferFree?Number(b.estimatedCostMicros===0)-Number(a.estimatedCostMicros===0):0)||b.quality-a.quality||b.preference-a.preference||a.estimatedCostMicros-b.estimatedCostMicros||(key(a.route)<key(b.route)?-1:key(a.route)>key(b.route)?1:0));
}
