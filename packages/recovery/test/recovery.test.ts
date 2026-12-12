import {test} from "node:test";
import assert from "node:assert/strict";
import {decideRecovery} from "../src/index.ts";
const base={attempts:1,maxAttempts:3,elapsedWithoutProgressMs:100000,stallMs:90000,healthyActivity:false,repeatedFailure:true,fallbackAuthorized:false,budgetAvailable:true};
test("bounded retry",()=>assert.equal(decideRecovery(base),"retry_distinct"));
test("authorized fallback",()=>assert.equal(decideRecovery({...base,fallbackAuthorized:true}),"fallback"));
test("limit enforced",()=>assert.equal(decideRecovery({...base,attempts:3,fallbackAuthorized:true}),"escalate"));
test("healthy long task continues",()=>assert.equal(decideRecovery({...base,repeatedFailure:false,healthyActivity:true}),"continue"));
test("budget exhausted",()=>assert.equal(decideRecovery({...base,budgetAvailable:false}),"escalate"));
