import {test} from "node:test";
import assert from "node:assert/strict";
import {previewMemory} from "../src/memory-preview.ts";
import {AgentMemory} from "../../context/src/agent-memory.ts";
import {SharedMemory} from "../../context/src/shared-memory.ts";
import {ProjectMemory} from "../../persistence/src/project-memory.ts";
const owner={workspaceId:"w",missionId:"m",agentId:"a"};
const q={...owner,revision:"rev",query:"SQLite",maxBytes:4096,maxRecords:10};
const entry={id:"a",kind:"fact" as const,text:"SQLite observation",revision:"rev",sourceId:"task",createdAt:1};
function fixture(fn:(stores:{individual:AgentMemory;shared:SharedMemory;project:ProjectMemory})=>void){
 const individual=new AgentMemory(owner),shared=new SharedMemory("w","m",["a"],()=>true),project=new ProjectMemory(":memory:","w");
 try{shared.share(owner,individual.append(owner,entry),"s");project.append("w",{...entry,id:"p",kind:"decision",text:"SQLite decision"});fn({individual,shared,project});}finally{project.close();}
}
test("combines stores and preserves priority without transmission",()=>fixture(s=>{const r=previewMemory(q,s,()=>true,()=>true);assert.deepEqual(JSON.parse(r.payload).records.map((x:{id:string})=>x.id),["p","a"]);assert.equal(r.transmitted,false);assert.ok(r.bytes<=q.maxBytes);}));
test("denied session never reads stores",()=>{const fail=()=>{throw Error("Unexpected read");};assert.throws(()=>previewMemory(q,{individual:{list:fail},shared:{list:fail},project:{list:fail}},()=>false,()=>true),/session denied/);});
test("record approval excludes private and shared data",()=>fixture(s=>{const r=previewMemory(q,s,()=>true,(_,x)=>x.scope.visibility==="project");assert.deepEqual(JSON.parse(r.payload).records.map((x:{id:string})=>x.id),["p"]);}));
test("foreign actor and small budget fail closed or omit records",()=>fixture(s=>{assert.throws(()=>previewMemory({...q,agentId:"b"},s,()=>true,()=>true));const r=previewMemory({...q,maxBytes:256},s,()=>true,()=>true);assert.ok(r.bytes<=256);assert.equal(r.transmitted,false);}));
