import {test} from "node:test";
import assert from "node:assert/strict";
import {DelegationTree} from "../src/delegation.ts";
import {Registry} from "../../providers/src/index.ts";
import type {AgentDefinition} from "../src/definition.ts";
const root:AgentDefinition={id:"root",missionId:"m",role:"planner",specialty:"task",route:{providerId:"p",modelId:"m"},capabilities:["workspace.read"],budgetMicros:0,tokenLimit:100};
const route={providerId:"q",modelId:"other"};
const child:AgentDefinition={...root,id:"child",role:"tester",specialty:"unit",route,tokenLimit:40};
const limits={missionId:"m",routes:[root.route,route],capabilities:root.capabilities,budgetMicros:0,tokenLimit:100};
function registry(){const r=new Registry();r.register({id:"q",async *stream(){throw Error("No live calls");}},[{...route,capabilities:["text"]}]);return r;}
test("explicit independent route grant permits compatible child",()=>{const t=new DelegationTree(root,limits);assert.deepEqual(t.delegate("root",child,{registry:registry(),authorizedRoutes:[route],required:["text"]}).route,route);assert.equal(t.snapshot()[0].remainingTokens,60);});
test("no grant retains same-route restriction",()=>assert.throws(()=>new DelegationTree(root,limits).delegate("root",child)));
test("grant cannot exceed mission route allowlist",()=>assert.throws(()=>new DelegationTree(root,{...limits,routes:[root.route]}).delegate("root",child,{registry:registry(),authorizedRoutes:[route],required:[]})));
test("incompatible or ungranted model leaves allocation unchanged",()=>{const t=new DelegationTree(root,limits);assert.throws(()=>t.delegate("root",child,{registry:registry(),authorizedRoutes:[route],required:["vision"]}));assert.throws(()=>t.delegate("root",child,{registry:registry(),authorizedRoutes:[],required:[]}));assert.equal(t.snapshot()[0].remainingTokens,100);});
