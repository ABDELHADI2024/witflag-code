import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [prefix, harness] = process.argv.slice(2);
assert.equal(process.platform, 'win32');
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.ok(prefix && harness, 'Usage: smoke-cli-windows.mjs PREFIX HARNESS_DIR');

const require = createRequire(import.meta.url);
const { spawn } = require(resolve(harness, 'node_modules', 'node-pty'));
const profile = mkdtempSync(join(process.env.RUNNER_TEMP, 'witflag-profile-'));
const windowsEnvironment = [
  'SystemRoot', 'windir', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'USERPROFILE',
  'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramData',
  'ProgramFiles', 'ProgramFiles(x86)', 'PSModulePath',
];
const env = Object.fromEntries(windowsEnvironment.flatMap(name =>
  process.env[name] === undefined ? [] : [[name, process.env[name]]]));
env.PATH = `${prefix};${process.env.PATH}`;
const terminal = spawn(join(process.env.SystemRoot, 'System32', 'cmd.exe'), ['/d', '/c', 'witflag.cmd'], {
  cwd: profile,
  cols: 110,
  rows: 30,
  useConpty: true,
  env,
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
  console.error('Windows pseudoconsole did not finish within 105 seconds.');
  process.exit(1);
}, 105_000);

let passed = false;
let testKey = '';
try {
  await waitFor(() => output.includes('Select provider'), 'provider picker');
  terminal.write('nvidia\\r');
  await waitFor(() => output.includes('No API key stored for nvidia yet'), 'masked login prompt');
  output = '';
  terminal.write('\\x1b');
  await waitFor(() => output.includes('Login cancelled'), 'return to the prompt');
  terminal.write('/login nvidia\\r');
  await waitFor(() => output.includes('Enter the API key for nvidia'), 'explicit login');
  testKey = 'nvapi-' + randomBytes(6).toString('hex');
  for (const character of testKey) {
    terminal.write(character);
    await delay(60);
  }
  terminal.write('\\r');
  await waitFor(() => output.includes('Credential stored for nvidia') || output.includes('Invalid credential'), 'vault response');
  assert.ok(!output.includes('Invalid credential'), 'The installed TUI did not store the test value');
  assert.ok(!output.includes(testKey), 'The disposable value appeared in the terminal');
  // After storing the key the interface discovers models automatically.
  await waitFor(() => output.includes('Select model') || output.includes('Model discovery'), 'automatic model discovery');
  terminal.write('\\x1b');
  await delay(300);
  terminal.write('/exit\\r');
  await waitFor(() => exit !== undefined, 'exit');
  assert.equal(exit.exitCode, 0);
  passed = true;
} catch (error) {
  console.error(error.message);
  const diagnostic = testKey ? output.replaceAll(testKey, '[REDACTED]') : output;
  console.error('Sanitized ConPTY tail:', diagnostic.slice(-12000));
} finally {
  if (exit) rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  else terminal.kill();
  clearTimeout(watchdog);
}
if (passed) {
  console.log('Windows ConPTY: provider picker, masked DPAPI login, automatic model discovery, and /exit passed.');
}
// The native terminal may still hold open a worker after the child exits.
process.exit(passed ? 0 : 1);
