import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {ContinuityStore} from "../src/continuity-store.ts";
import type {ContinuitySnapshot} from "../src/continuity.ts";
function fixture(sequence=1):ContinuitySnapshot{return {checkpoint:{workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f",sequence,tasks:[{id:"t",state:"pending"}]},route:{providerId:"p",modelId:"m"},goal:"fixture",messages:[{role:"user",content:"continue"}],uncertainCallIds:[]};}
test("continuity survives database reopen",()=>{const dir=mkdtempSync(join(tmpdir(),"wit-cont-"));try{const path=join(dir,"state.db");const a=new ContinuityStore(path);try{a.save(fixture());}finally{a.close();}const b=new ContinuityStore(path);try{assert.deepEqual(b.load("w","m"),fixture());assert.equal(b.load("other","m"),undefined);}finally{b.close();}}finally{rmSync(dir,{recursive:true,force:true});}});
test("continuity rejects stale and skipped sequence",()=>{const s=new ContinuityStore(":memory:");try{assert.throws(()=>s.save(fixture(2)));s.save(fixture());assert.throws(()=>s.save(fixture()));assert.throws(()=>s.save(fixture(3)));s.save(fixture(2));assert.equal(s.load("w","m")?.checkpoint.sequence,2);}finally{s.close();}});
test("continuity preserves uncertain calls and rejects invalid replacement",()=>{const s=new ContinuityStore(":memory:");try{const a=fixture();a.uncertainCallIds=["call"];s.save(a);const b=fixture(2);b.goal="";assert.throws(()=>s.save(b));assert.deepEqual(s.load("w","m")?.uncertainCallIds,["call"]);}finally{s.close();}});

test("conversation snapshots remain workspace scoped and survive reopen",()=>{
 const dir=mkdtempSync(join(tmpdir(),"wit-conversation-"));
 try{
  const file=join(dir,"state.db"),snapshot:ContinuitySnapshot={checkpoint:{workspaceId:"workspace-a",missionId:"desktop-chat",revision:"desktop-chat-v1",fingerprint:"workspace-a",sequence:1,tasks:[]},route:{providerId:"synthetic",modelId:"fixture"},goal:"Desktop conversation",messages:[{role:"user",content:"private workspace history"}],uncertainCallIds:[]};
  const first=new ContinuityStore(file);try{first.save(snapshot);}finally{first.close();}
  const reopened=new ContinuityStore(file);try{assert.equal(reopened.load("workspace-a","desktop-chat")?.messages[0].content,"private workspace history");assert.equal(reopened.load("workspace-b","desktop-chat"),undefined);}finally{reopened.close();}
 }finally{rmSync(dir,{recursive:true,force:true});}
});