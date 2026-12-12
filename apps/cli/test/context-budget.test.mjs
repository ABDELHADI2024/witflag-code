import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitContext} from '../src/context-budget.mjs';
test('keeps recent complete pairs within byte budget',()=>{
 const r=fitContext({prompt:'goal',maxBytes:1024,history:[{role:'user',content:'é'.repeat(600)},{role:'assistant',content:'old'},{role:'user',content:'recent'},{role:'assistant',content:'answer'}],references:[{path:'a.js',lines:[1]}]});
 assert.equal(r.history.length,2);assert.equal(r.history[0].content,'recent');assert.equal(r.droppedMessages,2);assert.ok(r.bytes<=1024);assert.equal(r.references.length,1);
});
test('rejects oversized prompt and incomplete history',()=>{
 assert.throws(()=>fitContext({prompt:'x'.repeat(1024),maxBytes:1024}),/budget/);
 assert.throws(()=>fitContext({prompt:'x',history:[{role:'user',content:'x'}]}),/pairs/);
});
