import "server-only";
import GoogleProvider from "next-auth/providers/google";
import type { NextAuthOptions } from "next-auth";
import { db } from "@/lib/db";
import type { AppRole } from "@/types/next-auth";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account) {
        // Initial sign-in: resolve role from DB. Cached in JWT for all subsequent requests.
        const googleId = account.providerAccountId;
        token.googleId = googleId;

        const user = await db.user.findUnique({ where: { googleId } });
        if (user) {
          token.role = user.role as AppRole;
          token.userId = user.id;
        } else {
          // Check by googleId first, then fall back to gmail match (lazy backfill on first sign-in).
          let student = await db.studentProfile.findUnique({
            where: { googleId },
            include: { subscription: true },
          });

          if (!student && profile?.email) {
            const byGmail = await db.studentProfile.findUnique({
              where: { gmail: profile.email },
            });
            if (byGmail) {
              student = await db.studentProfile.update({
                where: { id: byGmail.id },
                data: { googleId },
                include: { subscription: true },
              });
            }
          }

          if (student) {
            token.role = "STUDENT";
            token.studentProfileId = student.id;
            token.parentUserId = student.parentUserId;
            token.subscriptionTier = student.subscription?.tier ?? "FREE";
          } else {
            token.role = "UNKNOWN";
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      session.user.googleId = token.googleId;
      session.user.role = token.role;
      session.user.userId = token.userId;
      session.user.studentProfileId = token.studentProfileId;
      session.user.parentUserId = token.parentUserId;
      session.user.subscriptionTier = token.subscriptionTier;
      return session;
    },
  },
};
