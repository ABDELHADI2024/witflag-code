import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInterface } from '../src/interface.mjs';

function fakeTTY(cols = 120, rows = 30) {
  const input = new PassThrough();
  input.isTTY = true; input.setRawMode = () => {};
  let output = '';
  const out = new Writable({
    write(c, e, cb) { output += c.toString(); cb(); },
  });
  out.isTTY = true; out.columns = cols; out.rows = rows;
  return { input, out, text: () => output, lastFrame: () => output.split('\x1b[H').pop() };
}

async function waitFor(fn, label) {
  for (let i = 0; i < 250; i++) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 10));
  }
  throw Error('timeout waiting for ' + label);
}

const BEFORE = Array.from({ length: 30 }, (_, i) => `before-${String(i + 1).padStart(2, '0')}`).join('\n');
const AFTER = Array.from({ length: 30 }, (_, i) => `after-${String(i + 1).padStart(2, '0')}`).join('\n');

function codeAgent(calcPath, counter) {
  return async opts => {
    const ok = await opts.approveEdit({ path: 'calc.mjs', before: BEFORE, after: AFTER });
    if (ok) { counter.writes++; writeFileSync(calcPath, AFTER); }
    if (ok) opts.onActivity({phase:'write-confirmed', path:'calc.mjs'});
    opts.onText(ok ? 'APPLIED' : 'REFUSED');
    return { status: ok ? 'applied' : 'denied' };
  };
}

async function codeRun(answer, { scrollFirst = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-nav-'));
  const calcPath = join(dir, 'calc.mjs');
  writeFileSync(calcPath, BEFORE);
  const initial = readFileSync(calcPath);
  const counter = { writes: 0 };
  const tty = fakeTTY(120, 24);
  const run = runInterface({
    provider: 'nvidia', model: 'm1', workspace: dir, allowRead: true, allowWrite: true,
    input: tty.input, output: tty.out, agent: codeAgent(calcPath, counter),
    request: async () => { throw Error('agent injected'); },
  });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  tty.input.write('/code Corrige calc\r');
  await waitFor(() => tty.lastFrame().includes('Apply this edit?'), 'approval prompt');
  return { dir, calcPath, initial, counter, tty, run, scrollFirst };
}

test('sidebar shows session and distinguishes proposed vs modified files; ctrl+b toggles', async () => {
  const { tty, run, counter } = await codeRun('y');
  await waitFor(() => tty.lastFrame().includes('SESSION'), 'sidebar session section');
  assert.match(tty.lastFrame(), /calc\.mjs/);
  assert.match(tty.lastFrame(), /proposed/);
  assert.match(tty.lastFrame(), /FILES/);
  tty.input.write('y');
  await waitFor(() => tty.text().includes('APPLIED'), 'applied');
  assert.equal(counter.writes, 1);
  await waitFor(() => tty.lastFrame().includes('modified'), 'sidebar modified marker');
  tty.input.write('\x02'); // ctrl+b hides
  await waitFor(() => !tty.lastFrame().includes('SAVED SESSIONS'), 'sidebar hidden');
  tty.input.write('\x02'); // ctrl+b shows again
  await waitFor(() => tty.lastFrame().includes('SAVED SESSIONS'), 'sidebar shown again');
  tty.input.write('/exit\r');
  await run;
});

test('narrow terminal auto-collapses the sidebar and resize restores it', async () => {
  const tty = fakeTTY(120, 24);
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => tty.lastFrame().includes('SAVED SESSIONS'), 'wide sidebar');
  tty.out.columns = 60;
  tty.out.emit('resize');
  await waitFor(() => !tty.lastFrame().includes('SAVED SESSIONS'), 'narrow collapse');
  assert.match(tty.lastFrame(), /Ask anything|›/); // prompt stays accessible
  tty.out.columns = 120;
  tty.out.emit('resize');
  await waitFor(() => tty.lastFrame().includes('SAVED SESSIONS'), 'sidebar restored on resize');
  tty.input.write('/exit\r');
  await run;
});

test('palette preserves existing input across arrows, Esc closes, Enter runs; shortcuts shown', async () => {
  const tty = fakeTTY(80, 24);
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  tty.input.write('draft text');
  await waitFor(() => tty.lastFrame().includes('draft text'), 'draft in input');
  tty.input.write('\x10');
  await waitFor(() => tty.lastFrame().includes('Commands'), 'palette open');
  assert.match(tty.lastFrame(), /↑↓ navigate · Enter run · Esc close · ctrl\+p close/);
  tty.input.write('status');
  tty.input.write('\x1b[B'); // down
  tty.input.write('\x1b[A'); // up
  tty.input.write('\x1b'); // Esc closes, keeps draft
  await waitFor(() => tty.lastFrame().includes('draft text'), 'draft preserved after Esc');
  assert.ok(!tty.lastFrame().includes('Commands'), 'palette closed');
  tty.input.write('\x10');
  await waitFor(() => tty.lastFrame().includes('Commands'), 'palette reopened');
  tty.input.write('status\r');
  await waitFor(() => tty.text().includes('Provider: nvidia'), 'status executed from palette');
  tty.input.write('\x15/exit\r'); // ctrl+u clears the preserved draft first
  await run;
});

test('palette can quit via filtered /exit', async () => {
  const tty = fakeTTY(80, 24);
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  tty.input.write('\x10');
  await waitFor(() => tty.lastFrame().includes('Commands'), 'palette open');
  tty.input.write('exit\r');
  await run; // resolves = quit
});

test('diff panel shows path, scrolls a long diff, ignores palette/sidebar keys, n leaves bytes identical', async () => {
  const { tty, run, calcPath, initial, counter } = await codeRun('n', { scrollFirst: true });
  assert.match(tty.lastFrame(), /Diff · calc\.mjs/);
  // Protection: ctrl+p / ctrl+b must not steal the approval flow.
  tty.input.write('\x10');
  tty.input.write('\x02');
  await new Promise(r => setTimeout(r, 30));
  assert.match(tty.lastFrame(), /Apply this edit\?/);
  assert.match(tty.lastFrame(), /Diff · calc\.mjs/);
  // Scroll the long diff (30 removed + 30 added lines) to the end.
  tty.input.write('\x1b[B'.repeat(60));
  await waitFor(() => tty.lastFrame().includes('after-30'), 'scrolled to later diff lines');
  tty.input.write('n');
  await waitFor(() => tty.text().includes('REFUSED'), 'refused');
  assert.equal(counter.writes, 0);
  assert.deepEqual(readFileSync(calcPath), initial, 'bytes identical after refusal');
  tty.input.write('/exit\r');
  await run;
});

test('Esc cancels the diff with identical bytes', async () => {
  const { tty, run, calcPath, initial, counter } = await codeRun('esc');
  tty.input.write('\x1b');
  await waitFor(() => tty.text().includes('REFUSED'), 'refused via Esc');
  assert.equal(counter.writes, 0);
  assert.deepEqual(readFileSync(calcPath), initial, 'bytes identical after Esc cancel');
  tty.input.write('/exit\r');
  await run;
});

test('y applies exactly once even with extra y presses; only the expected content lands', async () => {
  const { tty, run, calcPath, counter } = await codeRun('y');
  tty.input.write('yyyy');
  await waitFor(() => tty.text().includes('APPLIED'), 'applied');
  await new Promise(r => setTimeout(r, 50));
  assert.equal(counter.writes, 1, 'exactly one write');
  assert.equal(readFileSync(calcPath, 'utf8'), AFTER);
  tty.input.write('/exit\r');
  await run;
});

test('saved sessions are listed in the sidebar and can be reopened (same provider/model only)', async () => {
  const tty = fakeTTY(120, 30);
  const saved = {
    id: 's1', provider: 'nvidia', model: 'm1',
    load: () => [],
    save: () => {},
    list: () => [
      { id: 's1', provider: 'nvidia', model: 'm1' },
      { id: 's2', provider: 'openai', model: 'm2' },
    ],
    loadById: id => id === 's1'
      ? [{ role: 'user', content: 'saved hello' }, { role: 'assistant', content: 'saved reply' }]
      : [],
  };
  const run = runInterface({
    provider: 'nvidia', model: 'm1', session: saved,
    input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => tty.lastFrame().includes('SAVED SESSIONS'), 'sidebar saved sessions');
  assert.match(tty.lastFrame(), /s1 · nvidia\/m1/);
  tty.input.write('/sessions\r');
  await waitFor(() => tty.lastFrame().includes('Saved sessions'), 'sessions dialog');
  tty.input.write('\r'); // s1 highlighted first
  await waitFor(() => tty.text().includes('Session reopened: s1'), 's1 reopened');
  assert.match(tty.text(), /saved reply/);
  tty.input.write('/sessions\r');
  await waitFor(() => tty.lastFrame().includes('Saved sessions'), 'sessions dialog again');
  tty.input.write('s2');
  tty.input.write('\r');
  await waitFor(() => tty.text().includes('restart witflag with that provider/model'), 'mismatch explained');
  tty.input.write('/exit\r');
  await run;
});

test('/sessions without a session store explains itself', async () => {
  const tty = fakeTTY(80, 24);
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  tty.input.write('/sessions\r');
  await waitFor(() => tty.text().includes('No saved-session store'), 'no store message');
  tty.input.write('/exit\r');
  await run;
});
