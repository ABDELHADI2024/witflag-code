import {assessContinuity} from "./continuity.ts";
import type {ContinuityStore} from "./continuity-store.ts";
import type {ActionJournal} from "../../persistence/src/journal.ts";
import type {Registry,Capability,Route} from "../../providers/src/index.ts";
type Scope={workspaceId:string;missionId:string;revision:string;fingerprint:string};
export function inspectSession(scope:Scope,store:Pick<ContinuityStore,"load">,journal:Pick<ActionJournal,"uncertain">,registry:Registry,required:readonly Capability[],authorizedRoutes:readonly Route[]){
 const current=structuredClone(scope);
 const s=store.load(current.workspaceId,current.missionId);
 if(!s)return {status:"not_found" as const};
 const result=assessContinuity(s,current);
 if(result.status!=="eligible")return {status:"review_required" as const,reason:result.reason};
 // Journal is not scoped yet: conservatively block all sessions if any action is uncertain.
 if(journal.uncertain().length!==0)return {status:"review_required" as const,reason:"journal_uncertain"};
 if(!authorizedRoutes.some(r=>r.providerId===s.route.providerId&&r.modelId===s.route.modelId))return {status:"review_required" as const,reason:"route_not_authorized"};
 if(required.some(c=>!["text","vision","tools","stream"].includes(c)))throw Error("Invalid capability");
 try{registry.resolve(s.route.providerId,s.route.modelId,[...new Set<Capability>(["text",...required])]);}catch{return {status:"review_required" as const,reason:"model_unavailable"};}
 return {status:"ready_for_confirmation" as const,sequence:s.checkpoint.sequence,route:{...s.route},pending:[...result.pending],taskCounts:{total:s.checkpoint.tasks.length,succeeded:s.checkpoint.tasks.filter(t=>t.state==="succeeded").length},messageCount:s.messages.length};
}
