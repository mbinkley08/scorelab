import Link from "next/link";
import { requireAuthenticatedUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getAtlas } from "@/lib/atlas";
import { TIER_LABELS } from "@/lib/subscription";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function DashboardPage() {
  const user = await requireAuthenticatedUser();

  const students = await db.studentProfile.findMany({
    where: { parentUserId: user.id },
    include: {
      testEnrollments: true,
      subscription: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const testNames = await getTestDisplayNames();

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-zinc-900">
            Welcome, {user.name}
          </h1>
          <Link href="/parent/setup/student">
            <Button variant="outline">Add student</Button>
          </Link>
        </div>

        {students.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12">
              <p className="text-sm text-zinc-500">
                No students yet. Add your first student to get started.
              </p>
              <Link href="/parent/setup/student">
                <Button>Add your first student</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-4">
            {students.map((student) => {
              const tier = student.subscription?.tier ?? "FREE";
              return (
                <Card key={student.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-base">{student.firstName}</CardTitle>
                        <p className="text-sm text-zinc-500">{TIER_LABELS[tier]}</p>
                      </div>
                      <Link href={`/parent/billing?student=${student.id}`}>
                        <Button variant="outline" size="sm">
                          Manage Subscription →
                        </Button>
                      </Link>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-zinc-500">
                      Enrolled:{" "}
                      {student.testEnrollments.length > 0
                        ? student.testEnrollments.map((e) => testNames.get(e.testId) ?? "Unavailable").join(", ")
                        : "No tests yet"}
                    </p>
                    {student.gradeLevel && (
                      <p className="text-sm text-zinc-500">
                        Grade {student.gradeLevel}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// Atlas subject ID -> display name. The dashboard degrades to "Unavailable"
// rather than failing to render if Atlas is unreachable.
async function getTestDisplayNames(): Promise<Map<string, string>> {
  try {
    const subjects = await getAtlas().getSubjects();
    return new Map(subjects.map((s) => [s.id, s.displayName]));
  } catch (err) {
    console.error("[dashboard] Atlas subjects unavailable", err instanceof Error ? err.message : err);
    return new Map();
  }
}
