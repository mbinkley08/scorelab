# Typed HTTP Clients for Internal Services

**Related issues:** #53 | **Related ADRs:** ADR-008, ADR-C008

---

## ELI5

Atlas is a library in another building. You don't want every room in ScoreLab phoning that library its own way. You give one front-desk clerk (the client) the phone number and the library card (the API key). Everyone else asks the clerk. The clerk always answers the same way, including "the library didn't pick up" (an error code) instead of a shrug.

---

## Core Concepts

### 1. Interface first, implementations behind it

```text
interface AtlasClient { getSubjects(): Promise<AtlasSubject[]>; ... }

HttpAtlasClient    // real HTTP calls
FakeAtlasClient    // JSON fixtures, for unit tests and local dev
CachedAtlasClient  // wraps any AtlasClient with Redis
```

Callers depend only on the interface. Tests swap in the fake, and caching is a wrapper (the decorator pattern), not code mixed into the HTTP client. Generating the client from an OpenAPI spec later replaces one class, not every caller.

### 2. Always set a timeout

`fetch` has no default timeout. A hung upstream holds the serverless function until the platform kills it.

```text
await fetch(url, {
  headers: { "X-Internal-API-Key": apiKey, Accept: "application/json" },
  signal: AbortSignal.timeout(5000),
  cache: "no-store",
})
```

`cache: "no-store"` stops Next.js's fetch cache from keeping service responses. Caching is the Redis layer's job, with explicit keys and TTLs, so there's exactly one cache to reason about.

### 3. Follow cursors, with a page cap

```text
for (let page = 0; page < MAX_PAGES; page++) {
  const body = await request(path, { cursor })
  items.push(...body.data)
  if (body.nextCursor == null) return items
  cursor = body.nextCursor
}
throw new AtlasError("INVALID_RESPONSE", "pagination exceeded MAX_PAGES")
```

Without the cap, a server bug that keeps returning a cursor loops forever. Throw when you hit the cap. Returning the partial list would silently drop questions.

### 4. Map every failure to a typed error

One error class, with a closed set of codes, so callers can `switch` on it:

| What happened | Code |
|---|---|
| Server sent an error envelope `{ error: { code, message, details } }` with a known code | that code (`NOT_FOUND`, `VALIDATION_ERROR`, ...) |
| Non-2xx without a valid envelope | derived from the HTTP status, else `INTERNAL_ERROR` |
| `fetch` threw (DNS, refused, timeout) | `NETWORK_ERROR` |
| 2xx but not JSON, or the wrong shape | `INVALID_RESPONSE` |

Keep the original error as `cause` for logs, but never put the API key or full response bodies in the message.

### 5. Validate shape at the boundary

TypeScript types are erased at runtime. Check the parts the code depends on (is `data` an array? is `nextCursor` a string or null?) before casting. Full schema validation (zod) can come later from Atlas's OpenAPI spec.

### 6. Keep credentials in one module, and enforce it

- Put `import "server-only"` at the top of the module that reads the key. A client component that imports it then fails the build
- A unit test scans the source tree and fails if `ATLAS_API_KEY`, `ATLAS_BASE_URL`, or `/api/v1/` appears outside `lib/atlas/`. The service boundary is enforced by a test, not by convention

### 7. Pick the implementation from the environment, and fail loudly in production

```text
both URL and key set     -> HttpAtlasClient
only one set             -> throw (half-configured is a mistake)
neither, production      -> throw
neither, development     -> FakeAtlasClient
```

A silent fallback to fixtures in production would serve fake questions to real students.

---

## Testing Patterns

- **Inject `fetch`** (`fetchFn` option) so tests return canned `Response` objects and check URL, headers, and error mapping with no network
- **The fake returns copies** (`structuredClone`), so a test that mutates a result can't corrupt the fixtures for the next test
- **Spy on a real function in Vitest without replacing it:**

```text
vi.mock("@/lib/atlas", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/atlas")>()
  return { ...actual, getSubjectsByName: vi.fn(actual.getSubjectsByName) }
})
// default: real behavior against the fake client
// per test: vi.mocked(getSubjectsByName).mockRejectedValueOnce(...)
```

---

## ScoreLab Usage

The code is all in `app/lib/atlas/`:
- `client.ts` (interface)
- `http-client.ts`
- `fake-client.ts` and `fixtures/`
- `cached-client.ts`
- `public-question.ts` (answer-key allowlist)
- `index.ts` (the `createAtlas` factory and the `getAtlas()` singleton)

Tests: `app/__tests__/atlas-*.test.ts` and `student-setup.test.ts`.
