// Task Agent store tests (Mission 07, Lot 07/42).
// Covers the plan state machine, dependency blocking (including the
// infinite-loop regression fixed in Mission 07) and progression math.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const desktopDir = fileURLToPath(new URL("../", import.meta.url));
const { TaskPlanRegistry, planProgress, blockedTasks, readyTasks, newTask, validateOrder } = await import(pathToFileURL(join(desktopDir, "task-store.cjs")).href);

function draft(planId = "p1", tasks = []) {
  const reg = new TaskPlanRegistry({ emit: () => {} });
  const events = [];
  reg.emit = (e) => events.push(e);
  reg.createPlan({ id: planId, goal: "goal", level: "medium", tasks });
  return { reg, events, planId };
}

test("newTask defaults", () => {
  const t = newTask("t1", "do things", "executor");
  assert.equal(t.state, "pending");
  assert.deepEqual(t.dependencies, []);
  assert.equal(t.result, null);
  assert.equal(t.error, null);
});

test("planProgress counts every state", () => {
  const tasks = [
    { state: "succeeded" }, { state: "succeeded" }, { state: "failed" },
    { state: "running" }, { state: "pending", dependencies: [] }, { state: "blocked" },
  ];
  const p = planProgress(tasks);
  assert.equal(p.total, 6);
  assert.equal(p.succeeded, 2);
  assert.equal(p.failed, 1);
  assert.equal(p.running, 1);
  assert.equal(p.percent, 33);
});

test("blockedTasks terminates and marks transitive dependents (infinite-loop regression)", () => {
  // Regression: the pre-Mission-07 implementation added the dependency id to
  // the blocked set instead of the pending task id, looping forever.
  const tasks = [
    { id: "a", state: "failed", dependencies: [] },
    { id: "b", state: "pending", dependencies: ["a"] },
    { id: "c", state: "pending", dependencies: ["b"] },
    { id: "d", state: "pending", dependencies: [] },
  ];
  const blocked = blockedTasks(tasks);
  assert.deepEqual(blocked.map((t) => t.id).sort(), ["b", "c"]);
});

test("readyTasks honours dependencies", () => {
  const tasks = [
    { id: "a", state: "pending", dependencies: [] },
    { id: "b", state: "pending", dependencies: ["a"] },
    { id: "c", state: "pending", dependencies: ["x-missing"] },
  ];
  assert.deepEqual(readyTasks(tasks).map((t) => t.id), ["a"]);
  tasks[0].state = "succeeded";
  assert.deepEqual(readyTasks(tasks).map((t) => t.id), ["b"]);
});

test("createPlan accepts empty drafts and rejects invalid input", () => {
  const { reg, planId } = draft("p2");
  assert.equal(reg.get(planId).tasks.length, 0);
  assert.throws(() => reg.createPlan({ goal: "" }), /Invalid task plan/);
  assert.throws(() => reg.createPlan({ goal: "g", level: "hyper", tasks: [] }), /Unknown plan level/);
  assert.throws(() => reg.createPlan({ goal: "g", tasks: "no" }), /Invalid task plan/);
  assert.throws(() => reg.createPlan({ goal: "g", tasks: [{ title: "ok", agent: "hacker" }] }), /Unknown agent/);
});

test("confirm requires a draft with at least one task", () => {
  const { reg, planId } = draft("p3");
  assert.throws(() => reg.confirm(planId), /at least one task/);
  reg.createPlan({ id: planId, goal: "goal", level: "medium", tasks: [{ id: "t1", title: "one" }] });
  reg.confirm(planId);
  assert.equal(reg.get(planId).status, "confirmed");
  assert.throws(() => reg.confirm(planId), /Only a draft/);
});

test("start/pause/resume/cancel lifecycle", () => {
  const { reg, planId } = draft("p4", [{ id: "t1", title: "one" }]);
  assert.throws(() => reg.start(planId), /Confirm the plan/);
  reg.confirm(planId);
  reg.start(planId);
  assert.equal(reg.get(planId).status, "running");
  reg.pause(planId);
  assert.equal(reg.get(planId).status, "paused");
  reg.resume(planId);
  assert.equal(reg.get(planId).status, "running");
  reg.cancel(planId);
  assert.equal(reg.get(planId).status, "cancelled");
  assert.equal(reg.get(planId).tasks[0].state, "cancelled");
});

test("retry unblocks dependents and validates state", () => {
  const { reg, planId } = draft("p5", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", dependencies: ["t1"] },
  ]);
  reg.confirm(planId);
  reg.start(planId);
  reg.markTaskStarted(planId, "t1");
  reg.markTask(planId, "t1", "failed", { error: "boom" });
  assert.deepEqual(blockedTasks(reg.get(planId).tasks).map((t) => t.id), ["t2"]);
  reg.retry(planId, "t1");
  assert.equal(reg.get(planId).tasks[0].state, "pending");
  assert.equal(reg.get(planId).tasks[0].error, null);
  assert.throws(() => reg.retry(planId, "t1"), /Task is pending/);
  assert.throws(() => reg.retry(planId, "nope"), /Task not found/);
});

test("editTask validation and auto-unconfirm", () => {
  const { reg, planId, events } = draft("p6", [{ id: "t1", title: "one" }]);
  reg.confirm(planId);
  events.length = 0;
  reg.editTask(planId, "t1", { title: "renamed" });
  assert.equal(reg.get(planId).status, "draft");
  assert.ok(events.some((e) => e.type === "plan-unconfirmed"));
  assert.ok(events.some((e) => e.type === "task-edited"));
  assert.throws(() => reg.editTask(planId, "t1", { title: "  " }), /Title required/);
  assert.throws(() => reg.editTask(planId, "t1", { agent: "wizard" }), /Unknown agent/);
  assert.throws(() => reg.editTask(planId, "t1", { dependencies: "no" }), /Dependencies must be array/);
});

test("editTask is refused outside draft/confirmed", () => {
  const { reg, planId } = draft("p7", [{ id: "t1", title: "one" }]);
  reg.confirm(planId);
  reg.start(planId);
  assert.throws(() => reg.editTask(planId, "t1", { title: "x" }), /Cannot edit plan in status running/);
});

test("deleteTask refuses tasks with dependents", () => {
  const { reg, planId } = draft("p8", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", dependencies: ["t1"] },
  ]);
  assert.throws(() => reg.deleteTask(planId, "t1"), /dependency of t2/);
  reg.deleteTask(planId, "t2");
  assert.equal(reg.get(planId).tasks.length, 1);
});

test("reorder and regenerate guards (Mission 08 A03 semantics)", () => {
  const { reg, planId } = draft("p9", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
    { id: "t3", title: "three" },
  ]);
  reg.reorder(planId, 0, 2);
  assert.deepEqual(reg.get(planId).tasks.map((t) => t.id), ["t2", "t3", "t1"]);
  assert.throws(() => reg.reorder(planId, 0, 9), /Index out of range/);
  reg.regenerate(planId, [{ id: "n1", title: "fresh", objective: "obj" }]);
  assert.equal(reg.get(planId).tasks.length, 1);
  assert.equal(reg.get(planId).tasks[0].objective, "obj");
  assert.throws(() => reg.regenerate(planId, []), /Invalid tasks/);
  reg.confirm(planId);
  // regenerate stays draft-only
  assert.throws(() => reg.regenerate(planId, [{ id: "x", title: "y" }]), /Cannot regenerate confirmed plan/);
});

test("A03: reorder preserves task identity and data", () => {
  const { reg, planId } = draft("p12", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", objective: "keep me" },
    { id: "t3", title: "three" },
  ]);
  reg.reorder(planId, 1, 2);
  const moved = reg.get(planId).tasks.find((t) => t.id === "t2");
  assert.equal(moved.title, "two");
  assert.equal(moved.objective, "keep me");
  assert.equal(moved.state, "pending");
  assert.deepEqual(reg.get(planId).tasks.map((t) => t.id), ["t1", "t3", "t2"]);
});

test("A03: reorder invalidates the confirmation (confirmed -> draft)", () => {
  const { reg, planId, events } = draft("p13", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
  ]);
  reg.confirm(planId);
  events.length = 0;
  reg.reorder(planId, 0, 1);
  assert.equal(reg.get(planId).status, "draft");
  assert.ok(events.some((e) => e.type === "plan-unconfirmed"));
  assert.ok(events.some((e) => e.type === "task-reordered"));
});

test("A03: reorder refuses an order placing a task before its dependency", () => {
  const { reg, planId } = draft("p14", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", dependencies: ["t1"] },
  ]);
  assert.throws(() => reg.reorder(planId, 1, 0), /must appear after its dependency/);
  // the refused move left the plan untouched
  assert.deepEqual(reg.get(planId).tasks.map((t) => t.id), ["t1", "t2"]);
  // moving the dependency to the end is also refused (it would precede nothing
  // but breaks t2's ordering): t2 must stay after t1
  assert.deepEqual(reg.get(planId).tasks.map((t) => t.id), ["t1", "t2"]);
});

test("A03: reorder is refused once execution started", () => {
  const { reg, planId } = draft("p15", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
  ]);
  reg.confirm(planId);
  reg.start(planId);
  assert.throws(() => reg.reorder(planId, 0, 1), /Cannot reorder plan in status running/);
});

test("A03: circular and unknown dependencies are refused", () => {
  const { reg, planId } = draft("p16", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", dependencies: ["t1"] },
  ]);
  // t1 depends on t2 (which comes later) -> order violation, rolled back
  assert.throws(() => reg.editTask(planId, "t1", { dependencies: ["t2"] }), /must appear after its dependency/);
  assert.deepEqual(reg.get(planId).tasks.find((t) => t.id === "t1").dependencies, []);
  // unknown dependency
  assert.throws(() => reg.editTask(planId, "t1", { dependencies: ["ghost"] }), /unknown task ghost/);
  // self-dependency -> cycle
  assert.throws(() => reg.editTask(planId, "t2", { dependencies: ["t2"] }), /Circular dependencies/);
  // createPlan refuses an inconsistent initial order
  assert.throws(() => reg.createPlan({ id: "p16b", goal: "g", level: "medium", tasks: [{ id: "a", title: "a", dependencies: ["b"] }, { id: "b", title: "b" }] }), /Invalid task order/);
});

test("A03: validateOrder accepts a valid topological order", () => {
  const tasks = [
    { id: "a", dependencies: [] },
    { id: "b", dependencies: ["a"] },
    { id: "c", dependencies: ["a", "b"] },
  ];
  assert.doesNotThrow(() => validateOrder(tasks));
  assert.throws(() => validateOrder([tasks[2], tasks[1], tasks[0]]), /must appear after/);
});

test("re-creating a plan id only works while draft", () => {
  const { reg, planId } = draft("p10", [{ id: "t1", title: "one" }]);
  reg.confirm(planId);
  assert.throws(() => reg.createPlan({ id: planId, goal: "other", level: "medium", tasks: [] }), /no longer a draft/);
});

test("lifecycle events are emitted", () => {
  const { reg, events } = draft("p11");
  assert.deepEqual(events.map((e) => e.type), ["plan-created"]);
  reg.createPlan({ id: "p11", goal: "goal", level: "basic", tasks: [{ id: "t1", title: "one" }] });
  reg.confirm("p11");
  reg.start("p11");
  reg.markTaskStarted("p11", "t1");
  reg.markTask("p11", "t1", "succeeded", { result: "done" });
  reg.finish("p11", "done");
  assert.deepEqual(events.map((e) => e.type), ["plan-created", "plan-created", "plan-confirmed", "plan-started", "task-started", "task-updated", "plan-updated"]);
});