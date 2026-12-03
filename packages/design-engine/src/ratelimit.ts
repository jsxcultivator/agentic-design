import { AdiError } from '@adi/shared';

export interface RateLimiter { hit(key: string): Promise<{ allowed: boolean; remaining: number; resetSeconds: number; limit: number }>; close?(): Promise<void> }

/** Fixed-window counter in memory. Correct for a single instance; use Redis when running several. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly hits = new Map<string, { n: number; reset: number }>();
  constructor(private readonly limit: number, private readonly windowMs: number) {}
  async hit(key: string) {
    const now = Date.now();
    let e = this.hits.get(key);
    if (!e || e.reset <= now) { e = { n: 0, reset: now + this.windowMs }; this.hits.set(key, e); }
    e.n++;
    if (this.hits.size > 20000) for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
    return { allowed: e.n <= this.limit, remaining: Math.max(0, this.limit - e.n), resetSeconds: Math.ceil((e.reset - now) / 1000), limit: this.limit };
  }
}

/** Same algorithm backed by Redis so limits hold across API instances. */
export class RedisRateLimiter implements RateLimiter {
  private client: import('ioredis').Redis | null = null;
  constructor(private readonly url: string, private readonly limit: number, private readonly windowMs: number) {}
  private async redis() {
    if (!this.client) { const { Redis } = await import('ioredis'); this.client = new Redis(this.url, { maxRetriesPerRequest: 2, lazyConnect: false }); this.client.on('error', () => undefined); }
    return this.client;
  }
  async hit(key: string) {
    const r = await this.redis();
    const k = `adi:rl:${key}:${Math.floor(Date.now() / this.windowMs)}`;
    const n = await r.incr(k);
    if (n === 1) await r.pexpire(k, this.windowMs);
    const ttl = await r.pttl(k);
    return { allowed: n <= this.limit, remaining: Math.max(0, this.limit - n), resetSeconds: Math.max(1, Math.ceil(ttl / 1000)), limit: this.limit };
  }
  async close() { await this.client?.quit().catch(() => undefined); }
}

export function createRateLimiter(env: NodeJS.ProcessEnv = process.env): RateLimiter {
  const limit = Number(env.ADI_RATE_LIMIT ?? 120), windowMs = Number(env.ADI_RATE_WINDOW_MS ?? 60000);
  return env.REDIS_URL ? new RedisRateLimiter(env.REDIS_URL, limit, windowMs) : new MemoryRateLimiter(limit, windowMs);
}
export const rateLimited = (resetSeconds: number) => new AdiError('rate_limited', 'Too many requests.', { hint: `Retry in ${resetSeconds}s, or use async=true and poll get_task_status instead of repeating calls.` });
