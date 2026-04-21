# About — ScoreLab

---

## The Problem

Quality tutoring is priced out of reach for most families.

Private ACT/SAT tutoring runs $50–$150/hour from a qualified tutor — and the "qualified" part is often marketing, not credentials. Online platforms offer cheap content but no personalization, no feedback loop, and no human accountability. Students don't know where they stand before they start. Progress is invisible. Parents write checks without knowing if they're working.

The deeper problem: the tools don't talk to each other. A student might watch a YouTube walkthrough, take a Kaplan practice test, and exchange texts with a tutor — and none of it connects into a picture of where they actually are and what they actually need next.

---

## The Origin

ScoreLab was built from the inside out — by someone who has sat on both sides of every part of this problem.

As a K-5 teacher and district-level assessment specialist, the founder built and administered standardized tests district-wide, reduced assessment error rates from ~10–12 per quarter to near-zero, and built a student achievement prediction model that identified struggling students months before state scores arrived — at 88%+ per-student accuracy. He understands what data-driven instruction actually looks like in practice, not in a pitch deck.

As a software engineer, he built tools for enterprise data management, worked with APIs, authentication systems, cloud infrastructure, and CI/CD pipelines. He knows how to build things that are secure, scalable, and maintainable.

ScoreLab is what happens when those two disciplines converge: not a content library with a chat widget bolted on, but a system that treats every student interaction as data, uses that data to drive instruction, and delivers instruction through whatever channel the student needs at that moment.

---

## The User

**Primary: Parents**
Parents pay, manage their child's account, and track progress. They want to know their investment is working. They need clear, honest reporting — not a dashboard full of vanity metrics. They are the legal account owner for all users under 18 (COPPA compliance).

**Secondary: Students**
Students do the actual work. They take the tests, watch the videos, send the messages, and work with the tutor — whether human or AI. The product must be usable by a 14-year-old. Friction kills engagement.

**Tertiary: Tutors**
Initially just the founder. Eventually other vetted, credentialed tutors. They need a clear view of each student's diagnostic results and progress before every session. They respond to async messages, record video content, and conduct live sessions.

**Admin**
Full platform control: user management, content management, subscription management, billing oversight.

---

## The Solution

A full-loop tutoring platform. Not a content library. Not a booking tool. The whole thing — from diagnostic to progress reporting, across five delivery modes.

### Five Delivery Modes

**1. Diagnostic Pre-Test**
Before any subject's features unlock, the student takes a pre-test for each test or subject they are enrolled in. The parent selects the test(s) at sign-up (e.g., ACT, SAT); the student completes the diagnostic for each one. Results are broken down by domain (e.g., fractions, algebraic expressions, reading comprehension) and question type. The tutor gets a structured run-down of strengths and gaps. The student's learning path is informed by data, not guesswork.

**2. Practice Tests & Progress Analytics**
Students take practice tests throughout their time on the platform. Every answer is recorded. The system tracks score progression over time, performance by domain and question type, and emerging patterns. Parents and students see clear graphs. Tutors see the same data before every session.

**3. Video Library**
Tutors record walkthroughs of common question types, topics, and test strategies. Videos are always accessible to any active subscriber. Curated by a real teacher — not algorithm-surfaced content from the open web.

**4. Async Messaging**
Students submit questions; tutors respond. All messages are immutable — no editing, no deleting, ever, by anyone. This is a legal protection for both tutors and students. Every conversation is a permanent, searchable record.

**5. AI Voice Tutor**
On-demand, 24/7 tutoring session driven by AI. The AI reads problems and explanations aloud, walks through question types conversationally, and responds to student input — as though the student is on a call with a tutor. Powered by Claude (LLM reasoning) + TTS voice synthesis.

The AI Voice Tutor is a teaching tool, not an answer machine. If a student asks the AI to simply give them the answer, the AI redirects: it will not provide direct answers to practice questions. It will explain the concept, walk through the reasoning process, and guide the student to the answer themselves. This is not a constraint bolted on as a feature — it is a core principle of how the AI is prompted and how it behaves across every interaction.

**6. Live 1:1 Sessions**
Scheduled video calls between tutor and student via Microsoft Teams. The platform handles scheduling, confirmation, and reminders. The tutor arrives with the student's full diagnostic and progress data already loaded. V1 uses Teams links. Future versions may support in-house WebRTC calls.

### The Analytics Layer

Every student interaction on the platform — every answer, every session, every question asked — is instrumented. The analytics system aggregates this data into:

- Score progression over time (graph)
- Performance by domain and sub-domain
- Performance by question type
- Time-per-question trends
- Comparison to diagnostic baseline
- Tutor-facing session prep summary

This is what turns a tutoring service into a data-driven instruction system.

---

## Subscription Model

Tiers to be defined in detail during planning. High-level structure:

| Tier | Price | Includes |
|---|---|---|
| Free / Trial | Free | Diagnostic pre-test only — shows parents exactly what their child needs |
| Core | $20/mo | Video library + async messaging |
| AI | $35/mo | Core + AI Voice Tutor (on-demand sessions) |
| Coach | $30 × sessions/mo (1–16) | Live 1:1 sessions with a human tutor; unused sessions roll over one month |
| Premium | (Coach price) + $25/mo | Coach + AI Voice Tutor — AI addon saves $10 vs. buying AI tier separately |

All tiers include access to progress analytics once unlocked by completing the diagnostic.

---

## What Makes It Different

| Capability | Varsity Tutors / Wyzant | Khan Academy | Kaplan / Princeton Review | ScoreLab |
|---|---|---|---|---|
| Human tutoring | Yes (expensive) | No | Partial | Yes (affordable) |
| AI tutoring (voice) | No | No | No | **Yes** |
| Diagnostic → personalized path | No | Partial | Partial | **Yes** |
| Progress analytics by domain | No | Partial | No | **Yes** |
| Immutable messaging (safety) | No | N/A | N/A | **Yes** |
| Built by a credentialed teacher | Unknown | No | No | **Yes** |
| Video library (curated) | No | Yes | Yes | **Yes** |
| Affordable pricing | No | Free (no 1:1) | No | **Yes** |

The gap isn't one feature. It's the loop — diagnostic, instruction, analytics, repeat — at a price that doesn't require a second mortgage.

---

## Non-Goals (V1)

- **In-house video calling** — Teams only; WebRTC is a future upgrade
- **Mobile app** — web first; architecture is designed for the forklift
- **Subjects beyond ACT/SAT** — V1 is ACT/SAT only; the subject/test data model is designed to expand to other grades, subjects, and tracks (including a software development bootcamp track)
- **Tutors other than the founder** — multi-tutor support is in the data model but not the UI
- **Group sessions or peer tutoring**
- **Employer / institutional accounts** — consumer (parent/student) only in V1
- **Monetization beyond subscriptions** — no ads, no affiliate content

---

## MVP Scope

The smallest version that proves the full loop end to end:

1. Auth with COPPA-compliant DOB gate — under-18 users require a parent/guardian to complete sign-up; parent account is the legal owner of the student profile
2. Stripe subscription management (all tiers)
3. At sign-up, parent selects which test(s) the student is preparing for. Student completes the diagnostic pre-test for each selected test, covering all sections (ACT: Math, English, Reading, Science, Writing; SAT: Math, Reading/Writing). The available test list grows as the platform expands.
4. Diagnostic results dashboard — domain breakdown, question-type breakdown, strengths and gaps
5. Video library — tutor uploads, subscriber playback
6. Async messaging — student to tutor, immutable
7. Scheduling — Teams link generation + calendar integration
8. Progress tracking — score over time, domain breakdown, graphs
9. AI Voice Tutor — Claude + TTS, teaching-mode only (no answer-giving). If implementation complexity threatens the launch timeline, AI Voice Tutor moves to V1b — this is a judgment call made at that point, not a predetermined demotion.

---

## Engineering Philosophy

ScoreLab is built with the same discipline as any production system handling sensitive user data:

- **COPPA compliance is not a feature** — it is a constraint that shapes every data model, every auth flow, and every third-party integration decision from the first line of code
- **Every student interaction is data** — instrument everything from day one; the analytics layer is not bolted on later
- **Immutable messaging is enforced at the database layer** — not just the application layer; no UPDATE or DELETE is permitted on message records
- **Security is first-class** — user data, billing data, and chat history involving minors demand it
- **The architecture is designed for the mobile forklift** — API-first, shared TypeScript types, no logic in UI components
- **AI outputs are teaching tools, not answer keys** — the AI is constrained by its system prompt to guide students through reasoning rather than provide direct answers. If a student asks for the answer, the AI redirects to the process. This is architectural, not advisory.
- **AI is topic-locked** — the AI Voice Tutor is only permitted to engage on tutoring and academic subject matter. Any off-topic input (social questions, personal advice, games, current events, anything unrelated to the student's enrolled subjects) receives a consistent, friendly redirect: "I'm only able to help with your test prep and schoolwork." This guardrail is enforced in the system prompt and is not negotiable. It protects against three distinct risks: cost abuse (students running long off-topic sessions at platform expense), liability (a minor receiving inappropriate or harmful AI-generated content on non-academic topics), and brand integrity (ScoreLab is a tutoring tool, full stop). The topic restriction is defined per enrolled subject — the AI knows what the student is studying and stays within that scope.
- **Parent expectation-setting is part of the product** — during sign-up, parents are presented with a clear statement of the platform's learning philosophy: making mistakes on practice material is the mechanism of growth, not a problem to be avoided. Using the AI to get correct answers on practice tests produces correct practice scores and no improvement on test day. This message is shown during onboarding and is part of how the platform differentiates itself from tools that optimize for the appearance of learning rather than actual learning.
