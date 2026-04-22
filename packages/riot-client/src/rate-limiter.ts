interface RateLimitEntry {
  tokens: number;
  lastRefill: number;
}

export class RateLimiter {
  private buckets = new Map<string, RateLimitEntry>();

  constructor(
    private readonly requestsPerSecond: number = 20,
    private readonly requestsPer2Minutes: number = 100,
  ) {}

  async acquire(key: string = 'default'): Promise<void> {
    const now = Date.now();
    const entry = this.buckets.get(key) ?? { tokens: this.requestsPerSecond, lastRefill: now };

    const elapsed = (now - entry.lastRefill) / 1000;
    const refilled = Math.min(
      this.requestsPerSecond,
      entry.tokens + elapsed * this.requestsPerSecond,
    );

    if (refilled < 1) {
      const waitMs = ((1 - refilled) / this.requestsPerSecond) * 1000;
      await sleep(waitMs);
      entry.tokens = 0;
    } else {
      entry.tokens = refilled - 1;
    }

    entry.lastRefill = Date.now();
    this.buckets.set(key, entry);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
