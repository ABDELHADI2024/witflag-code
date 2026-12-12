export type Environment = "local" | "browser" | "cloud";
export type ConnectorStatus = "available" | "unavailable" | "degraded" | "maintenance";
export type HandoffReason = "authentication_required" | "mfa_required" | "oauth_required" | "capability_missing" | "quota_exhausted" | "user_intervention" | "error";
export type OperationOutcome = "success" | "failed" | "uncertain" | "cancelled";

export interface Connector {
  readonly id: string;
  readonly environment: Environment;
  readonly capabilities: readonly string[];
  readonly status: ConnectorStatus;
  readonly metadata: Record<string, unknown>;
}

export interface ExecutionContext {
  readonly operationId: string;
  readonly missionId: string;
  readonly agentId: string;
  readonly taskId: string;
  readonly environment: Environment;
  readonly connectorId: string;
  readonly payload: unknown;
  readonly timeoutMs: number;
  readonly startedAt: string;
  readonly deadline: string;
}

export interface HandoffRequest {
  readonly context: ExecutionContext;
  readonly fromEnvironment: Environment;
  readonly toEnvironment: Environment;
  readonly reason: HandoffReason;
  readonly authorizedBy: string;
  readonly payload: unknown;
  readonly requiredCapabilities: readonly string[];
  readonly timeoutMs: number;
}

export interface HandoffResponse {
  readonly accepted: boolean;
  readonly handoffId: string;
  readonly newConnectorId?: string;
  readonly estimatedDurationMs?: number;
  readonly checkpointId?: string;
  readonly reason?: string;
}

export interface Checkpoint {
  readonly checkpointId: string;
  readonly context: ExecutionContext;
  readonly state: unknown;
  readonly createdAt: string;
  readonly signature: string;
}

export interface AuthenticationChallenge {
  readonly challengeId: string;
  readonly type: "oauth" | "mfa" | "credentials" | "device_code";
  readonly provider: string;
  readonly redirectUrl?: string;
  readonly expiresAt: string;
}

export interface AuthenticationResolution {
  readonly challengeId: string;
  readonly resolved: boolean;
  readonly credentials?: Record<string, string>;
  readonly token?: string;
  readonly expiresAt?: string;
}

export interface ConnectorHealth {
  readonly connectorId: string;
  readonly status: ConnectorStatus;
  readonly lastCheck: string;
  readonly latencyMs?: number;
  readonly errorRate?: number;
  readonly details?: string;
}

export interface EvidenceRecord {
  readonly evidenceId: string;
  readonly operationId: string;
  readonly environment: Environment;
  readonly connectorId: string;
  readonly action: string;
  readonly result: OperationOutcome;
  readonly timestamp: string;
  readonly artifacts: readonly string[];
  readonly metadata: Record<string, unknown>;
}

export interface SupervisionEvent {
  readonly eventId: string;
  readonly type: "handoff_initiated" | "handoff_completed" | "handoff_failed" | "checkpoint_created" | "authentication_required" | "authentication_resolved" | "connector_status_changed" | "operation_completed" | "operation_failed" | "operation_uncertain";
  readonly timestamp: string;
  readonly details: Record<string, unknown>;
}

export interface CHEConfig {
  readonly connectors: readonly Connector[];
  readonly defaultTimeoutMs: number;
  readonly maxRetries: number;
  readonly checkpointIntervalMs: number;
  readonly evidenceRetentionDays: number;
  readonly supervisionEnabled: boolean;
}

// LOT 7.02 — versioned handoff contracts
export const CONTRACT_VERSION = "1.0.0";

export interface ContractEnvelope<T> {
  readonly version: typeof CONTRACT_VERSION;
  readonly contractType: string;
  readonly payload: T;
  readonly issuedAt: string;
  readonly issuedBy: string;
  readonly signature?: string;
}

export type HandoffInitiationContract = ContractEnvelope<HandoffRequest> & { readonly contractType: "handoff.initiation" };
export type HandoffAcceptanceContract = ContractEnvelope<HandoffResponse> & { readonly contractType: "handoff.acceptance" };
export type CheckpointTransferContract = ContractEnvelope<{
  readonly sourceEnvironment: Environment;
  readonly targetEnvironment: Environment;
  readonly checkpoint: Checkpoint;
  readonly transferReason: string;
  readonly requiredCapabilities: readonly string[];
}> & { readonly contractType: "checkpoint.transfer" };
export type AuthenticationContract = ContractEnvelope<AuthenticationChallenge | AuthenticationResolution> & { readonly contractType: "authentication.challenge" | "authentication.resolution" };
export type EvidenceSubmissionContract = ContractEnvelope<EvidenceRecord> & { readonly contractType: "evidence.submission" };
export type ConnectorStatusContract = ContractEnvelope<ConnectorHealth> & { readonly contractType: "connector.status" };
export type SupervisionNotificationContract = ContractEnvelope<SupervisionEvent> & { readonly contractType: "supervision.notification" };

export interface ContractValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

function isValidISODate(str: string): boolean {
  const d = new Date(str);
  return d instanceof Date && !isNaN(d.getTime()) && d.toISOString() === str;
}

export function validateContractEnvelope(envelope: unknown): ContractValidationResult {
  if (!envelope || typeof envelope !== "object") return { valid: false, errors: ["Envelope must be an object"], warnings: [] };
  const env = envelope as Record<string, unknown>;
  const errors: string[] = [];
  if (typeof env.version !== "string" || env.version !== CONTRACT_VERSION) errors.push(`Invalid or missing version: expected "${CONTRACT_VERSION}"`);
  if (typeof env.contractType !== "string" || env.contractType.trim() === "") errors.push("Missing or empty contractType");
  if (typeof env.issuedAt !== "string" || !isValidISODate(env.issuedAt)) errors.push("Invalid or missing issuedAt (must be ISO 8601)");
  if (typeof env.issuedBy !== "string" || env.issuedBy.trim() === "") errors.push("Missing or empty issuedBy");
  if (!env.payload || typeof env.payload !== "object") errors.push("Missing or invalid payload");
  return { valid: errors.length === 0, errors, warnings: [] };
}

export function createContractEnvelope<T>(contractType: string, payload: T, issuedBy: string, version = CONTRACT_VERSION): ContractEnvelope<T> {
  return { version, contractType, payload, issuedAt: new Date().toISOString(), issuedBy };
}