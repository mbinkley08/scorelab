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

export const getUserSubscription = cache(async () => {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  return db.subscription.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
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
