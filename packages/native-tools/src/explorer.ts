import * as fs from "node:fs/promises";
import * as path from "node:path";
import type {Gateway} from "../../gateway/src/index.ts";
import type {ToolRegistry} from "../../extensions/src/index.ts";
import {safeRelative} from "./index.ts";
export interface Entry {path:string;kind:"file"|"directory"}
export async function registerExplorer(registry:ToolRegistry,gateway:Gateway,workspace:string,actor:string){
 const root=await fs.realpath(workspace);
 registry.register({id:"native.list",source:"native",description:"Bounded workspace tree",permission:"workspace.read"},input=>!!input&&typeof input==="object"&&Object.keys(input).length===0,async(_,signal)=>{
  // Policy requires a child target; the explorer uses a dedicated logical scope.
  return gateway.execute({actor,toolId:"native.list",request:{capability:"workspace.read",target:path.join(root,".explorer-scope")},costMicros:0},async(_,signal)=>{
   const entries:Entry[]=[];let visited=0,truncated=false;
   async function walk(dir:string,relative:string,depth:number){
    signal.throwIfAborted();
    if(depth>8){truncated=true;return;}
    if(await fs.realpath(dir)!==dir)throw Error("Noncanonical directory");
    const handle=await fs.opendir(dir);
    for await(const entry of handle){
     signal.throwIfAborted();
     if(++visited>5000||entries.length>=1000){truncated=true;return;}
     if(!safeRelative(relative?relative+"/"+entry.name:entry.name)||entry.isSymbolicLink())continue;
     const full=path.join(dir,entry.name),rel=relative?relative+"/"+entry.name:entry.name;
     const stat=await fs.lstat(full);
     if(stat.isSymbolicLink()||await fs.realpath(full)!==full)continue;
     if(stat.isDirectory()){entries.push({path:rel,kind:"directory"});await walk(full,rel,depth+1);}
     else if(stat.isFile()&&stat.nlink===1)entries.push({path:rel,kind:"file"});
     if(visited>5000||entries.length>=1000){truncated=true;return;}
    }
   }
   await walk(root,"",0);
   return {entries:entries.sort((a,b)=>a.path.localeCompare(b.path)),truncated};
  },signal);
 });
}
