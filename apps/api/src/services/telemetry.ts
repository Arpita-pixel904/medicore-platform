import { Request, Response, NextFunction } from 'express';

export class ClinicalTelemetryCollector {
  private latenciesMs: number[] = [];
  public totalRequests = 0;
  public status2xx = 0;
  public status4xx = 0;
  public status5xx = 0;

  record(durationMs: number, statusCode: number): void {
    this.totalRequests += 1;
    this.latenciesMs.push(Number(durationMs.toFixed(2)));
    if (this.latenciesMs.length > 1000) {
      this.latenciesMs.shift();
    }

    if (statusCode >= 500) this.status5xx += 1;
    else if (statusCode >= 400) this.status4xx += 1;
    else this.status2xx += 1;
  }

  private percentile(p: number): number {
    if (this.latenciesMs.length === 0) return 0;
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return sorted[idx];
  }

  snapshot() {
    return {
      totalRequests: this.totalRequests,
      statusBreakdown: {
        ok2xx: this.status2xx,
        clientError4xx: this.status4xx,
        serverError5xx: this.status5xx,
      },
      latencyMs: {
        p50: this.percentile(50),
        p95: this.percentile(95),
        p99: this.percentile(99),
      },
    };
  }

  reset(): void {
    this.latenciesMs = [];
    this.totalRequests = 0;
    this.status2xx = 0;
    this.status4xx = 0;
    this.status5xx = 0;
  }
}

export const telemetryCollector = new ClinicalTelemetryCollector();

export function telemetryMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();
  res.on('finish', () => {
    const duration = performance.now() - start;
    telemetryCollector.record(duration, res.statusCode);
  });
  next();
}