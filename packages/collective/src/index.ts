// LOT 16 — Collective intelligence: knowledge base, feedback, model registry
export interface KnowledgeEntry { readonly id: string; readonly title: string; readonly body: string; readonly tags: readonly string[]; readonly source: string; readonly createdAt: number; readonly score: number }
export class KnowledgeBase {
  private entries = new Map<string, KnowledgeEntry>();
  add(e: KnowledgeEntry): void { this.entries.set(e.id, e); }
  search(query: string): readonly KnowledgeEntry[] {
    const q = query.toLowerCase();
    return [...this.entries.values()]
      .filter((e) => e.title.toLowerCase().includes(q) || e.body.toLowerCase().includes(q) || e.tags.some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => b.score - a.score);
  }
  get(id: string): KnowledgeEntry | undefined { return this.entries.get(id); }
  upvote(id: string): void { const e = this.entries.get(id); if (e) this.entries.set(id, { ...e, score: e.score + 1 }); }
}

export interface Feedback { readonly id: string; readonly target: string; readonly rating: 1 | 2 | 3 | 4 | 5; readonly comment?: string; readonly at: number }
export class FeedbackLoop {
  private items: Feedback[] = [];
  record(f: Feedback): void { this.items.push(f); }
  averageRating(target: string): number { const r = this.items.filter((f) => f.target === target); return r.length ? r.reduce((a, f) => a + f.rating, 0) / r.length : 0; }
}

export interface ModelRecord { readonly id: string; readonly provider: string; readonly model: string; readonly version: string; readonly metrics: Record<string, number>; readonly canary: boolean }
export class ModelRegistry {
  private models = new Map<string, ModelRecord>();
  register(m: ModelRecord): void { this.models.set(m.id, m); }
  promote(id: string): void { const m = this.models.get(id); if (m) this.models.set(id, { ...m, canary: false }); }
  bestBy(metric: string): ModelRecord | undefined {
    return [...this.models.values()].filter((m) => m.canary === false).sort((a, b) => (b.metrics[metric] ?? 0) - (a.metrics[metric] ?? 0))[0];
  }
}
