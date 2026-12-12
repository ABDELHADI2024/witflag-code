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
const toolHistory=(result:string)=>[
 {role:"user",content:"Read it"},
 {role:"assistant",content:"",toolCalls:[{id:"call_1",name:"read_file",argumentsJson:'{"name":"x.txt"}'}]},
 {role:"tool",toolCallId:"call_1",content:result},
];
test("Gemini wraps non-object tool results so functionResponse.response is always a Struct",async()=>{
 const seen:any[]=[];
 const provider=createGeminiProvider({id:"gemini",endpoint:"https://api.example.test/v1beta",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true,transport:async(_u,init)=>{seen.push(JSON.parse(String(init?.body)));return new Response(sse([{candidates:[{content:{parts:[{text:"ok"}]},finishReason:"STOP"}]}]),{headers:{"content-type":"text/event-stream"}});}});
 const run=async(messages:any[])=>{for await(const _ of provider.stream({modelId:"m",messages,signal:new AbortController().signal})){};};
 await run(toolHistory(JSON.stringify("raw file content")));
 assert.deepEqual(seen.at(-1).contents.at(-1).parts[0].functionResponse.response,{content:"raw file content"});
 await run(toolHistory(JSON.stringify({matches:[]})));
 assert.deepEqual(seen.at(-1).contents.at(-1).parts[0].functionResponse.response,{matches:[]});
 await run(toolHistory(JSON.stringify([1,2])));
 assert.deepEqual(seen.at(-1).contents.at(-1).parts[0].functionResponse.response,{content:[1,2]});
 await run(toolHistory("not json at all"));
 assert.deepEqual(seen.at(-1).contents.at(-1).parts[0].functionResponse.response,{content:"not json at all"});
 assert.equal(seen.at(-1).contents[1].parts[0].functionCall.id,"call_1");
});
test("Anthropic encodes tool history as tool_use/tool_result with matching ids",async()=>{
 let sent:any;
 const provider=createAnthropicProvider({id:"anthropic",endpoint:"https://api.example.test/v1/messages",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true,transport:async(_u,init)=>{sent=JSON.parse(String(init?.body));return new Response(sse([{type:"message_start",message:{usage:{input_tokens:1}}},{type:"message_delta",usage:{output_tokens:1}},{type:"message_stop"}]),{headers:{"content-type":"text/event-stream"}});}});
 for await(const _ of provider.stream({modelId:"m",messages:[{role:"system",content:"SYS"},...toolHistory(JSON.stringify("raw"))],signal:new AbortController().signal})){}
 assert.equal(sent.system,"SYS");
 assert.deepEqual(sent.messages[1].content[0],{type:"tool_use",id:"call_1",name:"read_file",input:{name:"x.txt"}});
 assert.deepEqual(sent.messages[2],{role:"user",content:[{type:"tool_result",tool_use_id:"call_1",content:JSON.stringify("raw")}]});
});
test("Compatible stream requires the [DONE] terminator and honours mid-stream abort",async()=>{
 const cut=createCompatibleProvider({id:"openai",endpoint:"https://api.example.test/v1/chat/completions",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true,transport:async()=>new Response(sse([{choices:[{delta:{content:"hi"},finish_reason:"stop"}]}]),{headers:{"content-type":"text/event-stream"}})});
 await assert.rejects((async()=>{for await(const _ of cut.stream({modelId:"m",messages:[{role:"user",content:"hi"}],signal:new AbortController().signal})){};})(),/Incomplete stream/);
 const ctl=new AbortController();
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(sse([{choices:[{delta:{content:"hi"}}]}])));ctl.signal.addEventListener("abort",()=>c.error(ctl.signal.reason),{once:true});}});
 const live=createCompatibleProvider({id:"openai",endpoint:"https://api.example.test/v1/chat/completions",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true,transport:async()=>new Response(body,{headers:{"content-type":"text/event-stream"}})});
 const pending=(async()=>{for await(const _ of live.stream({modelId:"m",messages:[{role:"user",content:"hi"}],signal:ctl.signal})){};})();
 setTimeout(()=>ctl.abort(),30);
 await assert.rejects(pending,(e:any)=>e?.name==="AbortError");
});
test("Compatible encodes tool history as tool_calls/tool_call_id with matching ids",async()=>{
 let sent:any;
 const provider=createCompatibleProvider({id:"openai",endpoint:"https://api.example.test/v1/chat/completions",policy,modelIds:["m"],getKey:async()=>"k",authorize:async()=>true,transport:async(_u,init)=>{sent=JSON.parse(String(init?.body));return new Response(sse([{choices:[{delta:{content:"ok"}}]}])+"data: [DONE]\n\n",{headers:{"content-type":"text/event-stream"}});}});
 for await(const _ of provider.stream({modelId:"m",messages:toolHistory(JSON.stringify("raw")),signal:new AbortController().signal})){}
 assert.deepEqual(sent.messages[1].tool_calls,[{id:"call_1",type:"function",function:{name:"read_file",arguments:'{"name":"x.txt"}'}}]);
 assert.deepEqual(sent.messages[2],{role:"tool",content:JSON.stringify("raw"),tool_call_id:"call_1"});
});
