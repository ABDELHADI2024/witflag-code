// IPC contract matrix (Mission 07, M07-FIX-003).
// Verifies the full chain renderer -> preload -> main process:
//   every renderer call has a preload method,
//   every preload channel has a main-process handler,
//   the TypeScript contract matches the preload surface exactly,
//   no raw ipcRenderer leaks into the renderer,
//   the agent capability list stays in parity with the engine policy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const desktopDir = fileURLToPath(new URL("../", import.meta.url));
const rootDir = fileURLToPath(new URL("../../../", import.meta.url));
const preloadSrc = readFileSync(join(desktopDir, "preload.cjs"), "utf8");
const mainSrc = readFileSync(join(desktopDir, "main.cjs"), "utf8");
const contractSrc = readFileSync(join(desktopDir, "src/types/witflag.ts"), "utf8");
const { AGENT_CAPABILITIES } = await import(pathToFileURL(join(desktopDir, "agent-store.cjs")).href);

// --- parsers -----------------------------------------------------------------
function preloadMethods() {
  const start = preloadSrc.indexOf('exposeInMainWorld("witflag",Object.freeze({');
  assert.ok(start >= 0, "exposeInMainWorld block not found");
  const body = preloadSrc.slice(start);
  const names = new Set();
  for (const line of body.split("\n")) {
    const m = line.match(/^\s{2}([A-Za-z]\w*)\s*[:(]/);
    if (m) names.add(m[1]);
    if (/^\}\)\);/.test(line)) break;
  }
  return names;
}
function preloadInvokeChannels() {
  return [...preloadSrc.matchAll(/ipcRenderer\.invoke\("([^"]+)"/g)].map((m) => m[1]);
}
function preloadSendChannels() {
  return [...preloadSrc.matchAll(/ipcRenderer\.send\("([^"]+)"/g)].map((m) => m[1]);
}
function preloadEventChannels() {
  return [...preloadSrc.matchAll(/onEvent\("([^"]+)"/g)].map((m) => m[1]);
}
function mainHandleChannels() {
  return new Set([...mainSrc.matchAll(/ipcMain\.handle\("([^"]+)"/g)].map((m) => m[1]));
}
function mainOnChannels() {
  return new Set([...mainSrc.matchAll(/ipcMain\.on\("([^"]+)"/g)].map((m) => m[1]));
}
function contractMethods() {
  const start = contractSrc.indexOf("export interface WitflagApi {");
  assert.ok(start >= 0, "WitflagApi interface not found");
  const body = contractSrc.slice(start);
  const end = body.indexOf("\n}");
  const names = new Set();
  for (const m of body.slice(0, end).matchAll(/^\s{2}([A-Za-z]\w*)\(/gm)) names.add(m[1]);
  return names;
}
function rendererUsage() {
  const used = new Map();
  const srcDir = join(desktopDir, "src");
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) {
        const src = readFileSync(full, "utf8");
        for (const m of src.matchAll(/window\.witflag\.([A-Za-z]\w*)/g)) {
          if (!used.has(m[1])) used.set(m[1], full.slice(rootDir.length));
        }
      }
    }
  };
  walk(srcDir);
  return used;
}

// --- tests -------------------------------------------------------------------
test("preload.cjs, main.cjs and stores are syntactically valid", () => {
  for (const file of ["preload.cjs", "main.cjs", "task-store.cjs", "agent-store.cjs"]) {
    const result = spawnSync(process.execPath, ["--check", join(desktopDir, file)], { encoding: "utf8" });
    assert.equal(result.status, 0, `${file} failed node --check: ${result.stderr}`);
  }
});

test("every preload channel has a main-process handler", () => {
  const handles = mainHandleChannels();
  const ons = mainOnChannels();
  for (const channel of preloadInvokeChannels()) {
    assert.ok(handles.has(channel), `invoke channel "${channel}" has no ipcMain.handle`);
  }
  for (const channel of preloadSendChannels()) {
    assert.ok(ons.has(channel), `send channel "${channel}" has no ipcMain.on`);
  }
});

test("every preload event channel is pushed by the main process", () => {
  const pushed = new Set([...mainSrc.matchAll(/sender\.send\("([^"]+)"/g)].map((m) => m[1]));
  for (const channel of preloadEventChannels()) {
    assert.ok(pushed.has(channel), `event channel "${channel}" is never sent by main`);
  }
});

test("all Mission 07 required methods are exposed by preload", () => {
  const exposed = preloadMethods();
  const required = [
    "taskPlanCreate", "taskPlanLoad", "taskPlanLoadLatest", "taskPlanConfirm", "taskPlanStart",
    "taskPlanPause", "taskPlanResume", "taskPlanCancel", "taskPlanRetry", "taskPlanEdit",
    "taskPlanDelete", "taskPlanReorder", "taskPlanRegenerate", "taskPlanSave", "onTaskEvent", "taskPlansSubscribe",
    "agentCreate", "agentEdit", "agentDuplicate", "agentConfigure", "agentEnable", "agentDisable",
    "agentDelete", "agentImport", "agentExport", "agentList", "agentMessage", "onAgentEvent", "agentSubscribe",
  ];
  for (const method of required) {
    assert.ok(exposed.has(method), `preload is missing ${method}`);
  }
});

test("TypeScript contract matches the preload surface exactly", () => {
  const exposed = preloadMethods();
  const contract = contractMethods();
  const missingInContract = [...exposed].filter((m) => !contract.has(m));
  const missingInPreload = [...contract].filter((m) => !exposed.has(m));
  assert.deepEqual(missingInContract, [], "preload methods without a contract type");
  assert.deepEqual(missingInPreload, [], "contract methods without a preload implementation");
});

test("every renderer window.witflag call exists in preload", () => {
  const exposed = preloadMethods();
  const used = rendererUsage();
  const missing = [...used.entries()].filter(([m]) => !exposed.has(m));
  assert.deepEqual(missing, [], "renderer calls a method preload does not expose");
});

test("preload does not leak the raw ipcRenderer object", () => {
  assert.ok(!/exposeInMainWorld\("witflag",\s*ipcRenderer/.test(preloadSrc), "raw ipcRenderer exposed");
  // Every ipcRenderer reference must be a safe method call.
  for (const m of preloadSrc.matchAll(/ipcRenderer(?!\w)(\.\w+)?/g)) {
    const tail = m[1] ?? "";
    assert.ok([".invoke", ".send", ".on", ".removeListener", ""].includes(tail), `unsafe ipcRenderer usage: ${m[0]}${tail}`);
  }
});

test("main-process handlers not exposed to the renderer are the documented dead set", () => {
  const exposed = preloadMethods();
  const exposedChannels = new Set([
    ...preloadInvokeChannels(),
    ...preloadSendChannels(),
  ]);
  const dead = [...mainHandleChannels()].filter((c) => !exposedChannels.has(c));
  // update:* are driven by the auto-updater lifecycle, browser:tabs and
  // browser:activeTab are reserved for the browser containment work. Any new
  // unexposed handler must be reviewed, hence the explicit expectation.
  assert.deepEqual(dead.sort(), ["browser:activeTab", "browser:tabs", "update:dismiss", "update:install"]);
  assert.ok(exposed.size > 0);
});

test("agent capabilities stay in parity with the engine policy", () => {
  const policySrc = readFileSync(join(rootDir, "packages/policy/src/index.ts"), "utf8");
  const union = policySrc.slice(policySrc.indexOf("export type Capability ="), policySrc.indexOf("export interface Policy"));
  const engine = [...union.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...AGENT_CAPABILITIES].sort(), engine.sort(), "agent-store capabilities diverge from packages/policy");
});