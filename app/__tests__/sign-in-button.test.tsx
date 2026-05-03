import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("next-auth/react", () => ({
  signIn: vi.fn(),
}));

import { SignInButton } from "@/components/landing/SignInButton";
import { signIn } from "next-auth/react";

const mockSignIn = vi.mocked(signIn);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SignInButton", () => {
  it("calls signIn with google provider and callbackUrl on click", () => {
    render(<SignInButton>Get Started</SignInButton>);

    fireEvent.click(screen.getByRole("button", { name: "Get Started" }));

    expect(mockSignIn).toHaveBeenCalledWith("google", { callbackUrl: "/" });
    expect(mockSignIn).toHaveBeenCalledOnce();
  });

  it("applies className to the button element", () => {
    render(<SignInButton className="custom-class">Sign In</SignInButton>);

    expect(screen.getByRole("button", { name: "Sign In" })).toHaveClass("custom-class");
  });

  it("renders children as the button label", () => {
    render(<SignInButton>Start Free</SignInButton>);

    expect(screen.getByRole("button", { name: "Start Free" })).toBeInTheDocument();
  });
});
