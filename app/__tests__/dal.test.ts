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
  },
}));

import { getServerSession } from "next-auth/next";
import { requireAuthenticatedUser } from "@/lib/dal";

const mockGetServerSession = vi.mocked(getServerSession);
// db is fully mocked by vi.mock above, so findUnique is a vi.fn()
const mockDb = await import("@/lib/db");
const mockFindUnique = mockDb.db.user.findUnique as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
});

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
    mockFindUnique.mockResolvedValue(null);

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
    mockFindUnique.mockResolvedValue(dbUser as never);

    const result = await requireAuthenticatedUser();
    expect(result).toEqual(dbUser);
  });
});
