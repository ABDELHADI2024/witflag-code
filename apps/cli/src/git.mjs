import {realpath,stat} from 'node:fs/promises';
import {isAbsolute,relative,sep} from 'node:path';
import {terminalRun} from './terminal.mjs';

export async function inspectGit(workspace,executable,{signal=AbortSignal.timeout(15000),audit,action='status'}={}){
 if(!['status','diff','log'].includes(action))throw Error('Unsupported Git inspection');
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
 if(action==='diff')return {root,diff:await run(['--no-optional-locks','diff','--no-ext-diff','--no-textconv','--ignore-submodules=all','--'])};
 if(action==='log')return {root,history:await run(['--no-optional-locks','log','-n','20','--format=%H%x09%aI%x09%s','--'])};
 const status=await run(['--no-optional-locks','status','--porcelain=v1','--branch','-z','--untracked-files=normal','--ignore-submodules=all']);
 return {root,entries:status.split('\0').filter(Boolean)};
}
