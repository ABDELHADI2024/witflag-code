import {test} from "node:test";
import assert from "node:assert/strict";
import {CollaborativeDoc, PresenceRegistry, SharePermissions} from "../src/index.ts";

test("collaborative doc applies ops in order",()=>{
  const d=new CollaborativeDoc();
  d.apply({id:"1",author:"a",type:"insert",pos:0,text:"hello",ts:1});
  d.apply({id:"2",author:"b",type:"insert",pos:5,text:" world",ts:2});
  assert.equal(d.render(),"hello world");
  d.apply({id:"3",author:"a",type:"delete",pos:0,text:"hello",ts:3});
  assert.equal(d.render()," world");
});

test("presence active filter and share permissions",()=>{
  const p=new PresenceRegistry();
  p.update({userId:"u1",cursor:3,lastSeen:Date.now()});
  p.update({userId:"u2",cursor:0,lastSeen:Date.now()-100000});
  assert.equal(p.activeWithin(5000).length,1);
  const sp=new SharePermissions();
  sp.set("u1","editor");sp.set("u2","viewer");
  assert.ok(sp.canEdit("u1"));assert.ok(!sp.canEdit("u2"));
});
