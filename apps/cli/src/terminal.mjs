import {realpath} from 'node:fs/promises';
import {Gateway} from '../../../packages/gateway/src/index.ts';
import {TerminalEngine} from '../../../packages/native-tools/src/terminal.ts';
import {createProcessHost} from '../../../packages/native-tools/src/process-host.ts';
export async function terminalDiagnostic(workspace,signal,audit=async()=>{}){
 const root=await realpath(workspace);
 const profile={id:'node-version',executable:process.execPath,args:['--version'],timeoutMs:5000};
 const engine=new TerminalEngine();engine.register(profile);
 const gateway=new Gateway({policy:{capabilities:['terminal.execute']},budgetMicros:0,approve:async a=>a.toolId==='native.terminal.node-version',audit});
 const host=createProcessHost(root,[profile],{});
 try{return await engine.execute(profile.id,'cli',gateway,host,signal);}finally{await host.close();}
}

export async function terminalRun(workspace,executable,args,{approved=false,audit=async()=>{},signal=AbortSignal.timeout(60000)}={}){
 if(!approved)throw Error('Explicit terminal approval required');
 const root=await realpath(workspace);
 const profile={id:'approved-command',executable,args,timeoutMs:60000};
 const engine=new TerminalEngine();engine.register(profile);
 const gateway=new Gateway({policy:{capabilities:['terminal.execute']},budgetMicros:0,approve:async a=>a.toolId==='native.terminal.approved-command',audit});
 const host=createProcessHost(root,[profile],{});
 try{return await engine.execute(profile.id,'cli',gateway,host,signal);}finally{await host.close();}
}
