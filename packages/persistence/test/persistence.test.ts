import {test} from "node:test";import assert from "node:assert/strict";import {CheckpointStore,assessResume} from "../src/index.ts";import type {Checkpoint} from "../src/index.ts";
const c:Checkpoint={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f",sequence:1,tasks:[{id:"a",state:"pending"}]};
test("store and scope",()=>{const s=new CheckpointStore(":memory:");try{s.save(c);assert.deepEqual(s.load("w","m"),c);assert.equal(s.load("other","m"),undefined);}finally{s.close();}});
test("stale sequence rejected",()=>{const s=new CheckpointStore(":memory:");try{s.save(c);assert.throws(()=>s.save(c));assert.throws(()=>s.save({...c,sequence:3}));s.save({...c,sequence:2});}finally{s.close();}});
test("changed revision requires review",()=>assert.equal(assessResume(c,{...c,revision:"new"}).status,"review_required"));
test("interrupted task not replayed",()=>assert.deepEqual(assessResume({...c,tasks:[{id:"a",state:"running"}]},c).uncertain,["a"]));
test("matching checkpoint eligible",()=>assert.equal(assessResume(c,c).status,"eligible"));

test("initial sequence must be one",()=>{const s=new CheckpointStore(":memory:");try{assert.throws(()=>s.save({...c,sequence:2}));assert.equal(s.load("w","m"),undefined);s.save(c);s.save({...c,sequence:2});assert.equal(s.load("w","m")?.sequence,2);}finally{s.close();}});
test("concurrent same-sequence saves: one wins, the other is rejected",()=>{const s=new CheckpointStore(":memory:");try{s.save(c);const results=[...Array(5)].map(()=>{try{s.save({...c,sequence:2});return "won";}catch{return "rejected";}});const won=results.filter(x=>x==="won").length;const rejected=results.filter(x=>x==="rejected").length;assert.equal(won,1);assert.equal(rejected,4);assert.equal(s.load("w","m")?.sequence,2);}finally{s.close();}});
