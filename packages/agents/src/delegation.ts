import {defineAgent} from "./definition.ts";
import type {AgentDefinition} from "./definition.ts";
import type {Registry,Route,Capability} from "../../providers/src/index.ts";
type Limits=Parameters<typeof defineAgent>[1];
type Node={agent:AgentDefinition;parentId:string|null;depth:number;remainingMicros:number;remainingTokens:number};
export class DelegationTree{
 private readonly nodes=new Map<string,Node>();
 private readonly limits:Limits;
 private readonly maxNodes:number;
 private readonly maxDepth:number;
 constructor(root:AgentDefinition,limits:Limits,maxNodes=32,maxDepth=3){
  if(!Number.isSafeInteger(maxNodes)||maxNodes<1||maxNodes>128||!Number.isSafeInteger(maxDepth)||maxDepth<0||maxDepth>8)throw Error("Invalid tree limits");
  this.limits=structuredClone(limits);this.maxNodes=maxNodes;this.maxDepth=maxDepth;
  const a=defineAgent(root,this.limits);this.nodes.set(a.id,{agent:a,parentId:null,depth:0,remainingMicros:a.budgetMicros,remainingTokens:a.tokenLimit});
 }
 delegate(parentId:string,input:AgentDefinition,routeGrant?:{registry:Registry;authorizedRoutes:readonly Route[];required:readonly Capability[]}){
  const p=this.nodes.get(parentId);
  if(!p||this.nodes.size>=this.maxNodes||p.depth>=this.maxDepth)throw Error("Delegation limit");
  const requested=structuredClone(input);
  let routes=[p.agent.route];
  if(routeGrant){
   const granted=structuredClone(routeGrant.authorizedRoutes),required=structuredClone(routeGrant.required);
   if(required.some(x=>!["text","vision","tools","stream"].includes(x)))throw Error("Invalid model capability");
   routes=this.limits.routes.filter(r=>granted.some(g=>g.providerId===r.providerId&&g.modelId===r.modelId));
   routeGrant.registry.resolve(requested.route.providerId,requested.route.modelId,["text",...required]);
  }
  const a=defineAgent(requested,{missionId:p.agent.missionId,routes,capabilities:p.agent.capabilities,budgetMicros:p.remainingMicros,tokenLimit:p.remainingTokens});
  if(this.nodes.has(a.id))throw Error("Duplicate agent");
  p.remainingMicros-=a.budgetMicros;p.remainingTokens-=a.tokenLimit;
  this.nodes.set(a.id,{agent:a,parentId,depth:p.depth+1,remainingMicros:a.budgetMicros,remainingTokens:a.tokenLimit});
  return structuredClone(a);
 }
 snapshot(){return structuredClone([...this.nodes.values()]);}
}
