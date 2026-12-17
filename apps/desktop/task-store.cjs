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

function planProgress(tasks) {
  const total = tasks.length;
  const by = (s) => tasks.filter((t) => t.state === s).length;
  const succeeded = by("succeeded");
  return { total, succeeded, failed: by("failed"), running: by("running"), pending: by("pending"), blocked: blockedTasks(tasks).length + by("blocked"), percent: total ? Math.round((succeeded / total) * 100) : 0 };
}

const idOk = (v) => typeof v === "string" && /^[A-Za-z0-9_.-]{1,128}$/.test(v);
const titleOk = (v) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= 512;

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
      t.dependencies = patch.dependencies.filter((d) => typeof d === "string");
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

  reorder(planId, fromIndex, toIndex) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "draft") throw Error("Cannot reorder confirmed plan");
    if (!Number.isSafeInteger(fromIndex) || !Number.isSafeInteger(toIndex)) throw Error("Invalid indices");
    if (fromIndex < 0 || fromIndex >= p.tasks.length || toIndex < 0 || toIndex >= p.tasks.length) throw Error("Index out of range");
    const [moved] = p.tasks.splice(fromIndex, 1);
    p.tasks.splice(toIndex, 0, moved);
    this.emit({ type: "task-reordered", planId: p.id, progress: planProgress(p.tasks) });
    return p;
  }

  regenerate(planId, newTasks) {
    const p = this.plans.get(planId);
    if (!p) throw Error("Plan not found");
    if (p.status !== "draft") throw Error("Cannot regenerate confirmed plan");
    if (!Array.isArray(newTasks) || !newTasks.length) throw Error("Invalid tasks");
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
    p.tasks = tasks;
    this.emit({ type: "plan-regenerated", planId: p.id, progress: planProgress(p.tasks) });
    return p;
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

module.exports = { TASK_AGENT_ROLES, PLAN_LEVELS, PLAN_STATUSES, newTask, blockedTasks, readyTasks, planProgress, TaskPlanRegistry };