import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function BillingSuccessPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="text-2xl font-semibold text-zinc-900">
          You&apos;re all set!
        </h1>
        <p className="text-sm text-zinc-600">
          Your subscription is being activated. It will be reflected on your
          dashboard within a moment.
        </p>
        <Link href="/parent/dashboard">
          <Button>Go to dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
