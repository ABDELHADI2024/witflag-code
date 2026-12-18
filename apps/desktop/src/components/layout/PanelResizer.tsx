// Mission 08 (M08-A02): vertical resize handle between the conversation and
// the TASKS panel. Real mouse drag (the panel is right-anchored: dragging
// left widens it), double-click restores the default width, and a keyboard
// alternative (ArrowLeft/Right resize, Home/End min/max, Enter/Space reset)
// exposes standard separator semantics for accessibility.
import { useRef } from "react";
import type { MouseEvent as ReactMouseEvent, KeyboardEvent as ReactKeyboardEvent } from "react";

export interface PanelResizerProps {
  width: number;
  min: number;
  max: number;
  onWidthChange: (width: number) => void;
  onWidthCommit: (width: number) => void;
  onReset: () => void;
  label: string;
}

export function PanelResizer({ width, min, max, onWidthChange, onWidthCommit, onReset, label }: PanelResizerProps) {
  const dragState = useRef<{ startX: number; startWidth: number } | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));

  function onMouseDown(e: ReactMouseEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    dragState.current = { startX: e.clientX, startWidth: width };
    const move = (ev: MouseEvent) => {
      const st = dragState.current;
      if (!st) return;
      onWidthChange(clamp(st.startWidth - (ev.clientX - st.startX)));
    };
    const up = (ev: MouseEvent) => {
      const st = dragState.current;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (!st) return;
      dragState.current = null;
      onWidthCommit(clamp(st.startWidth - (ev.clientX - st.startX)));
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }

  function onKeyDown(e: ReactKeyboardEvent) {
    const step = e.shiftKey ? 32 : 16;
    let next: number | null = null;
    if (e.key === "ArrowLeft") next = clamp(width + step);
    else if (e.key === "ArrowRight") next = clamp(width - step);
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;
    if (next !== null) {
      e.preventDefault();
      onWidthChange(next);
      onWidthCommit(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onReset();
    }
  }

  return (
    <div
      className="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onMouseDown={onMouseDown}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      title="Drag to resize · double-click to reset · arrow keys when focused"
    />
  );
}