import { redirect } from "next/navigation";
import { getSession } from "@/lib/dal";

export default async function RootPage() {
  const session = await getSession();

  if (!session?.user?.googleId) {
    redirect("/login");
  }

  const role = session.user.role;

  if (role === "PARENT" || role === "TUTOR" || role === "ADMIN") {
    redirect("/parent/dashboard");
  }

  if (role === "STUDENT") {
    redirect("/student/dashboard");
  }

  // UNKNOWN or missing role — could be a new parent or a student without a linked account
  redirect("/no-account");
}
