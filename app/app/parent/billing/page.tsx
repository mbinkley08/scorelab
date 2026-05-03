import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser, getStudentsWithSubscriptions } from "@/lib/dal";
import { createCheckoutSession, changeTier, updateSessionCount, createOneTimeSessionCheckout } from "./actions";
import {
  TIER_LABELS,
  DEFAULT_SESSIONS,
  SESSION_PRICE_DOLLARS,
  PREMIUM_AI_ADDON_DOLLARS,
  SESSION_PACK_PRICE_DOLLARS,
  MIN_SESSION_PACK,
  MAX_SESSION_PACK,
  hasSessionsAccess,
  TIER_RANK,
} from "@/lib/subscription";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ student?: string }>;
}) {
  await requireAuthenticatedUser();
  const { student: selectedStudentId } = await searchParams;
  const students = await getStudentsWithSubscriptions();

  // Student selected — show tier management for that student
  if (selectedStudentId) {
    const student = students.find((s) => s.id === selectedStudentId);
    if (!student) redirect("/parent/billing");

    const subscription = student.subscription;
    const currentTier = subscription?.tier ?? "FREE";
    const isExistingPaidSub =
      subscription !== null &&
      subscription !== undefined &&
      subscription.tier !== "FREE" &&
      (subscription.status === "ACTIVE" || subscription.status === "PAST_DUE");

    const pendingTier = subscription?.pendingTier ?? null;
    const pendingSessionsPerMonth = subscription?.pendingSessionsPerMonth ?? null;
    const renewalDate = subscription?.currentPeriodEnd
      ? subscription.currentPeriodEnd.toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
      : null;

    return (
      <div className="min-h-screen bg-zinc-50 px-4 py-12">
        <div className="mx-auto max-w-4xl">
          <Link
            href="/parent/billing"
            className="mb-6 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900"
          >
            ← All students
          </Link>

          <h1 className="mb-1 text-2xl font-semibold text-zinc-900">
            {isExistingPaidSub ? "Manage plan" : "Choose a plan"} for {student.firstName}
          </h1>
          <p className="mb-4 text-sm text-zinc-500">
            Current plan:{" "}
            <span className="font-medium text-zinc-700">{TIER_LABELS[currentTier]}</span>
          </p>

          {pendingTier && renewalDate && (
            <div className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Plan will change to{" "}
              <span className="font-medium">{TIER_LABELS[pendingTier]}</span> on {renewalDate}.
            </div>
          )}

          {isExistingPaidSub &&
            hasSessionsAccess(currentTier) &&
            subscription !== null &&
            subscription !== undefined && (
              <SessionManagement
                studentProfileId={student.id}
                sessionsRemaining={subscription.sessionsRemaining ?? 0}
                sessionsPerMonth={subscription.sessionsPerMonth ?? 0}
                pendingSessionsPerMonth={pendingSessionsPerMonth}
                renewalDate={renewalDate}
              />
            )}

          {isExistingPaidSub && !hasSessionsAccess(currentTier) && (
            <BuySessionPackSection studentProfileId={student.id} />
          )}

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <TierCard
              name="Free"
              price="$0"
              description="Diagnostic pre-test only — see exactly where your student needs work."
              features={["Diagnostic pre-test", "Results by domain and question type"]}
              current={currentTier === "FREE"}
              action={
                currentTier !== "FREE" && isExistingPaidSub ? (
                  <ChangeTierButton studentProfileId={student.id} tier="FREE" label="Switch to Free" />
                ) : null
              }
            />

            <TierCard
              name="Core"
              price="$20/mo"
              description="Everything you need to study and communicate with your tutor."
              features={["Video library", "Async messaging with tutor", "Progress analytics"]}
              current={currentTier === "CORE"}
              action={
                currentTier !== "CORE" ? (
                  isExistingPaidSub ? (
                    <ChangeTierButton studentProfileId={student.id} tier="CORE" label={changeTierLabel(currentTier, "CORE", "Core")} />
                  ) : (
                    <CheckoutButton studentProfileId={student.id} tier="CORE" label="Upgrade to Core" />
                  )
                ) : null
              }
            />

            <TierCard
              name="AI"
              price="$35/mo"
              description="Core, plus on-demand AI Voice Tutor available 24/7."
              features={[
                "Everything in Core",
                "AI Voice Tutor (on-demand sessions)",
                "Teaching-mode only — guides, never gives answers",
              ]}
              current={currentTier === "AI"}
              action={
                currentTier !== "AI" ? (
                  isExistingPaidSub ? (
                    <ChangeTierButton studentProfileId={student.id} tier="AI" label={changeTierLabel(currentTier, "AI", "AI")} />
                  ) : (
                    <CheckoutButton studentProfileId={student.id} tier="AI" label="Upgrade to AI" />
                  )
                ) : null
              }
            />

            <TierCard
              name="Coach"
              price={`$${SESSION_PRICE_DOLLARS}/session`}
              description="Core, plus live 1:1 sessions with your tutor. No AI — just human coaching."
              features={[
                "Everything in Core",
                "Live 1:1 sessions with tutor",
                "Up to 2 unused sessions carry over each month",
              ]}
              current={currentTier === "COACH"}
              action={
                currentTier !== "COACH" ? (
                  isExistingPaidSub ? (
                    <ChangeTierSessionForm studentProfileId={student.id} tier="COACH" label={changeTierLabel(currentTier, "COACH", "Coach")} />
                  ) : (
                    <SessionCheckoutForm studentProfileId={student.id} tier="COACH" label="Get Coach" />
                  )
                ) : null
              }
            />

            <TierCard
              name="Premium"
              price={`$${PREMIUM_AI_ADDON_DOLLARS} + $${SESSION_PRICE_DOLLARS}/session`}
              description="Everything — Core, AI Voice Tutor, and live 1:1 sessions."
              highlight="AI Voice Tutor included for just $25/mo — save $10 vs. AI plan alone"
              features={[
                "Everything in Core",
                "AI Voice Tutor for only $25/mo (save $10)",
                "Live 1:1 sessions with tutor",
                "Up to 2 unused sessions carry over each month",
              ]}
              current={currentTier === "PREMIUM"}
              action={
                currentTier !== "PREMIUM" ? (
                  isExistingPaidSub ? (
                    <ChangeTierSessionForm studentProfileId={student.id} tier="PREMIUM" label={changeTierLabel(currentTier, "PREMIUM", "Premium")} />
                  ) : (
                    <SessionCheckoutForm studentProfileId={student.id} tier="PREMIUM" label="Get Premium" />
                  )
                ) : null
              }
            />
          </div>
        </div>
      </div>
    );
  }

  // No student selected — show student list
  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-2 text-2xl font-semibold text-zinc-900">Manage Plans</h1>
        <p className="mb-8 text-sm text-zinc-500">
          Select a student to manage their subscription.
        </p>

        {students.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12">
              <p className="text-sm text-zinc-500">
                No students yet. Add a student from your dashboard first.
              </p>
              <Link href="/parent/dashboard">
                <Button>Go to dashboard</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {students.map((student) => {
              const tier = student.subscription?.tier ?? "FREE";
              return (
                <Card key={student.id}>
                  <CardContent className="flex items-center justify-between py-4">
                    <div>
                      <p className="font-medium text-zinc-900">{student.firstName}</p>
                      <p className="text-sm text-zinc-500">{TIER_LABELS[tier]}</p>
                    </div>
                    <Link href={`/parent/billing?student=${student.id}`}>
                      <Button variant="outline" size="sm">
                        Manage Subscription →
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SessionManagement({
  studentProfileId,
  sessionsRemaining,
  sessionsPerMonth,
  pendingSessionsPerMonth,
  renewalDate,
}: {
  studentProfileId: string;
  sessionsRemaining: number;
  sessionsPerMonth: number;
  pendingSessionsPerMonth: number | null;
  renewalDate: string | null;
}) {
  const displayedPerMonth = pendingSessionsPerMonth ?? sessionsPerMonth;

  return (
    <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6">
      <h2 className="mb-4 text-base font-semibold text-zinc-900">Live sessions</h2>
      <div className="mb-4 flex gap-8">
        <div>
          <p className="text-xs text-zinc-500">Remaining this month</p>
          <p className="text-2xl font-semibold text-zinc-900">{sessionsRemaining}</p>
        </div>
        <div>
          <p className="text-xs text-zinc-500">
            {pendingSessionsPerMonth ? "Sessions next month" : "Sessions per month"}
          </p>
          <p className="text-2xl font-semibold text-zinc-900">{displayedPerMonth}</p>
          {pendingSessionsPerMonth && renewalDate && (
            <p className="mt-0.5 text-xs text-amber-700">Updates on {renewalDate}</p>
          )}
        </div>
        {renewalDate && (
          <div>
            <p className="text-xs text-zinc-500">Next renewal</p>
            <p className="text-sm font-medium text-zinc-700">{renewalDate}</p>
          </div>
        )}
      </div>
      <form action={updateSessionCount} className="flex items-end gap-3">
        <input type="hidden" name="studentProfileId" value={studentProfileId} />
        <div className="flex flex-col gap-1">
          <label
            htmlFor="sessions-update"
            className="text-xs font-medium text-zinc-600"
          >
            Change sessions per month (1–16)
          </label>
          <input
            id="sessions-update"
            name="sessions"
            type="number"
            min={1}
            max={16}
            defaultValue={sessionsPerMonth}
            className="w-24 rounded-md border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </div>
        <Button type="submit" variant="outline" className="text-sm">
          Update
        </Button>
      </form>
      <p className="mt-2 text-xs text-zinc-400">
        Upgrading to a higher priced subscription takes effect immediately. Downgrading to a lower priced subscription takes effect at your next renewal. A maximum of 2 unused 1:1 sessions can carry over to the next billing cycle.
      </p>
      <div className="mt-6 border-t border-zinc-100 pt-6">
        <SessionPackForm studentProfileId={studentProfileId} />
      </div>
    </div>
  );
}

function changeTierLabel(from: SubscriptionTier, to: SubscriptionTier, toName: string): string {
  return TIER_RANK[to] > TIER_RANK[from] ? `Upgrade to ${toName}` : `Switch to ${toName}`;
}

function TierCard({
  name,
  price,
  description,
  features,
  current,
  action,
  disabled,
  highlight,
}: {
  name: string;
  price: string;
  description: string;
  features: string[];
  current?: boolean;
  action?: React.ReactNode;
  disabled?: boolean;
  highlight?: string;
}) {
  return (
    <Card className={current ? "border-2 border-zinc-900" : ""}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{name}</CardTitle>
          {current && (
            <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-xs text-white">
              Current
            </span>
          )}
        </div>
        <p className="text-xl font-semibold text-zinc-900">{price}</p>
        {highlight && (
          <p className="rounded-md bg-teal-50 px-2 py-1 text-xs font-medium text-teal-700">
            {highlight}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-zinc-600">{description}</p>
        <ul className="flex flex-col gap-1">
          {features.map((f) => (
            <li key={f} className="text-sm text-zinc-600 before:mr-2 before:content-['✓']">
              {f}
            </li>
          ))}
        </ul>
        {!disabled && action}
      </CardContent>
    </Card>
  );
}

function CheckoutButton({
  studentProfileId,
  tier,
  label,
}: {
  studentProfileId: string;
  tier: string;
  label: string;
}) {
  return (
    <form action={createCheckoutSession}>
      <input type="hidden" name="studentProfileId" value={studentProfileId} />
      <input type="hidden" name="tier" value={tier} />
      <Button type="submit" className="w-full">
        {label}
      </Button>
    </form>
  );
}

function ChangeTierButton({
  studentProfileId,
  tier,
  label,
}: {
  studentProfileId: string;
  tier: SubscriptionTier;
  label: string;
}) {
  return (
    <form action={changeTier}>
      <input type="hidden" name="studentProfileId" value={studentProfileId} />
      <input type="hidden" name="tier" value={tier} />
      <Button type="submit" variant="outline" className="w-full">
        {label}
      </Button>
    </form>
  );
}

function SessionCheckoutForm({
  studentProfileId,
  tier,
  label,
}: {
  studentProfileId: string;
  tier: string;
  label: string;
}) {
  return (
    <form action={createCheckoutSession} className="flex flex-col gap-3">
      <input type="hidden" name="studentProfileId" value={studentProfileId} />
      <input type="hidden" name="tier" value={tier} />
      <div className="flex flex-col gap-1">
        <label
          htmlFor={`sessions-${tier}`}
          className="text-xs font-medium text-zinc-600"
        >
          Sessions per month (1–16) — ${SESSION_PRICE_DOLLARS}/session
        </label>
        <input
          id={`sessions-${tier}`}
          name="sessions"
          type="number"
          min={1}
          max={16}
          defaultValue={DEFAULT_SESSIONS}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
        />
        <p className="text-xs text-zinc-400">
          Up to 2 unused sessions carry over each month.
        </p>
      </div>
      <Button type="submit" className="w-full">
        {label}
      </Button>
    </form>
  );
}

function SessionPackForm({ studentProfileId }: { studentProfileId: string }) {
  return (
    <form action={createOneTimeSessionCheckout} className="flex flex-col gap-3">
      <input type="hidden" name="studentProfileId" value={studentProfileId} />
      <h3 className="text-sm font-semibold text-zinc-900">Buy additional sessions</h3>
      <div className="flex flex-col gap-1">
        <label htmlFor="session-pack-qty" className="text-xs font-medium text-zinc-600">
          Number of sessions (1–{MAX_SESSION_PACK}) — ${SESSION_PACK_PRICE_DOLLARS}/session
        </label>
        <input
          id="session-pack-qty"
          name="quantity"
          type="number"
          min={MIN_SESSION_PACK}
          max={MAX_SESSION_PACK}
          defaultValue={MIN_SESSION_PACK}
          className="w-24 rounded-md border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
        />
        <p className="text-xs text-zinc-400">
          One-time purchase. Sessions are added to your current balance and never expire.
        </p>
      </div>
      <Button type="submit" variant="outline" className="self-start text-sm">
        Buy sessions
      </Button>
    </form>
  );
}

function BuySessionPackSection({ studentProfileId }: { studentProfileId: string }) {
  return (
    <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6">
      <h2 className="mb-4 text-base font-semibold text-zinc-900">Live sessions</h2>
      <p className="mb-4 text-sm text-zinc-600">
        Your current plan does not include recurring live sessions. You can purchase individual sessions below.
      </p>
      <SessionPackForm studentProfileId={studentProfileId} />
    </div>
  );
}

function ChangeTierSessionForm({
  studentProfileId,
  tier,
  label,
}: {
  studentProfileId: string;
  tier: SubscriptionTier;
  label: string;
}) {
  return (
    <form action={changeTier} className="flex flex-col gap-3">
      <input type="hidden" name="studentProfileId" value={studentProfileId} />
      <input type="hidden" name="tier" value={tier} />
      <div className="flex flex-col gap-1">
        <label
          htmlFor={`change-sessions-${tier}`}
          className="text-xs font-medium text-zinc-600"
        >
          Sessions per month (1–16) — ${SESSION_PRICE_DOLLARS}/session
        </label>
        <input
          id={`change-sessions-${tier}`}
          name="sessions"
          type="number"
          min={1}
          max={16}
          defaultValue={DEFAULT_SESSIONS}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
        />
        <p className="text-xs text-zinc-400">
          Up to 2 unused sessions carry over each month.
        </p>
      </div>
      <Button type="submit" className="w-full">
        {label}
      </Button>
    </form>
  );
}
