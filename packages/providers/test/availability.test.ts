import {test} from "node:test";
import assert from "node:assert/strict";
import {classifyHttp,retryAfter,availabilityDecision,ProviderFailure} from "../src/availability.ts";
const o={budgetAvailable:true,attempts:0,maxAttempts:3,now:1000,uncertain:false};
test("429 is not proof of exhausted quota",()=>{const f=classifyHttp(429,"120",1000);assert.equal(f.kind,"rate_limited");assert.deepEqual(availabilityDecision(f,o),{action:"wait",retryAt:121000});});
test("retry after date and malformed value",()=>{assert.equal(retryAfter("Thu, 01 Jan 1970 00:01:00 GMT",1000),60000);assert.equal(retryAfter("-1",1000),undefined);});
test("confirmed quota or exhausted attempts offers switch",()=>{assert.equal(availabilityDecision(new ProviderFailure("quota_exhausted"),o).action,"offer_switch");assert.equal(availabilityDecision(classifyHttp(503,null,1000),{...o,attempts:3}).action,"offer_switch");});
test("auth, unknown, budget and uncertain effects stop",()=>{for(const status of [401,403,400])assert.equal(availabilityDecision(classifyHttp(status,null,1000),o).action,"review");assert.equal(availabilityDecision(new ProviderFailure("quota_exhausted"),{...o,budgetAvailable:false}).action,"review");assert.equal(availabilityDecision(new ProviderFailure("quota_exhausted"),{...o,uncertain:true}).action,"review");});
test("long retry delay offers switch instead of early retry",()=>{assert.equal(availabilityDecision(classifyHttp(429,"3600",1000),o).action,"offer_switch");});

test("quota billing failures are distinguished from temporary rate limits",()=>{
 assert.equal(classifyHttp(402,null,1000).kind,"quota_exhausted");
 assert.equal(classifyHttp(429,null,1000,'{"error":{"code":"insufficient_quota","message":"quota exceeded"}}').kind,"quota_exhausted");
 assert.equal(classifyHttp(429,"2",1000,'{"error":{"code":"rate_limit_exceeded"}}').kind,"rate_limited");
 assert.equal(classifyHttp(503,null,1000).kind,"unavailable");
});
