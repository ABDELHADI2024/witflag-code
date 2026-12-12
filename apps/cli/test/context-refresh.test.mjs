import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,unlink,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {refreshIndex} from '../src/context-refresh.mjs';
test('detects additions modifications and removals',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-refresh-'));
 try{
 await writeFile(join(root,'a.js'),'a');await writeFile(join(root,'b.js'),'b');
 const first=await refreshIndex(root);assert.equal(first.added.length,2);
 await writeFile(join(root,'a.js'),'changed');await unlink(join(root,'b.js'));await writeFile(join(root,'c.js'),'c');
 const next=await refreshIndex(root,first);
 assert.deepEqual(next.added,['c.js']);assert.deepEqual(next.modified,['a.js']);assert.deepEqual(next.removed,['b.js']);
 await mkdir(join(root,'other'));await assert.rejects(refreshIndex(join(root,'other'),next),/previous index/);
 }finally{await rm(root,{recursive:true,force:true});}
});
