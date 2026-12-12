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
test('sessions accept every catalog provider, reject unknown providers, and list without history',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-providers-')),path=join(root,'chat.db');
 let store;
 try{
  store=openSessions(path);
  const h=[{role:'user',content:'hello'},{role:'assistant',content:'world'}];
  store.save('mistral-one','mistral','mistral-large-latest',h);
  store.save('local-one','ollama','llama3.1',h);
  assert.deepEqual(store.load('mistral-one','mistral','mistral-large-latest'),h);
  assert.throws(()=>store.save('bad','not-a-provider','model',h),/Invalid session/);
  assert.throws(()=>store.load('bad','not-a-provider','model'),/Invalid session/);
  assert.deepEqual(store.list(),[
   {id:'local-one',provider:'ollama',model:'llama3.1'},
   {id:'mistral-one',provider:'mistral',model:'mistral-large-latest'},
  ]);
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});
