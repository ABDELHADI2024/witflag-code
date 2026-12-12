import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('invalid tool arguments fail before approval',async()=>{
 const workspace=await mkdtemp(join(tmpdir(),'witflag-validation-'));
 try{
 let approvals=0;
 await assert.rejects(inspectAgent({workspace,provider:'openai',model:'test',goal:'test',signal:AbortSignal.timeout(5000),approveCreate:async()=>{approvals++;return true;},request:async({onToolCall})=>onToolCall({id:'1',name:'create_file',argumentsJson:'null'})}),/Invalid tool arguments/);
 assert.equal(approvals,0);
 }finally{await rm(workspace,{recursive:true,force:true});}
});
