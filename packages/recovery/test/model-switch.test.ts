import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry} from "../../providers/src/index.ts";
import {ContinuityStore} from "../src/continuity-store.ts";
import {switchModel} from "../src/model-switch.ts";
import type {ContinuitySnapshot} from "../src/continuity.ts";
const scope={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f"},destination={providerId:"b",modelId:"two"};
function fixture():ContinuitySnapshot{return {checkpoint:{...scope,sequence:1,tasks:[{id:"done",state:"succeeded"},{id:"next",state:"pending"}]},route:{providerId:"a",modelId:"one"},goal:"continue",messages:[{role:"user",content:"history"}],uncertainCallIds:[]};}
const request={scope,expectedSequence:1,destination,required:[]};
function registry(){const r=new Registry();r.register({id:"b",async *stream(){throw Error("Unexpected network");}},[{...destination,capabilities:["text"]}]);return r;}
const host={currentScope:()=>scope,isIdle:()=>true,async authorize(){return true;}};
const signal=()=>new AbortController().signal;
test("manual switch preserves history and advances checkpoint",async()=>{const s=new ContinuityStore(":memory:");try{s.save(fixture());const result=await switchModel(request,s,registry(),host,signal());assert.equal(result.sequence,2);assert.deepEqual(s.load("w","m"),{...fixture(),route:destination,checkpoint:{...fixture().checkpoint,sequence:2}});}finally{s.close();}});
test("denied switch leaves checkpoint unchanged",async()=>{const s=new ContinuityStore(":memory:");try{s.save(fixture());await assert.rejects(switchModel(request,s,registry(),{...host,async authorize(){return false;}},signal()),/denied/);assert.deepEqual(s.load("w","m"),fixture());}finally{s.close();}});
test("switch rejects stale or busy mission",async()=>{const s=new ContinuityStore(":memory:");try{s.save(fixture());await assert.rejects(switchModel({...request,expectedSequence:2},s,registry(),host,signal()),/Stale/);await assert.rejects(switchModel(request,s,registry(),{...host,isIdle:()=>false},signal()),/busy/);}finally{s.close();}});
test("switch rejects concurrent checkpoint update during approval",async()=>{const s=new ContinuityStore(":memory:");try{s.save(fixture());await assert.rejects(switchModel(request,s,registry(),{...host,async authorize(){const next=fixture();next.checkpoint.sequence=2;s.save(next);return true;}},signal()),/Stale/);assert.equal(s.load("w","m")?.route.providerId,"a");}finally{s.close();}});
