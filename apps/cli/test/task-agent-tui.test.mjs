import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough as PT, Writable as WR } from 'node:stream';
import { runInterface } from '../src/interface.mjs';

function fakeTTY(cols = 100, rows = 30) {
  const input = new PT(); input.isTTY = true; input.setRawMode = () => {};
  let output = '';
  const out = new WR({ write(c, e, cb) { output += c.toString(); cb(); } });
  out.isTTY = true; out.columns = cols; out.rows = rows;
  return { input, out, text: () => output, lastFrame: () => output.split('\x1b[H').pop() };
}
async function waitFor(fn, label) {
  for (let i = 0; i < 400; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 10)); }
  throw Error('timeout waiting for ' + label);
}

const PLAN_JSON = JSON.stringify({ tasks: [
  { id: 't1', title: 'Analyze project', agent: 'planner', objective: 'map the repo', expectedResult: 'a map' },
  { id: 't2', title: 'Build backend', agent: 'executor', dependencies: ['t1'], objective: 'API', expectedResult: 'working API' },
] });

async function startTui() {
  const tty = fakeTTY();
  const executions = [];
  const request = async o => {
    if (o.prompt.includes('Task Agent planner')) { o.onText?.(PLAN_JSON); return { inputTokens: 1, outputTokens: 1 }; }
    executions.push(o.prompt);
    o.onText?.('done');
    return { inputTokens: 1, outputTokens: 1 };
  };
  const run = runInterface({ provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out, request });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  return { tty, run, executions };
}

test('/tasks new generates a draft plan (medium shows objectives), edit works, start requires confirm', async () => {
  const { tty, run } = await startTui();
  tty.input.write('/tasks start\r');
  await waitFor(() => tty.lastFrame().includes('No plan yet'), 'no-plan error');
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Analyze project'), 'plan shown');
  assert.match(tty.lastFrame(), /objective: map the repo/);
  assert.match(tty.lastFrame(), /Draft plan/);
  tty.input.write('/tasks add Write tests\r');
  await waitFor(() => tty.lastFrame().includes('Write tests'), 'added task shown');
  tty.input.write('/tasks confirm\r');
  await waitFor(() => tty.lastFrame().includes('confirmed'), 'confirmed shown');
  tty.input.write('/tasks exit\r'); // unknown subcommand is a safe error, then quit properly below
  tty.input.write('/exit\r');
  await run;
});

test('/tasks start executes confirmed tasks in order and reports real progress', async () => {
  const { tty, run, executions } = await startTui();
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Analyze project'), 'plan shown');
  tty.input.write('/tasks confirm\r');
  await waitFor(() => tty.lastFrame().includes('confirmed'), 'confirmed');
  tty.input.write('/tasks start\r');
  await waitFor(() => tty.lastFrame().includes('2/2 succeeded (100%)'), 'both tasks succeeded');
  assert.equal(executions.length, 2);
  assert.match(executions[0], /Overall goal: Build my app/);
  assert.match(executions[0], /Analyze project/);
  assert.match(executions[1], /Build backend/);
  tty.input.write('/exit\r');
  await run;
});

test('/tasks level thinking is enforced on generation (provider plan without microTasks is rejected)', async () => {
  const { tty, run } = await startTui();
  tty.input.write('/tasks level thinking\r');
  await waitFor(() => tty.lastFrame().includes('level: thinking'), 'level set');
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Plan generation failed'), 'invalid thinking plan rejected, no fake plan');
  tty.input.write('/exit\r');
  await run;
});
