import {createMemory,verifyMemory,memoryScope} from "./memory.ts";
import type {MemoryRecord} from "./memory.ts";
type Evidence={incidentId:string;decisionId:string;revision:string;evidenceId:string};
type Lesson={incidentId:string;decisionId:string;status:"proposed"|"verified";evidenceId?:string};
export class ExperienceHistory{
 #workspace:string;
 #records=new Map<string,MemoryRecord>();
 #codes=new Map<string,string>();
 #lessons=new Map<string,Lesson>();
 #bytes=0;
 constructor(workspaceId:string){this.#workspace=memoryScope({workspaceId,visibility:"project"}).workspaceId;}
 add(input:MemoryRecord,code?:string){
  if(!verifyMemory(input))throw Error("Invalid record");
  const r=createMemory(input),bytes=Buffer.byteLength(JSON.stringify(r));
  if(r.scope.visibility!=="project"||r.scope.workspaceId!==this.#workspace||!["incident","decision"].includes(r.kind)||this.#records.has(r.id)||this.#records.size>=256||this.#bytes+bytes>1048576)throw Error("Invalid history record");
  if(r.kind==="incident"?(typeof code!=="string"||!/^[A-Z0-9_-]{1,64}$/.test(code)):code!==undefined)throw Error("Invalid incident code");
  this.#records.set(r.id,r);this.#bytes+=bytes;if(code!==undefined)this.#codes.set(r.id,code);
 }
 propose(incidentId:string,decisionId:string){
  const i=this.#records.get(incidentId),d=this.#records.get(decisionId);
  if(i?.kind!=="incident"||d?.kind!=="decision"||this.#lessons.has(incidentId))throw Error("Invalid lesson");
  this.#lessons.set(incidentId,{incidentId,decisionId,status:"proposed"});
 }
 verify(input:Evidence,check:(e:Evidence,incident:MemoryRecord,decision:MemoryRecord)=>boolean){
  const e={incidentId:input.incidentId,decisionId:input.decisionId,revision:input.revision,evidenceId:input.evidenceId};
  const l=this.#lessons.get(e.incidentId),i=this.#records.get(e.incidentId),d=this.#records.get(e.decisionId);
  if(!l||l.status!=="proposed"||l.decisionId!==e.decisionId||!i||!d||d.revision!==e.revision||typeof e.evidenceId!=="string"||!/^[A-Za-z0-9_.-]{1,128}$/.test(e.evidenceId))throw Error("Invalid evidence");
  if(check(structuredClone(e),structuredClone(i),structuredClone(d))!==true)throw Error("Evidence rejected");
  if(this.#lessons.get(e.incidentId)!==l)throw Error("Lesson changed");
  this.#lessons.set(e.incidentId,{...l,status:"verified",evidenceId:e.evidenceId});
 }
 recurring(code:string){
  if(typeof code!=="string"||!/^[A-Z0-9_-]{1,64}$/.test(code))throw Error("Invalid incident code");
  return structuredClone([...this.#codes].filter(([,c])=>c===code).map(([id])=>({incident:this.#records.get(id)!,lesson:this.#lessons.get(id),decision:this.#records.get(this.#lessons.get(id)?.decisionId??"")})));
 }
}
