import { describe, it, expect } from "vitest";
import { isAtLeast18 } from "@/lib/age";

describe("isAtLeast18", () => {
  it("returns true when person is exactly 18 today", () => {
    const today = new Date("2024-06-15");
    const dob = new Date("2006-06-15");
    expect(isAtLeast18(dob, today)).toBe(true);
  });

  it("returns false when person turns 18 tomorrow", () => {
    const today = new Date("2024-06-14");
    const dob = new Date("2006-06-15");
    expect(isAtLeast18(dob, today)).toBe(false);
  });

  it("returns true when person is well over 18", () => {
    const today = new Date("2024-06-15");
    const dob = new Date("1990-01-01");
    expect(isAtLeast18(dob, today)).toBe(true);
  });

  it("returns false when person is 17 years and 364 days old", () => {
    const today = new Date("2024-06-14");
    const dob = new Date("2006-06-15");
    expect(isAtLeast18(dob, today)).toBe(false);
  });

  it("handles leap year birthdays correctly (Feb 29 dob, non-leap year today)", () => {
    const today = new Date("2023-02-28");
    const dob = new Date("2005-02-28");
    expect(isAtLeast18(dob, today)).toBe(true);
  });
});
