import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('agent reads file and returns draft',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-agent-'));
 try{
  await writeFile(join(root,'a.txt'),'hello');
  let turns=0,answer='';
  const result=await inspectAgent({workspace:root,provider:'openai',model:'test',goal:'inspect',signal:new AbortController().signal,onText:t=>answer+=t,request:async r=>{
   if(++turns===1)r.onToolCall({id:'one',name:'read_file',argumentsJson:'{"name":"a.txt"}'});
   else{assert.equal(r.history[2].content,'"hello"');r.onText('draft');}
  }});
  assert.deepEqual(result,{status:'draft',toolCalls:1});assert.equal(answer,'draft');
  await assert.rejects(inspectAgent({workspace:root,goal:'inspect',signal:new AbortController().signal,request:async r=>r.onToolCall({id:'one',name:'write_file',argumentsJson:'{}'})}),/not allowed/);
 }finally{await rm(root,{recursive:true,force:true});}
});
