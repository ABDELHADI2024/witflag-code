import {workspaceTools} from './workspace.mjs';
export function extractSymbols(source){
 if(typeof source!=='string'||Buffer.byteLength(source)>1048576)throw Error('Invalid source');
 const symbols=[],imports=[];
 const lines=source.split(/\r?\n/);
 let truncated=false;
 for(let i=0;i<lines.length;i++){
  const s=lines[i];
  const d=/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(function|class|interface|type|enum|const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(s);
  const m=/^\s*(?:import\s+(?:[^'"]*?\s+from\s+)?|export\s+[^'"]*?\s+from\s+)['"]([^'"]{1,256})['"]/.exec(s);
  if(d)symbols.push({kind:d[1],name:d[2],line:i+1});
  if(m)imports.push({specifier:m[1],line:i+1});
  if(symbols.length+imports.length>=500){truncated=true;break;}
 }
 return {symbols,imports,truncated};
}
export async function inspectSymbols(workspace,path,{signal=AbortSignal.timeout(15000),audit}={}){
 if(typeof path!=='string'||!/\.(?:[cm]?[jt]s|[jt]sx)$/.test(path))throw Error('Unsupported source type');
 const tools=await workspaceTools(workspace,{audit});
 return {path,...extractSymbols(await tools.read(path,signal))};
}
