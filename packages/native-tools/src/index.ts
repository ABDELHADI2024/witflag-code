import * as fs from "node:fs/promises";
import * as path from "node:path";
import type {Gateway} from "../../gateway/src/index.ts";
import type {ToolRegistry} from "../../extensions/src/index.ts";
export function safeName(value:unknown):value is string{
 return typeof value==="string"&&value.length<=200&&/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(value)&&!value.endsWith(".")&&!/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value)&&!/(secret|credential|password|token|\.env|\.(pem|key|pfx|p12)$|\.(sqlite3?|db)(?:[-.].*)?$)/i.test(value);
}
export function safeRelative(value:unknown):value is string{return typeof value==="string"&&value.length<=1024&&value.split("/").length<=9&&value.split("/").every(p=>safeName(p)&&!["node_modules","dist","build","coverage","vendor","out"].includes(p.toLowerCase()));}
export async function registerReadTools(registry:ToolRegistry,gateway:Gateway,workspace:string,actor:string){
 const root=await fs.realpath(workspace);
 registry.register({id:"native.read",source:"native",description:"Read a regular workspace text file",permission:"workspace.read"},input=>!!input&&typeof input==="object"&&safeRelative((input as {name?:unknown}).name),async(input,signal)=>{
  const name=(input as {name:string}).name;
  return gateway.execute({actor,toolId:"native.read",request:{capability:"workspace.read",target:path.join(root,name)},costMicros:0},async(_,signal)=>{
   signal.throwIfAborted();const target=path.join(root,name);
   let parent=root;for(const segment of name.split("/").slice(0,-1)){parent=path.join(parent,segment);const p=await fs.lstat(parent);if(!p.isDirectory()||p.isSymbolicLink()||await fs.realpath(parent)!==parent)throw Error("Unsupported directory");}
   const stat=await fs.lstat(target);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>1048576||stat.nlink!==1)throw Error("Unsupported file");
   if(await fs.realpath(target)!==target)throw Error("Noncanonical file");
   const handle=await fs.open(target,"r");
   try{const opened=await handle.stat();if(!opened.isFile()||opened.dev!==stat.dev||opened.ino!==stat.ino||opened.nlink!==1||opened.size>1048576)throw Error("File changed");
    const buffer=Buffer.alloc(1048577);let bytesRead=0;
    while(bytesRead<buffer.length){signal.throwIfAborted();const chunk=await handle.read(buffer,bytesRead,buffer.length-bytesRead,bytesRead);if(chunk.bytesRead===0)break;bytesRead+=chunk.bytesRead;}
    const final=await handle.stat();const named=await fs.lstat(target);
    if(final.size!==opened.size||final.mtimeMs!==opened.mtimeMs||final.ctimeMs!==opened.ctimeMs||bytesRead!==final.size||named.dev!==final.dev||named.ino!==final.ino||named.nlink!==1||final.nlink!==1||await fs.realpath(target)!==target)throw Error("File changed during read");
    signal.throwIfAborted();if(bytesRead>1048576||buffer.subarray(0,bytesRead).includes(0))throw Error("Unsupported content");
    return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(buffer.subarray(0,bytesRead));
   }finally{await handle.close();}
  },signal);
 });
}
