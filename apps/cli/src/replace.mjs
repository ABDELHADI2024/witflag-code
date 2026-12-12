import {auditOperation} from './audit.mjs';
import {realpath,lstat,open,rename,unlink} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {workspaceTools} from './workspace.mjs';
async function performWrite(workspace,name,expected,replacement,{approved=false,signal=AbortSignal.timeout(30000)}={}){
 if(!approved)throw Error('Explicit write approval required');
 const root=await realpath(workspace), tools=await workspaceTools(root);
 const p=await tools.propose(name,expected,replacement,signal);
 const target=join(root,p.path), parent=dirname(target);
 const initial=await lstat(target);
 if(!initial.isFile()||initial.nlink!==1||await realpath(target)!==target)throw Error('Unsupported target');
 const nonce=randomUUID(), backup=join(parent,'.witflag-backup-'+nonce), temp=join(parent,'.witflag-temp-'+nonce);
 async function persist(path,content,mode){
  const h=await open(path,'wx',mode);
  try{await h.writeFile(content,'utf8');await h.sync();}finally{await h.close();}
 }
 await persist(backup,p.before,0o600);
 try{
  await persist(temp,p.after,initial.mode&0o777);
  signal.throwIfAborted();
  if(await tools.read(name,signal)!==p.before||await realpath(parent)!==parent)throw Error('Edit conflict');
  const now=await lstat(target);
  if(now.dev!==initial.dev||now.ino!==initial.ino||now.ctimeMs!==initial.ctimeMs||now.nlink!==1)throw Error('Edit conflict');
  await rename(temp,target);
  if(await tools.read(name,signal)!==p.after)throw Error('Verification failed; backup retained');
  return {path:name,status:'verified',backup,beforeHash:createHash('sha256').update(p.before).digest('hex'),afterHash:createHash('sha256').update(p.after).digest('hex')};
 }finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
}

export async function replaceWorkspaceFile(workspace,name,expected,replacement,options={}){
 return auditOperation(options.audit??(async()=>{}),'native.files.replace',options.approved===true,()=>performWrite(workspace,name,expected,replacement,options));
}
