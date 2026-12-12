import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry} from "../../providers/src/index.ts";
import type {ProviderEvent} from "../../providers/src/index.ts";
import {runChat} from "../src/chat.ts";
const input={route:{providerId:"fixture",modelId:"model"},messages:[{role:"user" as const,content:"hello"}],maxOutputBytes:64};
function fixture(events:ProviderEvent[]=[{type:"text",text:"reply"},{type:"done"}]){
 const registry=new Registry();let calls=0;
 registry.register({id:"fixture",async *stream(){calls++;yield* events;}},[{...input.route,capabilities:["text","stream"]}]);
 return {registry,calls:()=>calls};
}
test("authorized chat returns completed synthetic reply",async()=>{const f=fixture();assert.equal((await runChat(input,f.registry,async()=>true,new AbortController().signal)).text,"reply");assert.equal(f.calls(),1);});
test("denied chat does not invoke provider",async()=>{const f=fixture();await assert.rejects(runChat(input,f.registry,async()=>false,new AbortController().signal));assert.equal(f.calls(),0);});
test("chat rejects incomplete or oversized output",async()=>{for(const events of [[{type:"text",text:"reply"}],[{type:"text",text:"x".repeat(65)},{type:"done"}]] as ProviderEvent[][]){await assert.rejects(runChat(input,fixture(events).registry,async()=>true,new AbortController().signal));}});
test("aborted chat does not invoke provider",async()=>{const f=fixture(),c=new AbortController();c.abort();await assert.rejects(runChat(input,f.registry,async()=>true,c.signal));assert.equal(f.calls(),0);});
