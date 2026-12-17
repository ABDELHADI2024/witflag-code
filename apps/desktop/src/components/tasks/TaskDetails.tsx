import type { DesktopTask } from "../../types/witflag";

// Read-only detail view for one task: objective, expected result, steps,
// validation, dependencies, tools, result and error.
export function TaskDetails({ task }: { task: DesktopTask }) {
  return (
    <div className="task-details">
      {task.objective ? <div><strong>Objective:</strong> {task.objective}</div> : null}
      {task.expectedResult ? <div><strong>Expected:</strong> {task.expectedResult}</div> : null}
      {task.microTasks && task.microTasks.length ? <div><strong>Steps:</strong> {task.microTasks.join(" → ")}</div> : null}
      {task.validation && task.validation.length ? <div><strong>Validation:</strong> {task.validation.join("; ")}</div> : null}
      {task.dependencies.length ? <div><strong>Dependencies:</strong> {task.dependencies.join(", ")}</div> : null}
      {task.tools && task.tools.length ? <div><strong>Tools:</strong> {task.tools.join(", ")}</div> : null}
      {task.result ? <div><strong>Result:</strong> {task.result}</div> : null}
      {task.error ? <div className="task-error"><strong>Error:</strong> {task.error}</div> : null}
    </div>
  );
}