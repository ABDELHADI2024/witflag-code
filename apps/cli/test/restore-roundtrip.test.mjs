import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {replaceWorkspaceFile} from '../src/replace.mjs';
import {restoreWorkspaceFile} from '../src/restore.mjs';

test('restore preserves the original recovery point and creates a reversible rollback point',async()=>{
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
