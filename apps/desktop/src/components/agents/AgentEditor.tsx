import { useEffect, useMemo, useState } from "react";
import type { AgentInstance } from "../../types/witflag";

// Provider list mirrors the chat panel's approved routes. "synthetic" is the
// local fixture provider and requires no endpoint or model catalog.
const PROVIDERS = ["synthetic", "nvidia", "openai", "anthropic", "gemini", "ollama", "lm-studio", "custom"] as const;

export interface AgentEditorProps {
  agent: AgentInstance;
  loadModels: (providerId: string) => Promise<string[]>;
  onSave: (patch: { provider: string; model: string; budget: number }) => void;
  onCancel: () => void;
}

// Configuration form (M07-FIX-005): provider and model are independent
// fields. Changing the provider refreshes the available models and saving an
// incompatible model is blocked. Save / Cancel / Reset all restore or keep
// consistent state; the parent remounts the editor per agent via key.
export function AgentEditor({ agent, loadModels, onSave, onCancel }: AgentEditorProps) {
  const [provider, setProvider] = useState(agent.provider);
  const [model, setModel] = useState(agent.model);
  const [budget, setBudget] = useState(String(agent.budget));
  const [models, setModels] = useState<string[]>([]);
  const [modelsError, setModelsError] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setModels([]);
    setModelsError("");
    if (provider === "synthetic") return;
    loadModels(provider)
      .then((list) => { if (active) setModels(list); })
      .catch((e: unknown) => { if (active) setModelsError(String(e instanceof Error ? e.message : e)); });
    return () => { active = false; };
  }, [provider, loadModels]);

  const modelIncompatible = useMemo(() => {
    if (provider === "synthetic") return false;
    if (!models.length) return false;
    return !models.includes(model.trim());
  }, [provider, models, model]);

  const budgetNumber = Number(budget);
  const budgetValid = budget.trim() !== "" && Number.isSafeInteger(budgetNumber) && budgetNumber >= 0;

  function submit() {
    if (!provider.trim()) { setError("Provider required."); return; }
    if (!model.trim()) { setError("Model required."); return; }
    if (modelIncompatible) { setError("Model is not available for this provider."); return; }
    if (!budgetValid) { setError("Budget must be a non-negative integer."); return; }
    setError("");
    onSave({ provider: provider.trim(), model: model.trim(), budget: budgetNumber });
  }

  function reset() {
    setProvider(agent.provider);
    setModel(agent.model);
    setBudget(String(agent.budget));
    setError("");
  }

  return (
    <form
      className="agent-detail"
      aria-label={`Configuration de l'agent ${agent.id}`}
      onSubmit={(e) => { e.preventDefault(); submit(); }}
    >
      <label>
        Provider
        <select aria-label="Agent provider" value={provider} onChange={(e) => { setProvider(e.target.value); }}>
          {PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      <label>
        Model
        <input
          aria-label="Agent model"
          value={model}
          maxLength={256}
          list={models.length ? `agent-models-${agent.id}` : undefined}
          onChange={(e) => setModel(e.target.value)}
          aria-invalid={modelIncompatible}
        />
        {models.length > 0 && (
          <datalist id={`agent-models-${agent.id}`}>
            {models.map((m) => <option key={m} value={m} />)}
          </datalist>
        )}
      </label>
      {modelsError && <small role="alert">Model catalog unavailable: {modelsError}</small>}
      {modelIncompatible && <small role="alert">This model is not offered by the selected provider.</small>}
      <label>
        Budget (micro-USD)
        <input aria-label="Agent budget" inputMode="numeric" value={budget} maxLength={12} onChange={(e) => setBudget(e.target.value)} />
      </label>
      {error && <small role="alert">{error}</small>}
      <div className="agent-editor-actions">
        <button type="submit" disabled={modelIncompatible}>Save</button>
        <button type="button" onClick={reset}>Reset</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}