// LOT 10 — Governance: policy engine + RBAC
export type Effect = "allow" | "deny";
export interface PolicyRule { readonly id: string; readonly subject: string; readonly resource: string; readonly action: string; readonly effect: Effect; readonly conditions?: Record<string, unknown> }
export interface Role { readonly name: string; readonly permissions: readonly string[] }
export interface Subject { readonly id: string; readonly roles: readonly string[]; readonly attributes: Record<string, unknown> }

export class PolicyEngine {
  private rules: PolicyRule[] = [];
  addRule(rule: PolicyRule): void { this.rules.push(rule); }
  removeRule(id: string): boolean { const i = this.rules.findIndex((r) => r.id === id); if (i >= 0) { this.rules.splice(i, 1); return true; } return false; }
  evaluate(subject: string, resource: string, action: string): Effect {
    // deny-by-default; explicit deny wins; explicit allow allows
    let allowed = false;
    for (const r of this.rules) {
      if (r.subject === "*" || r.subject === subject) {
        if ((r.resource === "*" || r.resource === resource) && (r.action === "*" || r.action === action)) {
          if (r.effect === "deny") return "deny";
          allowed = true;
        }
      }
    }
    return allowed ? "allow" : "deny";
  }
  list(): readonly PolicyRule[] { return [...this.rules]; }
}

export class RBAC {
  private roles = new Map<string, Role>();
  private subjects = new Map<string, Subject>();
  defineRole(role: Role): void { this.roles.set(role.name, role); }
  assign(subjectId: string, roles: readonly string[], attributes: Record<string, unknown> = {}): void {
    const unknown = roles.filter((r) => !this.roles.has(r));
    if (unknown.length) throw Error(`Unknown roles: ${unknown.join(",")}`);
    this.subjects.set(subjectId, { id: subjectId, roles, attributes });
  }
  permissionsOf(subjectId: string): readonly string[] {
    const s = this.subjects.get(subjectId);
    if (!s) return [];
    const set = new Set<string>();
    for (const r of s.roles) for (const p of this.roles.get(r)?.permissions ?? []) set.add(p);
    return [...set];
  }
  has(subjectId: string, permission: string): boolean { return this.permissionsOf(subjectId).includes(permission); }
  subject(subjectId: string): Subject | undefined { return this.subjects.get(subjectId); }
}

export function combine(policy: PolicyEngine, rbac: RBAC, subjectId: string, resource: string, action: string): Effect {
  if (!rbac.has(subjectId, `${resource}:${action}`)) return "deny";
  return policy.evaluate(subjectId, resource, action);
}
