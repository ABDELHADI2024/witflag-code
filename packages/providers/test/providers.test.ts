import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry,chooseRoute} from "../src/index.ts";
import type {Provider} from "../src/index.ts";
const adapter=(id:string):Provider=>({id,async *stream(){yield {type:"done"};}});
function fixture(){const r=new Registry();r.register(adapter("a"),[{providerId:"a",modelId:"text",capabilities:["text"]}]);r.register(adapter("b"),[{providerId:"b",modelId:"vision",capabilities:["text","vision"]}]);return r;}
test("route by capability",()=>assert.equal(chooseRoute(fixture(),[{providerId:"a",modelId:"text"},{providerId:"b",modelId:"vision"}],["vision"],new Set(["a","b"])).providerId,"b"));
test("deny unauthorized fallback",()=>assert.throws(()=>chooseRoute(fixture(),[{providerId:"b",modelId:"vision"}],["vision"],new Set(["a"]))));
test("reject duplicate provider",()=>assert.throws(()=>fixture().register(adapter("a"),[])));
test("reject mismatched registration",()=>assert.throws(()=>new Registry().register(adapter("a"),[{providerId:"b",modelId:"x",capabilities:[]}])));

test("registerModel extends an adapter after initial route approval",()=>{
 const registry=fixture();
 registry.registerModel({providerId:"a",modelId:"second",capabilities:["text","stream"]});
 assert.doesNotThrow(()=>registry.resolve("a","second",["text","stream"]));
});
test("lists providers and models",()=>{
 const r=fixture();
 assert.deepEqual(r.listProviders(),["a","b"]);
 assert.equal(r.listModels("a").length,1);
 assert.equal(r.listModels("a")[0].modelId,"text");
 assert.equal(r.listModels().length,2);
});
test("rejects invalid capabilities on register",()=>{
 assert.throws(()=>new Registry().register({id:"x",async *stream(){yield {type:"done"};}},[{providerId:"x",modelId:"m",capabilities:["unknown"] as any}]));
});
test("unregisterModel removes model and provider when empty",()=>{
 const r=fixture();
 r.unregisterModel("a","text");
 assert.equal(r.listProviders().length,1);
 assert.throws(()=>r.resolve("a","text",["text"]));
});
test("unregisterProvider removes provider and its models",()=>{
 const r=fixture();
 r.unregisterProvider("a");
 assert.equal(r.listProviders().length,1);
 assert.equal(r.listModels().length,1);
 assert.throws(()=>r.resolve("a","text",["text"]));
});
test("unregister rejects unknown provider/model",()=>{
 const r=fixture();
 assert.throws(()=>r.unregisterProvider("zzz"));
 assert.throws(()=>r.unregisterModel("a","zzz"));
});
