// Windows path normalization regression tests (Mission 07, M07-E05).
//
// Root cause being guarded: fileURLToPath(new URL("../", import.meta.url))
// yields a trailing separator on Windows. Passed as the Electron application
// argument, "C:\...\desktop\" escapes the closing quote of the Win32 command
// line and the Playwright handshake never completes. These tests run in the
// default suite (no Electron launch needed) and fail if any harness goes back
// to raw, un-normalized paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { desktopDir } from "../tests/launch-helper.mjs";

test("desktopDir is normalized (no trailing separator)", () => {
  const dir = desktopDir();
  assert.ok(!dir.endsWith(sep), `trailing separator: ${dir}`);
  assert.ok(!dir.endsWith("/"), `trailing slash: ${dir}`);
  assert.ok(!dir.endsWith("\\"), `trailing backslash: ${dir}`);
});

test("desktopDir points at the desktop package with its declared entry", () => {
  const dir = desktopDir();
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  assert.equal(pkg.name, "@witflag/desktop");
  assert.equal(pkg.main, "main.cjs");
});

test("resolve strips trailing separators (the Windows root cause)", () => {
  const withTrail = join("some", "dir") + sep;
  const normalized = resolve(withTrail);
  assert.ok(!normalized.endsWith(sep));
  assert.equal(normalized, resolve(join("some", "dir")));
});

test("normalization handles spaces in paths", () => {
  const spaced = join("Program Files", "witflag app") + sep;
  const normalized = resolve(spaced);
  assert.ok(!normalized.endsWith(sep));
  assert.ok(normalized.includes("Program Files"));
  assert.ok(normalized.includes("witflag app"));
});

test("launch helper passes separate, unquoted arguments", () => {
  const src = readFileSync(new URL("../tests/launch-helper.mjs", import.meta.url), "utf8");
  assert.ok(src.includes('resolve(fileURLToPath(new URL("../", import.meta.url)))'), "helper must normalize with resolve()");
  assert.ok(src.includes("`--user-data-dir=${userDataDir}`"), "user-data-dir must be a single switch argument");
  // No manually escaped quotes in the helper CODE (comments may illustrate
  // the Windows quoting bug and are therefore excluded from the scan).
  const code = src.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  assert.ok(!code.includes('\\"'), "manual quoting detected in launch helper");
});

test("smoke.mjs launches through the shared helper", () => {
  const src = readFileSync(new URL("../tests/smoke.mjs", import.meta.url), "utf8");
  assert.ok(src.includes("launchDesktop("), "smoke.mjs must use launchDesktop");
  assert.ok(!src.includes("electron.launch("), "smoke.mjs must not launch Electron directly");
  assert.ok(!src.includes("const desktop=fileURLToPath"), "raw un-normalized desktop path in smoke.mjs");
});

test("E2E harness launches through the shared helper", () => {
  const src = readFileSync(new URL("../tests/mission07-e2e.mjs", import.meta.url), "utf8");
  assert.ok(src.includes("launchDesktop("), "E2E must use launchDesktop");
  assert.ok(!src.includes("electron.launch("), "E2E must not launch Electron directly");
});