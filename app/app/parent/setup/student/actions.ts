"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/dal";
import { db } from "@/lib/db";
import { validateStudentForm } from "@/lib/student";
import type { StudentFormError } from "@/lib/student";

export type StudentSetupState =
  | { status: "idle" }
  | { status: "error"; errors: StudentFormError };

export async function createStudentProfile(
  _prev: StudentSetupState,
  formData: FormData,
): Promise<StudentSetupState> {
  const session = await getSession();
  if (!session?.user?.googleId) {
    return { status: "error", errors: { firstName: "Session expired. Please sign in again." } };
  }

  const user = await db.user.findUnique({
    where: { googleId: session.user.googleId },
  });
  if (!user) {
    return { status: "error", errors: { firstName: "Account not found." } };
  }

  const result = validateStudentForm(
    formData.get("firstName") as string ?? "",
    formData.get("dob") as string ?? "",
    formData.get("gradeLevel") as string ?? "",
    formData.getAll("tests") as string[],
  );

  if ("errors" in result) {
    return { status: "error", errors: result.errors };
  }

  const { firstName, dob, gradeLevel, tests } = result.data;

  const tests_records = await db.test.findMany({
    where: { name: { in: tests } },
  });

  const student = await db.studentProfile.create({
    data: {
      parentUserId: user.id,
      firstName,
      dateOfBirth: dob,
      gradeLevel,
      testEnrollments: {
        create: tests_records.map((t) => ({ testId: t.id })),
      },
    },
  });

  void student;

  redirect("/parent/dashboard");
}
