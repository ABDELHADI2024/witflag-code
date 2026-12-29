import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSessions} from '../src/sessions.mjs';

import {existsSync} from 'node:fs';
const sessionTest=(name,fn)=>test(name,{skip:process.platform==='win32'?'Windows session storage remains fail-closed until native NTFS ACL validation is implemented':false},fn);

test('Windows session storage fails closed until native ACL validation exists',{skip:process.platform!=='win32'},()=>{
 const root=join(tmpdir(),'wit-session-acl-denied-'+process.pid),path=join(root,'chat.db');
 assert.throws(()=>openSessions(path),{message:'Invalid session database'});
 assert.equal(existsSync(path),false,'refused session storage must not create a database');
});
sessionTest('session survives reopening and rejects provider mismatch',async()=>{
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
sessionTest('invalid session database files fail with a generic error without raw SQLite details',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-invalid-')),path=join(root,'garbage.db');
 try{
  await writeFile(path,'not a sqlite database at all');
  assert.throws(()=>openSessions(path),{message:'Invalid session database'});
  assert.throws(()=>openSessions(root),{message:'Invalid session database'});
 }finally{await rm(root,{recursive:true,force:true});}
});
sessionTest('sessions accept every catalog provider, reject unknown providers, and list without history',async()=>{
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
sessionTest('v1 migration twice, explicit import, homonymous projects and stale writers',async()=>{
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

sessionTest('corrupt persisted history and metadata fail with stable generic errors',async()=>{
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


sessionTest('persisted metadata must be a bounded JSON object',async()=>{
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


sessionTest('persisted history must remain a bounded alternating conversation',async()=>{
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

sessionTest('session writes reject non-object and oversized metadata before persistence',async()=>{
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


sessionTest('stale session writer in a separate Node process cannot overwrite a newer revision',async()=>{
 const {spawn}=await import('node:child_process');
 const {access,writeFile}=await import('node:fs/promises');
 const {setTimeout:delay}=await import('node:timers/promises');
 const root=await mkdtemp(join(tmpdir(),'wit-session-process-race-'));
 const path=join(root,'chat.db'),ready=join(root,'child-ready'),release=join(root,'child-release');
 let store,child;
 try{
  store=openSessions(path,root);
  const parent=store.bind('shared','openai','model');
  parent.load();
  parent.save([{role:'user',content:'initial'},{role:'assistant',content:'snapshot'}],{owner:'parent'});
  const moduleUrl=new URL('../src/sessions.mjs',import.meta.url).href;
  const source=`
   import {openSessions} from ${JSON.stringify(moduleUrl)};
   import {writeFile,access} from 'node:fs/promises';
   import {setTimeout as delay} from 'node:timers/promises';
   const [dbPath,workspace,readyFile,releaseFile]=process.argv.slice(1);
   const store=openSessions(dbPath,workspace);
   try{
    const session=store.bind('shared','openai','model');
    session.load();
    await writeFile(readyFile,'ready');
    const deadline=Date.now()+10000;
    let released=false;
    while(Date.now()<deadline){
     try{await access(releaseFile);released=true;break;}catch{}
     await delay(10);
    }
    if(!released)throw Error('Timed out waiting for parent release');
    try{
     session.save([{role:'user',content:'stale'},{role:'assistant',content:'overwrite'}],{owner:'child'});
     throw Error('Stale process write unexpectedly succeeded');
    }catch(error){
     if(error.message==='Stale process write unexpectedly succeeded'||!/changed elsewhere/.sessionTest(error.message))throw error;
     console.log('STALE_WRITE_REJECTED');
    }
   }finally{store.close();}
  `;
  child=spawn(process.execPath,['--input-type=module','-e',source,path,root,ready,release],{stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';
  child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
  child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);
  const deadline=Date.now()+10000;
  while(Date.now()<deadline){
   try{await access(ready);break;}catch{}
   if(child.exitCode!==null)throw Error('Child exited before snapshot: '+stderr);
   await delay(10);
  }
  await access(ready);
  parent.save([{role:'user',content:'newer'},{role:'assistant',content:'committed'}],{owner:'parent'});
  await writeFile(release,'go');
  const exit=await new Promise((resolveExit,reject)=>{
   const timer=setTimeout(()=>{child.kill();reject(Error('Child process timed out'));},15000);
   child.once('error',error=>{clearTimeout(timer);reject(error);});
   child.once('exit',(code,signal)=>{clearTimeout(timer);resolveExit({code,signal});});
  });
  assert.equal(exit.code,0,stderr);
  assert.match(stdout,/STALE_WRITE_REJECTED/);
  assert.deepEqual(parent.load(),[{role:'user',content:'newer'},{role:'assistant',content:'committed'}]);
  assert.deepEqual(parent.meta,{owner:'parent'});
 }finally{
  if(child&&child.exitCode===null)child.kill();
  store?.close();
  await rm(root,{recursive:true,force:true});
 }
});


sessionTest('committed session survives abrupt child-process exit and database reopen',async()=>{
 const {spawn}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'wit-session-abrupt-exit-'));
 const path=join(root,'chat.db');
 let child;
 try{
  const moduleUrl=new URL('../src/sessions.mjs',import.meta.url).href;
  const source=`
   import {openSessions} from ${JSON.stringify(moduleUrl)};
   const [dbPath,workspace]=process.argv.slice(1);
   const store=openSessions(dbPath,workspace);
   const session=store.bind('crash-committed','openai','model');
   session.load();
   session.save(
    [{role:'user',content:'durable request'},{role:'assistant',content:'durable response'}],
    {checkpoint:'committed-before-exit'}
   );
   process.exit(73);
  `;
  child=spawn(process.execPath,['--input-type=module','-e',source,path,root],{stdio:'ignore'});
  const exit=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{child.kill();reject(Error('Child process timed out'));},15000);
   child.once('error',error=>{clearTimeout(timer);reject(error);});
   child.once('exit',(code,signal)=>{clearTimeout(timer);resolve({code,signal});});
  });
  assert.equal(exit.code,73);
  const reopened=openSessions(path,root);
  try{
   const session=reopened.bind('crash-committed','openai','model');
   assert.deepEqual(session.load(),[
    {role:'user',content:'durable request'},
    {role:'assistant',content:'durable response'}
   ]);
   assert.deepEqual(session.meta,{checkpoint:'committed-before-exit'});
  }finally{reopened.close();}
 }finally{
  if(child&&child.exitCode===null)child.kill();
  await rm(root,{recursive:true,force:true});
 }
});

sessionTest('uncommitted SQLite session update is rolled back after abrupt child-process exit',async()=>{
 const {spawn}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'wit-session-uncommitted-exit-'));
 const path=join(root,'chat.db');
 let store,child;
 const initial=[{role:'user',content:'committed request'},{role:'assistant',content:'committed response'}];
 try{
  store=openSessions(path,root);
  const session=store.bind('rollback-uncommitted','openai','model');
  session.load();
  session.save(initial,{checkpoint:'committed'});
  store.close();store=undefined;
  const source=[
   "import {DatabaseSync} from 'node:sqlite';",
   "const [path,project]=process.argv.slice(1);",
   "const db=new DatabaseSync(path);",
   "db.exec('BEGIN IMMEDIATE');",
   "db.prepare('UPDATE cli_sessions SET history=?,meta=?,revision=revision+1 WHERE project=? AND id=?').run(JSON.stringify([{role:'user',content:'uncommitted'},{role:'assistant',content:'must rollback'}]),JSON.stringify({checkpoint:'uncommitted'}),project,'rollback-uncommitted');",
   "process.exit(74);"
  ].join('\n');
  child=spawn(process.execPath,['--input-type=module','-e',source,path,root],{stdio:'ignore'});
  const exit=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{child.kill();reject(Error('Child process timed out'));},15000);
   child.once('error',error=>{clearTimeout(timer);reject(error);});
   child.once('exit',(code,signal)=>{clearTimeout(timer);resolve({code,signal});});
  });
  assert.equal(exit.code,74);
  store=openSessions(path,root);
  const reopened=store.bind('rollback-uncommitted','openai','model');
  assert.deepEqual(reopened.load(),initial);
  assert.deepEqual(reopened.meta,{checkpoint:'committed'});
  const integrityDb=new DatabaseSync(path);
  try{
   assert.equal(integrityDb.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   const row=integrityDb.prepare('SELECT revision,history,meta FROM cli_sessions WHERE id=?').get('rollback-uncommitted');
   assert.equal(row.revision,1,'the uncommitted revision increment must roll back');
   assert.equal(row.history,JSON.stringify(initial),'the uncommitted transcript must not survive');
   assert.equal(row.meta,JSON.stringify({checkpoint:'committed'}),'the committed metadata must remain atomic');
  }finally{integrityDb.close();}
 }finally{
  if(child&&child.exitCode===null)child.kill();
  store?.close();
  await rm(root,{recursive:true,force:true});
 }
});
