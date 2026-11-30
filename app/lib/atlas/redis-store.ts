import "server-only";
import { createClient } from "redis";
import { CacheUnavailableError, type CacheStore } from "./cache-store";

// node-redis adapter for CacheStore.
//
// Fail-fast by design: the offline queue is disabled, so while Redis is down
// every command rejects immediately instead of hanging until reconnect.
// CachedAtlasClient turns that rejection into a cache miss and calls Atlas,
// which is the Redis failure behavior planning/data.md specifies.

type RedisClient = ReturnType<typeof createClient>;

const CONNECT_TIMEOUT_MS = 2000;
const MAX_RECONNECT_DELAY_MS = 3000;
// Longest a request waits for the first connection before skipping the cache.
const CONNECT_WAIT_MS = 500;

export class RedisCacheStore implements CacheStore {
  private readonly client: RedisClient;
  private connecting: Promise<unknown> | null = null;
  private down = false;

  constructor(url: string) {
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectStrategy: (retries) => Math.min(retries * 100, MAX_RECONNECT_DELAY_MS),
      },
    });
    // Without a listener, a node-redis 'error' event crashes the process.
    // Logged once per outage, not once per reconnect attempt.
    this.client.on("error", (err: unknown) => {
      if (this.down) return;
      this.down = true;
      console.error("[atlas-cache] Redis unavailable, serving from Atlas", err instanceof Error ? err.message : err);
    });
    this.client.on("ready", () => {
      if (!this.down) return;
      this.down = false;
      console.info("[atlas-cache] Redis connection restored");
    });
  }

  async get(key: string): Promise<string | null> {
    await this.ensureConnected();
    const value = await this.client.get(key);
    return typeof value === "string" ? value : null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.ensureConnected();
    await this.client.set(key, value, { expiration: { type: "EX", value: ttlSeconds } });
  }

  // Starts the connection once, lazily. Only that first attempt is waited on,
  // and for at most CONNECT_WAIT_MS: node-redis's connect() never rejects
  // while reconnectStrategy keeps retrying, so awaiting it unbounded would
  // hang every request for as long as Redis is down. After that, a not-ready
  // client rejects immediately and the caller falls back to Atlas while
  // node-redis keeps reconnecting in the background.
  private async ensureConnected(): Promise<void> {
    if (this.client.isReady) return;
    if (!this.connecting) {
      this.connecting = this.client.connect().catch(() => {
        // Logged by the 'error' listener. Allow a later call to try again.
        this.connecting = null;
      });
      await waitAtMost(this.connecting, CONNECT_WAIT_MS);
    }
    if (!this.client.isReady) throw new CacheUnavailableError();
  }
}

async function waitAtMost(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  try {
    await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
