import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {replaceWorkspaceFile} from '../src/replace.mjs';
import {restoreWorkspaceFile} from '../src/restore.mjs';
test('restore requires approval and intact backup and current file',async()=>{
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

test('restore supports an empty post-edit file',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-empty-'));
 try{
  const target=join(root,'empty.txt');await writeFile(target,'before');
  const edit=await replaceWorkspaceFile(root,'empty.txt','before','',{approved:true});
  assert.equal(await readFile(target,'utf8'),'');
  await restoreWorkspaceFile(root,'empty.txt',basename(edit.backup),edit.beforeHash,edit.afterHash,{approved:true});
  assert.equal(await readFile(target,'utf8'),'before');
 }finally{await rm(root,{recursive:true,force:true});}
});
