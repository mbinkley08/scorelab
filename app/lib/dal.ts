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
