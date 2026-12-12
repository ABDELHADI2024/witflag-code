import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openQuota,runWithReservation} from '../src/quota.mjs';
test('fixed-period quota accounts for actual overrun and rejects repeat settlement',()=>{
 const q=openQuota(':memory:');try{
 const now=Date.now();q.initialize('six-months',now-1000,now+15552000000,100);
 const id=q.reserve('six-months',80);assert.throws(()=>q.reserve('six-months',21));
 assert.deepEqual(q.settle(id,110),{overrun:true});assert.equal(q.status('six-months').remaining,-10);
 assert.throws(()=>q.settle(id,1));assert.throws(()=>q.reserve('six-months',1));
 q.initialize('expired',now-2000,now-1000,100);assert.throws(()=>q.reserve('expired',1));
 }finally{q.close();}
});
test('runWithReservation releases the reservation when the provider call throws',async()=>{
 const q=openQuota(':memory:');try{
 const now=Date.now();q.initialize('lot05',now-1000,now+86400000,100);
 await assert.rejects(runWithReservation(q,'lot05',50,async()=>{throw Error('provider unavailable');}),/provider unavailable/);
 assert.equal(q.status('lot05').remaining,100);
 const usage=await runWithReservation(q,'lot05',50,async()=>({inputTokens:10,outputTokens:5}));
 assert.deepEqual(usage,{inputTokens:10,outputTokens:5});
 assert.equal(q.status('lot05').remaining,85);
 await assert.rejects(runWithReservation(q,'lot05',10,async()=>undefined),/Missing usage; reservation retained/);
 assert.equal(q.status('lot05').remaining,75);
 await assert.rejects(runWithReservation(q,'lot05',10,async()=>({inputTokens:20,outputTokens:20})),/Quota reservation exceeded/);
 assert.equal(q.status('lot05').remaining,35);
 }finally{q.close();}
});
