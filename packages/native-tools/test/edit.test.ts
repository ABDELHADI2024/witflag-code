import {test} from "node:test";import assert from "node:assert/strict";import {ToolRegistry} from "../../extensions/src/index.ts";import {prepareEdit,verifyProposal} from "../src/edit.ts";
function fixture(text:string){const r=new ToolRegistry();r.register({id:"native.read",source:"fixture",description:"read",permission:"read"},()=>true,async()=>text);return r;}
const signal=new AbortController().signal;
test("prepare exact replacement and reject stale source",async()=>{const p=await prepareEdit(fixture("hello"),"a.txt","hello","world",async()=>true,signal);assert.equal(p.after,"world");assert.equal(verifyProposal(p,"hello"),true);assert.equal(verifyProposal(p,"changed"),false);});
test("ambiguous replacement rejected",async()=>{await assert.rejects(prepareEdit(fixture("aaa"),"a.txt","aa","b",async()=>true,signal));});
test("denied read prevents proposal",async()=>{await assert.rejects(prepareEdit(fixture("hello"),"a.txt","hello","world",async()=>false,signal));});
