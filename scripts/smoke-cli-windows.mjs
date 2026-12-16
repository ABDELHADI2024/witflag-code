import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [prefix, harness] = process.argv.slice(2);
assert.equal(process.platform, 'win32');
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted', 'Disposable Windows runner required');
assert.ok(prefix && harness, 'Usage: smoke-cli-windows.mjs PREFIX HARNESS_DIR');

const require = createRequire(import.meta.url);
const { spawn } = require(resolve(harness, 'node_modules', 'node-pty'));
const profile = mkdtempSync(join(process.env.RUNNER_TEMP, 'witflag-profile-'));
const terminal = spawn(join(process.env.SystemRoot, 'System32', 'cmd.exe'), ['/d', '/c', 'witflag.cmd'], {
  cwd: profile,
  cols: 110,
  rows: 30,
  useConpty: true,
  env: {
    SystemRoot: process.env.SystemRoot,
    PATH: `${prefix};${process.env.PATH}`,
    PATHEXT: process.env.PATHEXT,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    USERPROFILE: process.env.USERPROFILE,
    APPDATA: process.env.APPDATA,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
  },
});

let output = '';
let exit;
terminal.onData(chunk => { output = (output + chunk).slice(-64_000); });
terminal.onExit(event => { exit = event; });

async function waitFor(check, label) {
  const deadline = Date.now() + 25_000;
  while (!check()) {
    if (exit || Date.now() >= deadline) {
      throw Error(`Timed out or exited while waiting for ${label} (exit code: ${exit?.exitCode ?? 'running'})`);
    }
    await delay(50);
  }
}

const watchdog = setTimeout(() => {
  console.error('Windows pseudoconsole did not finish within 100 seconds.');
  process.exit(1);
}, 100_000);

const keyMarker = 'witflag-smoke-key-';
const testKey = keyMarker + randomUUID();
let passed = false;
try {
  await waitFor(() => output.includes('Select model') && output.includes('nvidia/nemotron'), 'model picker');
  terminal.write('\r');
  await waitFor(() => output.includes('No API key stored for nvidia yet'), 'masked login prompt');
  output = '';
  terminal.write('\x1b');
  await waitFor(() => output.includes('Login cancelled'), 'return to the prompt');
  terminal.write('/login nvidia\r');
  await waitFor(() => output.includes('Enter the API key for nvidia'), 'explicit masked login');
  terminal.write(testKey + '\r');
  await waitFor(() => output.includes('Credential stored for nvidia') || output.includes('Invalid credential'), 'vault write');
  assert.ok(!output.includes('Invalid credential'), 'The native vault rejected the disposable key');
  assert.ok(!output.includes(keyMarker), 'Credential input appeared in the terminal');
  terminal.write('/exit\r');
  await waitFor(() => exit !== undefined, 'exit');
  assert.equal(exit.exitCode, 0);
  passed = true;
} catch (error) {
  console.error(error.message);
} finally {
  if (exit) rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  else terminal.kill();
  clearTimeout(watchdog);
}
if (passed) {
  console.log('Windows ConPTY: model picker, masked login, DPAPI write, and /exit passed.');
}
// The native terminal may still hold open a worker after the child exits.
process.exit(passed ? 0 : 1);
