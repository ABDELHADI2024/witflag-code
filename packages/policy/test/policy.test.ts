import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePolicy } from "../src/index.ts";

test("denies capabilities that are not explicitly granted", () => {
  assert.deepEqual(evaluatePolicy({ capability: "terminal.execute" }, { capabilities: [] }), {
    allowed: false, reason: "capability_not_granted",
  });
});

test("allows workspace-relative and in-root absolute paths, and denies escapes", () => {
  const policy = { capabilities: ["workspace.read"] as const, workspaceRoot: "/work/project" };
  assert.equal(evaluatePolicy({ capability: "workspace.read", target: "src/main.ts" }, policy).allowed, true);
  assert.equal(evaluatePolicy({ capability: "workspace.read", target: "/work/project/src/main.ts" }, policy).allowed, true);
  assert.deepEqual(evaluatePolicy({ capability: "workspace.read", target: "../secrets" }, policy), {
    allowed: false, reason: "outside_workspace",
  });
  assert.deepEqual(evaluatePolicy({ capability: "workspace.read", target: "/etc/passwd" }, policy), {
    allowed: false, reason: "outside_workspace",
  });
});

test("requires explicit approval for configured and sensitive capabilities", () => {
  const externalPolicy = { capabilities: ["external.publish"] as const };
  assert.deepEqual(evaluatePolicy({ capability: "external.publish" }, externalPolicy), {
    allowed: false, reason: "approval_required",
  });
  assert.equal(evaluatePolicy({ capability: "external.publish", approvalGranted: true }, externalPolicy).allowed, true);

  const terminalPolicy = { capabilities: ["terminal.execute"] as const, approvalRequired: ["terminal.execute"] as const };
  assert.deepEqual(evaluatePolicy({ capability: "terminal.execute" }, terminalPolicy), {
    allowed: false, reason: "approval_required",
  });
});

test("restricts browser and network targets to exact HTTP origins", () => {
  const policy = { capabilities: ["browser.navigate", "network.request"] as const, allowedOrigins: ["https://example.test"] };
  assert.equal(evaluatePolicy({ capability: "browser.navigate", target: "https://example.test/page" }, policy).allowed, true);
  assert.deepEqual(evaluatePolicy({ capability: "network.request", target: "https://evil.test" }, policy), {
    allowed: false, reason: "origin_not_allowed",
  });
  assert.deepEqual(evaluatePolicy({ capability: "network.request", target: "file:///etc/passwd" }, policy), {
    allowed: false, reason: "valid_http_target_required",
  });
});

test("requires approval and enforces a finite per-request spend limit", () => {
  const policy = { capabilities: ["spending.incur"] as const, maxSpendUsd: 2 };
  assert.deepEqual(evaluatePolicy({ capability: "spending.incur", amountUsd: 1 }, policy), {
    allowed: false, reason: "approval_required",
  });
  assert.equal(evaluatePolicy({ capability: "spending.incur", amountUsd: 2, approvalGranted: true }, policy).allowed, true);
  assert.deepEqual(evaluatePolicy({ capability: "spending.incur", amountUsd: 2.01, approvalGranted: true }, policy), {
    allowed: false, reason: "spending_limit_exceeded",
  });
  assert.deepEqual(evaluatePolicy({ capability: "spending.incur", amountUsd: Number.NaN, approvalGranted: true }, policy), {
    allowed: false, reason: "valid_amount_required",
  });
});

test("rejects credential URLs and non-origin allowlist entries",()=>{
 const p={capabilities:["network.request"] as const,allowedOrigins:["https://example.test"]};
 assert.equal(evaluatePolicy({capability:"network.request",target:"https://user:pass@example.test"},p).allowed,false);
 for(const entry of ["https://example.test/private","https://example.test/?q=1","https://example.test/#fragment","https://user@example.test"]){assert.equal(evaluatePolicy({capability:"network.request",target:"https://example.test"}, {...p,allowedOrigins:[entry]}).allowed,false);}
});
