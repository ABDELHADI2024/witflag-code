// Single source of truth for the renderer↔main-process API (Mission 07,
// M07-FIX-003). Every method exposed by preload.cjs is typed here; the
// contract test (apps/desktop/test/ipc-contracts.test.mjs) verifies that each
// entry maps to a real preload method and a real ipcMain handler, and that no
// handler exists without a consumer. Engine types (Plan, Message, Role,
// Capability) are imported from the shared packages, never redefined.
import type { Plan } from "../../../../packages/missions/src/index.ts";
import type { Message as ChatMessage } from "../../../../packages/providers/src/index.ts";
import type { Role } from "../../../../packages/agents/src/index.ts";
import type { Capability } from "../../../../packages/policy/src/index.ts";

// ---------------------------------------------------------------------------
// Task Agent (Lot 07/42)
// ---------------------------------------------------------------------------
export type TaskState = "pending" | "running" | "succeeded" | "failed" | "blocked" | "cancelled";
export type PlanLevel = "basic" | "medium" | "thinking";
export type PlanStatus = "draft" | "confirmed" | "running" | "paused" | "done" | "failed" | "cancelled";

export interface DesktopTask {
  id: string;
  title: string;
  agent: string;
  state: TaskState;
  dependencies: string[];
  result?: string | null;
  error?: string | null;
  objective?: string | null;
  expectedResult?: string | null;
  microTasks?: string[];
  files?: string[];
  tools?: string[];
  risks?: string[];
  validation?: string[];
}

export interface DesktopTaskPlan {
  id: string;
  goal: string;
  level: PlanLevel | string;
  status: PlanStatus | string;
  tasks: DesktopTask[];
  createdAt: string;
}

export interface TaskProgress {
  total: number;
  succeeded: number;
  failed: number;
  running: number;
  pending: number;
  blocked: number;
  percent: number;
}

export interface TaskPlanSummary {
  id: string;
  goal: string;
  status: string;
  progress: TaskProgress;
}

export type TaskPatch = {
  title?: string;
  objective?: string;
  expectedResult?: string;
  agent?: string;
  dependencies?: string[];
  files?: string[];
  tools?: string[];
  risks?: string[];
  validation?: string[];
};

// Optional fields are defensive: handlers read them across event variants.
export type TaskEventData =
  | { type: "plan-created"; planId: string; plan?: DesktopTaskPlan; progress?: TaskProgress }
  | { type: "plan-confirmed"; planId: string }
  | { type: "plan-unconfirmed"; planId: string }
  | { type: "plan-started"; planId: string; progress?: TaskProgress }
  | { type: "plan-updated"; planId: string; status?: string; progress?: TaskProgress }
  | { type: "plan-paused"; planId: string; progress?: TaskProgress }
  | { type: "plan-resumed"; planId: string; progress?: TaskProgress }
  | { type: "plan-cancelled"; planId: string; progress?: TaskProgress }
  | { type: "plan-failed"; planId: string; progress?: TaskProgress; error?: string }
  | { type: "task-started"; planId: string; taskId: string; state?: TaskState; error?: string | null; result?: string | null; progress?: TaskProgress }
  | { type: "task-updated"; planId: string; taskId: string; state?: TaskState; error?: string | null; result?: string | null; progress?: TaskProgress }
  | { type: "task-retried"; planId: string; taskId: string; state?: TaskState; error?: string | null; result?: string | null; progress?: TaskProgress }
  | { type: "task-edited"; planId: string; taskId: string; progress?: TaskProgress }
  | { type: "task-deleted"; planId: string; taskId: string; progress?: TaskProgress }
  | { type: "task-reordered"; planId: string; progress?: TaskProgress }
  | { type: "plan-regenerated"; planId: string; progress?: TaskProgress; preserved?: number; applied?: number; unchanged?: number };

// Mission 08 (M08-A04): provider-driven regeneration with preview.
export type SuggestScope = "task" | "range" | "full";

export interface ProposalTask {
  id?: string;
  title: string;
  agent?: string;
  objective?: string;
  expectedResult?: string;
  microTasks?: string[];
  files?: string[];
  tools?: string[];
  risks?: string[];
  validation?: string[];
  dependencies?: string[];
}

export interface TaskSuggestInput {
  planId: string;
  scope: SuggestScope;
  taskId?: string;
  fromIndex?: number;
  toIndex?: number;
}

export interface TaskSuggestResult {
  scope: SuggestScope;
  taskId?: string;
  fromIndex?: number;
  toIndex?: number;
  goal: string;
  level: string;
  tasks: ProposalTask[];
}

export interface TaskProposalApplyResult {
  id: string;
  status: string;
  preserved: number;
  applied: number;
  unchanged: number;
}

// ---------------------------------------------------------------------------
// Agent Manager (Lot 08/09/10/11/12)
// ---------------------------------------------------------------------------
export type AgentState = "idle" | "disabled";

export interface AgentInstance {
  id: string;
  role: Role;
  specialty: string;
  provider: string;
  model: string;
  tools: string[];
  permissions: Capability[];
  budget: number;
  context: Record<string, unknown>;
  state: AgentState | string;
  tasks: string[];
  history: unknown[];
  createdAt: string;
}

export interface AgentCreateInput {
  id: string;
  role: string;
  specialty: string;
  provider?: string;
  model?: string;
  tools?: string[];
  permissions?: string[];
  budget?: number;
  context?: Record<string, unknown>;
}

export interface AgentConfigureInput {
  provider?: string;
  model?: string;
  tools?: string[];
  permissions?: string[];
  budget?: number;
}

export interface AgentMessageInput {
  from: string;
  to: string;
  type: string;
  payload?: unknown;
  depth?: number;
}

export type AgentEventData =
  | { type: "agent-created"; agent: AgentInstance }
  | { type: "agent-edited"; agentId: string; agent: AgentInstance }
  | { type: "agent-configured"; agentId: string; agent: AgentInstance }
  | { type: "agent-enabled"; agentId: string; agent: AgentInstance }
  | { type: "agent-disabled"; agentId: string; agent: AgentInstance }
  | { type: "agent-deleted"; agentId: string }
  | { type: "agent-imported"; agent: AgentInstance }
  | { type: "agent-message"; message: { from: string; to: string; type: string; payload?: unknown; depth: number; timestamp: string } };

// ---------------------------------------------------------------------------
// Mission state snapshot (packages/persistence MissionStore.latest)
// ---------------------------------------------------------------------------
export interface MissionStateSnapshot {
  workspaceId: string;
  missionId: string;
  revision: number;
  plan: Plan | undefined;
  tasks: { id: string; state: string }[];
  state: string;
  updatedAt: string;
  events: { sequence: number; event: { at?: string; taskId?: string; state?: string } }[];
  result?: unknown;
}

// ---------------------------------------------------------------------------
// Chat streaming events (provider:chat:event)
// ---------------------------------------------------------------------------
export type ChatEventData =
  | { chatId: string; event: { type: "text"; text: string } }
  | { chatId: string; event: { type: "usage"; inputTokens: number; outputTokens: number } }
  | { chatId: string; event: { type: "tool"; toolId: string; status: "started" | "returned" | "failed" } }
  | { chatId: string; event: { type: "continuity"; from: { providerId: string; modelId: string }; to: { providerId: string; modelId: string }; reason: string; status: "switching" | "resumed" | "failed" } }
  | { chatId: string; event: { type: "done"; text: string; usage?: { inputTokens: number; outputTokens: number; costMicros?: number | null; sessionCostMicros?: number | null; workspaceCostMicros?: number | null; unpricedRequests?: number }; transcript?: ChatMessage[] } }
  | { chatId: string; event: { type: "error"; message: string } };

export interface ChatStartPayload {
  chatId: string;
  prompt?: string;
  messages?: ChatMessage[];
  providerId: string;
  modelId: string;
  endpoint?: string;
  pricing?: { inputMicrosPerMillion: number; outputMicrosPerMillion: number };
}

export interface ProviderUsageSummary {
  session?: { inputTokens: number; outputTokens: number; costMicros: number | null };
}

export interface MemoryInput {
  id: string;
  kind: "fact" | "decision" | "incident" | "summary";
  revision: string;
  sourceId: string;
  text: string;
  createdAt: number;
}

export interface MemoryRecord {
  id: string;
  kind: "fact" | "decision" | "incident" | "summary";
  text: string;
  revision: string;
  sourceId: string;
  scope: { visibility: string };
}

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  description: string;
  status: string;
}

export type GitQuery = "status" | "diff" | "staged" | "log" | "branches";

// ---------------------------------------------------------------------------
// The complete window.witflag surface (preload.cjs exposes exactly this).
// ---------------------------------------------------------------------------
export interface WitflagApi {
  // Workspace and editor
  extensionCatalog(): Promise<CatalogItem[]>;
  openWorkspace(): Promise<string | null>;
  listFiles(): Promise<string[]>;
  search(query: string): Promise<{ matches: { path: string; line: number }[]; skipped: number; truncated: boolean }>;
  readFile(name: string): Promise<string>;
  saveDraft(name: string, replacement: string): Promise<{ checkpoint: string; status: "verified" }>;
  gitQuery(query: GitQuery): Promise<{ query: string; output: string }>;
  // Providers (BYOK)
  setProviderKey(providerId: string, key: string, endpoint: string): Promise<{ configured: boolean; endpoint?: string }>;
  providerKeyStatus(providerId: string): Promise<{ configured: boolean; endpoint?: string }>;
  deleteProviderKey(providerId: string): Promise<{ configured: boolean }>;
  providerBudget(providerId: string): Promise<{ costMicros: number; tokens: number } | undefined>;
  providerUsage(): Promise<ProviderUsageSummary | undefined>;
  providerChat(payload: string | { prompt: string; providerId: string; modelId: string; endpoint?: string }): Promise<{ text: string; usage?: { inputTokens: number; outputTokens: number } }>;
  providerCatalog(): Promise<{ providerId: string; modelId?: string; endpoint?: string }[]>;
  chatStart(payload: ChatStartPayload): Promise<{ chatId: string }>;
  chatCancel(chatId: string): Promise<{ cancelled: boolean }>;
  onChatEvent(cb: (data: ChatEventData) => void): () => void;
  // Memory, continuity, persisted missions and conversations
  memoryAppend(input: MemoryInput): Promise<unknown>;
  memoryList(revision: string, limit: number): Promise<MemoryRecord[]>;
  continuitySave(input: unknown): Promise<unknown>;
  continuityLoad(missionId: string): Promise<unknown>;
  missionSavePlan(plan: Plan): Promise<unknown>;
  missionLoad(missionId: string): Promise<MissionStateSnapshot | undefined>;
  missionLoadLatest(): Promise<MissionStateSnapshot | undefined>;
  conversationLoad(): Promise<{ messages: ChatMessage[]; route: { providerId: string; modelId: string }; sequence: number } | undefined>;
  conversationSave(messages: ChatMessage[], providerId: string, modelId: string): Promise<{ saved: boolean; sequence: number }>;
  // Browser (containment enforced in the main process)
  browserLaunch(sessionId: string): Promise<{ sessionId: string; ok: boolean }>;
  browserAct(sessionId: string, action: unknown, actor: "human" | "agent"): Promise<{ ok: boolean }>;
  browserScreenshot(sessionId: string): Promise<string>;
  browserText(sessionId: string): Promise<{ text: string; errors: string[] }>;
  browserClose(sessionId: string): Promise<{ ok: boolean }>;
  browserPause(sessionId: string): Promise<{ ok: boolean }>;
  browserResume(sessionId: string): Promise<{ ok: boolean }>;
  browserMode(sessionId: string, mode: string): Promise<{ ok: boolean }>;
  browserNewTab(sessionId: string, url: string): Promise<string>;
  browserCloseTab(sessionId: string, tabId: string): Promise<{ ok: boolean }>;
  browserSwitchTab(sessionId: string, tabId: string): Promise<{ ok: boolean }>;
  // Task Agent (Lot 07/42)
  taskPlanCreate(plan: { id?: string; goal: string; level?: PlanLevel | string; tasks: { id?: string; title: string; agent?: string; dependencies?: string[]; objective?: string; expectedResult?: string; microTasks?: string[]; files?: string[]; tools?: string[]; risks?: string[]; validation?: string[] }[] }): Promise<{ id: string; plan: DesktopTaskPlan }>;
  taskPlanLoad(planId: string): Promise<{ id: string; plan: DesktopTaskPlan }>;
  taskPlanLoadLatest(): Promise<{ id: string; plan: DesktopTaskPlan }>;
  taskPlanConfirm(planId: string): Promise<{ id: string; status: string }>;
  taskPlanStart(planId: string): Promise<{ id: string; status: string }>;
  taskPlanPause(planId: string): Promise<{ id: string; status: string }>;
  taskPlanResume(planId: string): Promise<{ id: string; status: string }>;
  taskPlanCancel(planId: string): Promise<{ id: string; status: string }>;
  taskPlanRetry(planId: string, taskId: string): Promise<{ id: string; progress: TaskProgress }>;
  taskPlanEdit(planId: string, taskId: string, patch: TaskPatch): Promise<{ id: string; progress: TaskProgress }>;
  taskPlanDelete(planId: string, taskId: string): Promise<{ id: string; progress: TaskProgress }>;
  taskPlanReorder(planId: string, fromIndex: number, toIndex: number): Promise<{ id: string; progress: TaskProgress }>;
  taskPlanRegenerate(planId: string, tasks: { id?: string; title: string; agent?: string; dependencies?: string[] }[]): Promise<{ id: string; progress: TaskProgress }>;
  taskPlanSave(planId: string): Promise<unknown>;
  // Mission 08 (M08-A04): regeneration with preview (the proposal is returned
  // first, applied only after explicit user confirmation).
  taskPlanSuggest(input: TaskSuggestInput): Promise<TaskSuggestResult>;
  taskPlanApplyProposal(input: TaskSuggestInput & { tasks: ProposalTask[] }): Promise<TaskProposalApplyResult>;
  onTaskEvent(cb: (data: TaskEventData) => void): () => void;
  taskPlansSubscribe(): void;
  // Agent Manager (Lot 08/09/10/11/12)
  agentCreate(agentDef: AgentCreateInput): Promise<{ id: string; state: string }>;
  agentEdit(agentId: string, patch: AgentConfigureInput & { context?: Record<string, unknown> }): Promise<{ id: string; agent: AgentInstance }>;
  agentDuplicate(agentId: string, newId?: string): Promise<{ id: string; state: string }>;
  agentConfigure(agentId: string, config: AgentConfigureInput): Promise<{ id: string; agent: AgentInstance }>;
  agentEnable(agentId: string): Promise<{ id: string; state: string }>;
  agentDisable(agentId: string): Promise<{ id: string; state: string }>;
  agentDelete(agentId: string): Promise<{ id: string }>;
  agentImport(agentDef: AgentCreateInput & { state?: string; createdAt?: string }): Promise<{ id: string }>;
  agentExport(agentId: string): Promise<{ id: string; agent: AgentInstance }>;
  agentList(): Promise<AgentInstance[]>;
  agentMessage(msg: AgentMessageInput): Promise<{ accepted: boolean }>;
  onAgentEvent(cb: (data: AgentEventData) => void): () => void;
  agentSubscribe(): void;
}

declare global {
  interface Window {
    witflag: WitflagApi;
  }
}