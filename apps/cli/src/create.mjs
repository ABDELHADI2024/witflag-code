import {auditOperation} from './audit.mjs';
import {realpath,lstat,open} from 'node:fs/promises';
import {join} from 'node:path';
import {safeRelative} from '../../../packages/native-tools/src/index.ts';
async function performWrite(workspace,name,content,{approved=false,signal}={}){
 if(!approved||!safeRelative(name)||typeof content!=='string'||Buffer.byteLength(content)>1048576||content.includes('\0'))throw Error('Creation denied or invalid');
 signal?.throwIfAborted();
 const root=await realpath(workspace);
 let parent=root;
 for(const segment of name.split('/').slice(0,-1)){
  parent=join(parent,segment);
  const st=await lstat(parent);
  if(!st.isDirectory()||st.isSymbolicLink()||await realpath(parent)!==parent)throw Error('Unsupported directory');
 }
 const target=join(root,name);
 if(await realpath(parent)!==parent)throw Error('Directory changed');
 signal?.throwIfAborted();
 const handle=await open(target,'wx',0o600);
 try{await handle.writeFile(content,'utf8');await handle.sync();}finally{await handle.close();}
 return {path:name,status:'created'};
}

export async function createWorkspaceFile(workspace,name,content,options={}){
 return auditOperation(options.audit??(async()=>{}),'native.files.create',options.approved===true,()=>performWrite(workspace,name,content,options));
}
