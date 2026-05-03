"use client";

import { signIn } from "next-auth/react";
import { cn } from "@/lib/utils";

interface Props {
  children: React.ReactNode;
  className?: string;
}

export function SignInButton({ children, className }: Props) {
  return (
    <button
      type="button"
      onClick={() => signIn("google", { callbackUrl: "/" })}
      className={cn(
        "inline-flex items-center justify-center transition-colors",
        className
      )}
    >
      {children}
    </button>
  );
}
