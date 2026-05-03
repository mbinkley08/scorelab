import { redirect } from "next/navigation";
import { getSession, getAuthenticatedUser } from "@/lib/dal";
import { LandingPage } from "@/components/landing/LandingPage";

export default async function RootPage() {
  const session = await getSession();

  if (session?.user?.googleId) {
    const role = session.user.role;

    if (role === "PARENT" || role === "TUTOR" || role === "ADMIN") {
      redirect("/parent/dashboard");
    }

    if (role === "STUDENT") {
      redirect("/student/dashboard");
    }

    // JWT role is stale (UNKNOWN) — user may have completed onboarding since
    // their last sign-in. Check the DB before sending to /no-account.
    const user = await getAuthenticatedUser();
    if (user) {
      redirect("/parent/dashboard");
    }

    redirect("/no-account");
  }

  return <LandingPage />;
}
