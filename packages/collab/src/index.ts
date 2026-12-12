// LOT 11 — Collaboration: CRDT-style doc, presence, permissions
export interface DocOp { readonly id: string; readonly author: string; readonly type: "insert" | "delete"; readonly pos: number; readonly text: string; readonly ts: number }
export class CollaborativeDoc {
  private ops: DocOp[] = [];
  apply(op: DocOp): void { this.ops.push(op); }
  opsSince(ts: number): readonly DocOp[] { return this.ops.filter((o) => o.ts > ts); }
  render(): string {
    const sorted = [...this.ops].sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
    let text = "";
    for (const op of sorted) {
      const pos = Math.max(0, Math.min(op.pos, text.length));
      if (op.type === "insert") text = text.slice(0, pos) + op.text + text.slice(pos);
      else text = text.slice(0, pos) + text.slice(pos + op.text.length);
    }
    return text;
  }
}
export interface Presence { readonly userId: string; readonly cursor: number; readonly lastSeen: number }
export class PresenceRegistry {
  private users = new Map<string, Presence>();
  update(p: Presence): void { this.users.set(p.userId, p); }
  activeWithin(ms: number): readonly Presence[] { const now = Date.now(); return [...this.users.values()].filter((p) => now - p.lastSeen <= ms); }
}
export type ShareRole = "viewer" | "editor" | "admin";
export class SharePermissions {
  private roles = new Map<string, ShareRole>();
  set(userId: string, role: ShareRole): void { this.roles.set(userId, role); }
  canEdit(userId: string): boolean { return this.roles.get(userId) === "editor" || this.roles.get(userId) === "admin"; }
  canAdmin(userId: string): boolean { return this.roles.get(userId) === "admin"; }
}
