import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { copyToClipboard, clipboardCommand, extractCodeBlocks, assistantResponses, copyLastResponse, copyResponseAt, copyLastCodeBlock } from '../src/clipboard.mjs';
import { scrollbarGeometry, offsetForTrackRow, clampOffset, isAtBottom, parseSgrMouse } from '../src/scroll.mjs';
import { runInterface } from '../src/interface.mjs';

const fakeSpawn = (calls, status = 0) => (cmd, args, opts) => { calls.push({ cmd, args, input: opts.input }); return { status, error: null }; };

test('clipboard: exact text to platform tool, no trim/decoration', () => {
  const calls = [];
  const text = 'héllo\n  indented code\n\ntrailing\n';
  copyToClipboard(text, { platform: 'win32', spawn: fakeSpawn(calls) });
  assert.equal(calls[0].cmd, 'clip.exe');
  assert.equal(calls[0].input, text);
  copyToClipboard(text, { platform: 'darwin', spawn: fakeSpawn(calls) });
  assert.equal(calls[1].cmd, 'pbcopy');
  copyToClipboard(text, { platform: 'linux', env: { WAYLAND_DISPLAY: 'w' }, spawn: fakeSpawn(calls) });
  assert.equal(calls[2].cmd, 'wl-copy');
  copyToClipboard(text, { platform: 'linux', env: { DISPLAY: ':0' }, spawn: fakeSpawn(calls) });
  assert.equal(calls[3].cmd, 'xclip');
});

test('clipboard: failure throws (never fake Copied), missing tool throws', () => {
  assert.throws(() => copyToClipboard('x', { platform: 'win32', spawn: fakeSpawn([], 1) }), /Clipboard copy failed/);
  assert.throws(() => copyToClipboard('x', { platform: 'linux', env: {}, spawn: fakeSpawn([]) }), /Clipboard unavailable/);
  assert.equal(clipboardCommand('linux', {}), null);
});

test('clipboard helpers: responses, code blocks, last/at/code targeting', async () => {
  const msgs = [
    { role: 'user', text: 'q' },
    { role: 'assistant', text: 'first\n```js\nconst a=1;\n```' },
    { role: 'assistant', text: 'second\n```py\nprint(2)\n```\ntail' },
  ];
  assert.deepEqual(assistantResponses(msgs), [msgs[1].text, msgs[3 - 1].text].slice(0, 2).map((_, i) => msgs[i + 1].text));
  assert.deepEqual(extractCodeBlocks(msgs[1].text), ['const a=1;']);
  const calls = [];
  await copyResponseAt(msgs, 0, { platform: 'win32', spawn: fakeSpawn(calls) });
  assert.equal(calls[0].input, msgs[1].text);
  await copyLastCodeBlock(msgs, { platform: 'win32', spawn: fakeSpawn(calls) });
  assert.equal(calls[1].input, 'print(2)');
  await assert.rejects(copyLastResponse([{ role: 'user', text: 'q' }], {}), /No assistant response/);
});

test('scroll geometry: proportional thumb, clamps, track-row mapping, bottom detection', () => {
  const geo = scrollbarGeometry({ total: 100, view: 20, offset: 0 });
  assert.equal(geo.thumbTop, 0); assert.ok(geo.thumbSize >= 1 && geo.thumbSize < 20);
  assert.equal(scrollbarGeometry({ total: 100, view: 20, offset: 80 }).thumbTop, 20 - geo.thumbSize);
  assert.equal(scrollbarGeometry({ total: 10, view: 20, offset: 0 }).thumbSize, 20);
  assert.equal(clampOffset(999, 100, 20), 80);
  assert.equal(offsetForTrackRow(0, { total: 100, view: 20, offset: 40 }), 0);
  assert.ok(offsetForTrackRow(19, { total: 100, view: 20, offset: 0 }) > 40);
  assert.equal(isAtBottom(80, 100, 20), true); assert.equal(isAtBottom(0, 100, 20), false);
});

test('SGR mouse parsing: wheel, press, motion, release', () => {
  assert.deepEqual(parseSgrMouse('<64;10;5M'), { button: 64, x: 10, y: 5, release: false, wheel: true, wheelDir: -1, motion: false, left: false });
  assert.equal(parseSgrMouse('<65;10;5M').wheelDir, 1);
  assert.equal(parseSgrMouse('<0;80;5M').left, true);
  assert.equal(parseSgrMouse('<32;80;6M').motion, true);
  assert.equal(parseSgrMouse('<0;80;6m').release, true);
  assert.equal(parseSgrMouse('nope'), null);
});

// ---- TUI integration through the fake-TTY harness ----

function fakeTTY(cols = 80, rows = 24) {
  const input = new PassThrough(); input.isTTY = true; input.setRawMode = () => {};
  let output = '';
  const out = new Writable({ write(c, e, cb) { output += c.toString(); cb(); } });
  out.isTTY = true; out.columns = cols; out.rows = rows;
  return { input, out, text: () => output, lastFrame: () => output.split('\x1b[H').pop() };
}
async function waitFor(fn, label) {
  for (let i = 0; i < 300; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 10)); }
  throw Error('timeout waiting for ' + label);
}
const LONG = Array.from({ length: 60 }, (_, i) => `line-${String(i + 1).padStart(2, '0')}`).join('\n') + '\n```js\nconst z=9;\n```';

async function startChat(copied, opts = {}) {
  const tty = fakeTTY(80, 24);
  const copyImpl = opts.copyImpl ?? (async t => { copied.push(t); });
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input: tty.input, output: tty.out, copyImpl,
    request: async o => { o.onText?.(LONG); return { inputTokens: 1, outputTokens: 2 }; },
  });
  await waitFor(() => tty.text().includes('WITFLAG'), 'header');
  tty.input.write('hello\r');
  await waitFor(() => tty.lastFrame().includes('[Copy response]'), 'copy button under response');
  await waitFor(() => tty.lastFrame().includes('line-60'), 'response bottom visible (following)');
  return { tty, run };
}

test('TUI: PgUp scrolls conversation up and follow-bottom suspends (streaming-safe), /bottom resumes', async () => {
  const copied = [];
  const { tty, run } = await startChat(copied);
  // Scroll to top: first lines visible, tail hidden.
  tty.input.write('\x1b[5~'.repeat(8));
  await waitFor(() => tty.lastFrame().includes('line-01'), 'scrolled to top');
  assert.ok(!tty.lastFrame().includes('line-60'), 'tail not visible while scrolled up');
  assert.match(tty.lastFrame(), /█|│/, 'scrollbar rendered');
  tty.input.write('/bottom\r');
  await waitFor(() => tty.lastFrame().includes('line-60'), 'back at bottom');
  tty.input.write('/exit\r'); await run;
});

test('TUI: mouse wheel scrolls; scrollbar track click jumps', async () => {
  const { tty, run } = await startChat([]);
  tty.input.write('\x1b[<65;10;5M'); // wheel down at bottom: stays
  tty.input.write('\x1b[<64;10;5M'.repeat(10)); // wheel up x10
  await waitFor(() => !tty.lastFrame().includes('line-60'), 'wheel-up moved view');
  tty.input.write('\x1b[<64;10;5M');
  // Track click on last column near top (row 3) jumps toward top.
  tty.input.write('\x1b[<0;80;3M');
  await waitFor(() => tty.lastFrame().includes('line-01') || tty.lastFrame().includes('line-02'), 'track click near top');
  tty.input.write('/exit\r'); await run;
});

test('TUI: /copy and ctrl+y copy ONLY the last response exactly; /copy code copies last block', async () => {
  const copied = [];
  const { tty, run } = await startChat(copied);
  tty.input.write('\x1b[5~'.repeat(8)); // scroll away: copy must still target last response, not visible slice/conversation
  await waitFor(() => tty.lastFrame().includes('line-01'), 'scrolled up before copy');
  tty.input.write('/copy\r');
  await waitFor(() => copied.length === 1, 'copied once');
  assert.equal(copied[0], LONG);
  await waitFor(() => tty.lastFrame().includes('Copied ✓'), 'Copied shown after real copy');
  tty.input.write('/copy code\r');
  await waitFor(() => copied.length === 2, 'code copied');
  assert.equal(copied[1], 'const z=9;');
  tty.input.write('\x19'); // ctrl+y
  await waitFor(() => copied.length === 3, 'ctrl+y copied');
  assert.equal(copied[2], LONG);
  tty.input.write('/exit\r'); await run;
});

test('TUI: clipboard failure shows error and never Copied', async () => {
  const { tty, run } = await startChat([], { copyImpl: async () => { throw Error('Clipboard unavailable'); } });
  tty.input.write('/copy\r');
  await waitFor(() => tty.lastFrame().includes('Copy failed'), 'copy failure surfaced');
  assert.ok(!tty.lastFrame().includes('Copied ✓'));
  tty.input.write('/exit\r'); await run;
});
