import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { createWorkspace } from "../../../apps/desktop/workspace-host.ts";

test("workspace close resolves and is idempotent", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "witflag-ws-close-"));
  try {
    const ws = await createWorkspace(dir, async () => true);
    await ws.syntheticChat("hello");
    await ws.close();
    await ws.close(); // idempotent
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("close awaits in-flight synthetic chat before returning", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "witflag-ws-close-"));
  try {
    const ws = await createWorkspace(dir, async () => true);
    const chat = ws.syntheticChat("concurrent chat");
    await ws.close(); // close must resolve and not close stores mid-write
    await assert.rejects(chat, /abort/); // the in-flight chat is terminated by close
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
