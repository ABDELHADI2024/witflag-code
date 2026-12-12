import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {replaceWorkspaceFile} from '../src/replace.mjs';
test('replacement requires approval and preserves original',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-replace-'));
 try{
 const target=join(root,'a.txt');await writeFile(target,'hello');
 await assert.rejects(replaceWorkspaceFile(root,'a.txt','hello','world'));
 const result=await replaceWorkspaceFile(root,'a.txt','hello','world',{approved:true});
 assert.equal(await readFile(target,'utf8'),'world');
 assert.equal(await readFile(result.backup,'utf8'),'hello');
 await assert.rejects(replaceWorkspaceFile(root,'a.txt','hello','again',{approved:true}));
 }finally{await rm(root,{recursive:true,force:true});}
});
