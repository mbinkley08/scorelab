"use client";

import { useActionState } from "react";
import { createStudentProfile, type StudentSetupState } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const initialState: StudentSetupState = { status: "idle" };

export default function StudentSetupPage() {
  const [state, action, pending] = useActionState(
    createStudentProfile,
    initialState,
  );

  const errors = state.status === "error" ? state.errors : {};

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Add a student</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={action} className="flex flex-col gap-5">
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

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "Saving..." : "Add student"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
