import {createMemory,memoryScope,verifyMemory} from "./memory.ts";
import type {MemoryRecord,MemoryScope} from "./memory.ts";
type Actor={workspaceId:string;missionId:string;agentId:string};
type Grant={actor:Actor;source:MemoryRecord;destination:MemoryRecord};
type Authorize=(grant:Grant)=>boolean;
export class SharedMemory{
 #scope:MemoryScope;
 #members:Set<string>;
 #records=new Map<string,MemoryRecord>();
 #bytes=0;
 #authorize:Authorize;
 constructor(workspaceId:string,missionId:string,members:readonly string[],authorize:Authorize){
  this.#scope=memoryScope({workspaceId,missionId,visibility:"mission"});
  if(members.length<1||members.length>128||new Set(members).size!==members.length||members.some(x=>typeof x!=="string"||!/^[A-Za-z0-9_.-]{1,128}$/.test(x)))throw Error("Invalid members");
  this.#members=new Set(members);this.#authorize=authorize;
 }
 #check(actor:Actor){
  if(actor.workspaceId!==this.#scope.workspaceId||actor.missionId!==this.#scope.missionId||!this.#members.has(actor.agentId))throw Error("Shared memory access denied");
 }
 share(actor:Actor,source:MemoryRecord,id:string):MemoryRecord{
  const a={workspaceId:actor.workspaceId,missionId:actor.missionId,agentId:actor.agentId};
  this.#check(a);
  if(!verifyMemory(source)||source.scope.visibility!=="agent"||source.scope.workspaceId!==a.workspaceId||source.scope.missionId!==a.missionId||source.scope.agentId!==a.agentId)throw Error("Invalid source");
  const canonical=createMemory(source);
  const destination=createMemory({...canonical,id,scope:this.#scope,sourceId:canonical.id});
  const bytes=Buffer.byteLength(JSON.stringify(destination));
  if(this.#authorize(structuredClone({actor:a,source:canonical,destination}))!==true)throw Error("Share denied");
  if(this.#records.has(id)||this.#records.size>=256||this.#bytes+bytes>1048576)throw Error("Shared memory capacity or duplicate");
  this.#records.set(id,destination);this.#bytes+=bytes;
  return structuredClone(destination);
 }
 list(actor:Actor,revision:string):MemoryRecord[]{
  this.#check(actor);
  if(typeof revision!=="string"||!revision.trim()||Buffer.byteLength(revision)>512)throw Error("Invalid revision");
  return structuredClone([...this.#records.values()].filter(r=>r.revision===revision));
 }
}
