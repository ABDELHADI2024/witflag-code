import {test} from "node:test";
import assert from "node:assert/strict";
import {createMemory,verifyMemory} from "../src/memory.ts";
import type {MemoryInput} from "../src/memory.ts";
const input:MemoryInput={id:"one",scope:{workspaceId:"w",visibility:"agent",missionId:"m",agentId:"a"},kind:"decision",revision:"rev",sourceId:"task",text:"Synthetic decision",createdAt:1};
test("canonical detached memory with integrity digest",()=>{const i=structuredClone(input);const m=createMemory(i);i.scope.agentId="b";assert.equal(m.scope.agentId,"a");assert.equal(m.trust,"untrusted");assert.ok(verifyMemory(m));assert.equal(m.sha256,createMemory(input).sha256);});
test("scope shapes reject ambiguous ownership",()=>{assert.throws(()=>createMemory({...input,scope:{workspaceId:"w",visibility:"agent",missionId:"m"}}));assert.throws(()=>createMemory({...input,scope:{workspaceId:"w",visibility:"project",agentId:"a"}}));});
test("record bounds and invalid metadata rejected",()=>{assert.throws(()=>createMemory({...input,text:"é".repeat(8193)}));assert.throws(()=>createMemory({...input,createdAt:-1}));assert.throws(()=>createMemory({...input,id:"../x"}));});
test("integrity covers content and scope",()=>{const m=createMemory(input);assert.equal(verifyMemory({...m,text:"changed"}),false);assert.equal(verifyMemory({...m,scope:{...m.scope,agentId:"b"}}),false);});
