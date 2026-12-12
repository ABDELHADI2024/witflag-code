import {test} from 'node:test';
import assert from 'node:assert/strict';
import {usageRecorder} from '../src/usage.mjs';
test('usage pricing and unknown rates',()=>{
 const r=usageRecorder(':memory:','project','session',{inputMicrosPerMillion:1000000,outputMicrosPerMillion:2000000});
 try{r.record('openai','model',{inputTokens:10,outputTokens:5});assert.equal(r.summary().costMicros,20);}finally{r.close();}
 const u=usageRecorder(':memory:','project','session');
 try{u.record('openai','model',{inputTokens:10,outputTokens:5});assert.equal(u.summary().costMicros,null);assert.equal(u.summary().unpricedRequests,1);}finally{u.close();}
});
