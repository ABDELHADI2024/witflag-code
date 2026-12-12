import * as path from "node:path";
import {TerminalEngine} from "./terminal.ts";
import type {TerminalHost} from "./terminal.ts";
import type {Gateway} from "../../gateway/src/index.ts";
const profiles={status:["status","--porcelain=v1","-z","--untracked-files=normal"],diff:["diff","--no-ext-diff","--no-textconv","--"],staged:["diff","--cached","--no-ext-diff","--no-textconv","--"],log:["log","-n","20","--format=%H%x09%aI%x09%s"],branches:["branch","--no-color","--list"]} as const;
export type GitQuery=keyof typeof profiles;
export class GitReader{
 private engine=new TerminalEngine();
 constructor(executable:string,workspace:string){
  if(!path.isAbsolute(executable)||!path.isAbsolute(workspace))throw Error("Absolute trusted paths required");
  for(const [id,args] of Object.entries(profiles))this.engine.register({id:"git-"+id,executable,args:["--no-pager","--no-optional-locks","-C",workspace,"-c","core.fsmonitor=false",...args],timeoutMs:15000});
 }
 async query(id:GitQuery,actor:string,gateway:Gateway,host:TerminalHost,signal:AbortSignal){
  if(!Object.hasOwn(profiles,id))throw Error("Unknown Git query");
  const result=await this.engine.execute("git-"+id,actor,gateway,host,signal);
  if(result.timedOut||result.exitCode!==0)throw Error("Git query failed");
  return {query:id,output:result.stdout};
 }
}
