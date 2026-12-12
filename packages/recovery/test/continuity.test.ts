import {test} from "node:test";
import assert from "node:assert/strict";
import {snapshotContinuity,assessContinuity} from "../src/continuity.ts";
import type {ContinuitySnapshot} from "../src/continuity.ts";
const current={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f"};
function fixture():ContinuitySnapshot{return {checkpoint:{...current,sequence:1,tasks:[{id:"done",state:"succeeded"},{id:"next",state:"pending"}]},route:{providerId:"a",modelId:"one"},goal:"Build fixture",messages:[{role:"user",content:"Continue"}],uncertainCallIds:[]};}
test("continuity preserves completed work and isolates snapshot",()=>{const original=fixture();const copy=snapshotContinuity(original);original.messages[0].content="changed";assert.equal(copy.messages[0].content,"Continue");const result=assessContinuity(copy,current);assert.equal(result.status,"eligible");if(result.status==="eligible")assert.deepEqual(result.pending,["next"]);});
test("continuity fails closed for mismatched revision or mission",()=>{assert.equal(assessContinuity(fixture(),{...current,revision:"other"}).status,"review_required");assert.equal(assessContinuity(fixture(),{...current,missionId:"other"}).status,"review_required");});
test("continuity blocks uncertain tools or running task",()=>{const s=fixture();s.uncertainCallIds.push("call");assert.equal(assessContinuity(s,current).status,"review_required");s.uncertainCallIds=[];s.checkpoint.tasks=[{id:"running",state:"running"}];assert.equal(assessContinuity(s,current).status,"review_required");});
test("continuity strips unexpected fields and bounds messages",()=>{const s=fixture();Object.assign(s.messages[0],{extra:"ignored"});assert.equal("extra" in snapshotContinuity(s).messages[0],false);s.messages[0].content="x".repeat(65537);assert.throws(()=>snapshotContinuity(s));});
