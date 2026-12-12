import {test} from "node:test";
import assert from "node:assert/strict";
import {BudgetLedger} from "../src/budget.ts";
const a={missionId:"m",agentId:"a",taskId:"t",requestId:"r",costMicros:0,tokens:60};
test("zero cost still consumes token allowance",()=>{const l=new BudgetLedger(":memory:");try{l.initialize("m",0,100);l.reserve(a);assert.deepEqual(l.remaining("m"),{costMicros:0,tokens:40});assert.throws(()=>l.reserve({...a,requestId:"r2",agentId:"b"}),/exhausted/);}finally{l.close();}});
test("duplicate reservation rolls back debit",()=>{const l=new BudgetLedger(":memory:");try{l.initialize("m",100,200);l.reserve({...a,costMicros:30});assert.throws(()=>l.reserve({...a,costMicros:30}));assert.deepEqual(l.remaining("m"),{costMicros:70,tokens:140});}finally{l.close();}});
test("paid reservation cannot exceed mission budget",()=>{const l=new BudgetLedger(":memory:");try{l.initialize("m",10,100);assert.throws(()=>l.reserve({...a,costMicros:11}),/exhausted/);assert.deepEqual(l.remaining("m"),{costMicros:10,tokens:100});}finally{l.close();}});
test("budget cannot be reset and totals are grouped",()=>{const l=new BudgetLedger(":memory:");try{l.initialize("m",100,200);l.reserve({...a,costMicros:10});l.reserve({...a,requestId:"r2",costMicros:20});assert.throws(()=>l.initialize("m",100,200));assert.deepEqual(l.totals("m").map(x=>({...x})),[{agent:"a",task:"t",costMicros:30,tokens:120}]);}finally{l.close();}});
