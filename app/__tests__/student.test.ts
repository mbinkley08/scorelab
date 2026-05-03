import { describe, it, expect } from "vitest";
import { parseFirstName, validateStudentForm, validateGmail } from "@/lib/student";

describe("validateGmail", () => {
  it("returns normalized email for a valid address", () => {
    expect(validateGmail("Student@gmail.com")).toBe("student@gmail.com");
  });

  it("trims whitespace before validating", () => {
    expect(validateGmail("  user@gmail.com  ")).toBe("user@gmail.com");
  });

  it("accepts non-gmail Google accounts", () => {
    expect(validateGmail("user@school.edu")).toBe("user@school.edu");
  });

  it("returns null for empty string", () => {
    expect(validateGmail("")).toBeNull();
  });

  it("returns null for whitespace-only string", () => {
    expect(validateGmail("   ")).toBeNull();
  });

  it("returns null for address missing @", () => {
    expect(validateGmail("notanemail")).toBeNull();
  });

  it("returns null for address missing domain", () => {
    expect(validateGmail("user@")).toBeNull();
  });

  it("returns null for address missing TLD", () => {
    expect(validateGmail("user@domain")).toBeNull();
  });
});

describe("parseFirstName", () => {
  it("returns the first word when full name is entered", () => {
    expect(parseFirstName("John Smith")).toBe("John");
  });

  it("trims leading and trailing whitespace", () => {
    expect(parseFirstName("  John  ")).toBe("John");
  });

  it("returns the name unchanged when only a first name is given", () => {
    expect(parseFirstName("John")).toBe("John");
  });

  it("handles multiple spaces between words", () => {
    expect(parseFirstName("John   Smith   Jr")).toBe("John");
  });

  it("returns empty string for blank input", () => {
    expect(parseFirstName("   ")).toBe("");
  });
});

describe("validateStudentForm", () => {
  const validDob = "2010-06-15";
  const futureDob = "2099-01-01";

  it("returns data for a valid form submission", () => {
    const result = validateStudentForm("Emma", validDob, "9", ["ACT"]);
    expect(result).toHaveProperty("data");
    if ("data" in result) {
      expect(result.data.firstName).toBe("Emma");
      expect(result.data.gradeLevel).toBe(9);
      expect(result.data.tests).toEqual(["ACT"]);
    }
  });

  it("extracts first name from full name input", () => {
    const result = validateStudentForm("Emma Johnson", validDob, "", ["SAT"]);
    expect(result).toHaveProperty("data");
    if ("data" in result) {
      expect(result.data.firstName).toBe("Emma");
    }
  });

  it("returns error when first name is empty", () => {
    const result = validateStudentForm("", validDob, "", ["ACT"]);
    expect(result).toHaveProperty("errors");
    if ("errors" in result) {
      expect(result.errors.firstName).toBeDefined();
    }
  });

  it("returns error when no test is selected", () => {
    const result = validateStudentForm("Emma", validDob, "", []);
    expect(result).toHaveProperty("errors");
    if ("errors" in result) {
      expect(result.errors.tests).toBeDefined();
    }
  });

  it("returns error when dob is in the future", () => {
    const result = validateStudentForm("Emma", futureDob, "", ["ACT"]);
    expect(result).toHaveProperty("errors");
    if ("errors" in result) {
      expect(result.errors.dob).toBeDefined();
    }
  });

  it("returns error when grade level is out of range", () => {
    const result = validateStudentForm("Emma", validDob, "13", ["ACT"]);
    expect(result).toHaveProperty("errors");
    if ("errors" in result) {
      expect(result.errors.gradeLevel).toBeDefined();
    }
  });

  it("accepts both ACT and SAT", () => {
    const result = validateStudentForm("Emma", validDob, "", ["ACT", "SAT"]);
    expect(result).toHaveProperty("data");
    if ("data" in result) {
      expect(result.data.tests).toEqual(["ACT", "SAT"]);
    }
  });

  it("accepts null grade level when not provided", () => {
    const result = validateStudentForm("Emma", validDob, "", ["ACT"]);
    expect(result).toHaveProperty("data");
    if ("data" in result) {
      expect(result.data.gradeLevel).toBeNull();
    }
  });
});
