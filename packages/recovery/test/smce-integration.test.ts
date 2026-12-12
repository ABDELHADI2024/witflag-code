import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Registry} from "../../providers/src/index.ts";
import {ProviderFailure} from "../../providers/src/availability.ts";
import {BudgetLedger} from "../../persistence/src/budget.ts";
import {ActionJournal} from "../../persistence/src/journal.ts";
import {ContinuityStore} from "../src/continuity-store.ts";
import {failover} from "../src/failover.ts";
import {inspectSession} from "../src/session-resume.ts";
const scope={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f"},a={providerId:"a",modelId:"one"},b={providerId:"b",modelId:"two"};
test("synthetic quota failure, selection, persisted restart and budget guard",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"wit-smce-")),path=join(dir,"state.sqlite");
 let store=new ContinuityStore(path),ledger=new BudgetLedger(path),journal=new ActionJournal(path);
 try{
 const registry=new Registry();for(const route of [a,b])registry.register({id:route.providerId,async *stream(){throw Error("Unexpected provider invocation");}},[{...route,capabilities:["text"]}]);
 const messages=[{role:"user" as const,content:"synthetic history"}];
 store.save({checkpoint:{...scope,sequence:1,tasks:[{id:"done",state:"succeeded"},{id:"next",state:"pending"}]},route:a,goal:"fixture",messages,uncertainCallIds:[]});
 ledger.initialize("m",0,1000);ledger.reserve({missionId:"m",agentId:"agent",taskId:"next",requestId:"first",costMicros:0,tokens:400});
 const result=await failover({enabled:true,scope,expectedSequence:1,failedRoute:a,failure:new ProviderFailure("quota_exhausted"),attempts:0,maxAttempts:3,visited:[],maxSwitches:2,candidates:[{...b,observedAt:1000,availability:"ready",quotaTokens:600,contextTokens:1000,estimatedCostMicros:0,quality:80,preference:50}],ranking:{required:["text"],authorizedRoutes:[b],excludedRoutes:[],now:1000,maxAgeMs:1000,requiredTokens:500,budgetMicros:ledger.remaining("m")!.costMicros,preferFree:true}},store,registry,{currentScope:()=>scope,isIdle:()=>true,async authorize(i){return i.destination.providerId==="b"&&i.payload.includes("synthetic history");}},new AbortController().signal);
 assert.equal(result.status,"selected");
 store.close();ledger.close();journal.close();
 store=new ContinuityStore(path);ledger=new BudgetLedger(path);journal=new ActionJournal(path);
 assert.deepEqual(store.load("w","m")?.messages,messages);
 const resumed=inspectSession(scope,store,journal,registry,["text"],[b]);assert.equal(resumed.status,"ready_for_confirmation");if(resumed.status==="ready_for_confirmation"){assert.deepEqual(resumed.pending,["next"]);assert.equal(resumed.sequence,2);}
 assert.throws(()=>ledger.reserve({missionId:"m",agentId:"agent",taskId:"next",requestId:"second",costMicros:0,tokens:601}),/exhausted/);
 await journal.record({id:"interrupted",actor:"agent",toolId:"write",costMicros:0,status:"started"});
 assert.equal(inspectSession(scope,store,journal,registry,[],[b]).status,"review_required");
 }finally{store.close();ledger.close();journal.close();rmSync(dir,{recursive:true,force:true});}
});
