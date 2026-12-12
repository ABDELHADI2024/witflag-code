import { test } from "node:test";
import assert from "node:assert/strict";
import { createCHE } from "../src/index.ts";
import {
  CONTRACT_VERSION, createContractEnvelope, validateContractEnvelope,
  type HandoffInitiationContract, type CheckpointTransferContract, type EvidenceSubmissionContract,
  type CHEConfig, type Connector,
} from "../src/types.ts";

const baseConfig: CHEConfig = {
  connectors: [
    { id: "local-1", environment: "local", capabilities: ["exec", "read", "write"], status: "available", metadata: {} },
    { id: "browser-1", environment: "browser", capabilities: ["navigate", "click", "screenshot"], status: "available", metadata: {} },
    { id: "cloud-1", environment: "cloud", capabilities: ["exec", "gpu"], status: "available", metadata: {} },
  ],
  defaultTimeoutMs: 30000,
  maxRetries: 3,
  checkpointIntervalMs: 60000,
  evidenceRetentionDays: 30,
  supervisionEnabled: true,
};

const ctx = (env: "local" | "browser" | "cloud", opId = "op-1") => ({
  operationId: opId, missionId: "m-1", agentId: "a-1", taskId: "t-1", environment: env,
  connectorId: `${env}-1`, payload: {}, timeoutMs: 5000, startedAt: new Date().toISOString(), deadline: new Date(Date.now() + 5000).toISOString(),
});

test("CHE core initializes with connectors (7.01)", () => {
  const che = createCHE(baseConfig);
  assert.equal(che.router.connectors.size, 3);
  assert.ok(che.router.getConnector("local-1"));
});

test("router lists by environment and selects best by capabilities (7.03)", () => {
  const che = createCHE(baseConfig);
  assert.equal(che.router.listByEnvironment("local").length, 1);
  const sel = che.router.selectBest(["local-1", "browser-1", "cloud-1"], ["exec"]);
  assert.ok(["local-1", "cloud-1"].includes(sel!.id));
});

test("router register/unregister/setStatus (7.03)", () => {
  const che = createCHE(baseConfig);
  const c: Connector = { id: "local-2", environment: "local", capabilities: ["test"], status: "available", metadata: {} };
  che.router.register(c);
  assert.equal(che.router.connectors.size, 4);
  che.router.setStatus("local-2", "degraded");
  assert.equal(che.router.getConnector("local-2")!.status, "degraded");
  assert.equal(che.router.unregister("local-2"), true);
  assert.equal(che.router.connectors.size, 3);
});

test("bridges execute per environment (7.04-7.06)", async () => {
  const che = createCHE(baseConfig);
  for (const env of ["local", "browser", "cloud"] as const) {
    const r = await che.execute(ctx(env, `op-${env}`));
    assert.equal(r.outcome, "success");
  }
});

test("handoff accepted when target has capabilities (7.07)", async () => {
  const che = createCHE(baseConfig);
  const res = await che.handoffTo({
    context: ctx("local"), fromEnvironment: "local", toEnvironment: "browser",
    reason: "capability_missing", authorizedBy: "user-1", payload: {},
    requiredCapabilities: ["navigate"], timeoutMs: 10000,
  });
  assert.equal(res.accepted, true);
  assert.ok(res.handoffId);
  assert.equal(res.newConnectorId, "browser-1");
});

test("handoff rejected when no target has capabilities (7.07)", async () => {
  const che = createCHE(baseConfig);
  const res = await che.handoffTo({
    context: ctx("local"), fromEnvironment: "local", toEnvironment: "browser",
    reason: "capability_missing", authorizedBy: "u", payload: {},
    requiredCapabilities: ["nonexistent-cap"], timeoutMs: 1000,
  });
  assert.equal(res.accepted, false);
});

test("checkpoint save/load/restore (7.17)", async () => {
  const che = createCHE(baseConfig);
  const cp = await che.createCheckpoint(ctx("local"), { step: 1 });
  const restored = await che.restoreFromCheckpoint(cp.checkpointId);
  assert.equal(restored!.operationId, "op-1");
  await che.checkpoints.delete(cp.checkpointId);
  assert.equal(await che.checkpoints.load(cp.checkpointId), undefined);
});

test("evidence record/query (7.24)", async () => {
  const che = createCHE(baseConfig);
  await che.evidence.record({ evidenceId: "ev-1", operationId: "op-1", environment: "local", connectorId: "local-1", action: "execute", result: "success", timestamp: new Date().toISOString(), artifacts: [], metadata: {} });
  assert.equal((await che.evidence.query("op-1")).length, 1);
  assert.equal((await che.evidence.queryByEnvironment("local")).length, 1);
});

test("supervision bus emit/subscribe (7.25)", () => {
  const che = createCHE(baseConfig);
  const events: string[] = [];
  const off = che.supervision.subscribe((e) => events.push(e.type));
  che.supervision.emit({ eventId: "e1", timestamp: new Date().toISOString(), type: "operation_completed", details: {} });
  assert.deepEqual(events, ["operation_completed"]);
  off();
});

test("secret manager store/retrieve/revoke (7.12)", async () => {
  const che = createCHE(baseConfig);
  await che.secrets.store("api-key", "secret", "local");
  assert.equal(await che.secrets.retrieve("api-key", "local"), "secret");
  assert.equal(await che.secrets.retrieve("api-key", "cloud"), undefined);
  await che.secrets.revoke("api-key", "local");
  assert.equal(await che.secrets.retrieve("api-key", "local"), undefined);
});

test("health returns all bridges", () => {
  const che = createCHE(baseConfig);
  assert.equal(che.getHealth().length, 3);
});

// 7.02 contracts
test("CONTRACT_VERSION is 1.0.0", () => assert.equal(CONTRACT_VERSION, "1.0.0"));

test("createContractEnvelope + validateContractEnvelope valid", () => {
  const env = createContractEnvelope("test.contract", { foo: "bar" }, "agent");
  assert.ok(validateContractEnvelope(env).valid);
});

test("validateContractEnvelope rejects bad version/type/date/by/payload", () => {
  const env: any = createContractEnvelope("t", {}, "a");
  env.version = "9.9.9"; assert.ok(!validateContractEnvelope(env).valid);
  const e2: any = createContractEnvelope("t", {}, "a"); e2.contractType = ""; assert.ok(!validateContractEnvelope(e2).valid);
  const e3: any = createContractEnvelope("t", {}, "a"); e3.issuedAt = "nope"; assert.ok(!validateContractEnvelope(e3).valid);
  const e4: any = createContractEnvelope("t", {}, "a"); e4.issuedBy = ""; assert.ok(!validateContractEnvelope(e4).valid);
  const e5: any = createContractEnvelope("t", {}, "a"); e5.payload = null; assert.ok(!validateContractEnvelope(e5).valid);
});

test("handoff/checkpoint/evidence contract structures (7.02)", () => {
  const h: HandoffInitiationContract = createContractEnvelope("handoff.initiation", {
    context: ctx("local"), fromEnvironment: "local", toEnvironment: "browser", reason: "capability_missing",
    authorizedBy: "u", payload: {}, requiredCapabilities: ["navigate"], timeoutMs: 1000,
  }, "orch");
  assert.ok(validateContractEnvelope(h).valid);
  const cp: CheckpointTransferContract = createContractEnvelope("checkpoint.transfer", {
    sourceEnvironment: "local", targetEnvironment: "cloud",
    checkpoint: { checkpointId: "cp-1", context: ctx("local"), state: {}, createdAt: new Date().toISOString(), signature: "s" },
    transferReason: "capacity", requiredCapabilities: ["exec"],
  }, "orch");
  assert.ok(validateContractEnvelope(cp).valid);
  const ev: EvidenceSubmissionContract = createContractEnvelope("evidence.submission", {
    evidenceId: "ev-1", operationId: "op-1", environment: "local", connectorId: "local-1", action: "execute",
    result: "success", timestamp: new Date().toISOString(), artifacts: [], metadata: {},
  }, "orch");
  assert.ok(validateContractEnvelope(ev).valid);
});
