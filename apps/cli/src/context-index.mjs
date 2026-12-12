import {workspaceTools} from './workspace.mjs';
export async function indexWorkspace(workspace,{signal=AbortSignal.timeout(15000),audit}={}){
 const tools=await workspaceTools(workspace,{audit});
 const tree=await tools.list(signal);
 return {files:tree.entries.filter(e=>e.kind==='file').map(e=>e.path),truncated:tree.truncated};
}
export function rankPaths(index,query,limit=20){
 if(typeof query!=='string'||query.length>512||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid context query');
 const terms=[...new Set(query.toLowerCase().split(/[^a-z0-9_]+/).filter(t=>t.length>1))].slice(0,32);
 return index.files.map(path=>({path,score:terms.reduce((n,t)=>n+(path.toLowerCase().includes(t)?1:0),0)})).filter(e=>e.score>0).sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)).slice(0,limit);
}
