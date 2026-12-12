import test from 'node:test';
import assert from 'node:assert/strict';
import {createProcessHost} from '../../../packages/native-tools/src/process-host.ts';
const profile={id:'probe',executable:process.execPath,args:['-e','setInterval(()=>{},1000)'],timeoutMs:500};
test('process host rejects unapproved command profile',async()=>{
 const host=createProcessHost(process.cwd(),[profile],{});
 try{await assert.rejects(host.run({...profile,args:['--version']},new AbortController().signal),/profile denied/);}
 finally{await host.close();}
});
test('process host terminates timed out process', {timeout:20000},async()=>{
 const host=createProcessHost(process.cwd(),[profile],{});
 try{const result=await host.run(profile,new AbortController().signal);assert.equal(result.timedOut,true);}
 finally{await host.close();}
});
test('process host rejects aborted process', {timeout:20000},async()=>{
 const p={...profile,timeoutMs:10000};
 const host=createProcessHost(process.cwd(),[p],{});
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),300);
 try{await assert.rejects(host.run(p,controller.signal),/aborted/);}
 finally{clearTimeout(timer);await host.close();}
});
