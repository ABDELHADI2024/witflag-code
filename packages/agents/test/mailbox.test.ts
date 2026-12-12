import {test} from "node:test";
import assert from "node:assert/strict";
import {AgentMailbox} from "../src/mailbox.ts";
const box=(limit=256)=>new AgentMailbox("m",["a","b","c"],[{from:"a",to:"b"}],limit);
const draft={id:"one",to:"b",taskId:"t",kind:"result" as const,body:"Synthetic result"};
test("directed messages and recipient isolation",()=>{const b=box();const m=b.send("a",draft);assert.equal(m.from,"a");assert.equal(m.missionId,"m");assert.equal(m.trust,"untrusted");assert.deepEqual(b.inbox("b"),[m]);assert.deepEqual(b.inbox("c"),[]);assert.deepEqual(b.inbox("a"),[]);});
test("denies unknown actors and unauthorized links",()=>{const b=box();assert.throws(()=>b.send("c",draft));assert.throws(()=>b.send("a",{...draft,to:"c"}));assert.throws(()=>b.inbox("unknown"));});
test("bounds size, capacity and duplicate identifiers",()=>{const b=box(2);assert.throws(()=>b.send("a",{...draft,body:"é".repeat(4097)}));b.send("a",draft);assert.throws(()=>b.send("a",draft));b.send("a",{...draft,id:"two"});assert.throws(()=>b.send("a",{...draft,id:"three"}));});
test("detached messages, explicit fields and sequence cursor",()=>{const b=box();const d={...draft,from:"c",trust:"trusted"};const m=b.send("a",d);m.body="changed";assert.equal(b.inbox("b")[0].body,draft.body);assert.equal(b.inbox("b")[0].from,"a");assert.equal(b.inbox("b")[0].trust,"untrusted");b.send("a",{...draft,id:"two"});assert.equal(b.inbox("b",1)[0].id,"two");});
