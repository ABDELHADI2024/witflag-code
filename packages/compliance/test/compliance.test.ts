import {test} from "node:test";
import assert from "node:assert/strict";
import {AuditTrail, DPIARegistry, RetentionPolicy} from "../src/index.ts";

test("audit trail is hash-chained and verifiable",()=>{
  const a=new AuditTrail();
  a.record("alice","read","doc1","success");
  a.record("bob","write","doc2","denied");
  assert.ok(a.verify());
  assert.equal(a.query("alice").length,1);
});

test("audit trail tamper detection",()=>{
  const a=new AuditTrail();
  a.record("alice","read","doc1","success");
  (a as any).entries[0].action="delete";
  assert.equal(a.verify(),false);
});

test("DPIA high risk filter and retention purge",()=>{
  const d=new DPIARegistry();
  d.register("pay",{processing:"payments",dataCategories:["card"],riskLevel:"high",mitigations:["pci"],reviewedAt:Date.now()});
  d.register("analytics",{processing:"stats",dataCategories:["usage"],riskLevel:"low",mitigations:[],reviewedAt:Date.now()});
  assert.equal(d.highRisk().length,1);
  const r=new RetentionPolicy(30);
  const {kept,purged}=r.purge([{timestamp:Date.now()},{timestamp:Date.now()-40*86400000}]);
  assert.equal(kept.length,1);assert.equal(purged.length,1);
});
