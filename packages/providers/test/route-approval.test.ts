import {test} from "node:test";
import assert from "node:assert/strict";
import {createCompatibleProvider} from "../src/compatible.ts";
import type {Request} from "../../providers/src/index.ts";
const policy={capabilities:["network.request","spending.incur"] as const,allowedOrigins:["https://api.example.test"],maxSpendUsd:0.05};
function provider(overrides:Partial<Parameters<typeof createCompatibleProvider>[0]>={}){
 let keyReads=0,requests:{url:string;headers:Record<string,string>}[]=[];
 const p=createCompatibleProvider({id:"prov",endpoint:"https://api.example.test/v1/chat/completions",policy,modelIds:["m1"],
  getKey:async()=>{keyReads++;return "secret";},
  authorize:async()=>true,
  transport:async(url:any,init:any)=>{requests.push({url:String(url),headers:init?.headers??{}});return new Response("data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\ndata: [DONE]\n\n",{status:200,headers:{"content-type":"text/event-stream"}});}
 ,...overrides});
 return {p,keyReads:()=>keyReads,requests};
}
const req=(signal:AbortSignal):Request=>({modelId:"m1",messages:[{role:"user",content:"hi"}],signal});
test("provider configuration rejects non-https or credential-bearing endpoints",()=>{
 assert.throws(()=>createCompatibleProvider({id:"prov",endpoint:"http://api.example.test/x",policy,modelIds:["m1"],getKey:async()=>"k",authorize:async()=>true}));
 assert.throws(()=>createCompatibleProvider({id:"prov",endpoint:"https://u:p@api.example.test/x",policy,modelIds:["m1"],getKey:async()=>"k",authorize:async()=>true}));
});
test("denied authorization never reads the key nor transmits it",async()=>{
 const {p,keyReads,requests}=provider({authorize:async()=>false});
 await assert.rejects(async()=>{for await(const ev of p.stream(req(new AbortController().signal)))void ev;});
 assert.equal(keyReads(),0);assert.equal(requests.length,0);
});
test("the key is sent only to the configured approved endpoint",async()=>{
 const {p,keyReads,requests}=provider();
 for await(const ev of p.stream(req(new AbortController().signal))){if(ev.type==="done")break;}
 assert.equal(keyReads(),1);assert.equal(requests.length,1);
 assert.equal(requests[0].url,"https://api.example.test/v1/chat/completions");
 assert.equal(requests[0].headers.Authorization,"Bearer secret");
});
test("unregistered model ids are refused before any network request",async()=>{
 const {p,requests}=provider();
 const bad={...req(new AbortController().signal),modelId:"other"};
 await assert.rejects(async()=>{for await(const ev of p.stream(bad))void ev;});
 assert.equal(requests.length,0);
});
