import {test} from "node:test";
import assert from "node:assert/strict";
import {createAnthropicProvider} from "../src/anthropic.ts";
import {createGeminiProvider} from "../src/gemini.ts";
import {createCompatibleProvider} from "../src/compatible.ts";
const policy={capabilities:["network.request" as const],allowedOrigins:["https://api.example.test"]};
const request=(messages:any[],tools:any[]=[])=>({modelId:"fixture-model",messages,tools,signal:new AbortController().signal});
const sse=(frames:any[])=>frames.map(frame=>"data: "+JSON.stringify(frame)+"\n\n").join("");
test("Anthropic native stream encodes images and returns streamed tool calls",async()=>{
 let sent:any;
 const provider=createAnthropicProvider({id:"anthropic",endpoint:"https://api.example.test/v1/messages",policy,modelIds:["fixture-model"],getKey:async()=>"secret",authorize:async()=>true,transport:async(_url,init)=>{sent=JSON.parse(String(init?.body));assert.equal(new Headers(init?.headers).get("x-api-key"),"secret");return new Response(sse([
  {type:"message_start",message:{usage:{input_tokens:8}}},
  {type:"content_block_start",index:0,content_block:{type:"text",text:""}},
  {type:"content_block_delta",index:0,delta:{type:"text_delta",text:"Reading."}},
  {type:"content_block_stop",index:0},
  {type:"content_block_start",index:1,content_block:{type:"tool_use",id:"call_1",name:"native_read",input:{}}},
  {type:"content_block_delta",index:1,delta:{type:"input_json_delta",partial_json:'{"name":"README.md"}'}},
  {type:"content_block_stop",index:1},
  {type:"message_delta",usage:{output_tokens:4}},
  {type:"message_stop"}
 ]),{headers:{"content-type":"text/event-stream"}});}});
 const events=[];for await(const event of provider.stream(request([{role:"user",content:"Read this",images:[{mediaType:"image/png",data:"aGVsbG8="}]}],[{type:"function",function:{name:"native_read",description:"Read",parameters:{type:"object"}}}])))events.push(event);
 assert.equal(sent.messages[0].content[1].source.media_type,"image/png");
 assert.equal(sent.tools[0].name,"native_read");
 assert.ok(events.some(e=>e.type==="text"&&e.text==="Reading."));
 assert.deepEqual(events.find(e=>e.type==="tool_call")?.call,{id:"call_1",name:"native_read",argumentsJson:'{"name":"README.md"}'});
 assert.ok(events.some(e=>e.type==="usage"&&e.inputTokens===8&&e.outputTokens===4));
 assert.equal(events.at(-1)?.type,"done");
});
test("Gemini native stream encodes image and function declaration and parses function call",async()=>{
  let sent:any,endpoint="";
  const provider=createGeminiProvider({id:"gemini",endpoint:"https://api.example.test/v1beta",policy,modelIds:["fixture-model"],getKey:async()=>"secret",authorize:async()=>true,transport:async(url,init)=>{endpoint=String(url);sent=JSON.parse(String(init?.body));assert.equal(new Headers(init?.headers).get("x-goog-api-key"),"secret");return new Response(sse([{candidates:[{content:{parts:[{functionCall:{id:"gcall",name:"native_read",args:{name:"README.md"}}}]},finishReason:"STOP"}],usageMetadata:{promptTokenCount:7,candidatesTokenCount:3}}]),{headers:{"content-type":"text/event-stream"}});}});
  const events=[];for await(const event of provider.stream(request([{role:"user",content:"Read this",images:[{mediaType:"image/jpeg",data:"aGVsbG8="}]}],[{type:"function",function:{name:"native_read",description:"Read",parameters:{type:"object"}}}])))events.push(event);
  assert.match(endpoint,/models\/fixture-model:streamGenerateContent\?alt=sse$/);
  assert.equal(sent.contents[0].parts[1].inline_data.mime_type,"image/jpeg");
  assert.equal(sent.tools[0].function_declarations[0].name,"native_read");
  assert.deepEqual(events.find(e=>e.type==="tool_call")?.call,{id:"gcall",name:"native_read",argumentsJson:'{"name":"README.md"}'});
  assert.ok(events.some(e=>e.type==="usage"&&e.inputTokens===7&&e.outputTokens===3));
  assert.equal(events.at(-1)?.type,"done");
});

test("all native adapters reject invalid requests identically",async()=>{
  const badImage={mediaType:"image/png",data:"not-base64!!!"};
  const providers=[
    createAnthropicProvider({id:"anthropic",endpoint:"https://api.example.test/v1/messages",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true}),
    createGeminiProvider({id:"gemini",endpoint:"https://api.example.test/v1beta",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true}),
    createCompatibleProvider({id:"compatible",endpoint:"https://api.example.test/v1/chat/completions",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true}),
  ];
  const baseReq={modelId:"unknown",messages:[{role:"user",content:"hi"}],signal:new AbortController().signal};
  const badImgReq={modelId:"m",messages:[{role:"user",content:"hi",images:[badImage]}],signal:new AbortController().signal};
  const run=async(p:any,req:any)=>{for await(const _ of p.stream(req)){};}
  for(const p of providers){
    await assert.rejects(run(p,baseReq),/Invalid request/);
    await assert.rejects(run(p,badImgReq),/Invalid request/);
  }
  const denying={...policy,allowedOrigins:[]};
  const blocked=createAnthropicProvider({id:"anthropic",endpoint:"https://api.example.test/v1/messages",policy:denying,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true});
  await assert.rejects(run(blocked,{modelId:"m",messages:[{role:"user",content:"hi"}],signal:new AbortController().signal}),/Provider request denied/);
});
