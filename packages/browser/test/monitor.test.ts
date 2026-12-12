import {test} from "node:test";
import assert from "node:assert/strict";
import {BrowserMonitor} from "../src/monitor.ts";
const s={workspaceId:"w",missionId:"m",sessionId:"s"};
test("classifies retained events",()=>{const m=new BrowserMonitor(s);m.record({kind:"pageerror"});m.record({kind:"console",level:"error"});m.record({kind:"response",status:503,durationMs:42});m.record({kind:"requestfailed"});assert.deepEqual(m.snapshot(s).summary,{pageErrors:1,consoleErrors:1,httpErrors:1,failedRequests:1});});
test("omits raw sensitive fields",()=>{const m=new BrowserMonitor(s);const e={kind:"response" as const,status:200,durationMs:null,url:"synthetic-secret",headers:{authorization:"synthetic-secret"}};m.record(e);assert.equal(JSON.stringify(m.snapshot(s)).includes("synthetic-secret"),false);});
test("bounded retention reports dropped events",()=>{const m=new BrowserMonitor(s);for(let i=0;i<513;i++)m.record({kind:"pageerror"});const r=m.snapshot(s);assert.equal(r.events.length,512);assert.equal(r.dropped,1);assert.equal(r.complete,false);});
test("rejects invalid measurements and foreign scopes",()=>{const m=new BrowserMonitor(s);assert.throws(()=>m.record({kind:"response",status:999,durationMs:1}));assert.throws(()=>m.record({kind:"response",status:200,durationMs:NaN}));assert.throws(()=>m.snapshot({...s,missionId:"other"}));});
