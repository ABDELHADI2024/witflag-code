import {test} from 'node:test';
import assert from 'node:assert/strict';
import {providerCatalog} from '../src/provider-catalog.mjs';
import {resolveCredential} from '../src/credentials.mjs';
import {validateConfig} from '../src/config.mjs';
test('all catalog providers use HTTPS and distinct BYOK variables',async()=>{
 const keys=new Set();
 for(const [id,p] of Object.entries(providerCatalog)){
  if(p.credential===null){assert.equal(new URL(p.endpoint).hostname,'127.0.0.1');assert.equal(validateConfig({provider:id}).provider,id);continue;}
  assert.equal(new URL(p.endpoint).protocol,'https:');
  assert.ok(!keys.has(p.credential));keys.add(p.credential);
  assert.equal(await resolveCredential(id,{env:{[p.credential]:'probe-key'}}),'probe-key');
  assert.equal(validateConfig({provider:id}).provider,id);
 }
 assert.equal(keys.size,11);
});

test('local discovery never sends cloud credentials',async()=>{
 const {listModels}=await import('../src/models.mjs');
 for(const provider of ['ollama','lmstudio']){
 const result=await listModels(provider,{env:{OPENAI_API_KEY:'probe'},transport:async(url,opts)=>{
 assert.equal(url.hostname,'127.0.0.1');assert.equal(opts.headers.Authorization,undefined);assert.equal(opts.redirect,'error');
 return Response.json({data:[{id:'local-model'}]});
 }});
 assert.deepEqual(result,{models:['local-model'],partial:false});
 }
});
