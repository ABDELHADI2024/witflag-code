import {test} from "node:test";
import assert from "node:assert/strict";
import {ContinuityStore} from "../src/continuity-store.ts";
import {ActionJournal} from "../../persistence/src/journal.ts";
import {Registry} from "../../providers/src/index.ts";
import {inspectSession} from "../src/session-resume.ts";
const scope={workspaceId:"w",missionId:"m",revision:"r",fingerprint:"f"},route={providerId:"p",modelId:"one"};
async function fixture(run:(s:ContinuityStore,j:ActionJournal,r:Registry)=>void|Promise<void>){const s=new ContinuityStore(":memory:"),j=new ActionJournal(":memory:"),r=new Registry();try{s.save({checkpoint:{...scope,sequence:1,tasks:[{id:"done",state:"succeeded"},{id:"next",state:"pending"}]},route,goal:"fixture",messages:[],uncertainCallIds:[]});r.register({id:"p",async *stream(){throw Error("Unexpected network");}},[{...route,capabilities:["text"]}]);await run(s,j,r);}finally{j.close();s.close();}}
test("resume inspection returns pending tasks without executing",()=>fixture((s,j,r)=>{const out=inspectSession(scope,s,j,r,[],[route]);assert.equal(out.status,"ready_for_confirmation");if(out.status==="ready_for_confirmation")assert.deepEqual(out.pending,["next"]);assert.equal(s.load("w","m")?.checkpoint.sequence,1);}));
test("missing or changed workspace is not resumed",()=>fixture((s,j,r)=>{assert.equal(inspectSession({...scope,missionId:"missing"},s,j,r,[],[route]).status,"not_found");assert.equal(inspectSession({...scope,revision:"new"},s,j,r,[],[route]).status,"review_required");}));
test("unresolved journal blocks resume",()=>fixture(async(s,j,r)=>{await j.record({id:"call",actor:"agent",toolId:"write",costMicros:0,status:"started"});assert.deepEqual(inspectSession(scope,s,j,r,[],[route]),{status:"review_required",reason:"journal_uncertain"});}));
test("revoked route or missing capability blocks resume",()=>fixture((s,j,r)=>{assert.equal(inspectSession(scope,s,j,r,[],[]).status,"review_required");assert.equal(inspectSession(scope,s,j,r,["tools"],[route]).status,"review_required");}));
