import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { classifyHttp } from '../../../packages/providers/src/availability.ts';
import { runInterface, wrapText, shortWorkspace } from '../src/interface.mjs';

function fakeTTY() {
  const input = new PassThrough();
  input.isTTY = true; input.setRawMode = () => {};
  let output = '';
  const out = new Writable({
    write(c, e, cb) { output += c.toString(); cb(); },
  });
  out.isTTY = true; out.columns = 80; out.rows = 24;
  return { input, out, text: () => output };
}

async function waitFor(fn, label) {
  for (let i = 0; i < 1500; i++) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 10));
  }
  throw Error('timeout waiting for ' + label);
}

test('shortWorkspace keeps long paths short for the header', () => {
  assert.equal(shortWorkspace('C:\\demo'), 'C:\\demo');
  const s = shortWorkspace('C:\\Users\\A\\AppData\\Local\\Temp\\opencode\\recette-merge\\demo2');
  assert.ok(s.startsWith('…/'));
  assert.ok(s.length <= 27);
  assert.ok(s.includes('demo2'));
});

test('home screen shows the centered wordmark before any conversation', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', workspace: 'C:\\Users\\A\\AppData\\Local\\Temp\\opencode\\recette-merge\\demo2',
    input, output: out,
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  // home blocks are centered: logo line is indented in the captured frame
  assert.match(text(), / {10,}.*WITFLAG/s);
  assert.ok(!text().includes('recette-merge'), 'long workspace path must be shortened');
  input.write('hi\r');
  await waitFor(() => text().includes('READY'), 'answer');
  input.write('/exit\r');
  await run;
});

test('wrapText wraps long lines', () => {
  assert.deepEqual(wrapText('aaa bbb ccc', 7), ['aaa bbb', 'ccc']);
});

test('fullscreen interface chats with streaming and exits on /exit', async () => {
  const { input, out, text } = fakeTTY();
  const seen = [];
  const run = runInterface({
    provider: 'nvidia', model: 'nvidia/nemotron-3.5-bolt-e4b',
    input, output: out,
    request: async r => { seen.push(r.prompt); r.onText('REA'); r.onText('DY'); return { inputTokens: 3, outputTokens: 1 }; },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('hello\r');
  await waitFor(() => text().includes('READY'), 'streamed answer');
  assert.deepEqual(seen, ['hello']);
  assert.match(text(), /you/);
  input.write('/exit\r');
  await run;
});

test('masked login stores the secret without ever rendering it', async () => {
  const { input, out, text } = fakeTTY();
  let stored = null;
  const run = runInterface({
    provider: 'nvidia', model: 'm', input, output: out,
    storeSecret: async (p, s) => { stored = { p, s }; },
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/login nvidia\r');
  await waitFor(() => text().includes('masked'), 'login prompt');
  input.write('nvapi-supersecret-42\r');
  await waitFor(() => stored, 'secret stored');
  assert.equal(stored.p, 'nvidia');
  assert.equal(stored.s, 'nvapi-supersecret-42');
  assert.ok(!text().includes('nvapi-supersecret-42'), 'secret must never be rendered');
  assert.ok(!text().includes('supersecret'), 'secret fragment must never be rendered');
  input.write('/exit\r');
  await run;
});

test('code mode shows the diff and applies only after keyboard approval', async () => {
  const { input, out, text } = fakeTTY();
  for (const [key, word] of [['y', 'APPLIED'], ['n', 'REFUSED']]) {
    const run = runInterface({
      provider: 'nvidia', model: 'm', workspace: '.', allowRead: true, allowWrite: true,
      input, output: out,
      request: async () => { throw Error('agent injected'); },
      agent: async opts => {
        const ok = await opts.approveEdit({ path: 'calc.mjs', before: 'return a - b;', after: 'return a + b;' });
        if (ok) opts.onActivity({phase:'write-confirmed', path:'calc.mjs'});
        opts.onText(ok ? 'APPLIED' : 'REFUSED');
        return { status: ok ? 'applied' : 'denied' };
      },
    });
    await waitFor(() => text().includes('WITFLAG'), 'header');
    input.write('/code Corrige calc\r');
    await waitFor(() => text().includes('Apply this edit?'), 'approval prompt');
    assert.match(text(), /return a \+ b/);
    input.write(key);
    await waitFor(() => text().includes(word), word);
    if (key === 'y') { await waitFor(() => text().includes('applied after your approval'), 'applied summary'); assert.match(text(), /1 change\(s\) applied after your approval/); }
    else { await waitFor(() => text().includes('refused — no file was modified'), 'refused summary'); assert.match(text(), /1 change\(s\) refused — no file was modified/); }
    input.write('/exit\r');
    await run;
    // fresh streams would be cleaner; reuse works because alt-screen exit is only bytes
    input.removeAllListeners();
  }
});

test('model picker selects with arrow keys', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    hasCredential: async () => true,
    discover: async () => ({ models: ['m1', 'm2', 'm3'] }),
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/models\r');
  await waitFor(() => text().includes('Select model'), 'picker');
  input.write('\x1b[B');
  input.write('\r');
  await waitFor(() => text().includes('Model: m2'), 'selected model');
  input.write('/exit\r');
  await run;
});

test('/models with trailing words still opens the picker (first-token parsing)', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    discover: async () => ({ models: ['m1', 'm2'] }),
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/models selecteur\r');
  await waitFor(() => text().includes('Select model'), 'picker after trailing words');
  input.write('\x1b'); // Esc closes dialog
  input.write('/exit\r');
  await run;
});

test('without a key, /models shows verified nvidia candidates instead of failing', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    hasCredential: async () => true,
    discover: async () => { throw Error('Set NVIDIA_API_KEY in your environment or configure a secure credential vault'); },
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/models\r');
  await waitFor(() => text().includes('Select model'), 'fallback picker');
  assert.match(text(), /nemotron-3-ultra-550b-a55b/);
  assert.match(text(), /Showing verified nvidia candidates/);
  input.write('\r'); // select highlighted (ultra is first; none matches m1 so idx 0)
  await waitFor(() => text().includes('Model: nvidia/nemotron-3-ultra-550b-a55b'), 'fallback selection');
  input.write('/exit\r');
  await run;
});

test('discovery without a key asks for it (masked) for any provider', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'openai', model: 'm1', input, output: out,
    discover: async () => { throw Error('Set OPENAI_API_KEY in your environment or configure a secure credential vault'); },
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/models\r');
  await waitFor(() => text().includes('Enter API key for openai (masked)'), 'masked key prompt');
  assert.match(text(), /No API key stored for openai/);
  input.write('\x1b');
  await waitFor(() => text().includes('Login cancelled'), 'login cancelled');
  input.write('/exit\r');
  await run;
});

test('ctrl+p opens the command palette and runs the selection', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('\x10');
  await waitFor(() => text().includes('Commands'), 'palette');
  input.write('status');
  await waitFor(() => text().includes('/status'), 'filtered palette');
  input.write('\r');
  await waitFor(() => text().includes('Provider: nvidia'), 'status executed');
  input.write('/exit\r');
  await run;
});

test('choosing a model without a stored key immediately asks for the key (masked)', async () => {
  const { input, out, text } = fakeTTY();
  let stored = null;
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    hasCredential: async () => false,
    storeSecret: async (p, s) => { stored = { p, s }; },
    discover: async () => ({ models: ['m1', 'm2'] }),
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/models\r');
  await waitFor(() => text().includes('Select model'), 'picker');
  input.write('\r');
  await waitFor(() => text().includes('Model: m1'), 'model selected');
  await waitFor(() => text().includes('No API key stored for nvidia yet'), 'login prompt right after selection');
  input.write('nvapi-chosen-model-key\r');
  await waitFor(() => stored, 'key stored');
  assert.equal(stored.s, 'nvapi-chosen-model-key');
  assert.ok(!text().includes('nvapi-chosen-model-key'));
  input.write('/exit\r');
  await run;
});

test('picker filters models by typed text', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    hasCredential: async () => true,
    discover: async () => ({ models: ['alpha-1', 'beta-2', 'alpha-3'] }),
    request: async () => { throw Error('unused'); },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/models\r');
  await waitFor(() => text().includes('Select model'), 'picker');
  input.write('alpha');
  input.write('\x1b[B');
  input.write('\r');
  await waitFor(() => text().includes('Model: alpha-3'), 'filtered selection');
  input.write('/exit\r');
  await run;
});

test('refuses a non-TTY terminal', async () => {
  const { input, out } = fakeTTY();
  input.isTTY = false;
  await assert.rejects(runInterface({ provider: 'nvidia', model: 'm', input, output: out }), /Interactive terminal/);
});

test('first launch offers model selection and waits for a choice before sending', async () => {
  const { input, out, text } = fakeTTY();
  const requests = [];
  const selections = [];
  const run = runInterface({
    provider: 'nvidia', input, output: out,
    discover: async () => ({ models: ['nvidia/example'] }),
    hasCredential: async () => true,
    onModelSelected: async (...choice) => { selections.push(choice); },
    request: async ({ model, onText }) => { requests.push(model); onText('READY'); },
  });
  try {
    await waitFor(() => text().includes('nvidia/example'), 'initial picker');
    input.write('\x1b');
    input.write('hello\r');
    await waitFor(() => text().includes('Choose a model with /models first'), 'selection required');
    assert.deepEqual(requests, []);
    input.write('/models\r');
    await waitFor(() => text().slice(text().lastIndexOf('Discovering models')).includes('nvidia/example'), 'reopened picker');
    input.write('\r');
    await waitFor(() => selections.length === 1, 'saved selection');
    input.write('hello\r');
    await waitFor(() => text().includes('READY'), 'answer');
    assert.deepEqual(requests, ['nvidia/example']);
    assert.deepEqual(selections, [['nvidia', 'nvidia/example']]);
  } finally {
    input.end();
    await run;
  }
});

test('provider failures show safe HTTP details and do not save a failed turn', async () => {
  const { input, out, text } = fakeTTY();
  const saves = [];
  const run = runInterface({
    provider: 'nvidia', model: 'existing', input, output: out,
    session: { load: () => [], save: value => saves.push(value) },
    discover: async () => assert.fail('configured model must bypass discovery'),
    request: async ({ model }) => {
      assert.equal(model, 'existing');
      throw classifyHttp(503, null, 0, '{"detail":"private-example"}');
    },
  });
  try {
    input.write('hello\r');
    await waitFor(() => text().includes('HTTP 503'), 'provider status');
    assert.match(text(), /Service unavailable; history unchanged/);
    assert.doesNotMatch(text(), /private-example/);
    assert.deepEqual(saves, []);
  } finally {
    input.end();
    await run;
  }
});

test('cancelling a pending request leaves session history unchanged', async () => {
  const { input, out, text } = fakeTTY();
  const saves = [];
  let started = false;
  const run = runInterface({
    provider: 'nvidia', model: 'existing', input, output: out,
    session: { load: () => [], save: value => saves.push(value) },
    request: ({ signal }) => new Promise((resolve, reject) => {
      started = true;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  try {
    input.write('hello\r');
    await waitFor(() => started, 'pending request');
    input.write('\x1b');
    await waitFor(() => text().includes('Request cancelled; history unchanged'), 'cancellation');
    assert.deepEqual(saves, []);
  } finally {
    input.end();
    await run;
  }
});

test('a delayed credential check leaves the active provider and draft alone', async () => {
  const { input, out, text } = fakeTTY();
  const credential = Promise.withResolvers();
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    hasCredential: () => credential.promise,
    discover: async () => ({ models: ['m2'] }),
    request: async r => {
      r.onText(`Received ${r.prompt} on ${r.provider}`);
      return { inputTokens: 1, outputTokens: 1 };
    },
  });
  try {
    input.write('/models\r');
    await waitFor(() => text().includes('Select model'), 'picker');
    input.write('\r');
    await waitFor(() => text().includes('Model: m2'), 'selection');
    input.write('/provider ollama local-model\rMy draft');
    await waitFor(() => text().includes('My draft'), 'draft');
    credential.resolve(false);
    await new Promise(resolve => setImmediate(resolve));
    assert.doesNotMatch(text(), /No API key stored for ollama/);
    input.write('\r');
    await waitFor(() => text().includes('Received My draft on ollama'), 'draft preserved');
  } finally {
    input.end();
    await run;
  }
});

test('masked login distinguishes invalid input from a native vault failure', async () => {
  const { input, out, text } = fakeTTY();
  const key = 'disposable-key-1234';
  let attempts = 0;
  const run = runInterface({
    provider: 'nvidia', model: 'm1', input, output: out,
    storeSecret: async () => {
      attempts++;
      throw Error('Vault failed for ' + key);
    },
    request: async () => { throw Error('unused'); },
  });
  try {
    input.write('/login nvidia\r\r');
    await waitFor(() => text().includes('Invalid credential'), 'invalid input message');
    assert.equal(attempts, 0);
    input.write('/login nvidia\r' + key + '\r');
    await waitFor(() => text().includes('Could not store the credential in the native vault'), 'vault failure message');
    assert.equal(attempts, 1);
    assert.ok(!text().includes(key), 'Neither the credential nor the vault error should be rendered');
  } finally {
    input.end();
    await run;
  }
});



const R = String.fromCharCode(13);
const ESC = String.fromCharCode(27);
const BS = String.fromCharCode(92);

test('first launch without a saved provider opens the provider picker', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: undefined, model: undefined, workspace: 'C:' + BS + BS + 'demo',
    input, output: out,
    hasCredential: async () => false,
    storeSecret: async () => {},
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => text().includes('Select provider'), 'provider picker');
  assert.match(text(), /nvidia/);
  input.write('nv' + R);
  await waitFor(() => text().includes('Enter API key for nvidia (masked)'), 'masked key prompt');
  input.write('nvapi-supersecret-42' + R);
  await waitFor(() => text().includes('Select model'), 'auto model discovery');
  input.write(ESC);
  input.write('/exit' + R);
  await run;
});

test('choosing a provider with a stored key skips the key prompt and lists models', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: undefined, model: undefined, workspace: 'C:' + BS + BS + 'demo',
    input, output: out,
    hasCredential: async p => p === 'nvidia',
    discover: async () => ({ models: ['nvidia/nemotron-live-1', 'nvidia/nemotron-live-2'] }),
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => text().includes('Select provider'), 'provider picker');
  input.write('nvidia' + R); // filter + choose nvidia
  await waitFor(() => text().includes('nemotron-live-1'), 'live model picker');
  assert.ok(!text().includes('Enter API key'), 'no key prompt when key already stored');
  input.write(ESC);
  input.write('/exit' + R);
  await run;
});

test('slow chat shows progress and explains a timeout without saving a turn', async t => {
  const deadline = new AbortController();
  t.mock.method(AbortSignal, 'timeout', () => deadline.signal);
  const { input, out, text } = fakeTTY();
  const saves = [];
  const run = runInterface({
    provider: 'nvidia', model: 'existing', input, output: out,
    session: { load: () => [], save: value => saves.push(value) },
    request: ({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  try {
    input.write('HI\r');
    await waitFor(() => text().includes('Waiting for nvidia'), 'provider feedback');
    assert.match(text(), /120s · Esc to cancel/);
    deadline.abort();
    await waitFor(() => text().includes('No complete response after 120s'), 'timeout');
    assert.match(text(), /\/models/);
    assert.deepEqual(saves, []);
  } finally {
    deadline.abort();
    input.end();
    await run;
  }
});


test('/connect stores a replacement key and validates the live connection', async () => {
  const { input, out, text } = fakeTTY();
  let from = 0;
  const recent = () => text().slice(from);
  const stored = [];
  const run = runInterface({
    provider: 'nvidia', model: 'nvidia/nemotron-3.5-bolt-e4b', workspace: 'C:' + BS + BS + 'demo',
    input, output: out,
    storeSecret: async (p, secret) => { stored.push([p, secret]); },
    discover: async () => ({ models: ['nvidia/live-model-1', 'nvidia/live-model-2', 'nvidia/live-model-3'] }),
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => recent().includes('WITFLAG'), 'header');
  from = text().length;
  input.write('/connect nvidia' + R);
  await waitFor(() => recent().includes('A new key replaces'), 'replace hint');
  from = text().length;
  input.write('nvapi-first-key-111' + R);
  await waitFor(() => recent().includes('Connection validated for nvidia'), 'connection validated');
  assert.match(text(), /3 models available/);
  await waitFor(() => recent().includes('Select model'), 'model picker after connect');
  from = text().length;
  input.write(ESC);
  // second /connect: the new key replaces the old one without PowerShell
  from = text().length;
  input.write('/connect nvidia' + R);
  await waitFor(() => recent().includes('A new key replaces'), 'second replace hint');
  from = text().length;
  input.write('nvapi-second-key-222' + R);
  await waitFor(() => recent().includes('Connection validated for nvidia'), 'second validation');
  assert.equal(stored.length, 2);
  assert.equal(stored[1][1], 'nvapi-second-key-222');
  assert.ok(!text().includes('nvapi-first-key-111') && !text().includes('nvapi-second-key-222'), 'keys must never render');
  await waitFor(() => recent().includes('Select model'), 'picker ready after second connect');
  input.write(ESC);
  input.write('/exit' + R);
  await run;
});

test('/connect reports a failed connection without leaking the key', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'nvidia/nemotron-3.5-bolt-e4b', workspace: 'C:' + BS + BS + 'demo',
    input, output: out,
    storeSecret: async () => {},
    discover: async () => { throw new Error('Model discovery HTTP 401 with nvapi-leaked-value inside'); },
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/connect nvidia' + R);
  await waitFor(() => text().includes('A new key replaces'), 'replace hint');
  input.write('nvapi-rejected-key-333' + R);
  await waitFor(() => text().includes('Connection test failed'), 'failure reported');
  assert.match(text(), /\/connect nvidia/);
  assert.ok(!text().includes('nvapi-rejected-key-333'), 'the rejected key must not render');
  input.write('/exit' + R);
  await run;
});

test('/connect without argument picks any provider, asks its key, then discovers models', async () => {
  const { input, out, text } = fakeTTY();
  let from = 0;
  const recent = () => text().slice(from);
  const stored = [];
  const run = runInterface({
    provider: 'nvidia', model: 'existing', workspace: 'C:' + BS + BS + 'demo',
    input, output: out,
    storeSecret: async (p, secret) => { stored.push([p, secret]); },
    discover: async p => ({ models: p === 'openai' ? ['gpt-test-1', 'gpt-test-2'] : ['other-model'] }),
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => recent().includes('WITFLAG'), 'header');
  from = text().length;
  input.write('/connect' + R);
  await waitFor(() => recent().includes('Select provider'), 'connect provider picker');
  from = text().length;
  input.write('openai' + R);
  await waitFor(() => recent().includes('enter API key (masked)'), 'masked key prompt');
  from = text().length;
  input.write('sk-openai-test-999' + R);
  await waitFor(() => recent().includes('Connection validated for openai'), 'connection validated');
  assert.match(recent(), /2 models available/);
  await waitFor(() => recent().includes('Select model'), 'model picker after connect');
  assert.deepEqual(stored, [['openai', 'sk-openai-test-999']]);
  assert.ok(!text().includes('sk-openai-test-999'), 'key must never render');
  input.write(ESC);
  input.write('/exit' + R);
  await run;
});

test('/status distinguishes key, connection, models and inference states', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'existing', workspace: 'C:' + BS + BS + 'demo',
    input, output: out,
    request: async r => { r.onText('READY'); return { inputTokens: 1, outputTokens: 1 }; },
  });
  await waitFor(() => text().includes('WITFLAG'), 'header');
  input.write('/status' + R);
  await waitFor(() => text().includes('Inference: not exercised yet'), 'status states');
  assert.match(text(), /Connection: untested/);
  input.write('hello' + R);
  await waitFor(() => text().includes('READY'), 'answer');
  input.write('/status' + R);
  await waitFor(() => text().includes('Inference: operational'), 'inference state');
  assert.match(text(), /Connection: validated/);
  input.write('/exit' + R);
  await run;
});

test('approval without a completed write never counts as a change', async () => {
  const { input, out, text } = fakeTTY();
  const run = runInterface({
    provider: 'nvidia', model: 'm', workspace: '.', allowRead: true, allowWrite: true,
    input, output: out,
    agent: async opts => {
      await opts.approveEdit({path:'a.txt', before:'a', after:'b'});
      return {status:'draft'};
    }
  });
  try {
    input.write('/code edit\r');
    await waitFor(() => text().includes('Apply this edit?'), 'approval');
    input.write('y');
    await waitFor(() => text().includes('Agent finished:'), 'summary');
    assert.doesNotMatch(text(), /1 change\(s\) applied/);
  } finally {
    input.end();
    await run;
  }
});

test('plan and review reject model writes, chat has no tools', async () => {
  const { input, out, text } = fakeTTY();
  const seen = [];
  const run = runInterface({
    provider: 'nvidia', model: 'm', workspace: '.', allowRead: true, allowWrite: true,
    allowTerminal:true, allowBrowser:true, mcpProfile:{executable:process.execPath,args:[]},
    input, output: out,
    request: async r => {
      seen.push(r);
      if (r.tools) r.onToolCall({ id:'write', name:'create_file',
        argumentsJson:'{"name":"denied.txt","content":"blocked"}' });
      else r.onText('chat reply');
    }
  });
  try {
    for (const mode of ['plan', 'review']) {
      const count = seen.length;
      input.write('/' + mode + ' inspect\r');
      await waitFor(() => seen.length === count + 1, mode);
      await new Promise(resolve => setImmediate(resolve));
      const names = seen.at(-1).tools.map(t => t.function.name);
      assert.ok(names.includes('read_file'));
      assert.ok(!names.some(name => ['run_terminal','inspect_page','call_mcp'].includes(name)));
      assert.ok(!names.includes('create_file') && !names.includes('propose_edit'));
      assert.ok(!text().includes('Apply this edit?'));
    }
    input.write('/chat\rhello\r');
    await waitFor(() => seen.length === 3, 'chat mode');
    assert.equal(seen.at(-1).prompt, 'hello');
    assert.equal(seen.at(-1).tools, undefined);
  } finally {
    input.end();
    await run;
  }
});

test('plan is handed to build explicitly and clear discards it', async () => {
  const { input, out, text } = fakeTTY();
  const calls = [];
  const run = runInterface({
    provider:'nvidia', model:'m', workspace:'.', allowRead:true, allowWrite:true,
    input, output:out, agent:async opts => {
      calls.push(opts);
      opts.onText('Step one: inspect totals');
      return {status:'draft'};
    }
  });
  try {
    input.write('/plan\rcheck totals\r');
    await waitFor(() => calls.length === 1, 'plan');
    assert.equal(calls[0].approveEdit, undefined);
    input.write('/build --plan\r');
    await waitFor(() => calls.length === 2, 'build');
    assert.match(calls[1].goal, /Step one: inspect totals/);
    assert.equal(typeof calls[1].approveEdit, 'function');
    for (const key of ['approveTerminal','approveBrowser','approveMcp','mcpProfile']) assert.equal(calls[1][key], undefined);
    input.write('/clear\r/build --plan\r');
    await waitFor(() => text().includes('No saved plan'), 'cleared');
    assert.equal(calls.length, 2);
  } finally {
    input.end();
    await run;
  }
});

test('palette opens review with read access only and build checks write access', async () => {
  const { input, out, text } = fakeTTY();
  const calls = [];
  const run = runInterface({
    provider:'nvidia', model:'m', workspace:'.', allowRead:true,
    input, output:out, agent:async opts => { calls.push(opts); opts.onText('reviewed'); }
  });
  try {
    input.write('\x10/review\r');
    await waitFor(() => text().includes('Mode: Review'), 'palette');
    input.write('inspect\r');
    await waitFor(() => calls.length === 1, 'review');
    assert.equal(calls[0].approveCreate, undefined);
    input.write('/build write\r');
    await waitFor(() => text().includes('--allow-write'), 'write guard');
    assert.equal(calls.length, 1);
  } finally {
    input.end();
    await run;
  }
});

test('Build runs one approved terminal request and returns its output to the model', async () => {
  const { input, out, text } = fakeTTY();
  let turns = 0;
  let result;
  const run = runInterface({
    input, output:out, workspace:'.', provider:'nvidia', model:'m',
    allowRead:true, allowWrite:true, allowTerminal:true,
    request: async r => {
      if (++turns === 1) {
        r.onToolCall({id:'version', name:'run_terminal',
          argumentsJson:JSON.stringify({executable:process.execPath, args:['--version']})});
      } else {
        result = JSON.parse(r.history.at(-1).content);
        r.onText('terminal complete');
      }
    }
  });
  try {
    input.write('/build version\r');
    await waitFor(() => text().includes('Run command?') || text().includes('Request failed'), 'terminal decision');
    assert.match(text(), /Run command\?/);
    assert.match(text(), /--version/);
    input.write('y');
    await waitFor(() => text().includes('terminal complete'), 'tool output');
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout.trim(), process.version);
    assert.equal(turns, 2);
    assert.match(text(), /1 command/);
    assert.doesNotMatch(text(), /change\(s\) applied/);
  } finally { input.end(); await run; }
});

test('Build gates browser and MCP independently and refuses both before execution', async () => {
  const { input, out, text } = fakeTTY();
  const responses = [];
  const run = runInterface({
    input, output:out, workspace:'.', provider:'nvidia', model:'m',
    allowRead:true, allowWrite:true, allowBrowser:true,
    mcpProfile:{executable:process.execPath, args:['--token','PRIVATE_VALUE']},
    request: async r => {
      if (!r.history.length) {
        r.onToolCall({id:'browse', name:'inspect_page', argumentsJson:'{"url":"https://example.org/"}'});
        r.onToolCall({id:'mcp', name:'call_mcp', argumentsJson:JSON.stringify({tool:'search',inputJson:'{"query":"invoice"}'})});
      } else {
        responses.push(...r.history.filter(m => m.role === 'tool').map(m => JSON.parse(m.content).status));
        r.onText('finished');
      }
    }
  });
  try {
    input.write('/code inspect\r');
    await waitFor(() => text().includes('Inspect page?') || text().includes('Request failed'), 'browser decision');
    assert.match(text(), /Inspect page\?/);
    input.write('n');
    await waitFor(() => text().includes('Call MCP tool?'), 'MCP decision');
    assert.match(text(), /invoice/);
    assert.doesNotMatch(text(), /PRIVATE_VALUE/);
    input.write('\x1b');
    await waitFor(() => responses.length === 2, 'refused calls');
    assert.deepEqual(responses, ['denied','denied']);
  } finally { input.end(); await run; }
});

test('restart restores plan, interrupted work and selected save target without replay', {skip:process.platform==='win32'?'Windows session storage remains fail-closed until native NTFS ACL validation is implemented':false}, async () => {
  const {openSessions} = await import('../src/sessions.mjs');
  const {mkdtemp,rm} = await import('node:fs/promises');
  const {join} = await import('node:path');
  const {tmpdir} = await import('node:os');
  const root = await mkdtemp(join(tmpdir(),'wit-resume-'));
  const path = join(root,'sessions.db');
  const model = 'nvidia/test';
  let calls = 0;
  async function launch(id, exercise) {
    const store = openSessions(path,root);
    const session = store.bind(id,'nvidia',model);
    const {input,out,text} = fakeTTY();
    const run = runInterface({provider:'nvidia',model,workspace:root,allowRead:true,allowWrite:true,
      input,output:out,session,agent:async opts=>{
        calls++;
        if (calls === 1) { opts.onText('inspect totals'); return; }
        if (calls === 2) {
          opts.onActivity({phase:'write-confirmed',path:'a.txt'});
          throw Error('interrupted');
        }
        assert.match(opts.goal,/inspect totals/);
        opts.onText('done');
      }});
    try { await exercise(input,text,session,store); }
    finally { input.end(); await run; store.close(); }
  }
  try {
    await launch('one',async (input,text,session,store)=>{
      store.save('two','nvidia',model,[]);
      input.write('/plan fix\r');
      await waitFor(()=>text().includes('Plan ready'),'saved plan');
      input.write('/build work\r');
      await waitFor(()=>text().includes('before interruption'),'interruption');
    });
    await launch('two',async (input,text,session,store)=>{
      input.write('/resume one\r');
      await waitFor(()=>text().includes('Interrupted /build'),'resume notice');
      assert.equal(calls,2);
      assert.deepEqual(session.meta.files,[['a.txt','modified']]);
      input.write('/build --plan\r');
      await waitFor(()=>text().includes('Agent finished'),'explicit build');
      assert.equal(calls,3);
      assert.equal(session.meta.pending,null);
      assert.equal(store.load('one','nvidia',model).length,4);
      assert.deepEqual(store.load('two','nvidia',model),[]);
    });
  } finally { await rm(root,{recursive:true,force:true}); }
});

import {prepareContext,contextLimit} from '../src/context-budget.mjs';

function longSource(){
  return Array.from({length:50},(_,i)=>[
    {role:'user',content:i===5?'Ne pas modifier école.sql':'étape '+i},
    {role:'assistant',content:'réponse '+i+' é'.repeat(600)}
  ]).flat();
}

test('50 accented turns retain goal, constraint, latest pair and original after cancellation',()=>{
  const history=longSource(), original=structuredClone(history);
  const env={WITFLAG_CONTEXT_WINDOWS:'{"p/small":8192,"p/large":32768}'};
  const options={history,prompt:'continue',tools:[{name:'read'}]};
  const low=prepareContext({...options,limit:contextLimit('p','small',env)});
  assert.ok(low.after<=low.limit && low.before>low.limit);
  assert.deepEqual(low.history[0],history[0]);
  assert.deepEqual(low.history.slice(-2),history.slice(-2));
  assert.match(low.history[1].content,/école.sql/);
  let checks=0;
  assert.throws(()=>prepareContext({...options,limit:4096,signal:{
    throwIfAborted(){if(++checks===5)throw Error('cancelled');}
  }}),/cancelled/);
  const high=prepareContext({...options,limit:contextLimit('p','large',env)});
  assert.ok(high.history.length>low.history.length);
  assert.deepEqual(history,original);
});

test('long tool outputs shrink without orphaning a call or result',()=>{
  const history=[...longSource(),{role:'user',content:'active task'},
    {role:'assistant',content:'',toolCalls:[{id:'a',name:'read_file'},{id:'b',name:'read_file'}]},
    ...['a','b'].map(toolCallId=>({role:'tool',toolCallId,content:'x'.repeat(50000)}))];
  const fitted=prepareContext({history,limit:4096});
  assert.ok(fitted.after<=4096);
  assert.deepEqual(fitted.history.at(-3).toolCalls.map(c=>c.id),fitted.history.slice(-2).map(m=>m.toolCallId));
  assert.throws(()=>prepareContext({history:history.slice(0,-1),limit:4096}),/Incomplete/);
});

test('/compact stores a summary alongside intact source turns and uses it on next request',async()=>{
  const {input,out,text}=fakeTTY();
  const history=longSource();
  let snapshot, sent;
  const session={load:()=>history,meta:{},save:(h,m)=>{snapshot=structuredClone({h,m});}};
  const run=runInterface({input,output:out,provider:'openai',model:'m',session,
    request:async opts=>{sent=opts.history;opts.onText('answer');}});
  try{
    input.write('/compact\r');
    await waitFor(()=>text().includes('Context:'),'context budget');
    assert.deepEqual(snapshot.h,history);
    assert.ok(snapshot.m.compact.manual);
    input.write('next\r');
    await waitFor(()=>sent,'compact request');
    assert.ok(sent.length<history.length);
    assert.equal(snapshot.h.length,102);
  }finally{input.end();await run;}
});

test('/mcp picker filters profiles and refuses a connection before network access',async()=>{
 const {input,out,text}=fakeTTY();
 const run=runInterface({input,output:out,provider:'openai',model:'m'});
 try{
  input.write('/mcp\r');
  await waitFor(()=>text().includes('Enter connect'),'server picker');
  input.write('supabase\r');
  await waitFor(()=>text().includes('Connect MCP?'),'server approval');
  assert.match(text(),/mcp.supabase.com/);
  input.write('n');
  await waitFor(()=>text().includes('Connection refused'),'refused');
 }finally{input.end();await run;}
});

test('MCP registry search never connects until approved and isolates unavailable profiles',async()=>{
 const {createHub}=await import('../src/mcp-hub.mjs');
 let opened=0,closed=0;
 const hub=createHub({readProfiles:async()=>({}),request:async()=>({ok:true,json:async()=>({servers:[
  {server:{name:'example/remote',remotes:[{type:'streamable-http',url:'https://example.org/mcp'}]}},
  {server:{name:'example/local',remotes:[{type:'streamable-http',url:'http://localhost/mcp'}]}}
 ]})}),connect:async p=>{
  opened++;
  if(p.url.includes('linear'))throw Error('offline');
  return {listTools:async()=>[{name:'search'}],close:async()=>{closed++;}};
 }});
 const opts={signal:AbortSignal.timeout(5000),approve:async()=>true};
 const result=await hub.command('search demo',opts);
 assert.doesNotMatch(result,/localhost/);
 assert.equal(opened,0);
 const key=result.split(' ')[1];
 await hub.command(key,opts);
 await hub.command('github',opts);
 await hub.command('linear',opts);
 assert.deepEqual(hub.catalog(),[key+'.search','github.search']);
 await hub.command('off github',opts);
 assert.deepEqual(hub.catalog(),[key+'.search']);
 await hub.close();
 assert.equal(closed,2);
});

test('Marketplace filters by purpose, changes action and refuses startup without writing',async()=>{
 const {input,out,text}=fakeTTY();
 const run=runInterface({input,output:out,provider:'openai',model:'m'});
 try{
  input.write('/marketplace\r');
  await waitFor(()=>text().includes('MCP Marketplace'),'open');
  input.write('pull requests');
  await waitFor(()=>text().includes('Marketplace · 1 service'),'filter');
  assert.match(text(),/Review pull requests/);
  input.write('\t\t\r');
  await waitFor(()=>text().includes('Connect on startup?'),'action');
  input.write('n');
  await waitFor(()=>text().includes('Startup unchanged'),'refusal');
 }finally{input.end();await run;}
});

test('Marketplace only restores opted-in exact built-in destinations',async()=>{
 const {createHub}=await import('../src/mcp-hub.mjs');
 const {preferences}=await import('../src/mcp-market.mjs');
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'market-'));
 const prefs=preferences(dir),opened=[];
 const opts={signal:AbortSignal.timeout(5000),approve:async()=>true};
 const hub=createHub({prefs,readProfiles:async()=>({local:{command:process.execPath}}),
  connect:async p=>{opened.push(p.url);return {listTools:async()=>[],close:async()=>{}};}});
 try{
  await hub.command('remember github',opts);
  await hub.command('remember local',opts);
  await prefs.set('stripe','https://example.org/');
  await hub.startup(opts.signal);
  assert.deepEqual(opened,['https://api.githubcopilot.com/mcp/']);
  assert.equal((await hub.command('market',opts))[0].auto,true);
  await hub.command('forget github',opts);
  await hub.startup(opts.signal);
  assert.equal(opened.length,1);
 }finally{await hub.close();await rm(dir,{recursive:true,force:true});}
});

test('Playwright install and execution require separate decisions',async()=>{
 const {createHub}=await import('../src/mcp-hub.mjs');
 const {playwrightProfile}=await import('../src/mcp-market.mjs');
 let installed=0,started=0;
 const hub=createHub({readProfiles:async()=>({}),local:playwrightProfile(process.cwd()),
   install:async()=>{installed++;},connect:async()=>{started++;}});
 const signal=AbortSignal.timeout(5000);
 assert.equal(await hub.command('playwright',{signal,approve:async()=>false}),'Installation refused');
 assert.equal(installed,0);
 assert.equal(await hub.command('playwright',{signal,approve:async label=>label.startsWith('Install')}),'Connection refused');
 assert.equal(installed,1);
 assert.equal(started,0);
});

test('V2 favorites persist independently of startup and recommendations only use project markers',async()=>{
 const {createHub}=await import('../src/mcp-hub.mjs');
 const {preferences}=await import('../src/mcp-market.mjs');
 const {mkdtemp,rm,writeFile}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'wit-fav-'));
 const opts={signal:AbortSignal.timeout(5000)};
 let opens=0;
 const make=()=>createHub({base:dir,prefs:preferences(dir),readProfiles:async()=>({}),connect:async()=>{opens++;}});
 try{
  await writeFile(join(dir,'vercel.json'),'PRIVATE_CONTENT');
  const first=make();
  await first.command('star stripe',opts);
  await first.close();
  const next=make();
  await next.startup(opts.signal);
  const rows=await next.command('market',{...opts,workspace:dir});
  assert.equal(rows[0].key,'stripe');
  assert.equal(rows[1].key,'vercel');
  assert.equal(rows[1].hint,'vercel.json');
  assert.doesNotMatch(JSON.stringify(rows),/PRIVATE_CONTENT/);
  assert.equal(opens,0);
  await next.command('unstar stripe',opts);
  assert.equal((await next.command('market',opts)).some(c=>c.star||c.hint),false);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('V2 OAuth browser callback checks state, renews once and falls back to sign-in on failure',async()=>{
 const {login,openBrowser,tokenSession}=await import('../src/mcp-hub.mjs');
 assert.throws(()=>openBrowser('file:///tmp/bad'));
 let launched=0,refreshes=0;
 const session=await login('https://example.org/mcp',()=>{},AbortSignal.timeout(5000),{
  authorize:async(provider,options)=>{
   if(options.authorizationCode){
    assert.equal(options.authorizationCode,'accepted');
    provider.saveTokens({access_token:'initial',refresh_token:'refresh',expires_in:1});
    return 'AUTHORIZED';
   }
   if(provider.tokens()){
    refreshes++;
    provider.saveTokens({access_token:'new',expires_in:3600});
    return 'AUTHORIZED';
   }
   const redirect=new URL('https://example.org/auth');
   redirect.searchParams.set('callback',provider.redirectUrl);
   redirect.searchParams.set('state',provider.state());
   await provider.redirectToAuthorization(redirect);
   return 'REDIRECT';
  },
  browse:async url=>{
   launched++;
   const callback=url.searchParams.get('callback');
   assert.equal((await fetch(callback+'?code=bad&state=wrong')).status,400);
   assert.equal((await fetch(callback+'?code=accepted&state='+url.searchParams.get('state'))).status,200);
  }
 });
 assert.equal(await session.access(),'initial');
 await new Promise(resolve=>setTimeout(resolve,1050));
 assert.deepEqual(await Promise.all([session.access(),session.access()]),['new','new']);
 assert.deepEqual([launched,refreshes],[1,1]);
 const failed=tokenSession(async()=>{throw Error('expired');});
 failed.save({access_token:'old',expires_in:0,refresh_token:'invalid'});
 await assert.rejects(failed.access(),{code:401});
});

test('V2 retries one transient HTTPS connection and diagnoses fresh tools without invoking them',async()=>{
 const {createHub}=await import('../src/mcp-hub.mjs');
 let attempts=0,lists=0,calls=0;
 const hub=createHub({readProfiles:async()=>({}),connect:async()=>{
  if(++attempts===1)throw Object.assign(Error('temporary'),{code:503});
  return {listTools:async()=>[{name:++lists===1?'first':'second'}],callTool:async()=>{calls++;},close:async()=>{}};
 }});
 const opts={signal:AbortSignal.timeout(5000),approve:async()=>true};
 try{
  assert.match(await hub.command('github',opts),/connected/);
  assert.match(await hub.command('check github',opts),/healthy/);
  assert.deepEqual(hub.catalog(),['github.second']);
  assert.deepEqual([attempts,calls],[2,0]);
 }finally{await hub.close();}
});

test('V2 damaged local package is preserved until its replacement passes validation',async()=>{
 const {installLocal,localProfile,installed}=await import('../src/mcp-market.mjs');
 const {mkdtemp,rm,mkdir,writeFile,readFile,readdir}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join,dirname}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'wit-install-'));
 const p=localProfile('thinking',dir);
 const signal=AbortSignal.timeout(10000);
 try{
  await mkdir(p.cwd,{recursive:true});
  await writeFile(join(p.cwd,'old'),'original');
  await assert.rejects(installLocal(p,signal,async()=>{}),/Incomplete/);
  assert.equal(await readFile(join(p.cwd,'old'),'utf8'),'original');
  await installLocal(p,signal,async(exe,args,options)=>{
   assert.equal(exe,process.execPath);
   assert.ok(args.includes('--ignore-scripts'));
   const pkg=join(options.cwd,'node_modules','@modelcontextprotocol','server-sequential-thinking');
   await mkdir(join(pkg,'dist'),{recursive:true});
   await writeFile(join(pkg,'package.json'),JSON.stringify({name:'@modelcontextprotocol/server-sequential-thinking',version:'2.2.1'}));
   await writeFile(join(pkg,'dist','index.js'),'');
  });
  assert.equal(await installed(p),true);
  const backup=(await readdir(dirname(p.cwd))).find(n=>n.includes('.backup-'));
  assert.equal(await readFile(join(dirname(p.cwd),backup,'old'),'utf8'),'original');
 }finally{await rm(dir,{recursive:true,force:true});}
});
