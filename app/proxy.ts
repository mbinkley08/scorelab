import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/onboarding", "/no-account", "/api/auth", "/api/stripe/webhook"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  // Unauthenticated: allow public paths, redirect everything else to login
  if (!token) {
    if (isPublic) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const role = token.role as string | undefined;

  // Authenticated user on login page: route to their dashboard
  if (pathname === "/login") {
    if (role === "STUDENT") {
      return NextResponse.redirect(new URL("/student/dashboard", req.url));
    }
    return NextResponse.redirect(new URL("/parent/dashboard", req.url));
  }

  // /parent/** — block students; everyone else passes through (layout handles stale JWT)
  if (pathname.startsWith("/parent")) {
    if (role === "STUDENT") {
      return NextResponse.redirect(new URL("/student/dashboard", req.url));
    }
    return NextResponse.next();
  }

  // /student/** — block parents/tutors/admins and unknown accounts
  if (pathname.startsWith("/student")) {
    if (role === "PARENT" || role === "TUTOR" || role === "ADMIN") {
      return NextResponse.redirect(new URL("/parent/dashboard", req.url));
    }
    if (!role || role === "UNKNOWN") {
      return NextResponse.redirect(new URL("/no-account", req.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.svg$).*)"],
};
