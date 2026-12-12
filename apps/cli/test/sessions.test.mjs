import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSessions} from '../src/sessions.mjs';
test('session survives reopening and rejects provider mismatch',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-')),path=join(root,'chat.db');
 let store;
 try{
  store=openSessions(path);assert.deepEqual(store.load('one','openai','model'),[]);
  const h=[{role:'user',content:'hello'},{role:'assistant',content:'world'}];
  store.save('one','openai','model',h);store.close();store=undefined;
  store=openSessions(path);assert.deepEqual(store.load('one','openai','model'),h);
  assert.throws(()=>store.load('one','gemini','model'),/mismatch/);
  store.save('one','openai','model',[]);assert.deepEqual(store.load('one','openai','model'),[]);
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});
