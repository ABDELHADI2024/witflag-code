import {test} from 'node:test';
import assert from 'node:assert/strict';
import {confirmAction} from '../src/approval.mjs';
test('approval defaults to denial',async()=>{
 for(const answer of ['', 'n','yes','anything'])assert.equal(await confirmAction({question:async()=>answer},'Apply?'),false);
 assert.equal(await confirmAction({question:async()=> ' Y '},'Apply?'),true);
});
test('aborted approval never authorizes an action',async()=>{
 const c=new AbortController();
 await assert.rejects(confirmAction({question:async()=>{c.abort();return 'y';}},'Apply?',{signal:c.signal}),{name:'AbortError'});
});
