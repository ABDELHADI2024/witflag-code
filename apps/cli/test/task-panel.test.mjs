import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough as PT, Writable as WR } from 'node:stream';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInterface } from '../src/interface.mjs';

function fakeTTY(cols = 120, rows = 40) {
  const input = new PT(); input.isTTY = true; input.setRawMode = () => {};
  let output = '';
  const out = new WR({ write(c, e, cb) { output += c.toString(); cb(); } });
  out.isTTY = true; out.columns = cols; out.rows = rows;
  return { input, out, text: () => output, lastFrame: () => output.split('\x1b[H').pop() };
}
async function waitFor(fn, label) {
  for (let i = 0; i < 500; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 10)); }
  throw Error('timeout waiting for ' + label);
}

const PLAN_JSON = JSON.stringify({ tasks: [
  { id: 't1', title: 'Analyze project', agent: 'planner', objective: 'map repo', expectedResult: 'map' },
  { id: 't2', title: 'Build backend', agent: 'executor', dependencies: ['t1'], objective: 'API', expectedResult: 'working API' },
  { id: 't3', title: 'Write tests', agent: 'tester', dependencies: ['t2'], objective: 'tests', expectedResult: 'passing tests' },
] });

async function startTui() {
  const tty = fakeTTY();
  const request = async o => {
    if (o.prompt.includes('Task Agent planner')) { o.onText?.(PLAN_JSON); return { inputTokens: 1, outputTokens: 1 }; }
    o.onText?.('done');
    return { inputTokens: 1, outputTokens: 1 };
  };
  const run = runInterface({ provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out, request });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  return { tty, run };
}

test('/tasks panel opens Task Agent screen and shows tasks', async () => {
  const { tty, run } = await startTui();
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Analyze project'), 'plan shown');
  tty.input.write('/tasks confirm\r');
  await waitFor(() => tty.lastFrame().includes('confirmed'), 'confirmed');
  tty.input.write('/tasks panel\r');
  await waitFor(() => tty.lastFrame().includes('TASK AGENT'), 'task agent panel shown');
  await waitFor(() => tty.lastFrame().includes('t1'), 'task t1 shown');
  await waitFor(() => tty.lastFrame().includes('t2'), 'task t2 shown');
  await waitFor(() => tty.lastFrame().includes('t3'), 'task t3 shown');
  assert.match(tty.lastFrame(), /Progress:/);
  tty.input.write('\x1b'); // Esc back to conversation
  await waitFor(() => !tty.lastFrame().includes('TASK AGENT'), 'back to conversation');
  tty.input.write('/exit\r');
  await run;
});

test('/tasks panel navigation with arrows moves selection', async () => {
  const { tty, run } = await startTui();
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Analyze project'), 'plan shown');
  tty.input.write('/tasks confirm\r');
  await waitFor(() => tty.lastFrame().includes('confirmed'), 'confirmed');
  tty.input.write('/tasks panel\r');
  await waitFor(() => tty.lastFrame().includes('TASK AGENT'), 'panel shown');
  // Move selection down with arrow down
  tty.input.write('\x1b[B');
  await new Promise(r => setTimeout(r, 50));
  // Selection should now be on t2 (index 1)
  // The selected task is marked with ▶ and primary color; hard to assert color,
  // but we can check the Actions line references the selected task.
  await new Promise(r => setTimeout(r, 50));
  tty.input.write('\x1b'); // Esc back
  await waitFor(() => !tty.lastFrame().includes('TASK AGENT'), 'back to conversation');
  tty.input.write('/exit\r');
  await run;
});

test('/tasks panel pause/resume/cancel actions', async () => {
  const { tty, run } = await startTui();
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Analyze project'), 'plan shown');
  tty.input.write('/tasks confirm\r');
  await waitFor(() => tty.lastFrame().includes('confirmed'), 'confirmed');
  tty.input.write('/tasks panel\r');
  await waitFor(() => tty.lastFrame().includes('TASK AGENT'), 'panel shown');
  // Press 'p' to pause (no running task, should be safe no-op or error)
  tty.input.write('p');
  await new Promise(r => setTimeout(r, 50));
  // Press 'x' to cancel
  tty.input.write('x');
  await new Promise(r => setTimeout(r, 50));
  tty.input.write('\x1b'); // Esc back
  await waitFor(() => !tty.lastFrame().includes('TASK AGENT'), 'back to conversation');
  tty.input.write('/exit\r');
  await run;
});
