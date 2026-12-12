import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePolicy } from "../src/index.ts";
import type { Policy } from "../src/index.ts";

const base: Policy = {
  capabilities: ["browser.navigate", "network.request", "workspace.read", "spending.incur"] as const,
  allowedOrigins: ["https://example.test"],
  workspaceRoot: "/work/project",
  maxSpendUsd: 10,
  approvalRequired: ["spending.incur"] as const,
};

test("deny-by-default: every capability absent from the policy is rejected", () => {
  for (const cap of [
    "workspace.read",
    "workspace.write",
    "terminal.execute",
    "browser.navigate",
    "browser.interact",
    "network.request",
    "external.publish",
    "spending.incur",
  ] as const) {
    const decision = evaluatePolicy({ capability: cap, target: "https://example.test" }, { capabilities: [] });
    assert.equal(decision.allowed, false, `${cap} must be denied by default`);
  }
});

test("origin confinement: only exact allowlisted origins pass; credentials, subdomains, ports and non-HTTP rejected", () => {
  const cases: Array<[string, boolean]> = [
    ["https://example.test/page", true],
    ["https://example.test", true],
    ["https://other.test", false],
    ["https://example.test:444", false],
    ["https://sub.example.test", false],
    ["https://user:pass@example.test", false],
    ["http://example.test", false],
    ["file:///etc/passwd", false],
    ["javascript:alert(1)", false],
    ["data:text/html,<script>", false],
  ];
  for (const [url, expected] of cases) {
    const decision = evaluatePolicy({ capability: "browser.navigate", target: url }, base);
    assert.equal(decision.allowed, expected, `url ${url} expected ${expected}`);
  }
});

test("spending requires approval and enforces a finite per-request limit", () => {
  assert.deepEqual(evaluatePolicy({ capability: "spending.incur", amountUsd: 5 }, base), {
    allowed: false,
    reason: "approval_required",
  });
  assert.equal(evaluatePolicy({ capability: "spending.incur", amountUsd: 5, approvalGranted: true }, base).allowed, true);
  assert.deepEqual(evaluatePolicy({ capability: "spending.incur", amountUsd: 10.01, approvalGranted: true }, base), {
    allowed: false,
    reason: "spending_limit_exceeded",
  });
  assert.deepEqual(evaluatePolicy({ capability: "spending.incur", amountUsd: Number.NaN, approvalGranted: true }, base), {
    allowed: false,
    reason: "valid_amount_required",
  });
});

test("workspace path checks reject escapes while allowing in-root paths", () => {
  const p: Policy = { capabilities: ["workspace.read"] as const, workspaceRoot: "/work/project" };
  assert.equal(evaluatePolicy({ capability: "workspace.read", target: "src/main.ts" }, p).allowed, true);
  assert.equal(evaluatePolicy({ capability: "workspace.read", target: "/work/project/src/main.ts" }, p).allowed, true);
  assert.deepEqual(evaluatePolicy({ capability: "workspace.read", target: "../secrets" }, p), {
    allowed: false,
    reason: "outside_workspace",
  });
  assert.deepEqual(evaluatePolicy({ capability: "workspace.read", target: "/etc/passwd" }, p), {
    allowed: false,
    reason: "outside_workspace",
  });
});
