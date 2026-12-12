import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('agent can request relevant context references',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-agent-context-'));
 try{
 await writeFile(join(root,'auth.js'),'auth service PRIVATE_FIXTURE');
 let turn=0;
 const result=await inspectAgent({workspace:root,provider:'openai',model:'mock',goal:'find auth',signal:AbortSignal.timeout(15000),request:async r=>{
 if(turn++===0){assert.ok(r.tools.some(t=>t.function.name==='find_context'));r.onToolCall({id:'context1',name:'find_context',argumentsJson:JSON.stringify({query:'auth service'})});}
 else{const content=r.history.at(-1).content;assert.equal(JSON.parse(content).files[0].path,'auth.js');assert.ok(!content.includes('PRIVATE_FIXTURE'));r.onText('done');}
 }});
 assert.equal(result.toolCalls,1);
 }finally{await rm(root,{recursive:true,force:true});}
});
