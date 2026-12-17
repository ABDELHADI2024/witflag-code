import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createTaskPlan, validateTaskPlan, addTask, editTask, deleteTask, reorderTask,
  regeneratePlan, confirmPlan, planProgress, renderTaskPlan, parseGeneratedPlan,
  createTaskRunner, saveTaskPlan, loadTaskPlan,
} from '../src/task-agent.mjs';

const spec = [
  { id: 't1', title: 'Analyze project', agent: 'planner' },
  { id: 't2', title: 'Create database', agent: 'architect', dependencies: ['t1'] },
  { id: 't3', title: 'Build backend', agent: 'executor', dependencies: ['t2'] },
];

test('levels: basic renders titles only, medium adds objective, thinking requires microTasks+validation', () => {
  const basic = createTaskPlan({ goal: 'g', level: 'basic', tasks: spec });
  assert.ok(!renderTaskPlan(basic).includes('objective:'));
  const med = createTaskPlan({ goal: 'g', level: 'medium', tasks: spec.map(t => ({ ...t, objective: 'o', expectedResult: 'e' })) });
  assert.match(renderTaskPlan(med), /objective: o/);
  assert.throws(() => createTaskPlan({ goal: 'g', level: 'thinking', tasks: spec }), /microTasks/);
  const think = createTaskPlan({ goal: 'g', level: 'thinking', tasks: spec.map(t => ({ ...t, microTasks: ['s1'], validation: ['v1'] })) });
  assert.match(renderTaskPlan(think), /steps: s1/);
  assert.match(renderTaskPlan(think), /validation: v1/);
});

test('validation: cycle, unknown dependency, duplicate id, bad agent all rejected', () => {
  assert.throws(() => createTaskPlan({ goal: 'g', tasks: [{ id: 'a', title: 'a', dependencies: ['b'] }, { id: 'b', title: 'b', dependencies: ['a'] }] }), /cycle/);
  assert.throws(() => createTaskPlan({ goal: 'g', tasks: [{ id: 'a', title: 'a', dependencies: ['zz'] }] }), /Unknown dependency/);
  assert.throws(() => createTaskPlan({ goal: 'g', tasks: [{ id: 'a', title: 'a' }, { id: 'a', title: 'b' }] }), /Duplicate task id/);
  assert.throws(() => createTaskPlan({ goal: 'g', tasks: [{ id: 'a', title: 'a', agent: 'wizard' }] }), /unknown agent/);
});

test('editing: add/edit/delete/reorder/regenerate before confirm; edit after confirm returns to draft', () => {
  const plan = createTaskPlan({ goal: 'g', tasks: spec });
  addTask(plan, { id: 't4', title: 'Tests', agent: 'tester', dependencies: ['t3'] });
  assert.equal(plan.tasks.length, 4);
  editTask(plan, 't4', { title: 'E2E tests' });
  assert.equal(plan.tasks[3].title, 'E2E tests');
  assert.throws(() => deleteTask(plan, 't2'), /dependency of t3/);
  reorderTask(plan, 't4', 0);
  assert.equal(plan.tasks[0].id, 't4'); // reorder is presentation only; deps still gate execution
  deleteTask(plan, 't4');
  regeneratePlan(plan, spec);
  assert.equal(plan.tasks.length, 3);
  confirmPlan(plan);
  assert.equal(plan.status, 'confirmed');
  editTask(plan, 't1', { title: 'Changed' });
  assert.equal(plan.status, 'draft', 'edit invalidates confirmation');
});

test('parseGeneratedPlan: JSON extraction, fences rejected gracefully, invalid shapes throw', () => {
  const plan = parseGeneratedPlan('here:\n{"tasks":[{"id":"t1","title":"A","agent":"executor"}]}\nthanks', 'goal', 'basic');
  assert.equal(plan.tasks[0].title, 'A');
  assert.throws(() => parseGeneratedPlan('no json', 'g', 'basic'), /did not return a JSON plan/);
  assert.throws(() => parseGeneratedPlan('{"tasks":[{"id":"t1"}]}', 'g', 'basic'), /needs a title/);
});

test('runner: executes in dependency order, real progress, failure blocks dependents', async () => {
  const plan = createTaskPlan({ goal: 'g', tasks: spec });
  confirmPlan(plan);
  const order = [];
  const runner = createTaskRunner(plan, async (prompt, task) => { order.push(task.id); return `done ${task.id}`; });
  await runner.start();
  assert.deepEqual(order, ['t1', 't2', 't3']);
  assert.deepEqual(planProgress(plan), { total: 3, succeeded: 3, failed: 0, running: 0, pending: 0, blocked: 0, percent: 100 });
  assert.equal(plan.tasks[0].result, 'done t1');

  const plan2 = createTaskPlan({ goal: 'g', tasks: spec });
  confirmPlan(plan2);
  const r2 = createTaskRunner(plan2, async (p, t) => { if (t.id === 't2') throw Error('db exploded'); return 'ok'; });
  await runner0(r2);
  async function runner0(r) { await r.start(); }
  assert.equal(plan2.tasks[1].state, 'failed');
  assert.equal(plan2.tasks[1].error, 'db exploded');
  assert.equal(plan2.tasks[2].state, 'blocked');
  assert.equal(plan2.status, 'done');
  assert.equal(planProgress(plan2).blocked, 1);
});

test('runner: start requires confirmation; retry resets failed task; pause gates between tasks', async () => {
  const plan = createTaskPlan({ goal: 'g', tasks: spec });
  const runner = createTaskRunner(plan, async () => 'ok');
  await assert.rejects(runner.start(), /Confirm the plan/);
  confirmPlan(plan);
  let calls = 0;
  const r2 = createTaskRunner(plan, async (p, t) => { calls++; if (t.id === 't2' && calls < 3) throw Error('flaky'); return 'ok'; });
  await r2.start();
  assert.equal(plan.tasks[1].state, 'failed');
  r2.retry('t2');
  assert.equal(plan.tasks[1].state, 'pending');
  assert.equal(plan.status, 'confirmed', 'retry re-arms a done plan');
  await r2.start();
  assert.equal(plan.tasks[1].state, 'succeeded');
});

test('runner: pause blocks before next task until resume', async () => {
  const plan = createTaskPlan({ goal: 'g', tasks: spec });
  confirmPlan(plan);
  let releaseFirst;
  const gate = new Promise(r => { releaseFirst = r; });
  const runner = createTaskRunner(plan, async (p, t) => { if (t.id === 't1') await gate; return 'ok'; });
  const started = runner.start();
  await new Promise(r => setTimeout(r, 30));
  runner.pause();
  releaseFirst();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(plan.tasks[1].state, 'pending', 't2 must not start while paused');
  runner.resume();
  await started;
  assert.equal(plan.tasks[2].state, 'succeeded');
});

test('persistence: save/load round-trip in workspace .witflag/tasks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-tasks-'));
  const plan = createTaskPlan({ id: 'p1', goal: 'g', tasks: spec });
  const file = saveTaskPlan(dir, plan);
  assert.match(file.replaceAll('\\', '/'), /\.witflag\/tasks\/p1\.json$/);
  const loaded = loadTaskPlan(dir, 'p1');
  assert.deepEqual(loaded.tasks.map(t => t.id), ['t1', 't2', 't3']);
  assert.throws(() => loadTaskPlan(dir, 'nope'), /No saved plan/);
});
