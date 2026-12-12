import {test} from "node:test";import assert from "node:assert/strict";import {mkdtemp,rm} from "node:fs/promises";import {tmpdir} from "node:os";import {join} from "node:path";
import {MissionStore} from "../../persistence/src/mission-store.ts";
import {runMission,profiles,listProfiles,profileCapabilities,connectProfileToRoute} from "../src/index.ts";
import type {AgentTask,RunOptions} from "../src/index.ts";
import type {Route} from "../../providers/src/index.ts";
const task=(id:string,dependencies:string[]=[],resources:string[]=[]):AgentTask=>({id,dependencies,resources,state:"pending",role:"executor"});
const opts=(execute:RunOptions["execute"]):RunOptions=>({missionId:"fixture",concurrency:2,signal:new AbortController().signal,approved:new Set(["a","b","c"]),execute});
const route:Route={providerId:"anthropic",modelId:"claude-3"};
const limits={missionId:"fixture",routes:[route],capabilities:["workspace.read","workspace.write","terminal.execute","browser.navigate","browser.interact","network.request","external.publish","spending.incur"],budgetMicros:0,tokenLimit:4096};
test("32 profiles",()=>assert.equal(Object.values(profiles).flat().length,32));
test("listProfiles returns exactly 32 unique profile ids",()=>{const p=listProfiles();assert.equal(p.length,32);assert.equal(new Set(p).size,32);for(const id of p){assert.match(id,/^[a-z0-9-]+\.[a-z0-9-]+$/);}});
test("profileCapabilities returns role-appropriate capabilities and rejects unknown profile",()=>{assert.equal(profileCapabilities("executor.backend").includes("workspace.write"),true);assert.equal(profileCapabilities("browser.visual").includes("browser.interact"),true);assert.throws(()=>profileCapabilities("nope.nope" as any));});
test("connectProfileToRoute connects a profile to an LLM route",()=>{const d=connectProfileToRoute("executor.backend",route,limits);assert.equal(d.id,"executor.backend");assert.equal(d.role,"executor");assert.equal(d.specialty,"backend");assert.deepEqual(d.route,route);assert.deepEqual(d.capabilities,["workspace.read","workspace.write","terminal.execute"]);});
test("connectProfileToRoute rejects unknown profile",()=>{assert.throws(()=>connectProfileToRoute("nope.nope" as any,route,limits));});
test("connectProfileToRoute rejects route outside allowed routes",()=>{assert.throws(()=>connectProfileToRoute("executor.backend",{providerId:"evil",modelId:"x"},limits));});
test("failure blocks dependents but not independent work",async()=>{const r=await runMission([task("a"),task("b",["a"]),task("c")],opts(async t=>{if(t.id==="a")throw Error("fixture");}));assert.deepEqual(r.tasks.map(t=>t.state),["failed","blocked","succeeded"]);});
test("unapproved task remains pending",async()=>{const r=await runMission([task("x")],opts(async()=>{throw Error("unexpected");}));assert.equal(r.tasks[0].state,"pending");});
test("shared resource serialized",async()=>{let count=0;const r=await runMission([task("a",[],["workspace"]),task("b",[],["workspace"])],opts(async()=>{assert.equal(++count,1);await Promise.resolve();count--;}));assert.ok(r.tasks.every(t=>t.state==="succeeded"));});
test("independent tasks overlap",async()=>{let count=0,peak=0;await runMission([task("a"),task("b")],opts(async()=>{peak=Math.max(peak,++count);await Promise.resolve();count--;}));assert.equal(peak,2);});
test("pre-cancelled mission executes nothing",async()=>{const c=new AbortController();c.abort();const r=await runMission([task("a")],{...opts(async()=>{throw Error("unexpected");}),signal:c.signal});assert.equal(r.tasks[0].state,"cancelled");});
test("agent execution state, transition log and result restore after SQLite reopen",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"witflag-mission-")),db=join(dir,"missions.sqlite"),workspace="workspace-a",missionId="mission-a",tasks=[task("a"),task("b",["a"])];
 const plan={projectId:"p",missionId,revision:1,goal:"persist run",tasks:tasks.map(t=>({...t,title:t.id,acceptance:["done"],risk:"routine"}))};
 let store=new MissionStore(db);
 try{store.savePlan(workspace,plan);const hooks={onTransition:(event:any,snapshot:readonly AgentTask[])=>store.recordTransition(workspace,event,snapshot),onComplete:(result:any)=>store.recordResult(workspace,missionId,result)};const result=await runMission(tasks,{...opts(async()=>{}),missionId,...hooks});assert.ok(result.tasks.every(t=>t.state==="succeeded"));}finally{store.close();}
 store=new MissionStore(db);
 try{const restored=store.load(workspace,missionId)!;assert.equal(restored.state,"completed");assert.deepEqual(restored.tasks.map((t:any)=>t.state),["succeeded","succeeded"]);assert.ok(restored.events.some((x:any)=>x.event.state==="running"));assert.ok(restored.events.some((x:any)=>x.event.state==="succeeded"));assert.deepEqual(restored.result.tasks.map((t:any)=>t.state),["succeeded","succeeded"]);assert.equal(store.load("other",missionId),undefined);assert.equal(store.latest(workspace)?.missionId,missionId);}finally{store.close();await rm(dir,{recursive:true,force:true});}
});
