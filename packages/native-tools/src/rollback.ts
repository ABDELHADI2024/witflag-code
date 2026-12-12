import {randomUUID} from "node:crypto";
import {verifyProposal} from "./edit.ts";
import type {EditProposal} from "./edit.ts";
export function diffSummary(p:EditProposal){
 if(!verifyProposal(p,p.before))throw Error("Invalid proposal");
 const a=p.before.split("\n"),b=p.after.split("\n");let start=0,end=0;
 while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
 while(end<Math.min(a.length,b.length)-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 return {startLine:start+1,removed:a.slice(start,a.length-end),added:b.slice(start,b.length-end)};
}
export interface Checkpoint {id:string;workspaceId:string;missionId:string;proposal:EditProposal}
export class EditHistory{
 private entries=new Map<string,Checkpoint>();
 record(workspaceId:string,missionId:string,proposal:EditProposal){
  const p=structuredClone(proposal);
  if(!workspaceId.trim()||!missionId.trim()||!verifyProposal(p,p.before)||this.entries.size>=32)throw Error("Invalid checkpoint or history full");
  const id=randomUUID();this.entries.set(id,{id,workspaceId,missionId,proposal:p});return id;
 }
 prepareRollback(id:string,workspaceId:string,current:string):EditProposal{
  const c=this.entries.get(id);if(!c||c.workspaceId!==workspaceId)throw Error("Unknown checkpoint");
  const p=c.proposal;
  const reverse={path:p.path,before:p.after,after:p.before,beforeHash:p.afterHash,afterHash:p.beforeHash};
  if(!verifyProposal(reverse,current))throw Error("Rollback conflict");
  return reverse;
 }
 list(workspaceId:string){return [...this.entries.values()].filter(c=>c.workspaceId===workspaceId).map(c=>({id:c.id,missionId:c.missionId,path:c.proposal.path,beforeHash:c.proposal.beforeHash,afterHash:c.proposal.afterHash}));}
}
