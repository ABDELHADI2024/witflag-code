import {test} from "node:test";
import assert from "node:assert/strict";
import {superviseAgent} from "../src/supervision.ts";
const o={startedAt:0,lastProgressAt:10,now:20,attempts:0,failureCodes:[],effects:"clear" as const,activity:"idle" as const,budgetAvailable:true,fallbackAuthorized:false,quotaExhausted:false};
const p={stallMs:100,deadlineMs:1000,maxAttempts:2};
test("recent progress continues and stall proposes distinct retry",()=>{assert.equal(superviseAgent(o,p).decision,"continue");assert.equal(superviseAgent({...o,now:110},p).decision,"retry_distinct");});
test("uncertain effects override fallback and quota",()=>assert.equal(superviseAgent({...o,effects:"uncertain",quotaExhausted:true,fallbackAuthorized:true},p).reason,"uncertain_effects"));
test("repeated failure and quota require bounded fallback",()=>{assert.equal(superviseAgent({...o,failureCodes:["err","err"],fallbackAuthorized:true},p).decision,"fallback");assert.equal(superviseAgent({...o,quotaExhausted:true},p).decision,"escalate");assert.equal(superviseAgent({...o,quotaExhausted:true,fallbackAuthorized:true,attempts:2},p).decision,"escalate");});
test("deadline and budget override healthy activity",()=>{assert.equal(superviseAgent({...o,activity:"healthy",now:1000},p).reason,"deadline");assert.equal(superviseAgent({...o,budgetAvailable:false},p).reason,"budget");assert.throws(()=>superviseAgent({...o,now:0},p));});
