import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewTeam} from '../src/team.mjs';
test('team records successful and failed specialists',async()=>{
 const result=await reviewTeam({goal:'audit',signal:new AbortController().signal,inspect:async r=>{
 if(r.goal.startsWith('reviewer'))throw Error('failed');
 r.onText('architecture draft');return {status:'draft'};
 }});
 assert.equal(result.tasks.find(t=>t.id==='architect').state,'succeeded');
 assert.equal(result.tasks.find(t=>t.id==='reviewer').state,'failed');
 assert.deepEqual(result.drafts,{architect:'architecture draft'});
});
