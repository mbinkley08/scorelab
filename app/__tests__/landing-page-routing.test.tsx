import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/dal", () => ({
  getSession: vi.fn(),
  getAuthenticatedUser: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));
vi.mock("@/components/landing/LandingPage", () => ({
  LandingPage: () => <div data-testid="landing-page" />,
}));

import { getSession, getAuthenticatedUser } from "@/lib/dal";
import RootPage from "@/app/page";

const mockGetSession = vi.mocked(getSession);
const mockGetAuthenticatedUser = vi.mocked(getAuthenticatedUser);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("RootPage routing", () => {
  it("renders the landing page when there is no session", async () => {
    mockGetSession.mockResolvedValue(null);

    const jsx = await RootPage();
    render(jsx);

    expect(screen.getByTestId("landing-page")).toBeInTheDocument();
  });

  it("renders the landing page when session has no googleId", async () => {
    mockGetSession.mockResolvedValue({ user: {} } as never);

    const jsx = await RootPage();
    render(jsx);

    expect(screen.getByTestId("landing-page")).toBeInTheDocument();
  });

  it("redirects PARENT to /parent/dashboard", async () => {
    mockGetSession.mockResolvedValue({
      user: { googleId: "g-1", role: "PARENT" },
    } as never);

    await expect(RootPage()).rejects.toThrow("REDIRECT:/parent/dashboard");
  });

  it("redirects TUTOR to /parent/dashboard", async () => {
    mockGetSession.mockResolvedValue({
      user: { googleId: "g-1", role: "TUTOR" },
    } as never);

    await expect(RootPage()).rejects.toThrow("REDIRECT:/parent/dashboard");
  });

  it("redirects ADMIN to /parent/dashboard", async () => {
    mockGetSession.mockResolvedValue({
      user: { googleId: "g-1", role: "ADMIN" },
    } as never);

    await expect(RootPage()).rejects.toThrow("REDIRECT:/parent/dashboard");
  });

  it("redirects STUDENT to /student/dashboard", async () => {
    mockGetSession.mockResolvedValue({
      user: { googleId: "g-1", role: "STUDENT" },
    } as never);

    await expect(RootPage()).rejects.toThrow("REDIRECT:/student/dashboard");
  });

  it("redirects UNKNOWN role to /parent/dashboard when DB account exists (stale JWT)", async () => {
    mockGetSession.mockResolvedValue({
      user: { googleId: "g-1", role: "UNKNOWN" },
    } as never);
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-1", role: "PARENT" } as never);

    await expect(RootPage()).rejects.toThrow("REDIRECT:/parent/dashboard");
  });

  it("redirects UNKNOWN role to /no-account when no DB account exists", async () => {
    mockGetSession.mockResolvedValue({
      user: { googleId: "g-1", role: "UNKNOWN" },
    } as never);
    mockGetAuthenticatedUser.mockResolvedValue(null);

    await expect(RootPage()).rejects.toThrow("REDIRECT:/no-account");
  });
});
