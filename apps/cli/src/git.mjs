import {realpath,stat} from 'node:fs/promises';
import {isAbsolute,relative,sep} from 'node:path';
import {terminalRun} from './terminal.mjs';

export async function inspectGit(workspace,executable,{signal=AbortSignal.timeout(15000),audit}={}){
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
 const status=await run(['--no-optional-locks','status','--porcelain=v1','--branch','-z','--untracked-files=normal','--ignore-submodules=all']);
 return {root,entries:status.split('\0').filter(Boolean)};
}
