import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('agent rejects unoffered tools and invalid arguments without side effects',async()=>{
 const workspace=await mkdtemp(join(tmpdir(),'witflag-permissions-'));
 try{
 for(const [name,args,enabled,pattern] of [
 ['run_terminal',{executable:process.execPath,args:[]},false,/Tool not allowed/],
 ['create_file',{name:'probe.txt',content:'x',extra:true},true,/Invalid tool arguments/],
 ['create_file',{name:'probe.txt'},true,/Invalid tool arguments/],
 ['create_file',{name:'probe.txt',content:42},true,/Invalid tool arguments/]]){
 let approvals=0;
 await assert.rejects(inspectAgent({workspace,provider:'openai',model:'mock',goal:'probe',signal:new AbortController().signal,approveCreate:enabled?async()=>{approvals++;return true;}:undefined,request:async({onToolCall})=>onToolCall({id:'probe',name,argumentsJson:JSON.stringify(args)})}),pattern);
 assert.equal(approvals,0);
 assert.deepEqual(await readdir(workspace),[]);
 }
 }finally{await rm(workspace,{recursive:true,force:true});}
});
