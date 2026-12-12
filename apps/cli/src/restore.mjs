import {auditOperation} from './audit.mjs';
import {lstat,open,realpath} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {workspaceTools} from './workspace.mjs';
import {replaceWorkspaceFile} from './replace.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
async function performWrite(workspace,name,backupName,beforeHash,afterHash,{approved=false,signal=AbortSignal.timeout(30000)}={}){
 if(!approved)throw Error('Explicit restore approval required');
 if(!/^\.witflag-backup-[a-f0-9-]{36}$/.test(backupName)||![beforeHash,afterHash].every(h=>/^[a-f0-9]{64}$/.test(h)))throw Error('Invalid recovery metadata');
 const root=await realpath(workspace),tools=await workspaceTools(root);
 const current=await tools.read(name,signal);
 if(hash(current)!==afterHash)throw Error('Restore conflict');
 const parent=dirname(join(root,name));
 if(await realpath(parent)!==parent)throw Error('Invalid backup parent');
 const path=join(parent,backupName),st=await lstat(path);
 if(!st.isFile()||st.nlink!==1||st.size>1048576)throw Error('Invalid backup');
 const h=await open(path,'r');let original;
 try{const opened=await h.stat();if(opened.ino!==st.ino||opened.dev!==st.dev||opened.nlink!==1)throw Error('Backup changed');const buf=Buffer.alloc(1048577);let offset=0;while(offset<buf.length){const r=await h.read(buf,offset,buf.length-offset,offset);if(!r.bytesRead)break;offset+=r.bytesRead;}if(offset>1048576)throw Error('Backup too large');original=new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,offset));}finally{await h.close();}
 if(hash(original)!==beforeHash)throw Error('Backup hash mismatch');
 signal.throwIfAborted();
 if(!current.length)throw Error('Empty target recovery unsupported');
 return replaceWorkspaceFile(root,name,current,original,{approved:true,signal});
}

export async function restoreWorkspaceFile(workspace,name,backupName,beforeHash,afterHash,options={}){
 return auditOperation(options.audit??(async()=>{}),'native.files.restore',options.approved===true,()=>performWrite(workspace,name,backupName,beforeHash,afterHash,options));
}
