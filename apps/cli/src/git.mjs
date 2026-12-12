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
