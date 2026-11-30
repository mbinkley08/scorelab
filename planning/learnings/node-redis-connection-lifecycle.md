# node-redis Connection Lifecycle and Fail-Fast Caching

**Related issues:** #53 | **Related ADR:** ADR-C008

---

## ELI5

A cache is a sticky note on your desk, so you don't have to walk to the filing cabinet (Atlas) every time. If the sticky note falls on the floor (Redis is down), you should just walk to the cabinet. The bug to avoid is standing at your desk forever, waiting for the sticky note to come back.

---

## Core Concepts

### 1. The client is created disconnected

`createClient()` returns a client that has not connected yet. You call `connect()` yourself, once. Calling it again on an open client throws.

```text
import { createClient } from "redis"

const client = createClient({ url: process.env.REDIS_URL })
await client.connect()
```

### 2. isOpen vs isReady

- `isOpen`: the socket is open or connecting
- `isReady`: connected, and commands can run right now

Check `isReady` before running a command. `isOpen` can be true while the client is still reconnecting.

### 3. The offline queue hides outages

By default, commands sent while disconnected are **queued** and run after a reconnect. On a request path, that means a page load waits for as long as Redis is down.

`disableOfflineQueue: true` makes commands reject immediately while the client is disconnected. The caller can then treat that as a cache miss.

```text
createClient({
  url,
  disableOfflineQueue: true,
  socket: {
    connectTimeout: 2000,
    reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
  },
})
```

### 4. connect() does not reject while reconnectStrategy keeps retrying

If `reconnectStrategy` returns a number, node-redis keeps retrying forever, and the promise from the first `connect()` **stays pending** until a connection succeeds. `await client.connect()` on a request path hangs for the whole outage.

Fix: wait a bounded time, and only on the first attempt.

```text
if (!this.connecting) {
  this.connecting = client.connect().catch(() => { this.connecting = null })
  await Promise.race([this.connecting, sleep(500)])
}
if (!client.isReady) throw new CacheUnavailableError()
```

After the first attempt, requests never wait. node-redis keeps reconnecting in the background, and `isReady` turns true again on its own.

### 5. An unhandled 'error' event crashes the process

The client is an EventEmitter. With no `error` listener, the first connection error is thrown as an uncaught exception and kills the Node process. Always attach one. Reconnect attempts emit `error` repeatedly, so log only the first one of each outage and log recovery on `ready`.

### 6. SET with a TTL uses the expiration option

```text
await client.set(key, value, { expiration: { type: "EX", value: ttlSeconds } })
```

Older examples use `{ EX: ttlSeconds }`. Prefer the `expiration` form on node-redis 5 and later.

---

## Common Gotchas

- **Don't test an outage by flushing a shared Redis:** `FLUSHDB` clears every key in that DB for every app that uses it. Stop the container or point `REDIS_URL` at a closed port instead
- **Serverless:** each cold start makes its own connection. Keep the client a module-level singleton so warm invocations reuse it
- **Corrupt entries:** wrap `JSON.parse` of cached values in the same try/catch as the read, so a bad entry is a miss, not a 500
- **Never cache errors:** if the loader throws, don't write anything. The next call should retry the source

---

## ScoreLab Usage

`app/lib/atlas/redis-store.ts`: `RedisCacheStore` implements the two-method `CacheStore` interface (`get`, `set`). It sets `disableOfflineQueue`, uses the 500ms first-connect wait, logs once per outage, and throws `CacheUnavailableError` while not ready.

`app/lib/atlas/cached-client.ts`: `CachedAtlasClient` treats every cache failure as a miss and calls Atlas. It skips per-key logging for `CacheUnavailableError`, because the store has already logged the outage.

Measured with Redis stopped: about 502ms on the first call, then about 1ms per call, with one log line per outage.

> **ScoreLab Decision:** the cache **fails open**. Redis down means slower pages, never broken pages, because Atlas is always the source of truth. The tradeoff is more load on Atlas during an outage.

> **ScoreLab Decision:** `sampleQuestions` and `getQuestion` are **not cached**. A sample must be a fresh random draw. Caching it would hand every student the same "random" set for an hour. Test delivery (#42) is meant to read questions from the cached section pool (`getSectionQuestionPool`), so a separate per-question cache would only duplicate it. Revisit this if #42 ends up calling `getQuestion` on a hot path.

> **ScoreLab Decision:** the HTTP client **caps pagination at 100 pages and times out each request at 5 seconds** (`http-client.ts`). The page cap stops a buggy or hostile `nextCursor` loop from running forever. A cap failure is an `INVALID_RESPONSE` error, not a silently cut-off list. The timeout keeps a slow Atlas from holding a Vercel function until the platform kills it. 5 seconds is well above a normal Atlas response and leaves room within Vercel's function duration limit for the rest of the request.

> **ScoreLab Decision:** answers are **two nullable columns plus a CHECK** (`selectedChoiceId` or `responseText`, exactly one), not a separate table per answer type or a JSON `response` column (#52). Two columns keep both answer types queryable with plain SQL for analytics. The CHECK enforces "exactly one" in the database, not just in application code. A separate table would add a join to every results query for one text field. JSON would give up type checking and make "how many students answered B" harder to write. Adding a third answer type later means a migration, which is acceptable for something that rare.
