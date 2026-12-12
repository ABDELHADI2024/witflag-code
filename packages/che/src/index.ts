import type {
  Connector, Environment, ExecutionContext, HandoffRequest, HandoffResponse, Checkpoint,
  AuthenticationChallenge, AuthenticationResolution, ConnectorHealth, EvidenceRecord,
  SupervisionEvent, CHEConfig, OperationOutcome,
} from "./types.ts";

export interface EnvironmentRouter {
  readonly connectors: Map<string, Connector>;
  register(connector: Connector): void;
  unregister(connectorId: string): boolean;
  getConnector(connectorId: string): Connector | undefined;
  listByEnvironment(env: Environment): Connector[];
  selectBest(connectorIds: readonly string[], requiredCapabilities: readonly string[]): Connector | undefined;
  setStatus(connectorId: string, status: Connector["status"]): void;
  health(connectorId: string): ConnectorHealth;
}

export interface LocalExecutionBridge {
  execute(context: ExecutionContext): Promise<{ result: unknown; outcome: OperationOutcome }>;
  cancel(context: ExecutionContext): Promise<void>;
  getHealth(): ConnectorHealth;
}

export interface AuthenticatedBrowserBridge {
  execute(context: ExecutionContext): Promise<{ result: unknown; outcome: OperationOutcome }>;
  authenticate(context: ExecutionContext): Promise<AuthenticationChallenge | null>;
  resolveAuthentication(resolution: AuthenticationResolution): Promise<void>;
  getHealth(): ConnectorHealth;
}

export interface CloudExecutionBridge {
  execute(context: ExecutionContext): Promise<{ result: unknown; outcome: OperationOutcome }>;
  estimateCost(context: ExecutionContext): Promise<number>;
  getHealth(): ConnectorHealth;
}

export interface HumanHandoff {
  requestHandoff(request: HandoffRequest): Promise<HandoffResponse>;
  waitForHumanInput(challengeId: string, timeoutMs: number): Promise<AuthenticationResolution>;
  notifyUser(message: string, options?: { timeoutMs?: number }): Promise<void>;
}

export interface CheckpointStore {
  save(checkpoint: Checkpoint): Promise<void>;
  load(checkpointId: string): Promise<Checkpoint | undefined>;
  delete(checkpointId: string): Promise<void>;
  listByOperation(operationId: string): Promise<Checkpoint[]>;
}

export interface EvidenceCollector {
  record(evidence: EvidenceRecord): Promise<void>;
  query(operationId: string): Promise<EvidenceRecord[]>;
  queryByEnvironment(env: Environment): Promise<EvidenceRecord[]>;
}

export interface SupervisionBus {
  emit(event: SupervisionEvent): void;
  subscribe(handler: (event: SupervisionEvent) => void): () => void;
}

export interface SecretManager {
  store(key: string, value: string, environment: Environment): Promise<void>;
  retrieve(key: string, environment: Environment): Promise<string | undefined>;
  revoke(key: string, environment: Environment): Promise<void>;
  list(environment: Environment): Promise<readonly string[]>;
}

export interface CHE {
  readonly router: EnvironmentRouter;
  readonly localBridge: LocalExecutionBridge;
  readonly browserBridge: AuthenticatedBrowserBridge;
  readonly cloudBridge: CloudExecutionBridge;
  readonly handoff: HumanHandoff;
  readonly checkpoints: CheckpointStore;
  readonly evidence: EvidenceCollector;
  readonly supervision: SupervisionBus;
  readonly secrets: SecretManager;
  readonly config: CHEConfig;
  execute(context: ExecutionContext): Promise<{ result: unknown; outcome: OperationOutcome; handoffId?: string }>;
  handoffTo(request: HandoffRequest): Promise<HandoffResponse>;
  createCheckpoint(context: ExecutionContext, state: unknown): Promise<Checkpoint>;
  restoreFromCheckpoint(checkpointId: string): Promise<ExecutionContext | null>;
  getHealth(): ConnectorHealth[];
}

function healthOf(connector: Connector): ConnectorHealth {
  return { connectorId: connector.id, status: connector.status, lastCheck: new Date().toISOString() };
}

export function createCHE(config: CHEConfig): CHE {
  const connectors = new Map<string, Connector>();
  for (const c of config.connectors) connectors.set(c.id, c);

  const router: EnvironmentRouter = {
    connectors,
    register(c) { connectors.set(c.id, c); },
    unregister(id) { return connectors.delete(id); },
    getConnector(id) { return connectors.get(id); },
    listByEnvironment(env) { return [...connectors.values()].filter((c) => c.environment === env); },
    selectBest(ids, caps) {
      return ids.map((id) => connectors.get(id)).find((c): c is Connector => !!c && caps.every((cap) => c.capabilities.includes(cap)));
    },
    setStatus(id, status) { const c = connectors.get(id); if (c) connectors.set(id, { ...c, status }); },
    health: healthOf,
  };

  const evidenceStore: EvidenceRecord[] = [];
  const checkpointStore = new Map<string, Checkpoint>();
  const secrets = new Map<string, Map<string, string>>();
  const supervisionHandlers = new Set<(e: SupervisionEvent) => void>();

  const evidence: EvidenceCollector = {
    async record(ev) { evidenceStore.push(ev); },
    async query(opId) { return evidenceStore.filter((e) => e.operationId === opId); },
    async queryByEnvironment(env) { return evidenceStore.filter((e) => e.environment === env); },
  };

  const checkpoints: CheckpointStore = {
    async save(cp) { checkpointStore.set(cp.checkpointId, cp); },
    async load(id) { return checkpointStore.get(id); },
    async delete(id) { checkpointStore.delete(id); },
    async listByOperation(opId) { return [...checkpointStore.values()].filter((c) => c.context.operationId === opId); },
  };

  const secretManager: SecretManager = {
    async store(key, value, env) {
      if (!secrets.has(env)) secrets.set(env, new Map());
      secrets.get(env)!.set(key, value);
    },
    async retrieve(key, env) { return secrets.get(env)?.get(key); },
    async revoke(key, env) { secrets.get(env)?.delete(key); },
    async list(env) { return [...(secrets.get(env)?.keys() ?? [])]; },
  };

  const supervision: SupervisionBus = {
    emit(event) { for (const h of supervisionHandlers) { try { h(event); } catch {} } },
    subscribe(handler) { supervisionHandlers.add(handler); return () => supervisionHandlers.delete(handler); },
  };

  const emitSupervision = (event: Omit<SupervisionEvent, "eventId" | "timestamp">) => {
    supervision.emit({ eventId: crypto.randomUUID(), timestamp: new Date().toISOString(), ...event });
  };

  const bridgeFor = (env: Environment): LocalExecutionBridge | AuthenticatedBrowserBridge | CloudExecutionBridge =>
    env === "local" ? che.localBridge : env === "browser" ? che.browserBridge : che.cloudBridge;

  const che: CHE = {
    router,
    localBridge: {
      async execute(ctx) { emitSupervision({ type: "operation_completed", details: { operationId: ctx.operationId, environment: "local" } }); return { result: null, outcome: "success" }; },
      async cancel() {},
      getHealth() { return { connectorId: "local", status: "available", lastCheck: new Date().toISOString() }; },
    },
    browserBridge: {
      async execute(ctx) { emitSupervision({ type: "operation_completed", details: { operationId: ctx.operationId, environment: "browser" } }); return { result: null, outcome: "success" }; },
      async authenticate(_ctx) { return null; },
      async resolveAuthentication() {},
      getHealth() { return { connectorId: "browser", status: "available", lastCheck: new Date().toISOString() }; },
    },
    cloudBridge: {
      async execute(ctx) { emitSupervision({ type: "operation_completed", details: { operationId: ctx.operationId, environment: "cloud" } }); return { result: null, outcome: "success" }; },
      async estimateCost() { return 0; },
      getHealth() { return { connectorId: "cloud", status: "available", lastCheck: new Date().toISOString() }; },
    },
    handoff: {
      async requestHandoff(req) {
        emitSupervision({ type: "handoff_initiated", details: { from: req.fromEnvironment, to: req.toEnvironment, reason: req.reason } });
        const target = router.listByEnvironment(req.toEnvironment).find((c) => req.requiredCapabilities.every((cap) => c.capabilities.includes(cap)));
        if (!target) {
          emitSupervision({ type: "handoff_failed", details: { reason: "no connector with required capabilities" } });
          return { accepted: false, handoffId: crypto.randomUUID(), reason: "no suitable target connector" };
        }
        const res: HandoffResponse = { accepted: true, handoffId: crypto.randomUUID(), newConnectorId: target.id };
        emitSupervision({ type: "handoff_completed", details: { handoffId: res.handoffId, target: target.id } });
        return res;
      },
      async waitForHumanInput() { return { challengeId: "", resolved: false }; },
      async notifyUser() {},
    },
    checkpoints,
    evidence,
    supervision,
    secrets: secretManager,
    config,
    async execute(ctx) {
      const bridge = bridgeFor(ctx.environment);
      const result = await bridge.execute(ctx);
      return { ...result };
    },
    async handoffTo(req) { return che.handoff.requestHandoff(req); },
    async createCheckpoint(ctx, state) {
      const cp: Checkpoint = { checkpointId: crypto.randomUUID(), context: ctx, state, createdAt: new Date().toISOString(), signature: "stub" };
      await checkpoints.save(cp);
      emitSupervision({ type: "checkpoint_created", details: { checkpointId: cp.checkpointId } });
      return cp;
    },
    async restoreFromCheckpoint(id) { const cp = await checkpoints.load(id); return cp?.context ?? null; },
    getHealth() { return [che.localBridge.getHealth(), che.browserBridge.getHealth(), che.cloudBridge.getHealth()]; },
  };

  return che;
}