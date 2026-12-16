import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask } from '../src/ask.mjs';
import { ProviderFailure } from '../../../packages/providers/src/availability.ts';
const fixtures = {
 nvidia: ['NVIDIA_API_KEY','integrate.api.nvidia.com',[{choices:[{delta:{content:'hello'}}]},{usage:{prompt_tokens:2,completion_tokens:3}},'[DONE]']],
 openai: ['OPENAI_API_KEY','api.openai.com',[{choices:[{delta:{content:'hello'}}]},{usage:{prompt_tokens:2,completion_tokens:3}},'[DONE]']],
 anthropic: ['ANTHROPIC_API_KEY','api.anthropic.com',[{type:'message_start',message:{usage:{input_tokens:2}}},{type:'content_block_delta',delta:{type:'text_delta',text:'hello'}},{type:'message_delta',usage:{output_tokens:3}},{type:'message_stop'}]],
 gemini: ['GEMINI_API_KEY','generativelanguage.googleapis.com',[{candidates:[{content:{parts:[{text:'hello'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:2,candidatesTokenCount:3}}]],
};
for (const [provider,[key,host,events]] of Object.entries(fixtures)) test(provider+' streams text and usage', async () => {
 let output = '', calls = 0;
 const usage = await ask({provider,model:'test-model',prompt:'hi',signal:new AbortController().signal,env:{[key]:'test-key'},onText:t=>output+=t,transport:async (url,init)=>{
  if (provider === 'nvidia') {
    assert.equal(new Headers(init.headers).get('accept'), 'text/event-stream');
    assert.equal(JSON.parse(init.body).stream, true);
  }
  calls++; assert.equal(new URL(url).hostname,host); assert.equal(init.redirect,'error'); assert.equal(init.method,'POST');
  return new Response(events.map(e=>'data: '+(typeof e==='string'?e:JSON.stringify(e))+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
 }});
 assert.equal(calls,1); assert.equal(output,'hello'); assert.deepEqual(usage,{inputTokens:2,outputTokens:3});
});
test('missing key blocks transport',async()=>{await assert.rejects(ask({provider:'openai',model:'test',prompt:'hi',signal:new AbortController().signal,env:{},transport:()=>assert.fail('network')}),/OPENAI_API_KEY/);});
test('unsupported provider rejected',async()=>{await assert.rejects(ask({provider:'unknown',model:'test',prompt:'hi'}),/Unsupported/);});
test('aborted request blocks transport',async()=>{await assert.rejects(ask({provider:'openai',model:'test',prompt:'hi',signal:AbortSignal.abort(),env:{OPENAI_API_KEY:'test'},transport:()=>assert.fail('network')}));});
test('incomplete stream rejected',async()=>{await assert.rejects(ask({provider:'openai',model:'test',prompt:'hi',signal:new AbortController().signal,env:{OPENAI_API_KEY:'test'},transport:async()=>new Response('data: {}\n\n',{headers:{'content-type':'text/event-stream'}})}),/Incomplete/);});

test('NVIDIA Bolt chat requests one JSON completion and returns text and usage', async () => {
  const model = 'nvidia/nemotron-3.5-bolt-e4b';
  let output = '';
  let calls = 0;
  const usage = await ask({
    provider: 'nvidia', model, prompt: 'Bonjour',
    signal: new AbortController().signal, env: { NVIDIA_API_KEY: 'test-key' },
    onText: text => { output += text; },
    transport: async (url, init) => {
      calls++;
      assert.equal(new Headers(init.headers).get('accept'), 'application/json');
      assert.deepEqual(JSON.parse(init.body), {
        model, stream: false, messages: [{ role: 'user', content: 'Bonjour' }]
      });
      return Response.json({
        choices: [{ message: { content: 'Salut' } }],
        usage: { prompt_tokens: 2, completion_tokens: 1 }
      });
    }
  });
  assert.equal(calls, 1);
  assert.equal(output, 'Salut');
  assert.deepEqual(usage, { inputTokens: 2, outputTokens: 1 });
});

test('transient 503 before any output is retried', async () => {
  let calls = 0, output = '';
  const usage = await ask({
    provider: 'openai', model: 'test-model', prompt: 'hi',
    signal: new AbortController().signal, env: { OPENAI_API_KEY: 'test-key' },
    onText: t => { output += t; },
    transport: async () => {
      calls++;
      if (calls < 3) return Response.json({ status: 503, title: 'Service Unavailable', detail: 'no JetStream ack within 5000 ms' }, { status: 503, headers: { 'content-type': 'application/problem+json' } });
      return new Response('data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: {"choices":[{"delta":{}}],"usage":{"prompt_tokens":2,"completion_tokens":3}}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
    }
  });
  assert.equal(calls, 3);
  assert.equal(output, 'hello');
  assert.deepEqual(usage, { inputTokens: 2, outputTokens: 3 });
});

test('persistent 503 exhausts retries and surfaces status', async () => {
  let calls = 0;
  await assert.rejects(
    ask({ provider: 'openai', model: 'test-model', prompt: 'hi', signal: new AbortController().signal, env: { OPENAI_API_KEY: 'test-key' }, transport: async () => { calls++; return Response.json({ status: 503, title: 'Service Unavailable' }, { status: 503, headers: { 'content-type': 'application/problem+json' } }); } }),
    error => error instanceof ProviderFailure && error.kind === 'unavailable' && error.status === 503
  );
  assert.equal(calls, 3);
});

test('400 rejection is not retried', async () => {
  let calls = 0;
  await assert.rejects(
    ask({ provider: 'openai', model: 'test-model', prompt: 'hi', signal: new AbortController().signal, env: { OPENAI_API_KEY: 'test-key' }, transport: async () => { calls++; return Response.json({ error: { message: 'bad request' } }, { status: 400 }); } }),
    error => error instanceof ProviderFailure && error.status === 400
  );
  assert.equal(calls, 1);
});
