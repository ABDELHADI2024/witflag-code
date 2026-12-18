"use strict";
// Task plan registry shared by the Desktop main process and the test suite.
// Pure logic: no Electron, no IPC, no filesystem. The main process owns the
// workspace execution; this module owns plan/task state and validation.
// States: pending|running|succeeded|failed|blocked|cancelled.
const { randomUUID } = require("node:crypto");

const TASK_AGENT_ROLES = Object.freeze(["planner", "architect", "executor", "browser", "tester", "debugger", "reviewer", "documentation"]);
const PLAN_LEVELS = Object.freeze(["basic", "medium", "thinking"]);
const PLAN_STATUSES = Object.freeze(["draft", "confirmed", "running", "paused", "done", "failed", "cancelled"]);

function newTask(id, title, agent, dependencies = []) {
  return { id, title, agent, state: "pending", dependencies, result: null, error: null, objective: null, expectedResult: null, microTasks: [], files: [], tools: [], risks: [], validation: [] };
}

// A pending task is blocked when any dependency is failed/blocked/cancelled.
// Propagation is transitive: blocking a dependency blocks its dependents.
function blockedTasks(tasks) {
  const blocked = new Set(tasks.filter((t) => ["failed", "blocked", "cancelled"].includes(t.state)).map((t) => t.id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of tasks) {
      if (t.state === "pending" && !blocked.has(t.id) && t.dependencies.some((d) => blocked.has(d))) {
        blocked.add(t.id);
        changed = true;
      }
    }
  }
  return tasks.filter((t) => t.state === "pending" && blocked.has(t.id));
}

function readyTasks(tasks) {
  return tasks.filter((t) => t.state === "pending" && t.dependencies.every((d) => { const dep = tasks.find((x) => x.id === d); return dep && dep.state === "succeeded"; }));
}

// Mission 08 (M08-A03): a plan order is coherent when every task appears
// after all of its dependencies and the dependency graph is acyclic. This
// mirrors the CLI contract (validateTaskPlan + validateGraph) so Desktop and
// CLI refuse the same inconsistent plans.
function validateOrder(tasks) {
  const ids = new Set();
  for (const t of tasks) {
    if (ids.has(t.id)) throw Error(`Duplicate task id: ${t.id}`);
    ids.add(t.id);
  }
  const position = new Map(tasks.map((t, i) => [t.id, i]));
  for (const t of tasks) {
    for (const d of t.dependencies) {
      if (!position.has(d)) throw Error(`Task ${t.id} depends on unknown task ${d}`);
      if (position.get(d) > position.get(t.id)) throw Error(`Task ${t.id} must appear after its dependency ${d}`);
    }
  }
  // Kahn's algorithm for cycle detection.
  const indegree = new Map(tasks.map((t) => [t.id, 0]));
  const outgoing = new Map(tasks.map((t) => [t.id, []]));
  for (const t of tasks) {
    for (const d of t.dependencies) {
      if (!outgoing.has(d)) continue;
      outgoing.get(d).push(t.id);
      indegree.set(t.id, indegree.get(t.id) + 1);
    }
  }
  const queue = tasks.filter((t) => indegree.get(t.id) === 0).map((t) => t.id);
  let visited = 0;
  while (queue.length) {
    const id = queue.shift();
    visited++;
    for (const next of outgoing.get(id)) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  if (visited !== tasks.length) throw Error("Circular dependencies detected");
}

function planProgress(tasks) {
  const total = tasks.length;
  const by = (s) => tasks.filter((t) => t.state === s).length;
  const succeeded = by("succeeded");
  return { total, succeeded, failed: by("failed"), running: by("running"), pending: by("pending"), blocked: blockedTasks(tasks).length + by("blocked"), percent: total ? Math.round((succeeded / total) * 100) : 0 };
}

const idOk = (v) => typeof v === "string" && /^[A-Za-z0-9_.-]{1,128}$/.test(v);
const titleOk = (v) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= 512;

// ---------------------------------------------------------------------------
// Mission 08 (M08-A04): provider-driven regeneration with preview.
// The prompt/response contract mirrors the CLI Task Agent (planPrompt +
// parseGeneratedPlan): ONE JSON object {"tasks":[...]}, validated before any
// mutation. Executed tasks and their results are never modified; applying a
// proposal invalidates the confirmation (like every other plan edit).
// ---------------------------------------------------------------------------
const GENERATION_MARKER = "WITFLAG TASK PLAN GENERATION";
const SUGGEST_SCOPES = Object.freeze(["task", "range", "full"]);
const isExecuted = (t) => ["succeeded", "failed", "blocked", "cancelled"].includes(t.state);

function buildSuggestPrompt(plan, scope, taskId, fromIndex, toIndex) {
  if (!SUGGEST_SCOPES.includes(scope)) throw Error("Invalid regeneration scope");
  const lines = [
    GENERATION_MARKER,
    `SCOPE: ${scope.toUpperCase()}`,
    "You are the Witflag Task Agent planner. Regenerate the requested tasks for this plan.",
    `Goal: ${plan.goal}`,
    `Detail level: ${plan.level}`,
    plan.level === "basic" && "Each task: id, title (short), agent, dependencies.",
    plan.level === "medium" && "Each task: id, title, objective, expectedResult, agent, dependencies.",
    plan.level === "thinking" && "Each task: id, title, objective, expectedResult, microTasks (ordered steps), files, tools, risks, validation (acceptance criteria), agent, dependencies. This is a work plan, not private reasoning.",
    `Agents allowed: ${TASK_AGENT_ROLES.join(", ")}. ids: short slugs like t1, t2. dependencies reference earlier ids only.`,
    'Reply with ONE JSON object only: {"tasks":[...]}. No prose, no fences.',
  ];
  const brief = (t) => ({ id: t.id, title: t.title, agent: t.agent, state: t.state });
  if (scope === "task") {
    const t = plan.tasks.find((x) => x.id === taskId);
    if (!t) throw Error("Task not found");
    lines.push(`Regenerate ONLY this task (keep its id "${t.id}"):`, JSON.stringify(brief(t)));
  } else if (scope === "range") {
    if (!Number.isSafeInteger(fromIndex) || !Number.isSafeInteger(toIndex) || fromIndex < 0 || toIndex < fromIndex || toIndex >= plan.tasks.length) throw Error("Invalid range");
    lines.push(`Regenerate ONLY the tasks at positions ${fromIndex}..${toIndex} (executed tasks are listed for context and must not be proposed again):`, JSON.stringify(plan.tasks.slice(fromIndex, toIndex + 1).map(brief)));
  } else {
    lines.push("Regenerate the ENTIRE plan (executed tasks are listed for context and must not be proposed again):", JSON.stringify(plan.tasks.map(brief)));
  }
  return lines.filter(Boolean).join("\n");
}

// Parse and validate a provider proposal. Invalid output -> explicit error,
// never a fake plan (CLI parseGeneratedPlan contract).
function parseProposal(text) {
  const m = String(text ?? "").match(/\{[\s\S]*\}/);
  if (!m) throw Error("Provider did not return a JSON plan");
  let parsed;
  try { parsed = JSON.parse(m[0]); } catch { throw Error("Provider returned invalid JSON for the plan"); }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) throw Error("Provider plan has no tasks array");
  if (!parsed.tasks.length) throw Error("Provider plan has no tasks");
  if (parsed.tasks.length > 200) throw Error("Provider plan too large");
  return parsed.tasks.map((t, i) => {
    if (!t || typeof t !== "object") throw Error(`Invalid proposal task ${i}`);
    if (typeof t.title !== "string" || !t.title.trim()) throw Error(`Proposal task ${i}: title required`);
    const agent = t.agent == null ? "executor" : t.agent;
    if (!TASK_AGENT_ROLES.includes(agent)) throw Error(`Proposal task ${i}: unknown agent "${agent}"`);
    const out = { title: t.title.trim(), agent };
    if (typeof t.id === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(t.id)) out.id = t.id;
    for (const k of ["objective", "expectedResult"]) if (typeof t[k] === "string") out[k] = t[k];
    for (const k of ["microTasks", "files", "tools", "risks", "validation", "dependencies"]) {
      if (Array.isArray(t[k])) out[k] = t[k].map(String);
    }
    return out;
  });
}

class TaskPlanRegistry {
  constructor({ emit = () => {} } = {}) {
    this.plans = new Map();
    this.emit = emit;
  }

  list() {
    return Array.from(this.plans.values()).map((p) => ({ id: p.id, goal: p.goal, status: p.status, progress: planProgress(p.tasks) }));
  }

  get(planId) {
    return this.plans.get(planId) || null;
  }

  // Drafts may start empty; the UI adds tasks before confirmation.
  createPlan(input) {
    if (!input || typeof input !== "object") throw Error("Invalid task plan");
    if (typeof input.goal !== "string" || !input.goal.trim()) throw Error("Invalid task plan");
    if (!Array.isArray(input.tasks)) throw Error("Invalid task plan");
    const level = input.level === undefined ? "medium" : input.level;
    if (!PLAN_LEVELS.includes(level)) throw Error("Unknown plan level");
    const id = input.id || ("plan-" + randomUUID().slice(0, 8));
    if (!idOk(id)) throw Error("Invalid plan id");
    const tasks = input.tasks.map((t, i) => {
      if (!t || typeof t !== "object") throw Error("Invalid task");
      const taskId = t.id || "t" + (i + 1);
      if (!idOk(taskId)) throw Error("Invalid task id");
      if (!titleOk(t.title)) throw Error("Invalid task title");
      if (t.agent !== undefined && !TASK_AGENT_ROLES.includes(t.agent)) throw Error("Unknown agent");
      const task = newTask(taskId, String(t.title).trim(), t.agent || "executor", Array.isArray(t.dependencies) ? t.dependencies.filter((d) => typeof d === "string") : []);
      if (t.objective) task.objective = String(t.objective);
      if (t.expectedResult) task.expectedResult = String(t.expectedResult);
      if (t.microTasks) task.microTasks = t.microTasks.map(String);
      if (t.files) task.files = t.files.map(String);
      if (t.tools) task.tools = t.tools.map(String);
      if (t.risks) task.risks = t.risks.map(String);
      if (t.validation) task.validation = t.validation.map(String);
      return task;
    });
    // Mission 08 (M08-A03): an inconsistent initial order (a task placed
    // before its dependency, unknown dependency or cycle) is refused.
    try { validateOrder(tasks); } catch (e) { throw Error(`Invalid task order: ${e.message}`); }
    const plan = { id, goal: input.goal.trim(), level, status: "draft", createdAt: input.createdAt || new Date().toISOString(), tasks };
    // Re-creating an existing plan id replaces it (draft editing flow); a plan
    // that already left draft is immutable through this path.
    const existing = this.plans.get(id);
    if (existing && existing.status !== "draft") throw Error("Cannot replace a plan that is no longer a draft");
    this.plans.set(id, plan);
    this.emit({ type: "plan-created", planId: id, plan });
    return plan;
  }

  confirm(planId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "draft") throw Error("Only a draft can be confirmed");
    if (!p.tasks.length) throw Error("Add at least one task before confirming");
    p.status = "confirmed";
    this.emit({ type: "plan-confirmed", planId: p.id });
    return p;
  }

  start(planId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "confirmed" && p.status !== "paused") throw Error("Confirm the plan before starting");
    p.status = "running";
    this.emit({ type: "plan-started", planId: p.id, progress: planProgress(p.tasks) });
    return p;
  }

  pause(planId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status === "running") {
      p.status = "paused";
      this.emit({ type: "plan-paused", planId: p.id, progress: planProgress(p.tasks) });
    }
    return p;
  }

  resume(planId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status === "paused") {
      p.status = "running";
      this.emit({ type: "plan-resumed", planId: p.id, progress: planProgress(p.tasks) });
    }
    return p;
  }

  cancel(planId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    p.status = "cancelled";
    for (const t of p.tasks) if (t.state === "pending" || t.state === "running") t.state = "cancelled";
    this.emit({ type: "plan-cancelled", planId: p.id, progress: planProgress(p.tasks) });
    return p;
  }

  retry(planId, taskId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    const t = p.tasks.find((x) => x.id === taskId);
    if (!t) throw Error("Task not found");
    if (!["failed", "blocked", "cancelled"].includes(t.state)) throw Error("Task is " + t.state);
    t.state = "pending";
    t.error = null;
    t.result = null;
    for (const d of p.tasks) {
      if (d.state === "blocked" && d.dependencies.every((dep) => { const dd = p.tasks.find((x) => x.id === dep); return dd && dd.state === "succeeded"; })) d.state = "pending";
    }
    if (["done", "failed", "cancelled"].includes(p.status)) p.status = "paused";
    this.emit({ type: "task-retried", planId: p.id, taskId: t.id, progress: planProgress(p.tasks) });
    return p;
  }

  editTask(planId, taskId, patch) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    const t = p.tasks.find((x) => x.id === taskId);
    if (!t) throw Error("Task not found");
    if (p.status !== "draft" && p.status !== "confirmed") throw Error("Cannot edit plan in status " + p.status);
    if (!patch || typeof patch !== "object") throw Error("Invalid patch");
    if (patch.title !== undefined) {
      if (typeof patch.title !== "string" || !patch.title.trim()) throw Error("Title required");
      t.title = patch.title.trim();
    }
    if (patch.objective !== undefined) t.objective = String(patch.objective);
    if (patch.expectedResult !== undefined) t.expectedResult = String(patch.expectedResult);
    if (patch.agent !== undefined) {
      if (!TASK_AGENT_ROLES.includes(patch.agent)) throw Error("Unknown agent");
      t.agent = patch.agent;
    }
    if (patch.dependencies !== undefined) {
      if (!Array.isArray(patch.dependencies)) throw Error("Dependencies must be array");
      const previous = t.dependencies;
      t.dependencies = patch.dependencies.filter((d) => typeof d === "string");
      // Mission 08 (M08-A03): rewiring dependencies must keep the plan order
      // coherent (dependencies precede their task, no cycles); roll back on refusal.
      try { validateOrder(p.tasks); } catch (e) { t.dependencies = previous; throw e; }
    }
    if (patch.files !== undefined) t.files = patch.files;
    if (patch.tools !== undefined) t.tools = patch.tools;
    if (patch.risks !== undefined) t.risks = patch.risks;
    if (patch.validation !== undefined) t.validation = patch.validation;
    if (p.status === "confirmed") {
      p.status = "draft";
      this.emit({ type: "plan-unconfirmed", planId: p.id });
    }
    this.emit({ type: "task-edited", planId: p.id, taskId: t.id, progress: planProgress(p.tasks) });
    return p;
  }

  deleteTask(planId, taskId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    const t = p.tasks.find((x) => x.id === taskId);
    if (!t) throw Error("Task not found");
    const dependents = p.tasks.filter((x) => x.dependencies.includes(taskId));
    if (dependents.length) throw Error("Task is dependency of " + dependents.map((x) => x.id).join(", "));
    p.tasks = p.tasks.filter((x) => x.id !== taskId);
    this.emit({ type: "task-deleted", planId: p.id, taskId: t.id, progress: planProgress(p.tasks) });
    return p;
  }

  // Mission 08 (M08-A03): reordering preserves the task identity and data
  // (the same object is moved), validates the resulting order (dependencies
  // must precede their task, no cycles) and invalidates the confirmation —
  // a confirmed plan returns to draft, exactly like the CLI's assertEditable.
  reorder(planId, fromIndex, toIndex) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "draft" && p.status !== "confirmed") throw Error("Cannot reorder plan in status " + p.status);
    if (!Number.isSafeInteger(fromIndex) || !Number.isSafeInteger(toIndex)) throw Error("Invalid indices");
    if (fromIndex < 0 || fromIndex >= p.tasks.length || toIndex < 0 || toIndex >= p.tasks.length) throw Error("Index out of range");
    // Shallow COPY for the rollback: splice mutates the array in place, so a
    // plain reference would restore the already-mutated order.
    const snapshot = [...p.tasks];
    const [moved] = p.tasks.splice(fromIndex, 1);
    p.tasks.splice(toIndex, 0, moved);
    try {
      validateOrder(p.tasks);
    } catch (e) {
      p.tasks = snapshot; // an invalid move never mutates the plan
      throw e;
    }
    if (p.status === "confirmed") {
      p.status = "draft";
      this.emit({ type: "plan-unconfirmed", planId: p.id });
    }
    this.emit({ type: "task-reordered", planId: p.id, progress: planProgress(p.tasks) });
    return p;
  }

  regenerate(planId, newTasks) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "draft") throw Error("Cannot regenerate confirmed plan");
    if (!Array.isArray(newTasks) || !newTasks.length) throw Error("Invalid tasks");
    // Mission 08 (M08-A04): this legacy full replacement resets task state and
    // would silently discard results. It refuses plans with executed tasks;
    // the proposal flow (applyProposal) is the preservation-safe path.
    if (p.tasks.some(isExecuted)) throw Error("Plan has executed tasks — results would be lost; use the proposal flow (task:plan-apply-proposal)");
    const tasks = newTasks.map((t, i) => newTask(t.id || "t" + (i + 1), t.title, t.agent || "executor", t.dependencies || []));
    tasks.forEach((t, idx) => {
      const src = newTasks[idx];
      if (src.objective) t.objective = src.objective;
      if (src.expectedResult) t.expectedResult = src.expectedResult;
      if (src.microTasks) t.microTasks = src.microTasks;
      if (src.files) t.files = src.files;
      if (src.tools) t.tools = src.tools;
      if (src.risks) t.risks = src.risks;
      if (src.validation) t.validation = src.validation;
    });
    try { validateOrder(tasks); } catch (e) { throw Error(`Invalid task order: ${e.message}`); }
    p.tasks = tasks;
    this.emit({ type: "plan-regenerated", planId: p.id, progress: planProgress(p.tasks) });
    return p;
  }

  // Mission 08 (M08-A04): apply a validated provider proposal.
  // - scope "task": replaces the content of ONE unexecuted task (exactly one
  //   proposal required); executed tasks are refused, never modified.
  // - scope "range"/"full": replaces the content of unexecuted tasks in the
  //   scope, in order; executed tasks are preserved (reported); a proposal
  //   larger than the replaceable set is refused (nothing applied).
  // Identity (id), state, result and error are NEVER touched. Applying
  // invalidates the confirmation. The resulting order is validated (rollback
  // on refusal).
  applyProposal(planId, proposals, scope, taskId, fromIndex, toIndex) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "draft" && p.status !== "confirmed") throw Error("Cannot apply a proposal in status " + p.status);
    if (!SUGGEST_SCOPES.includes(scope)) throw Error("Invalid regeneration scope");
    if (!Array.isArray(proposals) || !proposals.length) throw Error("Invalid proposal");
    let targets;
    let preserved = 0;
    if (scope === "task") {
      const t = p.tasks.find((x) => x.id === taskId);
      if (!t) throw Error("Task not found");
      if (isExecuted(t)) throw Error(`Task ${t.id} already executed — its results are preserved; choose an unexecuted scope`);
      if (proposals.length !== 1) throw Error(`Provider returned ${proposals.length} proposals for a single-task scope — nothing applied`);
      targets = [t];
    } else if (scope === "range") {
      if (!Number.isSafeInteger(fromIndex) || !Number.isSafeInteger(toIndex) || fromIndex < 0 || toIndex < fromIndex || toIndex >= p.tasks.length) throw Error("Invalid range");
      const region = p.tasks.slice(fromIndex, toIndex + 1);
      preserved = region.filter(isExecuted).length;
      targets = region.filter((t) => !isExecuted(t));
      if (!targets.length) throw Error("Every task in the range already executed — results preserved");
    } else {
      preserved = p.tasks.filter(isExecuted).length;
      targets = p.tasks.filter((t) => !isExecuted(t));
      if (!targets.length) throw Error("Every task already executed — results preserved");
    }
    if (proposals.length > targets.length) throw Error(`Provider returned ${proposals.length} proposals for ${targets.length} replaceable tasks — nothing applied`);
    const backup = structuredClone(p.tasks);
    const replace = (task, proposal) => {
      task.title = proposal.title;
      task.agent = proposal.agent;
      if (proposal.objective !== undefined) task.objective = proposal.objective;
      if (proposal.expectedResult !== undefined) task.expectedResult = proposal.expectedResult;
      if (proposal.microTasks !== undefined) task.microTasks = proposal.microTasks;
      if (proposal.files !== undefined) task.files = proposal.files;
      if (proposal.tools !== undefined) task.tools = proposal.tools;
      if (proposal.risks !== undefined) task.risks = proposal.risks;
      if (proposal.validation !== undefined) task.validation = proposal.validation;
      if (proposal.dependencies !== undefined) task.dependencies = proposal.dependencies;
    };
    try {
      targets.slice(0, proposals.length).forEach((task, i) => replace(task, proposals[i]));
      validateOrder(p.tasks);
    } catch (e) {
      p.tasks = backup; // an invalid proposal never mutates the plan
      throw e;
    }
    if (p.status === "confirmed") {
      p.status = "draft";
      this.emit({ type: "plan-unconfirmed", planId: p.id });
    }
    const applied = proposals.length;
    const unchanged = targets.length - applied;
    this.emit({ type: "plan-regenerated", planId: p.id, progress: planProgress(p.tasks), preserved, applied, unchanged });
    return { plan: p, preserved, applied, unchanged };
  }

  // Execution bookkeeping used by the main-process runner.
  markTask(planId, taskId, state, extra = {}) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    const t = p.tasks.find((x) => x.id === taskId);
    if (!t) throw Error("Task not found");
    t.state = state;
    if (extra.error !== undefined) t.error = extra.error;
    if (extra.result !== undefined) t.result = extra.result;
    this.emit({ type: "task-updated", planId: p.id, taskId: t.id, state: t.state, error: t.error, result: t.result, progress: planProgress(p.tasks) });
    return p;
  }

  markTaskStarted(planId, taskId) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    const t = p.tasks.find((x) => x.id === taskId);
    if (!t) throw Error("Task not found");
    t.state = "running";
    this.emit({ type: "task-started", planId: p.id, taskId: t.id, progress: planProgress(p.tasks) });
    return p;
  }

  finish(planId, status, extra = {}) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    p.status = status;
    this.emit({ type: status === "failed" ? "plan-failed" : "plan-updated", planId: p.id, status: p.status, progress: planProgress(p.tasks), ...(extra.error ? { error: extra.error } : {}) });
    return p;
  }
}

// ---------------------------------------------------------------------------
// Mission 08 (M08-A05): bounded parallel runner with precise pause/cancel
// semantics. Moved out of main.cjs so the scheduling logic is unit-testable
// with an injected workspace mock. The four concepts, defined exactly:
//
// - PLAN PAUSE: no new task starts while the plan is paused. Already
//   in-flight operations are untouched.
// - COOPERATIVE PAUSE of an active task: the chat tool exposes no pause
//   point, so in-flight operations settle on their own and keep their
//   results (they are never silently marked paused).
// - NON-INTERRUPTIBLE OPERATION: an in-flight provider call. While any is
//   active, the UI must show the plan as "paused" together with the count
//   of still-active operations (TaskPanel/TaskMonitor indicators).
// - CANCEL OF AN ACTIVE OPERATION: cancel() marks pending/running tasks
//   cancelled and main.cjs aborts the in-flight provider calls through the
//   chatStream handles; results already obtained are preserved.
const MAX_PARALLEL_TASKS = 4;

function taskPrompt(plan, task) {
  return `Overall goal: ${plan.goal}\nYour task (${task.agent}): ${task.title}\n${task.objective ? "Objective: " + task.objective : ""}\n${task.expectedResult ? "Expected result: " + task.expectedResult : ""}\nAllowed tools: read,write,terminal\nComplete this task and answer with what you did.`;
}

async function runTask(plan, ws, task, registry, handles) {
  const tasksSnapshot = plan.tasks;
  const key = plan.id + ":" + task.id;
  try {
    let text;
    if (typeof ws.chatStream === "function") {
      // Streaming path: main.cjs keeps the handle so a plan cancellation can
      // abort this operation (M08-A05 "cancel of an active operation").
      text = "";
      const handle = ws.chatStream({ prompt: taskPrompt(plan, task), providerId: "synthetic", modelId: "default", endpoint: "" }, (ev) => { if (ev && ev.type === "text") text = ev.text; });
      if (handles) handles.set(key, handle);
      try { await handle.result; } finally { if (handles) handles.delete(key); }
    } else {
      const result = await ws.chat({ prompt: taskPrompt(plan, task), providerId: "synthetic", modelId: "default", endpoint: "" });
      text = result.text || "done";
    }
    if (tasksSnapshot !== plan.tasks) throw Error("Plan mutated");
    const live = plan.tasks.find((x) => x.id === task.id);
    if (!live || live.state !== "running") return; // cancelled meanwhile: the abort is expected
    registry.markTask(plan.id, task.id, "succeeded", { result: text || "done" });
  } catch (err) {
    if (handles) handles.delete(key);
    const live = plan.tasks.find((x) => x.id === task.id);
    if (!live || live.state !== "running") return;
    registry.markTask(plan.id, task.id, "failed", { error: String(err && err.message ? err.message : err) });
  }
}

async function runPlan(plan, ws, registry, handles) {
  const inFlight = new Map();
  try {
    while (true) {
      if (plan.status === "running") {
        for (const task of plan.tasks) {
          if (task.state === "blocked" && task.dependencies.every(id => plan.tasks.some(dep => dep.id === id && dep.state === "succeeded"))) registry.markTask(plan.id, task.id, "pending", { error: null });
        }
        for (const task of blockedTasks(plan.tasks)) registry.markTask(plan.id, task.id, "blocked");
        for (const task of readyTasks(plan.tasks)) {
          if (inFlight.size >= MAX_PARALLEL_TASKS) break;
          if (plan.status !== "running") break; // a pause/cancel landed mid-scheduling
          registry.markTaskStarted(plan.id, task.id);
          inFlight.set(task.id, runTask(plan, ws, task, registry, handles).finally(() => { inFlight.delete(task.id); }));
        }
      }
      if (inFlight.size === 0) break;
      await Promise.race([...inFlight.values()]);
    }
    if (plan.status === "running") {
      const settled = plan.tasks.every((t) => ["succeeded", "failed", "blocked", "cancelled"].includes(t.state));
      registry.finish(plan.id, settled ? "done" : "paused");
    }
  } catch (err) {
    registry.finish(plan.id, "failed", { error: String(err && err.message ? err.message : err) });
  }
}

module.exports = { TASK_AGENT_ROLES, PLAN_LEVELS, PLAN_STATUSES, newTask, blockedTasks, readyTasks, planProgress, validateOrder, GENERATION_MARKER, SUGGEST_SCOPES, buildSuggestPrompt, parseProposal, MAX_PARALLEL_TASKS, taskPrompt, runTask, runPlan, TaskPlanRegistry };