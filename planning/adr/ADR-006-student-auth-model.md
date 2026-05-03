# ADR-006 — Student Authentication Model
**Date:** 2026-04-21
**Status:** Accepted

## Decision

Students authenticate via Google OAuth, the same mechanism used by parents, tutors, and admins. There is no username/password path. Students do not self-register — a parent links the student's Google account (by Gmail address) during student profile creation. The student's `googleId` is stored on their `StudentProfile` and used to match them on sign-in.

The sign-up flow explicitly explains this requirement to the parent before they attempt to add a student: "Your student will need their own Google account to sign in to ScoreLab. If they don't have one, you'll need to create one for them first." Parents who are not ready to do that can stop without completing student setup and return later.

A Google account for the student is a hard prerequisite. There is no fallback — the parent dashboard does not expose student-facing controls in a way that would allow the parent to hand the device to the student and have them operate freely. The parent dashboard shows read-only views of student progress and manages billing. It is not a proxy for the student experience.

## Context

Students are minors using a tutoring platform. They need to sign in independently to take tests, watch videos, and message their tutor — but they should not be able to create accounts or manage subscriptions without parent involvement. The question was: how do students authenticate, and how is that account bootstrapped?

Early consideration included a two-path model: Google OAuth for tech-savvy teens, username/password for younger or less internet-connected students.

## Alternatives Considered

**Username / password (in addition to Google OAuth):** ScoreLab manages credentials, hashes passwords (bcrypt), provides reset flows, and handles breach monitoring. Adds significant attack surface, operational complexity, and a whole class of security vulnerabilities to manage — all for an auth path that is not needed if the answer is that a student without a Google account simply doesn't sign in independently.

**Parent-proxy model (student accesses the app through the parent's session):** Parent stays logged in and hands the student the device. Rejected because it would pollute audit logs (everything is attributed to the parent, not the student), prevent student-facing personalization, and critically — would expose billing controls, account settings, and other students' data to the student using the parent session. There is no safe way to give a student a constrained view within the parent session without rebuilding the authorization model.

**Separate student sign-in URL / form:** Would still need an auth mechanism. Adds routing complexity without solving anything.

## Reasoning

If a student does not have a Google account, they cannot sign in independently. The parent is told this up front, before they commit to the platform. This is transparent, not a dead end — parents can create a Google account for the student and return.

For every other student (the majority of the target audience — middle and high schoolers), they almost certainly have a Google account already. Google's infrastructure handles password management, 2FA, and account recovery far better than any custom implementation.

One auth mechanism for all users means one auth implementation, one session shape per role, one NextAuth.js config to maintain, and no password-related attack surface.

## Tradeoffs

Families where a student does not have a Google account cannot use the platform until one is created. This is a real barrier for some families and is communicated clearly during onboarding so they know before they invest time signing up.

Students who change their Google account (rare but possible) require the parent to re-link the new account from the account settings page.

**Implementation note — lazy googleId resolution:** During student setup, the parent enters the student's Gmail address, which is stored on `StudentProfile.gmail`. The student's actual Google account ID (`googleId`) is not known until their first sign-in. On first sign-in, the auth callback looks up the profile by `googleId` first; if not found, it falls back to matching by `gmail` and writes the `googleId` back to the row. All subsequent sign-ins use `googleId` directly. See ADR-C005 for the full decision record on this approach.
