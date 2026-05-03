"use client";

import { useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import { createStudentProfile, type StudentSetupState } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DEFAULT_SESSIONS,
  MIN_SESSIONS,
  MAX_SESSIONS,
  SESSION_PRICE_DOLLARS,
  PREMIUM_AI_ADDON_DOLLARS,
  hasSessionsAccess,
} from "@/lib/subscription";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

const TIER_OPTIONS: {
  value: SubscriptionTier;
  label: string;
  price: string;
  description: string;
}[] = [
  {
    value: "FREE",
    label: "Free",
    price: "$0",
    description: "Diagnostic pre-test only.",
  },
  {
    value: "CORE",
    label: "Core",
    price: "$20/mo",
    description: "Videos, messaging, and progress analytics.",
  },
  {
    value: "AI",
    label: "AI",
    price: "$35/mo",
    description: "Core + on-demand AI Voice Tutor.",
  },
  {
    value: "COACH",
    label: "Coach",
    price: `$${SESSION_PRICE_DOLLARS}/session`,
    description: "Core + live 1:1 sessions with your tutor.",
  },
  {
    value: "PREMIUM",
    label: "Premium",
    price: `$${PREMIUM_AI_ADDON_DOLLARS} + $${SESSION_PRICE_DOLLARS}/session`,
    description: "Everything — Core, AI Voice Tutor, and live sessions.",
  },
];

const initialState: StudentSetupState = { status: "idle" };

export default function StudentSetupPage() {
  const [state, action, pending] = useActionState(createStudentProfile, initialState);
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier | null>(null);

  const errors = state.status === "error" ? state.errors : {};
  const showSessions = selectedTier !== null && hasSessionsAccess(selectedTier);
  const isPaidTier = selectedTier !== null && selectedTier !== "FREE";

  if (state.status === "success") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">{state.firstName} has been added!</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-sm text-zinc-600">
              Their account is ready. Add another student or continue to your dashboard.
            </p>
            <div className="flex flex-col gap-2">
              <Link href="/parent/setup/student">
                <Button className="w-full" variant="outline">
                  Add another student
                </Button>
              </Link>
              <Link href="/parent/dashboard">
                <Button className="w-full">Go to dashboard</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="text-xl">Add a student</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={action} className="flex flex-col gap-6">

            {/* Student info */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="firstName" className="text-sm font-medium text-zinc-700">
                  First name
                </label>
                <input
                  id="firstName"
                  name="firstName"
                  type="text"
                  required
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {errors.firstName && (
                  <p className="text-sm text-red-600">{errors.firstName}</p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="dob" className="text-sm font-medium text-zinc-700">
                  Date of birth
                </label>
                <input
                  id="dob"
                  name="dob"
                  type="date"
                  required
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {errors.dob && (
                  <p className="text-sm text-red-600">{errors.dob}</p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="gradeLevel" className="text-sm font-medium text-zinc-700">
                  Grade level <span className="text-zinc-400">(optional)</span>
                </label>
                <input
                  id="gradeLevel"
                  name="gradeLevel"
                  type="number"
                  min={1}
                  max={12}
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {errors.gradeLevel && (
                  <p className="text-sm text-red-600">{errors.gradeLevel}</p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-zinc-700">
                  Which test(s) is the student preparing for?
                </span>
                <div className="flex gap-6">
                  <label className="flex items-center gap-2 text-sm text-zinc-700">
                    <input type="checkbox" name="tests" value="ACT" />
                    ACT
                  </label>
                  <label className="flex items-center gap-2 text-sm text-zinc-700">
                    <input type="checkbox" name="tests" value="SAT" />
                    SAT
                  </label>
                </div>
                {errors.tests && (
                  <p className="text-sm text-red-600">{errors.tests}</p>
                )}
              </div>
            </div>

            {/* Gmail */}
            <div className="flex flex-col gap-3">
              <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Your student will need their own Google account to sign in to ScoreLab.
                Enter their Gmail address below. If they don&apos;t have one, you&apos;ll need to
                create a Google account for them first.
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="gmail" className="text-sm font-medium text-zinc-700">
                  Student&apos;s Gmail address
                </label>
                <input
                  id="gmail"
                  name="gmail"
                  type="email"
                  required
                  placeholder="student@gmail.com"
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                {errors.gmail && (
                  <p className="text-sm text-red-600">{errors.gmail}</p>
                )}
              </div>
            </div>

            {/* Plan selection */}
            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium text-zinc-700">Choose a plan</span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {TIER_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                      selectedTier === opt.value
                        ? "border-2 border-zinc-900 bg-zinc-50"
                        : "border border-zinc-200 bg-white hover:border-zinc-400"
                    }`}
                  >
                    <input
                      type="radio"
                      name="tier"
                      value={opt.value}
                      className="sr-only"
                      checked={selectedTier === opt.value}
                      onChange={() => setSelectedTier(opt.value)}
                    />
                    <p className="font-semibold text-zinc-900">{opt.label}</p>
                    <p className="text-sm font-medium text-zinc-700">{opt.price}</p>
                    <p className="mt-1 text-xs text-zinc-500">{opt.description}</p>
                  </label>
                ))}
              </div>
              {errors.tier && (
                <p className="text-sm text-red-600">{errors.tier}</p>
              )}
            </div>

            {/* Sessions per month — COACH and PREMIUM only */}
            {showSessions && (
              <div className="flex flex-col gap-1">
                <label htmlFor="sessions" className="text-sm font-medium text-zinc-700">
                  Sessions per month ({MIN_SESSIONS}–{MAX_SESSIONS}) — ${SESSION_PRICE_DOLLARS}/session
                </label>
                <input
                  id="sessions"
                  name="sessions"
                  type="number"
                  min={MIN_SESSIONS}
                  max={MAX_SESSIONS}
                  defaultValue={DEFAULT_SESSIONS}
                  className="w-24 rounded-md border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
                <p className="text-xs text-zinc-400">
                  Up to 2 unused sessions carry over each month.
                </p>
              </div>
            )}

            <Button type="submit" disabled={pending} className="w-full">
              {pending
                ? "Saving..."
                : isPaidTier
                  ? "Add student & continue to checkout"
                  : "Add student"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
