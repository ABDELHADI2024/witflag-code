import {test} from "node:test";import assert from "node:assert/strict";import {Registry} from "../../providers/src/index.ts";import {ToolRegistry} from "../../extensions/src/index.ts";import {ToolSession} from "../../native-tools/src/tool-calling.ts";import {streamToolChat} from "../src/chat.ts";

test("authorized compatible tool-calling loop returns tool output to model",async()=>{
 const route={providerId:"fixture",modelId:"model"};
 const tools=new ToolRegistry();tools.register({id:"native.read",source:"native",description:"Read file",permission:"workspace.read"},x=>!!x&&typeof x==="object"&&typeof (x as any).name==="string",async x=>({content:"file:"+String((x as any).name)}));
 let turn=0;const registry=new Registry();registry.register({id:"fixture",async *stream(request){if(turn++===0){yield {type:"tool_call" as const,call:{id:"call_1",name:"native_read",argumentsJson:'{"name":"README.md"}'}};yield {type:"done" as const};}else{assert.equal(request.messages.at(-1)?.role,"tool");assert.equal(request.messages.at(-1)?.content,'{"content":"file:README.md"}');yield {type:"text" as const,text:"I read the file."};yield {type:"done" as const};}}},[{...route,capabilities:["text","stream","tools"]}]);
 const session=new ToolSession(tools,{authorize:async()=>true,disclose:async(_tool,result)=>JSON.stringify(result)},["native.read"]),events=[];
 for await(const event of streamToolChat({route,messages:[{role:"user",content:"Read README"}],maxOutputBytes:4096},registry,async()=>true,session,new AbortController().signal))events.push(event);
 assert.ok(events.some(e=>e.type==="tool"&&e.toolId==="native.read"&&e.status==="returned"));assert.equal(events.at(-1)?.type,"done");assert.equal(turn,2);
});
