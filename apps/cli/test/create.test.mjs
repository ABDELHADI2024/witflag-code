import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createWorkspaceFile} from '../src/create.mjs';
test('approved creation never overwrites existing files',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-create-'));
 try{
 await assert.rejects(createWorkspaceFile(root,'a.txt','no'));
 await createWorkspaceFile(root,'a.txt','yes',{approved:true});
 await assert.rejects(createWorkspaceFile(root,'a.txt','no',{approved:true}));
 await assert.rejects(createWorkspaceFile(root,'../outside.txt','no',{approved:true}));
 await assert.rejects(createWorkspaceFile(root,'.env','no',{approved:true}));
 assert.equal(await readFile(join(root,'a.txt'),'utf8'),'yes');
 }finally{await rm(root,{recursive:true,force:true});}
});
