// Mission 08 (M08-A01): task plan state, actions and runner-event
// synchronisation moved verbatim out of App.tsx into a dedicated hook.
// Behaviour is unchanged: the UI stays in sync with the main-process
// TaskPlanRegistry through task:event events (Mission 07 contract).
import { useEffect, useState } from "react";
import type { DesktopTaskPlan, PlanLevel, TaskPlanSummary, TaskProgress, TaskSuggestResult, SuggestScope } from "../types/witflag";
import type { Notification } from "../app-core";

export type NotifyFn = (level: Notification["level"], message: string) => void;

const ZERO_TASK_PROGRESS: TaskProgress = { total: 0, succeeded: 0, failed: 0, running: 0, pending: 0, blocked: 0, percent: 0 };

export interface TaskPlanModel {
  taskPlans: TaskPlanSummary[];
  currentPlan: DesktopTaskPlan | null;
  taskPanelExpanded: string | null;
  setTaskPanelExpanded: (id: string | null) => void;
  confirmTaskDelete: string | null;
  setConfirmTaskDelete: (id: string | null) => void;
  taskNew: (goal: string, level?: PlanLevel) => Promise<void>;
  taskAdd: (title: string, agent?: string) => Promise<void>;
  taskConfirm: () => Promise<void>;
  taskStart: () => Promise<void>;
  taskPause: () => Promise<void>;
  taskResume: () => Promise<void>;
  taskCancel: () => Promise<void>;
  taskRetry: (taskId: string) => Promise<void>;
  taskEditTitle: (planId: string, taskId: string, newTitle: string) => Promise<void>;
  taskDelete: (planId: string, taskId: string) => Promise<void>;
  taskReorder: (planId: string, from: number, to: number) => Promise<void>;
  taskRegenerate: (planId: string) => Promise<void>;
  taskSave: (planId: string) => Promise<void>;
  taskLoadLatest: () => Promise<void>;
  // Mission 08 (M08-A04): regeneration with preview.
  taskSuggest: (scope: SuggestScope, opts?: { taskId?: string; fromIndex?: number; toIndex?: number }) => Promise<TaskSuggestResult>;
  taskApplyProposal: (proposal: TaskSuggestResult) => Promise<void>;
}

export interface TaskProviderRoute { providerId: string; modelId: string; endpoint: string; }

export function useTaskPlan(notify: NotifyFn, providerRoute: TaskProviderRoute): TaskPlanModel {
  const [taskPlans, setTaskPlans] = useState<TaskPlanSummary[]>([]);
  const [currentPlan, setCurrentPlan] = useState<DesktopTaskPlan | null>(null);
  const [taskPanelExpanded, setTaskPanelExpanded] = useState<string | null>(null);
  const [confirmTaskDelete, setConfirmTaskDelete] = useState<string | null>(null);

  useEffect(() => {
    const off = window.witflag.onTaskEvent(data => {
      const progress = "progress" in data ? data.progress : undefined;
      if (data.type === "plan-created" || data.type === "plan-updated" || data.type === "plan-started" || data.type === "plan-paused" || data.type === "plan-resumed" || data.type === "plan-cancelled" || data.type === "plan-failed") {
        setTaskPlans(old => {
          const found = old.find(x => x.id === data.planId);
          if (found) {
            const status = data.type === "plan-updated" && "status" in data && data.status ? data.status : found.status;
            if (!progress && status === found.status) return old;
            return old.map(x => x.id === data.planId ? { ...x, status, progress: progress ?? x.progress } : x);
          }
          if (data.type === "plan-created") return [...old, { id: data.planId, goal: "", status: "draft", progress: progress ?? ZERO_TASK_PROGRESS }];
          return old;
        });
        // Keep the current plan's status in sync so the execution controls
        // (Start/Pause/Resume/Cancel) reflect the real runner state.
        setCurrentPlan(old => {
          if (!old || old.id !== data.planId) return old;
          let status = old.status;
          if (data.type === "plan-started" || data.type === "plan-resumed") status = "running";
          else if (data.type === "plan-paused") status = "paused";
          else if (data.type === "plan-cancelled") status = "cancelled";
          else if (data.type === "plan-failed") status = "failed";
          else if (data.type === "plan-updated" && "status" in data && data.status) status = data.status;
          else if (data.type === "plan-created" && data.plan) status = data.plan.status;
          return status === old.status && data.type !== "plan-cancelled" ? old : {
            ...old,
            status,
            ...(data.type === "plan-cancelled" ? {
              tasks: old.tasks.map(task => task.state === "pending" || task.state === "running" ? { ...task, state: "cancelled" as const } : task),
            } : {}),
          };
        });
      }
      if (data.type === "plan-confirmed" || data.type === "plan-unconfirmed") {
        const status = data.type === "plan-confirmed" ? "confirmed" : "draft";
        setCurrentPlan(old => old && old.id === data.planId ? { ...old, status } : old);
      }
      if (data.type === "task-started" || data.type === "task-updated" || data.type === "task-retried") {
        setCurrentPlan(old => {
          if (!old || old.id !== data.planId) return old;
          const tasks = [...old.tasks];
          const idx = tasks.findIndex(t => t.id === data.taskId);
          if (idx >= 0) tasks[idx] = { ...tasks[idx], state: data.type === "task-started" ? "running" : data.state ?? tasks[idx].state, error: data.error ?? tasks[idx].error, result: data.result ?? tasks[idx].result };
          return { ...old, tasks };
        });
        if (progress) setTaskPlans(old => old.map(x => x.id === data.planId ? { ...x, progress } : x));
      }
      if (data.type === "task-edited" || data.type === "task-reordered" || data.type === "plan-regenerated") {
        window.witflag.taskPlanLoad(data.planId).then(r => { setCurrentPlan(old => old && old.id === r.id ? r.plan : old); if (progress) setTaskPlans(old => old.map(x => x.id === r.id ? { ...x, progress } : x)); }).catch(() => { });
      }
      if (data.type === "task-deleted") {
        setCurrentPlan(old => old && old.id === data.planId ? { ...old, tasks: old.tasks.filter(t => t.id !== data.taskId) } : old);
      }
    });
    return off;
  }, []);

  useEffect(() => { window.witflag.taskPlansSubscribe?.(); }, []);

  async function taskNew(goal: string, level: PlanLevel = "medium") { try { const r = await window.witflag.taskPlanCreate({ goal, level, tasks: [] }); setCurrentPlan({ id: r.id, goal, level, status: "draft", tasks: [], createdAt: new Date().toISOString() }); setTaskPlans(old => [...old.filter(x => x.id !== r.id), { id: r.id, goal, status: "draft", progress: ZERO_TASK_PROGRESS }]); notify("info", "Task plan created. Add tasks, then Confirm."); } catch (e: unknown) { notify("error", "Plan creation failed: " + (e instanceof Error ? e.message : String(e))); } }
  async function taskAdd(title: string, agent = "executor") { if (!currentPlan) return; const tasks = [...currentPlan.tasks, { id: "t" + (currentPlan.tasks.length + 1), title, agent, state: "pending" as const, dependencies: [] }]; setCurrentPlan({ ...currentPlan, tasks }); try { await window.witflag.taskPlanCreate({ id: currentPlan.id, goal: currentPlan.goal, level: currentPlan.level as PlanLevel, tasks: tasks.map(t => ({ id: t.id, title: t.title, agent: t.agent, dependencies: t.dependencies })) }); } catch (e: unknown) { notify("error", "Failed to save task: " + (e instanceof Error ? e.message : String(e))); } }
  async function taskConfirm() { if (!currentPlan) return; try { await window.witflag.taskPlanConfirm(currentPlan.id); setCurrentPlan(old => old ? { ...old, status: "confirmed" } : null); notify("info", "Plan confirmed. Ready to Start."); } catch (e: any) { notify("error", "Confirm failed: " + e.message); } }
  async function taskStart() { if (!currentPlan) return; try { await window.witflag.taskPlanStart(currentPlan.id); notify("info", "Task Agent started."); } catch (e: any) { notify("error", "Start failed: " + e.message); } }
  async function taskPause() { if (!currentPlan) return; try { await window.witflag.taskPlanPause(currentPlan.id); notify("info", "Paused."); } catch (e: any) { notify("error", "Pause failed: " + e.message); } }
  async function taskResume() { if (!currentPlan) return; try { await window.witflag.taskPlanResume(currentPlan.id); notify("info", "Resumed."); } catch (e: any) { notify("error", "Resume failed: " + e.message); } }
  async function taskCancel() { if (!currentPlan) return; try { await window.witflag.taskPlanCancel(currentPlan.id); notify("info", "Cancelled."); } catch (e: any) { notify("error", "Cancel failed: " + e.message); } }
  async function taskRetry(taskId: string) { if (!currentPlan) return; try { await window.witflag.taskPlanRetry(currentPlan.id, taskId); notify("info", "Task retried."); } catch (e: any) { notify("error", "Retry failed: " + e.message); } }
  async function taskEditTitle(planId: string, taskId: string, newTitle: string) { if (!newTitle.trim()) { notify("error", "Title required"); return; } try { await window.witflag.taskPlanEdit(planId, taskId, { title: newTitle.trim() }); notify("info", "Task updated."); } catch (e: unknown) { notify("error", "Edit failed: " + (e instanceof Error ? e.message : String(e))); } }
  async function taskDelete(planId: string, taskId: string) { try { await window.witflag.taskPlanDelete(planId, taskId); setCurrentPlan(old => old ? { ...old, tasks: old.tasks.filter(t => t.id !== taskId) } : null); notify("info", "Task deleted."); } catch (e: unknown) { notify("error", "Delete failed: " + (e instanceof Error ? e.message : String(e))); } }
  async function taskReorder(planId: string, from: number, to: number) { try { await window.witflag.taskPlanReorder(planId, from, to); notify("info", "Task reordered."); } catch (e: any) { notify("error", "Reorder failed: " + e.message); } }
  async function taskRegenerate(planId: string) { if (!currentPlan) return; try { await window.witflag.taskPlanRegenerate(currentPlan.id, currentPlan.tasks); notify("info", "Plan regenerated."); } catch (e: any) { notify("error", "Regenerate failed: " + e.message); } }
  async function taskSave(planId: string) { try { await window.witflag.taskPlanSave(planId); notify("info", "Plan saved."); } catch (e: any) { notify("error", "Save failed: " + e.message); } }
  async function taskLoadLatest() { try { const r = await window.witflag.taskPlanLoadLatest(); setCurrentPlan(r.plan); notify("info", "Latest plan restored."); } catch { /* no persisted plan yet; the empty state stays */ } }
  // Regeneration (M08-A04): suggest returns a validated proposal (never
  // applied); applyProposal mutates only after explicit user confirmation.
  // Errors propagate to the caller, which surfaces them in the preview panel.
  async function taskSuggest(scope: SuggestScope, opts: { taskId?: string; fromIndex?: number; toIndex?: number } = {}): Promise<TaskSuggestResult> {
    if (!currentPlan) throw Error("No current plan");
    return window.witflag.taskPlanSuggest({ planId: currentPlan.id, scope, ...opts, ...providerRoute });
  }
  async function taskApplyProposal(proposal: TaskSuggestResult) {
    if (!currentPlan) throw Error("No current plan");
    const r = await window.witflag.taskPlanApplyProposal({ planId: currentPlan.id, scope: proposal.scope, taskId: proposal.taskId, fromIndex: proposal.fromIndex, toIndex: proposal.toIndex, tasks: proposal.tasks });
    notify("info", `Proposal applied: ${r.applied} task(s) regenerated, ${r.preserved} executed task(s) preserved.`);
  }

  return {
    taskPlans, currentPlan, taskPanelExpanded, setTaskPanelExpanded, confirmTaskDelete, setConfirmTaskDelete,
    taskNew, taskAdd, taskConfirm, taskStart, taskPause, taskResume, taskCancel, taskRetry,
    taskEditTitle, taskDelete, taskReorder, taskRegenerate, taskSave, taskLoadLatest,
    taskSuggest, taskApplyProposal,
  };
}