// Agent Manager store tests (Mission 07, M07-FIX-001/002, Lot 08/09/10/11/12).
// Covers identity validation, configuration, lifecycle, duplication invariants
// and persistence hydration.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const desktopDir = fileURLToPath(new URL("../", import.meta.url));
const { AgentRegistry, AGENT_CAPABILITIES } = await import(pathToFileURL(join(desktopDir, "agent-store.cjs")).href);

const PROFILES = {
  planner: ["task", "risk"],
  architect: ["system", "database", "api", "uiux"],
  executor: ["frontend", "backend", "database", "devops"],
  browser: ["navigation", "visual", "accessibility", "research"],
  tester: ["unit", "integration", "e2e", "performance"],
  debugger: ["error", "root-cause", "auto-fix", "regression"],
  reviewer: ["code", "security", "architecture", "compliance"],
  documentation: ["technical", "api", "release", "knowledge"],
};

function registry() {
  const events = [];
  const reg = new AgentRegistry({ profiles: PROFILES, emit: (e) => events.push(e), onChange: () => {} });
  return { reg, events };
}

const base = { id: "coding-agent", role: "executor", specialty: "backend", provider: "synthetic", model: "default" };

test("create validates identity, route and limits", () => {
  const { reg, events } = registry();
  const agent = reg.create(base);
  assert.equal(agent.state, "idle");
  assert.equal(agent.provider, "synthetic");
  assert.ok(events.some((e) => e.type === "agent-created"));
  assert.throws(() => reg.create(base), /already exists/);
  assert.throws(() => reg.create({ ...base, id: "bad id!" }), /Invalid agent id/);
  assert.throws(() => reg.create({ ...base, id: "x", role: "hacker" }), /Unknown agent role/);
  assert.throws(() => reg.create({ ...base, id: "x", specialty: "wizard" }), /Unknown agent specialty/);
  assert.throws(() => reg.create({ ...base, id: "x", provider: "" }), /Invalid provider/);
  assert.throws(() => reg.create({ ...base, id: "x", model: 42 }), /Invalid model/);
  assert.throws(() => reg.create({ ...base, id: "x", tools: "read" }), /Invalid tools/);
  assert.throws(() => reg.create({ ...base, id: "x", budget: -1 }), /Invalid budget/);
  assert.throws(() => reg.create({ ...base, id: "x", budget: 1.5 }), /Invalid budget/);
});

test("permissions are validated against the engine capability list", () => {
  const { reg } = registry();
  reg.create({ ...base, permissions: ["workspace.read", "network.request"] });
  assert.throws(() => reg.create({ ...base, id: "y", permissions: ["rm.-rf"] }), /capability denied/);
  assert.throws(() => reg.create({ ...base, id: "z", permissions: ["workspace.read", "workspace.read"] }), /capability denied/);
  assert.throws(() => reg.configure(base.id, { permissions: ["bogus.capability"] }), /capability denied/);
});

test("positive budget requires the spending capability", () => {
  const { reg } = registry();
  reg.create({ ...base, permissions: ["workspace.read"] });
  assert.throws(() => reg.configure(base.id, { budget: 100 }), /Spending capability required/);
  reg.configure(base.id, { permissions: ["workspace.read", "spending.incur"], budget: 100 });
  assert.equal(reg.get(base.id).budget, 100);
  // A patch that only sets the budget keeps the agent's existing permissions.
  reg.configure(base.id, { budget: 200 });
  assert.equal(reg.get(base.id).budget, 200);
});

test("enable/disable/delete lifecycle", () => {
  const { reg, events } = registry();
  reg.create(base);
  reg.disable(base.id);
  assert.equal(reg.get(base.id).state, "disabled");
  assert.ok(events.some((e) => e.type === "agent-disabled"));
  reg.enable(base.id);
  assert.equal(reg.get(base.id).state, "idle");
  reg.remove(base.id);
  assert.equal(reg.has(base.id), false);
  assert.ok(events.some((e) => e.type === "agent-deleted"));
  assert.throws(() => reg.enable(base.id), /not found/);
  assert.throws(() => reg.remove(base.id), /not found/);
});

test("duplicate copies configuration, never widens permissions, resets runtime", () => {
  const { reg, events } = registry();
  reg.create({ ...base, permissions: ["workspace.read", "spending.incur"], tools: ["read", "edit"], budget: 50, context: { k: "v" } });
  const dup = reg.duplicate(base.id, "coding-agent-copy");
  assert.equal(dup.id, "coding-agent-copy");
  assert.equal(dup.role, base.role);
  assert.equal(dup.specialty, base.specialty);
  assert.equal(dup.provider, base.provider);
  assert.equal(dup.model, base.model);
  assert.deepEqual(dup.tools, ["read", "edit"]);
  assert.deepEqual(dup.permissions, ["workspace.read", "spending.incur"]);
  assert.equal(dup.budget, 50);
  assert.deepEqual(dup.context, { k: "v" });
  assert.equal(dup.state, "idle");
  assert.deepEqual(dup.tasks, []);
  assert.deepEqual(dup.history, []);
  assert.ok(events.some((e) => e.type === "agent-created"));
  // The source is untouched.
  assert.equal(reg.get(base.id).state, "idle");
  assert.throws(() => reg.duplicate("ghost", "x"), /not found/);
});

test("duplicate allocates a unique id on collision", () => {
  const { reg } = registry();
  reg.create(base);
  const first = reg.duplicate(base.id, "copy");
  const second = reg.duplicate(base.id, "copy");
  const third = reg.duplicate(base.id, "copy");
  assert.equal(first.id, "copy");
  assert.equal(second.id, "copy-2");
  assert.equal(third.id, "copy-3");
  assert.equal(new Set([first.id, second.id, third.id]).size, 3);
});

test("duplicate of a disabled agent re-enables it", () => {
  const { reg } = registry();
  reg.create(base);
  reg.disable(base.id);
  const dup = reg.duplicate(base.id);
  assert.equal(dup.id, base.id + "-copy");
  assert.equal(dup.state, "idle");
});

test("import validates and may replace; export is serializable", () => {
  const { reg } = registry();
  reg.importAgent({ ...base, state: "disabled", createdAt: "2026-01-01T00:00:00.000Z" });
  assert.equal(reg.get(base.id).state, "disabled");
  assert.throws(() => reg.importAgent({ ...base, permissions: ["bogus"] }), /capability denied/);
  assert.throws(() => reg.importAgent({ id: "bad id" }), /Invalid agent id/);
  assert.throws(() => reg.importAgent(null), /Invalid agent definition/);
  const exported = reg.exportAgent(base.id);
  assert.equal(exported.id, base.id);
  assert.equal(typeof exported.agent.createdAt, "string");
  // structuredClone-safe: no functions anywhere in the export.
  assert.deepEqual(JSON.parse(JSON.stringify(exported)), exported);
  assert.throws(() => reg.exportAgent("ghost"), /not found/);
});

test("loadAll skips corrupted entries instead of failing", () => {
  const { reg } = registry();
  const snapshot = [
    { ...base },
    { ...base, id: "second-agent", role: "planner", specialty: "task" },
    { ...base, id: "broken", role: "hacker" },
    null,
    { ...base, id: "third", permissions: ["not-a-capability"] },
  ];
  const { loaded, skipped } = reg.loadAll(snapshot);
  assert.equal(loaded, 2);
  assert.equal(skipped, 3);
  assert.deepEqual(reg.list().map((a) => a.id).sort(), ["coding-agent", "second-agent"]);
  assert.deepEqual(reg.loadAll("not-an-array"), { loaded: 0, skipped: 0 });
});

test("snapshot and list are JSON-serializable (persistence contract)", () => {
  const { reg } = registry();
  reg.create({ ...base, context: { nested: { ok: true } } });
  reg.duplicate(base.id, "copy");
  const snapshot = reg.snapshot();
  assert.equal(snapshot.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
  const list = reg.list();
  assert.equal(list.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(list)), list);
});

test("onChange fires on every mutation (persistence hook)", () => {
  let changes = 0;
  const reg = new AgentRegistry({ profiles: PROFILES, emit: () => {}, onChange: () => { changes += 1; } });
  reg.create(base);
  reg.configure(base.id, { model: "m2" });
  reg.edit(base.id, { context: {} });
  reg.enable(base.id);
  reg.disable(base.id);
  reg.duplicate(base.id);
  reg.importAgent({ ...base, id: "imported" });
  reg.remove(base.id);
  assert.equal(changes, 8);
});

test("capabilities are frozen and complete", () => {
  assert.ok(AGENT_CAPABILITIES.includes("spending.incur"));
  assert.ok(AGENT_CAPABILITIES.includes("workspace.write"));
  assert.throws(() => AGENT_CAPABILITIES.push("x"), TypeError);
});