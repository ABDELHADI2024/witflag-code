import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listModels} from '../src/models.mjs';
test('model discovery normalizes IDs and reports partial results',async()=>{
 const result=await listModels('openrouter',{env:{OPENROUTER_API_KEY:'probe'},transport:async(url,opts)=>{
 assert.equal(url.href,'https://openrouter.ai/api/v1/models');assert.equal(opts.headers.Authorization,'Bearer probe');assert.equal(opts.redirect,'error');
 return Response.json({data:[{id:'vendor/model'},{id:'a'},{id:'a'},{id:'bad id'}],has_more:true});
 }});
 assert.deepEqual(result,{models:['a','vendor/model'],partial:true});
});
test('model discovery rejects HTTP errors and oversized responses',async()=>{
 const env={OPENAI_API_KEY:'probe'};
 await assert.rejects(listModels('openai',{env,transport:async()=>new Response('',{status:401})}),/HTTP 401/);
 await assert.rejects(listModels('openai',{env,transport:async()=>new Response('x'.repeat(2097153))}),/too large/);
});

test('Anthropic discovery uses native headers',async()=>{
 const result=await listModels('anthropic',{env:{ANTHROPIC_API_KEY:'probe'},transport:async(url,opts)=>{
 assert.equal(url.href,'https://api.anthropic.com/v1/models');assert.equal(opts.headers['x-api-key'],'probe');assert.equal(opts.headers['anthropic-version'],'2023-06-01');
 return Response.json({data:[{id:'claude-probe'}],has_more:true});
 }});
 assert.deepEqual(result,{models:['claude-probe'],partial:true});
});
test('Gemini discovery filters non-generative models',async()=>{
 const result=await listModels('gemini',{env:{GEMINI_API_KEY:'probe'},transport:async(url,opts)=>{
 assert.equal(url.href,'https://generativelanguage.googleapis.com/v1beta/models');assert.equal(opts.headers['x-goog-api-key'],'probe');
 return Response.json({models:[{name:'models/gemini-probe',supportedGenerationMethods:['generateContent']},{name:'models/embed',supportedGenerationMethods:['embedContent']}],nextPageToken:undefined});
 }});
 assert.deepEqual(result,{models:['gemini-probe'],partial:false});
});

test('Gemini pagination stays on the same origin',async()=>{
 let calls=0;
 const result=await listModels('gemini',{env:{GEMINI_API_KEY:'probe'},transport:async(url)=>{
 assert.equal(url.origin,'https://generativelanguage.googleapis.com');
 calls++;
 if(calls===2)assert.equal(url.searchParams.get('pageToken'),'cursor');
 return Response.json({models:[{name:'models/m'+calls,supportedGenerationMethods:['generateContent']}],...(calls===1?{nextPageToken:'cursor'}:{})});
 }});
 assert.equal(calls,2);assert.deepEqual(result,{models:['m1','m2'],partial:false});
});
