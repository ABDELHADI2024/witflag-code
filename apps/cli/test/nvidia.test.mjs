import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {ask} from '../src/ask.mjs';
import {listModels} from '../src/models.mjs';
const bin=fileURLToPath(new URL('../bin/witflag.mjs',import.meta.url));
const SECRET='FAKE-NVIDIA-KEY-lot03-probe-77d1';
const frame=(obj)=>'data: '+JSON.stringify(obj)+'\n\n';
const sseText=(text,usage)=>frame({choices:[{delta:{content:text}}]})+(usage?frame({choices:[{delta:{}}],usage:{prompt_tokens:usage[0],completion_tokens:usage[1]}}):'')+'data: [DONE]\n\n';

test('nvidia ask streams text and usage through the real adapter with bearer auth',async()=>{
 let url,headers,body;
 const transport=async(u,init)=>{url=String(u);headers=new Headers(init.headers);body=JSON.parse(String(init.body));return new Response(sseText('READY',[11,4]),{headers:{'content-type':'text/event-stream'}});};
 let answer='';
 const usage=await ask({provider:'nvidia',model:'nemotron-3-ultra-550b-a55b',prompt:'Reply READY',env:{NVIDIA_API_KEY:SECRET},transport,signal:new AbortController().signal,onText:t=>answer+=t});
 assert.equal(answer,'READY');
 assert.deepEqual(usage,{inputTokens:11,outputTokens:4});
 assert.equal(url,'https://integrate.api.nvidia.com/v1/chat/completions');
 assert.equal(headers.get('authorization'),'Bearer '+SECRET);
 assert.equal(body.model,'nemotron-3-ultra-550b-a55b');
 assert.equal(body.stream,true);
});

test('nvidia ask surfaces tool calls from the real adapter',async()=>{
 const transport=async()=>new Response(
   frame({choices:[{delta:{tool_calls:[{index:0,id:'call_1',function:{name:'read_file',arguments:'{"name":"x.txt"}'}}]}}]})+'data: [DONE]\n\n',
   {headers:{'content-type':'text/event-stream'}});
 const calls=[];
 await ask({provider:'nvidia',model:'nemotron-3-ultra-550b-a55b',prompt:'Read x',env:{NVIDIA_API_KEY:SECRET},transport,signal:new AbortController().signal,tools:[{type:'function',function:{name:'read_file',description:'Read',parameters:{type:'object',properties:{name:{type:'string'}},required:['name']}}}],onToolCall:c=>calls.push(c),onText:()=>{}});
 assert.deepEqual(calls,[{id:'call_1',name:'read_file',argumentsJson:'{"name":"x.txt"}'}]);
});

test('nvidia ask sends exactly the reference NIM request shape',async()=>{
 let method,headers,body;
 const transport=async(u,init)=>{method=init.method;headers=new Headers(init.headers);body=JSON.parse(String(init.body));return Response.json({choices:[{message:{content:'ok'}}],usage:{prompt_tokens:1,completion_tokens:1}});};
 const texts=[];
 await ask({provider:'nvidia',model:'nvidia/nemotron-3.5-bolt-e4b',prompt:'ping',env:{NVIDIA_API_KEY:SECRET},transport,signal:new AbortController().signal,onText:t=>texts.push(t)});
 assert.equal(method,'POST');
 assert.equal(headers.get('content-type'),'application/json');
 assert.equal(headers.get('accept'),'application/json');
 assert.deepEqual(Object.keys(body).sort(),['messages','model','stream']);
 assert.equal(body.stream,false);
 assert.equal(body.model,'nvidia/nemotron-3.5-bolt-e4b');
 assert.deepEqual(body.messages,[{role:'user',content:'ping'}]);
 assert.equal(texts.join(''),'ok');
});

test('nvidia bolt with tools still requests an event stream',async()=>{
 let headers,body;
 const transport=async(u,init)=>{headers=new Headers(init.headers);body=JSON.parse(String(init.body));return new Response(sseText('ok',[1,1]),{headers:{'content-type':'text/event-stream'}});};
 await ask({provider:'nvidia',model:'nvidia/nemotron-3.5-bolt-e4b',prompt:'ping',env:{NVIDIA_API_KEY:SECRET},transport,signal:new AbortController().signal,tools:[{type:'function',function:{name:'read_file',description:'Read',parameters:{type:'object',properties:{},required:[]}}}],onText:()=>{}});
 assert.equal(headers.get('accept'),'text/event-stream');
 assert.equal(body.stream,true);
});

test('nvidia without a key fails naming NVIDIA_API_KEY and never reaches transport',async()=>{
 let called=false;
 const transport=async()=>{called=true;return new Response(sseText('x'),{headers:{'content-type':'text/event-stream'}});};
 await assert.rejects(ask({provider:'nvidia',model:'nemotron-3-ultra-550b-a55b',prompt:'hi',env:{},vault:{get:async()=>null},transport,signal:new AbortController().signal}),/Set NVIDIA_API_KEY/);
 assert.equal(called,false);
});

test('nvidia model discovery targets the NIM models endpoint with bearer auth',async()=>{
 let url,headers;
 const result=await listModels('nvidia',{env:{NVIDIA_API_KEY:SECRET},transport:async(u,init)=>{url=String(u);headers=new Headers(init.headers);return Response.json({object:'list',data:[{id:'nvidia/nemotron-mini-4b-instruct'},{id:'nemotron-3-ultra-550b-a55b'}]});}});
 assert.equal(url,'https://integrate.api.nvidia.com/v1/models');
 assert.equal(headers.get('authorization'),'Bearer '+SECRET);
 assert.deepEqual(result,{models:['nemotron-3-ultra-550b-a55b','nvidia/nemotron-mini-4b-instruct'],partial:false});
});

test('CLI providers list exposes nvidia and auth status never prints the key',()=>{
 const run=(...args)=>spawnSync(process.execPath,[bin,...args],{encoding:'utf8',env:{...process.env,NVIDIA_API_KEY:SECRET}});
 const providers=run('providers','list');
 assert.equal(providers.status,0,providers.stderr);
 assert.ok(providers.stdout.includes('"id": "nvidia"'));
 assert.ok(providers.stdout.includes('"adapter": "nvidia"'));
 assert.ok(!providers.stdout.includes(SECRET));
 const status=run('auth','status');
 assert.equal(status.status,0,status.stderr);
 assert.ok(status.stdout.includes('"provider": "nvidia"'));
 assert.ok(status.stdout.includes('"source": "environment"'));
 assert.ok(!status.stdout.includes(SECRET));
});
