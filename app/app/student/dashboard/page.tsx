import { requireStudentProfile } from "@/lib/dal";

export default async function StudentDashboardPage() {
  const profile = await requireStudentProfile();

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-semibold text-zinc-900">
          Welcome, {profile.firstName}
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          Your dashboard is coming soon.
        </p>
      </div>
    </div>
  );
}
