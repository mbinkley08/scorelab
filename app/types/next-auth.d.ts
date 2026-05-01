import type { DefaultSession } from "next-auth";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

export type AppRole = "PARENT" | "TUTOR" | "ADMIN" | "STUDENT" | "UNKNOWN";

declare module "next-auth" {
  interface Session {
    user: {
      googleId: string;
      role: AppRole;
      userId?: string;
      studentProfileId?: string;
      parentUserId?: string;
      subscriptionTier?: SubscriptionTier;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    googleId: string;
    role: AppRole;
    userId?: string;
    studentProfileId?: string;
    parentUserId?: string;
    subscriptionTier?: SubscriptionTier;
  }
}
