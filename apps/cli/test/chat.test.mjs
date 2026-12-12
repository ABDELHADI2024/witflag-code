import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { chat } from '../src/chat.mjs';
async function scenario(lines, fail=false){
 const calls=[];let output='';
 await chat({provider:'openai',model:'first',input:Readable.from([lines.join('\n')+'\n']),output:new Writable({write(c,e,cb){output+=c.toString();cb();}}),request:async r=>{calls.push(r);if(fail&&calls.length===1)throw Error('failure');r.onText('answer');return {inputTokens:2,outputTokens:3};}});
 return {calls,output};
}
test('history and model switching',async()=>{const {calls,output}=await scenario(['hello','/model second','again','/exit']);assert.equal(calls.length,2);assert.equal(calls[1].model,'second');assert.deepEqual(calls[1].history,[{role:'user',content:'hello'},{role:'assistant',content:'answer'}]);assert.match(output,/Tokens: 2 in \/ 3 out/);});
test('provider switch clears history',async()=>{const {calls}=await scenario(['hello','/provider gemini next','again','/exit']);assert.equal(calls[1].provider,'gemini');assert.deepEqual(calls[1].history,[]);});
test('clear and help',async()=>{const {calls,output}=await scenario(['hello','/clear','/help','again','/exit']);assert.deepEqual(calls[1].history,[]);assert.match(output,/History cleared/);});
test('failed turn does not enter history',async()=>{const {calls}=await scenario(['hello','again','/exit'],true);assert.deepEqual(calls[1].history,[]);});
