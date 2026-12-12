export type TaskState = "pending" | "running" | "succeeded" | "failed" | "blocked" | "cancelled";
export interface Task { readonly id: string; readonly dependencies: readonly string[]; readonly state: TaskState }
export interface MissionEvent { readonly missionId: string; readonly taskId: string; readonly at: string; readonly state: TaskState }
export type Verdict = "PASS" | "FAIL" | "BLOCKED" | "NOT_RUN";
export interface Evidence { readonly revision: string; readonly taskId: string; readonly verdict: Verdict; readonly artifactIds: readonly string[] }
