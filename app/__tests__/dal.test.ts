import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next-auth/next", () => ({
  getServerSession: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));
vi.mock("@/lib/auth", () => ({
  authOptions: {},
}));
vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: vi.fn(),
    },
    studentProfile: {
      findUnique: vi.fn(),
    },
  },
}));

import { getServerSession } from "next-auth/next";
import {
  requireAuthenticatedUser,
  requireParentUser,
  requireStudentProfile,
} from "@/lib/dal";

const mockGetServerSession = vi.mocked(getServerSession);
const mockDb = await import("@/lib/db");
const mockUserFindUnique = mockDb.db.user.findUnique as ReturnType<typeof vi.fn>;
const mockStudentFindUnique = mockDb.db.studentProfile.findUnique as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── requireAuthenticatedUser ──────────────────────────────���──────────────────

describe("requireAuthenticatedUser", () => {
  it("redirects to /login when there is no session", async () => {
    mockGetServerSession.mockResolvedValue(null);

    await expect(requireAuthenticatedUser()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when session has no googleId", async () => {
    mockGetServerSession.mockResolvedValue({ user: {} } as never);

    await expect(requireAuthenticatedUser()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /onboarding when session is valid but no DB user exists", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", email: "a@b.com", name: "Test" },
    } as never);
    mockUserFindUnique.mockResolvedValue(null);

    await expect(requireAuthenticatedUser()).rejects.toThrow(
      "REDIRECT:/onboarding",
    );
  });

  it("returns the DB user when session is valid and user exists", async () => {
    const dbUser = {
      id: "user-1",
      googleId: "google-123",
      email: "a@b.com",
      name: "Test",
      role: "PARENT",
    };
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", email: "a@b.com", name: "Test" },
    } as never);
    mockUserFindUnique.mockResolvedValue(dbUser as never);

    const result = await requireAuthenticatedUser();
    expect(result).toEqual(dbUser);
  });
});

// ─── requireParentUser ────────────────────────────────────────────────────────

describe("requireParentUser", () => {
  it("redirects to /login when there is no session", async () => {
    mockGetServerSession.mockResolvedValue(null);

    await expect(requireParentUser()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when session has no googleId", async () => {
    mockGetServerSession.mockResolvedValue({ user: {} } as never);

    await expect(requireParentUser()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /student/dashboard when role is STUDENT", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "STUDENT" },
    } as never);

    await expect(requireParentUser()).rejects.toThrow(
      "REDIRECT:/student/dashboard",
    );
  });

  it("redirects to /onboarding when role is UNKNOWN and user is not in DB", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "UNKNOWN" },
    } as never);
    mockUserFindUnique.mockResolvedValue(null);

    await expect(requireParentUser()).rejects.toThrow("REDIRECT:/onboarding");
  });

  it("returns user when role is PARENT and user exists in DB", async () => {
    const dbUser = { id: "user-1", googleId: "google-123", role: "PARENT" };
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "PARENT" },
    } as never);
    mockUserFindUnique.mockResolvedValue(dbUser as never);

    const result = await requireParentUser();
    expect(result).toEqual(dbUser);
  });

  it("returns user when role is UNKNOWN but user exists in DB (stale JWT after onboarding)", async () => {
    const dbUser = { id: "user-1", googleId: "google-123", role: "PARENT" };
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "UNKNOWN" },
    } as never);
    mockUserFindUnique.mockResolvedValue(dbUser as never);

    const result = await requireParentUser();
    expect(result).toEqual(dbUser);
  });
});

// ─── requireStudentProfile ────────────────────────────────────────────────────

describe("requireStudentProfile", () => {
  it("redirects to /login when there is no session", async () => {
    mockGetServerSession.mockResolvedValue(null);

    await expect(requireStudentProfile()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when session has no googleId", async () => {
    mockGetServerSession.mockResolvedValue({ user: {} } as never);

    await expect(requireStudentProfile()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when role is PARENT", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "PARENT" },
    } as never);

    await expect(requireStudentProfile()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when role is UNKNOWN", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "UNKNOWN" },
    } as never);

    await expect(requireStudentProfile()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when role is STUDENT but no studentProfileId in session", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "STUDENT" },
    } as never);

    await expect(requireStudentProfile()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when role is STUDENT but profile is not found in DB", async () => {
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "STUDENT", studentProfileId: "profile-1" },
    } as never);
    mockStudentFindUnique.mockResolvedValue(null);

    await expect(requireStudentProfile()).rejects.toThrow("REDIRECT:/login");
  });

  it("returns the student profile when role is STUDENT and profile exists", async () => {
    const profile = {
      id: "profile-1",
      parentUserId: "user-1",
      firstName: "Alex",
      subscription: { tier: "CORE" },
    };
    mockGetServerSession.mockResolvedValue({
      user: { googleId: "google-123", role: "STUDENT", studentProfileId: "profile-1" },
    } as never);
    mockStudentFindUnique.mockResolvedValue(profile as never);

    const result = await requireStudentProfile();
    expect(result).toEqual(profile);
  });
});
