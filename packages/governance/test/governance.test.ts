import {test} from "node:test";
import assert from "node:assert/strict";
import {PolicyEngine, RBAC, combine} from "../src/index.ts";

test("policy deny-by-default and explicit deny wins",()=>{
  const p=new PolicyEngine();
  assert.equal(p.evaluate("u","doc","read"),"deny");
  p.addRule({id:"1",subject:"u",resource:"doc",action:"read",effect:"allow"});
  assert.equal(p.evaluate("u","doc","read"),"allow");
  p.addRule({id:"2",subject:"*",resource:"doc",action:"read",effect:"deny"});
  assert.equal(p.evaluate("u","doc","read"),"deny");
});

test("RBAC roles/permissions and combine",()=>{
  const p=new PolicyEngine();const r=new RBAC();
  r.defineRole({name:"editor",permissions:["doc:read","doc:write"]});
  r.defineRole({name:"viewer",permissions:["doc:read"]});
  r.assign("alice",["editor"]);
  assert.ok(r.has("alice","doc:write"));
  assert.ok(!r.has("alice","admin"));
  p.addRule({id:"a",subject:"alice",resource:"doc",action:"write",effect:"allow"});
  assert.equal(combine(p,r,"alice","doc","write"),"allow");
  assert.equal(combine(p,r,"alice","doc","delete"),"deny");
});

test("RBAC rejects unknown roles",()=>{
  const r=new RBAC();
  assert.throws(()=>r.assign("x",["nope"]));
});
