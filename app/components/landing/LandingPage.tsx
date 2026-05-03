import { cn } from "@/lib/utils";
import {
  CheckIcon,
  ClipboardListIcon,
  MessageSquareIcon,
  MicIcon,
  PlayCircleIcon,
  TrendingUpIcon,
} from "lucide-react";
import { SignInButton } from "./SignInButton";

const FEATURES = [
  {
    icon: ClipboardListIcon,
    title: "Diagnostic Pre-Test",
    description:
      "A full diagnostic before anything else. Results broken down by section, domain, and question type — not just a raw score.",
  },
  {
    icon: TrendingUpIcon,
    title: "Practice Tests & Analytics",
    description:
      "Score progression, domain trends, and time-per-question tracked across every attempt — automatically.",
  },
  {
    icon: PlayCircleIcon,
    title: "Video Library",
    description:
      "Curated lessons by a credentialed teacher. Browse by test, section, and domain — not algorithm-surfaced content.",
  },
  {
    icon: MessageSquareIcon,
    title: "Ask Your Tutor",
    description:
      "Async messaging any time. Every message is permanently recorded — uneditable by anyone, protecting both student and tutor.",
  },
  {
    icon: MicIcon,
    title: "AI Voice Tutor",
    description:
      "On-demand, 24/7 AI tutoring. The AI explains concepts aloud, guides reasoning, and never gives direct answers.",
  },
];

interface Tier {
  name: string;
  price: string;
  period: string;
  priceNote?: string;
  description: string;
  features: string[];
  cta: string;
  highlighted: boolean;
  badge?: string;
}

const TIERS: Tier[] = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    description: "See exactly where your student stands before spending a dime.",
    features: [
      "Full ACT or SAT diagnostic pre-test",
      "Section and domain breakdown",
      "Personalized gap analysis",
      "No credit card required",
    ],
    cta: "Take the Free Diagnostic",
    highlighted: false,
  },
  {
    name: "Core",
    price: "$20",
    period: "/ month",
    description: "The essentials — curated lessons and direct tutor access.",
    features: [
      "Everything in Free",
      "Video library by section and domain",
      "Async messaging with your tutor",
      "Progress analytics dashboard",
    ],
    cta: "Get Started",
    highlighted: false,
  },
  {
    name: "AI",
    price: "$35",
    period: "/ month",
    description: "On-demand AI tutoring, available 24/7.",
    features: [
      "Everything in Core",
      "AI Voice Tutor — unlimited sessions",
      "Teaching mode: guidance, not answers",
      "Full session transcripts saved",
    ],
    cta: "Get Started",
    highlighted: true,
    badge: "Most Popular",
  },
  {
    name: "Coach",
    price: "$30",
    period: "/ session per month",
    priceNote: "1–16 sessions/mo · unused sessions carry over",
    description: "Live 1:1 sessions with a credentialed tutor.",
    features: [
      "Everything in Core",
      "Live 1:1 video sessions via Teams",
      "Tutor arrives with your full data",
      "Scheduling, confirmations, reminders",
    ],
    cta: "Get Started",
    highlighted: false,
  },
  {
    name: "Premium",
    price: "$30",
    period: "/ session + $25/mo",
    priceNote: "AI Voice Tutor included — save $10 vs. AI tier",
    description: "The full ScoreLab experience.",
    features: [
      "Everything in Coach",
      "AI Voice Tutor ($25/mo — saves $10)",
      "1–16 sessions/mo with rollover",
      "Every feature on the platform",
    ],
    cta: "Get Started",
    highlighted: false,
    badge: "Best Value",
  },
];

const DIFFERENTIATORS = [
  {
    headline: "Built by a credentialed teacher",
    body: "The founder spent a decade in classrooms and district assessment roles before writing a line of ScoreLab. Every design decision reflects what effective instruction actually looks like — not what a pitch deck says it does.",
  },
  {
    headline: "Every answer is a data point",
    body: "Every practice test answer, every AI session, every tutor exchange is tracked. The analytics layer turns raw history into a clear picture of where the student stands and exactly what they need next.",
  },
  {
    headline: "Priced for real families",
    body: "Quality tutoring runs $80–$150/hour elsewhere. ScoreLab's live session tier starts at $30/session — with diagnostic, videos, messaging, and analytics already included. The free diagnostic alone tells you more than most platforms charge for.",
  },
];

export function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <span className="text-xl font-bold text-brand-navy">ScoreLab</span>
          <SignInButton className="rounded-lg border border-brand-teal px-4 py-2 text-sm font-medium text-brand-teal hover:bg-brand-teal hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-2">
            Sign In
          </SignInButton>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="bg-brand-navy py-20 sm:py-28 lg:py-36">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Raise your score.
              <br />
              See exactly why.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300 sm:text-xl">
              ScoreLab starts with a free diagnostic that maps exactly where
              your student stands. From there, every lesson, every session, and
              every practice test is targeted at the gaps that matter most.
            </p>
            <div className="mt-10">
              <SignInButton className="rounded-lg bg-brand-teal px-8 py-4 text-base font-semibold text-white hover:bg-[#0B7B70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy">
                Start Free — No Credit Card Required
              </SignInButton>
            </div>
            <p className="mt-4 text-sm text-slate-400">
              Free diagnostic included. Setup takes under 5 minutes.
            </p>
          </div>
        </section>

        {/* How it works */}
        <section
          aria-labelledby="how-it-works-heading"
          className="bg-white py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mb-14 text-center">
              <h2
                id="how-it-works-heading"
                className="text-3xl font-bold text-brand-navy sm:text-4xl"
              >
                Five ways ScoreLab teaches
              </h2>
              <p className="mt-4 text-lg text-slate-600">
                Not just content — a system. From first diagnostic to test day.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50 p-6"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-navy/10">
                    <Icon aria-hidden="true" className="h-5 w-5 text-brand-navy" />
                  </div>
                  <h3 className="font-semibold text-brand-navy">{title}</h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section
          aria-labelledby="pricing-heading"
          className="bg-slate-50 py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mb-14 text-center">
              <h2
                id="pricing-heading"
                className="text-3xl font-bold text-brand-navy sm:text-4xl"
              >
                Pricing for every family
              </h2>
              <p className="mt-4 text-lg text-slate-600">
                Start free. Upgrade when you&apos;re ready.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-5">
              {TIERS.map((tier) => (
                <div
                  key={tier.name}
                  className={cn(
                    "flex flex-col overflow-hidden rounded-xl border",
                    tier.highlighted
                      ? "border-brand-teal shadow-lg ring-2 ring-brand-teal"
                      : "border-slate-200"
                  )}
                >
                  {/* Card header */}
                  <div
                    className={cn(
                      "px-6 py-5",
                      tier.highlighted ? "bg-brand-teal" : "bg-white"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "text-sm font-bold uppercase tracking-wide",
                          tier.highlighted ? "text-white" : "text-brand-navy"
                        )}
                      >
                        {tier.name}
                      </span>
                      {tier.badge && (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium",
                            tier.highlighted
                              ? "bg-white/20 text-white"
                              : "bg-brand-navy/10 text-brand-navy"
                          )}
                        >
                          {tier.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span
                        className={cn(
                          "text-3xl font-bold",
                          tier.highlighted ? "text-white" : "text-brand-navy"
                        )}
                      >
                        {tier.price}
                      </span>
                      <span
                        className={cn(
                          "text-sm",
                          tier.highlighted ? "text-white/80" : "text-slate-500"
                        )}
                      >
                        {tier.period}
                      </span>
                    </div>
                    {tier.priceNote && (
                      <p
                        className={cn(
                          "mt-1 text-xs",
                          tier.highlighted ? "text-white/70" : "text-slate-500"
                        )}
                      >
                        {tier.priceNote}
                      </p>
                    )}
                  </div>

                  {/* Card body */}
                  <div className="flex flex-1 flex-col gap-5 bg-white px-6 py-5">
                    <p className="text-sm text-slate-600">{tier.description}</p>
                    <ul className="flex-1 space-y-2" aria-label={`${tier.name} features`}>
                      {tier.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex gap-2 text-sm text-slate-700"
                        >
                          <CheckIcon
                            aria-hidden="true"
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal"
                          />
                          {feature}
                        </li>
                      ))}
                    </ul>
                    <SignInButton
                      className={cn(
                        "w-full rounded-lg py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                        tier.highlighted
                          ? "bg-brand-teal text-white hover:bg-[#0B7B70] focus-visible:ring-brand-teal"
                          : "bg-brand-navy text-white hover:bg-[#162D4A] focus-visible:ring-brand-navy"
                      )}
                    >
                      {tier.cta}
                    </SignInButton>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Why ScoreLab */}
        <section
          aria-labelledby="why-heading"
          className="bg-white py-20 sm:py-24"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="mb-14 text-center">
              <h2
                id="why-heading"
                className="text-3xl font-bold text-brand-navy sm:text-4xl"
              >
                Why ScoreLab is different
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              {DIFFERENTIATORS.map(({ headline, body }) => (
                <div key={headline} className="flex flex-col gap-3">
                  <div
                    aria-hidden="true"
                    className="h-1 w-12 rounded-full bg-brand-teal"
                  />
                  <h3 className="text-lg font-semibold text-brand-navy">
                    {headline}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA Banner */}
        <section className="bg-brand-navy py-16">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="text-3xl font-bold text-white sm:text-4xl">
              Ready to see where your student actually stands?
            </h2>
            <p className="mt-4 text-slate-300">
              The diagnostic is free. No credit card, no commitment. Just data.
            </p>
            <div className="mt-8">
              <SignInButton className="rounded-lg bg-brand-teal px-8 py-4 text-base font-semibold text-white hover:bg-[#0B7B70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy">
                Start the Free Diagnostic
              </SignInButton>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <span className="text-lg font-bold text-white">ScoreLab</span>
            <p className="text-sm text-slate-400">
              &copy; {new Date().getFullYear()} ScoreLab. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
