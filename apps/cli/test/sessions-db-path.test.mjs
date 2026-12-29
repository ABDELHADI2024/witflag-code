import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,link,symlink,stat,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSessions} from '../src/sessions.mjs';

test('session database rejects hard-linked paths before SQLite opens them',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-session-db-hardlink-'));
 const external=join(root,'external.db'),path=join(root,'sessions.db');
 try{
  await writeFile(external,'not a database and must remain untouched');
  await link(external,path);
  assert.throws(()=>openSessions(path),{message:'Invalid session database'});
  assert.equal(await (await import('node:fs/promises')).readFile(external,'utf8'),'not a database and must remain untouched');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('session database rejects symlink paths before SQLite opens them',async t=>{
 if(process.platform==='win32')return t.skip('Symlink creation requires platform-specific privileges on Windows runners');
 const root=await mkdtemp(join(tmpdir(),'wit-session-db-symlink-'));
 const external=join(root,'external.db'),path=join(root,'sessions.db');
 try{
  await writeFile(external,'external file must remain untouched');
  await symlink(external,path);
  assert.throws(()=>openSessions(path),{message:'Invalid session database'});
  assert.equal(await (await import('node:fs/promises')).readFile(external,'utf8'),'external file must remain untouched');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('session database is created with owner-only POSIX permissions',async t=>{
 if(process.platform==='win32')return t.skip('Windows file access is governed by ACLs, not POSIX mode bits');
 const root=await mkdtemp(join(tmpdir(),'wit-session-db-mode-'));
 const path=join(root,'sessions.db');
 let store;
 try{
  store=openSessions(path);
  const mode=(await stat(path)).mode&0o777;
  assert.equal(mode,0o600);
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});

test('existing session database permissions are tightened on reopen (POSIX)',async t=>{
 if(process.platform==='win32')return t.skip('Windows file access is governed by ACLs, not POSIX mode bits');
 const root=await mkdtemp(join(tmpdir(),'wit-session-db-reopen-mode-'));
 const path=join(root,'sessions.db');
 let store;
 try{
  store=openSessions(path);
  store.close();
  store=undefined;
  await chmod(path,0o644);
  store=openSessions(path);
  assert.equal((await stat(path)).mode&0o777,0o600);
 }finally{store?.close();await rm(root,{recursive:true,force:true});}
});
