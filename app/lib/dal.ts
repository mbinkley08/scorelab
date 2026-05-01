import "server-only";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export const getSession = cache(async () => {
  return getServerSession(authOptions);
});

export const getAuthenticatedUser = cache(async () => {
  const session = await getSession();
  if (!session?.user?.googleId) return null;

  return db.user.findUnique({
    where: { googleId: session.user.googleId },
  });
});

export const getStudentsWithSubscriptions = cache(async () => {
  const user = await getAuthenticatedUser();
  if (!user) return [];

  return db.studentProfile.findMany({
    where: { parentUserId: user.id },
    include: { subscription: true },
    orderBy: { createdAt: "asc" },
  });
});

export async function requireAuthenticatedUser() {
  const session = await getSession();
  if (!session?.user?.googleId) {
    redirect("/login");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/onboarding");
  }

  return user;
}

// Used by /parent/** layout. Allows UNKNOWN role through so stale JWTs after onboarding
// still work correctly — does a DB lookup to confirm the user exists.
export async function requireParentUser() {
  const session = await getSession();
  if (!session?.user?.googleId) {
    redirect("/login");
  }

  if (session.user.role === "STUDENT") {
    redirect("/student/dashboard");
  }

  const user = await db.user.findUnique({
    where: { googleId: session.user.googleId },
  });
  if (!user) {
    redirect("/onboarding");
  }

  return user;
}

export const getStudentProfile = cache(async () => {
  const session = await getSession();
  if (!session?.user?.studentProfileId) return null;

  return db.studentProfile.findUnique({
    where: { id: session.user.studentProfileId },
    include: { subscription: true },
  });
});

export async function requireStudentProfile() {
  const session = await getSession();
  if (!session?.user?.googleId) {
    redirect("/login");
  }

  if (session.user.role !== "STUDENT") {
    redirect("/login");
  }

  const profile = await getStudentProfile();
  if (!profile) {
    redirect("/login");
  }

  return profile;
}
