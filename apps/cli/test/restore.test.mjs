import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {replaceWorkspaceFile} from '../src/replace.mjs';
import {restoreWorkspaceFile} from '../src/restore.mjs';
test('restore requires approval and intact backup and current file',{skip:process.platform==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-'));
 try{
 const target=join(root,'app.txt');await writeFile(target,'before');
 const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
 const args=[root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash];
 await assert.rejects(restoreWorkspaceFile(...args),/approval/);
 await writeFile(target,'changed');await assert.rejects(restoreWorkspaceFile(...args,{approved:true}),/conflict/);
 await writeFile(target,'after');await writeFile(edit.backup,'tampered');
 await assert.rejects(restoreWorkspaceFile(...args,{approved:true}),/hash mismatch/);
 await writeFile(edit.backup,'before');
 await restoreWorkspaceFile(...args,{approved:true});
 assert.equal(await readFile(target,'utf8'),'before');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('restore supports an empty post-edit file',{skip:process.platform==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-empty-'));
 try{
  const target=join(root,'empty.txt');await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'empty.txt','before','',{approved:true});
  assert.equal(await readFile(target,'utf8'),'');
  await restoreWorkspaceFile(root,'empty.txt',basename(edit.backup),edit.beforeHash,edit.afterHash,{approved:true});
  assert.equal(await readFile(target,'utf8'),'before');
 }finally{await rm(root,{recursive:true,force:true});}
});


test('restore rejects symlink, multiply-linked and oversized backups without changing the target',async()=>{
 const {link,symlink,unlink}=await import('node:fs/promises');
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-boundaries-'));
 try{
  const target=join(root,'app.txt');await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  const args=[root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash];
  await writeFile(target,'after');
  const external=join(root,'external.txt');await writeFile(external,'before');
  await unlink(edit.backup);await symlink(external,edit.backup);
  await assert.rejects(restoreWorkspaceFile(...args,{approved:true}),/Invalid backup/);
  assert.equal(await readFile(target,'utf8'),'after');
  assert.equal(await readFile(external,'utf8'),'before');
  await unlink(edit.backup);await link(external,edit.backup);
  await assert.rejects(restoreWorkspaceFile(...args,{approved:true}),/Invalid backup/);
  assert.equal(await readFile(target,'utf8'),'after');
  await unlink(edit.backup);
  await writeFile(edit.backup,Buffer.alloc(1024*1024+1,0x61));
  await assert.rejects(restoreWorkspaceFile(...args,{approved:true}),/Invalid backup/);
  assert.equal(await readFile(target,'utf8'),'after');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('restore cancellation leaves the current file and verified backup untouched',async()=>{
 const {stat}=await import('node:fs/promises');
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-abort-'));
 try{
  const target=join(root,'app.txt');await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  const args=[root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash];
  const controller=new AbortController();controller.abort();
  await assert.rejects(restoreWorkspaceFile(...args,{approved:true,signal:controller.signal}));
  assert.equal(await readFile(target,'utf8'),'after');
  assert.equal((await stat(edit.backup)).isFile(),true);
  assert.equal(await readFile(edit.backup,'utf8'),'before');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('restore rejects traversal backup names and malformed hashes before touching the target',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-metadata-'));
 try{
  const target=join(root,'app.txt');await writeFile(target,'after');
  const validHash='a'.repeat(64);
  await assert.rejects(restoreWorkspaceFile(root,'app.txt','../outside',validHash,validHash,{approved:true}),/Invalid recovery metadata/);
  await assert.rejects(restoreWorkspaceFile(root,'app.txt','.witflag-backup-00000000-0000-0000-0000-000000000000','../bad',validHash,{approved:true}),/Invalid recovery metadata/);
  assert.equal(await readFile(target,'utf8'),'after');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('restore fails closed on Windows until backup ACLs can be verified', {skip:process.platform!=='win32'}, async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-win-acl-'));
 try{
  const target=join(root,'app.txt');await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  await writeFile(target,'after');
  await assert.rejects(restoreWorkspaceFile(root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash,{approved:true}),/Invalid backup/);
  assert.equal(await readFile(target,'utf8'),'after');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('restore rejects group/world-readable backups on POSIX without changing the target',{skip:process.platform==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-private-'));
 try{
  const target=join(root,'app.txt');await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  const args=[root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash];
  await writeFile(target,'after');
  await chmod(edit.backup,0o644);
  await assert.rejects(restoreWorkspaceFile(...args,{approved:true}),/Invalid backup/);
  assert.equal(await readFile(target,'utf8'),'after');
  await chmod(edit.backup,0o600);
  await restoreWorkspaceFile(...args,{approved:true});
  assert.equal(await readFile(target,'utf8'),'before');
 }finally{await rm(root,{recursive:true,force:true});}
});
