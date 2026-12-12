// LOT 17 — Evolution: CI/CD pipeline, feature flags, tech debt, rollback
export interface FeatureFlag { readonly name: string; readonly enabled: boolean; readonly rolloutPercent: number; readonly owner: string }
export class FeatureFlags {
  private flags = new Map<string, FeatureFlag>();
  set(flag: FeatureFlag): void { this.flags.set(flag.name, flag); }
  isEnabled(name: string, userId?: string): boolean {
    const f = this.flags.get(name);
    if (!f || !f.enabled) return false;
    if (!userId || f.rolloutPercent >= 100) return true;
    let h = 0; for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) | 0;
    return Math.abs(h) % 100 < f.rolloutPercent;
  }
  get(name: string): FeatureFlag | undefined { return this.flags.get(name); }
}

export interface DebtItem { readonly id: string; readonly title: string; readonly severity: 1 | 2 | 3 | 4 | 5; readonly area: string; readonly createdAt: number }
export class TechDebtTracker {
  private items: DebtItem[] = [];
  add(item: DebtItem): void { this.items.push(item); }
  totalScore(): number { return this.items.reduce((a, d) => a + d.severity, 0); }
  byArea(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const d of this.items) out[d.area] = (out[d.area] ?? 0) + d.severity;
    return out;
  }
  worst(n: number): readonly DebtItem[] { return [...this.items].sort((a, b) => b.severity - a.severity).slice(0, n); }
}

export interface PipelineStage { readonly name: string; readonly status: "pending" | "running" | "success" | "failed" | "skipped"; readonly startedAt?: number; readonly endedAt?: number }
export class CIPipeline {
  private stages: PipelineStage[] = [];
  addStage(name: string): void { this.stages.push({ name, status: "pending" }); }
  runStage(name: string, ok = true): void {
    const s = this.stages.find((x) => x.name === name);
    if (s) { s.status = ok ? "success" : "failed"; s.startedAt = Date.now(); s.endedAt = Date.now(); }
  }
  status(): readonly PipelineStage[] { return [...this.stages]; }
  canRollback(): boolean { return this.stages.some((s) => s.status === "success"); }
  rollback(): void { for (const s of this.stages) if (s.status === "success") s.status = "pending"; }
}
