import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openProjectMemory} from '../src/context-memory.mjs';
test('memory persists and separates workspaces',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-memory-'));
 const a=join(root,'a'),b=join(root,'b'),db=join(root,'memory.sqlite');
 let m;
 try{
 await mkdir(a);await mkdir(b);
 m=await openProjectMemory(db,a);m.remember('architecture','Use shared adapters');m.close();m=undefined;
 m=await openProjectMemory(db,b);assert.equal(m.list().length,0);m.close();m=undefined;
 m=await openProjectMemory(db,a);assert.equal(m.list()[0].value,'Use shared adapters');assert.throws(()=>m.remember('x','x'.repeat(4097)));assert.equal(m.forget('architecture'),true);assert.equal(m.list().length,0);
 }finally{m?.close();await rm(root,{recursive:true,force:true});}
});
