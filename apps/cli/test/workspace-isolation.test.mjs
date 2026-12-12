import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {workspaceTools} from '../src/workspace.mjs';
import {createWorkspaceFile} from '../src/create.mjs';
import {replaceWorkspaceFile} from '../src/replace.mjs';
test('workspace tools cannot access sibling workspace through traversal',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-isolation-'));
 try{
 const a=join(root,'a'),b=join(root,'b');
 await mkdir(a);await mkdir(b);
 await writeFile(join(b,'probe.txt'),'outside');
 const tools=await workspaceTools(a);
 const signal=new AbortController().signal;
 await assert.rejects(tools.read('../b/probe.txt',signal));
 await assert.rejects(tools.read(join(b,'probe.txt'),signal));
 await assert.rejects(createWorkspaceFile(a,'../b/new.txt','x',{approved:true,signal}));
 await assert.rejects(replaceWorkspaceFile(a,'../b/probe.txt','outside','changed',{approved:true,signal}));
 assert.equal(await readFile(join(b,'probe.txt'),'utf8'),'outside');
 }finally{await rm(root,{recursive:true,force:true});}
});
