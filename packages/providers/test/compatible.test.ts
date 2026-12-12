import {test} from "node:test";
import assert from "node:assert/strict";
import {createCompatibleProvider} from "../src/compatible.ts";

test("authorized fixture stream and denied model", async () => {
  let calls = 0;
  const provider = createCompatibleProvider({
    id: "fixture",
    endpoint: "https://example.invalid/chat",
    policy: {capabilities: ["network.request"], allowedOrigins: ["https://example.invalid"]},
    modelIds: ["m"],
    getKey: async () => "fixture",
    authorize: async () => true,
    transport: async () => {
      calls++;
      return new Response(
        'data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n',
        {headers: {"content-type": "text/event-stream"}},
      );
    },
  });
  const request = {modelId: "m", messages: [], signal: new AbortController().signal};
  const events = [];
  for await (const event of provider.stream(request)) events.push(event);
  assert.deepEqual(events, [{type: "text", text: "hello"}, {type: "done"}]);
  await assert.rejects(async () => {
    for await (const event of provider.stream({...request, modelId: "unknown"})) void event;
  });
  assert.equal(calls, 1);
});

test("streams fragmented OpenAI-compatible tool call", async () => {
  const frames = [
    {choices: [{delta: {tool_calls: [{index: 0, id: "call_1", type: "function", function: {name: "native_read", arguments: '{"name":'}}]}}]},
    {choices: [{delta: {tool_calls: [{index: 0, function: {arguments: '"README.md"}'}}]}}]},
  ];
  const provider = createCompatibleProvider({
    id: "fixture",
    endpoint: "https://example.invalid/chat",
    policy: {capabilities: ["network.request"], allowedOrigins: ["https://example.invalid"]},
    modelIds: ["m"],
    getKey: async () => "fixture",
    authorize: async () => true,
    transport: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.tools[0].function.name, "native_read");
      const stream = frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join("") + "data: [DONE]\n\n";
      return new Response(stream, {headers: {"content-type": "text/event-stream"}});
    },
  });
  const events = [];
  for await (const event of provider.stream({
    modelId: "m",
    messages: [],
    tools: [{type: "function", function: {name: "native_read", description: "Read", parameters: {type: "object"}}}],
    signal: new AbortController().signal,
  })) events.push(event);
  assert.equal(events[0]?.type, "tool_call");
  if (events[0]?.type === "tool_call") {
    assert.deepEqual(events[0].call, {id: "call_1", name: "native_read", argumentsJson: '{"name":"README.md"}'});
  }
});

test("encodes validated image attachments for a multimodal OpenAI-compatible request", async () => {
  let encoded:any;
  const provider = createCompatibleProvider({
    id: "fixture",
    endpoint: "https://example.invalid/chat",
    policy: {capabilities: ["network.request"], allowedOrigins: ["https://example.invalid"]},
    modelIds: ["vision-model"],
    getKey: async () => "fixture",
    authorize: async () => true,
    transport: async (_url, init) => {
      encoded = JSON.parse(String(init?.body)).messages;
      return new Response("data: [DONE]\n\n", {headers: {"content-type": "text/event-stream"}});
    },
  });
  for await (const event of provider.stream({modelId:"vision-model",messages:[{role:"user",content:"What is in this picture?",images:[{mediaType:"image/png",data:"aGVsbG8="}]}],signal:new AbortController().signal})) void event;
  assert.deepEqual(encoded[0].content, [
    {type:"text",text:"What is in this picture?"},
    {type:"image_url",image_url:{url:"data:image/png;base64,aGVsbG8="}},
  ]);
  await assert.rejects(async()=>{for await(const event of provider.stream({modelId:"vision-model",messages:[{role:"user",content:"bad",images:[{mediaType:"image/svg+xml" as any,data:"PHN2Zy8+"}]}],signal:new AbortController().signal}))void event;},/Invalid request/);
});

test("allows anonymous local Ollama-compatible HTTP and blocks non-loopback HTTP",async()=>{
 let authorization:string|null="present";
 const provider=createCompatibleProvider({id:"ollama",endpoint:"http://127.0.0.1:11434/v1/chat/completions",policy:{capabilities:["network.request"],allowedOrigins:["http://127.0.0.1:11434"]},modelIds:["llama"],getKey:async()=>undefined,authorize:async()=>true,allowAnonymous:true,transport:async(_url,init)=>{authorization=new Headers(init?.headers).get("authorization");return new Response("data: [DONE]\n\n",{headers:{"content-type":"text/event-stream"}});}});
 for await(const event of provider.stream({modelId:"llama",messages:[{role:"user",content:"hi"}],signal:new AbortController().signal}))void event;
 assert.equal(authorization,null);
 assert.throws(()=>createCompatibleProvider({id:"ollama",endpoint:"http://example.com/v1/chat/completions",policy:{capabilities:["network.request"],allowedOrigins:[]},modelIds:["llama"],getKey:async()=>undefined,authorize:async()=>true,allowAnonymous:true}),/Invalid provider configuration/);
});
