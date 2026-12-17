// Task Agent for the CLI (Lot 07): Basic / Medium / Thinking plans built on
// the existing missions core (packages/core graph validation + ready/blocked
// computation). A plan is a work plan, never the model's private reasoning.
// Progress always derives from real task states, never from a fake percent.
import { validateGraph, readyTasks, blockedTasks } from '../../../packages/core/src/index.ts';
import { mkdirSync, writeFileSync, renameSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const TASK_LEVELS = ['basic', 'medium', 'thinking'];
export const TASK_AGENTS = ['planner', 'architect', 'executor', 'browser', 'tester', 'debugger', 'reviewer', 'documentation'];
export const TASK_STATES = ['pending', 'running', 'succeeded', 'failed', 'blocked', 'cancelled'];
const clean = v => String(v ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();

export function normalizeTask(raw, level) {
  if (!raw || typeof raw !== 'object') throw Error('Invalid task');
  const t = {
    id: clean(raw.id),
    title: clean(raw.title),
    agent: raw.agent == null ? 'executor' : clean(raw.agent),
    state: 'pending',
    dependencies: Array.isArray(raw.dependencies) ? raw.dependencies.map(clean).filter(Boolean) : [],
    result: null, error: null,
  };
  if (level !== 'basic' || raw.objective) t.objective = clean(raw.objective);
  if (level !== 'basic' || raw.expectedResult) t.expectedResult = clean(raw.expectedResult);
  if (level === 'thinking' || raw.microTasks) t.microTasks = Array.isArray(raw.microTasks) ? raw.microTasks.map(clean).filter(Boolean) : [];
  if (level === 'thinking' || raw.files) t.files = Array.isArray(raw.files) ? raw.files.map(clean).filter(Boolean) : [];
  if (level === 'thinking' || raw.tools) t.tools = Array.isArray(raw.tools) ? raw.tools.map(clean).filter(Boolean) : [];
  if (level === 'thinking' || raw.risks) t.risks = Array.isArray(raw.risks) ? raw.risks.map(clean).filter(Boolean) : [];
  if (level === 'thinking' || raw.validation) t.validation = Array.isArray(raw.validation) ? raw.validation.map(clean).filter(Boolean) : [];
  return t;
}

export function validateTaskPlan(plan) {
  if (!plan || typeof plan !== 'object') throw Error('Invalid plan');
  if (!clean(plan.id)) throw Error('Plan id required');
  if (!clean(plan.goal)) throw Error('Plan goal required');
  if (!TASK_LEVELS.includes(plan.level)) throw Error('Invalid task level (basic|medium|thinking)');
  if (!Array.isArray(plan.tasks) || !plan.tasks.length) throw Error('Plan needs at least one task');
  if (plan.tasks.length > 200) throw Error('Plan too large');
  const ids = new Set();
  for (const t of plan.tasks) {
    if (!t.id || !/^[A-Za-z0-9_.-]{1,64}$/.test(t.id)) throw Error(`Invalid task id: ${t.id}`);
    if (ids.has(t.id)) throw Error(`Duplicate task id: ${t.id}`);
    ids.add(t.id);
    if (!clean(t.title)) throw Error(`Task ${t.id} needs a title`);
    if (!TASK_AGENTS.includes(t.agent)) throw Error(`Task ${t.id}: unknown agent "${t.agent}" (use ${TASK_AGENTS.join('|')})`);
    if (!TASK_STATES.includes(t.state)) throw Error(`Task ${t.id}: invalid state`);
    if (plan.level === 'thinking') {
      if (!t.microTasks?.length) throw Error(`Task ${t.id}: thinking level requires microTasks`);
      if (!t.validation?.length) throw Error(`Task ${t.id}: thinking level requires validation criteria`);
    }
  }
  validateGraph(plan.tasks); // duplicates, unknown deps, cycles (packages/core)
  return plan;
}

export function createTaskPlan({ id, goal, level = 'medium', tasks }) {
  const plan = {
    id: clean(id) || `plan-${Date.now().toString(36)}`,
    goal: clean(goal), level,
    status: 'draft', // draft | confirmed | running | paused | done | cancelled
    createdAt: new Date().toISOString(),
    tasks: tasks.map(t => normalizeTask(t, level)),
  };
  return validateTaskPlan(plan);
}

function assertEditable(plan) {
  if (!['draft', 'confirmed'].includes(plan.status)) throw Error(`Plan is ${plan.status} — editing is only allowed before execution starts`);
  if (plan.status === 'confirmed') plan.status = 'draft'; // any edit invalidates confirmation
}
const findTask = (plan, id) => { const t = plan.tasks.find(x => x.id === id); if (!t) throw Error(`Unknown task: ${id}`); return t; };

export function addTask(plan, raw) {
  assertEditable(plan);
  const t = normalizeTask(raw, plan.level);
  if (!t.id) t.id = `t${plan.tasks.length + 1}`;
  if (plan.tasks.some(x => x.id === t.id)) throw Error(`Duplicate task id: ${t.id}`);
  plan.tasks.push(t);
  return validateTaskPlan(plan);
}

export function editTask(plan, id, patch) {
  assertEditable(plan);
  const t = findTask(plan, id);
  for (const k of ['title', 'objective', 'expectedResult', 'agent']) if (patch[k] != null) t[k] = clean(patch[k]);
  for (const k of ['microTasks', 'files', 'tools', 'risks', 'validation', 'dependencies']) if (Array.isArray(patch[k])) t[k] = patch[k].map(clean).filter(Boolean);
  return validateTaskPlan(plan);
}

export function deleteTask(plan, id) {
  assertEditable(plan);
  findTask(plan, id);
  const dependents = plan.tasks.filter(t => t.dependencies.includes(id));
  if (dependents.length) throw Error(`Task ${id} is a dependency of ${dependents.map(t => t.id).join(', ')} — delete or rewire those first`);
  plan.tasks = plan.tasks.filter(t => t.id !== id);
  if (!plan.tasks.length) throw Error('Cannot delete the last task');
  return validateTaskPlan(plan);
}

export function reorderTask(plan, id, toIndex) {
  assertEditable(plan);
  const from = plan.tasks.findIndex(t => t.id === id);
  if (from < 0) throw Error(`Unknown task: ${id}`);
  const to = Math.min(Math.max(0, Number(toIndex)), plan.tasks.length - 1);
  if (!Number.isInteger(to)) throw Error('Invalid position');
  const [moved] = plan.tasks.splice(from, 1);
  plan.tasks.splice(to, 0, moved);
  return validateTaskPlan(plan);
}

export function regeneratePlan(plan, newTasks) {
  assertEditable(plan);
  plan.tasks = newTasks.map(t => normalizeTask(t, plan.level));
  plan.status = 'draft';
  return validateTaskPlan(plan);
}

export function confirmPlan(plan) {
  if (plan.status !== 'draft') throw Error(`Only a draft can be confirmed (current: ${plan.status})`);
  validateTaskPlan(plan);
  plan.status = 'confirmed';
  return plan;
}

export function planProgress(plan) {
  const total = plan.tasks.length;
  const by = s => plan.tasks.filter(t => t.state === s).length;
  const succeeded = by('succeeded');
  return {
    total, succeeded, failed: by('failed'), running: by('running'), pending: by('pending'),
    blocked: blockedTasks(plan.tasks).length + by('blocked'),
    percent: total ? Math.round((succeeded / total) * 100) : 0,
  };
}

export function renderTaskPlan(plan) {
  const p = planProgress(plan);
  const lines = [`Task Agent · ${plan.level} · ${plan.status} · ${p.succeeded}/${p.total} succeeded (${p.percent}%)`];
  plan.tasks.forEach((t, i) => {
    const mark = { succeeded: '✓', failed: '✗', running: '▶', pending: '○', blocked: '⊘', cancelled: '✕' }[t.state];
    lines.push(`${String(i + 1).padStart(2, '0')}. ${mark} [${t.id}] ${t.title} (${t.agent})${t.dependencies.length ? ` · deps: ${t.dependencies.join(', ')}` : ''}`);
    if (plan.level !== 'basic') {
      if (t.objective) lines.push(`    objective: ${t.objective}`);
      if (t.expectedResult) lines.push(`    expected: ${t.expectedResult}`);
    }
    if (plan.level === 'thinking') {
      if (t.microTasks?.length) lines.push(`    steps: ${t.microTasks.join(' → ')}`);
      if (t.files?.length) lines.push(`    files: ${t.files.join(', ')}`);
      if (t.tools?.length) lines.push(`    tools: ${t.tools.join(', ')}`);
      if (t.risks?.length) lines.push(`    risks: ${t.risks.join('; ')}`);
      if (t.validation?.length) lines.push(`    validation: ${t.validation.join('; ')}`);
    }
    if (t.error) lines.push(`    error: ${t.error}`);
  });
  const blocked = blockedTasks(plan.tasks);
  if (blocked.length) lines.push(`blocked: ${blocked.map(t => t.id).join(', ')}`);
  return lines.join('\n');
}

export const planPrompt = (goal, level) => [
  'You are the Witflag Task Agent planner. Decompose this goal into an ordered task plan.',
  `Goal: ${goal}`,
  `Detail level: ${level}`,
  level === 'basic' && 'Each task: id, title (short), agent, dependencies.',
  level === 'medium' && 'Each task: id, title, objective, expectedResult, agent, dependencies.',
  level === 'thinking' && 'Each task: id, title, objective, expectedResult, microTasks (ordered steps), files, tools, risks, validation (acceptance criteria), agent, dependencies. This is a work plan, not private reasoning.',
  `Agents allowed: ${TASK_AGENTS.join(', ')}. ids: short slugs like t1, t2. dependencies reference earlier ids only.`,
  'Reply with ONE JSON object only: {"tasks":[...]}. No prose, no fences.',
].filter(Boolean).join('\n');

export function parseGeneratedPlan(text, goal, level) {
  const m = String(text ?? '').match(/\{[\s\S]*\}/);
  if (!m) throw Error('Provider did not return a JSON plan');
  let parsed;
  try { parsed = JSON.parse(m[0]); } catch { throw Error('Provider returned invalid JSON for the plan'); }
  if (!Array.isArray(parsed.tasks)) throw Error('Provider plan has no tasks array');
  return createTaskPlan({ goal, level, tasks: parsed.tasks });
}

export function taskExecPrompt(plan, task) {
  return [
    `Overall goal: ${plan.goal}`,
    `Your task (${task.agent}): ${task.title}`,
    task.objective ? `Objective: ${task.objective}` : '',
    task.expectedResult ? `Expected result: ${task.expectedResult}` : '',
    task.microTasks?.length ? `Steps:\n${task.microTasks.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
    task.validation?.length ? `Acceptance criteria:\n${task.validation.map(v => `- ${v}`).join('\n')}` : '',
    'Complete only this task. Answer with what you did and the result.',
  ].filter(Boolean).join('\n');
}

/**
 * Sequential real execution over ready tasks (dependencies gate via
 * packages/core readyTasks). Pause blocks between tasks; cancel stops the
 * loop and cancels pending tasks. onEvent(t) fires on every state change —
 * the TUI renders progress from these real events only.
 */
export function createTaskRunner(plan, runTask, { onEvent = () => {}, onSave = null } = {}) {
  let paused = false, cancelled = false, running = false;
  let resumeWaiters = [];
  const emit = t => { onEvent({ ...t }); onSave?.(plan); };
  async function waitIfPaused() {
    while (paused && !cancelled) await new Promise(r => resumeWaiters.push(r));
  }
  return {
    isRunning: () => running,
    isPaused: () => paused,
    pause() { if (running) { paused = true; plan.status = 'paused'; onSave?.(plan); } },
    resume() { paused = false; if (plan.status === 'paused') plan.status = 'running'; resumeWaiters.splice(0).forEach(r => r()); onSave?.(plan); },
    cancel() {
      cancelled = true;
      for (const t of plan.tasks) if (t.state === 'pending' || t.state === 'running') { t.state = 'cancelled'; emit(t); }
      plan.status = 'cancelled';
      resumeWaiters.splice(0).forEach(r => r());
      onSave?.(plan);
    },
    retry(id) {
      const t = findTask(plan, id);
      if (!['failed', 'blocked', 'cancelled'].includes(t.state)) throw Error(`Task ${id} is ${t.state} — only failed/blocked/cancelled can be retried`);
      if (running) throw Error('Wait for the current run to finish before retrying');
      t.state = 'pending'; t.error = null; t.result = null;
      if (plan.status === 'done') plan.status = 'confirmed'; // a retried task makes the plan runnable again
      // Unblock dependents that were only waiting on this task.
      for (const d of plan.tasks) if (d.state === 'blocked' && d.dependencies.every(dep => plan.tasks.find(x => x.id === dep)?.state === 'succeeded')) d.state = 'pending';
      emit(t);
      return t;
    },
    async start() {
      if (running) throw Error('Plan already running');
      if (plan.status !== 'confirmed' && plan.status !== 'paused') throw Error('Confirm the plan before starting (/tasks confirm)');
      validateTaskPlan(plan);
      running = true; cancelled = false; plan.status = 'running'; onSave?.(plan);
      try {
        for (;;) {
          if (cancelled) break;
          await waitIfPaused();
          if (cancelled) break;
          const ready = readyTasks(plan.tasks);
          if (!ready.length) break;
          const task = ready[0];
          task.state = 'running'; emit(task);
          try {
            task.result = clean(await runTask(taskExecPrompt(plan, task), task));
            task.state = 'succeeded';
          } catch (e) {
            task.state = 'failed'; task.error = clean(e?.message ?? 'task failed');
          }
          emit(task);
        }
        for (const t of blockedTasks(plan.tasks)) { t.state = 'blocked'; emit(t); }
        if (!cancelled) plan.status = plan.tasks.every(t => ['succeeded', 'failed', 'blocked', 'cancelled'].includes(t.state)) ? 'done' : 'paused';
      } finally { running = false; onSave?.(plan); }
      return plan;
    },
  };
}

export function saveTaskPlan(workspace, plan) {
  validateTaskPlan(plan);
  const dir = join(workspace, '.witflag', 'tasks');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${plan.id}.json`);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(plan, null, 2), 'utf8');
  renameSync(tmp, file);
  return file;
}

export function loadTaskPlan(workspace, id) {
  const safe = clean(id).replace(/[^A-Za-z0-9_.-]/g, '');
  if (!safe) throw Error('Invalid plan id');
  const file = join(workspace, '.witflag', 'tasks', `${safe}.json`);
  if (!existsSync(file)) throw Error(`No saved plan: ${safe}`);
  const plan = JSON.parse(readFileSync(file, 'utf8'));
  return validateTaskPlan(plan);
}
