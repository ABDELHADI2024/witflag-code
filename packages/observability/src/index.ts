// LOT 8 — Observability: metrics, structured logging, tracing, alerting
export interface Metric { readonly name: string; readonly value: number; readonly labels: Record<string, string>; readonly timestamp: number }
export interface LogEntry { readonly level: "debug" | "info" | "warn" | "error"; readonly message: string; readonly fields: Record<string, unknown>; readonly traceId?: string; readonly timestamp: number }
export interface TraceSpan { readonly traceId: string; readonly spanId: string; readonly parentSpanId?: string; readonly name: string; readonly startMs: number; endMs?: number; readonly status: "ok" | "error" }
export interface AlertRule { readonly name: string; readonly metric: string; readonly op: ">" | "<" | ">=" | "<=" | "=="; readonly threshold: number; readonly severity: "info" | "warn" | "critical" }
export interface Alert { readonly rule: string; readonly value: number; readonly severity: string; readonly firedAt: number }

export class MetricsRegistry {
  private metrics: Metric[] = [];
  inc(name: string, labels: Record<string, string> = {}, delta = 1): void { this.metrics.push({ name, value: delta, labels, timestamp: Date.now() }); }
  set(name: string, value: number, labels: Record<string, string> = {}): void { this.metrics.push({ name, value, labels, timestamp: Date.now() }); }
  snapshot(name?: string): readonly Metric[] { return name ? this.metrics.filter((m) => m.name === name) : [...this.metrics]; }
  sum(name: string): number { return this.metrics.filter((m) => m.name === name).reduce((a, m) => a + m.value, 0); }
}

export class StructuredLogger {
  private entries: LogEntry[] = [];
  private traceId?: string;
  setTraceId(id: string): void { this.traceId = id; }
  log(level: LogEntry["level"], message: string, fields: Record<string, unknown> = {}): void {
    this.entries.push({ level, message, fields, traceId: this.traceId, timestamp: Date.now() });
  }
  entriesFor(level: LogEntry["level"]): readonly LogEntry[] { return this.entries.filter((e) => e.level === level); }
  all(): readonly LogEntry[] { return [...this.entries]; }
}

export class Tracer {
  private spans = new Map<string, TraceSpan>();
  private seq = 0;
  start(traceId: string, name: string, parentSpanId?: string): string {
    const spanId = `${traceId}-${++this.seq}`;
    this.spans.set(spanId, { traceId, spanId, parentSpanId, name, startMs: Date.now(), status: "ok" });
    return spanId;
  }
  end(spanId: string, status: "ok" | "error" = "ok"): void {
    const s = this.spans.get(spanId);
    if (s) { s.endMs = Date.now(); s.status = status; }
  }
  trace(traceId: string): readonly TraceSpan[] { return [...this.spans.values()].filter((s) => s.traceId === traceId); }
}

export class AlertManager {
  private rules: AlertRule[] = [];
  private alerts: Alert[] = [];
  addRule(rule: AlertRule): void { this.rules.push(rule); }
  evaluate(metrics: MetricsRegistry): readonly Alert[] {
    for (const r of this.rules) {
      const v = metrics.sum(r.metric);
      const hit = r.op === ">" ? v > r.threshold : r.op === "<" ? v < r.threshold : r.op === ">=" ? v >= r.threshold : r.op === "<=" ? v <= r.threshold : v === r.threshold;
      if (hit) this.alerts.push({ rule: r.name, value: v, severity: r.severity, firedAt: Date.now() });
    }
    return [...this.alerts];
  }
  alertsFor(severity: string): readonly Alert[] { return this.alerts.filter((a) => a.severity === severity); }
}
