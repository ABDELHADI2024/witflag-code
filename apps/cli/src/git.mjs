import {realpath,stat} from 'node:fs/promises';
import {isAbsolute,relative,sep} from 'node:path';
import {terminalRun} from './terminal.mjs';

async function gitHost(workspace,executable,{signal=AbortSignal.timeout(15000),audit}={}){
 if(typeof executable!=='string'||!isAbsolute(executable))throw Error('Absolute Git executable required');
 const root=await realpath(workspace);
 if(!(await stat(root)).isDirectory())throw Error('Workspace must be a directory');
 const run=async args=>{
  const result=await terminalRun(root,executable,['--no-pager','-c','core.fsmonitor=false','-c','core.hooksPath='+ (process.platform==='win32'?'NUL':'/dev/null'),...args],{approved:true,signal,audit});
  if(result.timedOut||result.exitCode!==0)throw Error('Git inspection failed');
  return result.stdout;
 };
 const top=await realpath((await run(['rev-parse','--show-toplevel'])).trim());
 const rel=relative(root,top);
 if(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel)||rel!=='')throw Error('Git root must match workspace');
 return {root,run};
}
export async function inspectGit(workspace,executable,{action='status',...options}={}){
 if(!['status','diff','log'].includes(action))throw Error('Unsupported Git inspection');
 const {root,run}=await gitHost(workspace,executable,options);
 if(action==='diff')return {root,diff:await run(['--no-optional-locks','diff','--no-ext-diff','--no-textconv','--ignore-submodules=all','--'])};
 if(action==='log')return {root,history:await run(['--no-optional-locks','log','-n','20','--format=%H%x09%aI%x09%s','--'])};
 const status=await run(['--no-optional-locks','status','--porcelain=v1','--branch','-z','--untracked-files=normal','--ignore-submodules=all']);
 return {root,entries:status.split('\0').filter(Boolean)};
}

export async function commitGit(workspace,executable,{message,approve,signal=AbortSignal.timeout(120000),audit}={}){
 if(typeof message!=='string'||!message.trim()||message.length>500||/[\x00-\x1f\x7f]/.test(message))throw Error('Invalid commit message');
 if(typeof approve!=='function')throw Error('Explicit commit approval required');
 const {root,run}=await gitHost(workspace,executable,{signal,audit});
 const snapshot=async()=>({
  head:(await run(['rev-parse','HEAD'])).trim(),
  tree:(await run(['write-tree'])).trim(),
  diff:await run(['diff','--cached','--no-ext-diff','--no-textconv','--ignore-submodules=none','--']),
  paths:(await run(['diff','--cached','--name-only','-z','--'])).split('\0').filter(Boolean)
 });
 const before=await snapshot();
 if(!before.paths.length||!before.diff)throw Error('No staged changes');
 if(!await approve(structuredClone({...before,message})))throw Error('Commit denied');
 signal.throwIfAborted();
 const after=await snapshot();
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Staged changes or HEAD changed');
 await run(['-c','commit.gpgsign=false','-c','maintenance.auto=false','commit','--no-verify','-m',message]);
 const head=(await run(['rev-parse','HEAD'])).trim();
 const tree=(await run(['rev-parse','HEAD^{tree}'])).trim();
 if(tree!==before.tree)throw Error('Committed tree differs from approved tree; inspect repository');
 return {root,head,paths:before.paths};
}

export async function gitCheckpoint(workspace,executable,{signal=AbortSignal.timeout(15000),audit}={}){
 const {root,run}=await gitHost(workspace,executable,{signal,audit});
 const head=(await run(['rev-parse','HEAD'])).trim();
 const entries=(await run(['--no-optional-locks','status','--porcelain=v1','-z','--untracked-files=all','--ignore-submodules=none'])).split('\0').filter(Boolean);
 if((await run(['rev-parse','HEAD'])).trim()!==head)throw Error('HEAD changed during checkpoint');
 return {root,head,clean:entries.length===0,entries};
}

export async function restoreCheckpointFile(workspace,executable,{checkpoint,path,expectedHash,approve,signal=AbortSignal.timeout(120000),audit}={}){
 const {createHash}=await import('node:crypto');
 const {workspaceTools}=await import('./workspace.mjs');
 const {replaceWorkspaceFile}=await import('./replace.mjs');
 const {root,run}=await gitHost(workspace,executable,{signal,audit});
 if(!checkpoint?.clean||checkpoint.root!==root||! /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(checkpoint.head))throw Error('Clean matching checkpoint required');
 if(typeof path!=='string'||!path||path.includes(':')||path.includes('\\')||path.startsWith('/')||path.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('Invalid checkpoint path');
 if(typeof approve!=='function'||! /^[a-f0-9]{64}$/.test(expectedHash))throw Error('Explicit approval and expected hash required');
 const tools=await workspaceTools(root,{audit});
 const hash=text=>createHash('sha256').update(text).digest('hex');
 const current=await tools.read(path,signal);
 if(!current||hash(current)!==expectedHash)throw Error('Restore conflict');
 const head=(await run(['rev-parse','HEAD'])).trim();
 if(head!==checkpoint.head)throw Error('Checkpoint HEAD changed');
 const original=await run(['show',checkpoint.head+':'+path]);
 if(original.includes('\0')||original.includes('\ufffd')||Buffer.byteLength(original)>262144)throw Error('Unsupported checkpoint content');
 if(original===current)throw Error('No restoration needed');
 if(!await approve({path,before:current,after:original,checkpoint:checkpoint.head}))throw Error('Restore denied');
 signal.throwIfAborted();
 if((await run(['rev-parse','HEAD'])).trim()!==head||await tools.read(path,signal)!==current)throw Error('Restore conflict');
 return replaceWorkspaceFile(root,path,current,original,{approved:true,signal,audit});
}
