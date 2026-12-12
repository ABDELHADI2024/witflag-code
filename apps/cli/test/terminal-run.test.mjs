import {test} from 'node:test';
import assert from 'node:assert/strict';
import {terminalRun} from '../src/terminal.mjs';
test('terminal approval and actual subprocess',async()=>{
 await assert.rejects(terminalRun(process.cwd(),process.execPath,['--version']));
 const ok=await terminalRun(process.cwd(),process.execPath,['--version'],{approved:true});
 assert.equal(ok.exitCode,0);assert.match(ok.stdout,/v22|v23|v24|v25|v26/);
 const fail=await terminalRun(process.cwd(),process.execPath,['-e','process.exit(7)'],{approved:true});
 assert.equal(fail.exitCode,7);
});
