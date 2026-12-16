import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveCredential,credentialStatus} from '../src/credentials.mjs';
import {providerCatalog} from '../src/provider-catalog.mjs';
test('BYOK environment takes precedence over vault',async()=>{
 const vault={get:async()=>{throw Error('must not call vault');}};
 assert.equal(await resolveCredential('openai',{env:{OPENAI_API_KEY:'probe-env'},vault}),'probe-env');
 assert.equal(await resolveCredential('openai',{env:{},vault:{get:async()=> 'probe-vault'}}),'probe-vault');
 await assert.rejects(resolveCredential('openai',{env:{}}),/Set OPENAI_API_KEY/);
 await assert.rejects(resolveCredential('openai',{env:{OPENAI_API_KEY:'bad\nkey'}}),/Invalid credential/);
 await assert.rejects(resolveCredential('__proto__',{env:{}}),/Unsupported provider/);
});
test('credential status never returns secret values',async()=>{
 const result=await credentialStatus({env:{OPENAI_API_KEY:'probe-secret'},vault:{get:async p=>p==='gemini'?'probe-vault':null}});
 assert.deepEqual(result.slice(0,3),[{provider:'openai',source:'environment',configured:true},{provider:'anthropic',source:'vault',configured:false},{provider:'gemini',source:'vault',configured:true}]);
 assert.equal(result.length,Object.values(providerCatalog).filter(p=>p.credential!==null).length);
 assert.ok(result.slice(3).every(p=>!p.configured));
 assert.ok(!JSON.stringify(result).includes('probe-'));
});
