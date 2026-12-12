// Full-screen terminal interface for Witflag Code, in the spirit of
// OpenCode's TUI: fixed header/status, scrolling message area with live
// streaming, fixed input line, model picker, masked login and in-interface
// approval of agent edits (diff shown, y/N answered at the keyboard).
//
// Safety invariants are unchanged from the line CLI: a real TTY is required,
// the agent only runs when the workspace was explicitly allowed for reading
// and writing, every edit needs an explicit approval, secrets are captured
// masked and never rendered or logged, and provider failures leave history
// unchanged.
import { ask } from './ask.mjs';
import { inspectAgent } from './agent.mjs';
import { fitContext } from './context-budget.mjs';
import { listModels } from './models.mjs';
import { providerCatalog } from './provider-catalog.mjs';
import { renderDiff } from './diff.mjs';
import { validCredential } from './credentials.mjs';
import { lazyVault } from './vault.mjs';
import { terminalText } from './tui-status.mjs';

const ESC = '\x1b';
const clear = s => String(s).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '');
const paint = (s, code) => `${ESC}[${code}m${s}${ESC}[0m`;
const BOLD = 1, DIM = 2, RED = 31, GREEN = 32, YELLOW = 33, CYAN = 36;

export function wrapText(text, width) {
  const lines = [];
  for (const raw of String(text).split('\n')) {
    let line = raw;
    if (!line) { lines.push(''); continue; }
    while (line.length > width) {
      let cut = line.lastIndexOf(' ', width);
      if (cut <= 0) cut = width;
      lines.push(line.slice(0, cut));
      line = line.slice(cut).trimStart();
    }
    lines.push(line);
  }
  return lines;
}

const HELP = [
  '/help            show this help',
  '/status          provider, model, workspace and session',
  '/models          pick a model (arrows + Enter)',
  '/model ID        switch model',
  '/provider N ID   switch provider and model',
  '/providers       list providers',
  '/login PROVIDER  store an API key (masked input)',
  '/code TASK       run the coding agent on the workspace (diff approval in-interface)',
  '/clear           clear conversation',
  '/exit            quit (Ctrl-C twice also quits)',
].join('\n');

export async function runInterface({
  provider, model, workspace, allowRead = false, allowWrite = false,
  session, input = process.stdin, output = process.stdout,
  request = ask, discover = listModels, agent = inspectAgent,
  storeSecret = (p, s) => lazyVault.set(p, s),
} = {}) {
  if (!Object.hasOwn(providerCatalog, provider) || !/^[A-Za-z0-9._:/-]{1,256}$/.test(model ?? ''))
    throw Error('Valid --provider and --model required');
  if (!input.isTTY || !output.isTTY) throw Error('Interactive terminal required');

  const state = {
    provider, model, workspace: workspace || null,
    messages: [], input: '', cursor: 0, historyNav: [], histIdx: -1,
    busy: false, status: 'Ready', mode: 'input', // input|secret|picker|approve
    secretProvider: null, picker: null, pickerIdx: 0,
    pendingApprove: null, active: null, turns: 0, quit: false,
  };
  let history = [];
  try { history = session ? session.load() : []; } catch { history = []; }
  state.turns = Math.floor(history.length / 2);
  const sessionFixed = Boolean(session);
  for (let i = 0; i + 1 < history.length; i += 2) {
    if (history[i]?.role === 'user') state.messages.push({ role: 'user', text: clear(history[i].content ?? '') });
    if (history[i + 1]?.role === 'assistant') state.messages.push({ role: 'assistant', text: clear(history[i + 1].content ?? '') });
  }
  const say = (role, text) => { state.messages.push({ role, text: clear(text) }); render(); };

  const size = () => ({ rows: Math.max(8, output.rows || 24), cols: Math.max(24, output.columns || 80) });

  function messageLines(width) {
    const out = [];
    for (const m of state.messages) {
      if (m.role === 'user') {
        out.push(paint('› you', BOLD));
        for (const l of wrapText(m.text, width - 2)) out.push('  ' + l);
        out.push('');
      } else if (m.role === 'assistant') {
        out.push(paint('✦ witflag', CYAN));
        for (const l of wrapText(m.text, width - 2)) out.push('  ' + (/\s*```/.test(l) ? paint(l, DIM) : l));
        out.push('');
      } else if (m.role === 'error') {
        for (const l of wrapText(m.text, width - 2)) out.push(paint('│ ' + l, RED));
      } else if (m.role === 'diff') {
        for (const l of wrapText(m.text, width - 2)) out.push(paint('│ ' + l, l.startsWith('+') ? GREEN : l.startsWith('-') ? RED : YELLOW));
      } else {
        for (const l of wrapText(m.text, width - 2)) out.push(paint('│ ' + l, DIM));
      }
    }
    return out;
  }

  const visibleLen = s => s.replace(/\x1b\[[0-9;]*m/g, '').length;
  const truncateVisible = (s, width) => {
    if (visibleLen(s) <= width) return s;
    let out = '', vis = 0;
    for (let i = 0; i < s.length;) {
      const esc = s.startsWith(ESC + '[', i);
      if (esc) { const end = s.indexOf('m', i); out += s.slice(i, end + 1); i = end + 1; continue; }
      if (vis >= width) break;
      out += s[i]; vis++; i++;
    }
    return out + ESC + '[0m';
  };

  function render() {
    const { rows, cols } = size();
    const bodyRows = Math.max(1, rows - 5);
    const headerPlain = ` WITFLAG CODE  ${state.provider}/${state.model}`
      + (state.workspace ? `  ·  ${terminalText(state.workspace)}` : '')
      + `  ·  ${sessionFixed ? 'session' : 'temporary'} · turns ${state.turns}`;
    const header = paint(headerPlain.slice(0, cols).padEnd(cols), 7);
    const status = paint(state.busy ? '◌ ' : '●', state.busy ? YELLOW : GREEN) + ' ' + terminalText(state.status);
    let area;
    if (state.mode === 'picker' && state.picker) {
      area = [paint('Select model — ↑↓ navigate · Enter select · Esc cancel', BOLD)];
      const view = 12;
      let start = Math.max(0, Math.min(state.pickerIdx - view + 1, state.picker.length - view));
      state.picker.slice(start, start + view).forEach((m, i) => {
        const idx = start + i;
        area.push(idx === state.pickerIdx ? paint(`  ▶ ${terminalText(m)}`, CYAN) : `    ${terminalText(m)}`);
      });
      while (area.length < bodyRows) area.push('');
    } else {
      const lines = messageLines(cols);
      area = lines.slice(-bodyRows);
      while (area.length < bodyRows) area.push('');
      if (state.mode === 'approve') {
        area[bodyRows - 1] = paint('Apply this edit?  [y] approve · [N] refuse', BOLD);
      }
    }
    const promptLabel = state.mode === 'secret' ? paint('api key › ', YELLOW) : paint('› ', BOLD);
    const shown = state.mode === 'secret' ? '•'.repeat(Math.min(state.input.length, cols - 14)) : state.input;
    const inputLine = promptLabel + shown;
    const footer = paint('enter send · /help commands · /code task · ctrl+c cancel/quit', DIM);
    const lines = [
      paint(header.padEnd(cols), 7),
      status.padEnd(cols),
      ...area.map(l => truncateVisible(l, cols)),
      '─'.repeat(cols),
      inputLine,
      footer,
    ].slice(0, rows);
    while (lines.length < rows) lines.push('');
    let frame = ESC + '[H';
    for (const l of lines) frame += ESC + '[2K' + l + '\r\n';
    // place cursor inside the input line
    const inputRow = rows - 2;
    const cursorCol = Math.min(cols, 3 + Math.min(shown.length, cols - 4) + 1);
    frame += `${ESC}[${inputRow};${cursorCol}H`;
    output.write(frame);
  }

  let resolveDone;
  const done = new Promise(r => { resolveDone = r; });
  const finish = () => {
    if (state.quit) return;
    state.quit = true;
    input.removeListener('data', onData);
    input.removeListener('end', finish);
    output.removeListener?.('resize', render);
    try { input.setRawMode?.(false); } catch {}
    output.write(ESC + '[?25h' + ESC + '[?1049l');
    resolveDone();
  };

  const requestApproval = (label, renderText) => new Promise(resolve => {
    say('diff', renderText);
    state.mode = 'approve';
    state.pendingApprove = { resolve, label };
    state.status = 'Waiting for approval…';
    render();
  });

  async function runChat(text) {
    state.busy = true; state.status = `Thinking · ${state.provider}/${state.model}`;
    const controller = new AbortController();
    state.active = controller;
    const msg = { role: 'assistant', text: '' };
    state.messages.push(msg); render();
    try {
      const fitted = fitContext({ prompt: text, history, maxBytes: 1048576 });
      const usage = await request({
        provider: state.provider, model: state.model, prompt: text, history: fitted.history,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]),
        onText: t => { msg.text += clear(t); render(); },
      });
      const finalText = msg.text || '(empty response)';
      const next = [...history, { role: 'user', content: text }, { role: 'assistant', content: finalText }].slice(-126);
      while (next.length > 2 && Buffer.byteLength(JSON.stringify(next)) > 2097152) next.splice(0, 2);
      if (session) session.save(next);
      history = next; state.turns = Math.floor(history.length / 2);
      if (usage) say('system', `Tokens: ${usage.inputTokens} in / ${usage.outputTokens} out`);
    } catch {
      state.messages = state.messages.filter(m => m !== msg);
      say('error', 'Request failed or cancelled; history unchanged');
    } finally {
      state.active = null; state.busy = false; state.status = 'Ready'; render();
    }
  }

  async function runCode(goal) {
    if (!state.workspace || !allowRead || !allowWrite) {
      say('error', 'Code mode requires --workspace PATH --allow-read --allow-write on the tui command');
      return;
    }
    state.busy = true; state.status = 'Agent working…';
    const controller = new AbortController();
    state.active = controller;
    try {
      const result = await agent({
        workspace: state.workspace, provider: state.provider, model: state.model, goal,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]),
        request,
        onActivity: e => { if (e?.phase && e.phase !== 'thinking') say('system', `[agent] ${clear(JSON.stringify(e))}`); state.status = `Agent · ${e?.phase ?? ''}`; render(); },
        onText: t => say('assistant', t),
        approveEdit: async p => requestApproval('edit', renderDiff(p)),
        approveCreate: async p => requestApproval('create', `Create ${p.path ?? p.name}\n${String(p.content ?? '').slice(0, 4000)}`),
      });
      say('system', `Agent finished: ${clear(JSON.stringify(result))}`);
    } catch {
      say('error', 'Agent failed or cancelled; no unapproved change was applied');
    } finally {
      state.active = null; state.busy = false; state.status = 'Ready';
      if (state.mode === 'approve') state.mode = 'input';
      render();
    }
  }

  async function submit(raw) {
    const text = raw.trim();
    if (!text) return;
    const modelOk = id => /^[A-Za-z0-9._:/-]{1,256}$/.test(id);
    if (text === '/exit' || text === '/q') { finish(); return; }
    if (text === '/help' || text === '/h') { say('system', HELP); return; }
    if (text === '/status' || text === '/s') {
      say('system', `Provider: ${state.provider}\nModel: ${state.model}\nWorkspace: ${state.workspace ?? 'not selected'}\nSession: ${sessionFixed ? 'persistent' : 'temporary'}\nTurns: ${state.turns}`);
      return;
    }
    if (text === '/providers') { say('system', Object.keys(providerCatalog).join('\n')); return; }
    if (text === '/clear') {
      state.messages = []; history = []; state.turns = 0;
      if (session) session.save([]);
      say('system', 'History cleared'); return;
    }
    if (text === '/models') {
      state.busy = true; state.status = 'Discovering models…'; render();
      const controller = new AbortController(); state.active = controller;
      try {
        const result = await discover(state.provider, { signal: controller.signal });
        state.picker = result.models.slice(0, 100); state.pickerIdx = Math.max(0, state.picker.indexOf(state.model));
        state.mode = 'picker';
        if (!state.picker.length) say('error', 'No models returned');
      } catch { say('error', 'Model discovery failed or cancelled'); }
      finally { state.active = null; state.busy = false; state.status = 'Ready'; render(); }
      return;
    }
    if (sessionFixed && (text.startsWith('/model ') || text.startsWith('/provider '))) {
      say('error', 'Persistent session uses a fixed provider and model'); return;
    }
    if (text.startsWith('/model ')) {
      const id = text.slice(7).trim();
      if (!modelOk(id)) { say('error', 'Invalid model'); return; }
      state.model = id; say('system', `Model: ${id}`); return;
    }
    if (text.startsWith('/provider ')) {
      const [, p, m] = text.split(/\s+/);
      if (!Object.hasOwn(providerCatalog, p) || !modelOk(m ?? '')) { say('error', 'Invalid provider or model'); return; }
      state.provider = p; state.model = m; history = []; state.turns = 0;
      say('system', `Provider changed to ${p}/${m}; history cleared`); return;
    }
    if (text.startsWith('/login ')) {
      const p = text.slice(7).trim();
      if (!Object.hasOwn(providerCatalog, p) || !providerCatalog[p].credential) { say('error', 'Unknown provider for login'); return; }
      state.mode = 'secret'; state.secretProvider = p; state.input = ''; state.cursor = 0;
      state.status = `Enter API key for ${p} (masked)`;
      say('system', `Enter the API key for ${p} — input is masked, Enter stores it, Esc cancels`);
      return;
    }
    if (text.startsWith('/code ')) { void runCode(text.slice(6).trim()); return; }
    if (text.startsWith('/')) { say('error', 'Unknown command — try /help'); return; }
    say('user', text);
    void runChat(text);
  }

  function onData(chunk) {
    if (state.quit) return;
    const s = chunk.toString('utf8');
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      // escape sequences (arrows etc.)
      if (ch === ESC) {
        const seq = s.slice(i, i + 3);
        if (seq === `${ESC}[A`) { // up
          if (state.mode === 'picker') state.pickerIdx = Math.max(0, state.pickerIdx - 1);
          else if (state.historyNav.length) { state.histIdx = Math.max(0, (state.histIdx < 0 ? state.historyNav.length : state.histIdx) - 1); state.input = state.historyNav[state.histIdx]; state.cursor = state.input.length; }
          i += 3; render(); continue;
        }
        if (seq === `${ESC}[B`) {
          if (state.mode === 'picker') state.pickerIdx = Math.min((state.picker?.length ?? 1) - 1, state.pickerIdx + 1);
          else if (state.histIdx >= 0) { state.histIdx++; state.input = state.historyNav[state.histIdx] ?? ''; state.cursor = state.input.length; if (state.histIdx >= state.historyNav.length) state.histIdx = -1; }
          i += 3; render(); continue;
        }
        if (seq === `${ESC}[C`) { state.cursor = Math.min(state.input.length, state.cursor + 1); i += 3; render(); continue; }
        if (seq === `${ESC}[D`) { state.cursor = Math.max(0, state.cursor - 1); i += 3; render(); continue; }
        if (seq === `${ESC}[H` || seq === `${ESC}[1`) { state.cursor = 0; i += 3; render(); continue; }
        if (seq === `${ESC}[F` || seq === `${ESC}[4`) { state.cursor = state.input.length; i += 3; render(); continue; }
        // lone Esc
        if (state.mode === 'picker') { state.mode = 'input'; state.picker = null; state.status = 'Ready'; }
        else if (state.mode === 'secret') { state.mode = 'input'; state.input = ''; state.cursor = 0; state.status = 'Ready'; say('system', 'Login cancelled'); }
        else if (state.mode === 'approve' && state.pendingApprove) { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; p.resolve(false); }
        else if (state.busy) state.active?.abort();
        i += 1; render(); continue;
      }
      if (ch === '\x03') { // Ctrl-C
        if (state.mode === 'approve' && state.pendingApprove) { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; p.resolve(false); say('system', 'Edit refused'); }
        else if (state.busy) { state.active?.abort(); say('system', 'Cancelling…'); }
        else if (state.mode === 'picker' || state.mode === 'secret') { state.mode = 'input'; state.input = ''; state.cursor = 0; }
        else if (state.input) { state.input = ''; state.cursor = 0; }
        else { finish(); return; }
        i++; render(); continue;
      }
      if (state.mode === 'approve') {
        if (ch === 'y' || ch === 'Y') { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; state.status = 'Approved'; p.resolve(true); }
        else if (ch === 'n' || ch === 'N' || ch === '\r' || ch === '\n') { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; state.status = 'Refused'; p.resolve(false); }
        i++; render(); continue;
      }
      if (state.busy && state.mode !== 'picker') { i++; continue; }
      if (ch === '\r' || ch === '\n') {
        if (state.mode === 'picker') {
          const chosen = state.picker[state.pickerIdx];
          state.mode = 'input'; state.picker = null;
          if (chosen) { state.model = chosen; say('system', `Model: ${chosen}`); }
        } else if (state.mode === 'secret') {
          const secret = state.input; const p = state.secretProvider;
          state.input = ''; state.cursor = 0; state.mode = 'input'; state.busy = true; state.status = 'Storing credential…'; render();
          Promise.resolve()
            .then(() => { if (!validCredential(secret)) throw Error('Invalid credential'); return storeSecret(p, secret); })
            .then(() => say('system', `Credential stored for ${p} in the native vault`))
            .catch(() => say('error', 'Invalid credential — nothing was stored'))
            .finally(() => { state.busy = false; state.status = 'Ready'; render(); });
        } else {
          const line = state.input;
          state.input = ''; state.cursor = 0;
          if (line.trim()) { state.historyNav.push(line); if (state.historyNav.length > 100) state.historyNav.shift(); }
          state.histIdx = -1;
          void submit(line);
        }
        i++; render(); continue;
      }
      if (ch === '\x7f' || ch === '\b') {
        if (state.cursor > 0) { state.input = state.input.slice(0, state.cursor - 1) + state.input.slice(state.cursor); state.cursor--; }
        i++; render(); continue;
      }
      if (ch === '\x01') { state.cursor = 0; i++; continue; }
      if (ch === '\x05') { state.cursor = state.input.length; i++; continue; }
      if (ch === '\x15') { state.input = ''; state.cursor = 0; i++; render(); continue; }
      if (ch < ' ' || ch === '\x7f') { i++; continue; }
      // printable (handle multi-byte by code unit; surrogate pairs append both halves)
      state.input = state.input.slice(0, state.cursor) + ch + state.input.slice(state.cursor);
      state.cursor++;
      i++; render();
    }
  }

  say('system', 'Welcome to Witflag Code. Type /help for commands, /code <task> to run the coding agent on the workspace.');
  try { input.setRawMode?.(true); } catch {}
  input.resume?.();
  input.on('data', onData);
  input.once('end', finish);
  output.on?.('resize', render);
  const onSigint = () => { if (state.busy) state.active?.abort(); else finish(); };
  process.once('SIGINT', onSigint);
  output.write(ESC + '[?1049h' + ESC + '[?25h');
  render();
  await done;
  process.removeListener('SIGINT', onSigint);
}
