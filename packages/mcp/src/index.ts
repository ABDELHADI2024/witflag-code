import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import type {Transport} from "@modelcontextprotocol/sdk/shared/transport.js";
import {Ajv} from "ajv";
import {ToolRegistry} from "../../extensions/src/index.ts";
export interface RemoteTool {name:string;description?:string;inputSchema:object}
export interface McpPort {listTools():Promise<readonly RemoteTool[]>;callTool(name:string,args:Record<string,unknown>,signal:AbortSignal):Promise<unknown>;close():Promise<void>}
export async function connectTransport(transport:Transport):Promise<McpPort>{
 const client=new Client({name:"witflag-code",version:"0.0.1"});
 try{await client.connect(transport,{timeout:10000});}catch(e){await client.close();throw e;}
 return {
  async listTools(){const result=await client.listTools(undefined,{timeout:10000});if(result.nextCursor)throw Error("Paginated discovery not supported");return result.tools;},
  async callTool(name,args,signal){return client.callTool({name,arguments:args},undefined,{signal,timeout:15000});},
  async close(){await client.close();}
 };
}
export async function registerServer(registry:ToolRegistry,id:string,port:McpPort,allowedNames:ReadonlySet<string>){
 if(!/^[a-z][a-z0-9-]{0,31}$/.test(id))throw Error("Invalid server ID");
 const source="mcp."+id;
 if(registry.list().some(t=>t.source===source))throw Error("Server already registered");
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
 try{for(const e of entries)registry.register({id:source+"."+e.name,source,description:e.description,permission:"mcp.call"},input=>!!input&&typeof input==="object"&&!Array.isArray(input)&&JSON.stringify(input).length<=32000&&!!e.validate(input),async(input,signal)=>port.callTool(e.name,input as Record<string,unknown>,signal));}
 catch(e){registry.disable(source);throw e;}
 return {source,async disconnect(){registry.disable(source);await port.close();}};
}
