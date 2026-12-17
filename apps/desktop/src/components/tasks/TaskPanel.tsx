import { useMemo, useState } from "react";
import type { DesktopTaskPlan, PlanLevel, TaskState } from "../../types/witflag";
import { TaskDetails } from "./TaskDetails";
import { TaskActions } from "./TaskActions";

const TASK_AGENTS = ["planner", "architect", "executor", "browser", "tester", "debugger", "reviewer", "documentation"] as const;
const STATE_MARKS: Record<TaskState, string> = { succeeded: "✓", failed: "✗", running: "▶", pending: "○", blocked: "⊘", cancelled: "✕" };

export interface TaskPanelProps {
  currentPlan: DesktopTaskPlan | null;
  onNew: (goal: string, level: PlanLevel) => void;
  onAdd: (title: string, agent: string) => void;
  onConfirm: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onRetry: (taskId: string) => void;
  onEditTitle: (taskId: string, title: string) => void;
  onDelete: (taskId: string) => void;
  onSave: () => void;
  onLoadLatest?: () => void;
}

// Task Agent view (Lot 07/42): plan creation (Basic/Medium/Thinking), task
// authoring, confirmation, execution controls, progression, dependencies,
// results and errors. All state lives in the parent hooks; this component
// only renders and forwards intent.
export function TaskPanel({ currentPlan, onNew, onAdd, onConfirm, onStart, onPause, onResume, onCancel, onRetry, onEditTitle, onDelete, onSave, onLoadLatest }: TaskPanelProps) {
  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState<PlanLevel>("medium");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskAgent, setTaskAgent] = useState<string>("executor");
  const [expanded, setExpanded] = useState<string | null>(null);

  const progress = useMemo(() => {
    const tasks = currentPlan?.tasks ?? [];
    const total = tasks.length;
    const succeeded = tasks.filter((t) => t.state === "succeeded").length;
    return { total, succeeded, percent: total ? Math.round((succeeded / total) * 100) : 0 };
  }, [currentPlan]);

  const plan = currentPlan;
  const editable = plan ? plan.status === "draft" || plan.status === "confirmed" : false;

  function submitPlan() {
    if (!goal.trim()) return;
    onNew(goal.trim(), level);
    setGoal("");
  }

  function submitTask() {
    if (!taskTitle.trim()) return;
    onAdd(taskTitle.trim(), taskAgent);
    setTaskTitle("");
  }

  return (
    <div className="tasks-view task-agent-view" aria-label="Task Agent">
      <h2>Task Agent</h2>
      <p className="view-note">
        Plans run locally through the workspace provider route. Confirm a plan before starting; pause and resume are safe at any time.
      </p>
      <form
        className="plan-create-form"
        aria-label="New task plan"
        onSubmit={(e) => { e.preventDefault(); submitPlan(); }}
      >
        <input aria-label="Plan goal" placeholder="Goal of the new plan…" value={goal} maxLength={2048} onChange={(e) => setGoal(e.target.value)} />
        <select aria-label="Plan level" value={level} onChange={(e) => setLevel(e.target.value as PlanLevel)}>
          <option value="basic">Basic</option>
          <option value="medium">Medium</option>
          <option value="thinking">Thinking</option>
        </select>
        <button type="submit" disabled={!goal.trim()}>New plan</button>
      </form>
      {!plan ? (
        <div className="task-empty">
          <p>No task plan yet. Describe a goal to create the first plan.</p>
          {onLoadLatest ? <button type="button" onClick={onLoadLatest}>Restore latest plan</button> : null}
        </div>
      ) : (
        <>
          <header className="tasks-header" aria-label="Current plan">
            <div>
              <div className="tasks-title">{plan.goal}</div>
              <div className="tasks-sub">
                {plan.level} · {plan.status} · {progress.total} total · {progress.succeeded} done · {progress.percent}%
              </div>
            </div>
            <div className="tasks-actions">
              {plan.status === "draft" ? <button type="button" onClick={onConfirm}>Confirm</button> : null}
              {plan.status === "confirmed" ? <button type="button" onClick={onStart}>Start</button> : null}
              {plan.status === "running" ? <button type="button" onClick={onPause}>Pause</button> : null}
              {plan.status === "paused" ? <button type="button" onClick={onResume}>Resume</button> : null}
              {plan.status === "running" || plan.status === "paused" ? <button type="button" onClick={onCancel}>Cancel</button> : null}
              <button type="button" onClick={onSave}>Save plan</button>
            </div>
          </header>
          <div className="tasks-progress" aria-label="Plan progression">
            <div className="tasks-progress-bar">
              <div className="tasks-progress-fill" style={{ width: progress.percent + "%" }} />
            </div>
            <span>{progress.succeeded}/{progress.total}</span>
          </div>
          {editable ? (
            <form
              className="plan-create-form task-add-form"
              aria-label="Add task"
              onSubmit={(e) => { e.preventDefault(); submitTask(); }}
            >
              <input aria-label="Task title" placeholder="Title of the new task…" value={taskTitle} maxLength={512} onChange={(e) => setTaskTitle(e.target.value)} />
              <select aria-label="Task agent" value={taskAgent} onChange={(e) => setTaskAgent(e.target.value)}>
                {TASK_AGENTS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <button type="submit" disabled={!taskTitle.trim() || !plan}>Add task</button>
            </form>
          ) : null}
          <div className="tasks-body" aria-label="Plan tasks">
            {plan.tasks.length === 0 ? (
              <div className="task-empty"><p>This plan has no tasks yet. Add tasks, then confirm it.</p></div>
            ) : (
              plan.tasks.map((task) => (
                <div
                  key={task.id}
                  className={"task-item task-" + task.state}
                  role="button"
                  tabIndex={0}
                  aria-expanded={expanded === task.id}
                  onClick={() => setExpanded(expanded === task.id ? null : task.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setExpanded(expanded === task.id ? null : task.id); } }}
                >
                  <div className="task-row">
                    <span className="task-mark">{STATE_MARKS[task.state]}</span>
                    <strong>{task.id}</strong> <span className="task-title">{task.title}</span> <span className="task-agent">({task.agent})</span>
                    {task.dependencies.length ? <span className="task-deps">deps:{task.dependencies.join(",")}</span> : null}
                  </div>
                  {expanded === task.id ? <TaskDetails task={task} /> : null}
                  <TaskActions task={task} plan={plan} onEditTitle={onEditTitle} onRetry={onRetry} onDelete={onDelete} />
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}