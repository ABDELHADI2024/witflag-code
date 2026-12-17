import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough as PT, Writable as WR } from 'node:stream';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInterface } from '../src/interface.mjs';

function fakeTTY(cols = 100, rows = 30) {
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
  { id: 't1', title: 'Analyze project', agent: 'planner', objective: 'map the repo', expectedResult: 'a map' },
  { id: 't2', title: 'Create file', agent: 'executor', dependencies: ['t1'], objective: 'write output', expectedResult: 'file exists', files: ['out.txt'] },
] });

async function startTui(workspace) {
  const tty = fakeTTY();
  const executions = [];
  const request = async o => {
    executions.push(o.prompt);
    if (o.prompt.includes('Task Agent planner')) { o.onText?.(PLAN_JSON); return { inputTokens: 1, outputTokens: 1 }; }
    // Execution turn: emit one create_file tool call for the executor task.
    if (o.prompt.includes('Your task (executor)')) {
      o.onToolCall?.({ id: 'c1', name: 'create_file', argumentsJson: JSON.stringify({ name: 'out.txt', content: 'generated content' }) });
      return { inputTokens: 1, outputTokens: 1 };
    }
    // Other execution turns: just finish.
    o.onText?.('done');
    return { inputTokens: 1, outputTokens: 1 };
  };
  const run = runInterface({
    provider: 'nvidia', model: 'm1', workspace, allowRead: true, allowWrite: true,
    input: tty.input, output: tty.out, request,
  });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  return { tty, run, executions };
}

test('/tasks new generates a draft plan (medium shows objectives), edit works, start requires confirm', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-tui-'));
  const { tty, run } = await startTui(dir);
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
  tty.input.write('/exit\r');
  await run;
});

test('/tasks start executes confirmed tasks with the real coding engine and creates files on disk', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-tui-'));
  const { tty, run, executions } = await startTui(dir);
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Analyze project'), 'plan shown');
  tty.input.write('/tasks confirm\r');
  await waitFor(() => tty.lastFrame().includes('confirmed'), 'confirmed');
  tty.input.write('/tasks start\r');

  // Auto-approve every edit/create/terminal/browser/mcp approval that inspectAgent requests.
  const approveLoop = (async () => {
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 50));
      if (tty.lastFrame().includes('Apply this edit?')) tty.input.write('y');
      if (tty.lastFrame().includes('Apply this edit?  [y] approve · [N] refuse')) tty.input.write('y');
    }
  })();

  await waitFor(() => tty.lastFrame().includes('2/2 succeeded (100%)'), 'both tasks succeeded');
  await approveLoop;
  assert.ok(executions.length >= 1, 'executor task prompt executed at least once');
  assert.ok(executions.some(p => p.includes('Your task (executor)')), 'executor task was executed by the real engine');
  assert.ok(existsSync(join(dir, 'out.txt')), 'out.txt created on disk by the real coding engine');
  assert.equal(readFileSync(join(dir, 'out.txt'), 'utf8'), 'generated content');
  tty.input.write('/exit\r');
  await run;
});

test('/tasks level thinking is enforced on generation (provider plan without microTasks is rejected)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-tui-'));
  const { tty, run } = await startTui(dir);
  tty.input.write('/tasks level thinking\r');
  await waitFor(() => tty.lastFrame().includes('level: thinking'), 'level set');
  tty.input.write('/tasks new Build my app\r');
  await waitFor(() => tty.lastFrame().includes('Plan generation failed'), 'invalid thinking plan rejected, no fake plan');
  tty.input.write('/exit\r');
  await run;
});
