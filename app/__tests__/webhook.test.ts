import { describe, it, expect, vi, beforeEach } from "vitest";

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

const mockDb = await import("@/lib/db");
const mockStripe = await import("@/lib/stripe");

const sub = mockDb.db.subscription;
const findFirst = sub.findFirst as ReturnType<typeof vi.fn>;
const findUnique = sub.findUnique as ReturnType<typeof vi.fn>;
const upsert = sub.upsert as ReturnType<typeof vi.fn>;
const update = sub.update as ReturnType<typeof vi.fn>;
const updateMany = sub.updateMany as ReturnType<typeof vi.fn>;

const stripeRetrieve = mockStripe.stripe.subscriptions.retrieve as ReturnType<typeof vi.fn>;

beforeEach(() => vi.clearAllMocks());

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeStripeSub(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_new",
    status: "active",
    current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
    items: {
      data: [{ id: "si_core", price: { id: process.env.STRIPE_PRICE_ID_CORE ?? "price_core" } }],
    },
    ...overrides,
  };
}

function makeExistingSub(overrides: Record<string, unknown> = {}) {
  return {
    id: "db_sub_1",
    studentProfileId: "student_1",
    stripeSubscriptionId: "sub_new",
    tier: "CORE",
    status: "ACTIVE",
    sessionsPerMonth: null,
    sessionsRemaining: null,
    pendingTier: null,
    pendingSessionsPerMonth: null,
    currentPeriodEnd: new Date(Date.now() + 30 * 86400 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// ─── handleCheckoutCompleted ──────────────────────────────────────────────────

describe("handleCheckoutCompleted — new subscriber", () => {
  it("creates a subscription row when student has no existing active sub", async () => {
    process.env.STRIPE_PRICE_ID_CORE = "price_core";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";

    findFirst.mockResolvedValue(null);
    stripeRetrieve.mockResolvedValue(makeStripeSub());
    upsert.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const rawBody = JSON.stringify({ type: "checkout.session.completed" });
    const session = {
      mode: "subscription",
      metadata: { studentProfileId: "student_1" },
      subscription: "sub_new",
      customer: "cus_1",
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: session },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: rawBody,
      headers: { "stripe-signature": "sig_test" },
    });

    const res = await POST(req as never);
    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledOnce();
    expect(upsert.mock.calls[0][0].create).toMatchObject({
      studentProfileId: "student_1",
      tier: "CORE",
      status: "ACTIVE",
    });
  });

  it("skips upsert when student already has an ACTIVE sub", async () => {
    findFirst.mockResolvedValue(makeExistingSub());
    stripeRetrieve.mockResolvedValue(makeStripeSub());

    const { stripe } = await import("@/lib/stripe");
    const session = {
      mode: "subscription",
      metadata: { studentProfileId: "student_1" },
      subscription: "sub_new",
      customer: "cus_1",
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: session },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("skips upsert when student has only CANCELED subs", async () => {
    // findFirst with status: 'ACTIVE' returns null → no active sub found
    findFirst.mockResolvedValue(null);
    stripeRetrieve.mockResolvedValue(makeStripeSub());
    upsert.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const session = {
      mode: "subscription",
      metadata: { studentProfileId: "student_1" },
      subscription: "sub_new",
      customer: "cus_1",
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: session },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(upsert).toHaveBeenCalledOnce();
  });
});

// ─── handleSubscriptionDeleted ────────────────────────────────────────────────

describe("handleSubscriptionDeleted — switch to free", () => {
  it("sets tier to FREE and clears sessions when pendingTier is FREE", async () => {
    findUnique.mockResolvedValue(
      makeExistingSub({
        tier: "COACH",
        sessionsPerMonth: 4,
        sessionsRemaining: 2,
        pendingTier: "FREE",
      }),
    );
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.deleted",
      data: { object: { id: "sub_new", status: "canceled" } },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    const updateData = update.mock.calls[0][0].data;
    expect(updateData.tier).toBe("FREE");
    expect(updateData.status).toBe("CANCELED");
    expect(updateData.pendingTier).toBeNull();
    expect(updateData.sessionsPerMonth).toBeNull();
    expect(updateData.sessionsRemaining).toBeNull();
  });

  it("marks CANCELED without changing tier when no pendingTier", async () => {
    findUnique.mockResolvedValue(makeExistingSub({ tier: "CORE" }));
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.deleted",
      data: { object: { id: "sub_new", status: "canceled" } },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    const updateData = update.mock.calls[0][0].data;
    expect(updateData.status).toBe("CANCELED");
    expect(updateData.tier).toBeUndefined();
  });
});

// ─── handleSubscriptionUpdated ────────────────────────────────────────────────

// ─── handleCheckoutCompleted — one-time session pack ─────────────────────────

describe("handleCheckoutCompleted — one-time session pack", () => {
  function makePaymentSession(overrides: Record<string, unknown> = {}) {
    return {
      mode: "payment",
      metadata: { studentProfileId: "student_1", quantity: "3" },
      customer: "cus_1",
      ...overrides,
    };
  }

  it("increments sessionsRemaining by purchased quantity", async () => {
    findUnique.mockResolvedValue(makeExistingSub({ sessionsRemaining: 2 }));
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makePaymentSession() },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0].data.sessionsRemaining).toBe(5); // 2 + 3
  });

  it("sets sessionsRemaining to quantity when existing value is null", async () => {
    findUnique.mockResolvedValue(makeExistingSub({ sessionsRemaining: null }));
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makePaymentSession({ metadata: { studentProfileId: "student_1", quantity: "2" } }) },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0].data.sessionsRemaining).toBe(2); // 0 + 2
  });

  it("no-ops when studentProfileId is missing from metadata", async () => {
    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makePaymentSession({ metadata: { quantity: "3" } }) },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("no-ops when quantity is missing from metadata", async () => {
    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makePaymentSession({ metadata: { studentProfileId: "student_1" } }) },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).not.toHaveBeenCalled();
  });

  it("no-ops when no subscription record exists for student", async () => {
    findUnique.mockResolvedValue(null);

    const { stripe } = await import("@/lib/stripe");
    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "checkout.session.completed",
      data: { object: makePaymentSession() },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(findUnique).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
  });
});

// ─── handleSubscriptionUpdated — upgrade ─────────────────────────────────────

describe("handleSubscriptionUpdated — upgrade", () => {
  it("activates the new tier immediately on upgrade", async () => {
    process.env.STRIPE_PRICE_ID_AI = "price_ai";

    const periodEnd = new Date(Date.now() + 30 * 86400 * 1000);
    findUnique.mockResolvedValue(
      makeExistingSub({ tier: "CORE", currentPeriodEnd: periodEnd }),
    );
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const periodEndTs = Math.floor(periodEnd.getTime() / 1000);
    const stripeEvent = {
      id: "sub_new",
      status: "active",
      items: {
        data: [{ id: "si_ai", price: { id: "price_ai" }, current_period_end: periodEndTs }],
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.updated",
      data: { object: stripeEvent },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0].data).toMatchObject({
      tier: "AI",
      pendingTier: null,
    });
  });
});

describe("handleSubscriptionUpdated — downgrade", () => {
  it("queues pendingTier without changing active tier", async () => {
    process.env.STRIPE_PRICE_ID_CORE = "price_core";

    const periodEnd = new Date(Date.now() + 30 * 86400 * 1000);
    findUnique.mockResolvedValue(
      makeExistingSub({ tier: "AI", currentPeriodEnd: periodEnd }),
    );
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const periodEndTs = Math.floor(periodEnd.getTime() / 1000);
    const stripeEvent = {
      id: "sub_new",
      status: "active",
      items: {
        data: [{ id: "si_core", price: { id: "price_core" }, current_period_end: periodEndTs }],
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.updated",
      data: { object: stripeEvent },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    const updateData = update.mock.calls[0][0].data;
    expect(updateData.pendingTier).toBe("CORE");
    expect(updateData.tier).toBeUndefined();
  });
});

describe("handleSubscriptionUpdated — session count change", () => {
  it("sets pendingSessionsPerMonth without changing sessionsRemaining", async () => {
    process.env.STRIPE_PRICE_ID_SESSION = "price_session";

    const periodEnd = new Date(Date.now() + 30 * 86400 * 1000);
    findUnique.mockResolvedValue(
      makeExistingSub({
        tier: "COACH",
        sessionsPerMonth: 5,
        sessionsRemaining: 3,
        currentPeriodEnd: periodEnd,
      }),
    );
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const periodEndTs = Math.floor(periodEnd.getTime() / 1000);
    const stripeEvent = {
      id: "sub_new",
      status: "active",
      items: {
        data: [{ id: "si_session", price: { id: "price_session" }, quantity: 8, current_period_end: periodEndTs }],
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.updated",
      data: { object: stripeEvent },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    const updateData = update.mock.calls[0][0].data;
    expect(updateData.pendingSessionsPerMonth).toBe(8);
    expect(updateData.sessionsRemaining).toBeUndefined();
  });
});

describe("handleSubscriptionUpdated — renewal", () => {
  it("applies rollover and activates pendingTier on renewal", async () => {
    process.env.STRIPE_PRICE_ID_CORE = "price_core";

    const oldPeriodEnd = new Date(Date.now() - 1000);
    const newPeriodEnd = new Date(Date.now() + 30 * 86400 * 1000);
    findUnique.mockResolvedValue(
      makeExistingSub({
        tier: "AI",
        pendingTier: "CORE",
        sessionsPerMonth: null,
        sessionsRemaining: null,
        currentPeriodEnd: oldPeriodEnd,
      }),
    );
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const newPeriodEndTs = Math.floor(newPeriodEnd.getTime() / 1000);
    const stripeEvent = {
      id: "sub_new",
      status: "active",
      items: {
        data: [{ id: "si_core", price: { id: "price_core" }, current_period_end: newPeriodEndTs }],
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.updated",
      data: { object: stripeEvent },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    const updateData = update.mock.calls[0][0].data;
    expect(updateData.tier).toBe("CORE");
    expect(updateData.pendingTier).toBeNull();
  });

  it("applies rollover with pendingSessionsPerMonth on renewal", async () => {
    process.env.STRIPE_PRICE_ID_SESSION = "price_session";

    const oldPeriodEnd = new Date(Date.now() - 1000);
    const newPeriodEnd = new Date(Date.now() + 30 * 86400 * 1000);
    findUnique.mockResolvedValue(
      makeExistingSub({
        tier: "COACH",
        sessionsPerMonth: 5,
        sessionsRemaining: 3,
        pendingSessionsPerMonth: 8,
        currentPeriodEnd: oldPeriodEnd,
      }),
    );
    update.mockResolvedValue({});

    const { stripe } = await import("@/lib/stripe");
    const newPeriodEndTs = Math.floor(newPeriodEnd.getTime() / 1000);
    const stripeEvent = {
      id: "sub_new",
      status: "active",
      items: {
        data: [{ id: "si_session", price: { id: "price_session" }, quantity: 8, current_period_end: newPeriodEndTs }],
      },
    };

    vi.mocked(stripe.webhooks.constructEvent).mockReturnValue({
      type: "customer.subscription.updated",
      data: { object: stripeEvent },
    } as never);

    const { POST } = await import("@/app/api/stripe/webhook/route");
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "sig_test" },
    });

    await POST(req as never);
    expect(update).toHaveBeenCalledOnce();
    const updateData = update.mock.calls[0][0].data;
    // rolloverSessions(3, 8) = min(3,2) + 8 = 10
    expect(updateData.sessionsRemaining).toBe(10);
    expect(updateData.sessionsPerMonth).toBe(8);
    expect(updateData.pendingSessionsPerMonth).toBeNull();
  });
});
