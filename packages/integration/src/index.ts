import {runMission} from "../../agents/src/index.ts";
import {approvedIds} from "../../missions/src/index.ts";
import type {Plan,Approval} from "../../missions/src/index.ts";
import {chooseRoute} from "../../providers/src/index.ts";
import type {Registry,Route,Request} from "../../providers/src/index.ts";
export interface Host {
 registry:Registry;routes:readonly Route[];authorizedProviders:ReadonlySet<string>;
 authorize:(route:Route,request:Request,taskId:string)=>Promise<boolean>;
 saveDraft:(taskId:string,text:string)=>Promise<void>;
}
export async function runDraftMission(plan:Plan,approval:Approval,host:Host,signal:AbortSignal){
 const snapshot=structuredClone(plan);
 const approved=approvedIds(snapshot,structuredClone(approval));
 return runMission(snapshot.tasks,{missionId:snapshot.missionId,approved,signal,concurrency:1,execute:async(task,signal)=>{
  const spec=snapshot.tasks.find(t=>t.id===task.id)!;
  if(spec.risk!=="routine")throw Error("Sensitive task not supported");
  const route=chooseRoute(host.registry,host.routes,["text","stream"],host.authorizedProviders);
  const request:Request={modelId:route.modelId,signal,messages:[{role:"system",content:"Produce a text draft only. No tools are available. Do not claim actions or tests were executed."},{role:"user",content:JSON.stringify({goal:snapshot.goal,role:spec.role,title:spec.title,acceptance:spec.acceptance})}]};
  signal.throwIfAborted();
  if(!await host.authorize(route,request,task.id))throw Error("Provider request denied");
  signal.throwIfAborted();
  const provider=host.registry.resolve(route.providerId,route.modelId,["text","stream"]);
  let text="",done=false;
  for await(const event of provider.stream(request)){
   signal.throwIfAborted();
   if(event.type==="text"){text+=event.text;if(text.length>100000)throw Error("Draft limit exceeded");}
   if(event.type==="done"){done=true;break;}
  }
  if(!done||!text.trim())throw Error("Incomplete draft");
  signal.throwIfAborted();await host.saveDraft(task.id,text);
 }});
}

export {runChat} from "./chat.ts";
