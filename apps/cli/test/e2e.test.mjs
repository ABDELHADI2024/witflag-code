import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const bin=fileURLToPath(new URL('../bin/witflag.mjs',import.meta.url));
const run=(...args)=>spawnSync(process.execPath,[bin,...args],{encoding:'utf8',timeout:20000});
test('CLI workspace subprocess and permission gates',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-e2e-'));
 try{
 await writeFile(join(root,'sample.txt'),'hello');
 const read=run('files','read','sample.txt','--workspace',root);
 assert.equal(read.status,0,read.stderr);assert.match(read.stdout,/hello/);
 const proposal=run('files','propose','sample.txt','hello','world','--workspace',root);
 assert.equal(proposal.status,0,proposal.stderr);assert.equal(await readFile(join(root,'sample.txt'),'utf8'),'hello');
 for(const args of [['files','read','../secret','--workspace',root],['inspect','audit'],['team','review','audit'],['browser','inspect','https://example.com'],['mcp','list',process.execPath]]){
 const denied=run(...args);assert.equal(denied.status,2,JSON.stringify(args));
 }
 }finally{await rm(root,{recursive:true,force:true});}
});
