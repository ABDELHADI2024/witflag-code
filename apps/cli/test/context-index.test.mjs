import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {indexWorkspace,rankPaths} from '../src/context-index.mjs';
test('index excludes secrets and ranks relevant paths',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-index-'));
 try{for(const name of ['auth-service.js','auth-test.js','readme.md','.env'])await writeFile(join(root,name),'fixture');
 const index=await indexWorkspace(root);
 assert.equal(index.files.length,3);assert.equal(rankPaths(index,'auth service')[0].path,'auth-service.js');assert.equal(rankPaths(index,'auth',1).length,1);
 }finally{await rm(root,{recursive:true,force:true});}
});
