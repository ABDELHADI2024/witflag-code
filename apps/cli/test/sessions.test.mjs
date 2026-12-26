import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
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
test('invalid session database files fail with a generic error without raw SQLite details',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-invalid-')),path=join(root,'garbage.db');
 try{
  await writeFile(path,'not a sqlite database at all');
  assert.throws(()=>openSessions(path),{message:'Invalid session database'});
  assert.throws(()=>openSessions(root),{message:'Invalid session database'});
 }finally{await rm(root,{recursive:true,force:true});}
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

import {DatabaseSync} from 'node:sqlite';
import {mkdir} from 'node:fs/promises';
test('v1 migration twice, explicit import, homonymous projects and stale writers',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-v2-')),path=join(root,'s.db');
 const a=join(root,'a','app'),b=join(root,'b','app');
 const h=[{role:'user',content:'hello'},{role:'assistant',content:'ok'}];
 const stores=[];
 try{
   for(const dir of [a,b])await mkdir(dir,{recursive:true});
   const db=new DatabaseSync(path);
   db.exec('CREATE TABLE cli_sessions(id TEXT PRIMARY KEY,provider TEXT,model TEXT,history TEXT)');
   db.prepare('INSERT INTO cli_sessions VALUES(?,?,?,?)').run('old','openai','m',JSON.stringify(h));
   db.close();
   for(let i=0;i<2;i++){
     const store=openSessions(path);
     assert.deepEqual(store.load('old','openai','m'),h);
     store.close();
   }
   for(const dir of [a,a,b])stores.push(openSessions(path,dir));
   const [first,second,other]=stores;
   assert.deepEqual(first.list(),[]);
   first.importLegacy('old');
   assert.throws(()=>first.importLegacy('old'));
   const x=first.bind('old','openai','m'),y=second.bind('old','openai','m');
   assert.deepEqual(x.load(),h);
   y.load();
   x.save(h,{mode:'/build',pending:{goal:'interrupted'}});
   assert.throws(()=>y.save([]),/changed elsewhere/);
   assert.deepEqual(y.load(),h);
   assert.equal(y.meta.pending.goal,'interrupted');
   other.save('old','openai','m',[]);
   assert.deepEqual(first.load('old','openai','m'),h);
 }finally{for(const store of stores)store.close();await rm(root,{recursive:true,force:true});}
});

test('corrupt persisted history and metadata fail with stable generic errors',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-corrupt-')),path=join(root,'chat.db');
 let store;
 try{
  store=openSessions(path);
  store.save('history-bad','openai','model',[{role:'user',content:'hello'},{role:'assistant',content:'world'}]);
  store.save('meta-bad','openai','model',[{role:'user',content:'hello'},{role:'assistant',content:'world'}]);
  store.close();store=undefined;
  const db=new DatabaseSync(path);
  db.prepare('UPDATE cli_sessions SET history=? WHERE id=?').run('{broken','history-bad');
  db.prepare('UPDATE cli_sessions SET meta=? WHERE id=?').run('[]','meta-bad');
  db.close();
  store=openSessions(path);
  assert.throws(()=>store.load('history-bad','openai','model'),{message:'Invalid session history'});
  assert.throws(()=>store.load('meta-bad','openai','model'),{message:'Invalid session metadata'});
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});


test('persisted metadata must be a bounded JSON object',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-meta-shape-')),path=join(root,'chat.db');
 let store;
 try{
  store=openSessions(path);
  for(const id of ['null-meta','string-meta','number-meta','array-meta','large-meta']){
   store.save(id,'openai','model',[{role:'user',content:'hello'},{role:'assistant',content:'world'}]);
  }
  store.close();store=undefined;
  const db=new DatabaseSync(path);
  const invalid=[
   ['null-meta','null'],
   ['string-meta','"secret-like-value"'],
   ['number-meta','42'],
   ['array-meta','[]'],
   ['large-meta',JSON.stringify({payload:'x'.repeat(4_000_001)})],
  ];
  for(const [id,value] of invalid)db.prepare('UPDATE cli_sessions SET meta=? WHERE id=?').run(value,id);
  db.close();
  store=openSessions(path);
  for(const id of ['null-meta','string-meta','number-meta','array-meta','large-meta']){
   assert.throws(()=>store.load(id,'openai','model'),{message:'Invalid session metadata'});
  }
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});


test('persisted history must remain a bounded alternating conversation',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-history-shape-')),path=join(root,'chat.db');
 let store;
 try{
  store=openSessions(path);
  for(const id of ['null-history','object-history','role-history','large-history']){
   store.save(id,'openai','model',[{role:'user',content:'hello'},{role:'assistant',content:'world'}]);
  }
  store.close();store=undefined;
  const db=new DatabaseSync(path);
  const invalid=[
   ['null-history','null'],
   ['object-history','{}'],
   ['role-history',JSON.stringify([{role:'assistant',content:'wrong first role'}])],
   ['large-history',JSON.stringify([{role:'user',content:'x'.repeat(4_000_001)},{role:'assistant',content:'ok'}])],
  ];
  for(const [id,value] of invalid)db.prepare('UPDATE cli_sessions SET history=? WHERE id=?').run(value,id);
  db.close();
  store=openSessions(path);
  for(const id of ['null-history','object-history','role-history']){
   assert.throws(()=>store.load(id,'openai','model'),{message:'Invalid session'});
  }
  assert.throws(()=>store.load('large-history','openai','model'),{message:'Invalid session history'});
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});

test('session writes reject non-object and oversized metadata before persistence',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-write-meta-')),path=join(root,'chat.db');
 let store;
 try{
  store=openSessions(path);
  const session=store.bind('write-meta','openai','model');
  session.load();
  const history=[{role:'user',content:'hello'},{role:'assistant',content:'world'}];
  for(const meta of [null,'secret-like-value',42,[],{payload:'x'.repeat(4_000_001)}]){
   assert.throws(()=>session.save(history,meta),{message:'Invalid session metadata'});
  }
  session.save(history,{safe:true});
  assert.deepEqual(session.load(),history);
  assert.deepEqual(session.meta,{safe:true});
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});
