// LOT 13 — Performance: circuit breaker, bulkhead, retry, profiler
export type CircuitState = "closed" | "open" | "half-open";

export class CircuitBreaker {
  private state: CircuitState = "closed";
  private failures = 0;
  private lastFailure = 0;
  private threshold: number;
  private resetMs: number;
  constructor(threshold = 5, resetMs = 30000) { this.threshold = threshold; this.resetMs = resetMs; }
  getState(): CircuitState { return this.state; }
  async call<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      if (Date.now() - this.lastFailure > this.resetMs) { this.state = "half-open"; }
      else throw Error("Circuit open");
    }
    try {
      const r = await fn();
      if (this.state === "half-open") { this.state = "closed"; this.failures = 0; }
      return r;
    } catch (e) {
      this.failures++; this.lastFailure = Date.now();
      if (this.failures >= this.threshold) this.state = "open";
      throw e;
    }
  }
  recordSuccess(): void { this.failures = 0; this.state = "closed"; }
}

export class Bulkhead {
  private active = 0;
  private maxConcurrent: number;
  constructor(maxConcurrent: number) { this.maxConcurrent = maxConcurrent; }
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) throw Error("Bulkhead full");
    this.active++;
    try { return await fn(); } finally { this.active--; }
  }
  activeCount(): number { return this.active; }
}

export async function withRetry<T>(fn: () => Promise<T>, maxRetries: number, backoffMs = 100): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= maxRetries; i++) {
    try { return await fn(); } catch (e) { lastErr = e; if (i < maxRetries) await new Promise((r) => setTimeout(r, backoffMs * (i + 1))); }
  }
  throw lastErr;
}

export class Profiler {
  private marks = new Map<string, number>();
  private timings: { name: string; ms: number }[] = [];
  mark(name: string): void { this.marks.set(name, Date.now()); }
  measure(name: string, startMark: string): number {
    const start = this.marks.get(startMark);
    if (start === undefined) throw Error(`Unknown mark ${startMark}`);
    const ms = Date.now() - start;
    this.timings.push({ name, ms });
    return ms;
  }
  timingsFor(name: string): readonly { name: string; ms: number }[] { return this.timings.filter((t) => t.name === name); }
  avgMs(name: string): number { const t = this.timingsFor(name); return t.length ? t.reduce((a, b) => a + b.ms, 0) / t.length : 0; }
}
