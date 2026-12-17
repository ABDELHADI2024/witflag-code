import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectAgent} from '../src/agent.mjs';
test('agent reads file and returns draft',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wit-agent-'));
 try{
  await writeFile(join(root,'a.txt'),'hello');
  let turns=0,answer='';
  const result=await inspectAgent({workspace:root,provider:'openai',model:'test',goal:'inspect',signal:new AbortController().signal,onText:t=>answer+=t,request:async r=>{
   if(++turns===1)r.onToolCall({id:'one',name:'read_file',argumentsJson:'{"name":"a.txt"}'});
   else{assert.equal(r.history[2].content,'"hello"');r.onText('draft');}
  }});
  assert.deepEqual(result,{status:'draft',toolCalls:1});assert.equal(answer,'draft');
  await assert.rejects(inspectAgent({workspace:root,goal:'inspect',signal:new AbortController().signal,request:async r=>r.onToolCall({id:'one',name:'write_file',argumentsJson:'{}'})}),/not allowed/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('duplicate IDs invalidate the batch before its first write', async t => {
  const root = await mkdtemp(join(tmpdir(), 'wit-batch-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  let approvals = 0;
  await assert.rejects(inspectAgent({
    workspace: root, goal: 'create', signal: new AbortController().signal,
    approveCreate: async () => { approvals++; return true; },
    request: async r => {
      r.onToolCall({id:'same', name:'create_file', argumentsJson:'{"name":"a.txt","content":"x"}'});
      r.onToolCall({id:'same', name:'list_files', argumentsJson:'{}'});
    }
  }), /Duplicate tool call/);
  assert.equal(approvals, 0);
  await assert.rejects(readFile(join(root, 'a.txt')), {code:'ENOENT'});
});

test('agent observes a failing test, corrects the fixture and verifies the next run', async t => {
  const root = await mkdtemp(join(tmpdir(), 'wit-loop-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  await writeFile(join(root, 'check.cjs'), 'process.exit(2)');
  const events = [];
  const terminal = ['run_terminal', {executable:process.execPath, args:['check.cjs']}];
  const edit = (expected, replacement) => ['propose_edit', {name:'check.cjs', expected, replacement}];
  const steps = [
    ['read_file', {name:'check.cjs'}],
    edit('exit(2)', 'exit(1)'), terminal, edit('exit(1)', 'exit(0)'), terminal
  ];
  let turn = 0;
  await inspectAgent({
    workspace: root, goal: 'fix check', signal: new AbortController().signal,
    approveEdit: async () => true, approveTerminal: async () => true,
    onActivity: event => events.push(event),
    request: async r => {
      if (turn === 3 || turn === 5) {
        assert.equal(JSON.parse(r.history.at(-1).content).exitCode, turn === 3 ? 1 : 0);
      }
      if (turn === steps.length) return r.onText('done');
      const [name, args] = steps[turn++];
      r.onToolCall({id:String(turn), name, argumentsJson:JSON.stringify(args)});
    }
  });
  assert.equal(await readFile(join(root, 'check.cjs'), 'utf8'), 'process.exit(0)');
  assert.deepEqual(events.filter(e => e.phase === 'write-confirmed').map(e => e.callId), ['2','4']);
  assert.deepEqual(events.filter(e => e.tool === 'run_terminal' && e.phase === 'tool-returned').map(e => e.exitCode), [1,0]);
});

test('the turn limit stops repeated reads and reports the reason', async t => {
  const root = await mkdtemp(join(tmpdir(), 'wit-limit-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const events = [];
  let count = 0;
  await assert.rejects(inspectAgent({
    workspace:root, goal:'list', signal:new AbortController().signal,
    onActivity: event => events.push(event),
    request:async r => r.onToolCall({id:String(++count), name:'list_files', argumentsJson:'{}'})
  }), /Agent turn limit/);
  assert.equal(count, 8);
  assert.deepEqual(events.at(-1), {phase:'blocked', reason:'Agent turn limit'});
});
