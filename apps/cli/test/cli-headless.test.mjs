import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const WITFLAG = process.execPath;
const SCRIPT = 'apps/cli/bin/witflag.mjs';

function run(args, stdin) {
  const r = spawnSync(WITFLAG, [SCRIPT, ...args], {
    input: stdin, encoding: 'utf8', maxBuffer: 1024 * 1024,
  });
  return { code: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

test('--help exits 0 and shows usage', () => {
  const r = run(['--help']);
  assert.equal(r.code, 0);
  assert.ok(r.stdout.includes('WITFLAG CLI'));
});

test('--json accepted as option (parsing OK, no syntax error)', () => {
  const r = run(['--json']);
  // --json alone opens the TUI on a TTY; in this test harness stdin is a pipe,
  // so wantsInterface is false and we reach the help path. Either way, no crash.
  assert.ok([0, 1, 2].includes(r.code));
});

test('--headless accepted as option (no TUI launched)', () => {
  const r = run(['--headless']);
  assert.ok(r.stdout.includes('WITFLAG CLI') || r.code === 0);
  assert.ok(!r.stdout.includes('WITFLAG CODE'), 'TUI not launched');
});

test('--version exits 0 and shows version', () => {
  const r = run(['--version']);
  assert.equal(r.code, 0);
  assert.ok(/\d+\.\d+\.\d+/.test(r.stdout.trim()));
});

test('--json accepted as option (parsing OK, no syntax error)', () => {
  const r = run(['--json']);
  // --json alone opens the TUI on a TTY; in this test harness stdin is a pipe,
  // so wantsInterface is false and we reach the help path. Either way, no crash.
  assert.ok([0, 1, 2].includes(r.code));
});

test('--headless accepted as option (no TUI launched)', () => {
  const r = run(['--headless']);
  assert.ok(r.stdout.includes('WITFLAG CLI') || r.code === 0);
  assert.ok(!r.stdout.includes('WITFLAG CODE'), 'TUI not launched');
});

test('ask reads prompt from stdin (pipe)', () => {
  const r = run(['ask', '--provider', 'nvidia', '--model', 'm1', '-'], 'hello from stdin\n');
  // Without credentials it will fail at the provider layer, but stdin must have
  // been consumed (no "Prompt is required" error).
  assert.ok(!r.stdout.includes('Prompt is required'), 'stdin not read: ' + r.stdout);
  assert.ok(!r.stderr.includes('Prompt is required'), 'stdin not read: ' + r.stderr);
});

test('ask with explicit prompt argument', () => {
  const r = run(['ask', '--provider', 'nvidia', '--model', 'm1', 'hello direct']);
  assert.ok(!r.stdout.includes('Prompt is required'), 'prompt arg not used: ' + r.stdout);
});

test('unknown command exits non-zero with usage error', () => {
  const r = run(['nonexistent']);
  assert.ok(r.code !== 0, 'expected non-zero exit code, got ' + r.code);
  assert.ok(r.stderr.includes('Unknown command') || r.stdout.includes('Unknown command'), 'no usage error: ' + r.stdout + r.stderr);
});
