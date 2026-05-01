import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next-auth/providers/google", () => ({
  default: vi.fn(() => ({ id: "google", type: "oauth" })),
}));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn() },
    studentProfile: { findUnique: vi.fn() },
  },
}));

import { authOptions } from "@/lib/auth";

const mockDb = await import("@/lib/db");
const mockUserFindUnique = mockDb.db.user.findUnique as ReturnType<typeof vi.fn>;
const mockStudentFindUnique = mockDb.db.studentProfile.findUnique as ReturnType<typeof vi.fn>;

const jwtCallback = authOptions.callbacks!.jwt! as unknown as (params: {
  token: Record<string, unknown>;
  account: { providerAccountId: string } | null;
}) => Promise<Record<string, unknown>>;

const sessionCallback = authOptions.callbacks!.session! as unknown as (params: {
  session: { user: Record<string, unknown> };
  token: Record<string, unknown>;
}) => Promise<{ user: Record<string, unknown> }>;

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── jwt callback ─────────────────────��────────────────���──────────────────────

describe("authOptions jwt callback", () => {
  it("returns token unchanged when account is null (non-sign-in request)", async () => {
    const token = { googleId: "existing-id", role: "PARENT", userId: "user-1" };

    const result = await jwtCallback({ token, account: null });

    expect(result).toEqual(token);
    expect(mockUserFindUnique).not.toHaveBeenCalled();
    expect(mockStudentFindUnique).not.toHaveBeenCalled();
  });

  it("sets PARENT role and userId when googleId matches a user", async () => {
    const dbUser = { id: "user-1", role: "PARENT" };
    mockUserFindUnique.mockResolvedValue(dbUser);

    const result = await jwtCallback({
      token: {},
      account: { providerAccountId: "google-abc" },
    });

    expect(result.googleId).toBe("google-abc");
    expect(result.role).toBe("PARENT");
    expect(result.userId).toBe("user-1");
    expect(result.studentProfileId).toBeUndefined();
  });

  it("sets TUTOR role when googleId matches a tutor user", async () => {
    const dbUser = { id: "user-2", role: "TUTOR" };
    mockUserFindUnique.mockResolvedValue(dbUser);

    const result = await jwtCallback({
      token: {},
      account: { providerAccountId: "google-tutor" },
    });

    expect(result.role).toBe("TUTOR");
    expect(result.userId).toBe("user-2");
  });

  it("sets STUDENT role with profile fields when googleId matches a student profile", async () => {
    const dbStudent = {
      id: "profile-1",
      parentUserId: "parent-1",
      subscription: { tier: "CORE" },
    };
    mockUserFindUnique.mockResolvedValue(null);
    mockStudentFindUnique.mockResolvedValue(dbStudent);

    const result = await jwtCallback({
      token: {},
      account: { providerAccountId: "google-student" },
    });

    expect(result.role).toBe("STUDENT");
    expect(result.studentProfileId).toBe("profile-1");
    expect(result.parentUserId).toBe("parent-1");
    expect(result.subscriptionTier).toBe("CORE");
    expect(result.userId).toBeUndefined();
  });

  it("defaults subscriptionTier to FREE when student has no subscription", async () => {
    const dbStudent = { id: "profile-2", parentUserId: "parent-1", subscription: null };
    mockUserFindUnique.mockResolvedValue(null);
    mockStudentFindUnique.mockResolvedValue(dbStudent);

    const result = await jwtCallback({
      token: {},
      account: { providerAccountId: "google-student-free" },
    });

    expect(result.role).toBe("STUDENT");
    expect(result.subscriptionTier).toBe("FREE");
  });

  it("sets UNKNOWN role when googleId is not found in users or studentProfiles", async () => {
    mockUserFindUnique.mockResolvedValue(null);
    mockStudentFindUnique.mockResolvedValue(null);

    const result = await jwtCallback({
      token: {},
      account: { providerAccountId: "google-unknown" },
    });

    expect(result.role).toBe("UNKNOWN");
    expect(result.userId).toBeUndefined();
    expect(result.studentProfileId).toBeUndefined();
  });

  it("only checks studentProfiles when user lookup returns null", async () => {
    mockUserFindUnique.mockResolvedValue(null);
    mockStudentFindUnique.mockResolvedValue(null);

    await jwtCallback({ token: {}, account: { providerAccountId: "google-xyz" } });

    expect(mockUserFindUnique).toHaveBeenCalledOnce();
    expect(mockStudentFindUnique).toHaveBeenCalledOnce();
  });

  it("does not check studentProfiles when user is found", async () => {
    mockUserFindUnique.mockResolvedValue({ id: "user-1", role: "PARENT" });

    await jwtCallback({ token: {}, account: { providerAccountId: "google-parent" } });

    expect(mockUserFindUnique).toHaveBeenCalledOnce();
    expect(mockStudentFindUnique).not.toHaveBeenCalled();
  });
});

// ─── session callback ─────────────────────────────────────────────────────────

describe("authOptions session callback", () => {
  it("copies all token fields onto session.user", async () => {
    const token = {
      googleId: "google-abc",
      role: "PARENT",
      userId: "user-1",
      studentProfileId: undefined,
      parentUserId: undefined,
      subscriptionTier: undefined,
    };
    const session = { user: { name: "Test", email: "t@t.com" } };

    const result = await sessionCallback({ session, token });

    expect(result.user.googleId).toBe("google-abc");
    expect(result.user.role).toBe("PARENT");
    expect(result.user.userId).toBe("user-1");
  });

  it("copies student-specific fields for STUDENT sessions", async () => {
    const token = {
      googleId: "google-student",
      role: "STUDENT",
      userId: undefined,
      studentProfileId: "profile-1",
      parentUserId: "parent-1",
      subscriptionTier: "AI",
    };
    const session = { user: {} };

    const result = await sessionCallback({ session, token });

    expect(result.user.role).toBe("STUDENT");
    expect(result.user.studentProfileId).toBe("profile-1");
    expect(result.user.parentUserId).toBe("parent-1");
    expect(result.user.subscriptionTier).toBe("AI");
    expect(result.user.userId).toBeUndefined();
  });
});
