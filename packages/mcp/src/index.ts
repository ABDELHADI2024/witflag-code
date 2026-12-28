import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import type {Transport} from "@modelcontextprotocol/sdk/shared/transport.js";
import {Ajv} from "ajv";
import {ToolRegistry} from "../../extensions/src/index.ts";
export interface RemoteTool {name:string;description?:string;inputSchema:object}
export interface McpPort {listTools():Promise<readonly RemoteTool[]>;callTool(name:string,args:Record<string,unknown>,signal:AbortSignal):Promise<unknown>;close():Promise<void>}
const pendingSources=new Set<string>();
export async function connectTransport(transport:Transport,signal?:AbortSignal,timeout=10000):Promise<McpPort>{
 const client=new Client({name:"witflag-code",version:"0.0.1"});
 try{await client.connect(transport,{timeout,signal});}catch(error){
  try{await client.close();}catch{/* Preserve the original connection error. */}
  throw error;
 }
 return {
  async listTools(listSignal?:AbortSignal){return listPages(async cursor=>client.listTools(cursor?{cursor}:undefined,{timeout,signal:listSignal}));},
  async callTool(name,args,signal){return client.callTool({name,arguments:args},undefined,{signal,timeout:Math.min(timeout,15000)});},
  async close(){await client.close();}
 };
}
export async function registerServer(registry:ToolRegistry,id:string,port:McpPort,allowedNames:ReadonlySet<string>){
 if(!/^[a-z][a-z0-9-]{0,31}$/.test(id))throw Error("Invalid server ID");
 const source="mcp."+id;
 if(pendingSources.has(source)||registry.list().some(t=>t.source===source))throw Error("Server already registered or registering");
 pendingSources.add(source);
 try{
  const tools=await port.listTools();
  if(tools.length>100)throw Error("Tool limit exceeded");
  const ajv=new Ajv({strict:true,allErrors:false});
  const entries=tools.filter(t=>allowedNames.has(t.name)).map(t=>{
   if(!/^[a-z][a-z0-9_-]{0,63}$/.test(t.name))throw Error("Unsupported tool name");
   if(JSON.stringify(t.inputSchema).length>16000)throw Error("Schema too large");
   const validate=ajv.compile(t.inputSchema);
   return {name:t.name,description:(t.description||t.name).slice(0,1000),validate};
  });
  if(new Set(entries.map(e=>e.name)).size!==entries.length)throw Error("Duplicate tool");
  for(const e of entries)registry.register({id:source+"."+e.name,source,description:e.description,permission:"mcp.call"},input=>!!input&&typeof input==="object"&&!Array.isArray(input)&&JSON.stringify(input).length<=32000&&!!e.validate(input),async(input,signal)=>port.callTool(e.name,input as Record<string,unknown>,signal));
  let closing:Promise<void>|undefined;
  return {source,async disconnect(){
   if(!closing){
    registry.disable(source);
    closing=Promise.resolve().then(()=>port.close());
   }
   await closing;
  }};
 }catch(error){
  registry.disable(source);
  try{await port.close();}catch{/* Preserve the registration error. */}
  throw error;
 }finally{
  pendingSources.delete(source);
 }
}

export async function listPages(page:(cursor?:string)=>Promise<{tools:readonly RemoteTool[],nextCursor?:string}>){
 const tools:RemoteTool[]=[], seen=new Set<string>(), names=new Set<string>();
 let cursor:string|undefined;
 for(let i=0;i<20;i++){
   const result=await page(cursor);
   if(!result||typeof result!=="object"||!Array.isArray(result.tools))throw Error("Invalid discovery response");
   for(const tool of result.tools){
     if(!tool||typeof tool!=="object"||Array.isArray(tool)||
        typeof tool.name!=="string"||!/^[a-z][a-z0-9_-]{0,63}$/.test(tool.name)||
        !tool.inputSchema||typeof tool.inputSchema!=="object"||Array.isArray(tool.inputSchema)||
        (tool.description!==undefined&&typeof tool.description!=="string")){
       throw Error("Invalid remote tool definition");
     }
     if(names.has(tool.name)||tools.length>=500)throw Error("Duplicate or excessive tools");
     names.add(tool.name);
     tools.push(tool);
   }
   cursor=result.nextCursor;
   if(cursor===undefined||cursor===null||cursor==="")return tools;
   if(typeof cursor!=="string"||cursor.length>4096||seen.has(cursor))throw Error("Invalid discovery cursor");
   seen.add(cursor);
 }
 throw Error("Page limit exceeded");
}
