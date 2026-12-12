import {createMemory,memoryScope} from "./memory.ts";
import type {MemoryInput,MemoryRecord,MemoryScope} from "./memory.ts";
type Owner={workspaceId:string;missionId:string;agentId:string};
type Entry=Omit<MemoryInput,"scope">;
export class AgentMemory{
 #scope:MemoryScope;
 #records=new Map<string,MemoryRecord>();
 #capacity:number;
 #maxBytes:number;
 #used=0;
 constructor(owner:Owner,capacity=128,maxBytes=262144){
  this.#scope=memoryScope({visibility:"agent",workspaceId:owner.workspaceId,missionId:owner.missionId,agentId:owner.agentId});
  if(!Number.isSafeInteger(capacity)||capacity<1||capacity>1024||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>4194304)throw Error("Invalid memory limits");
  this.#capacity=capacity;this.#maxBytes=maxBytes;
 }
 #check(owner:Owner){
  if(owner.workspaceId!==this.#scope.workspaceId||owner.missionId!==this.#scope.missionId||owner.agentId!==this.#scope.agentId)throw Error("Memory access denied");
 }
 append(owner:Owner,input:Entry):MemoryRecord{
  this.#check(owner);
  const record=createMemory({...input,scope:this.#scope});
  const bytes=Buffer.byteLength(JSON.stringify(record));
  if(this.#records.has(record.id)||this.#records.size>=this.#capacity||this.#used+bytes>this.#maxBytes)throw Error("Memory duplicate or capacity exceeded");
  this.#records.set(record.id,record);this.#used+=bytes;
  return structuredClone(record);
 }
 read(owner:Owner,id:string):MemoryRecord|undefined{
  this.#check(owner);const record=this.#records.get(id);return record?structuredClone(record):undefined;
 }
 list(owner:Owner,revision:string):MemoryRecord[]{
  this.#check(owner);
  if(typeof revision!=="string"||!revision.trim()||Buffer.byteLength(revision)>512)throw Error("Invalid revision");
  return structuredClone([...this.#records.values()].filter(r=>r.revision===revision));
 }
}
