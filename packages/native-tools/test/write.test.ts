import {test} from "node:test";import assert from "node:assert/strict";import {createHash} from "node:crypto";import * as path from "node:path";import {Gateway} from "../../gateway/src/index.ts";import {applyEdit} from "../src/write.ts";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const p={path:"a.txt",before:"old",after:"new",beforeHash:hash("old"),afterHash:hash("new")};
test("checkpoint precedes replacement and result is verified",async()=>{const root=path.resolve("fixture");const g=new Gateway({policy:{capabilities:["workspace.write"],workspaceRoot:root},budgetMicros:0,approve:async()=>true,audit:async()=>{}});let content="old";let saved=false;const result=await applyEdit(g,{approve:async()=>true,checkpoint:async()=>{saved=true;return "c1";},read:async()=>content,compareAndReplace:async(_,expected,replacement)=>{assert.ok(saved);assert.equal(content,expected);content=replacement;}},root,"fixture",p,new AbortController().signal);assert.equal(result.status,"verified");assert.equal(content,"new");});

test("external modification conflicts before replacement",async()=>{
 const root=path.resolve("fixture");
 const g=new Gateway({policy:{capabilities:["workspace.write"],workspaceRoot:root},budgetMicros:0,approve:async()=>true,audit:async()=>{}});
 let replacements=0;
 await assert.rejects(applyEdit(g,{
  approve:async()=>true,
  checkpoint:async()=>{throw Error("checkpoint must not be reached")},
  read:async()=> "externally changed",
  compareAndReplace:async()=>{replacements++}
 },root,"fixture",p,new AbortController().signal),(error:unknown)=>error instanceof Error&&error.message==="Edit conflict");
 assert.equal(replacements,0);
});
