import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openQuota} from '../src/quota.mjs';
test('fixed-period quota accounts for actual overrun and rejects repeat settlement',()=>{
 const q=openQuota(':memory:');try{
 const now=Date.now();q.initialize('six-months',now-1000,now+15552000000,100);
 const id=q.reserve('six-months',80);assert.throws(()=>q.reserve('six-months',21));
 assert.deepEqual(q.settle(id,110),{overrun:true});assert.equal(q.status('six-months').remaining,-10);
 assert.throws(()=>q.settle(id,1));assert.throws(()=>q.reserve('six-months',1));
 q.initialize('expired',now-2000,now-1000,100);assert.throws(()=>q.reserve('expired',1));
 }finally{q.close();}
});
