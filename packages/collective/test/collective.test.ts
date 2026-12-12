import {test} from "node:test";
import assert from "node:assert/strict";
import {KnowledgeBase, FeedbackLoop, ModelRegistry} from "../src/index.ts";

test("knowledge base search sorted by score and upvote",()=>{
  const kb=new KnowledgeBase();
  kb.add({id:"1",title:"Auth guide",body:"jwt tokens",tags:["auth"],source:"docs",createdAt:1,score:5});
  kb.add({id:"2",title:"DB",body:"auth indexes",tags:["db"],source:"docs",createdAt:2,score:9});
  const r=kb.search("auth");
  assert.equal(r[0].id,"2");
  kb.upvote("1");
  assert.equal(kb.get("1")!.score,6);
});

test("feedback loop average and model registry bestBy/promote",()=>{
  const f=new FeedbackLoop();
  f.record({id:"1",target:"m",rating:4,at:1});
  f.record({id:"2",target:"m",rating:2,at:2});
  assert.equal(f.averageRating("m"),3);
  const mr=new ModelRegistry();
  mr.register({id:"a",provider:"p",model:"m1",version:"1",metrics:{acc:0.9},canary:true});
  mr.register({id:"b",provider:"p",model:"m2",version:"1",metrics:{acc:0.95},canary:false});
  assert.equal(mr.bestBy("acc")!.id,"b");
  mr.promote("a");
  assert.equal(mr.bestBy("acc")!.id,"b"); // canary excluded until promoted, b still higher
});
