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
const out = process.env.WITFLAG_EVIDENCE_DIR || join(root, "evidence");
await mkdir(profile, { recursive: true });
await mkdir(out, { recursive: true });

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

async function newSession() {
  app = await launchDesktop({ userDataDir: profile, timeout: 30000 });
  page = await app.firstWindow({ timeout: 20000 });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("dialog", (dialog) => { dialog.accept().catch(() => {}); });
}

const resizer = () => page.getByRole("separator", { name: "Resize the tasks panel" });
const aside = () => page.locator(".tasks-panel");
const asideWidth = async () => (await aside().boundingBox()).width;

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
    const before = await asideWidth();
    const box = await resizer().boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x - 100, y, { steps: 6 });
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
    // set a distinctive width, then restart with the same profile
    await resizer().focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft"); // 300 + 5*16 = 380
    await page.waitForTimeout(150);
    const widthBefore = await asideWidth();
    await closeDesktop(app);
    app = undefined;
    await newSession();
    await page.getByText("WITFLAG CODE", { exact: true }).waitFor();
    const widthAfter = await asideWidth();
    assert.ok(Math.abs(widthAfter - widthBefore) <= 6, `width not persisted: ${widthBefore} -> ${widthAfter}`);
    await shot("a02-persisted");
  });

  await check("A02.7 no unhandled JavaScript exceptions", async () => {
    assert.equal(pageErrors.length, 0, "page errors: " + pageErrors.join(" | "));
  });
} catch (error) {
  record("harness", "FAIL", error instanceof Error ? error.message : String(error));
} finally {
  await closeDesktop(app);
  await writeFile(join(out, "results.json"), JSON.stringify({ results, pageErrors, evidence: out }, null, 2));
  console.log("Mission 08 E2E results written to", join(out, "results.json"));
  const failed = results.filter((r) => r.status === "FAIL");
  console.log(`Mission 08 E2E summary: ${results.filter((r) => r.status === "PASS").length} PASS, ${failed.length} FAIL`);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exitCode = failed.length ? 1 : 0;
}