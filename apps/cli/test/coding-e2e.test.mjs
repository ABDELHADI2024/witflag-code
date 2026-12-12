import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('coding agent reads, edits, creates and executes with approval', {timeout:30000},async()=>{
 const workspace=await mkdtemp(join(tmpdir(),'witflag-coding-'));
 try{
 await writeFile(join(workspace,'app.mjs'),'console.log("before");');
 let turn=0,answer='',approvals=[];
 const calls=[['read_file',{name:'app.mjs'}],['propose_edit',{name:'app.mjs',expected:'before',replacement:'after'}],['create_file',{name:'check.mjs',content:'import "./app.mjs";'}],['run_terminal',{executable:process.execPath,args:['check.mjs']}]];
 const result=await inspectAgent({workspace,provider:'openai',model:'test',goal:'Update and test app',signal:AbortSignal.timeout(25000),onText:t=>answer+=t,
 approveEdit:async()=>{approvals.push('edit');return true;},approveCreate:async()=>{approvals.push('create');return true;},approveTerminal:async()=>{approvals.push('terminal');return true;},
 request:async({history,onToolCall,onText})=>{
 if(turn>0){assert.equal(history.at(-1).role,'tool');assert.equal(history.at(-1).toolCallId,String(turn));}
 if(turn===calls.length){assert.match(history.at(-1).content,/after/);onText('Verified');return;}
 const [name,args]=calls[turn++];onToolCall({id:String(turn),name,argumentsJson:JSON.stringify(args)});
 }});
 assert.equal(result.toolCalls,4);assert.equal(answer,'Verified');assert.deepEqual(approvals,['edit','create','terminal']);
 assert.equal(await readFile(join(workspace,'app.mjs'),'utf8'),'console.log("after");');
 assert.equal(await readFile(join(workspace,'check.mjs'),'utf8'),'import "./app.mjs";');
 }finally{await rm(workspace,{recursive:true,force:true});}
});
