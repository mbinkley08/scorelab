import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NoAccountPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-center text-xl">No account found</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-center text-sm text-zinc-600">
            We couldn&apos;t find a ScoreLab account linked to that Google account.
          </p>
          <p className="text-center text-sm text-zinc-600">
            <strong>Students:</strong> Ask your parent to link your Google account
            from their account settings.
          </p>
          <p className="text-center text-sm text-zinc-600">
            <strong>Parents:</strong> If you&apos;re new to ScoreLab, create your
            account below.
          </p>
          <Link href="/onboarding">
            <Button className="w-full">Create parent account</Button>
          </Link>
          <Link href="/login">
            <Button variant="outline" className="w-full">
              Sign in with a different account
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
