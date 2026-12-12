import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {selectContext} from '../src/context-select.mjs';
test('selects relevant references without returning source',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-select-'));
 try{
 await writeFile(join(root,'auth.js'),'auth service PRIVATE_FIXTURE');
 await writeFile(join(root,'other.js'),'unrelated');
 await writeFile(join(root,'.env'),'auth service');
 const result=await selectContext(root,'auth service',{limit:1});
 assert.equal(result.files.length,1);assert.equal(result.files[0].path,'auth.js');assert.deepEqual(result.files[0].lines,[1]);assert.ok(!JSON.stringify(result).includes('PRIVATE_FIXTURE'));
 }finally{await rm(root,{recursive:true,force:true});}
});
