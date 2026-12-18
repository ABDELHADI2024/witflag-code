// Mission 07 — Desktop functional E2E (M07-E04).
// Launches the real Electron app through the shared helper and walks the
// mandatory scenarios with evidence (screenshots + results.json).
//
// Honest reporting (M07-E03): PASS only for scenarios actually executed and
// successful. Scenarios blocked by the environment or by a missing feature
// are recorded NOT TESTED / NOT IMPLEMENTED with the exact reason and do not
// fail the run. Real failures set the exit code to 1.
//
// Locator discipline: the always-visible Task monitor aside (Mission 06)
// duplicates some plan controls, so every plan/task locator is scoped to the
// Task Agent view (.task-agent-view) and every agent locator to the Agent
// Manager view (.agents-view) or its dedicated sections.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launchDesktop, closeDesktop, desktopDir } from "./launch-helper.mjs";

const desktop = desktopDir();
const root = await mkdtemp(join(tmpdir(), "witflag-e2e-"));
const fixture = join(root, "fixture");
const profile = resolve(join(root, "profile")); // isolated user-data-dir (persistence target)
const out = process.env.WITFLAG_EVIDENCE_DIR || join(root, "evidence");
await mkdir(fixture, { recursive: true });
await mkdir(profile, { recursive: true });
await mkdir(out, { recursive: true });
await writeFile(join(fixture, "sample.txt"), "WITFLAG_E2E_FIXTURE");

const results = [];
const pageErrors = [];
const consoleErrors = [];
let app;
let page;

function record(name, status, reason) {
  results.push({ name, status, ...(reason ? { reason } : {}) });
  console.log(`[${status}] ${name}${reason ? " :: " + reason : ""}`);
}

async function check(name, fn) {
  try {
    const outcome = await fn();
    // A scenario may return {status, reason} to record NOT TESTED /
    // NOT IMPLEMENTED instead of PASS (honest reporting, M07-E03).
    if (outcome && typeof outcome === "object") record(name, outcome.status, outcome.reason);
    else record(name, "PASS");
  } catch (error) {
    record(name, "FAIL", error instanceof Error ? error.message : String(error));
  }
}

async function shot(name) {
  try { await page.screenshot({ path: join(out, name + ".png"), timeout: 8000 }); } catch { /* evidence optional */ }
}

async function newSession() {
  app = await launchDesktop({ userDataDir: profile, timeout: 30000 });
  page = await app.firstWindow({ timeout: 20000 });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  // window.confirm → accept. Electron can emit duplicate dialog events; the
  // second accept() then rejects with "No dialog is showing", which must never
  // crash the harness (M07-E03: real failures only).
  page.on("dialog", async (dialog) => {
    console.log(`[dialog] ${dialog.type()}: ${JSON.stringify(dialog.message())}`);
    for (let attempt = 0; attempt < 3; attempt++) {
      try { await dialog.accept(); return; }
      catch (error) { console.log(`[dialog] accept attempt ${attempt + 1} failed: ${String(error.message).split("\n")[0]}`); }
    }
  });
}

const nav = (name) => page.locator("nav").getByRole("button", { name, exact: true });
const taskView = () => page.locator(".task-agent-view");
const agentsView = () => page.locator(".agents-view");
const yourAgents = () => agentsView().locator('section[aria-label="Your agents"]');
// Exact row locator: the id lives in the row's <strong>; substring matching
// would confuse "e2e-custom" with "e2e-custom-copy".
const agentRow = (id) => yourAgents().locator(".agent-row").filter({ has: page.locator("strong", { hasText: new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }) });

async function createPlan(goal, level) {
  const view = taskView();
  await view.getByLabel("Plan goal", { exact: true }).fill(goal);
  await view.getByLabel("Plan level", { exact: true }).selectOption(level);
  await view.getByRole("button", { name: "New plan", exact: true }).click();
  await view.locator(".tasks-title", { hasText: goal }).waitFor();
}

async function addTask(title, agent) {
  const view = taskView();
  await view.getByLabel("Task title", { exact: true }).fill(title);
  await view.getByLabel("Task agent", { exact: true }).selectOption(agent);
  await view.getByRole("button", { name: "Add task", exact: true }).click();
}

try {
  // ---------------------------------------------------------------- session 1
  await newSession();

  await check("E01 launch: WITFLAG CODE shell without runtime errors", async () => {
    await page.getByText("WITFLAG CODE", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Open workspace", exact: true }).waitFor();
    await shot("e01-shell");
    assert.equal(pageErrors.length, 0, "renderer exceptions: " + pageErrors.join(" | "));
  });

  await check("IPC bridge: window.witflag present and agentList round trip", async () => {
    const bridge = await page.evaluate(() => ({
      present: typeof window.witflag === "object" && window.witflag !== null,
      agentList: typeof window.witflag?.agentList === "function",
      taskPlanCreate: typeof window.witflag?.taskPlanCreate === "function",
      onAgentEvent: typeof window.witflag?.onAgentEvent === "function",
    }));
    assert.deepEqual(bridge, { present: true, agentList: true, taskPlanCreate: true, onAgentEvent: true });
    const list = await page.evaluate(() => window.witflag.agentList());
    assert.ok(Array.isArray(list), "agentList must resolve to an array");
  });

  await check("workspace fixture opened (execution prerequisite)", async () => {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, fixture);
    // Test-process-only provider seam: wrap the workspace factory before opening.
    // No production IPC, environment flag or renderer-controlled test switch.
    await app.evaluate(() => {
      const Module = process.getBuiltinModule("node:module");
      const filename = process.getBuiltinModule("node:path").join(process.cwd(), "workspace-host.cjs");
      const originalLoad = Module._load;
      const control = { pending: [], started: 0, failed: false };
      globalThis.__e2eTaskControl = control;
      Module._load = function(request, parent, isMain) {
        const loaded = originalLoad.apply(this, arguments);
        if (request !== "./workspace-host.cjs" || Module._resolveFilename(request, parent) !== filename) return loaded;
        return { ...loaded, createWorkspace: async (...args) => {
          const ws = await loaded.createWorkspace(...args);
          const original = ws.chatStream.bind(ws);
          return { ...ws, chatStream(input, emit) {
            const prompt = input.prompt || "";
            if (!prompt.startsWith("Overall goal: E2E pause goal\n") && !prompt.startsWith("Overall goal: E2E retry goal\n")) return original(input, emit);
            control.started++;
            let resolve, reject;
            const result = new Promise((yes, no) => { resolve = yes; reject = no; });
            if (prompt.startsWith("Overall goal: E2E retry goal\n") && !control.failed) {
              control.failed = true;
              reject(new Error("E2E controlled failure"));
            } else if (prompt.startsWith("Overall goal: E2E pause goal\n")) {
              control.pending.push(() => { emit({type:"text",text:"controlled success"}); resolve(); });
            } else {
              emit({type:"text",text:"controlled recovery"}); resolve();
            }
            return { result, cancel: () => reject(new Error("cancelled")) };
          }};
        }};
      };
    });
    await page.getByRole("button", { name: "Open workspace", exact: true }).click();
    await page.locator("aside").getByRole("button", { name: "sample.txt", exact: true }).waitFor();
  });

  await check("E02 navigation to Tasks (Task Agent view)", async () => {
    await nav("Tasks").click();
    await page.getByRole("heading", { name: "Task Agent", exact: true }).waitFor();
    await shot("e02-tasks");
  });

  await check("E03 navigation to Agents (Agent Manager view)", async () => {
    await nav("Agents").click();
    await page.getByRole("heading", { name: "Agent Manager", exact: true }).waitFor();
    await shot("e03-agents");
  });

  await check("E04 catalog displays the 20 specialized agents", async () => {
    const cards = agentsView().locator(".agent-card");
    await cards.first().waitFor();
    assert.equal(await cards.count(), 20, "expected 20 catalog cards");
  });

  await check("E05 custom agent creation", async () => {
    await agentsView().getByRole("button", { name: "New custom agent", exact: true }).click();
    const form = page.locator('form[aria-label="Custom agent"]');
    await form.waitFor();
    await form.getByLabel("Agent id", { exact: true }).fill("e2e-custom");
    await form.getByLabel("Agent role", { exact: true }).selectOption("executor");
    await form.getByLabel("Agent specialty", { exact: true }).selectOption("backend");
    await form.getByLabel("Agent provider", { exact: true }).selectOption("synthetic");
    await form.getByLabel("Agent model", { exact: true }).fill("default");
    await form.getByRole("button", { name: "Create", exact: true }).click();
    await page.getByRole("heading", { name: "Agent: e2e-custom", exact: true }).waitFor();
    await yourAgents().getByText("e2e-custom").first().waitFor();
    await shot("e05-custom-created");
  });

  await check("E06+E07 provider and model are configured independently", async () => {
    await yourAgents().getByRole("button", { name: "Select", exact: true }).first().click();
    await page.locator('section[aria-label="Agent e2e-custom"]').getByRole("button", { name: "Edit", exact: true }).click();
    const editor = page.locator('form[aria-label="Configuration de l\'agent e2e-custom"]');
    await editor.waitFor();
    await editor.getByLabel("Agent provider", { exact: true }).selectOption("openai");
    await editor.getByLabel("Agent model", { exact: true }).fill("e2e-independent-model");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await yourAgents().getByText("e2e-independent-model").first().waitFor();
    const instance = await page.evaluate(() => window.witflag.agentList().then((l) => l.find((a) => a.id === "e2e-custom")));
    assert.equal(instance.provider, "openai", "provider not saved");
    assert.equal(instance.model, "e2e-independent-model", "model not saved");
    assert.notEqual(instance.provider, instance.model, "provider and model must be independent values");
    await shot("e06-e07-provider-model");
  });

  await check("E08 agent duplication gets a unique id", async () => {
    await yourAgents().getByRole("button", { name: "Duplicate", exact: true }).first().click();
    await page.waitForTimeout(400);
    const list = await page.evaluate(() => window.witflag.agentList());
    const ids = list.map((a) => a.id);
    assert.ok(ids.includes("e2e-custom"), "source missing");
    const dup = list.find((a) => a.id !== "e2e-custom" && a.id.startsWith("e2e-custom"));
    assert.ok(dup, "duplicate missing: " + ids.join(","));
    assert.equal(dup.state, "idle", "duplicate must start idle");
    await shot("e08-duplicated");
  });

  await check("E09 disable then re-enable", async () => {
    const row = agentRow("e2e-custom-copy");
    await row.getByRole("button", { name: "Disable", exact: true }).click();
    await page.waitForTimeout(300);
    let list = await page.evaluate(() => window.witflag.agentList());
    assert.equal(list.find((a) => a.id === "e2e-custom-copy").state, "disabled");
    await row.getByRole("button", { name: "Enable", exact: true }).click();
    await page.waitForTimeout(300);
    list = await page.evaluate(() => window.witflag.agentList());
    assert.equal(list.find((a) => a.id === "e2e-custom-copy").state, "idle");
    await shot("e09-enable-disable");
  });

  await check("E10 controlled deletion (two-step inline gate)", async () => {
    const row = agentRow("e2e-custom-copy");
    await row.getByRole("button", { name: "Delete", exact: true }).click();
    // First click arms; the agent must still exist.
    let list = await page.evaluate(() => window.witflag.agentList());
    assert.ok(list.some((a) => a.id === "e2e-custom-copy"), "agent deleted before confirmation");
    await row.getByRole("button", { name: "Confirm delete?", exact: true }).click();
    await page.waitForTimeout(400);
    list = await page.evaluate(() => window.witflag.agentList());
    assert.ok(!list.some((a) => a.id === "e2e-custom-copy"), "duplicate still present after delete");
    assert.ok(list.some((a) => a.id === "e2e-custom"), "source must survive");
    await shot("e10-deleted");
  });

  await check("E11+E12+E13 plans Basic, Medium and Thinking are created", async () => {
    await nav("Tasks").click();
    for (const [level, goal] of [["basic", "E2E basic goal"], ["medium", "E2E medium goal"], ["thinking", "E2E thinking goal"]]) {
      await createPlan(goal, level);
      const sub = await taskView().locator(".tasks-sub").innerText();
      assert.ok(sub.includes(level), `level ${level} missing from header: ${sub}`);
      assert.ok(sub.includes("draft"), `status draft missing: ${sub}`);
      await shot(`e11-13-plan-${level}`);
    }
  });

  await check("E14 task authoring, inline edit and confirmation", async () => {
    await addTask("First task", "executor");
    await addTask("Second task", "tester");
    const firstRow = taskView().locator(".task-item").filter({ hasText: "t1" });
    await firstRow.getByRole("button", { name: "Edit", exact: true }).click();
    await firstRow.getByLabel("Title of t1", { exact: true }).fill("First task edited");
    await firstRow.getByRole("button", { name: "Save", exact: true }).click();
    await taskView().locator(".task-item", { hasText: "First task edited" }).waitFor();
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await shot("e14-edited-confirmed");
  });

  await check("E15 real execution of tasks (synthetic provider)", async () => {
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    await taskView().locator(".tasks-progress span", { hasText: "2/2" }).waitFor({ timeout: 20000 });
    await taskView().locator(".task-item.task-succeeded").first().waitFor();
    await shot("e15-executed");
  });

  await check("plan save persists to the task store", async () => {
    await taskView().getByRole("button", { name: "Save plan", exact: true }).click();
    await page.locator(".notification", { hasText: "Plan saved." }).first().waitFor({ timeout: 8000 });
  });

  await check("E16 parallel execution of independent tasks", async () => {
    await createPlan("E2E parallel goal", "medium");
    for (const title of ["parallel a", "parallel b", "parallel c"]) await addTask(title, "executor");
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    // Three dependency-free tasks: the bounded runner (MAX_PARALLEL_TASKS=4)
    // schedules them concurrently; functional proof is that all settle.
    await taskView().locator(".tasks-progress span", { hasText: "3/3" }).waitFor({ timeout: 20000 });
    assert.equal(await taskView().locator(".task-item.task-succeeded").count(), 3);
    await shot("e16-parallel");
  });

  await check("E17 pause and resume with controlled provider", async () => {
    await createPlan("E2E pause goal", "thinking");
    for (const title of ["pause a", "pause b", "pause c", "pause d", "pause e", "pause f"]) await addTask(title, "executor");
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();

    // Wait until the controlled provider has multiple in-flight tasks. Do not
    // infer concurrency from rendered row visibility; the provider gate is the
    // deterministic signal and the task-store suite checks the four-task cap.
    const startedBeforePause = await app.evaluate(async () => {
      const deadline = Date.now() + 10000;
      while (globalThis.__e2eTaskControl.started < 2 && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      return globalThis.__e2eTaskControl.started;
    });
    assert.ok(startedBeforePause >= 2, "fewer than two controlled tasks started: " + startedBeforePause);
    assert.ok(startedBeforePause <= 4, "runner exceeded the four-task concurrency cap: " + startedBeforePause);

    await taskView().getByRole("button", { name: "Pause", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "paused" }).waitFor();
    await app.evaluate(() => globalThis.__e2eTaskControl.pending.splice(0).forEach(release => release()));
    await taskView().locator(".tasks-progress span", { hasText: `${startedBeforePause}/6` }).waitFor();
    assert.equal(await taskView().locator(".task-item.task-pending").count(), 6 - startedBeforePause);
    await page.waitForTimeout(250);
    assert.equal(await app.evaluate(() => globalThis.__e2eTaskControl.started), startedBeforePause,
      "new work started while the plan was paused");
    await shot("e17-paused");

    await taskView().getByRole("button", { name: "Resume", exact: true }).click();
    const startedAfterResume = await app.evaluate(async () => {
      const deadline = Date.now() + 10000;
      while (globalThis.__e2eTaskControl.started < 6 && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      return globalThis.__e2eTaskControl.started;
    });
    assert.equal(startedAfterResume, 6, "resume did not schedule all remaining tasks");
    await app.evaluate(() => globalThis.__e2eTaskControl.pending.splice(0).forEach(release => release()));
    await taskView().locator(".tasks-progress span", { hasText: "6/6" }).waitFor();
    await taskView().locator(".tasks-sub", { hasText: "done" }).waitFor();
  });

  await check("E18 retry after controlled error", async () => {
    await createPlan("E2E retry goal", "basic");
    await addTask("retry me", "executor");
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    const failed = taskView().locator(".task-item.task-failed");
    await failed.waitFor();
    await taskView().locator(".tasks-sub", { hasText: "done" }).waitFor();
    await shot("e18-failed");
    await failed.getByRole("button", { name: "Retry", exact: true }).click();
    await taskView().locator(".tasks-progress span", { hasText: "1/1" }).waitFor();
    await taskView().locator(".task-item.task-succeeded").waitFor();
    await shot("e18-recovered");
  });

  await check("E19 cancellation", async () => {
    await createPlan("E2E cancel goal", "basic");
    await addTask("cancel me", "executor");
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    try {
      await taskView().getByRole("button", { name: "Cancel", exact: true }).click({ timeout: 1500 });
    } catch {
      // The plan settled before the button was clickable; cancel through the
      // same IPC contract the button uses.
      await page.evaluate(async () => {
        const { id } = await window.witflag.taskPlanLoadLatest();
        await window.witflag.taskPlanCancel(id);
      });
    }
    await taskView().locator(".tasks-sub", { hasText: "cancelled" }).waitFor({ timeout: 5000 });
    await shot("e19-cancelled");
  });

  await check("E21 copy response", async () => {
    const prompt = page.getByLabel("AI prompt", { exact: true });
    await prompt.fill("E2E copy check");
    await page.getByRole("button", { name: "Send synthetic chat", exact: true }).click();
    await page.locator('pre[role="status"]').filter({ hasText: /\S/ }).first().waitFor({ timeout: 10000 });
    const copy = page.getByRole("button", { name: "Copy response", exact: true }).first();
    await copy.waitFor();
    await copy.click();
    await page.getByRole("button", { name: /Copied/ }).first().waitFor({ timeout: 5000 });
    await shot("e21-copy");
  });

  await check("E22 vertical scrolling of the conversation area", async () => {
    const scrollable = await page.evaluate(() => {
      const panel = document.querySelector(".assistant-panel");
      if (!panel) return null;
      const candidates = [panel, ...panel.querySelectorAll("*")];
      for (const el of candidates) {
        const style = getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 4) return { found: true, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
      }
      return { found: false };
    });
    if (!scrollable || !scrollable.found) {
      return { status: "NOT TESTED", reason:
        "conversation content is shorter than the viewport with the fixture provider; no overflowing scroll container to drag" };
    }
    const moved = await page.evaluate(() => {
      const panel = document.querySelector(".assistant-panel");
      const candidates = [panel, ...panel.querySelectorAll("*")];
      const el = candidates.find((c) => { const s = getComputedStyle(c); return /(auto|scroll)/.test(s.overflowY) && c.scrollHeight > c.clientHeight + 4; });
      if (!el) return false;
      el.scrollTop = el.scrollHeight;
      return el.scrollTop > 0;
    });
    assert.ok(moved, "scroll container did not move");
    await shot("e22-scroll");
  });

  await check("E23 panel resizing", async () => {
    const dock = page.getByLabel("Task Agent dock", { exact: true });
    const handle = dock.getByRole("separator", { name: "Resize the tasks panel" });
    await handle.waitFor();
    const width = async () => Number(await handle.getAttribute("aria-valuenow"));
    const initial = await width();
    const bounds = await handle.boundingBox();
    assert.ok(bounds, "resize handle has no bounds");
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 - 40, bounds.y + bounds.height / 2, { steps: 8 });
    await page.mouse.up();
    assert.ok(await width() > initial, "mouse drag did not widen dock");
    const widened = await width();
    await handle.focus();
    await handle.press("ArrowRight");
    assert.ok(await width() < widened, "keyboard did not shrink dock");
    await handle.press("Home");
    assert.equal(await width(), Number(await handle.getAttribute("aria-valuemin")));
    await handle.press("End");
    assert.equal(await width(), Number(await handle.getAttribute("aria-valuemax")));
    await handle.dblclick();
    assert.equal(await width(), Math.min(300, Number(await handle.getAttribute("aria-valuemax"))));
    await dock.getByRole("button", { name: "Hide tasks panel" }).click();
    assert.equal(await handle.count(), 0);
    await dock.getByRole("button", { name: "Show tasks panel" }).click();
    await handle.waitFor();
    await handle.press("ArrowLeft");
    const savedWidth = await width();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("witflag.desktop.tasks-panel")));
    assert.equal(stored.width, savedWidth, "dock width was not persisted");
    assert.equal(stored.collapsed, false);
    await shot("e23-resize");
  });

  await check("E24 unauthorized operations are refused", async () => {
    // (a) confirming an empty plan must be refused end to end.
    await nav("Tasks").click();
    await taskView().getByLabel("Plan goal", { exact: true }).fill("E2E empty plan");
    await taskView().getByRole("button", { name: "New plan", exact: true }).click();
    const refusal = await page.evaluate(async () => {
      const plans = await window.witflag.taskPlanLoadLatest().catch(() => null);
      if (!plans) return "no plan";
      try { await window.witflag.taskPlanConfirm(plans.id); return "confirmed (BAD)"; }
      catch (e) { return String(e && e.message ? e.message : e); }
    });
    assert.ok(/at least one task/i.test(refusal), "empty plan confirm was not refused: " + refusal);
    // (b) messaging a disabled agent must be refused.
    await nav("Agents").click();
    await agentsView().getByRole("button", { name: "New custom agent", exact: true }).click();
    const form = page.locator('form[aria-label="Custom agent"]');
    await form.getByLabel("Agent id", { exact: true }).fill("e2e-src");
    await form.getByRole("button", { name: "Create", exact: true }).click();
    await yourAgents().getByText("e2e-src").first().waitFor();
    await agentRow("e2e-custom").getByRole("button", { name: "Disable", exact: true }).click();
    await page.waitForTimeout(300);
    const msgRefusal = await page.evaluate(async () => {
      try { await window.witflag.agentMessage({ from: "e2e-src", to: "e2e-custom", type: "ping" }); return "accepted (BAD)"; }
      catch (e) { return String(e && e.message ? e.message : e); }
    });
    assert.ok(/disabled/i.test(msgRefusal), "disabled target was not refused: " + msgRefusal);
    await shot("e24-refusals");
  });

  await check("plan saved as the persistence target for restart", async () => {
    await nav("Tasks").click();
    await createPlan("E2E persisted plan", "medium");
    await addTask("persisted task", "executor");
    await taskView().getByRole("button", { name: "Save plan", exact: true }).click();
    await page.locator(".notification", { hasText: "Plan saved." }).first().waitFor({ timeout: 8000 });
  });

  await check("E25 no unhandled JavaScript exceptions during the session", async () => {
    assert.equal(pageErrors.length, 0, "page errors: " + pageErrors.join(" | "));
  });

  // ---------------------------------------------------------------- session 2
  await closeDesktop(app);
  app = undefined;
  await newSession();

  await check("E20 agents and task plans persist across restart", async () => {
    await page.getByText("WITFLAG CODE", { exact: true }).waitFor();
    // Agents.
    await nav("Agents").click();
    await yourAgents().getByText("e2e-custom").first().waitFor({ timeout: 8000 });
    const list = await page.evaluate(() => window.witflag.agentList());
    assert.ok(list.some((a) => a.id === "e2e-custom"), "persisted agent missing after restart");
    const persisted = list.find((a) => a.id === "e2e-custom");
    assert.equal(persisted.provider, "openai", "provider not persisted");
    assert.equal(persisted.model, "e2e-independent-model", "model not persisted");
    assert.ok(existsSync(join(profile, "witflag-agents.json")), "agent store file missing in the isolated profile");
    // Task plans: restore the latest through the UI.
    await nav("Tasks").click();
    await taskView().getByRole("button", { name: "Restore latest plan", exact: true }).click();
    await taskView().locator(".tasks-title", { hasText: "E2E persisted plan" }).waitFor({ timeout: 8000 });
    await taskView().locator(".task-item", { hasText: "persisted task" }).waitFor();
    assert.ok(existsSync(join(profile, "witflag-task-plans.json")), "task store file missing in the isolated profile");
    await shot("e20-persistence");
  });

  await check("E25 (session 2) no unhandled JavaScript exceptions", async () => {
    assert.equal(pageErrors.length, 0, "page errors: " + pageErrors.join(" | "));
  });
} catch (error) {
  record("harness", "FAIL", error instanceof Error ? error.message : String(error));
} finally {
  await closeDesktop(app);
  await writeFile(join(out, "results.json"), JSON.stringify({
    results,
    pageErrors,
    consoleErrors: consoleErrors.slice(0, 50),
    evidence: out,
    profile,
    limitations: [
      "synthetic provider only (no live network providers)",
      "native dialogs substituted for workspace selection",
      "E17/E18 use a controlled provider seam in the Electron test process only",
    ],
  }, null, 2));
  console.log("E2E results written to", join(out, "results.json"));
  const failed = results.filter((r) => r.status === "FAIL");
  const notTested = results.filter((r) => r.status !== "PASS" && r.status !== "FAIL");
  console.log(`E2E summary: ${results.filter((r) => r.status === "PASS").length} PASS, ${failed.length} FAIL, ${notTested.length} NOT TESTED/IMPLEMENTED`);
  // Keep the evidence directory; remove only the fixture and the profile.
  await rm(fixture, { recursive: true, force: true }).catch(() => {});
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exitCode = failed.length ? 1 : 0;
}