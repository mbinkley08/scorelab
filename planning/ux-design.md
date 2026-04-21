# UX & Design — ScoreLab

---

## Design Principles

Five principles guide every UX decision on ScoreLab. When two options are in conflict, these resolve it.

1. **Progress is always visible.** A student should never wonder "am I getting better?" The dashboard leads with progress data, not navigation menus.
2. **Mistakes are reframed, not penalized.** Wrong answers in results UI are labeled "learning opportunity" — not "incorrect" or "wrong." Small language, intentional message.
3. **The AI tutor feels like a tutor, not a chatbot.** Clean conversation layout, audio plays automatically, the experience should feel like being on a call — not using a search engine.
4. **Parents need confidence, not complexity.** The parent view answers three questions: Is my kid working? Are they improving? What's coming up? Everything else is secondary.
5. **Subscription gates are never hostile.** When a gated feature is encountered, show what's available at the next tier and a clear upgrade path. No repeated interstitials. One clear moment, then get out of the way.

---

## User Personas

### Persona 1 — The Parent (Primary account owner)

**Who:** A parent of a high school junior or senior, ages 35–50. Their student is preparing for the ACT or SAT. They are paying for this service and are accountable for the outcome.

**Goals:**
- See that their investment is producing measurable improvement
- Trust that the platform is safe for their child (no inappropriate content, communications are monitored)
- Book sessions without friction
- Understand what their child needs to work on — without needing to understand test methodology

**Frustrations:**
- Expensive tutoring with no visibility into whether it's working
- Progress reports that are either nonexistent or full of jargon
- Platforms that make it hard to know if their child is actually using the product

**Primary tasks:** Sign up and pay, view progress dashboard, book live sessions, receive notifications

**Design implication:** Parent-facing pages are data-forward and clean. Numbers are large. Graphs are simple. The parent should be able to assess their child's status in under 30 seconds on the dashboard.

---

### Persona 2 — The Student (Primary content consumer)

**Who:** A high school student, ages 14–18. Preparing for standardized tests. Probably doing this because a parent signed them up, not purely by choice — but wants to succeed and doesn't want to feel stupid.

**Goals:**
- Understand what they got wrong and why
- Improve their score without feeling like they're back in a classroom
- Access help at any hour (AI tutor, videos)
- Not feel judged for wrong answers

**Frustrations:**
- "Educational software" that feels clunky and condescending
- Getting the answer marked wrong with no explanation
- Being forced to wait until the next tutoring session to get a question answered
- Interfaces designed for adults that don't work well on a phone

**Primary tasks:** Take diagnostic and practice tests, watch videos, use AI tutor, send messages to tutor

**Design implication:** Student-facing UI must feel like a modern consumer app, not a school portal. Clean, fast, mobile-first. Feedback on wrong answers is always paired with an explanation — never just a red X. The AI tutor input is prominent; getting help is never more than two taps away.

---

### Persona 3 — The Tutor

**Who:** Matt, initially. A credentialed teacher and software engineer who is both the product owner and the primary tutor. Future tutors will be vetted and onboarded.

**Goals:**
- Walk into every live session already knowing where the student is and what they need
- Respond to student messages efficiently without hunting through a cluttered UI
- Upload video content without a technical upload ritual

**Primary tasks:** Review student dashboards and session prep cards, respond to messages, upload and tag videos, confirm session bookings

**Design implication:** Tutor-facing UI is information-dense by design. The student roster and session prep card are the heart of the tutor experience. Data before a session is more important than any other feature. Tutor UI is desktop-first (tutors work at a desk).

---

## Key User Flows

### Flow 1 — Parent Sign-Up (Critical conversion path)

This is the most important flow on the platform. Every friction point here costs a subscriber.

```
1. Landing page — reads about ScoreLab, sees pricing
2. "Get Started" → Google OAuth sign-in
3. Date of birth entry (parent's DOB — COPPA gate)
4. Student profile creation: first name, date of birth, grade level
5. Test enrollment: select ACT, SAT, or both
6. Subscription tier selection (pricing page embedded in flow, not a separate page)
7. Stripe checkout (redirected to Stripe hosted page)
8. Return to dashboard — welcome state, prompt to take the diagnostic
```

**Target completion time:** Under 5 minutes from "Get Started" to dashboard.
**Drop-off risk points:** Step 6 (price reveal) and Step 7 (payment). Both must be framed clearly — no surprise charges, no confusing tier names.

---

### Flow 2 — Student Diagnostic Test

```
1. Dashboard → "Start your ACT diagnostic" (prominent CTA until completed)
2. Instructions screen: what to expect, time limits per section, "you can change answers before submitting"
3. Test delivery: one question at a time
   - Section header (Math, English, etc.)
   - Question number / total (e.g., "Question 12 of 60")
   - Progress bar
   - Question body + answer choices (large tap targets, keyboard-navigable)
   - "Previous" / "Next" navigation
   - Answer state persists in Redis — navigation back shows previously selected answer
4. Section end: "Review your answers before submitting this section"
   - Grid of question numbers; unanswered shown in amber, answered in green
   - Tap any number to return to that question
5. "Submit section" confirmation dialog
6. Continue to next section (or complete all sections)
7. Results dashboard:
   - Composite score
   - Section scores
   - Domain breakdown (which areas need the most work)
   - "Strongest area" / "Biggest opportunity" callouts
   - CTA: "Watch videos for [weakest domain]" and "Start AI tutoring on [weakest domain]"
```

---

### Flow 3 — AI Voice Tutor Session

```
1. Dashboard → "AI Tutor" (available to AI and Premium tiers)
2. Subject selector: which test / section to work on (pre-selected to weakest domain from diagnostic)
3. Session starts: brief "welcome" message from AI tutor reads aloud, introduces the session
4. Student types a question or request
5. AI responds:
   - Text appears in the conversation thread
   - Audio plays automatically (TTS)
   - Audio player is visible with pause/replay controls
6. Student reads/listens, then types their next message
7. Conversation continues; transcript is visible and scrollable
8. "End session" button (sticky, always visible) — confirms before ending
9. Session summary: topics covered, turns taken, suggestion for what to review next
```

**UX requirement:** The audio must play without the student needing to press play. The session should feel like a call, not like a podcast with a chat window. If the student is on mobile, the audio uses the device speaker by default (not earpiece mode).

---

### Flow 4 — Parent Views Progress

```
1. Dashboard → "Progress" tab (or progress cards visible on the main dashboard)
2. Progress page:
   - At the top: score trend line chart (composite score over time; each data point = one practice attempt)
   - Below: section score breakdown (current vs. diagnostic baseline)
   - Below: domain performance table (sorted by gap from target score)
   - Below: recent activity (last 5 sessions, messages, videos watched)
3. Parent can toggle between students if multiple student profiles exist
```

**Design requirement:** The progress page must be immediately readable without instructions. If a parent spends more than 10 seconds figuring out what the chart means, the chart is wrong.

---

### Flow 5 — Book a Live Session

```
1. Dashboard → "Schedule"
2. Calendar view showing available slots (set by tutor in the tutor dashboard)
3. Parent selects a slot
4. Confirmation screen: date/time, duration, student name, tier confirmation (Premium only)
5. "Confirm booking" → confirmation email to parent + tutor with Teams link
6. Session appears in "Upcoming" on the parent dashboard
7. 24-hour and 1-hour reminder emails sent automatically
```

---

## Design System

### Component Library

**shadcn/ui** — accessible, unstyled component primitives built on Radix UI. Components handle keyboard navigation, focus management, and ARIA attributes correctly by default. Styled with Tailwind CSS.

Why shadcn/ui over a fully styled library (MUI, Chakra):
- Full control over styling — no fighting a theme system
- Accessible primitives without building them from scratch
- Tailwind-native — no CSS-in-JS overhead
- Components are copied into the project, not installed as a black-box dependency — can be modified freely

### Tailwind Configuration

Design tokens defined once in `tailwind.config.ts`:

**Color palette:**
```
primary:    Deep navy (#1E3A5F) — trustworthy, academic without being stuffy
accent:     Teal (#0D9488) — energy and action; used for CTAs and highlights
success:    Green (#16A34A)
warning:    Amber (#D97706)
error:      Red (#DC2626)
neutral:    Slate scale — backgrounds, borders, text
```

**Typography:**
- Font family: Inter (Google Fonts) — the modern standard; clean, readable at all sizes
- Body: 16px base
- Headings: 1.25 scale ratio
- No custom font files — Inter via `next/font` (optimized, no layout shift)

**Spacing:** Tailwind's default 4px base scale. No custom spacing tokens needed in V1.

**Border radius:** `rounded-lg` (8px) as the default for cards and inputs. `rounded-full` for badges and status pills.

### Charts (Recharts)

All progress charts use Recharts — React-native, TypeScript-typed, lightweight.

| Chart type | Used for |
|---|---|
| Line chart | Score progression over time |
| Bar chart | Domain performance breakdown |
| Radial / gauge (future) | Score vs. target score |

Charts are always accompanied by a data table for screen reader accessibility. The table is visually hidden but present in the DOM.

### Icons

Lucide React — the shadcn/ui default icon set. Consistent stroke weight, tree-shakeable.

---

## Page Layouts

### Dashboard Layout

**Desktop:** Persistent left sidebar with navigation. Main content area. No top navigation bar (sidebar handles it).

**Mobile:** Bottom tab bar (5 items maximum: Home, Tests, Videos, Messages, AI Tutor). Sidebar is hidden on mobile.

Navigation items by role:
- **Parent/Student:** Dashboard, Tests, Progress, Videos, Messages, Schedule, AI Tutor (if subscribed)
- **Tutor:** Students, Messages, Content, Schedule
- **Admin:** Users, Subscriptions, Content, Metrics

### Test Delivery Layout

Full-screen focus mode. The persistent sidebar is hidden during active test delivery — nothing competes for attention.

Layout:
```
┌─────────────────────────────────────────────────┐
│  [Section Name]          Question 12 / 60       │
│  ████████████████░░░░░░░░  (progress bar)        │
├─────────────────────────────────────────────────┤
│                                                  │
│  Question body text                              │
│                                                  │
│  ○  A. Answer choice                             │
│  ○  B. Answer choice                             │
│  ○  C. Answer choice                             │
│  ○  D. Answer choice                             │
│                                                  │
├─────────────────────────────────────────────────┤
│  [← Previous]                    [Next →]        │
└─────────────────────────────────────────────────┘
```

Answer choices are large tap targets (minimum 44px height on mobile). Selected answer shows a filled radio with accent color. Keyboard: Tab navigates between choices, Space/Enter selects.

### AI Tutor Layout

Chat-style layout with audio player.

```
┌─────────────────────────────────────────────────┐
│  AI Tutor — ACT Math: Algebra         [End ✕]   │
├─────────────────────────────────────────────────┤
│                                                  │
│  [AI] Welcome! Let's work on algebra...         │
│       ▶ 0:12 ──────────────────── 0:24         │
│                                                  │
│  [You] How do I solve for x when...              │
│                                                  │
│  [AI] Great question. Let's break it down...    │
│       ▶ 0:00 ──────────────────── 0:31         │
│                                                  │
├─────────────────────────────────────────────────┤
│  Type your question...              [Send ↵]    │
└─────────────────────────────────────────────────┘
```

The audio player is inline with each AI message. Auto-plays on arrival. Student can pause, replay, or skip. Input is always at the bottom. On mobile, keyboard appearing pushes the input up (standard messaging behavior).

---

## Accessibility — WCAG 2.1 AA

WCAG 2.1 AA is the minimum compliance target. AAA requirements are aspirational but not enforced in V1.

### Required Controls

| Requirement | Implementation |
|---|---|
| Color contrast — normal text | Minimum 4.5:1 ratio (verified with Tailwind palette choices) |
| Color contrast — large text | Minimum 3:1 ratio |
| Keyboard navigation | All interactive elements reachable and operable via keyboard; tab order is logical |
| Focus indicators | Visible focus ring on all interactive elements (shadcn/ui default; never `outline: none` without a custom replacement) |
| Form labels | All inputs have associated `<label>` elements — never placeholder-only |
| Error messages | Associated with their input via `aria-describedby`; not identified by color alone |
| Images | Meaningful images have descriptive alt text; decorative images have `alt=""` |
| Charts | Data table alternative present in DOM for all charts (visually hidden, accessible to screen readers) |
| Audio content (TTS) | Full transcript available in the conversation thread — the audio is an enhancement, not the only delivery mechanism |
| Test delivery | Fully keyboard-navigable; answer selection and navigation work without a mouse |
| Motion | Animations and transitions respect `prefers-reduced-motion` |

### Testing Approach

- **Automated:** `axe-core` (via `@axe-core/react` in development) catches ~30% of WCAG violations automatically. Runs in development builds only — not in production.
- **Manual keyboard testing:** All critical flows (sign-up, diagnostic test, AI tutor, messaging) are manually tested via keyboard-only navigation before each phase launch.
- **Screen reader testing:** NVDA (Windows) tested on the dashboard, diagnostic test, and results pages before launch.

---

## Responsive Design

Mobile-first. Tailwind's responsive prefixes (`sm:`, `md:`, `lg:`) are the only breakpoint system used — no custom media queries.

| Breakpoint | Target device | Key layout changes |
|---|---|---|
| Default (< 640px) | Mobile phone | Bottom tab bar; single column; full-width cards |
| `sm` (640px+) | Large phone / small tablet | Minor spacing adjustments |
| `md` (768px+) | Tablet | Two-column layouts where appropriate |
| `lg` (1024px+) | Desktop / laptop | Sidebar navigation appears; multi-column dashboards |

**Non-negotiable mobile behaviors:**
- Test delivery works completely on a phone screen (no horizontal scroll)
- All tap targets ≥ 44px × 44px (Apple HIG, Google Material Design, and WCAG 2.5.5)
- Video playback uses Cloudflare Stream's responsive player (handles both platforms natively)

**iOS (Safari) specific:**
- Audio autoplay policy: iOS Safari requires a user gesture before audio can play programmatically. The send button counts as that gesture — audio should autoplay on the first AI response after the student sends a message. This must be tested on a real iPhone, not just assumed to work in a desktop browser emulator.
- Virtual keyboard pushes the AI tutor input field up — verify the input remains visible and the conversation thread scrolls correctly when the keyboard appears.

**Android (Chrome) specific:**
- Audio autoplay: Android Chrome is more permissive than iOS Safari and generally allows autoplay after the user has interacted with the page (which they have, by typing). However, behavior varies across Android versions and OEM skins — test on both a mid-range Android device and a Samsung device (Samsung Internet browser is still common on Samsung hardware and has its own rendering quirks).
- Back gesture/button: Android users expect the hardware/gesture back button to navigate within the app correctly. Next.js App Router handles browser history by default, but any custom navigation logic must respect it.
- Performance range: Android hardware varies far more than iOS. Test on a mid-range device (not just a flagship) — the test delivery engine and chart rendering must be responsive on modest hardware.
- Chrome on Android vs. Samsung Internet: verify the AI tutor audio playback and video library work on Samsung Internet as a secondary browser target.

---

## Empty States & Loading States

Every page that fetches data has three states designed: loading, empty, and populated.

**Loading:** Skeleton loaders (shadcn/ui `Skeleton` component) that match the shape of the loaded content. No full-page spinners.

**Empty states:** Descriptive and actionable. Never just "No data found."
- Dashboard before diagnostic: "Start your diagnostic to unlock your personalized plan" + CTA
- Video library before subscription: locked state with upgrade CTA
- Messages with no messages: "Send your first question to your tutor"
- Progress before first practice test: "Complete a practice test to see your progress over time"

**Error states:** Clear message, suggested next action, and a way to retry. Never just "Something went wrong."

---

## Subscription / Pricing Page Notes

### PREMIUM tier — emphasize the AI savings

When displaying PREMIUM on the pricing/tier selection page, always call out that AI is included for only $25 (vs. $35 standalone). The framing should make the value obvious at a glance:

> **PREMIUM** — Everything in COACH, plus AI Voice Tutor for just $25/mo more (save $10 vs. buying separately)

The $25 AI add-on price and the $10 savings figure should be visually prominent — not buried in a feature list. A parent comparing COACH ($150/mo default) to PREMIUM ($175/mo default) should immediately understand they're getting the AI tutor for $10 less than it costs standalone.

### COACH and PREMIUM — session count selector

The session count selector (1–16 sessions/month) should be a prominent part of the tier card, not a post-checkout setting. The parent should see the price update in real time as they adjust the slider or stepper. Default to 5 sessions. Display the per-month total price clearly as the count changes.

Rollover note (shown near the selector): *"Unused sessions carry over for up to one month."*
