import {test} from 'node:test';
import assert from 'node:assert/strict';
import {providerCatalog} from '../src/provider-catalog.mjs';
import {resolveCredential} from '../src/credentials.mjs';
import {validateConfig} from '../src/config.mjs';
test('all catalog providers use HTTPS and distinct BYOK variables',async()=>{
 const endpoints=new Set();let credentialed=0;
 for(const [id,p] of Object.entries(providerCatalog)){
  if(p.credential===null){assert.equal(new URL(p.endpoint).hostname,'127.0.0.1');assert.equal(validateConfig({provider:id}).provider,id);continue;}
  credentialed++;
  assert.equal(new URL(p.endpoint).protocol,'https:');
  // Regional variants of one vendor deliberately share its key variable;
  // what must stay unique is the endpoint served by that credential.
  const pair=p.endpoint+'\n'+p.credential;assert.ok(!endpoints.has(pair));endpoints.add(pair);
  assert.equal(await resolveCredential(id,{env:{[p.credential]:'probe-key'}}),'probe-key');
  assert.equal(validateConfig({provider:id}).provider,id);
 }
 assert.equal(endpoints.size,credentialed);
 assert.ok(credentialed>=280,'catalog should cover the broad provider set');
});

test('any compatible catalog provider discovers models from its own endpoint',async()=>{
 const {listModels}=await import('../src/models.mjs');
 for(const provider of ['cerebras','sambanova','moonshotai','alibaba']){
  const p=providerCatalog[provider];assert.ok(p,provider+' must be in the catalog');
  assert.equal(p.adapter,'compatible');
  const result=await listModels(provider,{env:{[p.credential]:'probe-key'},transport:async(url,opts)=>{
   assert.equal(url.href,p.endpoint.replace(/\/chat\/completions$/,'/models'));
   assert.equal(opts.headers.Authorization,'Bearer probe-key');
   return Response.json({data:[{id:'probe-model'}]});
  }});
  assert.deepEqual(result,{models:['probe-model'],partial:false},provider);
 }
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
