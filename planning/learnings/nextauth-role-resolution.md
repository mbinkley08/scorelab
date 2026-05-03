---
issue: #19, #20
topic: NextAuth.js Role Resolution and Auth Guards
---

## ELI5

When someone signs in with Google, the app needs to know *who* they are — parent, student, tutor, or admin. Google only tells you the account's email and a unique ID. NextAuth's `jwt` callback is the place to run the DB lookup that figures out the role, and that role is cached in the JWT so we don't hit the DB on every request.

## Core Concepts

### The jwt callback — runs once at sign-in, cached after

```text
async jwt({ token, account, profile }) {
  if (account) {
    // account is non-null only on the initial sign-in
    // This is the only place we hit the DB to resolve role
    const googleId = account.providerAccountId;

    const user = await db.user.findUnique({ where: { googleId } });
    if (user) {
      token.role = user.role;        // PARENT | TUTOR | ADMIN
      token.userId = user.id;
    } else {
      const student = await db.studentProfile.findUnique({ where: { googleId } });
      // ...if not found by googleId, check by gmail (lazy backfill — see ADR-C005)
      if (student) {
        token.role = "STUDENT";
        token.studentProfileId = student.id;
        token.parentUserId = student.parentUserId;
      } else {
        token.role = "UNKNOWN";     // unrecognized Google account
      }
    }
  }
  return token;
}
```

Key points:
- `account` is only present on the initial sign-in OAuth callback. On all subsequent requests (page navigation, API calls), `account` is null and the callback just returns the cached token.
- The two-table lookup: check `users` first (parents, tutors, admins), then `studentProfiles` (students). This is the only place in the codebase that makes this routing decision.
- Role values: `PARENT`, `TUTOR`, `ADMIN` come from the `Role` enum; `STUDENT` and `UNKNOWN` are string literals defined in the app (students and unrecognized accounts are not in the `users` table).

### TypeScript augmentation — next-auth.d.ts

NextAuth's default JWT and Session types don't include app-specific fields. Augment them:

```text
// types/next-auth.d.ts
declare module "next-auth" {
  interface Session {
    user: {
      googleId?: string;
      role?: AppRole;
      userId?: string;
      studentProfileId?: string;
      parentUserId?: string;
      subscriptionTier?: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    googleId?: string;
    role?: AppRole;
    userId?: string;
    studentProfileId?: string;
    parentUserId?: string;
    subscriptionTier?: string;
  }
}
```

Without this, TypeScript will complain that `token.role` and `session.user.studentProfileId` don't exist.

### Auth guards in the DAL

The DAL (`lib/dal.ts`) provides server-side auth guards used by server actions, server components, and API routes. These functions redirect on failure rather than returning an error — callers can assume success.

```text
// For any page/action under /parent/**
export async function requireParentUser() {
  const session = await getSession();
  if (!session?.user?.googleId) redirect("/login");
  if (session.user.role === "STUDENT") redirect("/student/dashboard");

  const user = await db.user.findUnique({ where: { googleId: session.user.googleId } });
  if (!user) redirect("/onboarding");
  return user;
}

// For any page/action under /student/**
export async function requireStudentProfile() {
  const session = await getSession();
  if (!session?.user?.googleId) redirect("/login");
  if (session.user.role !== "STUDENT") redirect("/login");

  const profile = await getStudentProfile();
  if (!profile) redirect("/login");
  return profile;
}
```

#### Stale JWT after onboarding

When a parent completes sign-up (onboarding), their JWT was issued *before* their `User` record existed in the DB. Their `token.role` is `UNKNOWN`. `requireParentUser` handles this by doing a DB lookup even for `UNKNOWN` role — if the user now exists, it returns them. If not, it redirects to `/onboarding`. This is why the guard can't just check `role === "PARENT"` and short-circuit.

### Lazy gmail → googleId backfill (issue #20)

During student setup, the parent enters the student's Gmail address. The student's Google account ID (`googleId`) is not known until they first sign in. On first student sign-in:

```text
let student = await db.studentProfile.findUnique({ where: { googleId } });

if (!student && profile?.email) {
  const byGmail = await db.studentProfile.findUnique({ where: { gmail: profile.email } });
  if (byGmail) {
    student = await db.studentProfile.update({
      where: { id: byGmail.id },
      data: { googleId },
      include: { subscription: true },
    });
  }
}
```

After first sign-in the `googleId` is stored on `StudentProfile`, so all subsequent sign-ins use the direct `googleId` lookup. See ADR-C005 for the full decision record.

## Gotchas

- `account` is null for token refresh and every request after sign-in. Only use it to resolve role — never for anything that should run on every request.
- Testing NextAuth callbacks requires importing `authOptions` and calling `jwt()` / `session()` directly. The test cast `as unknown as JWT` is needed because the simplified test payload doesn't share enough structure with NextAuth's internal callback types.
- `getSession()` uses React's `cache()` — multiple calls in the same request resolve to the same promise. Don't call it in a loop expecting fresh results.
- The `profile` parameter (Google's raw user profile) is only available during initial sign-in, same as `account`. It's used in the lazy backfill to get the student's email.
- **The stale JWT problem propagates to any page that reads `session.user.role` directly.** `requireParentUser` handles the stale JWT case with a DB fallback, but any page that bypasses the DAL guards and reads `role` directly from the session (like the root `page.tsx`) must implement the same fallback. If it doesn't, a user whose JWT was issued before their account was created will get stuck on an error page even though their account now exists. Rule: never treat `role === "UNKNOWN"` as a terminal state if the user has a `googleId` — always do a DB lookup first.

## Project Bourne Usage

ScoreLab uses this pattern across all four user roles. The JWT shape is different for parents vs. students: parent sessions have `userId`, student sessions have `studentProfileId` and `parentUserId`. The middleware (`proxy.ts`) enforces role-based route protection using the cached `role` field from the JWT, so no DB hit is needed at the routing layer.
