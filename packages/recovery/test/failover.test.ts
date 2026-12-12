import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry} from "../../providers/src/index.ts";
import {ProviderFailure} from "../../providers/src/availability.ts";
import {ContinuityStore} from "../src/continuity-store.ts";
import {failover} from "../src/failover.ts";
const scope={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f"},a={providerId:"a",modelId:"one"},b={providerId:"b",modelId:"two"};
function setup(){const store=new ContinuityStore(":memory:");store.save({checkpoint:{...scope,sequence:1,tasks:[{id:"t",state:"pending"}]},route:a,goal:"fixture",messages:[],uncertainCallIds:[]});const registry=new Registry();registry.register({id:"b",async *stream(){throw Error("Unexpected network");}},[{...b,capabilities:["text"]}]);return {store,registry};}
const input={enabled:true,scope,expectedSequence:1,failedRoute:a,failure:new ProviderFailure("quota_exhausted"),attempts:0,maxAttempts:3,visited:[],maxSwitches:2,candidates:[{...b,observedAt:1000,availability:"ready" as const,quotaTokens:1000,contextTokens:1000,estimatedCostMicros:0,quality:80,preference:50}],ranking:{required:[],authorizedRoutes:[b],excludedRoutes:[],now:1000,maxAgeMs:1000,requiredTokens:100,budgetMicros:0,preferFree:true}};
const host={currentScope:()=>scope,isIdle:()=>true,async authorize(){return true;}};
async function run(patch:Partial<typeof input>={},h=host){const {store,registry}=setup();try{return await failover({...input,...patch},store,registry,h,new AbortController().signal);}finally{store.close();}}
test("automatic selection requires opt in",async()=>{assert.equal((await run({enabled:false})).status,"manual_required");});
test("confirmed quota selects authorized alternative",async()=>{const out=await run();assert.equal(out.status,"selected");if(out.status==="selected"){assert.deepEqual(out.route,b);assert.deepEqual(out.visited,[a]);}});
test("temporary limit waits and authentication stops",async()=>{assert.equal((await run({failure:new ProviderFailure("rate_limited",2000)})).status,"wait");assert.equal((await run({failure:new ProviderFailure("authentication")})).status,"review_required");});
test("no eligible candidate or stale failure does not switch",async()=>{assert.equal((await run({candidates:[]})).status,"no_candidate");assert.equal((await run({failedRoute:b})).status,"review_required");});
test("destination approval remains mandatory",async()=>{await assert.rejects(run({}, {...host,async authorize(){return false;}}),/denied/);});
