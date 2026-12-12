import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {searchContext} from '../src/context-search.mjs';
test('source search ranks multi-term matches and excludes secrets',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-search-'));
 try{
 await writeFile(join(root,'a.js'),'auth\nAUTH service');
 await writeFile(join(root,'.env'),'auth service');
 const r=await searchContext(root,'auth service');
 assert.deepEqual(r.matches,[{path:'a.js',line:2,score:2},{path:'a.js',line:1,score:1}]);
 }finally{await rm(root,{recursive:true,force:true});}
});
