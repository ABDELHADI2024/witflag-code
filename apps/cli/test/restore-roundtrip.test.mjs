import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {replaceWorkspaceFile} from '../src/replace.mjs';
import {restoreWorkspaceFile} from '../src/restore.mjs';

test('restore preserves the original recovery point and creates a reversible rollback point',{skip:process.platform==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-roundtrip-'));
 try{
  const target=join(root,'app.txt');
  await writeFile(target,'version-one');
  const edit=await replaceWorkspaceFile(root,'app.txt','version-one','version-two',{approved:true});
  assert.equal(await readFile(target,'utf8'),'version-two');
  assert.equal(await readFile(edit.backup,'utf8'),'version-one');

  const restored=await restoreWorkspaceFile(
   root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash,{approved:true}
  );
  assert.equal(await readFile(target,'utf8'),'version-one');
  assert.equal(await readFile(edit.backup,'utf8'),'version-one');
  assert.equal(await readFile(restored.backup,'utf8'),'version-two');

  const reapplied=await restoreWorkspaceFile(
   root,'app.txt',basename(restored.backup),restored.beforeHash,restored.afterHash,{approved:true}
  );
  assert.equal(await readFile(target,'utf8'),'version-two');
  assert.equal(await readFile(restored.backup,'utf8'),'version-two');
  assert.equal(await readFile(reapplied.backup,'utf8'),'version-one');
 }finally{
  await rm(root,{recursive:true,force:true});
 }
});

test('restore rejects a hard-linked backup without changing the target',async()=>{
 const {link}=await import('node:fs/promises');
 const {randomUUID}=await import('node:crypto');
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-hardlink-'));
 try{
  const target=join(root,'app.txt');
  await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  const alias='.witflag-backup-'+randomUUID();
  await link(edit.backup,join(root,alias));
  await assert.rejects(
   restoreWorkspaceFile(root,'app.txt',alias,edit.beforeHash,edit.afterHash,{approved:true}),
   /Invalid backup/
  );
  assert.equal(await readFile(target,'utf8'),'after');
 }finally{
  await rm(root,{recursive:true,force:true});
 }
});

test('restore rejects an oversized backup without changing the target',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-oversized-'));
 try{
  const target=join(root,'app.txt');
  await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  await writeFile(edit.backup,Buffer.alloc(1048577,0x61));
  await assert.rejects(
   restoreWorkspaceFile(root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash,{approved:true}),
   /Invalid backup/
  );
  assert.equal(await readFile(target,'utf8'),'after');
 }finally{
  await rm(root,{recursive:true,force:true});
 }
});

test('restore rejects a non-UTF-8 backup without changing the target',{skip:process.platform==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-invalid-utf8-'));
 try{
  const target=join(root,'app.txt');
  await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'app.txt','before','after',{approved:true});
  await writeFile(edit.backup,Buffer.from([0xc3,0x28]));
  await assert.rejects(
   restoreWorkspaceFile(root,'app.txt',basename(edit.backup),edit.beforeHash,edit.afterHash,{approved:true}),
   /encoded data|encoding/i
  );
  assert.equal(await readFile(target,'utf8'),'after');
 }finally{
  await rm(root,{recursive:true,force:true});
 }
});
