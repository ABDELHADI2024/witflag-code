import {test} from "node:test";
import assert from "node:assert/strict";
import {runVerified} from "../src/verified-run.ts";
import {createArtifact} from "../../artifacts/src/index.ts";
import type {AgentDefinition} from "../src/definition.ts";
import type {AgentTask} from "../src/index.ts";
import type {TestPlan} from "../../testing/src/index.ts";
const dev:AgentDefinition={id:"dev",missionId:"m",role:"executor",specialty:"backend",route:{providerId:"p",modelId:"m"},capabilities:[],budgetMicros:0,tokenLimit:100};
const qa:AgentDefinition={...dev,id:"qa",role:"tester",specialty:"unit"};
const candidates=[dev,qa].map(agent=>({agent,available:true,remainingMicros:0,remainingTokens:100}));
const tasks:AgentTask[]=[{id:"a",role:"executor",state:"pending",dependencies:[],resources:["a"]},{id:"b",role:"executor",state:"pending",dependencies:["a"],resources:["b"]}];
const requirements=tasks.map(t=>({taskId:t.id,capabilities:[],costMicros:0,tokens:10}));
const scopes=tasks.map(t=>({taskId:t.id,revision:"rev",reviewerIds:["qa"],plans:[{id:t.id+"-test",taskId:t.id,revision:"rev",kind:"unit",assertions:["ok"]} as TestPlan]}));
async function scenario(mode:"pass"|"missing"|"self"|"stale"){
 const calls:string[]=[];
 const result=await runVerified("m",tasks,requirements,candidates,["a","b"],2,new AbortController().signal,scopes,async j=>{calls.push(j.task.id);},async(j,s)=>{
 if(mode==="missing")return [];
 const plan=s.plans[0];
 return [{plan,reviewerId:mode==="self"?j.agentId:"qa",run:{revision:mode==="stale"?"old":"rev",testId:plan.id,exitCode:0,timedOut:false,assertions:[{id:"ok",passed:true}],artifacts:[createArtifact({revision:"rev",taskId:j.task.id,kind:"result",tool:"synthetic",data:new Uint8Array([1])})]}}];
 });
 return {result,calls};
}
test("verified dependency releases next task",async()=>{const {result,calls}=await scenario("pass");assert.deepEqual(calls,["a","b"]);assert.ok(result.tasks.every(t=>t.state==="succeeded"));});
for(const mode of ["missing","self","stale"] as const)test("verification gate rejects "+mode,async()=>{const {result,calls}=await scenario(mode);assert.deepEqual(calls,["a"]);assert.deepEqual(result.tasks.map(t=>t.state),["failed","blocked"]);});
