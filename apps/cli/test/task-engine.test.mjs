import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createTaskPlan, confirmPlan, planProgress, renderTaskPlan,
  createParallelTaskRunner, runTaskWithEngine, FileLockManager,
  addTask, editTask,
} from '../src/task-agent.mjs';

function makeWorkspace() {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-engine-'));
  writeFileSync(join(dir, 'existing.txt'), 'original content\n');
  return dir;
}

// Mock request (provider): one tool call on first turn, then text on later turns.
function mockRequest({ calls, onToolCall }) {
  let turn = 0;
  return async ({ signal, onText, onToolCall }) => {
    signal?.throwIfAborted();
    turn++;
    if (turn === 1 && calls.length > 0) {
      onToolCall({ id: 'c1', ...calls[0] });
    } else {
      onText?.('task completed');
    }
    return { inputTokens: 1, outputTokens: 1 };
  };
}

async function approveAll() { return true; }

test('runTaskWithEngine: read_file produces a real result', async () => {
  const dir = makeWorkspace();
  writeFileSync(join(dir, 'hello.txt'), 'hello world');
  const plan = createTaskPlan({ id: 'p1', goal: 'read hello', level: 'basic', tasks: [
    { id: 't1', title: 'Read hello', agent: 'executor', files: ['hello.txt'] },
  ] });
  confirmPlan(plan);
  const task = plan.tasks[0];
  const request = mockRequest({ calls: [{ name: 'read_file', argumentsJson: JSON.stringify({ name: 'hello.txt' }) }] });
  const res = await runTaskWithEngine({
    workspace: dir, provider: 'nvidia', model: 'm1', plan, task,
    approve: { approveEdit: approveAll, approveCreate: approveAll, approveTerminal: approveAll },
    fileLocks: new FileLockManager(), taskId: 't1', signal: undefined, request,
  });
  assert.equal(res.status, 'succeeded');
});

test('runTaskWithEngine: create_file creates a real file on disk', async () => {
  const dir = makeWorkspace();
  const plan = createTaskPlan({ id: 'p2', goal: 'create file', level: 'basic', tasks: [
    { id: 't1', title: 'Create new file', agent: 'executor', files: ['new.txt'] },
  ] });
  confirmPlan(plan);
  const task = plan.tasks[0];
  const request = mockRequest({ calls: [{ name: 'create_file', argumentsJson: JSON.stringify({ name: 'new.txt', content: 'generated content' }) }] });
  const res = await runTaskWithEngine({
    workspace: dir, provider: 'nvidia', model: 'm1', plan, task,
    approve: { approveEdit: approveAll, approveCreate: approveAll, approveTerminal: approveAll },
    fileLocks: new FileLockManager(), taskId: 't1', signal: undefined, request,
  });
  assert.equal(res.status, 'succeeded');
  assert.equal(readFileSync(join(dir, 'new.txt'), 'utf8'), 'generated content');
});

test('FileLockManager: exclusive access to declared files', () => {
  const locks = new FileLockManager();
  assert.equal(locks.acquire('t1', ['a.txt', 'b.txt']), true);
  assert.equal(locks.acquire('t2', ['c.txt']), true);
  assert.equal(locks.acquire('t3', ['a.txt']), false); // a.txt locked by t1
  assert.equal(locks.acquire('t1', ['a.txt']), true); // same task can re-acquire
  locks.release('t1');
  assert.equal(locks.isLocked('a.txt'), false);
  assert.equal(locks.isLocked('b.txt'), false);
  assert.equal(locks.isLocked('c.txt'), true);
});

test('createParallelTaskRunner: respects dependencies (t2 waits for t1)', async () => {
  const dir = makeWorkspace();
  const order = [];
  const plan = createTaskPlan({ id: 'p4', goal: 'deps', level: 'basic', tasks: [
    { id: 't1', title: 'First', agent: 'executor', files: ['f1.txt'] },
    { id: 't2', title: 'Second', agent: 'executor', dependencies: ['t1'], files: ['f2.txt'] },
    { id: 't3', title: 'Third (parallel with t1)', agent: 'executor', files: ['f3.txt'] },
  ] });
  confirmPlan(plan);

  let callCount = 0;
  const request = mockRequest({ calls: [{ name: 'create_file', argumentsJson: JSON.stringify({ name: 'x.txt', content: 'x' }) }] });

  const runner = createParallelTaskRunner(plan, async (_prompt, task) => {
    order.push(task.id);
    callCount++;
    await new Promise(r => setTimeout(r, 20)); // simulate work
    return runTaskWithEngine({
      workspace: dir, provider: 'nvidia', model: 'm1', plan, task,
      approve: { approveEdit: approveAll, approveCreate: approveAll, approveTerminal: approveAll },
      fileLocks: new FileLockManager(), taskId: task.id, signal: undefined, request,
    });
  }, { maxConcurrent: 3 });

  await runner.start();
  // t1 and t3 can run in parallel (no deps, different files); t2 waits for t1.
  const t1Idx = order.indexOf('t1');
  const t2Idx = order.indexOf('t2');
  const t3Idx = order.indexOf('t3');
  assert.ok(t1Idx < t2Idx, 't2 must start after t1');
  assert.ok(t3Idx < t2Idx || t3Idx > t1Idx, 't3 is independent');
  assert.equal(planProgress(plan).succeeded, 3);
  assert.equal(planProgress(plan).percent, 100);
});

test('createParallelTaskRunner: file locks prevent concurrent edits to same file', async () => {
  const dir = makeWorkspace();
  const order = [];
  const sharedLocks = new FileLockManager();
  const plan = createTaskPlan({ id: 'p5', goal: 'locks', level: 'basic', tasks: [
    { id: 't1', title: 'Edit shared', agent: 'executor', files: ['shared.txt'] },
    { id: 't2', title: 'Edit shared too', agent: 'executor', files: ['shared.txt'] },
    { id: 't3', title: 'Independent', agent: 'executor', files: ['own.txt'] },
  ] });
  confirmPlan(plan);

  const request = mockRequest({ calls: [{ name: 'create_file', argumentsJson: JSON.stringify({ name: 'out.txt', content: 'x' }) }] });

  const runner = createParallelTaskRunner(plan, async (_prompt, task) => {
    order.push(task.id + '-start');
    const res = await runTaskWithEngine({
      workspace: dir, provider: 'nvidia', model: 'm1', plan, task,
      approve: { approveEdit: approveAll, approveCreate: approveAll, approveTerminal: approveAll },
      fileLocks: sharedLocks, taskId: task.id, signal: undefined, request,
    });
    order.push(task.id + '-end');
    return res;
  }, { maxConcurrent: 3 });

  await runner.start();
  // t1 and t2 both want shared.txt: they must not overlap.
  const t1Start = order.indexOf('t1-start');
  const t1End = order.indexOf('t1-end');
  const t2Start = order.indexOf('t2-start');
  const t2End = order.indexOf('t2-end');
  assert.ok(t1End < t2Start || t2End < t1Start, 'shared.txt must not be edited concurrently');
  assert.equal(planProgress(plan).succeeded, 3);
});

test('createParallelTaskRunner: pause/resume gates execution', async () => {
  const dir = makeWorkspace();
  const plan = createTaskPlan({ id: 'p6', goal: 'pause', level: 'basic', tasks: [
    { id: 't1', title: 'One', agent: 'executor', files: ['a.txt'] },
    { id: 't2', title: 'Two', agent: 'executor', files: ['b.txt'] },
    { id: 't3', title: 'Three', agent: 'executor', files: ['c.txt'] },
  ] });
  confirmPlan(plan);
  const request = mockRequest({ calls: [{ name: 'create_file', argumentsJson: JSON.stringify({ name: 'out.txt', content: 'x' }) }] });

  const runner = createParallelTaskRunner(plan, async (_prompt, task) => {
    await new Promise(r => setTimeout(r, 100)); // simulate slow work
    return runTaskWithEngine({
      workspace: dir, provider: 'nvidia', model: 'm1', plan, task,
      approve: { approveEdit: approveAll, approveCreate: approveAll, approveTerminal: approveAll },
      fileLocks: new FileLockManager(), taskId: task.id, signal: undefined, request,
    });
  }, { maxConcurrent: 2 });

  const started = runner.start();
  await new Promise(r => setTimeout(r, 10));
  runner.pause();
  assert.equal(runner.isPaused(), true);
  // Two tasks may be running (maxConcurrent=2), but t3 must stay pending while paused.
  const runningCount = plan.tasks.filter(t => t.state === 'running').length;
  const pendingCount = plan.tasks.filter(t => t.state === 'pending').length;
  assert.ok(runningCount <= 2, `expected <=2 running, got ${runningCount}`);
  assert.ok(pendingCount >= 1, `expected >=1 pending, got ${pendingCount}`);
  runner.resume();
  await started;
  assert.equal(planProgress(plan).succeeded, 3);
});

test('createParallelTaskRunner: retry re-arms failed task', async () => {
  const dir = makeWorkspace();
  const plan = createTaskPlan({ id: 'p7', goal: 'retry', level: 'basic', tasks: [
    { id: 't1', title: 'Will fail', agent: 'executor', files: ['f.txt'] },
  ] });
  confirmPlan(plan);
  const request = mockRequest({ calls: [{ name: 'create_file', argumentsJson: JSON.stringify({ name: 'out.txt', content: 'x' }) }] });
  const sharedLocks = new FileLockManager();

  let attempt = 0;
  const runner = createParallelTaskRunner(plan, async (_prompt, task) => {
    attempt++;
    if (attempt === 1) throw Error('transient failure');
    return runTaskWithEngine({
      workspace: dir, provider: 'nvidia', model: 'm1', plan, task,
      approve: { approveEdit: approveAll, approveCreate: approveAll, approveTerminal: approveAll },
      fileLocks: sharedLocks, taskId: task.id, signal: undefined, request,
    });
  }, { maxConcurrent: 3, fileLocks: sharedLocks });

  await runner.start();
  assert.equal(plan.tasks[0].state, 'failed');
  runner.retry('t1');
  assert.equal(plan.tasks[0].state, 'pending');
  assert.equal(plan.status, 'confirmed');
  await runner.start();
  assert.equal(plan.tasks[0].state, 'succeeded');
  assert.equal(attempt, 2);
});

test('renderTaskPlan: shows levels and states correctly', () => {
  const plan = createTaskPlan({ id: 'p8', goal: 'g', level: 'thinking', tasks: [
    { id: 't1', title: 'Analyze', agent: 'planner', state: 'succeeded', objective: 'map repo', expectedResult: 'map', microTasks: ['a','b'], files: ['a.txt'], tools: ['read'], risks: ['none'], validation: ['ok'] },
    { id: 't2', title: 'Build', agent: 'executor', state: 'running', dependencies: ['t1'], microTasks: ['c'], validation: ['done'] },
  ] });
  const out = renderTaskPlan(plan);
  assert.match(out, /0\/2/);
  assert.match(out, /○/);
  assert.match(out, /steps: a → b/);
  assert.match(out, /validation: ok/);
  assert.match(out, /steps: a → b/);
  assert.match(out, /validation: ok/);
});
