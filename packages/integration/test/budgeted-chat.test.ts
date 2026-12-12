import {test} from "node:test";
import assert from "node:assert/strict";
import {Registry} from "../../providers/src/index.ts";
import {BudgetLedger} from "../../persistence/src/budget.ts";
import {runBudgetedChat} from "../src/budgeted-chat.ts";
const grant={chat:{route:{providerId:"fixture",modelId:"model"},messages:[{role:"user" as const,content:"hello"}],maxOutputBytes:64},reservation:{missionId:"m",agentId:"a",taskId:"t",requestId:"r",costMicros:0,tokens:10}};
function fixture(){const registry=new Registry(),ledger=new BudgetLedger(":memory:");let calls=0;ledger.initialize("m",0,10);registry.register({id:"fixture",async *stream(){calls++;yield {type:"text" as const,text:"reply"};yield {type:"done" as const};}},[{...grant.chat.route,capabilities:["text","stream"]}]);return {registry,ledger,calls:()=>calls};}
test("chat reserves budget before provider invocation",async()=>{const f=fixture();try{await runBudgetedChat(grant,f.registry,f.ledger,async()=>true,new AbortController().signal);assert.equal(f.ledger.remaining("m")?.tokens,0);assert.equal(f.calls(),1);}finally{f.ledger.close();}});
test("denied chat preserves budget",async()=>{const f=fixture();try{await assert.rejects(runBudgetedChat(grant,f.registry,f.ledger,async()=>false,new AbortController().signal));assert.equal(f.ledger.remaining("m")?.tokens,10);assert.equal(f.calls(),0);}finally{f.ledger.close();}});
test("exhausted budget prevents another provider invocation",async()=>{const f=fixture();try{await runBudgetedChat(grant,f.registry,f.ledger,async()=>true,new AbortController().signal);await assert.rejects(runBudgetedChat({...grant,reservation:{...grant.reservation,requestId:"r2"}},f.registry,f.ledger,async()=>true,new AbortController().signal));assert.equal(f.calls(),1);}finally{f.ledger.close();}});
