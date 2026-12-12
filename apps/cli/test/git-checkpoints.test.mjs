import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openGitCheckpoints} from '../src/git-checkpoints.mjs';
test('Git checkpoint metadata persists and is scoped by root',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'witflag-checkpoint-'));
 const database=join(dir,'checkpoints.db');
 const snapshot={root:join(dir,'a'),head:'a'.repeat(40),clean:false,entries:[' M sample.txt']};
 try{
  let store=openGitCheckpoints(database);
  let id;
  try{ id=store.save(snapshot);assert.throws(()=>store.save({...snapshot,clean:true}),/Invalid checkpoint/); }finally{store.close();}
  store=openGitCheckpoints(database);
  try{
   const rows=store.list(snapshot.root);
   assert.equal(rows.length,1);assert.equal(rows[0].id,id);assert.equal(rows[0].head,snapshot.head);
   assert.deepEqual(rows[0].entries,snapshot.entries);assert.equal(rows[0].clean,false);
   assert.deepEqual(store.list(join(dir,'b')),[]);
  }finally{store.close();}
 }finally{await rm(dir,{recursive:true,force:true});}
});
