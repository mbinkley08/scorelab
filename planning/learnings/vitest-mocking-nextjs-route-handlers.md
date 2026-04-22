---
issue: #14, #15
topic: Vitest — mocking Prisma and Stripe in Next.js route handler tests
---

## ELI5

To test a Next.js API route, you mock out everything it calls (the database, Stripe), then import the route, send it a fake request, and check what it did with the mocks.

## The Pattern

### 1. Mock at the top with vi.mock()

`vi.mock()` must be called before any imports that use those modules. Vitest hoists `vi.mock()` calls to the top of the file automatically.

```text
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    subscription: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    webhooks: { constructEvent: vi.fn() },
    subscriptions: { retrieve: vi.fn() },
  },
}));
```

`server-only` is a Next.js package that throws if imported outside a server context. Mocking it as an empty object suppresses the error so tests can import server-side modules.

### 2. Get typed references to the mocks

```text
const mockDb = await import("@/lib/db");
const mockStripe = await import("@/lib/stripe");

const sub = mockDb.db.subscription;
const findFirst = sub.findFirst as ReturnType<typeof vi.fn>;
const upsert = sub.upsert as ReturnType<typeof vi.fn>;

const stripeRetrieve = mockStripe.stripe.subscriptions.retrieve as ReturnType<typeof vi.fn>;
```

### 3. Reset mocks between tests

```text
beforeEach(() => vi.clearAllMocks());
```

Without this, mock call history accumulates across tests and assertions like `toHaveBeenCalledOnce()` will fail on the second test.

### 4. Import the route handler inside each test (dynamic import)

Next.js route handlers use server-only imports. Importing the route at the top level (before mocks are set up) can cause issues. Dynamic import inside the test body ensures mocks are in place first:

```text
const { POST } = await import("@/app/api/stripe/webhook/route");
```

### 5. Build a fake Request and call the handler

```text
const req = new Request("http://localhost/api/stripe/webhook", {
  method: "POST",
  body: rawBody,
  headers: { "stripe-signature": "sig_test" },
});

const res = await POST(req as never);
expect(res.status).toBe(200);
```

`as never` suppresses the `NextRequest` vs. `Request` type mismatch — the handler works with either in tests.

### 6. Assert on mock calls

```text
expect(upsert).toHaveBeenCalledOnce();
expect(upsert.mock.calls[0][0].create).toMatchObject({
  userId: "user_1",
  tier: "CORE",
  status: "ACTIVE",
});
```

`toMatchObject` is better than `toEqual` here — it checks that the expected keys match without requiring every key to be specified.

## Common Gotchas

- **`vi.mock()` is hoisted** — even if you write it after imports, Vitest moves it above them. This means the mock factories can't reference variables defined above them. Use `vi.fn()` inside the factory, not a pre-defined mock object.
- **`vi.clearAllMocks()` vs `vi.resetAllMocks()`** — `clearAllMocks` resets call history and return values set with `.mockResolvedValue()`. `resetAllMocks` also removes the mock implementation entirely. Use `clearAllMocks` to reset between tests.
- **Mock the exact import path** — `vi.mock("@/lib/db")` must match the path used in the module under test. If the route imports from `"../../lib/db"`, the mock `"@/lib/db"` won't intercept it.
- **Stripe `constructEvent` mock** — this must be set up per-test because it controls which event type the handler sees:

```text
vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
  type: "customer.subscription.updated",
  data: { object: stripeEvent },
} as never);
```

- **Field placement matters** — if the handler reads `items.data[0].current_period_end` but the mock puts `current_period_end` at the top level of the event object, the test will silently pass or fail incorrectly. Always match the exact shape the handler expects.

## ScoreLab Usage

- `app/__tests__/webhook.test.ts` — 8 tests covering the full Stripe webhook lifecycle using this pattern
- `app/__tests__/subscription.test.ts` — unit tests for pure subscription utility functions (no mocking needed)
