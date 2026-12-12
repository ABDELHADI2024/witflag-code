import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {workspaceTools} from '../src/workspace.mjs';
test('workspace operations and boundaries',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-cli-'));
 try{
  await writeFile(join(root,'hello.txt'),'hello world');
  await writeFile(join(root,'.env'),'private');
  const t=await workspaceTools(root),s=new AbortController().signal;
  assert.equal(await t.read('hello.txt',s),'hello world');
  assert.deepEqual((await t.list(s)).entries,[{path:'hello.txt',kind:'file'}]);
  assert.deepEqual((await t.search('world',s)).matches,[{path:'hello.txt',line:1}]);
  assert.equal((await t.propose('hello.txt','world','CLI',s)).after,'hello CLI');
  assert.equal(await t.read('hello.txt',s),'hello world');
  await assert.rejects(t.read('../hello.txt',s));
  await assert.rejects(t.read('.env',s));
 }finally{await rm(root,{recursive:true,force:true});}
});
