import type { AgentInstance } from "../../types/witflag";
import type { SpecializedAgent } from "../../../../../packages/agents/src/catalog.ts";

export interface AgentCardProps {
  entry: SpecializedAgent;
  instance: AgentInstance | null;
  selected: boolean;
  onSelect: () => void;
  onCreate: () => void;
  onConfigure: () => void;
  onDuplicate: () => void;
}

// One catalog agent. The card shows the canonical catalog entry merged with
// the user's instance (if created). It never mutates state by itself.
export function AgentCard({ entry, instance, selected, onSelect, onCreate, onConfigure, onDuplicate }: AgentCardProps) {
  return (
    <article className={"agent-card" + (selected ? " selected" : "")}>
      <div className="agent-card-head">
        <div>
          <strong>{entry.role}</strong> <span className="agent-specialty">· {entry.specialty}</span>
        </div>
        <button type="button" onClick={onSelect}>{selected ? "View" : "Select"}</button>
      </div>
      <p className="agent-description">{entry.description}</p>
      <div className="agent-meta">
        Provider: {instance ? instance.provider : "synthetic"} · Model: {instance ? instance.model : "default"} · State:{" "}
        {instance ? instance.state : "idle"} · Budget: {instance ? instance.budget : 0}
      </div>
      <div className="agent-actions">
        {instance ? (
          <button type="button" onClick={onConfigure}>Configure</button>
        ) : (
          <button type="button" onClick={onCreate}>Create</button>
        )}
        <button type="button" onClick={onDuplicate} disabled={!instance}>Duplicate</button>
      </div>
    </article>
  );
}