import {createHash,randomUUID} from "node:crypto";
export interface Manifest {id:string;revision:string;taskId:string;kind:"log"|"screenshot"|"result";createdAt:string;tool:string;sha256:string;bytes:number}
export function redactLog(text:string):string{return text.replace(/(authorization\s*:\s*(?:bearer|basic)\s+)\S+/gi,"$1[REDACTED]").replace(/((?:api[_-]?key|password|token|secret)\s*[:=]\s*)[^\s,;]+/gi,"$1[REDACTED]");}
export function createArtifact(input:{revision:string;taskId:string;kind:Manifest["kind"];tool:string;data:Uint8Array}):{manifest:Manifest;data:Uint8Array}{
 if(!input.revision.trim()||!input.taskId.trim()||!input.tool.trim()||!["log","screenshot","result"].includes(input.kind)||input.data.byteLength>10*1024*1024)throw Error("Invalid artifact");
 const data=input.kind==="log"?new TextEncoder().encode(redactLog(new TextDecoder().decode(input.data))):Uint8Array.from(input.data);
 return {manifest:{id:randomUUID(),revision:input.revision,taskId:input.taskId,kind:input.kind,tool:input.tool,createdAt:new Date().toISOString(),sha256:createHash("sha256").update(data).digest("hex"),bytes:data.byteLength},data};
}
export function verifyArtifact(m:Manifest,data:Uint8Array):boolean{return m.bytes===data.byteLength&&m.sha256===createHash("sha256").update(data).digest("hex");}
