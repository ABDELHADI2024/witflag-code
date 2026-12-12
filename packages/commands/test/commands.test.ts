import {test} from "node:test";import assert from "node:assert/strict";import {CommandRegistry} from "../src/index.ts";
const meta={name:"/help",description:"Help",source:"builtin",permission:"read"};
test("search and execute",async()=>{const r=new CommandRegistry();r.register(meta,async a=>a);assert.equal(r.search("/he")[0].name,"/help");assert.equal(await r.execute("/help test",async()=>true,new AbortController().signal),"test");});
test("deny before handler",async()=>{const r=new CommandRegistry();let called=false;r.register(meta,async()=>{called=true;});await assert.rejects(r.execute("/help",async()=>false,new AbortController().signal));assert.equal(called,false);});
test("duplicate and removal",()=>{const r=new CommandRegistry();r.register(meta,async()=>{});assert.throws(()=>r.register(meta,async()=>{}));r.removeSource("builtin");assert.equal(r.search("/").length,0);});
