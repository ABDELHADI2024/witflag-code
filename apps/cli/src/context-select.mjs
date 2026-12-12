import {searchContext} from './context-search.mjs';
import {indexWorkspace,rankPaths} from './context-index.mjs';
export async function selectContext(workspace,goal,{signal=AbortSignal.timeout(30000),audit,limit=12}={}){
 if(typeof goal!=='string'||!goal.trim()||!Number.isInteger(limit)||limit<1||limit>32)throw Error('Invalid context selection');
 const query=goal.replace(/\s+/g,' ').trim().slice(0,256);
 const index=await indexWorkspace(workspace,{signal,audit});
 const search=await searchContext(workspace,query,{signal,audit});
 const candidates=new Map();
 for(const hit of rankPaths(index,query,32))candidates.set(hit.path,{path:hit.path,score:hit.score,lines:[]});
 for(const hit of search.matches){
  const entry=candidates.get(hit.path)??{path:hit.path,score:0,lines:[]};
  entry.score=Math.max(entry.score,hit.score*2);
  if(entry.lines.length<5)entry.lines.push(hit.line);
  candidates.set(hit.path,entry);
 }
 return {files:[...candidates.values()].sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)).slice(0,limit),truncated:index.truncated||search.truncated||candidates.size>limit};
}
