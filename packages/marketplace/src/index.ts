import {createHash} from "node:crypto";
export interface Candidate {id:string;version:string;kind:"skill"|"plugin";source:string;revision:string;sha256:string;license:string}
export class Marketplace{
 private entries=new Map<string,Candidate>();
 add(input:Candidate){
  const c={id:input.id,version:input.version,kind:input.kind,source:input.source,revision:input.revision,sha256:input.sha256,license:input.license};
  if(!/^[a-z][a-z0-9-]{0,63}$/.test(c.id)||!/^\d+\.\d+\.\d+$/.test(c.version)||!["skill","plugin"].includes(c.kind)||!c.source.trim()||c.source.length>2048||!c.revision.trim()||c.revision.length>128||!/^[a-f0-9]{64}$/.test(c.sha256)||!c.license.trim()||c.license.length>128)throw Error("Invalid candidate");
  const key=c.id+"@"+c.version;if(this.entries.has(key)||this.entries.size>=1000)throw Error("Duplicate or catalog full");this.entries.set(key,c);
 }
 list(query=""){return [...this.entries.values()].filter(c=>c.id.includes(query.toLowerCase())).map(c=>({...c}));}
 async stage(id:string,version:string,bytes:Uint8Array,approve:(candidate:Candidate)=>Promise<boolean>,signal:AbortSignal){
  const c=this.entries.get(id+"@"+version);if(!c||bytes.byteLength>5*1024*1024)throw Error("Unknown or oversized candidate");
  const copy=Uint8Array.from(bytes);if(createHash("sha256").update(copy).digest("hex")!==c.sha256)throw Error("Integrity mismatch");
  signal.throwIfAborted();if(!await approve({...c}))throw Error("Import denied");signal.throwIfAborted();
  return {candidate:{...c},bytes:copy,status:"staged" as const};
 }
}
