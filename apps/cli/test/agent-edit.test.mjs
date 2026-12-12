import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('agent proposes edit and applies only after approval',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-agent-edit-'));
 try{
 const path=join(root,'a.txt');await writeFile(path,'hello');
 for(const approved of [false,true]){
 let turn=0;
 await inspectAgent({workspace:root,goal:'change hello',signal:AbortSignal.timeout(10000),approveEdit:async p=>{assert.equal(p.after,'world');return approved;},request:async r=>{if(turn++===0)r.onToolCall({id:'edit1',name:'propose_edit',argumentsJson:JSON.stringify({name:'a.txt',expected:'hello',replacement:'world'})});else r.onText('done');}});
 assert.equal(await readFile(path,'utf8'),approved?'world':'hello');
 }
 }finally{await rm(root,{recursive:true,force:true});}
});
