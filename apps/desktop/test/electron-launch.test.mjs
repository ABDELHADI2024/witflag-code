// Real Electron launch test (Mission 07, M07-ELECTRON-006).
// Gated behind WITFLAG_ELECTRON_TEST=1 like the other live tests: it needs
// the Electron binary (npm ci downloads it only when install scripts run)
// and a built renderer (npm run build). The Windows CI job sets the flag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop, closeDesktop, desktopDir } from "../tests/launch-helper.mjs";

const enabled = process.env.WITFLAG_ELECTRON_TEST === "1";

test("Electron launches, opens the shell, exposes the IPC bridge and closes cleanly", { skip: !enabled, timeout: 120000 }, async () => {
  const desktop = desktopDir();
  assert.ok(existsSync(join(desktop, "dist", "index.html")), "renderer not built: run npm run build first");
  assert.ok(existsSync(join(desktop, "agent-catalog.cjs")), "agent catalog not built: run npm run build first");
  const root = await mkdtemp(join(tmpdir(), "witflag-electron-"));
  const profile = join(root, "profile");
  await mkdir(profile);
  let app;
  try {
    app = await launchDesktop({ userDataDir: profile, timeout: 30000 });
    const page = await app.firstWindow({ timeout: 20000 });
    await page.getByText("WITFLAG CODE", { exact: true }).waitFor();
    // The preload bridge must exist and carry the Mission 07 surface. This is
    // the regression guard for the preload.cjs SyntaxError that killed the
    // whole renderer in Mission 06/07.
    const bridge = await page.evaluate(() => ({
      present: typeof window.witflag === "object" && window.witflag !== null,
      agentList: typeof window.witflag?.agentList === "function",
      taskPlanCreate: typeof window.witflag?.taskPlanCreate === "function",
      onAgentEvent: typeof window.witflag?.onAgentEvent === "function",
    }));
    assert.deepEqual(bridge, { present: true, agentList: true, taskPlanCreate: true, onAgentEvent: true });
    // A real IPC round trip: the agent registry answers.
    const list = await page.evaluate(() => window.witflag.agentList());
    assert.ok(Array.isArray(list), "agentList must resolve to an array");
  } finally {
    await closeDesktop(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});