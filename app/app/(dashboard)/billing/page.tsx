import { requireAuthenticatedUser, getUserSubscription } from "@/lib/dal";
import { createCheckoutSession } from "./actions";
import {
  TIER_LABELS,
  DEFAULT_SESSIONS,
  SESSION_PRICE_DOLLARS,
  PREMIUM_AI_ADDON_DOLLARS,
} from "@/lib/subscription";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function BillingPage() {
  await requireAuthenticatedUser();
  const subscription = await getUserSubscription();
  const currentTier = subscription?.tier ?? "FREE";

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-2 text-2xl font-semibold text-zinc-900">
          Choose your plan
        </h1>
        <p className="mb-10 text-sm text-zinc-500">
          Current plan:{" "}
          <span className="font-medium text-zinc-700">
            {TIER_LABELS[currentTier]}
          </span>
        </p>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* FREE */}
          <TierCard
            name="Free"
            price="$0"
            description="Diagnostic pre-test only — see exactly where your student needs work."
            features={["Diagnostic pre-test", "Results by domain and question type"]}
            current={currentTier === "FREE"}
            disabled
          />

          {/* CORE */}
          <TierCard
            name="Core"
            price="$20/mo"
            description="Everything you need to study and communicate with your tutor."
            features={["Video library", "Async messaging with tutor", "Progress analytics"]}
            current={currentTier === "CORE"}
            action={
              currentTier !== "CORE" ? (
                <CheckoutButton tier="CORE" label="Upgrade to Core" />
              ) : null
            }
          />

          {/* AI */}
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
                <CheckoutButton tier="AI" label="Upgrade to AI" />
              ) : null
            }
          />

          {/* COACH */}
          <TierCard
            name="Coach"
            price={`$${SESSION_PRICE_DOLLARS}/session`}
            description="Core, plus live 1:1 sessions with your tutor. No AI — just human coaching."
            features={[
              "Everything in Core",
              "Live 1:1 sessions with tutor",
              "Sessions carry over for up to 1 month",
            ]}
            current={currentTier === "COACH"}
            action={
              currentTier !== "COACH" ? (
                <SessionCheckoutForm tier="COACH" label="Get Coach" />
              ) : null
            }
          />

          {/* PREMIUM */}
          <TierCard
            name="Premium"
            price={`$${PREMIUM_AI_ADDON_DOLLARS} + $${SESSION_PRICE_DOLLARS}/session`}
            description="Everything — Core, AI Voice Tutor, and live 1:1 sessions."
            highlight="AI Voice Tutor included for just $25/mo — save $10 vs. AI plan alone"
            features={[
              "Everything in Core",
              "AI Voice Tutor for only $25/mo (save $10)",
              "Live 1:1 sessions with tutor",
              "Sessions carry over for up to 1 month",
            ]}
            current={currentTier === "PREMIUM"}
            action={
              currentTier !== "PREMIUM" ? (
                <SessionCheckoutForm tier="PREMIUM" label="Get Premium" />
              ) : null
            }
          />
        </div>
      </div>
    </div>
  );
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

function CheckoutButton({ tier, label }: { tier: string; label: string }) {
  return (
    <form action={createCheckoutSession}>
      <input type="hidden" name="tier" value={tier} />
      <Button type="submit" className="w-full">
        {label}
      </Button>
    </form>
  );
}

function SessionCheckoutForm({ tier, label }: { tier: string; label: string }) {
  return (
    <form action={createCheckoutSession} className="flex flex-col gap-3">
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
          Unused sessions carry over for up to 1 month.
        </p>
      </div>
      <Button type="submit" className="w-full">
        {label}
      </Button>
    </form>
  );
}
