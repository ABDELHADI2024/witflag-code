import * as path from "node:path";
import {safeRelative} from "./index.ts";
import {verifyProposal} from "./edit.ts";
import type {EditProposal} from "./edit.ts";
import type {Gateway} from "../../gateway/src/index.ts";
// Trusted host must provide durable journal and exclusive compare-and-replace.
// No unsafe default filesystem adapter is provided.
export interface WriteHost {
 approve(proposal:EditProposal):Promise<boolean>;
 checkpoint(proposal:EditProposal):Promise<string>;
 compareAndReplace(target:string,expected:string,replacement:string,signal:AbortSignal):Promise<void>;
 read(target:string,signal:AbortSignal):Promise<string>;
}
export async function applyEdit(gateway:Gateway,host:WriteHost,root:string,actor:string,input:EditProposal,signal:AbortSignal){
 const p=structuredClone(input);
 if(!path.isAbsolute(root)||!safeRelative(p.path)||!verifyProposal(p,p.before))throw Error("Invalid edit");
 const target=path.join(root,p.path);
 return gateway.execute({actor,toolId:"native.write",request:{capability:"workspace.write",target},costMicros:0},async(_,signal)=>{
  if(!await host.approve(structuredClone(p)))throw Error("Edit denied");
  signal.throwIfAborted();
  if(!verifyProposal(p,await host.read(target,signal)))throw Error("Edit conflict");
  const checkpoint=await host.checkpoint(structuredClone(p));
  if(typeof checkpoint!=="string"||!checkpoint.trim())throw Error("Checkpoint missing");
  signal.throwIfAborted();
  await host.compareAndReplace(target,p.before,p.after,signal);
  if(await host.read(target,signal)!==p.after)throw Error("Write verification failed; reconcile checkpoint");
  return {checkpoint,status:"verified" as const};
 },signal);
}
