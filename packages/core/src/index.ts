import type { Task, TaskState } from "../../contracts/src/index.ts";
const transitions: Record<TaskState, readonly TaskState[]> = {
 pending:["running","blocked","cancelled"], running:["succeeded","failed","cancelled"], succeeded:[], failed:[], blocked:[], cancelled:[]
};
export function transition(task: Task, next: TaskState): Task {
 if (!transitions[task.state].includes(next)) throw new Error("Invalid task transition");
 return {...task,state:next};
}
export function validateGraph(tasks: readonly Task[]): void {
 const byId = new Map(tasks.map(t=>[t.id,t]));
 if (byId.size !== tasks.length || tasks.some(t=>!t.id.trim())) throw new Error("Invalid task IDs");
 const active = new Set<string>(), done = new Set<string>();
 function visit(id:string):void {
  if(active.has(id)) throw new Error("Dependency cycle");
  if(done.has(id)) return;
  const task=byId.get(id); if(!task) throw new Error("Unknown dependency");
  active.add(id); for(const dep of task.dependencies) visit(dep); active.delete(id); done.add(id);
 }
 for(const task of tasks) visit(task.id);
}
export function readyTasks<T extends Task>(tasks: readonly T[]): T[] {
 validateGraph(tasks);
 const states=new Map(tasks.map(t=>[t.id,t.state]));
 return tasks.filter(t=>t.state==="pending" && t.dependencies.every(d=>states.get(d)==="succeeded"));
}
export function blockedTasks<T extends Task>(tasks: readonly T[]): T[] {
 validateGraph(tasks);
 const blocked=new Set(tasks.filter(t=>["failed","blocked","cancelled"].includes(t.state)).map(t=>t.id));
 let changed=true;
 while(changed){changed=false;for(const t of tasks)if(t.state==="pending"&&!blocked.has(t.id)&&t.dependencies.some(d=>blocked.has(d))){blocked.add(t.id);changed=true;}}
 return tasks.filter(t=>t.state==="pending"&&blocked.has(t.id));
}
