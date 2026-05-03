export function parseFirstName(raw: string): string {
  return raw.trim().split(/\s+/)[0] ?? "";
}

export type StudentFormError = {
  firstName?: string;
  dob?: string;
  gradeLevel?: string;
  tests?: string;
  gmail?: string;
  tier?: string;
};

// Returns the normalized (trimmed, lowercased) email or null if the format is invalid.
export function validateGmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (!email) return null;
  return /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(email) ? email : null;
}

export type ValidatedStudentForm = {
  firstName: string;
  dob: Date;
  gradeLevel: number | null;
  tests: Array<"ACT" | "SAT">;
};

export function validateStudentForm(
  rawFirstName: string,
  rawDob: string,
  rawGradeLevel: string,
  rawTests: string[],
): { errors: StudentFormError } | { data: ValidatedStudentForm } {
  const errors: StudentFormError = {};

  const firstName = parseFirstName(rawFirstName);
  if (!firstName) {
    errors.firstName = "First name is required.";
  }

  if (!rawDob) {
    errors.dob = "Date of birth is required.";
  }
  const dob = new Date(rawDob);
  if (!errors.dob && isNaN(dob.getTime())) {
    errors.dob = "Please enter a valid date.";
  }
  if (!errors.dob && dob > new Date()) {
    errors.dob = "Date of birth cannot be in the future.";
  }

  let gradeLevel: number | null = null;
  if (rawGradeLevel) {
    const parsed = parseInt(rawGradeLevel, 10);
    if (isNaN(parsed) || parsed < 1 || parsed > 12) {
      errors.gradeLevel = "Grade level must be between 1 and 12.";
    } else {
      gradeLevel = parsed;
    }
  }

  const validTests = rawTests.filter(
    (t): t is "ACT" | "SAT" => t === "ACT" || t === "SAT",
  );
  if (validTests.length === 0) {
    errors.tests = "Please select at least one test.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return { data: { firstName, dob, gradeLevel, tests: validTests } };
}
