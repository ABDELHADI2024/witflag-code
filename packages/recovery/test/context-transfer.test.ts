import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry} from "../../providers/src/index.ts";
import {prepareTransfer} from "../src/context-transfer.ts";
import type {ContinuitySnapshot} from "../src/continuity.ts";
const scope={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f"},target={providerId:"b",modelId:"two"};
function fixture():ContinuitySnapshot{return {checkpoint:{...scope,sequence:1,tasks:[{id:"done",state:"succeeded"}]},route:{providerId:"a",modelId:"one"},goal:"continue",messages:[{role:"system",content:"private system"},{role:"assistant",content:"history"}],uncertainCallIds:[]};}
function registry(){const r=new Registry();r.register({id:"b",async *stream(){throw Error("Unexpected network");}},[{...target,capabilities:["text"]}]);return r;}
const signal=()=>new AbortController().signal;
test("transfer binds exact payload and destination to authorization",async()=>{let approved="";const out=await prepareTransfer(fixture(),scope,target,[],registry(),{async authorize(i){approved=i.payload;i.destination.modelId="changed";return true;}},signal());assert.equal(out.message.content,approved);assert.equal(out.destination.modelId,"two");assert.equal(out.message.role,"user");assert.ok(!approved.includes("private system"));assert.ok(approved.includes("history"));});
test("transfer denies unauthorized disclosure",async()=>{await assert.rejects(prepareTransfer(fixture(),scope,target,[],registry(),{async authorize(){return false;}},signal()),/denied/);});
test("transfer rejects incompatible or uncertain state before authorization",async()=>{const host={async authorize(){throw Error("Unexpected authorization");}};await assert.rejects(prepareTransfer(fixture(),scope,target,["tools"],registry(),host,signal()),/incompatible/);const s=fixture();s.uncertainCallIds=["call"];await assert.rejects(prepareTransfer(s,scope,target,[],registry(),host,signal()),/review required/);});
test("transfer enforces byte budget and cancellation",async()=>{const host={async authorize(){return true;}};await assert.rejects(prepareTransfer(fixture(),scope,target,[],registry(),host,signal(),1),/size limit/);const c=new AbortController();await assert.rejects(prepareTransfer(fixture(),scope,target,[],registry(),{async authorize(){c.abort();return true;}},c.signal),{name:"AbortError"});});
