import {test} from "node:test";
import assert from "node:assert/strict";
import {FeatureFlags, TechDebtTracker, CIPipeline} from "../src/index.ts";

test("feature flag rollout and gating",()=>{
  const ff=new FeatureFlags();
  ff.set({name:"new-ui",enabled:true,rolloutPercent:0,owner:"x"});
  assert.equal(ff.isEnabled("new-ui","user1"),false);
  ff.set({name:"new-ui",enabled:true,rolloutPercent:100,owner:"x"});
  assert.ok(ff.isEnabled("new-ui","user1"));
  ff.set({name:"off",enabled:false,rolloutPercent:100,owner:"x"});
  assert.equal(ff.isEnabled("off"),false);
});

test("tech debt scoring and worst",()=>{
  const t=new TechDebtTracker();
  t.add({id:"1",title:"a",severity:5,area:"core",createdAt:1});
  t.add({id:"2",title:"b",severity:2,area:"ui",createdAt:2});
  assert.equal(t.totalScore(),7);
  assert.equal(t.worst(1)[0].id,"1");
  assert.equal(t.byArea().core,5);
});

test("CI pipeline run/rollback",()=>{
  const p=new CIPipeline();
  p.addStage("build");p.addStage("test");
  p.runStage("build");p.runStage("test");
  assert.equal(p.status().filter(s=>s.status==="success").length,2);
  assert.ok(p.canRollback());
  p.rollback();
  assert.equal(p.status().filter(s=>s.status==="pending").length,2);
});
