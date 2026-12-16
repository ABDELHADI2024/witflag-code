import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInterface } from '../src/interface.mjs';

function fakeTTY(cols = 120, rows = 24) {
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

const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
const homeVisible = frame => / {10,}.*WITFLAG/s.test(frame);

test('home, palette, diff and message view stay distinct after integrating #7 and #8', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'witflag-integration-'));
  const calcPath = join(dir, 'calc.mjs');
  writeFileSync(calcPath, 'return a - b;');
  const tty = fakeTTY(120, 24);
  const run = runInterface({
    provider: 'nvidia', model: 'm1', workspace: dir, allowRead: true, allowWrite: true,
    input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
    agent: async opts => {
      const ok = await opts.approveEdit({ path: 'calc.mjs', before: 'return a - b;', after: 'return a + b;' });
      if (ok) writeFileSync(calcPath, 'return a + b;');
      if (ok) opts.onActivity({phase:'write-confirmed', path:'calc.mjs'});
      opts.onText(ok ? 'APPLIED' : 'REFUSED');
      return { status: ok ? 'applied' : 'denied' };
    },
  });
  await waitFor(() => homeVisible(tty.lastFrame()), 'home wordmark');
  assert.match(tty.lastFrame(), /ctrl\+b sidebar/);
  assert.match(tty.lastFrame(), /nvidia\/m1/);
  tty.input.write('\x10');
  await waitFor(() => tty.lastFrame().includes('Commands'), 'palette');
  tty.input.write('status\r');
  await waitFor(() => tty.text().includes('Provider: nvidia'), 'palette status');
  assert.ok(!homeVisible(tty.lastFrame()), 'home yields to message view after a command');
  tty.input.write('/code Corrige calc\r');
  await waitFor(() => tty.lastFrame().includes('Apply this edit?'), 'approval prompt');
  assert.match(tty.lastFrame(), /Diff · calc\.mjs/);
  assert.match(tty.lastFrame(), /scroll diff/);
  tty.input.write('y');
  await waitFor(() => tty.text().includes('APPLIED'), 'approved');
  assert.ok(!homeVisible(tty.lastFrame()), 'closing the diff returns to message view, not home');
  assert.match(tty.lastFrame(), /modified/);
  assert.equal(readFileSync(calcPath, 'utf8'), 'return a + b;');
  tty.input.write('/exit\r');
  await run;
});

test('footer stays inside a narrow terminal while the wide header shortens the workspace', async () => {
  const tty = fakeTTY(40, 24);
  const workspace = 'C:\\Users\\A\\AppData\\Local\\Temp\\opencode\\recette-merge\\demo2';
  const run = runInterface({
    provider: 'nvidia', model: 'm1', workspace,
    input: tty.input, output: tty.out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => tty.lastFrame().includes('WITFLAG'), 'header');
  const line = strip(tty.lastFrame()).split('\r\n')
    .find(l => l.includes('nvidia/m1') && /ctrl\+p commands|esc interrupt|y approve/.test(l));
  assert.ok(line, 'footer keeps provider/model and a usable hint');
  assert.ok(strip(line).length <= 40, 'footer fits the narrow width');
  tty.out.columns = 120;
  tty.out.emit('resize');
  await waitFor(() => tty.lastFrame().includes('SAVED SESSIONS'), 'sidebar restored');
  assert.match(tty.lastFrame(), /…\//);
  assert.ok(!tty.lastFrame().includes('recette-merge'), 'workspace path shortened in the header');
  assert.match(tty.lastFrame(), /ctrl\+b sidebar/);
  tty.input.write('/exit\r');
  await run;
});
