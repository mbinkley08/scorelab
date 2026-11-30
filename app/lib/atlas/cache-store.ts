// The minimal cache contract the Atlas cache layer depends on. Keeping it this
// small means the Redis library is an adapter detail: unit tests use
// MemoryCacheStore, production uses RedisCacheStore (lib/atlas/redis-store.ts).
//
// Implementations may reject on any failure; CachedAtlasClient treats every
// cache error as a miss and falls back to Atlas.
// Thrown when the store is knowingly offline (already logged once by the
// store), so callers can skip per-key logging during an outage.
export class CacheUnavailableError extends Error {
  constructor() {
    super("Cache is unavailable");
    this.name = "CacheUnavailableError";
  }
}

export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}

// In-process store with TTL support. For unit tests and for local development
// without Redis. Not shared across server instances, so not for production.
export class MemoryCacheStore implements CacheStore {
  private readonly entries = new Map<string, { value: string; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  async get(key: string): Promise<string | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.entries.set(key, { value, expiresAt: this.now() + ttlSeconds * 1000 });
  }
}

// Used when caching is deliberately off: every read is a miss.
export class NoopCacheStore implements CacheStore {
  async get(): Promise<string | null> {
    return null;
  }

  async set(): Promise<void> {}
}
