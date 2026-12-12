import {workspaceTools} from './workspace.mjs';
import {rankPaths} from './context-index.mjs';
export async function searchContext(workspace,query,{signal=AbortSignal.timeout(15000),audit}={}){
 if(typeof query!=='string'||!query.trim()||query.length>256||/[\r\n]/.test(query))throw Error('Invalid context query');
 const tools=await workspaceTools(workspace,{audit});
 const tree=await tools.list(signal);
 const files=tree.entries.filter(e=>e.kind==='file').map(e=>e.path);
 const ranked=rankPaths({files},query,64).map(e=>e.path);
 const ordered=[...new Set([...ranked,...files])];
 const matches=[];let inspected=0,skipped=0,bytes=0,truncated=tree.truncated;
 const terms=[...new Set(query.toLowerCase().split(/\s+/))].filter(Boolean).slice(0,16);
 for(const path of ordered){
  signal.throwIfAborted();
  if(inspected>=64||bytes>=8388608||matches.length>=100){truncated=true;break;}
  inspected++;
  let content;try{content=await tools.read(path,signal);}catch{signal.throwIfAborted();skipped++;continue;}
  if(typeof content!=='string'){skipped++;continue;}
  bytes+=Buffer.byteLength(content);
  if(bytes>8388608){truncated=true;break;}
  const lines=content.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){
   const lower=lines[i].toLowerCase();
   const score=terms.reduce((n,t)=>n+Number(lower.includes(t)),0);
   if(score){matches.push({path,line:i+1,score});if(matches.length>=100){truncated=true;break;}}
  }
 }
 return {matches:matches.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.line-b.line),inspected,skipped,truncated};
}
