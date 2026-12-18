// Shared Electron launch configuration for every Desktop test harness
// (Mission 07, M07-ELECTRON-002).
//
// Windows root cause: fileURLToPath(new URL("../", import.meta.url)) yields a
// path with a trailing separator ("C:\...\apps\desktop\"). Passed as the
// application argument, the trailing backslash escapes the closing quote of
// the Win32 command line and Electron never completes Playwright's handshake
// (launch timeout, or "Process failed to launch"). resolve() strips the
// trailing separator on every platform, which is the exact configuration
// validated by the Mission 07 diagnostic matrix (case A: normalized args +
// normalized cwd → OK).
//
// Rules encoded here:
// - paths are always normalized with resolve();
// - arguments stay separate array entries; no manual quoting;
// - --user-data-dir is passed as a single switch argument;
// - callers must close the app in a finally block (closeDesktop helper).
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";

/** Absolute, normalized path of the desktop app directory (no trailing separator). */
export function desktopDir() {
  return resolve(fileURLToPath(new URL("../", import.meta.url)));
}

/**
 * Launch the Desktop app. userDataDir must be an absolute path (a temporary
 * profile is recommended so tests never touch the developer's real profile).
 * Returns the Playwright ElectronApplication; close it with closeDesktop().
 */
export function launchDesktop({ userDataDir, timeout = 30000, extraArgs = [], env } = {}) {
  const desktop = desktopDir();
  if (!userDataDir) throw Error("launchDesktop requires an isolated userDataDir");
  return electron.launch({
    args: [...extraArgs, `--user-data-dir=${userDataDir}`, desktop],
    cwd: desktop,
    timeout,
    ...(env ? { env: { ...process.env, ...env } } : {}),
  });
}

/** Close an ElectronApplication, tolerating an already-dead process. */
export async function closeDesktop(app) {
  if (!app) return;
  try { await app.close(); } catch { /* process already exited */ }
}