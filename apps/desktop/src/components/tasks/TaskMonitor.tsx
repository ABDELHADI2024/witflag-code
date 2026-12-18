// Mission 08 (M08-A01/A02): the always-visible Task monitor aside, moved out
// of App.tsx, now wrapped in a resizable dock. The dock sits in section.body
// (flex row) between the conversation and the assistant panel: a vertical
// handle resizes the panel width (mouse drag, double-click reset, keyboard
// alternative), the toggle hides the panel without stopping the runner (the
// execution lives in the main process), and width/collapsed state persists in
// localStorage. The aside markup is unchanged, so Mission 07 E2E selectors
// keep working.
import { useCallback, useEffect, useState } from "react";
import type { TaskPlanModel } from "../../hooks/useTaskPlan";
import { PanelResizer } from "../layout/PanelResizer";

const MIN_PANEL_WIDTH = 240;
const DEFAULT_PANEL_WIDTH = 300;
const TOGGLE_WIDTH = 28;
const RESIZER_WIDTH = 5;
const STORAGE_KEY = "witflag.desktop.tasks-panel";

function loadPersisted(): { width: number; collapsed: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { width?: unknown; collapsed?: unknown };
      const width = typeof parsed.width === "number" && Number.isFinite(parsed.width) ? parsed.width : DEFAULT_PANEL_WIDTH;
      return { width, collapsed: parsed.collapsed === true };
    }
  } catch { /* corrupted storage falls back to defaults */ }
  return { width: DEFAULT_PANEL_WIDTH, collapsed: false };
}

export function TaskMonitor({ plan }: { plan: TaskPlanModel }) {
  const { currentPlan, taskPanelExpanded, setTaskPanelExpanded, confirmTaskDelete, setConfirmTaskDelete, taskNew, taskConfirm, taskStart, taskPause, taskResume, taskCancel, taskRetry, taskEditTitle, taskDelete } = plan;
  const [panelWidth, setPanelWidth] = useState(() => Math.min(640, Math.max(MIN_PANEL_WIDTH, Math.floor(window.innerWidth * 0.5)), Math.max(MIN_PANEL_WIDTH, loadPersisted().width)));
  const [collapsed, setCollapsed] = useState(() => loadPersisted().collapsed);

  // The panel can never hide more than half of the window (the conversation
  // stays visible) and is re-clamped when the window itself is resized.
  const maxPanelWidth = useCallback(() => Math.min(640, Math.max(MIN_PANEL_WIDTH, Math.floor(window.innerWidth * 0.5))), []);
  const clampWidth = useCallback((w: number) => Math.min(maxPanelWidth(), Math.max(MIN_PANEL_WIDTH, w)), [maxPanelWidth]);

  useEffect(() => {
    const onResize = () => setPanelWidth(w => clampWidth(w));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampWidth]);

  const persist = useCallback((width: number, isCollapsed: boolean) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ width, collapsed: isCollapsed })); } catch { /* storage unavailable */ }
  }, []);

  const commitWidth = useCallback((w: number) => { const clamped = clampWidth(w); setPanelWidth(clamped); persist(clamped, collapsed); }, [clampWidth, collapsed, persist]);
  const resetWidth = useCallback(() => { commitWidth(DEFAULT_PANEL_WIDTH); }, [commitWidth]);
  const toggleCollapsed = useCallback(() => { setCollapsed(c => { const next = !c; persist(clampWidth(panelWidth), next); return next; }); }, [clampWidth, panelWidth, persist]);

  return (
    <div className={"tasks-dock" + (collapsed ? " collapsed" : "")} style={{ width: collapsed ? TOGGLE_WIDTH : TOGGLE_WIDTH + RESIZER_WIDTH + panelWidth }} aria-label="Task Agent dock">
      <button type="button" className="tasks-dock-toggle" aria-label={collapsed ? "Show tasks panel" : "Hide tasks panel"} aria-expanded={!collapsed} title={collapsed ? "Show tasks panel" : "Hide tasks panel (tasks keep running)"} onClick={toggleCollapsed}>{collapsed ? "«" : "»"}</button>
      {!collapsed && <PanelResizer width={panelWidth} min={MIN_PANEL_WIDTH} max={maxPanelWidth()} onWidthChange={setPanelWidth} onWidthCommit={commitWidth} onReset={resetWidth} label="Resize the tasks panel" />}
      <aside className="tasks-panel" aria-label="Task Agent"><div className="tasks-header"><div><div className="tasks-title">TASKS</div><div className="tasks-sub">{currentPlan?(currentPlan.tasks.length+" total · "+currentPlan.tasks.filter(t=>t.state==="succeeded").length+" done · "+currentPlan.tasks.filter(t=>t.state==="running").length+" active · "+currentPlan.tasks.filter(t=>t.state==="blocked").length+" blocked · "+(currentPlan.tasks.length?Math.round(100*currentPlan.tasks.filter(t=>t.state==="succeeded").length/currentPlan.tasks.length):0)+"%"):"0 total"}</div>{currentPlan&&currentPlan.status==="paused"?<div className="tasks-active-note" role="status">{currentPlan.tasks.filter(t=>t.state==="running").length>0?"Paused — "+currentPlan.tasks.filter(t=>t.state==="running").length+" operation(s) still active (non-interruptible); results obtained so far are preserved.":"Paused — all active operations settled. Resume to continue."}</div>:null}</div><div className="tasks-actions"><button onClick={()=>taskNew("New goal","medium")}>New plan</button>{currentPlan&&currentPlan.status==="draft"&&<button onClick={taskConfirm}>Confirm</button>}{currentPlan&&currentPlan.status==="confirmed"&&<button onClick={taskStart}>Start</button>}{currentPlan&&currentPlan.status==="running"&&<button onClick={taskPause}>Pause</button>}{currentPlan&&currentPlan.status==="paused"&&<button onClick={taskResume}>Resume</button>}{currentPlan&&(currentPlan.status==="running"||currentPlan.status==="paused")&&<button onClick={taskCancel}>Cancel</button>}</div></div><div className="tasks-body" style={{overflowY:"auto"}}>{currentPlan?(<><div className="tasks-progress"><div className="tasks-progress-bar"><div className="tasks-progress-fill" style={{width:(currentPlan.tasks.length?Math.round(100*currentPlan.tasks.filter(t=>t.state==="succeeded").length/currentPlan.tasks.length):0)+"%"}}></div></div><span>{currentPlan.tasks.filter(t=>t.state==="succeeded").length}/{currentPlan.tasks.length}</span></div>{currentPlan.tasks.map(t=>{const mark={succeeded:"✓",failed:"✗",running:"▶",pending:"○",blocked:"⊘",cancelled:"✕"}[t.state];return <div key={t.id} className={"task-item task-"+t.state} onClick={()=>setTaskPanelExpanded(taskPanelExpanded===t.id?null:t.id)} style={{borderBottom:"1px solid #334155",padding:"8px 0",cursor:"pointer"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><span className="task-mark">{mark}</span><strong>{t.id}</strong> <span className="task-title">{t.title}</span> <span className="task-agent">({t.agent})</span>{t.dependencies.length>0&&<span className="task-deps">deps:{t.dependencies.join(",")}</span>}</div>{taskPanelExpanded===t.id&&<div className="task-details" style={{marginTop:6,fontSize:12,color:"#94a3b8"}}>{t.objective&&<div><strong>Objective:</strong> {t.objective}</div>}{t.expectedResult&&<div><strong>Expected:</strong> {t.expectedResult}</div>}{t.microTasks&&t.microTasks.length>0&&<div><strong>Steps:</strong> {t.microTasks.join(" → ")}</div>}{t.validation&&t.validation.length>0&&<div><strong>Validation:</strong> {t.validation.join("; ")}</div>}{t.error&&<div style={{color:"#f87171"}}><strong>Error:</strong> {t.error}</div>}</div>}<div className="task-actions" style={{marginTop:6,display:"flex",gap:6}}>{t.state==="pending"?(<><button onClick={()=>taskEditTitle(currentPlan.id,t.id,window.prompt("New title:",t.title)||t.title)}>Edit</button>{currentPlan.status==="confirmed"&&<button onClick={()=>taskStart()}>Start</button>}</>):t.state==="running"?(<><button onClick={()=>taskPause()}>Pause</button><button onClick={()=>taskCancel()}>Cancel</button></>):t.state==="failed"?(<><button onClick={()=>taskRetry(t.id)}>Retry</button><button onClick={()=>{if(confirmTaskDelete===t.id){void taskDelete(currentPlan.id,t.id);setConfirmTaskDelete(null);}else{setConfirmTaskDelete(t.id);}}}>{confirmTaskDelete===t.id?"Confirm delete?":"Delete"}</button></>):null}</div></div>})}</>):<div className="task-empty"><p>No task plan yet.</p><button onClick={()=>taskNew("New goal","medium")}>Create plan</button></div>}</div></aside>
    </div>
  );
}
