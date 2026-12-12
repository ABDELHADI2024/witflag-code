import type {ToolRegistry,Tool} from "../../extensions/src/index.ts";
export interface ToolCall {id:string;toolId:string;argumentsJson:string}
export interface ToolResult {id:string;status:"returned"|"failed";content:string}
export interface ToolSessionHost {
 authorize(tool:Tool,input:unknown):Promise<boolean>;
 disclose(tool:Tool,result:unknown):Promise<string>;
}
export class ToolSession{
 private registry:ToolRegistry;private host:ToolSessionHost;private allowed:Set<string>;private used=new Set<string>();private busy=false;
 constructor(registry:ToolRegistry,host:ToolSessionHost,allowed:readonly string[]){
  if(allowed.length>64)throw Error("Too many tools");
  this.registry=registry;this.host={...host};this.allowed=new Set(allowed);
 }
 catalog(){return this.registry.list().filter(t=>this.allowed.has(t.id));}
 async call(input:ToolCall,signal:AbortSignal):Promise<ToolResult>{
  const c=structuredClone(input);
  if(this.busy||this.used.size>=16||typeof c.id!=="string"||!/^[a-zA-Z0-9_-]{1,128}$/.test(c.id)||this.used.has(c.id)||!this.allowed.has(c.toolId)||typeof c.argumentsJson!=="string"||Buffer.byteLength(c.argumentsJson)>32768)throw Error("Invalid or exhausted tool call");
  const args:unknown=JSON.parse(c.argumentsJson);
  if(!args||typeof args!=="object"||Array.isArray(args))throw Error("Object arguments required");
  const tool=this.catalog().find(t=>t.id===c.toolId);if(!tool)throw Error("Unavailable tool");
  signal.throwIfAborted();this.used.add(c.id);this.busy=true;
  try{
   const result=await this.registry.call(c.toolId,args,async(t,a)=>t.id===tool.id&&t.source===tool.source&&t.permission===tool.permission&&await this.host.authorize(t,a),signal);
   signal.throwIfAborted();
   const content=await this.host.disclose(tool,result);
   signal.throwIfAborted();
   if(typeof content!=="string"||Buffer.byteLength(content)>65536)throw Error("Invalid disclosure");
   return {id:c.id,status:"returned",content};
  }catch{signal.throwIfAborted();return {id:c.id,status:"failed",content:"Tool failed or denied; do not assume no side effects."};}finally{this.busy=false;}
 }
}
