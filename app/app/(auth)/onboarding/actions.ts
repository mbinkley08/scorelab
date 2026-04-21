"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/dal";
import { db } from "@/lib/db";
import { isAtLeast18 } from "@/lib/age";

export type OnboardingState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "coppa" };

export async function submitDob(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const session = await getSession();
  if (!session?.user?.googleId) {
    return { status: "error", message: "Session expired. Please sign in again." };
  }

  const dobValue = formData.get("dob");
  if (!dobValue || typeof dobValue !== "string") {
    return { status: "error", message: "Please enter your date of birth." };
  }

  const dob = new Date(dobValue);
  if (isNaN(dob.getTime())) {
    return { status: "error", message: "Please enter a valid date." };
  }

  if (!isAtLeast18(dob)) {
    return { status: "coppa" };
  }

  const existing = await db.user.findUnique({
    where: { googleId: session.user.googleId },
  });

  if (!existing) {
    await db.user.create({
      data: {
        email: session.user.email!,
        googleId: session.user.googleId,
        name: session.user.name!,
        subscriptions: {
          create: {
            tier: "FREE",
            status: "ACTIVE",
          },
        },
      },
    });
  }

  redirect("/dashboard");
}
