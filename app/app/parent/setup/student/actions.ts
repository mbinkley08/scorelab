"use server";

import { redirect } from "next/navigation";
import { requireParentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getSubjectsByName } from "@/lib/atlas";
import { stripe } from "@/lib/stripe";
import { validateStudentForm, validateGmail } from "@/lib/student";
import {
  MIN_SESSIONS,
  MAX_SESSIONS,
  DEFAULT_SESSIONS,
  hasSessionsAccess,
} from "@/lib/subscription";
import type { StudentFormError } from "@/lib/student";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

export type StudentSetupState =
  | { status: "idle" }
  | { status: "error"; errors: StudentFormError }
  | { status: "success"; firstName: string };

const VALID_TIERS: SubscriptionTier[] = ["FREE", "CORE", "AI", "COACH", "PREMIUM"];

export async function createStudentProfile(
  _prev: StudentSetupState,
  formData: FormData,
): Promise<StudentSetupState> {
  const user = await requireParentUser();

  const baseResult = validateStudentForm(
    (formData.get("firstName") as string) ?? "",
    (formData.get("dob") as string) ?? "",
    (formData.get("gradeLevel") as string) ?? "",
    formData.getAll("tests") as string[],
  );

  const rawGmail = (formData.get("gmail") as string) ?? "";
  const gmail = validateGmail(rawGmail);

  const rawTier = (formData.get("tier") as string) ?? "";
  const tier = VALID_TIERS.includes(rawTier as SubscriptionTier)
    ? (rawTier as SubscriptionTier)
    : null;

  const errors: StudentFormError = "errors" in baseResult ? { ...baseResult.errors } : {};
  if (!gmail) {
    errors.gmail = rawGmail
      ? "Please enter a valid email address."
      : "Gmail address is required.";
  }
  if (!tier) {
    errors.tier = "Please select a plan.";
  }

  if (Object.keys(errors).length > 0) {
    return { status: "error", errors };
  }

  if (!("data" in baseResult)) throw new Error("unreachable");
  const { firstName, dob, gradeLevel, tests } = baseResult.data;

  const sessions = hasSessionsAccess(tier!)
    ? (() => {
        const raw = formData.get("sessions");
        return raw
          ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(raw as string, 10)))
          : DEFAULT_SESSIONS;
      })()
    : null;

  // Enrollments store the Atlas subject ID by reference (ADR-008). Resolved
  // before the profile is created so an Atlas outage creates nothing.
  const subjects = await getSubjectsByName(tests);

  const student = await db.studentProfile.create({
    data: {
      parentUserId: user.id,
      firstName,
      dateOfBirth: dob,
      gradeLevel,
      gmail: gmail!,
      testEnrollments: {
        create: subjects.map((s) => ({ testId: s.id })),
      },
    },
  });

  if (tier === "FREE") {
    await db.subscription.create({
      data: {
        studentProfileId: student.id,
        tier: "FREE",
        status: "ACTIVE",
      },
    });
    return { status: "success", firstName };
  }

  const lineItems: { price: string; quantity?: number }[] = [];
  switch (tier) {
    case "CORE":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_CORE!, quantity: 1 });
      break;
    case "AI":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_AI!, quantity: 1 });
      break;
    case "COACH":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_SESSION!, quantity: sessions! });
      break;
    case "PREMIUM":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_PREMIUM_AI!, quantity: 1 });
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_SESSION!, quantity: sessions! });
      break;
  }

  const existingCustomer = await db.subscription.findFirst({
    where: { studentProfile: { parentUserId: user.id } },
    select: { stripeCustomerId: true },
    orderBy: { createdAt: "asc" },
  });
  const stripeCustomerId = existingCustomer?.stripeCustomerId ?? null;

  const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {
    mode: "subscription",
    line_items: lineItems,
    success_url: `${process.env.NEXTAUTH_URL}/parent/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXTAUTH_URL}/parent/setup/student`,
    metadata: { studentProfileId: student.id },
  };

  if (stripeCustomerId) {
    sessionParams.customer = stripeCustomerId;
  } else {
    sessionParams.customer_email = user.email;
  }

  const stripeSession = await stripe.checkout.sessions.create(sessionParams);
  redirect(stripeSession.url!);
}
