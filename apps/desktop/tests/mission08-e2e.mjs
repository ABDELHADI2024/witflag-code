// Mission 08 — Desktop functional E2E.
// Scenarios are added per validated group (A02 panel resize first).
// Honest reporting: PASS only for executed+successful scenarios; blocked ones
// are recorded NOT TESTED with the exact reason. Real failures set exit 1.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launchDesktop, closeDesktop } from "./launch-helper.mjs";

const root = await mkdtemp(join(tmpdir(), "witflag-e2e-m08-"));
const profile = resolve(join(root, "profile"));
const fixture = join(root, "fixture");
const out = process.env.WITFLAG_EVIDENCE_DIR || join(root, "evidence");
await mkdir(profile, { recursive: true });
await mkdir(fixture, { recursive: true });
await mkdir(out, { recursive: true });
await writeFile(join(fixture, "sample.txt"), "WITFLAG_M08_FIXTURE");

const results = [];
const pageErrors = [];
let app;
let page;

function record(name, status, reason) {
  results.push({ name, status, ...(reason ? { reason } : {}) });
  console.log(`[${status}] ${name}${reason ? " :: " + reason : ""}`);
}

async function check(name, fn) {
  try {
    const outcome = await fn();
    if (outcome && typeof outcome === "object") record(name, outcome.status, outcome.reason);
    else record(name, "PASS");
  } catch (error) {
    record(name, "FAIL", error instanceof Error ? error.message : String(error));
  }
}

async function shot(name) {
  try { await page.screenshot({ path: join(out, name + ".png"), timeout: 8000 }); } catch { /* evidence optional */ }
}

async function newSession(env) {
  app = await launchDesktop({ userDataDir: profile, timeout: 30000, env });
  page = await app.firstWindow({ timeout: 20000 });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("dialog", (dialog) => { dialog.accept().catch(() => {}); });
}

const resizer = () => page.getByRole("separator", { name: "Resize the tasks panel" });
const aside = () => page.locator(".tasks-panel");
const asideWidth = async () => (await aside().boundingBox()).width;
const nav = (name) => page.locator("nav").getByRole("button", { name, exact: true });
const taskView = () => page.locator(".task-agent-view");
const taskRows = () => taskView().locator(".task-item");
const taskOrder = async () => taskView().locator(".task-item .task-title").allTextContents();
const moveButton = (title, dir) => taskRows().filter({ hasText: title }).getByRole("button", { name: new RegExp(`Move .*${dir}`, "i") }).first();

try {
  await newSession();

  await check("A02.0 dock + resizer present with separator semantics", async () => {
    await page.getByText("WITFLAG CODE", { exact: true }).waitFor();
    const r = resizer();
    await r.waitFor();
    assert.equal(await r.getAttribute("aria-orientation"), "vertical");
    assert.equal(await r.getAttribute("aria-valuemin"), "240");
    assert.ok(Number(await r.getAttribute("aria-valuenow")) >= 240);
    await shot("a02-initial");
  });

  await check("A02.1 real mouse drag widens the panel (~100px)", async () => {
    // Give the center area room so the right-anchored dock can move the
    // requested distance without being constrained by the headless default
    // viewport's fixed explorer and assistant panels.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(250);
    const before = await asideWidth();
    const box = await resizer().boundingBox();
    const startX = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(startX - 100, y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    const after = await asideWidth();
    assert.ok(after >= before + 80 && after <= before + 120, `expected ~+100px, got ${before} -> ${after}`);
    await shot("a02-dragged");
  });

  await check("A02.2 collapse hides the panel, conversation grows; expand restores the previous width", async () => {
    const widthBeforeCollapse = await asideWidth();
    const centerBefore = (await page.locator(".center").boundingBox()).width;
    await page.getByRole("button", { name: "Hide tasks panel", exact: true }).click();
    await page.waitForTimeout(150);
    assert.equal(await aside().isVisible(), false, "panel still visible after collapse");
    const centerAfter = (await page.locator(".center").boundingBox()).width;
    assert.ok(centerAfter > centerBefore + 100, `conversation did not grow: ${centerBefore} -> ${centerAfter}`);
    await shot("a02-collapsed");
    await page.getByRole("button", { name: "Show tasks panel", exact: true }).click();
    await page.waitForTimeout(150);
    const restored = await asideWidth();
    assert.ok(Math.abs(restored - widthBeforeCollapse) <= 6, `width not restored: ${widthBeforeCollapse} -> ${restored}`);
  });

  await check("A02.3 double-click resets to the default width (300)", async () => {
    await resizer().dblclick();
    await page.waitForTimeout(150);
    const width = await asideWidth();
    assert.ok(Math.abs(width - 300) <= 6, `expected ~300, got ${width}`);
  });

  await check("A02.4 keyboard alternative (ArrowLeft widens, Enter resets)", async () => {
    await resizer().focus();
    const before = await asideWidth();
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(100);
    const after = await asideWidth();
    assert.ok(after >= before + 12, `ArrowLeft did not widen: ${before} -> ${after}`);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const reset = await asideWidth();
    assert.ok(Math.abs(reset - 300) <= 6, `Enter did not reset: ${reset}`);
  });

  await check("A02.5 the panel can never hide more than half the window", async () => {
    await resizer().focus();
    await page.keyboard.press("End"); // max width
    await page.waitForTimeout(100);
    const maxWidth = await asideWidth();
    const innerWidth = await page.evaluate(() => window.innerWidth);
    assert.ok(maxWidth <= Math.min(640, Math.floor(innerWidth * 0.5)) + 6, `max width ${maxWidth} exceeds the 50% cap (innerWidth ${innerWidth})`);
    // shrink the window: the panel must re-clamp
    await page.setViewportSize({ width: 700, height: 600 });
    await page.waitForTimeout(250);
    const clamped = await asideWidth();
    assert.ok(clamped <= Math.floor(700 * 0.5) + 6, `panel not re-clamped on window resize: ${clamped}`);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(250);
    await page.keyboard.press("Enter").catch(() => {});
    await resizer().dblclick();
    await page.waitForTimeout(150);
  });

  await check("A02.6 width persists across an app restart", async () => {
    // Persist a width, then verify it survives restart subject to the
    // new window's 50% width cap (the headless Electron viewport can differ).
    await resizer().focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(150);
    const widthBefore = await asideWidth();
    const storedBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("witflag.desktop.tasks-panel")));
    assert.ok(Math.abs(storedBefore.width - widthBefore) <= 6, "current width was not persisted");
    await closeDesktop(app);
    app = undefined;
    await newSession();
    await page.getByText("WITFLAG CODE", { exact: true }).waitFor();
    const widthAfter = await asideWidth();
    const storedAfter = await page.evaluate(() => JSON.parse(localStorage.getItem("witflag.desktop.tasks-panel")));
    assert.ok(Math.abs(storedAfter.width - widthBefore) <= 6, `saved preference changed across restart: ${widthBefore} -> ${storedAfter.width}`);
    assert.ok(widthAfter >= 240 && widthAfter <= widthBefore + 6,
      `restored panel is outside its saved width or minimum: ${widthBefore} -> ${widthAfter}`);
    await shot("a02-persisted");
  });

  // ------------------------------------------------- M08-A03 task reordering
  await check("A03.0 plan with dependencies restored from the store", async () => {
    // Test-process-only seam: record the route used by Task Agent proposal
    // generation while returning a deterministic proposal instead of making a
    // network request. No provider key is stored or sent.
    await app.evaluate(() => {
      const Module = process.getBuiltinModule("node:module");
      const path = process.getBuiltinModule("node:path");
      const filename = path.join(process.cwd(), "workspace-host.cjs");
      const originalLoad = Module._load;
      const control = { suggestionRoutes: [] };
      globalThis.__e2eTaskControl = control;
      Module._load = function(request, parent, isMain) {
        const loaded = originalLoad.apply(this, arguments);
        if (request !== "./workspace-host.cjs" || Module._resolveFilename(request, parent) !== filename) return loaded;
        return { ...loaded, createWorkspace: async (...args) => {
          const ws = await loaded.createWorkspace(...args);
          const originalChat = ws.chat.bind(ws);
          return { ...ws, chat(input) {
            if (input.providerId === "openai" && input.prompt?.includes("WITFLAG TASK PLAN GENERATION")) {
              control.suggestionRoutes.push({ providerId: input.providerId, modelId: input.modelId, endpoint: input.endpoint });
              const scope = input.prompt.split("\n").find(line => line.startsWith("SCOPE: "))?.slice("SCOPE: ".length) ?? "FULL";
              const pool = [
                { id: "t1", title: "Analyze the goal", agent: "planner" },
                { id: "t2", title: "Execute the plan", agent: "executor", dependencies: ["t1"] },
                { id: "t3", title: "Validate the results", agent: "reviewer" },
              ];
              const tasks = scope === "TASK" ? [pool[0]] : scope === "RANGE" ? pool.slice(0, 1) : pool;
              return Promise.resolve({ text: JSON.stringify({ tasks }) });
            }
            return originalChat(input);
          }};
        }};
      };
    });
    // Plan creation requires an open workspace (main-process guard).
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, fixture);
    await page.getByRole("button", { name: "Open workspace", exact: true }).click();
    await page.locator("aside").getByRole("button", { name: "sample.txt", exact: true }).waitFor();
    await page.evaluate(async () => {
      await window.witflag.taskPlanCreate({ goal: "E2E reorder plan", level: "medium", tasks: [
        { id: "t1", title: "first" },
        { id: "t2", title: "second", dependencies: ["t1"] },
        { id: "t3", title: "third" },
      ] });
    });
    await nav("Tasks").click();
    await page.getByRole("button", { name: "Restore latest plan", exact: true }).click();
    await taskRows().first().waitFor();
    assert.deepEqual(await taskOrder(), ["first", "second", "third"]);
    await shot("a03-initial-order");
  });

  await check("A03.1 a move placing a task before its dependency is refused", async () => {
    await moveButton("second", "up").click();
    await page.waitForTimeout(400);
    assert.deepEqual(await taskOrder(), ["first", "second", "third"], "order changed despite the dependency rule");
    await page.locator(".notification", { hasText: "Reorder failed" }).first().waitFor({ timeout: 3000 });
    await shot("a03-refused");
  });

  await check("A03.2 move up reorders an independent task (t3 before t2)", async () => {
    await moveButton("third", "up").click();
    await page.waitForTimeout(400);
    assert.deepEqual(await taskOrder(), ["first", "third", "second"]);
  });

  await check("A03.3 move down restores the position", async () => {
    await moveButton("third", "down").click();
    await page.waitForTimeout(400);
    assert.deepEqual(await taskOrder(), ["first", "second", "third"]);
  });

  await check("A03.4 reordering invalidates the confirmation", async () => {
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await moveButton("third", "up").click();
    await taskView().locator(".tasks-sub", { hasText: "draft" }).waitFor({ timeout: 4000 });
    assert.deepEqual(await taskOrder(), ["first", "third", "second"]);
    await shot("a03-unconfirmed");
  });

  await check("A03.5 drag and drop reorders tasks", async () => {
    // current order after A03.4: [first, third, second]. Dragging "third"
    // (no dependencies) onto "first" is a valid move: [third, first, second].
    const before = await taskOrder();
    assert.deepEqual(before, ["first", "third", "second"], "unexpected order before the drag");
    const source = taskRows().filter({ hasText: "third" });
    const target = taskRows().filter({ hasText: "first" });
    await source.dragTo(target);
    // Wait for the asynchronous IPC/store update rather than accepting a skip.
    await page.waitForFunction(() => {
      const titles = Array.from(document.querySelectorAll(".task-agent-view .task-item .task-title"), el => el.textContent);
      return JSON.stringify(titles) === JSON.stringify(["third", "first", "second"]);
    }, null, { timeout: 5000 });
    assert.deepEqual(await taskOrder(), ["third", "first", "second"]);
    await shot("a03-dnd");
  });

  await check("A03.6 circular and order-breaking dependencies are refused at the store", async () => {
    const refusals = await page.evaluate(async () => {
      const { id } = await window.witflag.taskPlanLoadLatest();
      const out = [];
      try { await window.witflag.taskPlanEdit(id, "t2", { dependencies: ["t2"] }); out.push("self-dependency accepted (BAD)"); }
      catch (e) { out.push(String(e && e.message ? e.message : e)); }
      // t3 depends on t2: t2 sits after t3 in every order the previous
      // scenarios can leave, so this is always an order violation.
      try { await window.witflag.taskPlanEdit(id, "t3", { dependencies: ["t2"] }); out.push("order-breaking dependency accepted (BAD)"); }
      catch (e) { out.push(String(e && e.message ? e.message : e)); }
      return out;
    });
    assert.ok(/Circular dependencies/i.test(refusals[0]), "self-dependency not refused as circular: " + refusals[0]);
    assert.ok(/must appear after|unknown/i.test(refusals[1]), "order-breaking dependency not refused: " + refusals[1]);
  });

  // ------------------------------------------- M08-A04 regeneration + preview
  await check("A04.0 single-task regeneration: preview then apply", async () => {
    const chatPanel = page.locator(".assistant-panel");
    await chatPanel.waitFor();
    await chatPanel.locator("select").first().selectOption("openai");
    await chatPanel.locator("label").filter({ hasText: "Model" }).locator("input").fill("e2e-plan-model");
    await chatPanel.locator("label").filter({ hasText: /^Endpoint/ }).locator("input").fill("https://api.openai.com/v1/chat/completions");
    await taskView().getByLabel("Plan goal", { exact: true }).fill("E2E regen plan");
    await taskView().getByRole("button", { name: "New plan", exact: true }).click();
    for (const title of ["alpha", "beta", "gamma"]) {
      await taskView().getByLabel("Task title", { exact: true }).fill(title);
      await taskView().getByRole("button", { name: "Add task", exact: true }).click();
    }
    await taskRows().filter({ hasText: "beta" }).getByRole("button", { name: /^Regenerate / }).click();
    const preview = page.locator('section[aria-label="Regeneration proposal"]');
    await preview.waitFor();
    await preview.getByText("Analyze the goal").first().waitFor();
    assert.deepEqual(await app.evaluate(() => globalThis.__e2eTaskControl.suggestionRoutes.at(-1)), {
      providerId: "openai", modelId: "e2e-plan-model", endpoint: "https://api.openai.com/v1/chat/completions",
    }, "Task Agent must use the selected provider route for plan proposals");
    assert.equal(await preview.locator("li").count(), 1, "task scope must propose exactly one task");
    await preview.getByRole("button", { name: "Apply proposal", exact: true }).click();
    await page.locator(".notification", { hasText: "Proposal applied" }).first().waitFor({ timeout: 5000 });
    await taskRows().filter({ hasText: "Analyze the goal" }).first().waitFor();
    assert.ok(!(await taskOrder()).includes("beta"), "regenerated task kept its old title");
    await shot("a04-task-regen");
  });

  await check("A04.1 full-plan regeneration replaces every pending task", async () => {
    await taskView().getByRole("button", { name: "Regenerate plan", exact: true }).click();
    const preview = page.locator('section[aria-label="Regeneration proposal"]');
    await preview.waitFor();
    assert.equal(await preview.locator("li").count(), 3);
    await preview.getByRole("button", { name: "Apply proposal", exact: true }).click();
    await page.locator(".notification", { hasText: "Proposal applied" }).first().waitFor({ timeout: 5000 });
    // The task-regenerated event reloads the current plan asynchronously.
    await taskRows().filter({ hasText: "Execute the plan" }).waitFor({ timeout: 5000 });
    await taskRows().filter({ hasText: "Validate the results" }).waitFor({ timeout: 5000 });
    const order = await taskOrder();
    assert.deepEqual(order, ["Analyze the goal", "Execute the plan", "Validate the results"]);
    await shot("a04-full-regen");
  });

  await check("A04.2 preview cancel changes nothing", async () => {
    const before = await taskOrder();
    await taskView().getByRole("button", { name: "Regenerate plan", exact: true }).click();
    await page.locator('section[aria-label="Regeneration proposal"]').waitFor();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.locator('section[aria-label="Regeneration proposal"]').waitFor({ state: "detached" });
    assert.deepEqual(await taskOrder(), before);
  });

  await check("A04.3 range selection proposes the selected slice", async () => {
    await taskView().getByLabel("Range from task", { exact: true }).selectOption("0");
    await taskView().getByLabel("Range to task", { exact: true }).selectOption("0");
    await taskView().getByRole("button", { name: "Regenerate selection", exact: true }).click();
    const preview = page.locator('section[aria-label="Regeneration proposal"]');
    await preview.waitFor();
    assert.equal(await preview.locator("li").count(), 1, "range 0..0 must propose one task");
    await preview.getByRole("button", { name: "Cancel", exact: true }).click();
  });

  await check("A04.4 applying to an executed plan is refused (no silent overwrite)", async () => {
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    await taskView().locator(".tasks-progress span", { hasText: "3/3" }).waitFor({ timeout: 20000 });
    await taskView().locator(".tasks-sub", { hasText: "done" }).waitFor({ timeout: 10000 });
    // UI layer: regeneration controls are editable-only (hidden on done).
    assert.equal(await taskView().getByRole("button", { name: "Regenerate plan", exact: true }).count(), 0);
    // IPC layer: the refusal stays explicit for any caller bypassing the UI.
    const refusal = await page.evaluate(async () => {
      const { id } = await window.witflag.taskPlanLoadLatest();
      const proposal = await window.witflag.taskPlanSuggest({ planId: id, scope: "full" });
      try { await window.witflag.taskPlanApplyProposal({ planId: id, scope: "full", tasks: proposal.tasks }); return "accepted (BAD)"; }
      catch (e) { return String(e && e.message ? e.message : e); }
    });
    assert.ok(/Cannot apply a proposal in status done/i.test(refusal), "done plan not refused: " + refusal);
    // the executed results are untouched
    assert.deepEqual(await taskOrder(), ["Analyze the goal", "Execute the plan", "Validate the results"]);
    await shot("a04-refused-done");
  });

  // ------------------------------------------- M08-A05 effective pause/cancel
  // Session 3 runs with a slowed synthetic provider (env-gated test
  // instrumentation, abortable) so pause/cancel land mid-flight deterministically.
  await closeDesktop(app);
  app = undefined;
  await newSession({ WITFLAG_SYNTHETIC_DELAY_MS: "800" });

  await check("A05.0 pause surfaces active non-interruptible operations; resume completes", async () => {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = async () => ({ response: 1 });
    }, fixture);
    await page.getByRole("button", { name: "Open workspace", exact: true }).click();
    await page.locator("aside").getByRole("button", { name: "sample.txt", exact: true }).waitFor();
    await nav("Tasks").click();
    await taskView().getByLabel("Plan goal", { exact: true }).fill("E2E pause plan");
    await taskView().getByRole("button", { name: "New plan", exact: true }).click();
    for (const title of ["p1", "p2", "p3", "p4"]) {
      await taskView().getByLabel("Task title", { exact: true }).fill(title);
      await taskView().getByRole("button", { name: "Add task", exact: true }).click();
    }
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    await taskView().getByRole("button", { name: "Pause", exact: true }).click();
    const note = taskView().locator(".tasks-active-note");
    await note.waitFor({ timeout: 3000 });
    const pausedText = await note.innerText();
    assert.ok(/still active/.test(pausedText), "pause must surface active operations, got: " + pausedText);
    await shot("a05-paused-active");
    // in-flight operations settle on their own (no cooperative pause point);
    // the indicator must then say so, and the plan must stay paused.
    await page.waitForTimeout(1600);
    const settledText = await note.innerText();
    assert.ok(/settled/.test(settledText), "expected the settled indicator, got: " + settledText);
    await taskView().getByRole("button", { name: "Resume", exact: true }).click();
    await taskView().locator(".tasks-progress span", { hasText: "4/4" }).waitFor({ timeout: 10000 });
    await taskView().locator(".tasks-sub", { hasText: "done" }).waitFor({ timeout: 5000 });
    await shot("a05-resumed-done");
  });

  await check("A05.1 cancel aborts in-flight operations without crashing", async () => {
    await taskView().getByLabel("Plan goal", { exact: true }).fill("E2E cancel-live plan");
    await taskView().getByRole("button", { name: "New plan", exact: true }).click();
    for (const title of ["c1", "c2", "c3"]) {
      await taskView().getByLabel("Task title", { exact: true }).fill(title);
      await taskView().getByRole("button", { name: "Add task", exact: true }).click();
    }
    await taskView().getByRole("button", { name: "Confirm", exact: true }).click();
    await taskView().locator(".tasks-sub", { hasText: "confirmed" }).waitFor();
    await taskView().getByRole("button", { name: "Start", exact: true }).click();
    await taskView().getByRole("button", { name: "Cancel", exact: true }).click({ timeout: 2000 });
    await taskView().locator(".tasks-sub", { hasText: "cancelled" }).waitFor({ timeout: 5000 });
    assert.equal(await taskView().locator(".task-item.task-cancelled").count(), 3);
    await shot("a05-cancelled-live");
  });

  await check("FINAL no unhandled JavaScript exceptions", async () => {
    assert.equal(pageErrors.length, 0, "page errors: " + pageErrors.join(" | "));
  });
} catch (error) {
  record("harness", "FAIL", error instanceof Error ? error.message : String(error));
} finally {
  await closeDesktop(app);
  await writeFile(join(out, "results.json"), JSON.stringify({ results, pageErrors, evidence: out }, null, 2));
  console.log("Mission 08 E2E results written to", join(out, "results.json"));
  const failed = results.filter((r) => r.status === "FAIL");
  const notTested = results.filter((r) => r.status !== "PASS" && r.status !== "FAIL");
  console.log(`Mission 08 E2E summary: ${results.filter((r) => r.status === "PASS").length} PASS, ${failed.length} FAIL, ${notTested.length} NOT TESTED`);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exitCode = failed.length || notTested.length ? 1 : 0;
}