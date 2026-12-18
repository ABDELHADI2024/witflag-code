// Mission 08 (M08-A01): agent registry state and actions moved verbatim out
// of App.tsx into a dedicated hook. The registry lives in the main process;
// this hook hydrates it once and keeps it fresh through agent events
// (Mission 07 M07-FIX-001 contract).
import { useEffect, useState } from "react";
import type { AgentInstance } from "../types/witflag";
import type { NotifyFn } from "./useTaskPlan";

export interface AgentsModel {
  agents: Map<string, AgentInstance>;
  loading: boolean;
  error: string;
  agentCreate: (input: { id?: string; role: string; specialty: string; provider: string; model: string }) => Promise<void>;
  agentConfigure: (id: string, patch: { provider?: string; model?: string; budget?: number }) => Promise<void>;
  agentDelete: (id: string) => Promise<void>;
  agentDuplicate: (id: string) => Promise<void>;
  agentEnable: (id: string) => Promise<void>;
  agentDisable: (id: string) => Promise<void>;
  loadProviderModels: (providerId: string) => Promise<string[]>;
}

export function useAgents(notify: NotifyFn): AgentsModel {
  const [agents, setAgents] = useState<Map<string, AgentInstance>>(new Map());
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [agentsError, setAgentsError] = useState("");

  // Agent registry hydration (M07-FIX-001): initial list, then live events.
  // Subscriptions are cleaned up on unmount; load errors are surfaced, not swallowed.
  useEffect(() => {
    let active = true;
    const off = window.witflag.onAgentEvent(data => {
      if (!active) return;
      setAgents(old => {
        const next = new Map(old);
        if (data.type === "agent-deleted") next.delete(data.agentId);
        else if ("agent" in data) next.set(data.agent.id, data.agent);
        return next;
      });
    });
    window.witflag.agentSubscribe();
    window.witflag.agentList().then(list => {
      if (!active) return;
      setAgents(old => {
        const next = new Map(old);
        for (const item of list) next.set(item.id, { ...(next.get(item.id) ?? {}), ...item });
        return next;
      });
      setAgentsError("");
    }).catch((e: unknown) => { if (active) setAgentsError("Agent registry unavailable: " + (e instanceof Error ? e.message : String(e))); })
      .finally(() => { if (active) setAgentsLoading(false); });
    return () => { active = false; off(); };
  }, []);

  async function agentCreate(input: { id?: string; role: string; specialty: string; provider: string; model: string }) {
    const id = input.id ?? (input.role + "-" + input.specialty + "-" + Date.now().toString(36)).replace(/[^a-z0-9-]/g, "-");
    try {
      await window.witflag.agentCreate({ id, role: input.role, specialty: input.specialty, provider: input.provider, model: input.model, tools: [], permissions: [], budget: 0, context: {} });
      notify("info", "Agent created.");
    } catch (e: unknown) { notify("error", "Create failed: " + (e instanceof Error ? e.message : String(e))); }
  }
  async function agentConfigure(id: string, patch: { provider?: string; model?: string; budget?: number }) {
    try { await window.witflag.agentConfigure(id, patch); notify("info", "Agent configured."); } catch (e: unknown) { notify("error", "Configure failed: " + (e instanceof Error ? e.message : String(e))); }
  }
  // Deletion is gated by an inline two-step confirmation in the UI (no native
  // window.confirm: blocking native dialogs are unreliable under automation).
  async function agentDelete(id: string) { try { await window.witflag.agentDelete(id); notify("info", "Agent deleted."); } catch (e: unknown) { notify("error", "Delete failed: " + (e instanceof Error ? e.message : String(e))); } }
  // M07-FIX-002: the main process allocates a guaranteed-unique id; the
  // returned id is authoritative (a requested id may be re-suffixed on collision).
  async function agentDuplicate(id: string) { try { const r = await window.witflag.agentDuplicate(id, id + "-copy"); notify("info", "Agent duplicated as " + r.id + "."); } catch (e: unknown) { notify("error", "Duplicate failed: " + (e instanceof Error ? e.message : String(e))); } }
  async function agentEnable(id: string) { try { await window.witflag.agentEnable(id); notify("info", "Agent enabled."); } catch (e: unknown) { notify("error", "Enable failed: " + (e instanceof Error ? e.message : String(e))); } }
  async function agentDisable(id: string) { try { await window.witflag.agentDisable(id); notify("info", "Agent disabled."); } catch (e: unknown) { notify("error", "Disable failed: " + (e instanceof Error ? e.message : String(e))); } }
  async function loadProviderModels(providerId: string): Promise<string[]> {
    if (providerId === "synthetic") return [];
    const routes = await window.witflag.providerCatalog();
    return routes.filter(r => r.providerId === providerId && r.modelId).map(r => r.modelId as string);
  }

  return {
    agents, loading: agentsLoading, error: agentsError,
    agentCreate, agentConfigure, agentDelete, agentDuplicate, agentEnable, agentDisable, loadProviderModels,
  };
}