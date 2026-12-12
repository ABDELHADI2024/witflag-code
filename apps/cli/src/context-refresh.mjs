import {createHash} from 'node:crypto';
import {realpath} from 'node:fs/promises';
import {workspaceTools} from './workspace.mjs';
export async function refreshIndex(workspace,previous,{signal=AbortSignal.timeout(30000),audit}={}){
 const root=await realpath(workspace);
 const scope=createHash('sha256').update(root).digest('hex');
 if(previous&&(previous.scope!==scope||!(previous.fingerprints instanceof Map)||previous.fingerprints.size>1000))throw Error('Invalid previous index');
 const old=previous?.fingerprints??new Map();
 const tools=await workspaceTools(root,{audit});
 const tree=await tools.list(signal);
 const files=tree.entries.filter(e=>e.kind==='file').map(e=>e.path);
 const fingerprints=new Map(),added=[],modified=[],removed=[],unknown=[];
 let bytes=0,inspected=0;
 for(const path of files){
  signal.throwIfAborted();
  if(inspected>=64||bytes>=8388608){unknown.push(path);continue;}
  inspected++;
  let content;
  try{content=await tools.read(path,signal);}catch{signal.throwIfAborted();unknown.push(path);continue;}
  if(typeof content!=='string'){unknown.push(path);continue;}
  bytes+=Buffer.byteLength(content);
  if(bytes>8388608){unknown.push(path);continue;}
  const hash=createHash('sha256').update(content).digest('hex');
  fingerprints.set(path,hash);
  if(!old.has(path))added.push(path);else if(old.get(path)!==hash)modified.push(path);
 }
 const visible=new Set(files);
 for(const [path,hash] of old){
  if(fingerprints.has(path))continue;
  if(!tree.truncated&&!visible.has(path))removed.push(path);
  else if(fingerprints.size<1000)fingerprints.set(path,hash);
 }
 return {scope,fingerprints,added,modified,removed,unknown,truncated:tree.truncated||unknown.length>0};
}
