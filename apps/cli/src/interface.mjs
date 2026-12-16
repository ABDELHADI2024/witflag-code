import {createHub} from './mcp-hub.mjs';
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
import { ProviderFailure } from '../../../packages/providers/src/availability.ts';
import { ask } from './ask.mjs';
import { inspectAgent } from './agent.mjs';
import { prepareContext, budgetLine } from './context-budget.mjs';
import { listModels } from './models.mjs';
import { providerCatalog } from './provider-catalog.mjs';
import { renderDiff } from './diff.mjs';
import { credentialName, validCredential, resolveCredential } from './credentials.mjs';
import { lazyVault } from './vault.mjs';
import { terminalText } from './tui-status.mjs';

const failureReasons = {
  authentication: 'Authentication failed',
  permission: 'Access denied',
  quota_exhausted: 'Quota exhausted',
  rate_limited: 'Rate limited',
  unavailable: 'Service unavailable',
  unknown: 'Provider rejected the request',
};

function requestFailure(error, signal) {
  if (signal.aborted) return 'Request cancelled';
  if (error instanceof ProviderFailure && Number.isInteger(error.status) &&
      error.status >= 400 && error.status <= 599) {
    return `Provider request failed (HTTP ${error.status}): ${failureReasons[error.kind]}`;
  }
  return 'Request failed';
}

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

const WORK_MODES = {
  '/chat': { label: 'Chat', hint: 'conversation without workspace tools' },
  '/plan': { label: 'Plan', hint: 'inspect and plan (read only)',
    instruction: 'Inspect the workspace and propose ordered steps and tests. Do not edit files.' },
  '/review': { label: 'Review', hint: 'inspect for defects (read only)',
    instruction: 'Review the requested code. Report defects with file references, impact and regression tests. Do not edit files.' },
  '/build': { label: 'Build', hint: 'edit with approval', write: true }
};

const HELP = [
  ...Object.entries(WORK_MODES).map(([command, mode]) => command + ' [task] — ' + mode.hint),
  '/build --plan    use the last plan, with fresh approvals',
  'ctrl+p           command palette (arrows + Enter, Esc closes)',
  'ctrl+b           toggle session sidebar',
  '/help            show this help',
  '/status          provider, model, workspace and session',
  '/models          pick a model (type to filter, arrows + Enter)',
  '/model ID        switch model',
  '/provider N ID   switch provider and model',
  '/providers       list providers',
  '/login PROVIDER  store an API key (masked input)',
  '/connect [PROVIDER] connect a provider: masked key, live test, then /models',
  '/code TASK       run the coding agent on the workspace (diff approval in-interface)',
  '/mcp             connect and manage MCP servers',
  '/compact         summarize older turns locally and show the budget',
  '/sessions [text] search saved sessions in this project',
  '/resume [id]     reopen session without replaying actions',
  '/sidebar         toggle the session sidebar',
  '/clear           clear conversation',
  '/exit            quit (Ctrl-C twice also quits)',
].join('\n');

const PALETTE = [
  { label: '/help', hint: 'show commands', run: 'submit:/help' },
  { label: '/status', hint: 'provider / model / workspace', run: 'submit:/status' },
  { label: '/models', hint: 'select model', run: 'submit:/models' },
  { label: '/model …', hint: 'switch model by id', run: 'prefill:/model ' },
  { label: '/connect', hint: 'connect provider + API key', run: 'submit:/connect' },
  ...Object.entries(WORK_MODES).map(([label, mode]) => ({ label, hint: mode.hint, run: 'submit:' + label })),
  { label: '/code …', hint: 'run the coding agent', run: 'prefill:/code ' },
  { label: '/providers', hint: 'list providers', run: 'submit:/providers' },
  { label: '/mcp', hint: 'MCP Marketplace', run: 'submit:/mcp' },
  { label: '/compact', hint: 'summarize older turns', run: 'submit:/compact' },
  { label: '/resume', hint: 'resume a saved session', run: 'submit:/resume' },
  { label: '/sessions', hint: 'reopen a saved session', run: 'submit:/sessions' },
  { label: '/sidebar', hint: 'toggle session sidebar (ctrl+b)', run: 'submit:/sidebar' },
  { label: '/clear', hint: 'clear conversation', run: 'submit:/clear' },
  { label: '/exit', hint: 'quit', run: 'submit:/exit' },
];
const SIDEBAR_MIN_COLS = 100;
const SIDEBAR_WIDTH = 26;

export async function runInterface({
  provider, model, workspace, allowRead = false, allowWrite = false,
  allowTerminal = false, allowBrowser = false, mcpProfile,
  session, listSessions: listSessionsHook, loadSession: loadSessionHook,
  input = process.stdin, output = process.stdout,
  request = ask, discover = listModels, agent = inspectAgent,
  storeSecret = (p, s) => lazyVault.set(p, s),
  onModelSelected = async () => {},
  hasCredential = async p => { try { await resolveCredential(p, { vault: lazyVault }); return true; } catch { return false; } },
} = {}) {
  const listSessions = listSessionsHook ?? (typeof session?.list === 'function' ? () => session.list() : null);
  const loadSession = loadSessionHook ?? (typeof session?.loadById === 'function' ? id => session.loadById(id) : null);
  if ((provider != null && !Object.hasOwn(providerCatalog, provider)) ||
      ((model != null || session) && !/^[A-Za-z0-9._:/-]{1,256}$/.test(model ?? '')) ||
      (provider == null && (model != null || session)))
    throw Error('Valid --provider and --model required');
  if (!input.isTTY || !output.isTTY) throw Error('Interactive terminal required');

  const mcpHub=createHub();
  const startup=new AbortController();
  let actionIndex=0;
  const selectedAction=card=>card.actions[actionIndex%card.actions.length];
  let workMode = '/chat';
  let savedPlan = null;
  const state = {
    provider, model, workspace: workspace || null,
    messages: [], input: '', cursor: 0, historyNav: [], histIdx: -1,
    busy: false, status: 'Ready', mode: 'input', // input|secret|picker|palette|approve
    secretProvider: null, picker: null, pickerEntries: null, pickerType: 'model', pickerIdx: 0, filter: '',
    pendingApprove: null, active: null, turns: 0, quit: false, connecting: false, connectionValidated: false, inferenceOk: false,
    sidebarOpen: true, savedSessions: [], homeDismissed: false,
    files: new Map(), // path -> 'proposed' | 'modified' (this session only)
    diffPanel: null, // {path, lines, scroll} while an approval is pending
  };
  const providerLabel = () => state.provider ?? 'select a provider';
  let compact = null;
  let history = [];
  if (session) history = session.load();
  const sessionFixed = Boolean(session);
  let sessionLabel = sessionFixed ? (session.id ?? 'persistent') : null;
  const loadHistoryInto = h => {
    savedPlan = null;
    history = Array.isArray(h) ? h : [];
    state.turns = Math.floor(history.length / 2);
    state.messages = [];
    for (let i = 0; i + 1 < history.length; i += 2) {
      if (history[i]?.role === 'user') state.messages.push({ role: 'user', text: clear(history[i].content ?? '') });
      if (history[i + 1]?.role === 'assistant') state.messages.push({ role: 'assistant', text: clear(history[i + 1].content ?? '') });
    }
  };
  function restore(h) {
    const meta = session?.meta ?? {};
    loadHistoryInto(h);
    compact = meta.compact ?? null;
    state.historyNav = []; state.histIdx = -1;
    state.files = new Map(meta.files ?? []);
    sessionLabel = session?.id ?? sessionLabel;
    workMode = Object.hasOwn(WORK_MODES, meta.mode) ? meta.mode : '/chat';
    savedPlan = meta.plan ?? null;
    if (h.length || meta.pending) state.homeDismissed = true;
    if (meta.pending) state.messages.push({role:'system', text:clear('Interrupted ' + meta.pending.mode + ' (not replayed): ' + meta.pending.goal)});
  }
  function checkpoint(pending = null) {
    return { compact, mode:workMode, plan:savedPlan, files:[...state.files].filter(([,v]) => v === 'modified'), pending };
  }
  function persist(next, pending = null) {
    try { session?.save(next, checkpoint(pending)); }
    catch (e) { say('error', 'Session not saved. Check storage or /resume before continuing.'); throw e; }
  }
  restore(history);
  const refreshSavedSessions = () => {
    if (!listSessions) { state.savedSessions = []; return state.savedSessions; }
    try { state.savedSessions = listSessions() ?? []; }
    catch { state.savedSessions = []; }
    return state.savedSessions;
  };
  refreshSavedSessions();
  const say = (role, text) => { state.messages.push({ role, text: clear(text) }); render(); };

  const size = () => ({ rows: Math.max(10, output.rows || 24), cols: Math.max(28, output.columns || 80) });
  const filteredPicker = () => {
    const all = state.mode === 'palette' ? PALETTE.map(p => p.label) : (state.picker ?? []);
    const q = state.filter.trim().toLowerCase();
    if(state.mode==='picker'&&state.pickerType==='mcp'){
      return all.filter(key=>{
        const c=state.pickerEntries.get(key);
        return [key,c.category,c.description,c.status,c.target,c.star?'favorite':'',c.hint?'recommended':''].join(' ').toLowerCase().includes(q);
      });
    }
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

  function sidebarLines(width, bodyRows) {
    const w = Math.max(8, width - 2);
    const lines = [paintHex('SESSION', THEME.primary)];
    lines.push(terminalText(sessionFixed ? String(sessionLabel) : 'temporary'));
    lines.push(terminalText(`${state.provider}`));
    lines.push(terminalText(`${state.model}`));
    lines.push(terminalText(`turns ${state.turns}`));
    lines.push('');
    lines.push(paintHex('FILES', THEME.primary));
    if (!state.files.size) lines.push(paintHex('  none', THEME.muted));
    for (const [path, kind] of state.files) {
      const marker = kind === 'modified' ? '●' : '◌';
      const word = kind === 'modified' ? 'modified' : 'proposed';
      lines.push(`${marker} ${terminalText(path)} ${paintHex(word, kind === 'modified' ? THEME.success : THEME.warning)}`);
    }
    lines.push('');
    lines.push(paintHex('SAVED SESSIONS', THEME.primary));
    if (!listSessions) lines.push(paintHex('  temporary session', THEME.muted));
    else if (!state.savedSessions.length) lines.push(paintHex('  none', THEME.muted));
    else for (const s of state.savedSessions.slice(0, 8)) {
      const here = sessionFixed && String(s.id) === String(sessionLabel) ? ' ●' : '';
      lines.push(terminalText(`${s.id} · ${s.provider}/${s.model}${here}`));
    }
    if (state.savedSessions.length > 8) lines.push(terminalText(`… +${state.savedSessions.length - 8} more`));
    lines.push('');
    lines.push(paintHex('ctrl+b sidebar · /sessions reopen', THEME.muted));
    return lines.slice(0, bodyRows).map(l => truncateVisible(l, w));
  }

  function diffPanelLines(width, bodyRows) {
    const panel = state.diffPanel;
    if (!panel) return [];
    const title = panel.tool ? panel.path : 'Diff · ' + panel.path;
    const lines = [paintHex(terminalText(title), THEME.primary)];
    const rows = panel.tool ? panel.lines.flatMap(line => wrapText(terminalText(line), width)) : panel.lines;
    const view = Math.max(1, bodyRows - 2);
    const maxScroll = Math.max(0, rows.length - view);
    panel.scroll = Math.min(Math.max(0, panel.scroll), maxScroll);
    for (const l of rows.slice(panel.scroll, panel.scroll + view)) {
      lines.push(paintHex(truncateVisible(terminalText(l), Math.max(1, width)), l.startsWith('+') ? THEME.success : l.startsWith('-') ? THEME.error : THEME.warning));
    }
    if (rows.length > view) lines.push(paintHex(`↑↓ scroll ${panel.scroll + 1}–${Math.min(rows.length, panel.scroll + view)}/${rows.length}`, THEME.muted));
    return lines;
  }

  function marketplace(width,rows){
    const keys=filteredPicker(),card=state.pickerEntries.get(keys[state.pickerIdx]);
    const w=Math.max(10,Math.min(76,width-2));
    const line=(s,color=THEME.text)=>paintHex(terminalText(s).slice(0,w),color);
    const out=[line('MCP Marketplace · '+keys.length+(keys.length===1?' service':' services'),THEME.primary),
      line('Find › '+(state.filter||'Name, category or task'),THEME.secondary)];
    const n=Math.max(1,rows-7),start=Math.max(0,state.pickerIdx-n+1);
    for(const key of keys.slice(start,start+n)){
      const c=state.pickerEntries.get(key),active=c===card;
      out.push(line((active?'▶ ':'  ')+(c.star?'★ ':c.hint?'◆ ':'  ')+c.badge+'  '+key.padEnd(15)+' '+c.category.padEnd(10)+' '+c.status+(c.auto?' auto':''),active?THEME.primary:THEME.text));
    }
    if(!card)return [...out,line('No matches · Ctrl+F search public registry',THEME.muted)];
    const labels={check:'diagnose',star:'add favorite',unstar:'remove favorite',remember:'enable startup',forget:'disable startup',off:'disconnect',login:'sign in',tools:'list tools',connect:card.status==='install'?'install':'connect'};
    out.push(line('─'.repeat(w),THEME.border),line(card.description),
      line((card.hint?'◆ '+card.hint+' · ':'')+card.target,THEME.muted),line('Enter '+labels[selectedAction(card)]+' · Tab change action · Esc close',THEME.primary),
      line('↑↓ choose · Ctrl+F search public registry',THEME.muted));
    return out.slice(-rows);
  }

  function dialogLines(width, bodyRows) {
    if(state.pickerType==='mcp')return marketplace(width,bodyRows);
    const isPalette = state.mode === 'palette';
    const isSessions = state.mode === 'picker' && state.pickerType === 'session';
    const isProvider = state.mode === 'picker' && (state.pickerType === 'provider' || state.pickerType === 'connect');
    const title = isPalette ? 'Commands' : isSessions ? 'Saved sessions' : isProvider ? 'Select provider' : 'Select model';
    const items = filteredPicker();
    const boxW = Math.min(width - 2, 64);
    const inner = boxW - 4;
    const lines = [paintHex('╭─ ' + title + ' ' + '─'.repeat(Math.max(0, boxW - title.length - 5)) + '╮', THEME.border)];
    const view = Math.max(3, bodyRows - (isPalette ? 5 : 4));
    let start = Math.max(0, Math.min(state.pickerIdx - view + 1, Math.max(0, items.length - view)));
    for (const item of items.slice(start, start + view)) {
      const idx = items.indexOf(item);
      const label = isPalette ? `${item}${PALETTE.find(p => p.label === item) ? '  ' + PALETTE.find(p => p.label === item).hint : ''}` : item;
      lines.push(paintHex('│ ', THEME.border) + (idx === state.pickerIdx ? paintHex('▶ ' + terminalText(label), THEME.primary) : '  ' + terminalText(label)).padEnd(inner) + paintHex(' │', THEME.border));
    }
    if (!items.length) lines.push(paintHex('│ ', THEME.border) + paintHex('  no matches', THEME.muted).padEnd(inner) + paintHex(' │', THEME.border));
    lines.push(paintHex('├─ ' + '─'.repeat(Math.max(0, boxW - 5)) + '┤', THEME.border));
    const search = state.filter || (isPalette ? 'Type to filter…' : isSessions ? 'Search sessions' : isProvider ? 'Search providers' : 'Search models');
    lines.push(paintHex('│ ', THEME.border) + paintHex(search, state.filter ? THEME.text : THEME.muted).padEnd(inner) + paintHex(' │', THEME.border));
    if (isPalette) lines.push(paintHex('│ ', THEME.border) + paintHex('↑↓ navigate · Enter run · Esc close · ctrl+p close', THEME.muted).padEnd(inner) + paintHex(' │', THEME.border));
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
    const ctx = `${providerLabel()}/${state.model ?? 'select a model'}` + (state.workspace ? ` · ${shortWorkspace(state.workspace)}` : '');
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
    const header = `${paintHex('█', THEME.primary)} ${logo} ${WORK_MODES[workMode].label}  ${paintHex(`${providerLabel()}/${state.model ?? 'select a model'}`, THEME.secondary)}`
      + (state.workspace ? paint(` · ${terminalText(shortWorkspace(state.workspace))}`, DIM) : '')
      + paint(` · ${sessionFixed ? `session ${terminalText(String(sessionLabel))}` : 'temporary'} · turns ${state.turns}`, DIM);
    const status = paintHex(state.busy ? '◌ ' : '●', state.busy ? THEME.warning : THEME.success) + ' ' + terminalText(state.status);
    const inDialog = state.mode === 'picker' || state.mode === 'palette';
    const sidebarVisible = state.sidebarOpen && !inDialog && cols >= SIDEBAR_MIN_COLS;
    const mainCols = sidebarVisible ? Math.max(20, cols - SIDEBAR_WIDTH - 1) : cols;
    const isHome = state.mode === 'input' && !state.homeDismissed
      && !state.messages.some(m => m.role === 'user' || m.role === 'assistant' || m.role === 'diff' || m.role === 'error');
    let area;
    if (inDialog) {
      area = dialogLines(cols, bodyRows);
      while (area.length < bodyRows) area.push('');
    } else if (state.mode === 'approve' && state.diffPanel) {
      area = diffPanelLines(mainCols, bodyRows - 1);
      while (area.length < bodyRows - 1) area.push('');
      area.push(paintHex(state.diffPanel.question + '  [y] approve · [N] refuse · ↑↓ scroll', THEME.primary));
    } else if (isHome) {
      const home = homeLines();
      const topPad = Math.max(0, Math.floor(bodyRows / 3));
      area = [...Array(topPad).fill(''), ...home];
      // keep the welcome notice under the wordmark (dim, truncated)
      for (const m of state.messages) for (const l of wrapText(m.text, cols - 2)) area.push(paintHex('│ ' + l, THEME.muted));
      while (area.length < bodyRows) area.push('');
      area = area.slice(-bodyRows);
    } else {
      const lines = messageLines(mainCols);
      area = lines.slice(-bodyRows);
      while (area.length < bodyRows) area.push('');
      if (state.mode === 'approve') area[bodyRows - 1] = paintHex(state.diffPanel.question + '  [y] approve · [N] refuse', THEME.primary);
    }
    if (sidebarVisible) {
      const side = sidebarLines(SIDEBAR_WIDTH, bodyRows);
      while (side.length < bodyRows) side.push('');
      area = area.map((l, idx) => {
        const padded = l + ' '.repeat(Math.max(0, mainCols - visibleLen(l)));
        return truncateVisible(padded, mainCols) + paintHex(' │ ', THEME.border) + (side[idx] ?? '');
      });
    }
    const boxW = cols - 2;
    const top = paintHex('╭' + '─'.repeat(boxW) + '╮', THEME.border);
    let shown, promptVisible = 2;
    if (state.mode === 'secret') { shown = '•'.repeat(Math.min(state.input.length, cols - 8)); }
    else if (state.input) shown = state.input;
    else { shown = paintHex('Ask anything…  "/help" for commands', THEME.muted); promptVisible = 0; }
    const mid = paintHex('│ ', THEME.border) + paintHex('› ', THEME.primary) + truncateVisible(String(shown), boxW - promptVisible - 1) + paintHex(' │', THEME.border);
    const bot = paintHex('╰' + '─'.repeat(boxW) + '╯', THEME.border);
    const footerHints = state.mode === 'approve'
      ? ['↑↓ scroll diff', 'y approve', 'N refuse', 'esc refuse']
      : state.busy
        ? ['esc interrupt']
        : ['ctrl+p commands', 'ctrl+b sidebar', '/models model', '/code task', 'esc cancel'];
    const footerRightFull = `${providerLabel()}/${state.model ?? 'select a model'}`;
    const rightMax = Math.max(10, Math.min(footerRightFull.length, Math.floor(cols / 2)));
    const footerRightText = footerRightFull.length > rightMax
      ? '…' + footerRightFull.slice(-(rightMax - 1)) : footerRightFull;
    const hints = [...footerHints];
    let footerLeftText = hints.join(' · ');
    while (hints.length > 1 && visibleLen(footerLeftText) + footerRightText.length + 3 > cols) {
      hints.pop();
      footerLeftText = hints.join(' · ');
    }
    const maxLeft = Math.max(0, cols - footerRightText.length - 3);
    if (visibleLen(footerLeftText) > maxLeft) footerLeftText = footerLeftText.slice(0, Math.max(0, maxLeft - 1)) + '…';
    const footerLeft = paintHex(footerLeftText, THEME.muted);
    const footerGap = Math.max(1, cols - visibleLen(footerLeft) - footerRightText.length - 1);
    const footer = footerLeft + ' '.repeat(footerGap) + paintHex(footerRightText, THEME.muted);
    const lines = [truncateVisible(header, cols), truncateVisible(status, cols), ...area.map(l => truncateVisible(l, cols)), top, mid, bot, footer].slice(0, rows);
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
    startup.abort();
    state.active?.abort();
    if (state.pendingApprove) settleApproval(false);
    input.removeListener('data', onData);
    input.removeListener('end', finish);
    if (input === process.stdin) input.pause();
    output.removeListener?.('resize', render);
    try { input.setRawMode?.(false); } catch {}
    output.write(ESC + '[?25h' + ESC + '[?1049l');
    resolveDone();
  };

  const requestApproval = (label, renderText, path = null) => new Promise(resolve => {
    state.homeDismissed = true;
    const filePath = path ? String(path) : null;
    if (filePath && state.files.get(filePath) !== 'modified') state.files.set(filePath, 'proposed');
    const tool = !filePath;
    state.diffPanel = {
      tool, path: filePath ?? label, question: tool ? label : 'Apply this edit?',
      lines: String(renderText).split('\n'), scroll: 0
    };
    if (!tool) say('diff', renderText);
    state.mode = 'approve';
    state.pendingApprove = { resolve, label, path: filePath };
    state.status = 'Waiting for approval…';
    render();
  });
  const settleApproval = approved => {
    const p = state.pendingApprove;
    if (!p) return;
    state.pendingApprove = null;
    state.mode = 'input';
    state.diffPanel = null;
    if (p.path && state.files.get(p.path) === 'proposed') state.files.delete(p.path);
    p.resolve(approved);
  };

  async function runChat(text) {
    state.busy = true;
    const started = Date.now();
    const timeoutSeconds = 120;
    const deadline = AbortSignal.timeout(timeoutSeconds * 1000);
    const controller = new AbortController();
    state.active = controller;
    const msg = { role: 'assistant', text: '' };
    state.messages.push(msg);
    function updateProgress() {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      const phase = msg.text ? 'Receiving' : 'Waiting for ' + state.provider;
      state.status = `${phase} · ${elapsed}s / ${timeoutSeconds}s · Esc to cancel`;
      render();
    }
    updateProgress();
    const progress = setInterval(updateProgress, 1000);
    try {
      if (session?.meta) persist(history, {mode:'/chat',goal:text});
      const fitted = prepareContext({provider:state.provider,model:state.model,prompt:text,history,
        force:Boolean(compact?.manual),signal:controller.signal});
      if (fitted.summary) {
        compact = {...fitted.summary,manual:Boolean(compact?.manual)};
        if (session?.meta) persist(history,{mode:'/chat',goal:text});
        say('system',budgetLine(fitted));
      }
      const usage = await request({
        provider: state.provider, model: state.model, prompt: text, history: fitted.history,
        signal: AbortSignal.any([controller.signal, deadline]),
        onText: t => { msg.text += clear(t); render(); },
      });
      const finalText = msg.text || '(empty response)';
      const next = [...history, { role: 'user', content: text }, { role: 'assistant', content: finalText }].slice(-126);
      while (next.length > 2 && Buffer.byteLength(JSON.stringify(next)) > 2097152) next.splice(0, 2);
      persist(next);
      refreshSavedSessions();
      history = next; state.turns = Math.floor(history.length / 2); state.inferenceOk = true; state.connectionValidated = true;
      if (usage) say('system', `Tokens: ${usage.inputTokens} in / ${usage.outputTokens} out`);
    } catch (error) {
      state.messages = state.messages.filter(m => m !== msg);
      const reason = deadline.aborted && !controller.signal.aborted
        ? `No complete response after ${timeoutSeconds}s. Retry or use /models to switch models`
        : requestFailure(error, controller.signal);
      say('error', `${reason}; history unchanged`);
    } finally {
      clearInterval(progress);
      state.active = null; state.busy = false; state.status = 'Ready'; render();
    }
  }

  function canUseMode(mode) {
    if (mode === '/chat') return true;
    const spec = WORK_MODES[mode];
    if (state.workspace && allowRead && (!spec.write || allowWrite)) return true;
    say('error', spec.label + ' requires --workspace PATH --allow-read' + (spec.write ? ' --allow-write' : ''));
    return false;
  }

  async function runCode(goal, mode = '/build') {
    const spec = WORK_MODES[mode];
    if (!canUseMode(mode)) return;
    if (mode === '/plan') savedPlan = null;
    let planText = '';
    state.busy = true; state.status = spec.label + ' working…';
    const controller = new AbortController();
    state.active = controller;
    // Approval grants permission. Only the executor can confirm a write.
    let applied = 0, refused = 0;
    const counts = { run_terminal: 0, inspect_page: 0, call_mcp: 0 };
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
    const cancelApproval = () => settleApproval(false);
    signal.addEventListener('abort', cancelApproval, { once: true });
    const confirmTool = (question, details) => {
      signal.throwIfAborted();
      const preview = JSON.stringify(details, (key, value) =>
        /password|token|secret|api[_-]?key|authorization/i.test(key) ? '[masked]' : value, 2);
      return requestApproval(question, 'Result sent to ' + state.provider + '\n' + preview);
    };
    const decide = async (label, text, path) => {
      const ok = await requestApproval(label, text, path);
      if (!ok) refused++;
      return ok;
    };
    try {
      const pending = {mode, goal};
      if (session?.meta) persist(history, pending);
      let reply = '';
      await agent({
        workspace: state.workspace, provider: state.provider, model: state.model,
        goal: spec.instruction ? spec.instruction + '\n' + goal : goal,
        signal,
        request: session?.meta && history.length ? opts => {
          const fitted = prepareContext({...opts,history:[...history,...opts.history],force:Boolean(compact?.manual)});
          if (fitted.summary) {
            say('system',budgetLine(fitted));
            compact = {...fitted.summary,manual:Boolean(compact?.manual)};
            persist(history,pending);
          }
          return request({...opts,history:fitted.history});
        } : request,
        onActivity: e => {
          if (e?.phase === 'tool-returned' && Object.hasOwn(counts, e.tool)) counts[e.tool]++;
          if (e?.phase === 'write-confirmed') {
            applied++;
            state.files.set(e.path, 'modified');
            if (session?.meta) persist(history, pending);
          }
          if (e?.phase && e.phase !== 'thinking') say('system', `[agent] ${clear(JSON.stringify(e))}`);
          state.status = `Agent · ${e?.phase ?? ''}`;
          render();
        },
        onText: t => {
          reply += t;
          if (mode === '/plan') planText += t;
          say('assistant', t);
        },
        ...(spec.write ? {
          approveTerminal: allowTerminal ? ({ executable, args }) =>
            confirmTool('Run command?', { workspace: state.workspace, executable, args }) : undefined,
          approveBrowser: allowBrowser ? ({ url }) =>
            confirmTool('Inspect page?', { url }) : undefined,
          mcpProfile,
          mcpHub: mcpHub.catalog().length ? mcpHub : undefined,
          approveMcp: mcpProfile || mcpHub.catalog().length ? ({ profile, tool, input }) =>
            confirmTool('Call MCP tool?', { server: profile.executable, tool, input }) : undefined,
          approveEdit: p => decide('edit', renderDiff(p), p.path),
          approveCreate: p => decide('create', `Create ${p.path ?? p.name}\n${String(p.content ?? '').slice(0, 4000)}`, p.path ?? p.name),
        } : {}),
      });
      if (mode === '/plan' && planText.trim() && !controller.signal.aborted) {
        savedPlan = { goal, text: planText, provider: state.provider, model: state.model };
        say('system', 'Plan ready. Use /build --plan to execute with fresh approvals.');
      }
      signal.throwIfAborted();
      if (session?.meta) {
        const next = [...history, {role:'user',content:goal}, {role:'assistant',content:reply || ('Confirmed file changes: ' + applied)}].slice(-126);
        while (next.length > 2 && Buffer.byteLength(JSON.stringify(next)) > 2097152) next.splice(0,2);
        persist(next);
        history = next; state.turns = next.length / 2;
        refreshSavedSessions();
      }
      if (!spec.write) return;
      if (applied > 0) say('system', `Agent finished: ${applied} change(s) applied after your approval. (status "draft" only means the agent ended with a text reply — check the file diff to confirm.)`);
      else if (refused > 0) say('system', `Agent finished: ${refused} change(s) refused — no file was modified by this run.`);
      else say('system', 'Agent finished: no edit was applied in this run.');
    } catch (error) {
      say('error', `${requestFailure(error, controller.signal)}; ${applied} confirmed change(s) before interruption`);
    } finally {
      signal.removeEventListener('abort', cancelApproval);
      if (Object.values(counts).some(Boolean)) {
        say('system', `Tool results: ${counts.run_terminal} command(s), ${counts.inspect_page} page(s), ${counts.call_mcp} MCP call(s)`);
      }
      if (state.pendingApprove) settleApproval(false);
      state.active = null; state.busy = false; state.status = 'Ready';
      if (state.mode === 'approve') state.mode = 'input';
      render();
    }
  }

  const openModelPicker = () => { void submit('/models'); };
  const openMaskedLogin = (p, note) => {
    state.mode = 'secret'; state.secretProvider = p; state.input = ''; state.cursor = 0;
    state.status = `Enter API key for ${p} (masked)`;
    say('system', note ?? `Enter the API key for ${p} — input is masked, Enter stores it, Esc cancels`);
  };
  const openProviderSetup = () => {
    // Agent-style onboarding: pick a provider, enter only the API key
    // (masked), then the model list is discovered automatically.
    state.picker = Object.keys(providerCatalog); state.pickerEntries = null;
    state.pickerType = 'provider'; state.filter = ''; state.pickerIdx = 0; state.mode = 'picker';
    say('system', 'Welcome to Witflag Code. Choose a provider (arrows + Enter, type to filter) — the API key is asked next (masked), then models are discovered automatically.');
    render();
  };
  const afterProviderChosen = p => {
    state.provider = p; state.model = null; render();
    say('system', `Provider: ${p}`);
    if (!providerCatalog[p].credential) { openModelPicker(); return; } // local provider (ollama, lmstudio)
    void (async () => {
      let hasKey = false;
      try { hasKey = await hasCredential(p); } catch { hasKey = false; }
      if (state.quit || state.provider !== p) return;
      if (hasKey) { openModelPicker(); return; }
      if (state.mode !== 'input' || state.input || state.busy) return;
      openMaskedLogin(p, `No API key stored for ${p} yet — enter it now (masked, Enter stores it, Esc cancels):`);
    })();
  };
  const startConnect = p => {
    state.provider = p; state.model = null; state.connectionValidated = false; state.connecting = true;
    if (!providerCatalog[p].credential) { state.connecting = false; say('system', `${p} is local — no key required`); void submit('/models'); return; }
    say('system', `Connecting to ${p}: enter the API key (masked). A new key replaces the stored one — no PowerShell needed.`);
    state.mode = 'secret'; state.secretProvider = p; state.input = ''; state.cursor = 0;
    state.status = `Connect ${p} — enter API key (masked)`;
    render();
  };
  const validateConnection = async p => {
    state.busy = true; state.status = `Testing connection to ${p}…`; render();
    try {
      const result = await discover(p, {});
      const count = result.models.length;
      state.connectionValidated = true;
      say('system', `Connection validated for ${p} — key registered, ${count} model${count === 1 ? '' : 's'} available.`);
      state.busy = false; state.status = 'Ready';
      await submit('/models');
    } catch (e) {
      state.busy = false; state.status = 'Ready'; state.connectionValidated = false;
      say('error', `Connection test failed: ${clear(e?.message ?? 'unknown error')}` + '\n' + `Check the key and run /connect ${p} to replace it.`);
      render();
    }
  };
  async function submit(raw) {
    const text = raw.trim();
    if (!text) return;
    state.homeDismissed = true;
    const [cmd, ...restParts] = text.split(/\s+/);
    const rest = restParts.join(' ');
    const modelOk = id => /^[A-Za-z0-9._:/-]{1,256}$/.test(id);
    if (cmd === '/exit' || cmd === '/q') { finish(); return; }
    if (cmd === '/mcp' || cmd === '/marketplace') {
      const controller=new AbortController();
      state.active=controller; state.busy=true; state.status='MCP…'; render();
      try {
        if (!rest || rest.startsWith('search ')) {
          const signal=controller.signal;
          if(rest){
            const result=await mcpHub.command(rest,{signal});
            if(!result.startsWith('/mcp ')){say('system',result);return;}
          }
          const rows=await mcpHub.command('market',{signal,workspace:allowRead?state.workspace:undefined});
          if(rest)rows.sort((a,b)=>Number(b.category==='Registry')-Number(a.category==='Registry'));
          if (!controller.signal.aborted) {
            actionIndex=0;
            state.pickerEntries=new Map(rows.map(c=>[c.key,c]));
            state.picker=rows.map(c=>c.key); state.pickerType='mcp'; state.filter=''; state.pickerIdx=0; state.mode='picker';
          }
          return;
        }
        const result=await mcpHub.command(rest,{signal:controller.signal,approve:requestApproval,
          show:message=>{say('system',message);render();}});
        say('system',result);
      } catch {
        say('error','MCP unavailable. Use /mcp for profiles or /mcp search NAME.');
      } finally {state.busy=false;state.active=null;state.status='Ready';render();}
      return;
    }
    if (cmd === '/compact') {
      const previous = compact;
      try {
        const fitted = prepareContext({provider:state.provider,model:state.model,history,force:true});
        if (fitted.summary) {
          compact = {...fitted.summary,manual:true};
          if (session?.meta) persist(history,session.meta.pending);
        }
        say('system',budgetLine(fitted));
      } catch { compact = previous; say('error','Compaction failed. Original history retained.'); }
      return;
    }
    if (cmd === '/help' || cmd === '/h') { say('system', HELP); return; }
    if (cmd === '/status' || cmd === '/s') {
      say('system', [
        `Mode: ${WORK_MODES[workMode].label} · ${WORK_MODES[workMode].hint}`,
        `Provider: ${state.provider}`,
        `Key: ${state.connectionValidated ? 'registered and validated' : 'registered (untested)'}`,
        `Connection: ${state.connectionValidated ? 'validated' : 'untested'}`,
        `Model: ${state.model ?? 'not selected'}`,
        `Models listed: ${state.connectionValidated ? 'yes' : 'unknown'}`,
        `Inference: ${state.inferenceOk ? 'operational' : 'not exercised yet'}`,
        `Workspace: ${state.workspace ?? 'not selected'}`,
        `Session: ${sessionFixed ? 'persistent' : 'temporary'}`,
        `Turns: ${state.turns}`,
      ].join('\n'));
      return;
    }
    if (cmd === '/providers') { say('system', Object.keys(providerCatalog).join('\n')); return; }
    if (cmd === '/clear') {
      try { session?.save([], {mode:workMode}); } catch { say('error','Clear failed. Reload with /resume'); return; }
      savedPlan = null;
      state.messages = []; history = []; compact = null; state.turns = 0; state.files.clear();

      refreshSavedSessions();
      say('system', 'History cleared'); return;
    }
    if (cmd === '/sidebar') {
      state.sidebarOpen = !state.sidebarOpen;
      say('system', `Sidebar ${state.sidebarOpen ? 'shown' : 'hidden'}`); return;
    }
    if (sessionFixed && ['/models','/connect','/provider','/model'].includes(cmd)) {
      say('error', 'Persistent session uses a fixed provider and model'); return;
    }
    if (cmd === '/resume' || cmd === '/sessions') {
      if (!listSessions || !loadSession) {
        say('error', 'No saved-session store in this session (launch with --session and --session-db to reopen sessions)'); return;
      }
      const entries = refreshSavedSessions();
      if (!entries.length) { say('system', 'No saved sessions'); return; }
      if (cmd === '/resume' && rest) {
        const entry = entries.find(s => s.id === rest);
        if (!entry || entry.provider !== state.provider || entry.model !== state.model) {
          say('error','Session not found for this project and model'); return;
        }
        try { restore(loadSession(entry.id)); say('system', 'Session reopened: ' + entry.id); }
        catch { say('error','Cannot resume session'); }
        return;
      }
      state.pickerEntries = entries;
      state.picker = entries.map(s => `${s.id} · ${s.provider}/${s.model}`);
      state.pickerType = 'session'; state.filter = rest; state.pickerIdx = 0; state.mode = 'picker';
      render(); return;
    }
    if (cmd === '/models') {
      state.busy = true; state.status = 'Discovering models…'; render();
      const controller = new AbortController(); state.active = controller;
      try {
        const result = await discover(state.provider, { signal: controller.signal });
        state.picker = result.models.slice(0, 100); state.pickerEntries = null; state.pickerType = 'model'; state.filter = '';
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
          nvidia: ['nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3.5-bolt-e4b', 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'moonshotai/kimi-k3.1-pro', 'minimaxai/minimax-m3.1-flash', 'poolside/laguna-xs-2.1'],
        };
        if (FALLBACK[state.provider] && /credential|API_KEY|vault/i.test(why)) {
          say('system', `Live discovery unavailable (${why}). Showing verified ${state.provider} candidates — run /login ${state.provider} for the full live list.`);
          state.picker = FALLBACK[state.provider]; state.pickerEntries = null; state.pickerType = 'model'; state.filter = '';
          state.pickerIdx = Math.max(0, state.picker.indexOf(state.model));
          state.mode = 'picker';
        } else if (providerCatalog[state.provider]?.credential && /credential|API_KEY|vault/i.test(why)) {
          // Generic agent flow: no key yet -> ask for it (masked); once
          // stored, validateConnection discovers models automatically.
          state.connecting = true;
          openMaskedLogin(state.provider, `No API key stored for ${state.provider} yet — enter it now (masked); models will be discovered automatically right after:`);
        } else {
          say('error', `Model discovery failed: ${why}\nTip: if this profile has no key yet, run /login ${state.provider} first, then /models again.`);
        }
      }
      finally { state.active = null; state.busy = false; state.status = 'Ready'; render(); }
      return;
    }
    if (cmd === '/model') {
      if (!modelOk(rest)) { say('error', 'Invalid model'); return; }
      state.model = rest; void Promise.resolve().then(() => onModelSelected(state.provider, state.model)).catch(() => {}); say('system', `Model: ${rest}`); return;
    }
    if (cmd === '/provider') {
      const [p, m] = restParts;
      if (!Object.hasOwn(providerCatalog, p) || !modelOk(m ?? '')) { say('error', 'Invalid provider or model'); return; }
      state.provider = p; state.model = m; history = []; compact = null; state.turns = 0;
      void Promise.resolve().then(() => onModelSelected(state.provider, state.model)).catch(() => {});
      say('system', `Provider changed to ${p}/${m}; history cleared`); return;
    }
    if (cmd === '/connect') {
      const p = restParts[0];
      if (p && !Object.hasOwn(providerCatalog, p)) { say('error', 'Unknown provider — try /providers'); return; }
      if (p) { startConnect(p); return; }
      state.picker = Object.keys(providerCatalog); state.pickerEntries = null;
      state.pickerType = 'connect'; state.filter = ''; state.pickerIdx = 0; state.mode = 'picker';
      say('system', 'Connect a provider: choose one, enter its API key (masked, replaces any stored key), and the connection is tested against the live catalog.');
      render(); return;
    }
    if (cmd === '/login') {
      const p = restParts[0];
      if (!p || !Object.hasOwn(providerCatalog, p) || !providerCatalog[p].credential) { say('error', 'Usage: /login PROVIDER (e.g. /login nvidia)'); return; }
      state.mode = 'secret'; state.secretProvider = p; state.input = ''; state.cursor = 0;
      state.status = `Enter API key for ${p} (masked)`;
      say('system', `Enter the API key for ${p} — input is masked, Enter stores it, Esc cancels`);
      return;
    }
    if (Object.hasOwn(WORK_MODES, cmd)) {
      const spec = WORK_MODES[cmd];
      if (!canUseMode(cmd)) return;
      if (cmd === '/build' && rest === '--plan') {
        if (!savedPlan || savedPlan.provider !== state.provider || savedPlan.model !== state.model) {
          say('error', 'No saved plan for this model. Run /plan first.');
          return;
        }
        workMode = cmd;
        void runCode(savedPlan.goal + '\nProposed steps (all permissions still required):\n' + savedPlan.text);
        return;
      }
      workMode = cmd;
      say('system', 'Mode: ' + spec.label + ' · ' + spec.hint);
      if (!rest) {
        if (session?.meta) {
          try { persist(history, session.meta.pending); } catch { return; }
        }
        return;
      }
      if (!state.model) { say('system', 'Choose a model with /models first'); return; }
      const task = text.slice(cmd.length).trim();
      say('user', task);
      if (cmd === '/chat') void runChat(task);
      else void runCode(task, cmd);
      return;
    }
    if (cmd === '/code') {
      if (!state.model) { say('system', 'Choose a model with /models first'); return; }
      if (!rest) { say('error', 'Usage: /code <task>'); return; }
      void runCode(rest); return;
    }
    if (text.startsWith('/')) { say('error', 'Unknown command — try /help'); return; }
    if (!state.model) { say('system', 'Choose a model with /models first'); return; }
    say('user', text);
    if (workMode === '/chat') void runChat(text);
    else void runCode(text, workMode);
  }

  function openDialog(mode) {
    state.mode = mode; state.filter = ''; state.pickerIdx = 0;
    state.pickerType = 'model'; state.pickerEntries = null;
    render();
  }

  function chooseDialog() {
    const items = filteredPicker();
    const chosen = items[state.pickerIdx];
    const wasMcp = state.pickerType==='mcp';
    const wasPalette = state.mode === 'palette';
    const wasSession = state.mode === 'picker' && state.pickerType === 'session';
    const wasProvider = state.mode === 'picker' && state.pickerType === 'provider';
    const wasConnect = state.mode === 'picker' && state.pickerType === 'connect';
    const sessionEntries = state.pickerEntries;
    state.mode = 'input'; state.picker = null; state.pickerEntries = null; state.pickerType = 'model'; state.filter = '';
    if (!chosen) { render(); return; }
    if (wasMcp) {
      const card=sessionEntries.get(chosen);
      void submit('/mcp '+selectedAction(card)+' '+card.key);
      return;
    }
    if (wasProvider) {
      afterProviderChosen(chosen);
      render(); return;
    }
    if (wasConnect) {
      startConnect(chosen);
      render(); return;
    }
    if (wasSession) {
      const entry = (sessionEntries ?? []).find(s => `${s.id} · ${s.provider}/${s.model}` === chosen);
      if (!entry || !loadSession) { say('error', 'Saved session unavailable'); render(); return; }
      if (entry.provider !== state.provider || entry.model !== state.model) {
        say('system', `Session ${entry.id} uses ${entry.provider}/${entry.model}; restart witflag with that provider/model to reopen it`);
        render(); return;
      }
      try {
        restore(loadSession(entry.id));
        say('system', `Session reopened: ${entry.id}`);
      } catch { say('error', `Could not reopen session ${entry.id}`); }
      render(); return;
    }
    if (wasPalette) {
      const item = PALETTE.find(p => p.label === chosen);
      if (item?.run.startsWith('prefill:')) {
        state.input = item.run.slice(8);
        state.cursor = state.input.length;
      } else if (item?.run.startsWith('submit:')) void submit(item.run.slice(7));
      render(); return;
    }
    const selectedProvider = state.provider;
    state.model = chosen;
    void Promise.resolve().then(() => onModelSelected(selectedProvider, chosen)).catch(() => {});
    say('system', `Model: ${chosen}`);
    // Offer masked login only while the selected model is still active and
    // the prompt is idle. Vault reads can finish after the user starts typing.
    if (providerCatalog[selectedProvider].credential) {
      void (async () => {
        let hasKey = false;
        try { hasKey = await hasCredential(selectedProvider); } catch { hasKey = false; }
        if (hasKey || state.quit || state.busy || state.mode !== 'input' || state.input ||
            state.provider !== selectedProvider || state.model !== chosen) return;
        state.mode = 'secret';
        state.secretProvider = selectedProvider;
        state.status = `Enter API key for ${selectedProvider} (masked)`;
        say('system', `No API key stored for ${selectedProvider} yet — enter it now (masked, Enter stores it, Esc cancels):`);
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
        if(inDialog&&state.pickerType==='mcp')actionIndex=0;
        const pageSeq = s.slice(i, i + 4);
        if (pageSeq === `${ESC}[5~` || pageSeq === `${ESC}[6~`) {
          if (state.mode === 'approve' && state.diffPanel) {
            const delta = pageSeq === `${ESC}[5~` ? -10 : 10;
            state.diffPanel.scroll = Math.max(0, state.diffPanel.scroll + delta);
          }
          i += 4; render(); continue;
        }
        if (seq === `${ESC}[A`) {
          if (state.mode === 'approve' && state.diffPanel) state.diffPanel.scroll = Math.max(0, state.diffPanel.scroll - 1);
          else if (inDialog) state.pickerIdx = Math.max(0, state.pickerIdx - 1);
          else if (state.mode === 'input' && state.historyNav.length) { state.histIdx = Math.max(0, (state.histIdx < 0 ? state.historyNav.length : state.histIdx) - 1); state.input = state.historyNav[state.histIdx]; state.cursor = state.input.length; }
          i += 3; render(); continue;
        }
        if (seq === `${ESC}[B`) {
          if (state.mode === 'approve' && state.diffPanel) state.diffPanel.scroll += 1;
          else if (inDialog) state.pickerIdx = Math.min(Math.max(0, filteredPicker().length - 1), state.pickerIdx + 1);
          else if (state.mode === 'input' && state.histIdx >= 0) { state.histIdx++; state.input = state.historyNav[state.histIdx] ?? ''; state.cursor = state.input.length; if (state.histIdx >= state.historyNav.length) state.histIdx = -1; }
          i += 3; render(); continue;
        }
        if (state.mode !== 'approve') {
          if (seq === `${ESC}[C`) { state.cursor = Math.min(state.input.length, state.cursor + 1); i += 3; render(); continue; }
          if (seq === `${ESC}[D`) { state.cursor = Math.max(0, state.cursor - 1); i += 3; render(); continue; }
          if (seq === `${ESC}[H` || seq === `${ESC}[1`) { state.cursor = 0; i += 3; render(); continue; }
          if (seq === `${ESC}[F` || seq === `${ESC}[4`) { state.cursor = state.input.length; i += 3; render(); continue; }
        } else if (seq === `${ESC}[C` || seq === `${ESC}[D` || seq === `${ESC}[H` || seq === `${ESC}[F` || seq === `${ESC}[1` || seq === `${ESC}[4`) {
          i += 3; render(); continue;
        }
        if (inDialog) { state.mode = 'input'; state.picker = null; state.pickerEntries = null; state.pickerType = 'model'; state.filter = ''; state.status = 'Ready'; }
        else if (state.mode === 'secret') { state.mode = 'input'; state.input = ''; state.cursor = 0; state.status = 'Ready'; say('system', 'Login cancelled'); }
        else if (state.mode === 'approve' && state.pendingApprove) settleApproval(false);
        else if (state.busy) state.active?.abort();
        i += 1; render(); continue;
      }
      if (ch === '\x10') { // Ctrl-P: command palette (OpenCode default)
        if (!state.busy && state.mode === 'input') openDialog('palette');
        i++; continue;
      }
      if (ch === '\x02') { // Ctrl-B: toggle sidebar (never during approval/secret/dialogs)
        if (!state.busy && state.mode === 'input' && !state.pendingApprove) { state.sidebarOpen = !state.sidebarOpen; render(); }
        i++; continue;
      }
      if (ch === '\x03') { // Ctrl-C
        if (state.mode === 'approve' && state.pendingApprove) { settleApproval(false); say('system', 'Action refused'); }
        else if (state.busy) { state.active?.abort(); say('system', 'Cancelling…'); }
        else if (state.mode === 'picker' || state.mode === 'palette') { state.mode = 'input'; state.picker = null; state.pickerEntries = null; state.pickerType = 'model'; state.filter = ''; }
        else if (state.mode === 'secret') { state.mode = 'input'; state.input = ''; state.cursor = 0; }
        else if (state.input) { state.input = ''; state.cursor = 0; }
        else { finish(); return; }
        i++; render(); continue;
      }
      if (state.mode === 'approve') {
        if (ch === 'y' || ch === 'Y') { state.status = 'Approved'; settleApproval(true); }
        else if (ch === 'n' || ch === 'N' || ch === '\r' || ch === '\n') { state.status = 'Refused'; settleApproval(false); }
        i++; render(); continue;
      }
      if (state.busy) { i++; continue; }
      if (state.mode === 'picker' || state.mode === 'palette') {
        if(state.pickerType==='mcp'){
          if(ch==='\t'){actionIndex++;i++;render();continue;}
          if(ch==='\x06'&&state.filter.trim()){
            const query=state.filter.trim().slice(0,120);
            state.mode='input';state.pickerType='model';state.picker=null;state.pickerEntries=null;state.filter='';
            void submit('/mcp search '+query);i++;continue;
          }
          actionIndex=ch==='\r'||ch==='\n'?actionIndex:0;
        }
        if (ch === '\r' || ch === '\n') { chooseDialog(); i++; render(); continue; }
        if (ch === '\x7f' || ch === '\b') { state.filter = state.filter.slice(0, -1); state.pickerIdx = 0; i++; render(); continue; }
        if (ch >= ' ') { state.filter += ch; state.pickerIdx = 0; i++; render(); continue; }
        i++; continue;
      }
      if (ch === '\r' || ch === '\n') {
        if (state.mode === 'secret') {
          const secret = state.input;
          const provider = state.secretProvider;
          state.input = ''; state.cursor = 0; state.mode = 'input'; state.secretProvider = null;
          if (!validCredential(secret)) {
            state.status = 'Ready';
            say('error', 'Invalid credential — nothing was stored');
          } else {
            state.busy = true; state.status = 'Storing credential…'; render();
            Promise.resolve()
              .then(() => storeSecret(provider, secret))
              .then(() => {
                if (state.connecting) { state.connecting = false; void validateConnection(provider); }
                else { say('system', `Credential stored for ${provider} in the native vault`); if (!state.model) openModelPicker(); }
              })
              .catch(() => say('error', `Could not store the credential in the native vault. Use ${credentialName(provider)} in your environment or retry /login ${provider}.`))
              .finally(() => { state.busy = false; state.status = 'Ready'; render(); });
          }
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
  if (!state.provider) openProviderSetup();
  else if (!state.model) void submit('/models');
  const restoring=mcpHub.startup(startup.signal).then(results=>{
    if(results.length&&!state.quit){
      say('system','MCP startup · '+results.filter(r=>r.status==='fulfilled'&&r.value.includes(' connected ·')).length+'/'+results.length+' connected · /mcp for details');
      render();
    }
  }).catch(()=>{if(!state.quit)say('error','MCP startup preferences unavailable');});
  await done;
  await restoring;
  await mcpHub.close();
  process.removeListener('SIGINT', onSigint);
}
