"use strict";
// Agent registry logic shared by the Desktop main process and the test suite.
// Pure data: no Electron, no IPC, no filesystem. The main process owns the
// message queue and persistence file; this module owns agent identity,
// configuration, lifecycle and validation.
//
// Security invariants:
// - Agents never hold API keys; credentials live only in the OS-encrypted
//   vault managed by the main process, so duplication can never copy secrets.
// - Permissions are validated against the engine capability list and can be
//   narrowed but never escalated beyond it.
// - Duplicates always receive a unique identifier and reset runtime state.
const { randomUUID } = require("node:crypto");

// Mirror of packages/policy Capability (engine contract). Kept as a frozen
// literal so the store stays dependency-free; the contract test verifies the
// list against packages/policy at test time.
const AGENT_CAPABILITIES = Object.freeze(["workspace.read", "workspace.write", "terminal.execute", "browser.navigate", "browser.interact", "network.request", "external.publish", "spending.incur"]);
const AGENT_STATES = Object.freeze(["idle", "disabled"]);
const agentIdOk = (v) => typeof v === "string" && /^[A-Za-z0-9_.-]{1,128}$/.test(v);
const routeStringOk = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max && !/[\x00-\x1f\x7f]/.test(v);

function serializeAgent(agent) {
  const { onMessage, ...rest } = agent;
  return structuredClone(rest);
}

class AgentRegistry {
  // profiles: {role: readonly specialty[]} injected from the common engine
  // catalog (packages/agents). The Desktop never defines its own roles.
  constructor({ profiles, emit = () => {}, onChange = () => {} } = {}) {
    this.profiles = profiles;
    this.emit = emit;
    this.onChange = onChange;
    this.agents = new Map();
  }

  has(id) { return this.agents.has(id); }
  get(id) { return this.agents.get(id) || null; }

  list() {
    return Array.from(this.agents.values()).map((a) => ({ id: a.id, role: a.role, specialty: a.specialty, provider: a.provider, model: a.model, state: a.state, tasks: a.tasks.length, budget: a.budget, createdAt: a.createdAt }));
  }

  validateIdentity(role, specialty) {
    if (!this.profiles || !Object.hasOwn(this.profiles, role)) throw Error("Unknown agent role");
    if (!(this.profiles[role] || []).includes(specialty)) throw Error("Unknown agent specialty");
  }

  // currentPermissions is the agent's authorized set when the patch does not
  // replace it; a positive budget always requires spending.incur in the
  // resulting permission set.
  validatePatch(patch, currentPermissions = []) {
    if (!patch || typeof patch !== "object") throw Error("Invalid agent configuration");
    if (patch.provider !== undefined && !routeStringOk(patch.provider, 128)) throw Error("Invalid provider");
    if (patch.model !== undefined && !routeStringOk(patch.model, 256)) throw Error("Invalid model");
    if (patch.tools !== undefined && (!Array.isArray(patch.tools) || patch.tools.some((t) => typeof t !== "string" || t.length > 128) || patch.tools.length > 64)) throw Error("Invalid tools");
    if (patch.permissions !== undefined && (!Array.isArray(patch.permissions) || patch.permissions.some((c) => !AGENT_CAPABILITIES.includes(c)) || new Set(patch.permissions).size !== patch.permissions.length)) throw Error("Agent capability denied");
    if (patch.budget !== undefined && (!Number.isSafeInteger(patch.budget) || patch.budget < 0)) throw Error("Invalid budget");
    const resulting = patch.permissions !== undefined ? patch.permissions : currentPermissions;
    if (patch.budget !== undefined && patch.budget > 0 && !resulting.includes("spending.incur")) throw Error("Spending capability required");
  }

  create(def) {
    if (!def || typeof def !== "object") throw Error("Invalid agent definition");
    if (!agentIdOk(def.id)) throw Error("Invalid agent id");
    if (this.agents.has(def.id)) throw Error("Agent already exists");
    this.validateIdentity(def.role, def.specialty);
    this.validatePatch(def, def.permissions || []);
    const agent = {
      id: def.id,
      role: def.role,
      specialty: def.specialty,
      provider: def.provider === undefined ? "synthetic" : String(def.provider),
      model: def.model === undefined ? "default" : String(def.model),
      tools: Array.isArray(def.tools) ? [...def.tools] : [],
      permissions: Array.isArray(def.permissions) ? [...def.permissions] : [],
      budget: def.budget === undefined ? 0 : Number(def.budget),
      context: def.context && typeof def.context === "object" ? structuredClone(def.context) : {},
      state: "idle",
      tasks: [],
      history: [],
      createdAt: new Date().toISOString(),
    };
    this.agents.set(agent.id, agent);
    this.emit({ type: "agent-created", agent: serializeAgent(agent) });
    this.onChange();
    return agent;
  }

  configure(id, config) {
    const a = this.agents.get(id);
    if (!a) throw Error("Agent not found");
    this.validatePatch(config, a.permissions);
    if (config.provider !== undefined) a.provider = String(config.provider);
    if (config.model !== undefined) a.model = String(config.model);
    if (config.tools !== undefined) a.tools = [...config.tools];
    if (config.permissions !== undefined) a.permissions = [...config.permissions];
    if (config.budget !== undefined) a.budget = Number(config.budget);
    this.emit({ type: "agent-configured", agentId: id, agent: serializeAgent(a) });
    this.onChange();
    return a;
  }

  // agent:edit keeps the same validation surface as configure plus context.
  edit(id, patch) {
    const a = this.agents.get(id);
    if (!a) throw Error("Agent not found");
    this.validatePatch(patch, a.permissions);
    if (patch.context !== undefined && (!patch.context || typeof patch.context !== "object" || Array.isArray(patch.context))) throw Error("Invalid context");
    if (patch.provider !== undefined) a.provider = String(patch.provider);
    if (patch.model !== undefined) a.model = String(patch.model);
    if (patch.tools !== undefined) a.tools = [...patch.tools];
    if (patch.permissions !== undefined) a.permissions = [...patch.permissions];
    if (patch.budget !== undefined) a.budget = Number(patch.budget);
    if (patch.context !== undefined) a.context = structuredClone(patch.context);
    this.emit({ type: "agent-edited", agentId: id, agent: serializeAgent(a) });
    this.onChange();
    return a;
  }

  enable(id) {
    const a = this.agents.get(id);
    if (!a) throw Error("Agent not found");
    a.state = "idle";
    this.emit({ type: "agent-enabled", agentId: id, agent: serializeAgent(a) });
    this.onChange();
    return a;
  }

  disable(id) {
    const a = this.agents.get(id);
    if (!a) throw Error("Agent not found");
    a.state = "disabled";
    this.emit({ type: "agent-disabled", agentId: id, agent: serializeAgent(a) });
    this.onChange();
    return a;
  }

  remove(id) {
    if (!this.agents.has(id)) throw Error("Agent not found");
    this.agents.delete(id);
    this.emit({ type: "agent-deleted", agentId: id });
    this.onChange();
    return { id };
  }

  // Duplicate copies the authorized configuration only. The new agent gets a
  // guaranteed-unique id (suffixes -2, -3, ... when requested ids collide),
  // starts idle with empty task/history state, and its permissions can never
  // exceed the source's. Agents hold no secrets, so nothing sensitive is copied.
  duplicate(agentId, requestedId) {
    const source = this.agents.get(agentId);
    if (!source) throw Error("Agent not found");
    let newId = requestedId === undefined || requestedId === null ? source.id + "-copy" : String(requestedId);
    if (!agentIdOk(newId)) throw Error("Invalid agent id");
    let suffix = 2;
    while (this.agents.has(newId)) {
      newId = `${String(requestedId).replace(/-\d+$/, "")}-${suffix++}`;
      if (suffix > 1000) throw Error("Unable to allocate a unique agent id");
    }
    const dup = {
      id: newId,
      role: source.role,
      specialty: source.specialty,
      provider: source.provider,
      model: source.model,
      tools: [...source.tools],
      // Never widen permissions: copy the source's authorized set verbatim.
      permissions: [...source.permissions],
      budget: source.budget,
      context: structuredClone(source.context),
      state: "idle",
      tasks: [],
      history: [],
      createdAt: new Date().toISOString(),
    };
    this.agents.set(newId, dup);
    this.emit({ type: "agent-created", agent: serializeAgent(dup) });
    this.onChange();
    return dup;
  }

  // Import validates like create but may replace an existing id (migration
  // semantics). Untrusted shapes are rejected before touching the registry.
  importAgent(def) {
    if (!def || typeof def !== "object") throw Error("Invalid agent definition");
    if (!agentIdOk(def.id)) throw Error("Invalid agent id");
    this.validateIdentity(def.role, def.specialty);
    this.validatePatch(def, def.permissions || []);
    const agent = {
      id: def.id,
      role: def.role,
      specialty: def.specialty,
      provider: def.provider === undefined ? "synthetic" : String(def.provider),
      model: def.model === undefined ? "default" : String(def.model),
      tools: Array.isArray(def.tools) ? [...def.tools] : [],
      permissions: Array.isArray(def.permissions) ? [...def.permissions] : [],
      budget: def.budget === undefined ? 0 : Number(def.budget),
      context: def.context && typeof def.context === "object" ? structuredClone(def.context) : {},
      state: AGENT_STATES.includes(def.state) ? def.state : "idle",
      tasks: [],
      history: [],
      createdAt: typeof def.createdAt === "string" ? def.createdAt : new Date().toISOString(),
    };
    this.agents.set(agent.id, agent);
    this.emit({ type: "agent-imported", agent: serializeAgent(agent) });
    this.onChange();
    return agent;
  }

  exportAgent(id) {
    const a = this.agents.get(id);
    if (!a) throw Error("Agent not found");
    return { id: a.id, agent: serializeAgent(a) };
  }

  // Hydration from the persistence file. Invalid entries are skipped so a
  // corrupted file can never brick startup; the caller may log the count.
  loadAll(entries) {
    let loaded = 0;
    let skipped = 0;
    if (!Array.isArray(entries)) return { loaded, skipped };
    for (const entry of entries) {
      try {
        this.importAgent(entry);
        loaded += 1;
      } catch {
        skipped += 1;
      }
    }
    return { loaded, skipped };
  }

  snapshot() {
    return Array.from(this.agents.values()).map((a) => serializeAgent(a));
  }
}

module.exports = { AgentRegistry, AGENT_CAPABILITIES, AGENT_STATES, agentIdOk };