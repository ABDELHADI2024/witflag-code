// LOT 12 — Compliance: immutable audit trail, DPIA, retention
export interface AuditEntry {
  readonly id: string;
  readonly actor: string;
  readonly action: string;
  readonly resource: string;
  readonly outcome: "success" | "denied" | "error";
  readonly timestamp: number;
  readonly hash: string;
}

function simpleHash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

export class AuditTrail {
  private entries: AuditEntry[] = [];
  record(actor: string, action: string, resource: string, outcome: AuditEntry["outcome"]): AuditEntry {
    const prev = this.entries.at(-1)?.hash ?? "genesis";
    const timestamp = Date.now();
    const id = crypto.randomUUID();
    const hash = simpleHash(`${id}|${actor}|${action}|${resource}|${outcome}|${timestamp}|${prev}`);
    const entry: AuditEntry = { id, actor, action, resource, outcome, timestamp, hash };
    this.entries.push(entry);
    return entry;
  }
  verify(): boolean {
    let prev = "genesis";
    for (const e of this.entries) {
      const expect = simpleHash(`${e.id}|${e.actor}|${e.action}|${e.resource}|${e.outcome}|${e.timestamp}|${prev}`);
      if (expect !== e.hash) return false;
      prev = e.hash;
    }
    return true;
  }
  query(actor: string): readonly AuditEntry[] { return this.entries.filter((e) => e.actor === actor); }
  all(): readonly AuditEntry[] { return [...this.entries]; }
}

export interface DPIA {
  readonly processing: string;
  readonly dataCategories: readonly string[];
  readonly riskLevel: "low" | "medium" | "high";
  readonly mitigations: readonly string[];
  readonly reviewedAt: number;
}

export class DPIARegistry {
  private items = new Map<string, DPIA>();
  register(key: string, dpia: DPIA): void { this.items.set(key, dpia); }
  get(key: string): DPIA | undefined { return this.items.get(key); }
  highRisk(): readonly DPIA[] { return [...this.items.values()].filter((d) => d.riskLevel === "high"); }
}

export class RetentionPolicy {
  private days: number;
  constructor(days: number) { this.days = days; }
  isExpired(timestampMs: number): boolean { return Date.now() - timestampMs > this.days * 86400000; }
  purge<T extends { timestamp: number }>(items: readonly T[]): { kept: T[]; purged: T[] } {
    const kept: T[] = [], purged: T[] = [];
    for (const it of items) (this.isExpired(it.timestamp) ? purged : kept).push(it);
    return { kept, purged };
  }
}
