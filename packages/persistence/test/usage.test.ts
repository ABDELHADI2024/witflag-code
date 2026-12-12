import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {calculateCostMicros,UsageLedger} from "../src/usage.ts";
test("calculates input and output cost exactly in microdollars",()=>{
 assert.equal(calculateCostMicros(1000,500,{inputMicrosPerMillion:2000000,outputMicrosPerMillion:10000000}),7000);
 assert.equal(calculateCostMicros(1,0,{inputMicrosPerMillion:1,outputMicrosPerMillion:0}),1);
});
test("persists per-request and per-session/workspace usage with unpriced rows explicit",()=>{
 const dir=mkdtempSync(join(tmpdir(),"wit-usage-")),path=join(dir,"usage.sqlite");
 let ledger=new UsageLedger(path);
 try{
  ledger.record({workspaceId:"workspace",sessionId:"desktop-chat",requestId:"request-1",providerId:"openai",modelId:"fixture",inputTokens:12,outputTokens:8,costMicros:34,createdAt:1});
  ledger.record({workspaceId:"workspace",sessionId:"desktop-chat",requestId:"request-2",providerId:"openai",modelId:"fixture",inputTokens:20,outputTokens:5,costMicros:null,createdAt:2});
  ledger.record({workspaceId:"workspace",sessionId:"other-session",requestId:"request-3",providerId:"gemini",modelId:"fixture",inputTokens:100,outputTokens:10,costMicros:70,createdAt:3});
  assert.deepEqual(ledger.summary("workspace","desktop-chat"),{requests:2,inputTokens:32,outputTokens:13,costMicros:null,unpricedRequests:1});
  assert.deepEqual(ledger.summary("workspace"),{requests:3,inputTokens:132,outputTokens:23,costMicros:null,unpricedRequests:1});
  assert.throws(()=>ledger.record({workspaceId:"workspace",sessionId:"desktop-chat",requestId:"request-1",providerId:"openai",modelId:"fixture",inputTokens:13,outputTokens:8,costMicros:34,createdAt:1}),/conflict/);
  ledger.close();ledger=new UsageLedger(path);
  assert.equal(ledger.summary("workspace","desktop-chat").inputTokens,32);
 }finally{ledger.close();rmSync(dir,{recursive:true,force:true});}
});
