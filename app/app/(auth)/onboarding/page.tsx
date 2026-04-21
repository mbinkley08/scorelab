"use client";

import { useActionState } from "react";
import { submitDob, type OnboardingState } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const initialState: OnboardingState = { status: "idle" };

export default function OnboardingPage() {
  const [state, action, pending] = useActionState(submitDob, initialState);

  if (state.status === "coppa") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-center text-xl">One more step</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-center text-sm text-zinc-700">
              Your parent or guardian will need to complete the sign-up process.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-center text-xl">
            Almost there — confirm your age
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-zinc-600">
            ScoreLab accounts must be created by a parent or guardian. Please
            enter your date of birth to continue.
          </p>
          <form action={action} className="flex flex-col gap-4">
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
            </div>
            {state.status === "error" && (
              <p className="text-sm text-red-600">{state.message}</p>
            )}
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "Verifying..." : "Continue"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
