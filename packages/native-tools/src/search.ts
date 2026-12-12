import type {ToolRegistry,Tool} from "../../extensions/src/index.ts";
import type {Entry} from "./explorer.ts";
type Authorize=(tool:Tool,input:unknown)=>Promise<boolean>;
export async function searchWorkspace(registry:ToolRegistry,query:string,authorize:Authorize,signal:AbortSignal){
 if(typeof query!=="string"||!query.trim()||query.length>256||/[\r\n]/.test(query))throw Error("Invalid search query");
 const tree=await registry.call("native.list",{},authorize,signal) as {entries:Entry[];truncated:boolean};
 const matches:{path:string;line:number}[]=[];let inspected=0,skipped=0,truncated=tree.truncated;
 for(const entry of tree.entries){
  signal.throwIfAborted();if(entry.kind!=="file")continue;
  if(inspected>=64||matches.length>=100){truncated=true;break;}
  inspected++;
  let content:unknown;
  try{content=await registry.call("native.read",{name:entry.path},authorize,signal);}catch{signal.throwIfAborted();skipped++;continue;}
  if(typeof content!=="string"){skipped++;continue;}
  const lines=content.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){
   if(lines[i].includes(query)){matches.push({path:entry.path,line:i+1});if(matches.length>=100){truncated=true;break;}}
  }
 }
 return {matches,inspected,skipped,truncated};
}
