import { useState } from "react";
import type { DesktopTask, DesktopTaskPlan } from "../../types/witflag";

export interface TaskActionsProps {
  task: DesktopTask;
  plan: DesktopTaskPlan;
  onEditTitle: (taskId: string, title: string) => void;
  onRetry: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}

// Per-task actions. Title editing is inline (no window.prompt): Save commits,
// Cancel restores. Edit/Delete are available while the plan is a draft or
// confirmed; Retry appears for failed, blocked or cancelled tasks.
export function TaskActions({ task, plan, onEditTitle, onRetry, onDelete }: TaskActionsProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(task.title);
  // Two-step deletion gate (no native window.confirm — see AgentManager).
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const editable = plan.status === "draft" || plan.status === "confirmed";
  const retryable = ["failed", "blocked", "cancelled"].includes(task.state);
  if (!editing) {
    return (
      <div className="task-actions">
        {editable ? <button type="button" onClick={() => { setEditing(true); setValue(task.title); }}>Edit</button> : null}
        {retryable ? <button type="button" onClick={() => onRetry(task.id)}>Retry</button> : null}
        {editable ? (
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (confirmingDelete) onDelete(task.id);
              else setConfirmingDelete(true);
            }}
          >
            {confirmingDelete ? "Confirm delete?" : "Delete"}
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <form
      className="task-actions"
      onSubmit={(e) => { e.preventDefault(); if (value.trim()) { onEditTitle(task.id, value.trim()); setEditing(false); } }}
    >
      <input aria-label={`Title of ${task.id}`} value={value} maxLength={512} onChange={(e) => setValue(e.target.value)} />
      <button type="submit" disabled={!value.trim()}>Save</button>
      <button type="button" onClick={() => { setEditing(false); setValue(task.title); }}>Cancel</button>
    </form>
  );
}