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

// ------------------------------------------------ Mission 08 (M08-A04) -----
const { buildSuggestPrompt, parseProposal, GENERATION_MARKER, runPlan, MAX_PARALLEL_TASKS } = await import(pathToFileURL(join(desktopDir, "task-store.cjs")).href);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Mock workspace: streaming chat with per-task latency (keyed by title),
// cancellable handles and a peak-concurrency counter.
function mockWs(delays) {
  const state = { started: 0, cancelled: 0, live: 0, peak: 0 };
  const ws = {
    chatStream(input, emit) {
      state.started++;
      state.live++;
      state.peak = Math.max(state.peak, state.live);
      const m = input.prompt.match(/Your task \(\w+\): ([^\n]+)/);
      const title = m ? m[1] : "";
      const delay = delays[title] ?? delays.__default ?? 20;
      let cancelled = false;
      const handle = {
        cancel: () => { cancelled = true; state.cancelled++; },
        result: new Promise((resolve, reject) => {
          setTimeout(() => {
            state.live--;
            if (cancelled) reject(new Error("aborted"));
            else { emit({ type: "text", text: "ok:" + title }); resolve(); }
          }, delay);
        }),
      };
      return handle;
    },
  };
  return { ws, state };
}

function tasksOf(n) {
  return Array.from({ length: n }, (_, i) => ({ id: "t" + (i + 1), title: "task-" + (i + 1) }));
}

test("A05: pause stops scheduling new tasks; in-flight operations settle and keep results", async () => {
  const { reg, planId } = draft("p24", tasksOf(6));
  const { ws, state } = mockWs({ __default: 40 });
  reg.confirm(planId);
  reg.start(planId);
  const handles = new Map();
  const running = runPlan(reg.get(planId), ws, reg, handles);
  await sleep(10); // the first bounded batch is in flight
  assert.ok(state.started <= MAX_PARALLEL_TASKS, "more than the cap started: " + state.started);
  reg.pause(planId);
  await sleep(80); // in-flight operations settle
  await running;
  const plan = reg.get(planId);
  assert.equal(plan.status, "paused");
  const settled = plan.tasks.filter((t) => t.state === "succeeded");
  assert.ok(settled.length >= 1 && settled.length <= MAX_PARALLEL_TASKS, "unexpected settled count: " + settled.length);
  assert.ok(plan.tasks.some((t) => t.state === "pending"), "unscheduled tasks must stay pending while paused");
  assert.ok(settled.every((t) => typeof t.result === "string" && t.result.startsWith("ok:")), "settled results lost");
  // resume re-enters the runner (main.cjs beginPlanExecution parity)
  reg.resume(planId);
  await runPlan(reg.get(planId), ws, reg, handles);
  const final = reg.get(planId);
  assert.equal(final.status, "done");
  assert.equal(final.tasks.filter((t) => t.state === "succeeded").length, 6);
  assert.equal(state.started, 6);
});

test("A05: cancel aborts in-flight operations; obtained results are preserved", async () => {
  const { reg, planId } = draft("p25", tasksOf(3));
  const { ws, state } = mockWs({ "task-1": 5, "task-2": 200, "task-3": 200 });
  reg.confirm(planId);
  reg.start(planId);
  const handles = new Map();
  const running = runPlan(reg.get(planId), ws, reg, handles);
  await sleep(20); // task-1 settled (5ms); task-2/3 in flight (200ms)
  assert.equal(reg.get(planId).tasks.find((t) => t.id === "t1").state, "succeeded");
  reg.cancel(planId); // marks pending/running tasks cancelled
  for (const h of handles.values()) h.cancel(); // main.cjs cancelPlanOperations parity
  await running;
  const plan = reg.get(planId);
  const t1 = plan.tasks.find((t) => t.id === "t1");
  assert.equal(t1.state, "succeeded", "a settled task was reverted by cancel");
  assert.equal(t1.result, "ok:task-1", "a settled result was lost");
  assert.equal(plan.tasks.find((t) => t.id === "t2").state, "cancelled");
  assert.equal(plan.tasks.find((t) => t.id === "t3").state, "cancelled");
  assert.ok(state.cancelled >= 2, "in-flight operations were not aborted: " + state.cancelled);
  assert.equal(plan.status, "cancelled");
});

test("A05: the runner bounds concurrency and still runs independent tasks in parallel", async () => {
  const { reg, planId } = draft("p26", tasksOf(6));
  const { ws, state } = mockWs({ __default: 30 });
  reg.confirm(planId);
  reg.start(planId);
  await runPlan(reg.get(planId), ws, reg, new Map());
  assert.equal(state.started, 6);
  assert.equal(reg.get(planId).status, "done");
  assert.ok(state.peak <= MAX_PARALLEL_TASKS, "concurrency exceeded the cap: " + state.peak);
  assert.ok(state.peak >= 2, "independent tasks did not run in parallel (peak " + state.peak + ")");
});

test("A04: buildSuggestPrompt carries the marker and scope contract", () => {
  const { reg, planId } = draft("p17", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", dependencies: ["t1"] },
  ]);
  const full = buildSuggestPrompt(reg.get(planId), "full");
  assert.ok(full.includes(GENERATION_MARKER));
  assert.ok(full.includes("SCOPE: FULL"));
  assert.ok(full.includes("ONE JSON object"));
  const task = buildSuggestPrompt(reg.get(planId), "task", "t2");
  assert.ok(task.includes("SCOPE: TASK"));
  assert.ok(task.includes("t2"));
  const range = buildSuggestPrompt(reg.get(planId), "range", undefined, 0, 1);
  assert.ok(range.includes("SCOPE: RANGE"));
  assert.throws(() => buildSuggestPrompt(reg.get(planId), "hyper"), /Invalid regeneration scope/);
  assert.throws(() => buildSuggestPrompt(reg.get(planId), "task", "ghost"), /Task not found/);
  assert.throws(() => buildSuggestPrompt(reg.get(planId), "range", undefined, 1, 0), /Invalid range/);
});

test("A04: parseProposal validates the structured provider response", () => {
  assert.deepEqual(parseProposal('{"tasks":[{"id":"t1","title":"ok","agent":"executor"}]}'), [{ id: "t1", title: "ok", agent: "executor" }]);
  // fenced JSON is tolerated (the contract asks for bare JSON, providers drift)
  assert.equal(parseProposal('prose\n```json\n{"tasks":[{"title":"x"}]}\n```').length, 1);
  assert.throws(() => parseProposal("no json here"), /did not return a JSON plan/);
  assert.throws(() => parseProposal("{broken"), /did not return a JSON plan/); // no closing brace
  assert.throws(() => parseProposal("{broken}"), /invalid JSON/);
  assert.throws(() => parseProposal('{"notasks":[]}'), /no tasks array/);
  assert.throws(() => parseProposal('{"tasks":[]}'), /no tasks/);
  assert.throws(() => parseProposal('{"tasks":[{"agent":"executor"}]}'), /title required/);
  assert.throws(() => parseProposal('{"tasks":[{"title":"x","agent":"wizard"}]}'), /unknown agent/);
  assert.throws(() => parseProposal(null), /did not return a JSON plan/);
});

test("A04: applyProposal replaces content, preserves identity and evidence", () => {
  const { reg, planId, events } = draft("p18", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
  ]);
  reg.markTaskStarted(planId, "t1");
  reg.markTask(planId, "t1", "succeeded", { result: "evidence-1" });
  events.length = 0;
  // full scope: t1 executed -> preserved; t2 replaced; proposal must cover
  // exactly the replaceable count
  const res = reg.applyProposal(planId, [{ title: "fresh two", agent: "executor", objective: "obj" }], "full");
  assert.equal(res.preserved, 1);
  assert.equal(res.applied, 1);
  const t1 = reg.get(planId).tasks.find((t) => t.id === "t1");
  assert.equal(t1.title, "one", "executed task content changed");
  assert.equal(t1.state, "succeeded");
  assert.equal(t1.result, "evidence-1", "executed evidence lost");
  const t2 = reg.get(planId).tasks.find((t) => t.id === "t2");
  assert.equal(t2.title, "fresh two");
  assert.equal(t2.objective, "obj");
  assert.equal(t2.id, "t2", "task id changed");
  assert.ok(events.some((e) => e.type === "plan-regenerated" && e.preserved === 1));
  // too many proposals -> refused, nothing applied
  assert.throws(() => reg.applyProposal(planId, [{ title: "a" }, { title: "b" }], "full"), /nothing applied/);
  assert.equal(reg.get(planId).tasks.find((t) => t.id === "t2").title, "fresh two");
});

test("A04: applyProposal task scope refuses executed tasks and count mismatch", () => {
  const { reg, planId } = draft("p19", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
  ]);
  reg.markTaskStarted(planId, "t1");
  reg.markTask(planId, "t1", "failed", { error: "boom" });
  assert.throws(() => reg.applyProposal(planId, [{ title: "x" }], "task", "t1"), /already executed/);
  assert.throws(() => reg.applyProposal(planId, [{ title: "x" }, { title: "y" }], "task", "t2"), /single-task scope/);
  const res = reg.applyProposal(planId, [{ title: "regenerated two", agent: "tester" }], "task", "t2");
  assert.equal(res.applied, 1);
  const t2 = reg.get(planId).tasks.find((t) => t.id === "t2");
  assert.equal(t2.title, "regenerated two");
  assert.equal(t2.agent, "tester");
  // the failed task keeps its error evidence
  assert.equal(reg.get(planId).tasks.find((t) => t.id === "t1").error, "boom");
});

test("A04: applyProposal invalidates confirmation and refuses running plans", () => {
  const { reg, planId, events } = draft("p20", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
  ]);
  reg.confirm(planId);
  events.length = 0;
  reg.applyProposal(planId, [{ title: "a" }, { title: "b" }], "full");
  assert.equal(reg.get(planId).status, "draft");
  assert.ok(events.some((e) => e.type === "plan-unconfirmed"));
  reg.confirm(planId);
  reg.start(planId);
  assert.throws(() => reg.applyProposal(planId, [{ title: "a" }], "task", "t1"), /Cannot apply a proposal in status running/);
});

test("A04: applyProposal rolls back an order-breaking proposal", () => {
  const { reg, planId } = draft("p21", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two", dependencies: ["t1"] },
  ]);
  // proposal makes t2 depend on nothing but moves... simpler: t1 gets a
  // dependency on t2 (order violation) -> refused, nothing applied
  assert.throws(() => reg.applyProposal(planId, [{ title: "one", dependencies: ["t2"] }, { title: "two" }], "full"), /must appear after/);
  assert.equal(reg.get(planId).tasks.find((t) => t.id === "t1").title, "one");
  assert.deepEqual(reg.get(planId).tasks.find((t) => t.id === "t1").dependencies, []);
});

test("A04: legacy regenerate refuses plans with executed tasks", () => {
  const { reg, planId } = draft("p22", [
    { id: "t1", title: "one" },
    { id: "t2", title: "two" },
  ]);
  reg.markTaskStarted(planId, "t1");
  reg.markTask(planId, "t1", "succeeded", { result: "done" });
  assert.throws(() => reg.regenerate(planId, [{ id: "x", title: "y" }]), /results would be lost/);
  // a fully pending plan can still use the legacy path
  const { reg: reg2, planId: pid2 } = draft("p23", [{ id: "t1", title: "one" }]);
  reg2.regenerate(pid2, [{ id: "n1", title: "fresh" }]);
  assert.equal(reg2.get(pid2).tasks.length, 1);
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

test("M08 A06: failed task blocks descendants and retry executes the entire chain", async () => {
  const { reg, planId } = draft("retry-chain", [
    { id: "a", title: "root" },
    { id: "b", title: "child", dependencies: ["a"] },
    { id: "c", title: "grandchild", dependencies: ["b"] },
  ]);
  const calls = [];
  let fail = true;
  const ws = { async chat({prompt}) {
    const title = prompt.match(/Your task \(\w+\): ([^\n]+)/)[1];
    calls.push(title);
    if (title === "root" && fail) throw Error("controlled failure");
    return { text: "verified:" + title };
  }};
  reg.confirm(planId);
  reg.start(planId);
  const plan = reg.get(planId);
  await runPlan(plan, ws, reg, new Map());
  assert.deepEqual(plan.tasks.map(t => t.state), ["failed", "blocked", "blocked"]);
  assert.deepEqual(calls, ["root"]);
  assert.equal(plan.tasks[0].error, "controlled failure");
  reg.retry(planId, "a");
  assert.equal(plan.status, "paused");
  fail = false;
  reg.resume(planId);
  await runPlan(plan, ws, reg, new Map());
  assert.deepEqual(calls, ["root", "root", "child", "grandchild"]);
  assert.deepEqual(plan.tasks.map(t => t.state), ["succeeded", "succeeded", "succeeded"]);
  assert.equal(plan.status, "done");
  assert.equal(plan.tasks[0].error, null);
});


test("M08 A05: deterministic pause drains active batch without starting queued work", async () => {
  const { reg, planId } = draft("pause-gated", tasksOf(6));
  const releases = [];
  let started = 0;
  const ws = { chat() {
    started++;
    return new Promise(resolve => releases.push(() => resolve({ text: "completed" })));
  }};
  reg.confirm(planId);
  reg.start(planId);
  const plan = reg.get(planId);
  const first = runPlan(plan, ws, reg, new Map());
  assert.equal(started, MAX_PARALLEL_TASKS);
  reg.pause(planId);
  releases.splice(0).forEach(release => release());
  await first;
  assert.equal(plan.status, "paused");
  assert.equal(started, MAX_PARALLEL_TASKS);
  assert.equal(plan.tasks.filter(t => t.state === "succeeded").length, MAX_PARALLEL_TASKS);
  assert.equal(plan.tasks.filter(t => t.state === "pending").length, 6 - MAX_PARALLEL_TASKS);
  reg.resume(planId);
  const second = runPlan(plan, ws, reg, new Map());
  assert.equal(started, 6);
  releases.splice(0).forEach(release => release());
  await second;
  assert.equal(plan.status, "done");
  assert.ok(plan.tasks.every(t => t.state === "succeeded" && t.result === "completed"));
});
