// Real system-clipboard copy for the TUI (Lot 40).
// No fake success: copyToClipboard resolves only after the platform tool
// exits 0, and throws otherwise so the UI never shows a false "Copied".
import { spawnSync } from 'node:child_process';

export function clipboardCommand(platform = process.platform, env = process.env) {
  if (platform === 'win32') return { command: 'clip.exe', args: [] };
  if (platform === 'darwin') return { command: 'pbcopy', args: [] };
  if (env.WAYLAND_DISPLAY && env.WAYLAND_DISPLAY.trim()) return { command: 'wl-copy', args: [] };
  if (env.DISPLAY && env.DISPLAY.trim()) return { command: 'xclip', args: ['-selection', 'clipboard'] };
  return null;
}

/**
 * Copy `text` verbatim (no trim, no decoration) to the system clipboard.
 * `spawn` is injectable for tests. Throws Error('Clipboard unavailable…')
 * when no tool exists or the tool fails — callers must not claim success.
 */
export function copyToClipboard(text, { platform = process.platform, env = process.env, spawn = spawnSync } = {}) {
  const exact = String(text ?? '');
  const spec = clipboardCommand(platform, env);
  if (!spec) throw Error('Clipboard unavailable on this system (no wl-copy/xclip found); use /export instead');
  let result;
  try {
    result = spawn(spec.command, spec.args, { input: exact, encoding: 'utf8' });
  } catch { throw Error(`Clipboard copy failed (${spec.command})`); }
  if (!result || result.error || result.status !== 0) throw Error(`Clipboard copy failed (${spec.command})`);
  return exact.length;
}

/** Extract fenced code blocks (```lang … ```) from a response, verbatim inner text. */
export function extractCodeBlocks(text) {
  const blocks = [];
  const re = /```[^\n]*\n([\s\S]*?)\n```/g;
  let m;
  while ((m = re.exec(String(text ?? ''))) !== null) blocks.push(m[1]);
  return blocks;
}

/** Assistant response texts in order (the only copyable "responses"). */
export function assistantResponses(messages) {
  return (messages ?? []).filter(m => m?.role === 'assistant').map(m => String(m.text ?? ''));
}

export async function copyLastResponse(messages, opts) {
  const responses = assistantResponses(messages);
  if (!responses.length) throw Error('No assistant response to copy yet');
  return copyToClipboard(responses[responses.length - 1], opts);
}

export async function copyResponseAt(messages, index, opts) {
  const responses = assistantResponses(messages);
  if (!Number.isInteger(index) || index < 0 || index >= responses.length) throw Error('Response not found');
  return copyToClipboard(responses[index], opts);
}

export async function copyLastCodeBlock(messages, opts) {
  const responses = assistantResponses(messages);
  for (let i = responses.length - 1; i >= 0; i--) {
    const blocks = extractCodeBlocks(responses[i]);
    if (blocks.length) return copyToClipboard(blocks[blocks.length - 1], opts);
  }
  throw Error('No code block in any response yet');
}
