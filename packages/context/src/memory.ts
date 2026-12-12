import {createHash} from "node:crypto";
export type MemoryScope={workspaceId:string;visibility:"agent"|"mission"|"project";missionId?:string;agentId?:string};
export type MemoryInput={id:string;scope:MemoryScope;kind:"fact"|"decision"|"incident"|"summary";revision:string;sourceId:string;text:string;createdAt:number};
export type MemoryRecord=MemoryInput&{sha256:string;trust:"untrusted"};
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_.-]{1,128}$/.test(v);
export function memoryScope(s:MemoryScope):MemoryScope{
 if(!id(s.workspaceId))throw Error("Invalid workspace");
 if(s.visibility==="project"&&s.missionId===undefined&&s.agentId===undefined)return {workspaceId:s.workspaceId,visibility:s.visibility};
 if(s.visibility==="mission"&&id(s.missionId)&&s.agentId===undefined)return {workspaceId:s.workspaceId,visibility:s.visibility,missionId:s.missionId};
 if(s.visibility==="agent"&&id(s.missionId)&&id(s.agentId))return {workspaceId:s.workspaceId,visibility:s.visibility,missionId:s.missionId,agentId:s.agentId};
 throw Error("Invalid memory scope");
}
export function createMemory(i:MemoryInput):MemoryRecord{
 const scope=memoryScope(i.scope);
 if(!id(i.id)||!id(i.sourceId)||typeof i.revision!=="string"||!i.revision.trim()||Buffer.byteLength(i.revision)>512||!["fact","decision","incident","summary"].includes(i.kind)||typeof i.text!=="string"||!i.text.trim()||Buffer.byteLength(i.text)>16384||!Number.isSafeInteger(i.createdAt)||i.createdAt<0)throw Error("Invalid memory record");
 const record:MemoryInput={id:i.id,scope,kind:i.kind,revision:i.revision,sourceId:i.sourceId,text:i.text,createdAt:i.createdAt};
 return {...record,sha256:createHash("sha256").update(JSON.stringify(record)).digest("hex"),trust:"untrusted"};
}
export function verifyMemory(record:MemoryRecord):boolean{
 try{return record.trust==="untrusted"&&createMemory(record).sha256===record.sha256;}catch{return false;}
}
