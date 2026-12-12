import {test} from "node:test";import assert from "node:assert/strict";import {Gateway} from "../src/index.ts";import type {Action,Audit} from "../src/index.ts";
const action:Action={actor:"agent",toolId:"read",request:{capability:"workspace.read",target:"file.txt"},costMicros:1};
const signal=new AbortController().signal;
function setup(approved=true){const events:Audit[]=[];const g=new Gateway({policy:{capabilities:["workspace.read","spending.incur"],workspaceRoot:"/project",maxSpendUsd:1},budgetMicros:1,approve:async()=>approved,audit:async e=>{events.push(e);}});return {g,events};}
test("deny before effect",async()=>{const {g}=setup(false);let called=false;await assert.rejects(g.execute(action,async()=>{called=true;},signal));assert.equal(called,false);});
test("budget reserved once across concurrent requests",async()=>{const {g}=setup();const results=await Promise.allSettled([g.execute(action,async()=>1,signal),g.execute(action,async()=>2,signal)]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(g.remainingMicros,0);});
test("audit precedes effect",async()=>{const {g,events}=setup();await g.execute(action,async()=>{assert.equal(events[0].status,"started");},signal);assert.equal(events[1].status,"returned");});
test("outside workspace denied",async()=>{const {g}=setup();await assert.rejects(g.execute({...action,request:{capability:"workspace.read",target:"../secret"}},async()=>1,signal));});
