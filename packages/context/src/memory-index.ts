import {createMemory,memoryScope,verifyMemory} from "./memory.ts";
import type {MemoryRecord,MemoryScope} from "./memory.ts";
export function memoryTerms(text:string):string[]{
 if(typeof text!=="string"||Buffer.byteLength(text)>16384)throw Error("Invalid index text");
 return [...new Set(text.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])].filter(t=>t.length<=128);
}
export class MemoryIndex{
 #scope:string;
 #revision:string;
 #records=new Map<string,MemoryRecord>();
 #terms=new Map<string,Set<string>>();
 #bytes=0;
 constructor(scope:MemoryScope,revision:string){
  this.#scope=JSON.stringify(memoryScope(scope));
  if(typeof revision!=="string"||!revision.trim()||Buffer.byteLength(revision)>512)throw Error("Invalid revision");
  this.#revision=revision;
 }
 add(input:MemoryRecord){
  if(!verifyMemory(input))throw Error("Invalid memory");
  const record=createMemory(input),bytes=Buffer.byteLength(JSON.stringify(record));
  if(JSON.stringify(record.scope)!==this.#scope||record.revision!==this.#revision||this.#records.has(record.id)||this.#records.size>=256||this.#bytes+bytes>1048576)throw Error("Index scope or capacity");
  const terms=memoryTerms(record.text);
  this.#records.set(record.id,record);this.#bytes+=bytes;
  for(const term of terms){let ids=this.#terms.get(term);if(!ids){ids=new Set();this.#terms.set(term,ids);}ids.add(record.id);}
 }
 lookup(query:string,limit=20):{record:MemoryRecord;matches:number}[]{
  if(typeof query!=="string"||Buffer.byteLength(query)>1024||!Number.isSafeInteger(limit)||limit<1||limit>64)throw Error("Invalid query");
  const terms=memoryTerms(query);
  if(!terms.length||terms.length>32)throw Error("Invalid query terms");
  const scores=new Map<string,number>();
  for(const term of terms)for(const id of this.#terms.get(term)??[])scores.set(id,(scores.get(id)??0)+1);
  return [...scores].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:a[0]>b[0]?1:0)).slice(0,limit).map(([id,matches])=>({record:structuredClone(this.#records.get(id)!),matches}));
 }
}
