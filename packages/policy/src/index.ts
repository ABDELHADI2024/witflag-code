export type Capability =
  | "workspace.read"
  | "workspace.write"
  | "terminal.execute"
  | "browser.navigate"
  | "browser.interact"
  | "network.request"
  | "external.publish"
  | "spending.incur";

export interface Policy {
  /** Only these capabilities may be attempted. An omitted capability is denied. */
  readonly capabilities: readonly Capability[];
  /** Absolute workspace root used for lexical path checks. */
  readonly workspaceRoot?: string;
  /** Exact URL origins allowed for browser navigation and network requests. */
  readonly allowedOrigins?: readonly string[];
  /** Maximum spend in USD for a single request. */
  readonly maxSpendUsd?: number;
  /** Additional capabilities requiring per-request approval. */
  readonly approvalRequired?: readonly Capability[];
}

export interface PolicyRequest {
  readonly capability: Capability;
  readonly target?: string;
  readonly amountUsd?: number;
  readonly approvalGranted?: boolean;
}

export type PolicyDecision =
  | { readonly allowed: true; readonly reason: "allowed" }
  | { readonly allowed: false; readonly reason: string };

const intrinsicallySensitive: readonly Capability[] = ["external.publish", "spending.incur"];

/**
 * Pure, deterministic preflight policy. Filesystem adapters must additionally
 * resolve symlinks and enforce the workspace boundary at use time.
 */
export function evaluatePolicy(request: PolicyRequest, policy: Policy): PolicyDecision {
  if (!policy.capabilities.includes(request.capability)) {
    return { allowed: false, reason: "capability_not_granted" };
  }

  if (
    (intrinsicallySensitive.includes(request.capability) || policy.approvalRequired?.includes(request.capability)) &&
    request.approvalGranted !== true
  ) {
    return { allowed: false, reason: "approval_required" };
  }

  if (request.capability === "workspace.read" || request.capability === "workspace.write") {
    if (!policy.workspaceRoot || !request.target || !isWorkspacePath(policy.workspaceRoot, request.target)) {
      return { allowed: false, reason: "outside_workspace" };
    }
  }

  if (request.capability === "browser.navigate" || request.capability === "network.request") {
    const origin = getOrigin(request.target);
    if (!origin) return { allowed: false, reason: "valid_http_target_required" };
    const allowedOrigins = new Set((policy.allowedOrigins ?? []).map(normalizeOrigin).filter(isString));
    if (!allowedOrigins.has(origin)) return { allowed: false, reason: "origin_not_allowed" };
  }

  if (request.capability === "spending.incur") {
    const amount = request.amountUsd;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
      return { allowed: false, reason: "valid_amount_required" };
    }
    if (typeof policy.maxSpendUsd !== "number" || !Number.isFinite(policy.maxSpendUsd) || amount > policy.maxSpendUsd) {
      return { allowed: false, reason: "spending_limit_exceeded" };
    }
  }

  return { allowed: true, reason: "allowed" };
}

function isWorkspacePath(rootValue: string, targetValue: string): boolean {
  const root = normalizePath(rootValue);
  const target = normalizePath(targetValue);
  if (!root || !target || !isAbsolutePath(root)) return false;

  if (isAbsolutePath(target)) {
    const prefix = root.endsWith("/") ? root : `${root}/`;
    return target.startsWith(prefix) && target.length > prefix.length;
  }

  let depth = 0;
  for (const segment of targetValue.replace(/\\/g, "/").split("/")) {
    if (segment === "..") {
      if (depth === 0) return false;
      depth--;
    } else if (segment && segment !== ".") {
      depth++;
    }
  }
  return target.length > 0;
}

function normalizePath(value: string): string {
  const slashValue = value.replace(/\\/g, "/");
  const drivePath = /^[A-Za-z]:\//.test(slashValue);
  const absolute = slashValue.startsWith("/") || drivePath;
  const parts = slashValue.split("/");
  const normalized: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (normalized.length === 0) return "";
      normalized.pop();
    } else {
      normalized.push(part);
    }
  }
  if (drivePath && normalized[0]) normalized[0] = normalized[0].toLowerCase();
  const prefix = slashValue.startsWith("/") ? "/" : "";
  const path = prefix + normalized.join("/");
  return absolute && drivePath ? `/${path}` : path;
}

function isAbsolutePath(value: string): boolean {
  return value.startsWith("/") || /^[A-Za-z]:\//.test(value);
}

function getOrigin(target: string | undefined): string | undefined {
  if (!target) return undefined;
  try {
    const url = new URL(target);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

function normalizeOrigin(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.pathname !== "/" || url.search || url.hash) return undefined;
    return getOrigin(value);
  } catch { return undefined; }
}

function isString(value: string | undefined): value is string {
  return typeof value === "string";
}
