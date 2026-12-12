import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ask} from '../src/ask.mjs';
const providers=[['openai','OPENAI_API_KEY','WITFLAG_OPENAI_MODEL'],['anthropic','ANTHROPIC_API_KEY','WITFLAG_ANTHROPIC_MODEL'],['gemini','GEMINI_API_KEY','WITFLAG_GEMINI_MODEL']];
for(const [provider,key,modelVar] of providers){
 test('live '+provider+' text and tools',{skip:process.env.WITFLAG_LIVE_PROVIDERS!=='1'||!process.env[key]||!process.env[modelVar],timeout:120000},async()=>{
 const model=process.env[modelVar];let answer='';
 const usage=await ask({provider,model,prompt:'Reply with the word READY.',signal:AbortSignal.timeout(45000),onText:t=>answer+=t});
 assert.match(answer,/READY/i);assert.ok(usage);
 const calls=[];
 const tools=[{type:'function',function:{name:'echo_probe',description:'Echo a harmless test value',parameters:{type:'object',properties:{value:{type:'string'}},required:['value']}}}];
 await ask({provider,model,prompt:'Call echo_probe with value READY. Do not answer in text instead.',tools,signal:AbortSignal.timeout(45000),onToolCall:c=>calls.push(c)});
 assert.ok(calls.length>0);assert.equal(calls[0].name,'echo_probe');assert.equal(JSON.parse(calls[0].argumentsJson).value,'READY');
 });
}
