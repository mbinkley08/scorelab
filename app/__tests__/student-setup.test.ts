import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    studentProfile: { create: vi.fn() },
    subscription: { create: vi.fn(), findFirst: vi.fn() },
  },
}));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    checkout: {
      sessions: { create: vi.fn() },
    },
  },
}));
// Real lookup against the fixture-backed FakeAtlasClient (no ATLAS_* env in
// tests), wrapped in vi.fn so individual tests can simulate an Atlas outage.
vi.mock("@/lib/atlas", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/atlas")>();
  return { ...actual, getSubjectsByName: vi.fn(actual.getSubjectsByName) };
});
vi.mock("@/lib/dal", () => ({
  requireParentUser: vi.fn(),
}));

const mockDb = await import("@/lib/db");
const mockStripe = await import("@/lib/stripe");
const mockNav = await import("next/navigation");
const mockDal = await import("@/lib/dal");
const mockAtlas = await import("@/lib/atlas");

const studentCreate = mockDb.db.studentProfile.create as ReturnType<typeof vi.fn>;
const getSubjectsByName = mockAtlas.getSubjectsByName as unknown as ReturnType<typeof vi.fn>;
const subscriptionCreate = mockDb.db.subscription.create as ReturnType<typeof vi.fn>;
const subscriptionFindFirst = mockDb.db.subscription.findFirst as ReturnType<typeof vi.fn>;
const checkoutCreate = mockStripe.stripe.checkout.sessions.create as ReturnType<typeof vi.fn>;
const redirect = mockNav.redirect as unknown as ReturnType<typeof vi.fn>;
const requireParentUser = mockDal.requireParentUser as ReturnType<typeof vi.fn>;

const mockParent = { id: "parent_1", email: "parent@example.com" };
const mockStudent = { id: "student_1", firstName: "Emma" };
const idleState = { status: "idle" as const };

function makeFormData(
  overrides: Partial<Record<string, string | string[]>> = {},
): FormData {
  const base: Record<string, string | string[]> = {
    firstName: "Emma",
    dob: "2010-06-15",
    gradeLevel: "",
    tests: ["ACT"],
    gmail: "emma@gmail.com",
    tier: "FREE",
    ...overrides,
  };
  const fd = new FormData();
  for (const [key, val] of Object.entries(base)) {
    if (Array.isArray(val)) {
      for (const v of val) fd.append(key, v);
    } else {
      fd.append(key, val);
    }
  }
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  requireParentUser.mockResolvedValue(mockParent);
  studentCreate.mockResolvedValue(mockStudent);
  subscriptionCreate.mockResolvedValue({});
  subscriptionFindFirst.mockResolvedValue(null);
  checkoutCreate.mockResolvedValue({ url: "https://checkout.stripe.com/test" });

  process.env.STRIPE_PRICE_ID_CORE = "price_core";
  process.env.STRIPE_PRICE_ID_AI = "price_ai";
  process.env.STRIPE_PRICE_ID_SESSION = "price_session";
  process.env.STRIPE_PRICE_ID_PREMIUM_AI = "price_premium_ai";
  process.env.NEXTAUTH_URL = "http://localhost:3000";
});

const { createStudentProfile } = await import(
  "@/app/parent/setup/student/actions"
);

// ─── Validation ───────────────────────────────────────────────────────────────

describe("createStudentProfile — validation", () => {
  it("returns gmail error when gmail is empty", async () => {
    const result = await createStudentProfile(idleState, makeFormData({ gmail: "" }));
    expect(result).toMatchObject({ status: "error", errors: { gmail: "Gmail address is required." } });
    expect(studentCreate).not.toHaveBeenCalled();
  });

  it("returns gmail error when gmail is invalid format", async () => {
    const result = await createStudentProfile(idleState, makeFormData({ gmail: "notanemail" }));
    expect(result).toMatchObject({ status: "error", errors: { gmail: "Please enter a valid email address." } });
    expect(studentCreate).not.toHaveBeenCalled();
  });

  it("returns tier error when no tier is selected", async () => {
    const result = await createStudentProfile(idleState, makeFormData({ tier: "" }));
    expect(result).toMatchObject({ status: "error", errors: { tier: "Please select a plan." } });
    expect(studentCreate).not.toHaveBeenCalled();
  });

  it("returns firstName error when firstName is empty", async () => {
    const result = await createStudentProfile(idleState, makeFormData({ firstName: "" }));
    expect(result).toMatchObject({ status: "error", errors: { firstName: expect.any(String) } });
    expect(studentCreate).not.toHaveBeenCalled();
  });

  it("returns tests error when no test is selected", async () => {
    const result = await createStudentProfile(idleState, makeFormData({ tests: [] }));
    expect(result).toMatchObject({ status: "error", errors: { tests: expect.any(String) } });
    expect(studentCreate).not.toHaveBeenCalled();
  });

  it("returns all validation errors together in one pass", async () => {
    const result = await createStudentProfile(
      idleState,
      makeFormData({ gmail: "", tier: "", firstName: "" }),
    );
    expect(result).toMatchObject({ status: "error" });
    if (result.status === "error") {
      expect(result.errors.gmail).toBeDefined();
      expect(result.errors.tier).toBeDefined();
      expect(result.errors.firstName).toBeDefined();
    }
    expect(studentCreate).not.toHaveBeenCalled();
  });
});

// ─── FREE tier path ───────────────────────────────────────────────────────────

describe("createStudentProfile — FREE tier", () => {
  it("creates StudentProfile with gmail field", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "FREE" }));
    expect(studentCreate).toHaveBeenCalledOnce();
    expect(studentCreate.mock.calls[0][0].data).toMatchObject({
      parentUserId: "parent_1",
      firstName: "Emma",
      gmail: "emma@gmail.com",
    });
  });

  it("creates a FREE Subscription record immediately", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "FREE" }));
    expect(subscriptionCreate).toHaveBeenCalledOnce();
    expect(subscriptionCreate.mock.calls[0][0].data).toMatchObject({
      studentProfileId: "student_1",
      tier: "FREE",
      status: "ACTIVE",
    });
  });

  it("returns success state with the student firstName", async () => {
    const result = await createStudentProfile(idleState, makeFormData({ tier: "FREE" }));
    expect(result).toEqual({ status: "success", firstName: "Emma" });
  });

  it("does not call Stripe checkout for FREE tier", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "FREE" }));
    expect(checkoutCreate).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});

// ─── Paid tier — line items ─────────────────────────────────────────────────���─

describe("createStudentProfile — CORE", () => {
  it("sends CORE price as a single line item with quantity 1", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "CORE" }));
    expect(checkoutCreate).toHaveBeenCalledOnce();
    expect(checkoutCreate.mock.calls[0][0].line_items).toEqual([
      { price: "price_core", quantity: 1 },
    ]);
  });

  it("redirects to the Stripe checkout URL", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "CORE" }));
    expect(redirect).toHaveBeenCalledWith("https://checkout.stripe.com/test");
  });
});

describe("createStudentProfile — AI", () => {
  it("sends AI price as a single line item with quantity 1", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "AI" }));
    expect(checkoutCreate.mock.calls[0][0].line_items).toEqual([
      { price: "price_ai", quantity: 1 },
    ]);
  });
});

describe("createStudentProfile — COACH", () => {
  it("sends session price with the explicit sessions quantity", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "COACH", sessions: "8" }));
    expect(checkoutCreate.mock.calls[0][0].line_items).toEqual([
      { price: "price_session", quantity: 8 },
    ]);
  });

  it("defaults to 5 sessions when sessions is not provided", async () => {
    const fd = makeFormData({ tier: "COACH" });
    // sessions key not appended — action should fall back to DEFAULT_SESSIONS
    await createStudentProfile(idleState, fd);
    expect(checkoutCreate.mock.calls[0][0].line_items).toEqual([
      { price: "price_session", quantity: 5 },
    ]);
  });
});

describe("createStudentProfile — PREMIUM", () => {
  it("sends premium-AI add-on price plus session price as two line items", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "PREMIUM", sessions: "4" }));
    expect(checkoutCreate.mock.calls[0][0].line_items).toEqual([
      { price: "price_premium_ai", quantity: 1 },
      { price: "price_session", quantity: 4 },
    ]);
  });
});

// ─── Paid tier — Stripe customer ──────────────────────────────────────────────

describe("createStudentProfile — Stripe customer resolution", () => {
  it("uses parent email as customer_email when no existing Stripe customer", async () => {
    subscriptionFindFirst.mockResolvedValue(null);
    await createStudentProfile(idleState, makeFormData({ tier: "CORE" }));
    const params = checkoutCreate.mock.calls[0][0];
    expect(params.customer_email).toBe("parent@example.com");
    expect(params.customer).toBeUndefined();
  });

  it("uses existing Stripe customer ID when parent has a prior subscription", async () => {
    subscriptionFindFirst.mockResolvedValue({ stripeCustomerId: "cus_existing" });
    await createStudentProfile(idleState, makeFormData({ tier: "CORE" }));
    const params = checkoutCreate.mock.calls[0][0];
    expect(params.customer).toBe("cus_existing");
    expect(params.customer_email).toBeUndefined();
  });

  it("passes studentProfileId in Stripe checkout metadata", async () => {
    await createStudentProfile(idleState, makeFormData({ tier: "CORE" }));
    expect(checkoutCreate.mock.calls[0][0].metadata).toEqual({
      studentProfileId: "student_1",
    });
  });
});

describe("createStudentProfile — Atlas test enrollment", () => {
  it("enrolls the student using the Atlas subject ID, not the test name", async () => {
    await createStudentProfile(idleState, makeFormData({ tests: ["ACT"] }));
    expect(studentCreate.mock.calls[0][0].data.testEnrollments).toEqual({
      create: [{ testId: "act" }],
    });
  });

  it("enrolls in every selected test", async () => {
    await createStudentProfile(idleState, makeFormData({ tests: ["ACT", "SAT"] }));
    expect(studentCreate.mock.calls[0][0].data.testEnrollments).toEqual({
      create: [{ testId: "act" }, { testId: "sat" }],
    });
  });

  it("creates nothing when Atlas cannot resolve the tests", async () => {
    getSubjectsByName.mockRejectedValueOnce(new Error("Atlas unreachable"));
    await expect(createStudentProfile(idleState, makeFormData())).rejects.toThrow("Atlas unreachable");
    expect(studentCreate).not.toHaveBeenCalled();
    expect(subscriptionCreate).not.toHaveBeenCalled();
  });
});
