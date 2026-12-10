interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class ClinicalTtlCache {
  private store = new Map<string, CacheEntry<unknown>>();
  public hits = 0;
  public misses = 0;

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs = 30_000): void {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

export class CircuitBreaker {
  private failureCount = 0;
  private state: 'CLOSED' | 'OPEN' = 'CLOSED';
  private openedAt = 0;

  constructor(
    private readonly failureThreshold = 2,
    private readonly resetTimeoutMs = 15_000
  ) {}

  getState(): 'CLOSED' | 'OPEN' {
    if (this.state === 'OPEN' && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      this.state = 'CLOSED';
      this.failureCount = 0;
    }
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>, fallback: () => T): Promise<{ data: T; degraded: boolean }> {
    if (this.getState() === 'OPEN') {
      return { data: fallback(), degraded: true };
    }

    try {
      const result = await fn();
      this.failureCount = 0;
      return { data: result, degraded: false };
    } catch {
      this.failureCount += 1;
      if (this.failureCount >= this.failureThreshold) {
        this.state = 'OPEN';
        this.openedAt = Date.now();
      }
      return { data: fallback(), degraded: true };
    }
  }

  reset(): void {
    this.failureCount = 0;
    this.state = 'CLOSED';
    this.openedAt = 0;
  }
}

export const clinicalCache = new ClinicalTtlCache();
export const analyticsCircuitBreaker = new CircuitBreaker(2, 15_000);