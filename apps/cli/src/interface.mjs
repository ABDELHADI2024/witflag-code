// Full-screen terminal interface for Witflag Code, modeled on OpenCode's
// TUI (MIT-licensed, github.com/anomalyco/opencode): fixed header/logo and
// status, scrolling message area with live streaming, bordered prompt box,
// footer keybind hints (ctrl+p command palette), and boxed filterable
// select dialogs ("Select model", command palette) like OpenCode's.
//
// Theme colors below are the default dark palette values from OpenCode's
// theme assets (packages/tui/src/theme/assets/opencode.json): primary
// #fab283, secondary #5c9cf5, accent #9d7cd8, error #e06c75, warning
// #e5c07b, success #7fd88f, border/input greys #1e1e1e/#eeeeee/#808080.
// Keybinds follow OpenCode defaults: ctrl+p palette, ctrl+c exit/cancel,
// esc interrupt/close dialog.
//
// Safety invariants are unchanged from the line CLI: a real TTY is required,
// the agent only runs when the workspace was explicitly allowed for reading
// and writing, every edit needs an explicit approval, secrets are captured
// masked and never rendered or logged, and provider failures leave history
// unchanged. Command parsing is by first token, so `/models anything`
// still opens the model dialog.
import { ask } from './ask.mjs';
import { inspectAgent } from './agent.mjs';
import { fitContext } from './context-budget.mjs';
import { listModels } from './models.mjs';
import { providerCatalog } from './provider-catalog.mjs';
import { renderDiff } from './diff.mjs';
import { validCredential, resolveCredential } from './credentials.mjs';
import { lazyVault } from './vault.mjs';
import { terminalText } from './tui-status.mjs';

const ESC = '\x1b';
const clear = s => String(s).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '');
const NO_COLOR = Boolean(process.env.NO_COLOR) || process.env.TERM === 'dumb';
function hexAnsi(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${ESC}[38;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m`;
}
export const THEME = {
  primary: '#fab283', secondary: '#5c9cf5', accent: '#9d7cd8',
  error: '#e06c75', warning: '#e5c07b', success: '#7fd88f', info: '#56b6c2',
  text: '#eeeeee', muted: '#808080', border: '#3c3c3c', panel: '#1e1e1e', bg: '#0a0a0a',
};
const paint = (s, code) => NO_COLOR ? s : `${ESC}[${code}m${s}${ESC}[0m`;
const paintHex = (s, hex) => NO_COLOR ? s : hexAnsi(hex) + s + ESC + '[0m';
const BOLD = 1, DIM = 2;

export function shortWorkspace(path) {
  const clean = String(path ?? '');
  if (clean.length <= 28) return clean;
  const base = clean.split(/[\\/]/).filter(Boolean).pop() ?? clean;
  return '…/' + base.slice(0, 24);
}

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
  'ctrl+p           command palette',
  '/help            show this help',
  '/status          provider, model, workspace and session',
  '/models          pick a model (type to filter, arrows + Enter)',
  '/model ID        switch model',
  '/provider N ID   switch provider and model',
  '/providers       list providers',
  '/login PROVIDER  store an API key (masked input)',
  '/code TASK       run the coding agent on the workspace (diff approval in-interface)',
  '/clear           clear conversation',
  '/exit            quit (Ctrl-C twice also quits)',
].join('\n');

const PALETTE = [
  { label: '/help', hint: 'show commands', run: 'submit:/help' },
  { label: '/status', hint: 'provider / model / workspace', run: 'submit:/status' },
  { label: '/models', hint: 'select model', run: 'submit:/models' },
  { label: '/login nvidia', hint: 'store API key (masked)', run: 'prefill:/login nvidia' },
  { label: '/code …', hint: 'run the coding agent', run: 'prefill:/code ' },
  { label: '/providers', hint: 'list providers', run: 'submit:/providers' },
  { label: '/clear', hint: 'clear conversation', run: 'submit:/clear' },
  { label: '/exit', hint: 'quit', run: 'submit:/exit' },
];

export async function runInterface({
  provider, model, workspace, allowRead = false, allowWrite = false,
  session, input = process.stdin, output = process.stdout,
  request = ask, discover = listModels, agent = inspectAgent,
  storeSecret = (p, s) => lazyVault.set(p, s),
  onModelSelected = async () => {},
  hasCredential = async p => { try { await resolveCredential(p, { vault: lazyVault }); return true; } catch { return false; } },
} = {}) {
  if (!Object.hasOwn(providerCatalog, provider) || !/^[A-Za-z0-9._:/-]{1,256}$/.test(model ?? ''))
    throw Error('Valid --provider and --model required');
  if (!input.isTTY || !output.isTTY) throw Error('Interactive terminal required');

  const state = {
    provider, model, workspace: workspace || null,
    messages: [], input: '', cursor: 0, historyNav: [], histIdx: -1,
    busy: false, status: 'Ready', mode: 'input', // input|secret|picker|palette|approve
    secretProvider: null, picker: null, pickerIdx: 0, filter: '',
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

  const size = () => ({ rows: Math.max(10, output.rows || 24), cols: Math.max(28, output.columns || 80) });
  const filteredPicker = () => {
    const all = state.mode === 'palette' ? PALETTE.map(p => p.label) : (state.picker ?? []);
    const q = state.filter.trim().toLowerCase();
    return q ? all.filter(x => x.toLowerCase().includes(q)) : all;
  };

  const visibleLen = s => s.replace(/\x1b\[[0-9;]*m/g, '').length;
  const truncateVisible = (s, width) => {
    if (visibleLen(s) <= width) return s;
    let out = '', vis = 0;
    for (let i = 0; i < s.length;) {
      if (s.startsWith(ESC + '[', i)) { const end = s.indexOf('m', i); if (end < 0) break; out += s.slice(i, end + 1); i = end + 1; continue; }
      if (vis >= width) break;
      out += s[i]; vis++; i++;
    }
    return out + ESC + '[0m';
  };

  function messageLines(width) {
    const out = [];
    for (const m of state.messages) {
      if (m.role === 'user') {
        out.push(paintHex('┃ you', THEME.primary));
        for (const l of wrapText(m.text, width - 2)) out.push('┃ ' + l);
        out.push('');
      } else if (m.role === 'assistant') {
        out.push(paintHex('✦ witflag', THEME.secondary));
        for (const l of wrapText(m.text, width - 2)) out.push('  ' + (/\s*```/.test(l) ? paint(l, DIM) : l));
        out.push('');
      } else if (m.role === 'error') {
        for (const l of wrapText(m.text, width - 2)) out.push(paintHex('│ ' + l, THEME.error));
      } else if (m.role === 'diff') {
        for (const l of wrapText(m.text, width - 2)) out.push(paintHex('│ ' + l, l.startsWith('+') ? THEME.success : l.startsWith('-') ? THEME.error : THEME.warning));
      } else {
        for (const l of wrapText(m.text, width - 2)) out.push(paintHex('│ ' + l, THEME.muted));
      }
    }
    return out;
  }

  function dialogLines(width, bodyRows) {
    const isPalette = state.mode === 'palette';
    const title = isPalette ? 'Commands' : 'Select model';
    const items = filteredPicker();
    const boxW = Math.min(width - 2, 64);
    const inner = boxW - 4;
    const lines = [paintHex('╭─ ' + title + ' ' + '─'.repeat(Math.max(0, boxW - title.length - 5)) + '╮', THEME.border)];
    const view = Math.max(3, bodyRows - 4);
    let start = Math.max(0, Math.min(state.pickerIdx - view + 1, Math.max(0, items.length - view)));
    for (const item of items.slice(start, start + view)) {
      const idx = items.indexOf(item);
      const label = isPalette ? `${item}${PALETTE.find(p => p.label === item) ? '  ' + PALETTE.find(p => p.label === item).hint : ''}` : item;
      lines.push(paintHex('│ ', THEME.border) + (idx === state.pickerIdx ? paintHex('▶ ' + terminalText(label), THEME.primary) : '  ' + terminalText(label)).padEnd(inner) + paintHex(' │', THEME.border));
    }
    if (!items.length) lines.push(paintHex('│ ', THEME.border) + paintHex('  no matches', THEME.muted).padEnd(inner) + paintHex(' │', THEME.border));
    lines.push(paintHex('├─ ' + '─'.repeat(Math.max(0, boxW - 5)) + '┤', THEME.border));
    const search = state.filter || (isPalette ? 'Type to filter…' : 'Search models');
    lines.push(paintHex('│ ', THEME.border) + paintHex(search, state.filter ? THEME.text : THEME.muted).padEnd(inner) + paintHex(' │', THEME.border));
    lines.push(paintHex('╰─ ' + '─'.repeat(Math.max(0, boxW - 5)) + '╯', THEME.border));
    return lines;
  }

  const centerLine = (visible, colored) => {
    const { cols } = size();
    const pad = Math.max(0, Math.floor((cols - visible) / 2));
    return ' '.repeat(pad) + colored;
  };

  function homeLines() {
    // OpenCode-style home: centered two-tone wordmark, then context and hints.
    const logoVisible = '█ WITFLAG CODE'.length;
    const logo = paintHex('█', THEME.primary) + ' ' + paintHex('WITFLAG', THEME.primary) + paintHex(' CODE', THEME.muted);
    const ctx = `${state.provider}/${state.model}` + (state.workspace ? ` · ${shortWorkspace(state.workspace)}` : '');
    const hints = 'ctrl+p commands · /models model · /code task';
    return [
      centerLine(logoVisible, logo),
      '',
      centerLine(ctx.length, paintHex(ctx, THEME.secondary)),
      centerLine(hints.length, paint(hints, DIM)),
    ];
  }

  function render() {
    const { rows, cols } = size();
    const bodyRows = Math.max(1, rows - 6);
    const logo = paintHex('WITFLAG', THEME.primary) + paintHex(' CODE', THEME.muted);
    const header = `${paintHex('█', THEME.primary)} ${logo}  ${paintHex(`${state.provider}/${state.model}`, THEME.secondary)}`
      + (state.workspace ? paint(` · ${terminalText(shortWorkspace(state.workspace))}`, DIM) : '')
      + paint(` · ${sessionFixed ? 'session' : 'temporary'} · turns ${state.turns}`, DIM);
    const status = paintHex(state.busy ? '◌ ' : '●', state.busy ? THEME.warning : THEME.success) + ' ' + terminalText(state.status);
    const isHome = state.mode === 'input' && !state.messages.some(m => m.role === 'user' || m.role === 'assistant');
    let area;
    if (state.mode === 'picker' || state.mode === 'palette') {
      area = dialogLines(cols, bodyRows);
      while (area.length < bodyRows) area.push('');
    } else if (isHome) {
      const home = homeLines();
      const topPad = Math.max(0, Math.floor(bodyRows / 3));
      area = [...Array(topPad).fill(''), ...home];
      // keep the welcome notice under the wordmark (dim, truncated)
      for (const m of state.messages) for (const l of wrapText(m.text, cols - 2)) area.push(paintHex('│ ' + l, THEME.muted));
      while (area.length < bodyRows) area.push('');
      area = area.slice(-bodyRows);
    } else {
      const lines = messageLines(cols);
      area = lines.slice(-bodyRows);
      while (area.length < bodyRows) area.push('');
      if (state.mode === 'approve') area[bodyRows - 1] = paintHex('Apply this edit?  [y] approve · [N] refuse', THEME.primary);
    }
    const boxW = cols - 2;
    const top = paintHex('╭' + '─'.repeat(boxW) + '╮', THEME.border);
    let shown, promptVisible = 2;
    if (state.mode === 'secret') { shown = '•'.repeat(Math.min(state.input.length, cols - 8)); }
    else if (state.input) shown = state.input;
    else { shown = paintHex('Ask anything…  "/help" for commands', THEME.muted); promptVisible = 0; }
    const mid = paintHex('│ ', THEME.border) + paintHex('› ', THEME.primary) + truncateVisible(String(shown), boxW - promptVisible - 1) + paintHex(' │', THEME.border);
    const bot = paintHex('╰' + '─'.repeat(boxW) + '╯', THEME.border);
    const footerLeft = state.busy
      ? paintHex('esc interrupt', THEME.muted)
      : paintHex('ctrl+p commands', THEME.muted) + paint(' · ', DIM) + paintHex('/models model', THEME.muted) + paint(' · ', DIM) + paintHex('/code task', THEME.muted) + paint(' · ', DIM) + paintHex('esc cancel', THEME.muted);
    const footerRightText = `${state.provider}/${state.model}`;
    const footerGap = Math.max(1, cols - visibleLen(footerLeft) - footerRightText.length - 1);
    const footer = footerLeft + ' '.repeat(footerGap) + paintHex(footerRightText, THEME.muted);
    const lines = [truncateVisible(header, cols), truncateVisible(status, cols), ...area.map(l => truncateVisible(l, cols)), top, mid, bot, truncateVisible(footer, cols)].slice(0, rows);
    while (lines.length < rows) lines.push('');
    // Join without a trailing newline: writing past the last row scrolls
    // the alternate screen and smears previous frames in legacy consoles.
    let frame = ESC + '[H' + lines.map(l => ESC + '[2K' + l).join('\r\n');
    const inputRow = rows - 3;
    const cursorCol = Math.min(cols, 4 + (state.mode === 'secret' ? shown.length : Math.min(state.cursor, cols - 6)) + 1);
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
    // Truthful reporting: inspectAgent ends with status 'draft' (its final
    // turn was a text answer) whether or not edits were applied. The
    // model's own final text may claim a change happened even after a
    // refusal, so the interface summary below is based ONLY on the actual
    // approval outcomes observed here, never on the model's narration.
    let applied = 0, refused = 0;
    try {
      const result = await agent({
        workspace: state.workspace, provider: state.provider, model: state.model, goal,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]),
        request,
        onActivity: e => { if (e?.phase && e.phase !== 'thinking') say('system', `[agent] ${clear(JSON.stringify(e))}`); state.status = `Agent · ${e?.phase ?? ''}`; render(); },
        onText: t => say('assistant', t),
        approveEdit: async p => { const ok = await requestApproval('edit', renderDiff(p)); if (ok) applied++; else refused++; return ok; },
        approveCreate: async p => { const ok = await requestApproval('create', `Create ${p.path ?? p.name}\n${String(p.content ?? '').slice(0, 4000)}`); if (ok) applied++; else refused++; return ok; },
      });
      void result;
      if (applied > 0) say('system', `Agent finished: ${applied} change(s) applied after your approval. (status "draft" only means the agent ended with a text reply — check the file diff to confirm.)`);
      else if (refused > 0) say('system', `Agent finished: ${refused} change(s) refused — no file was modified by this run.`);
      else say('system', 'Agent finished: no edit was applied in this run.');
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
    const [cmd, ...restParts] = text.split(/\s+/);
    const rest = restParts.join(' ');
    const modelOk = id => /^[A-Za-z0-9._:/-]{1,256}$/.test(id);
    if (cmd === '/exit' || cmd === '/q') { finish(); return; }
    if (cmd === '/help' || cmd === '/h') { say('system', HELP); return; }
    if (cmd === '/status' || cmd === '/s') {
      say('system', `Provider: ${state.provider}\nModel: ${state.model}\nWorkspace: ${state.workspace ?? 'not selected'}\nSession: ${sessionFixed ? 'persistent' : 'temporary'}\nTurns: ${state.turns}`);
      return;
    }
    if (cmd === '/providers') { say('system', Object.keys(providerCatalog).join('\n')); return; }
    if (cmd === '/clear') {
      state.messages = []; history = []; state.turns = 0;
      if (session) session.save([]);
      say('system', 'History cleared'); return;
    }
    if (cmd === '/models') {
      state.busy = true; state.status = 'Discovering models…'; render();
      const controller = new AbortController(); state.active = controller;
      try {
        const result = await discover(state.provider, { signal: controller.signal });
        state.picker = result.models.slice(0, 100); state.filter = '';
        state.pickerIdx = Math.max(0, state.picker.indexOf(state.model));
        state.mode = 'picker';
        if (!state.picker.length) say('error', 'No models returned');
      } catch (e) {
        const why = clear(e?.message ?? 'Model discovery failed');
        // No credential yet: discovery cannot run, but the verified model
        // candidates for this provider are known locally (same spirit as
        // OpenCode's bundled model catalog). Show them so the picker still
        // displays a list; /login refreshes it with the live catalog.
        // Live-discovery IDs are prefixed (nvidia/…, moonshotai/…); the bare
        // candidate names from packages/nvidia do NOT work against the API.
        const FALLBACK = {
          nvidia: ['nvidia/nemotron-3.5-bolt-e4b', 'nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'moonshotai/kimi-k3.1-pro', 'minimaxai/minimax-m3.1-flash', 'poolside/laguna-xs-2.1'],
        };
        if (FALLBACK[state.provider] && /credential|API_KEY|vault/i.test(why)) {
          say('system', `Live discovery unavailable (${why}). Showing verified ${state.provider} candidates — run /login ${state.provider} for the full live list.`);
          state.picker = FALLBACK[state.provider]; state.filter = '';
          state.pickerIdx = Math.max(0, state.picker.indexOf(state.model));
          state.mode = 'picker';
        } else {
          say('error', `Model discovery failed: ${why}\nTip: if this profile has no key yet, run /login ${state.provider} first, then /models again.`);
        }
      }
      finally { state.active = null; state.busy = false; state.status = 'Ready'; render(); }
      return;
    }
    if (sessionFixed && (cmd === '/model' || cmd === '/provider')) {
      say('error', 'Persistent session uses a fixed provider and model'); return;
    }
    if (cmd === '/model') {
      if (!modelOk(rest)) { say('error', 'Invalid model'); return; }
      state.model = rest; void Promise.resolve().then(() => onModelSelected(state.provider, state.model)).catch(() => {}); say('system', `Model: ${rest}`); return;
    }
    if (cmd === '/provider') {
      const [p, m] = restParts;
      if (!Object.hasOwn(providerCatalog, p) || !modelOk(m ?? '')) { say('error', 'Invalid provider or model'); return; }
      state.provider = p; state.model = m; history = []; state.turns = 0;
      void Promise.resolve().then(() => onModelSelected(state.provider, state.model)).catch(() => {});
      say('system', `Provider changed to ${p}/${m}; history cleared`); return;
    }
    if (cmd === '/login') {
      const p = restParts[0];
      if (!p || !Object.hasOwn(providerCatalog, p) || !providerCatalog[p].credential) { say('error', 'Usage: /login PROVIDER (e.g. /login nvidia)'); return; }
      state.mode = 'secret'; state.secretProvider = p; state.input = ''; state.cursor = 0;
      state.status = `Enter API key for ${p} (masked)`;
      say('system', `Enter the API key for ${p} — input is masked, Enter stores it, Esc cancels`);
      return;
    }
    if (cmd === '/code') {
      if (!rest) { say('error', 'Usage: /code <task>'); return; }
      void runCode(rest); return;
    }
    if (text.startsWith('/')) { say('error', 'Unknown command — try /help'); return; }
    say('user', text);
    void runChat(text);
  }

  function openDialog(mode) {
    state.mode = mode; state.filter = ''; state.pickerIdx = 0;
    render();
  }

  function chooseDialog() {
    const items = filteredPicker();
    const chosen = items[state.pickerIdx];
    const wasPalette = state.mode === 'palette';
    state.mode = 'input'; state.picker = null; state.filter = '';
    if (!chosen) { render(); return; }
    if (wasPalette) {
      const item = PALETTE.find(p => p.label === chosen);
      if (item?.run.startsWith('prefill:')) {
        state.input = item.run.slice(8) === '/login nvidia' ? '/login nvidia ' : item.run.slice(8);
        if (state.input === '/login nvidia ') state.input = '/login nvidia';
        state.cursor = state.input.length;
      } else if (item?.run.startsWith('submit:')) void submit(item.run.slice(7));
      render(); return;
    }
    state.model = chosen;
    void Promise.resolve().then(() => onModelSelected(state.provider, state.model)).catch(() => {});
    say('system', `Model: ${chosen}`);
    // Like OpenCode's connect flow: picking a model while this profile has
    // no credential for its provider immediately asks for the key (masked)
    // instead of failing on the next message.
    if (providerCatalog[state.provider].credential) {
      void (async () => {
        let ok = false;
        try { ok = await hasCredential(state.provider); } catch { ok = false; }
        if (!ok && !state.quit && state.mode === 'input') {
          state.mode = 'secret'; state.secretProvider = state.provider; state.input = ''; state.cursor = 0;
          state.status = `Enter API key for ${state.provider} (masked)`;
          say('system', `No API key stored for ${state.provider} yet — enter it now (masked, Enter stores it, Esc cancels):`);
        }
      })();
    }
  }

  function onData(chunk) {
    if (state.quit) return;
    const s = chunk.toString('utf8');
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === ESC) {
        const seq = s.slice(i, i + 3);
        const inDialog = state.mode === 'picker' || state.mode === 'palette';
        if (seq === `${ESC}[A`) {
          if (inDialog) state.pickerIdx = Math.max(0, state.pickerIdx - 1);
          else if (state.historyNav.length) { state.histIdx = Math.max(0, (state.histIdx < 0 ? state.historyNav.length : state.histIdx) - 1); state.input = state.historyNav[state.histIdx]; state.cursor = state.input.length; }
          i += 3; render(); continue;
        }
        if (seq === `${ESC}[B`) {
          if (inDialog) state.pickerIdx = Math.min(Math.max(0, filteredPicker().length - 1), state.pickerIdx + 1);
          else if (state.histIdx >= 0) { state.histIdx++; state.input = state.historyNav[state.histIdx] ?? ''; state.cursor = state.input.length; if (state.histIdx >= state.historyNav.length) state.histIdx = -1; }
          i += 3; render(); continue;
        }
        if (seq === `${ESC}[C`) { state.cursor = Math.min(state.input.length, state.cursor + 1); i += 3; render(); continue; }
        if (seq === `${ESC}[D`) { state.cursor = Math.max(0, state.cursor - 1); i += 3; render(); continue; }
        if (seq === `${ESC}[H` || seq === `${ESC}[1`) { state.cursor = 0; i += 3; render(); continue; }
        if (seq === `${ESC}[F` || seq === `${ESC}[4`) { state.cursor = state.input.length; i += 3; render(); continue; }
        if (inDialog) { state.mode = 'input'; state.picker = null; state.filter = ''; state.status = 'Ready'; }
        else if (state.mode === 'secret') { state.mode = 'input'; state.input = ''; state.cursor = 0; state.status = 'Ready'; say('system', 'Login cancelled'); }
        else if (state.mode === 'approve' && state.pendingApprove) { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; p.resolve(false); }
        else if (state.busy) state.active?.abort();
        i += 1; render(); continue;
      }
      if (ch === '\x10') { // Ctrl-P: command palette (OpenCode default)
        if (!state.busy && state.mode === 'input') openDialog('palette');
        i++; continue;
      }
      if (ch === '\x03') { // Ctrl-C
        if (state.mode === 'approve' && state.pendingApprove) { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; p.resolve(false); say('system', 'Edit refused'); }
        else if (state.busy) { state.active?.abort(); say('system', 'Cancelling…'); }
        else if (state.mode === 'picker' || state.mode === 'palette' || state.mode === 'secret') { state.mode = 'input'; state.picker = null; state.filter = ''; state.input = ''; state.cursor = 0; }
        else if (state.input) { state.input = ''; state.cursor = 0; }
        else { finish(); return; }
        i++; render(); continue;
      }
      if (state.mode === 'approve') {
        if (ch === 'y' || ch === 'Y') { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; state.status = 'Approved'; p.resolve(true); }
        else if (ch === 'n' || ch === 'N' || ch === '\r' || ch === '\n') { const p = state.pendingApprove; state.pendingApprove = null; state.mode = 'input'; state.status = 'Refused'; p.resolve(false); }
        i++; render(); continue;
      }
      if (state.busy) { i++; continue; }
      if (state.mode === 'picker' || state.mode === 'palette') {
        if (ch === '\r' || ch === '\n') { chooseDialog(); i++; render(); continue; }
        if (ch === '\x7f' || ch === '\b') { state.filter = state.filter.slice(0, -1); state.pickerIdx = 0; i++; render(); continue; }
        if (ch >= ' ') { state.filter += ch; state.pickerIdx = 0; i++; render(); continue; }
        i++; continue;
      }
      if (ch === '\r' || ch === '\n') {
        if (state.mode === 'secret') {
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
      state.input = state.input.slice(0, state.cursor) + ch + state.input.slice(state.cursor);
      state.cursor++;
      i++; render();
    }
  }

  say('system', 'Welcome to Witflag Code. ctrl+p for commands, /help for commands, /code <task> to run the coding agent on the workspace.');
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
