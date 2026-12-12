import {test} from "node:test";import assert from "node:assert/strict";import {assess} from "../src/index.ts";import type {TestPlan,Execution} from "../src/index.ts";import {createArtifact} from "../../artifacts/src/index.ts";
const p:TestPlan={id:"t",taskId:"task",revision:"r",kind:"unit",assertions:["a"]};
const run:Execution={revision:"r",testId:"t",exitCode:0,timedOut:false,assertions:[{id:"a",passed:true}],artifacts:[createArtifact({revision:"r",taskId:"task",kind:"result",tool:"fixture",data:new Uint8Array([1])})]};
test("not run",()=>assert.equal(assess(p),"NOT_RUN"));
test("complete fixture",()=>assert.equal(assess(p,run),"PASS"));
test("missing evidence",()=>assert.equal(assess(p,{...run,artifacts:[]}),"BLOCKED"));
test("wrong revision",()=>assert.equal(assess(p,{...run,revision:"other"}),"BLOCKED"));
test("timeout",()=>assert.equal(assess(p,{...run,timedOut:true}),"FAIL"));
test("missing assertions",()=>assert.equal(assess(p,{...run,assertions:[]}),"BLOCKED"));
