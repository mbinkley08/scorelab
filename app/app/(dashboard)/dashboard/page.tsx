import Link from "next/link";
import { requireAuthenticatedUser, getUserSubscription } from "@/lib/dal";
import { db } from "@/lib/db";
import { TIER_LABELS } from "@/lib/subscription";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function DashboardPage() {
  const user = await requireAuthenticatedUser();
  const subscription = await getUserSubscription();
  const tier = subscription?.tier ?? "FREE";

  const students = await db.studentProfile.findMany({
    where: { parentUserId: user.id },
    include: {
      testEnrollments: { include: { test: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">
              Welcome, {user.name}
            </h1>
            <p className="mt-0.5 text-sm text-zinc-500">
              Plan:{" "}
              <Link href="/billing" className="font-medium text-zinc-700 underline underline-offset-2">
                {TIER_LABELS[tier]}
              </Link>
            </p>
          </div>
          <Link href="/setup/student">
            <Button variant="outline">Add student</Button>
          </Link>
        </div>

        {students.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12">
              <p className="text-sm text-zinc-500">
                No students yet. Add your first student to get started.
              </p>
              <Link href="/setup/student">
                <Button>Add your first student</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-4">
            {students.map((student) => (
              <Card key={student.id}>
                <CardHeader>
                  <CardTitle className="text-base">{student.firstName}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-zinc-500">
                    Enrolled:{" "}
                    {student.testEnrollments
                      .map((e) => e.test.displayName)
                      .join(", ")}
                  </p>
                  {student.gradeLevel && (
                    <p className="text-sm text-zinc-500">
                      Grade {student.gradeLevel}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
