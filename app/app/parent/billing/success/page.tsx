import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function BillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  const isSessionPack = type === "session_pack";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="text-2xl font-semibold text-zinc-900">
          You&apos;re all set!
        </h1>
        <p className="text-sm text-zinc-600">
          {isSessionPack
            ? "Your sessions have been purchased and will be added to your balance within a moment."
            : "Your subscription is being activated. It will be reflected on your dashboard within a moment."}
        </p>
        <Link href="/parent/billing">
          <Button>Back to billing</Button>
        </Link>
      </div>
    </div>
  );
}
