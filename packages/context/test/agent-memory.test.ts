import {test} from "node:test";
import assert from "node:assert/strict";
import {AgentMemory} from "../src/agent-memory.ts";
const owner={workspaceId:"w",missionId:"m",agentId:"a"};
const entry={id:"one",kind:"fact" as const,revision:"rev",sourceId:"task",text:"Synthetic observation",createdAt:1};
test("append and read detached records",()=>{const m=new AgentMemory(owner);const r=m.append(owner,entry);r.text="changed";assert.equal(m.read(owner,"one")?.text,entry.text);assert.equal(m.read(owner,"one")?.scope.agentId,"a");assert.equal(m.read(owner,"missing"),undefined);});
test("rejects mismatched workspace mission or agent",()=>{const m=new AgentMemory(owner);for(const other of [{...owner,workspaceId:"x"},{...owner,missionId:"x"},{...owner,agentId:"x"}]){assert.throws(()=>m.append(other,entry));assert.throws(()=>m.read(other,"one"));assert.throws(()=>m.list(other,"rev"));}});
test("revision filtering and detached owner",()=>{const o={...owner};const m=new AgentMemory(o);o.agentId="b";m.append(owner,entry);m.append(owner,{...entry,id:"two",revision:"new"});assert.deepEqual(m.list(owner,"new").map(x=>x.id),["two"]);assert.throws(()=>m.list(o,"rev"));});
test("duplicate and capacity rejection preserve existing memory",()=>{const m=new AgentMemory(owner,1);m.append(owner,entry);assert.throws(()=>m.append(owner,entry));assert.throws(()=>m.append(owner,{...entry,id:"two"}));assert.equal(m.list(owner,"rev").length,1);const small=new AgentMemory(owner,10,1);assert.throws(()=>small.append(owner,entry));assert.deepEqual(small.list(owner,"rev"),[]);});
