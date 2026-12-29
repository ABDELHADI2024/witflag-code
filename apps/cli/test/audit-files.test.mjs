import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {openAudit} from '../src/audit.mjs';
import {createWorkspaceFile} from '../src/create.mjs';
import {replaceWorkspaceFile} from '../src/replace.mjs';
import {restoreWorkspaceFile} from '../src/restore.mjs';
test('file audit records successful, denied and failed operations without contents',{skip:process.platform==='win32'},async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-audit-files-'));
 try{
 const ledger=openAudit(join(root,'audit.db'));
 try{
 const options={approved:true,audit:ledger.record};
 await createWorkspaceFile(root,'probe.txt','private-before',options);
 await assert.rejects(createWorkspaceFile(root,'probe.txt','private-other',options));
 await assert.rejects(createWorkspaceFile(root,'denied.txt','private-denied',{audit:ledger.record}),/approval/);
 const p=await replaceWorkspaceFile(root,'probe.txt','private-before','private-after',options);
 await restoreWorkspaceFile(root,'probe.txt',basename(p.backup),p.beforeHash,p.afterHash,options);
 assert.equal(await readFile(join(root,'probe.txt'),'utf8'),'private-before');
 const rows=ledger.list();
 assert.equal(rows.length,9);
 for(const tool of ['create','replace','restore'])assert.ok(rows.some(r=>r.tool==='native.files.'+tool&&r.status==='returned'));
 assert.ok(rows.some(r=>r.status==='denied'));
 assert.ok(rows.some(r=>r.status==='failed'));
 assert.ok(!JSON.stringify(rows).includes('private-'));
 }finally{ledger.close();}
 }finally{await rm(root,{recursive:true,force:true});}
});
