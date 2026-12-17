// Conversation scrolling model for the TUI (Lot 39). Pure functions so the
// scrollbar geometry, follow-bottom semantics and SGR mouse parsing are
// unit-testable without a real terminal.

export const clampOffset = (offset, total, view) => {
  const max = Math.max(0, total - view);
  return Math.min(Math.max(0, offset), max);
};

/** Thumb rectangle [top, top+size) inside a track of `view` rows. */
export function scrollbarGeometry({ total, view, offset }) {
  const track = Math.max(1, view);
  if (total <= view) return { track, thumbSize: track, thumbTop: 0, maxOffset: 0 };
  const thumbSize = Math.max(1, Math.round((view / total) * track));
  const maxOffset = total - view;
  const thumbTop = Math.round((clampOffset(offset, total, view) / maxOffset) * (track - thumbSize));
  return { track, thumbSize, thumbTop, maxOffset };
}

/** Map a track row (0-based) to a scroll offset — used for track clicks and drags. */
export function offsetForTrackRow(row, { total, view, offset, grabOffset = 0 }) {
  const { thumbSize, maxOffset } = scrollbarGeometry({ total, view, offset });
  const track = Math.max(1, view);
  const span = Math.max(1, track - thumbSize);
  const thumbTop = Math.min(Math.max(0, row - grabOffset), span);
  return Math.round((thumbTop / span) * maxOffset);
}

export function isAtBottom(offset, total, view) {
  return clampOffset(offset, total, view) >= Math.max(0, total - view);
}

/** Parse an SGR mouse sequence body: ESC[<b;x;yM (press/motion/wheel) or …m (release). */
export function parseSgrMouse(body) {
  const m = /^<(\d+);(\d+);(\d+)([Mm])$/.exec(String(body ?? ''));
  if (!m) return null;
  const button = Number(m[1]), x = Number(m[2]), y = Number(m[3]);
  const release = m[4] === 'm';
  const wheel = button === 64 || button === 65;
  return {
    button, x, y, release, wheel,
    wheelDir: wheel ? (button === 64 ? -1 : 1) : 0,
    motion: (button & 32) !== 0,
    left: !wheel && (button & 3) === 0,
  };
}
