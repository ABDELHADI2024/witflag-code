import { useMemo, useState } from "react";
import { SPECIALIZED_AGENTS } from "../../../../../packages/agents/src/catalog.ts";
import { profiles } from "../../../../../packages/agents/src/index.ts";
import type { Role } from "../../../../../packages/agents/src/index.ts";
import type { AgentInstance } from "../../types/witflag";
import { AgentCard } from "./AgentCard";
import { AgentEditor } from "./AgentEditor";

export interface AgentManagerProps {
  agents: Map<string, AgentInstance>;
  loading: boolean;
  error: string;
  onCreate: (input: { id?: string; role: string; specialty: string; provider: string; model: string }) => void;
  onConfigure: (id: string, patch: { provider?: string; model?: string; budget?: number }) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onEnable: (id: string) => void;
  onDisable: (id: string) => void;
  loadModels: (providerId: string) => Promise<string[]>;
}

// Agent Manager view (Lot 08/09/10/11/12): catalog of the 20 specialized
// agents from the COMMON engine catalog (never duplicated here), creation of
// custom agents, configuration, duplication, activation and deletion.
export function AgentManager({ agents, loading, error, onCreate, onConfigure, onDelete, onDuplicate, onEnable, onDisable, loadModels }: AgentManagerProps) {
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  // Two-step deletion gate: the first click arms, the second confirms.
  // Native window.confirm is intentionally avoided (blocking native dialogs
  // are unreliable under automation and worse UX than an inline gate).
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customId, setCustomId] = useState("");
  const [customRole, setCustomRole] = useState<Role>("executor");
  const [customSpecialty, setCustomSpecialty] = useState<string>(profiles.executor[0]);
  const [customProvider, setCustomProvider] = useState("synthetic");
  const [customModel, setCustomModel] = useState("default");
  const [customError, setCustomError] = useState("");

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return SPECIALIZED_AGENTS;
    return SPECIALIZED_AGENTS.filter((a) => a.role.toLowerCase().includes(q) || a.specialty.toLowerCase().includes(q) || a.description.toLowerCase().includes(q));
  }, [filter]);

  // Instances that are not catalog entries (custom agents, duplicates). They
  // are managed here even though they have no catalog card.
  const customAgents = useMemo(
    () => [...agents.values()].filter((a) => !SPECIALIZED_AGENTS.some((entry) => entry.id === a.id)),
    [agents],
  );

  const selectedInstance = selectedId ? agents.get(selectedId) ?? null : null;

  function submitCustom() {
    const id = customId.trim();
    if (!/^[A-Za-z0-9_.-]{1,128}$/.test(id)) { setCustomError("Invalid agent id (letters, digits, . _ - only)."); return; }
    if (agents.has(id)) { setCustomError("An agent with this id already exists."); return; }
    if (!customModel.trim()) { setCustomError("Model required."); return; }
    setCustomError("");
    onCreate({ id, role: customRole, specialty: customSpecialty, provider: customProvider, model: customModel.trim() });
    setCustomOpen(false);
    setCustomId("");
    setSelectedId(id);
  }

  return (
    <div className="tasks-view agents-view" aria-label="Agent Manager">
      <h2>Agent Manager</h2>
      <p className="view-note">
        {SPECIALIZED_AGENTS.length} specialized agents from the shared engine catalog. Configuration changes are stored locally and never grant permissions by themselves.
      </p>
      {loading && <p role="status">Loading agents…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="agent-toolbar">
        <input aria-label="Filter agents" placeholder="Filter agents…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button type="button" onClick={() => { setCustomOpen((v) => !v); setCustomError(""); }}>
          {customOpen ? "Close custom form" : "New custom agent"}
        </button>
      </div>
      {customOpen && (
        <form
          className="agent-detail custom-agent-form"
          aria-label="Custom agent"
          onSubmit={(e) => { e.preventDefault(); submitCustom(); }}
        >
          <label>Id<input aria-label="Agent id" value={customId} maxLength={128} onChange={(e) => setCustomId(e.target.value)} /></label>
          <label>
            Role
            <select aria-label="Agent role" value={customRole} onChange={(e) => { const r = e.target.value as Role; setCustomRole(r); setCustomSpecialty(profiles[r][0]); }}>
              {Object.keys(profiles).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label>
            Specialty
            <select aria-label="Agent specialty" value={customSpecialty} onChange={(e) => setCustomSpecialty(e.target.value)}>
              {profiles[customRole].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>
            Provider
            <select aria-label="Agent provider" value={customProvider} onChange={(e) => setCustomProvider(e.target.value)}>
              {["synthetic", "nvidia", "openai", "anthropic", "gemini", "ollama", "lm-studio", "custom"].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>Model<input aria-label="Agent model" value={customModel} maxLength={256} onChange={(e) => setCustomModel(e.target.value)} /></label>
          {customError && <small role="alert">{customError}</small>}
          <div className="agent-editor-actions">
            <button type="submit">Create</button>
            <button type="button" onClick={() => setCustomOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      <div className="agent-grid">
        {visible.map((entry) => (
          <AgentCard
            key={entry.id}
            entry={entry}
            instance={agents.get(entry.id) ?? null}
            selected={selectedId === entry.id}
            onSelect={() => { setSelectedId(entry.id); setEditing(false); }}
            onCreate={() => { onCreate({ role: entry.role, specialty: entry.specialty, provider: "synthetic", model: "default" }); setSelectedId(entry.id); }}
            onConfigure={() => { setSelectedId(entry.id); setEditing(true); }}
            onDuplicate={() => onDuplicate(entry.id)}
          />
        ))}
      </div>
      {customAgents.length > 0 && (
        <section className="agent-detail-panel custom-agents-panel" aria-label="Your agents">
          <h3>Your agents ({customAgents.length})</h3>
          {customAgents.map((agent) => (
            <div key={agent.id} className="agent-row">
              <div>
                <strong>{agent.id}</strong>{" "}
                <span className="agent-specialty">
                  · {agent.role}/{agent.specialty} · {agent.provider}/{agent.model} · {agent.state} · budget {agent.budget}
                </span>
              </div>
              <div className="agent-actions">
                <button type="button" onClick={() => { setSelectedId(agent.id); setEditing(false); }}>Select</button>
                <button type="button" onClick={() => onDuplicate(agent.id)}>Duplicate</button>
                {agent.state === "disabled" ? (
                  <button type="button" onClick={() => onEnable(agent.id)}>Enable</button>
                ) : (
                  <button type="button" onClick={() => onDisable(agent.id)}>Disable</button>
                )}
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    if (confirmDeleteId === agent.id) {
                      onDelete(agent.id);
                      setConfirmDeleteId(null);
                      if (selectedId === agent.id) setSelectedId(null);
                    } else {
                      setConfirmDeleteId(agent.id);
                    }
                  }}
                >
                  {confirmDeleteId === agent.id ? "Confirm delete?" : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {selectedId && (
        <section className="agent-detail-panel" aria-label={`Agent ${selectedId}`}>
          <h3>Agent: {selectedId}</h3>
          {selectedInstance ? (
            <>
              <p>
                Role: {selectedInstance.role} · Specialty: {selectedInstance.specialty} · State: {selectedInstance.state} ·
                Budget: {selectedInstance.budget} · Tools: {selectedInstance.tools.length} · Permissions: {selectedInstance.permissions.length}
              </p>
              {editing ? (
                <AgentEditor
                  key={selectedInstance.id + ":" + String(editing)}
                  agent={selectedInstance}
                  loadModels={loadModels}
                  onSave={(patch) => { onConfigure(selectedInstance.id, patch); setEditing(false); }}
                  onCancel={() => setEditing(false)}
                />
              ) : (
                <div className="agent-actions">
                  <button type="button" onClick={() => setEditing(true)}>Edit</button>
                  <button type="button" onClick={() => onDuplicate(selectedInstance.id)}>Duplicate</button>
                  {selectedInstance.state === "disabled" ? (
                    <button type="button" onClick={() => onEnable(selectedInstance.id)}>Enable</button>
                  ) : (
                    <button type="button" onClick={() => onDisable(selectedInstance.id)}>Disable</button>
                  )}
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      if (confirmDeleteId === selectedInstance.id) {
                        onDelete(selectedInstance.id);
                        setConfirmDeleteId(null);
                        setSelectedId(null);
                      } else {
                        setConfirmDeleteId(selectedInstance.id);
                      }
                    }}
                  >
                    {confirmDeleteId === selectedInstance.id ? "Confirm delete?" : "Delete"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="view-note">No instance yet. Use Create on the card to instantiate this catalog agent.</p>
          )}
        </section>
      )}
    </div>
  );
}