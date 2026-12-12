import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('agent inspects symbols and detects changes within a mission',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-agent-refresh-'));
 try{
 const file=join(root,'a.js');await writeFile(file,'export function run() {}');
 let turn=0;
 const result=await inspectAgent({workspace:root,provider:'openai',model:'mock',goal:'inspect changes',signal:AbortSignal.timeout(15000),request:async r=>{
 const call=(name,args)=>r.onToolCall({id:'call'+turn,name,argumentsJson:JSON.stringify(args)});
 const last=()=>JSON.parse(r.history.at(-1).content);
 switch(++turn){
 case 1:call('inspect_symbols',{name:'a.js'});break;
 case 2:assert.equal(last().symbols[0].name,'run');call('refresh_context',{});break;
 case 3:assert.deepEqual(last().added,['a.js']);await writeFile(file,'export function updated() {}');call('refresh_context',{});break;
 case 4:assert.deepEqual(last().modified,['a.js']);r.onText('done');break;
 default:throw Error('Unexpected turn');
 }
 }});
 assert.equal(result.toolCalls,3);
 }finally{await rm(root,{recursive:true,force:true});}
});
