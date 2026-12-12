import {prepareTransfer} from "./context-transfer.ts";
import type {TransferHost} from "./context-transfer.ts";
import {snapshotContinuity,assessContinuity} from "./continuity.ts";
import type {ContinuitySnapshot} from "./continuity.ts";
import type {ContinuityStore} from "./continuity-store.ts";
import type {Registry,Route,Capability} from "../../providers/src/index.ts";
type Scope={workspaceId:string;missionId:string;revision:string;fingerprint:string};
export async function switchModel(input:{scope:Scope;expectedSequence:number;destination:Route;required:readonly Capability[];maxTransferBytes?:number},store:Pick<ContinuityStore,"load"|"save">,registry:Registry,host:TransferHost&{currentScope():Scope;isIdle():boolean},signal:AbortSignal){
 const request=structuredClone(input);
 signal.throwIfAborted();
 if(host.isIdle()!==true)throw Error("Mission busy");
 const s=store.load(request.scope.workspaceId,request.scope.missionId);
 if(!s||s.checkpoint.sequence!==request.expectedSequence)throw Error("Stale checkpoint");
 if(s.route.providerId===request.destination.providerId&&s.route.modelId===request.destination.modelId)throw Error("Model unchanged");
 const prepared=await prepareTransfer(s,request.scope,request.destination,request.required,registry,host,signal,request.maxTransferBytes??64000);
 signal.throwIfAborted();
 if(host.isIdle()!==true||assessContinuity(s,host.currentScope()).status!=="eligible")throw Error("Mission changed");
 const latest=store.load(request.scope.workspaceId,request.scope.missionId);
 if(!latest||JSON.stringify(snapshotContinuity(latest))!==JSON.stringify(snapshotContinuity(s)))throw Error("Stale checkpoint");
 const next=snapshotContinuity({...s,route:prepared.destination,checkpoint:{...s.checkpoint,sequence:s.checkpoint.sequence+1}});
 store.save(next);
 return {status:"selected" as const,route:{...next.route},sequence:next.checkpoint.sequence,transferSha256:prepared.sha256};
}
