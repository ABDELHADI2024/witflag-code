import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const bin=fileURLToPath(new URL('../bin/witflag.mjs',import.meta.url));
test('CLI manages memory and refuses implicit provider sharing',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-memory-cli-'));
 try{
 const flags=['--workspace',root,'--memory-db',join(root,'memory.sqlite')];
 const run=(...args)=>spawnSync(process.execPath,[bin,...args,...flags],{encoding:'utf8',timeout:15000});
 const saved=run('memory','remember','architecture','shared adapters');assert.equal(saved.status,0,saved.stderr);
 const listed=run('memory','list');assert.equal(listed.status,0,listed.stderr);assert.equal(JSON.parse(listed.stdout)[0].value,'shared adapters');
 const denied=run('inspect','goal','--allow-read');assert.equal(denied.status,2);assert.match(denied.stderr,/allow-memory/);
 const removed=run('memory','forget','architecture');assert.equal(removed.status,0,removed.stderr);assert.deepEqual(JSON.parse(run('memory','list').stdout),[]);
 }finally{await rm(root,{recursive:true,force:true});}
});
