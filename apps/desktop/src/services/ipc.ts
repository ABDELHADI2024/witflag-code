// Central runtime accessor for the renderer↔main-process bridge.
// The typed contract lives in ../types/witflag.ts (single source of truth,
// enforced by apps/desktop/test/ipc-contracts.test.mjs). New code should go
// through this accessor so a missing preload fails with a clear message
// instead of an opaque "cannot read property of undefined".
import type { WitflagApi } from "../types/witflag";

export function ipc(): WitflagApi {
  const bridge = window.witflag;
  if (!bridge) throw Error("Witflag IPC bridge unavailable: preload.cjs did not load");
  return bridge;
}