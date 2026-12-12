import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry} from "../../providers/src/index.ts";
import type {Provider,ProviderEvent,Request} from "../../providers/src/index.ts";
import {runChat,streamChat,streamToolChatWithFailover} from "../src/chat.ts";
import {ProviderFailure} from "../../providers/src/availability.ts";
import {ToolRegistry} from "../../extensions/src/index.ts";
import {ToolSession} from "../../native-tools/src/tool-calling.ts";
const input={route:{providerId:"fixture",modelId:"model"},messages:[{role:"user" as const,content:"hello"}],maxOutputBytes:64};
function fixture(events:ProviderEvent[],checkSignal=false){
 const registry=new Registry();
 registry.register({id:"fixture",async *stream(request:Request){for(const e of events){if(checkSignal&&e.type!=="done")request.signal.throwIfAborted();yield e;}}},[{...input.route,capabilities:["text","stream"]}]);
 return registry;
}
test("streamChat yields progressive text events and a final done with text",async()=>{
 const out=[];for await(const ev of streamChat(input,fixture([{type:"text",text:"he"},{type:"text",text:"y"},{type:"done"}]),async()=>true,new AbortController().signal))out.push(ev);
 assert.deepEqual(out.map(e=>e.type),["text","text","done"]);
 assert.equal(out.at(-1)?.type==="done"&&out.at(-1).text,"hey");
});
test("runChat returns observed usage from the stream",async()=>{
 const r=await runChat(input,fixture([{type:"text",text:"reply"},{type:"usage",inputTokens:3,outputTokens:5},{type:"done"}]),async()=>true,new AbortController().signal);
 assert.deepEqual(r.usage,{inputTokens:3,outputTokens:5});
 assert.equal(r.text,"reply");
});
test("cancellation mid-stream aborts the provider request",async()=>{
 const controller=new AbortController();
 const stream=streamChat(input,fixture([{type:"text",text:"a"},{type:"text",text:"b"},{type:"done"}],true),async()=>true,controller.signal);
 const first=await stream.next();assert.equal(first.value.type,"text");
 queueMicrotask(()=>controller.abort());
 await assert.rejects(async()=>{for await(const ev of stream){void ev;}});
});
test("denied or incomplete streams throw and yield nothing after denial",async()=>{
 await assert.rejects(async()=>{for await(const ev of streamChat(input,fixture([{type:"text",text:"x"}]),async()=>false,new AbortController().signal))void ev;});
 await assert.rejects(async()=>{for await(const ev of streamChat(input,fixture([{type:"text",text:"x"}]),async()=>true,new AbortController().signal))void ev;});
});
test("runChat rejects when the stream never completes",async()=>{
 await assert.rejects(runChat(input,fixture([{type:"text",text:"x"}]),async()=>true,new AbortController().signal));
});

test("image messages require the registered vision capability", async()=>{
 const noVision=fixture([{type:"done"}]);
 const imageInput={...input,messages:[{role:"user" as const,content:"describe",images:[{mediaType:"image/png" as const,data:"aGVsbG8="}]}]};
 await assert.rejects(async()=>{for await(const event of streamChat(imageInput,noVision,async()=>true,new AbortController().signal))void event;},/unavailable or incompatible/);
});

function fallbackSession(){
 const tools=new ToolRegistry();
 tools.register({id:"native.read",source:"native",description:"Read",permission:"workspace.read"},()=>true,async()=>({content:"fixture"}));
 return new ToolSession(tools,{authorize:async()=>true,disclose:async(_tool,result)=>JSON.stringify(result)},["native.read"]);
}
test("automatic chat failover resumes with the same conversation and announces continuity",async()=>{
 const first={providerId:"first",modelId:"m1"},second={providerId:"second",modelId:"m2"},messages=[{role:"user" as const,content:"keep this context"}];
 const registry=new Registry();
 registry.register({id:"first",async *stream(){throw new ProviderFailure("quota_exhausted");}},[{...first,capabilities:["text","stream","tools"]}]);
 registry.register({id:"second",async *stream(request){assert.deepEqual(request.messages,messages);yield {type:"text" as const,text:"resumed reply"};yield {type:"usage" as const,inputTokens:4,outputTokens:2};yield {type:"done" as const};}},[{...second,capabilities:["text","stream","tools"]}]);
 const events=[];
 for await(const event of streamToolChatWithFailover({route:first,messages,maxOutputBytes:64},registry,async()=>true,fallbackSession(),new AbortController().signal,async state=>{assert.equal((state.failure as ProviderFailure).kind,"quota_exhausted");assert.deepEqual(state.messages,messages);return second;}))events.push(event);
 assert.deepEqual(events.filter(e=>e.type==="continuity").map(e=>e.status),["switching","resumed"]);
 assert.equal(events.filter(e=>e.type==="text").length,1);
 assert.equal(events.at(-1)?.type,"done");
});
test("chat failover never replays a partial response",async()=>{
 const first={providerId:"first",modelId:"m1"},second={providerId:"second",modelId:"m2"},messages=[{role:"user" as const,content:"do not replay"}];
 const registry=new Registry();registry.register({id:"first",async *stream(){yield {type:"text" as const,text:"partial"};throw new ProviderFailure("unavailable");}},[{...first,capabilities:["text","stream","tools"]}]);registry.register({id:"second",async *stream(){yield {type:"done" as const};}},[{...second,capabilities:["text","stream","tools"]}]);
 let fallbackCalls=0;const received=[];
 await assert.rejects(async()=>{for await(const event of streamToolChatWithFailover({route:first,messages,maxOutputBytes:64},registry,async()=>true,fallbackSession(),new AbortController().signal,async()=>{fallbackCalls++;return second;}))received.push(event);});
 assert.equal(fallbackCalls,0);assert.equal(received[0]?.type,"text");
});
