import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {BudgetLedger} from "../src/budget.ts";
function ledger(){const dir=mkdtempSync(join(tmpdir(),"witflag-budget-"));const l=new BudgetLedger(join(dir,"budget.sqlite"));return {l,cleanup:()=>{try{l.close();}catch{}rmSync(dir,{recursive:true,force:true});}};}
const res=(requestId:string,tokens=100)=>({missionId:"m1",agentId:"a1",taskId:"t1",requestId,costMicros:0,tokens});
test("reserve decreases remaining balance and settle refunds the unused estimate",()=>{
 const {l,cleanup}=ledger();try{
  l.initialize("m1",0,1000);
  l.reserve(res("r1",100));
  assert.deepEqual(l.remaining("m1"),{costMicros:0,tokens:900});
  l.settle({missionId:"m1",requestId:"r1",actualCostMicros:0,actualTokens:60});
  assert.deepEqual(l.remaining("m1"),{costMicros:0,tokens:940});
  assert.deepEqual(l.totals("m1")[0],{agent:"a1",task:"t1",costMicros:0,tokens:60});
 }finally{cleanup();}
});
test("settle refuses actual usage above the reservation",()=>{
 const {l,cleanup}=ledger();try{
  l.initialize("m1",0,1000);l.reserve(res("r1",100));
  assert.throws(()=>l.settle({missionId:"m1",requestId:"r1",actualCostMicros:0,actualTokens:101}));
 }finally{cleanup();}
});
test("repeating a settlement cannot refund the same reservation twice",()=>{
 const {l,cleanup}=ledger();try{
  l.initialize("m1",0,1000);l.reserve(res("r1",100));
  const s={missionId:"m1",requestId:"r1",actualCostMicros:0,actualTokens:60};
  l.settle(s);
  assert.deepEqual(l.remaining("m1"),{costMicros:0,tokens:940});
  assert.throws(()=>l.settle(s));
  assert.deepEqual(l.remaining("m1"),{costMicros:0,tokens:940});
 }finally{l.close();cleanup();}
});
test("settle rejects unknown reservations and invalid inputs",()=>{
 const {l,cleanup}=ledger();try{
  l.initialize("m1",0,1000);
  assert.throws(()=>l.settle({missionId:"m1",requestId:"nope",actualCostMicros:0,actualTokens:1}));
  assert.throws(()=>l.settle({missionId:"m1",requestId:"r1",actualCostMicros:-1,actualTokens:1}));
  assert.throws(()=>l.settle({missionId:"m1",requestId:"r1",actualCostMicros:0,actualTokens:0}));
 }finally{cleanup();}
});
test("reservations are idempotent per request and exhaust the budget conservatively",()=>{
 const {l,cleanup}=ledger();try{
  l.initialize("m1",0,100);
  l.reserve(res("r1",100));
  assert.throws(()=>l.reserve(res("r2",1)));
  assert.throws(()=>l.reserve(res("r1",100)));
 }finally{cleanup();}
});
test("remaining returns undefined for unknown missions and rejects invalid ids",()=>{
 const {l,cleanup}=ledger();try{
  assert.equal(l.remaining("none"),undefined);
  assert.throws(()=>l.remaining("bad id!"));
 }finally{cleanup();}
});
