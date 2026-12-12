import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openAudit} from '../src/audit.mjs';
import {terminalRun} from '../src/terminal.mjs';
test('terminal audit persists metadata across database reopen',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-audit-'));
 try{
 const path=join(root,'audit.db');
 let ledger=openAudit(path);
 try{const result=await terminalRun(root,process.execPath,['-e','console.log("private-probe")'],{approved:true,audit:ledger.record});assert.equal(result.exitCode,0);}
 finally{ledger.close();}
 ledger=openAudit(path);
 try{const rows=ledger.list();assert.deepEqual(rows.map(r=>r.status),['returned','started']);assert.equal(rows[0].id,rows[1].id);assert.ok(!JSON.stringify(rows).includes('private-probe'));await assert.rejects(ledger.record({id:'invalid id'}),/Invalid audit event/);}
 finally{ledger.close();}
 }finally{await rm(root,{recursive:true,force:true});}
});
