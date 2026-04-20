# Launch — ScoreLab

---

## Overview

Launch is not a single moment — it is a gate. Every item in the pre-launch checklist must be verified before Stripe goes into live mode and before any user who isn't you creates an account. This document is the final checkpoint before real users, real money, and real student data enter the system.

The deployment plan covers the actual go-live sequence. The post-launch monitoring plan covers what to watch in the first 90 days.

---

## Pre-Launch Checklist

Work through these sections in order. Legal and infrastructure must be complete before any feature verification begins. Do not start verifying features on a system that isn't legally and technically ready.

### Legal (Gates Everything Else)

- [ ] Florida business registration complete — LLC active on sunbiz.org
- [ ] Federal EIN obtained from IRS
- [ ] Stripe account upgraded to business entity (not personal)
- [ ] Florida sales tax obligation determined with a CPA — configured in Stripe Tax if applicable
- [ ] Terms of Service drafted, attorney-reviewed, and published at `scorelab.com/terms`
- [ ] Privacy Policy drafted, attorney-reviewed, and published at `scorelab.com/privacy`
- [ ] COPPA privacy notice included in Privacy Policy (dedicated children's data section)
- [ ] DMCA agent registered with U.S. Copyright Office; takedown procedure published at `scorelab.com/dmca`
- [ ] Accessibility statement published at `scorelab.com/accessibility`
- [ ] All question bank content is original or properly licensed — no verbatim reproduction of copyrighted ACT/SAT material

### Infrastructure

- [ ] Production AWS infrastructure fully provisioned via Terraform (all resources in `infra/`)
- [ ] All secrets in AWS Secrets Manager; no secrets in code, Docker images, or environment files in production
- [ ] Vercel production environment live; `scorelab.com` pointed to Vercel
- [ ] `ai.scorelab.com` pointed to ALB; Python service reachable and health check returns 200
- [ ] HTTPS working on all public endpoints — ACM certificate issued and active
- [ ] HSTS header active on production
- [ ] RDS PostgreSQL production instance running; automated backups enabled; PITR enabled
- [ ] Prisma migrations applied to production database (`prisma migrate deploy` run and successful)
- [ ] ElastiCache Redis running and reachable from ECS task
- [ ] ECS task for Python service running; desired count matches running count
- [ ] CloudFront distribution active; static assets served from CDN
- [ ] Cloudflare Stream account active; at least one test video uploaded and playable
- [ ] Docker Compose verified to match production configuration (no local-only divergences)

### Security

- [ ] OWASP Top 10 review complete; all high and critical severity findings resolved
- [ ] COPPA compliance audit complete: DOB gate, parent account model, data minimization, deletion flow
- [ ] IAM least-privilege audit: each service role grants only what it needs
- [ ] Secrets audit: `git log` and `git grep` confirm no secrets have ever been committed to the repo
- [ ] Dependency scan clean: no high-severity CVEs in npm or pip packages
- [ ] Security headers verified on production: CSP, X-Frame-Options, X-Content-Type-Options, HSTS, Referrer-Policy, Permissions-Policy
- [ ] Immutability enforcement tested in production: attempt UPDATE and DELETE on `messages` and `studentAnswers` — both must throw
- [ ] Stripe webhook signature verification confirmed working with live Stripe secret
- [ ] Internal API key confirmed working between Vercel (Next.js) and ECS (Python service)
- [ ] Rate limiting verified: AI session daily limit enforced in production Redis

### Minimum Content Requirements

The platform cannot launch with an empty question bank. These are the minimum content requirements for a usable first experience:

| Test | Section | Minimum questions | Covers |
|---|---|---|---|
| ACT | Math | 30 | All domains (Pre-Algebra, Algebra, Geometry, Statistics, Trigonometry) |
| ACT | English | 30 | All domains (Punctuation, Grammar, Sentence Structure, Style) |
| ACT | Reading | 20 | All passage types (Literary Narrative, Social Science, Humanities, Natural Science) |
| ACT | Science | 20 | All formats (Data Representation, Research Summaries, Conflicting Viewpoints) |
| SAT | Math | 25 | All domains (Algebra, Advanced Math, Problem Solving, Geometry) |
| SAT | Reading/Writing | 25 | All domains (Craft and Structure, Information and Ideas, Standard English Conventions) |

These minimums produce a meaningful diagnostic that covers all domains. Full test-length practice tests are a post-launch content goal.

- [ ] ACT Math: minimum 30 questions seeded, all domains covered
- [ ] ACT English: minimum 30 questions seeded, all domains covered
- [ ] ACT Reading: minimum 20 questions seeded, all passage types covered
- [ ] ACT Science: minimum 20 questions seeded, all formats covered
- [ ] SAT Math: minimum 25 questions seeded, all domains covered
- [ ] SAT Reading/Writing: minimum 25 questions seeded, all domains covered
- [ ] Each question has an explanation written (required for teaching-mode AI and results display)

### Video Content

- [ ] At least 1 orientation video uploaded (what to expect from ScoreLab — for new students)
- [ ] At least 1 video per ACT section (6 videos minimum: Math, English, Reading, Science, Writing intro, general test-taking strategies)
- [ ] At least 1 video per SAT section (2 videos minimum: Math, Reading/Writing)
- [ ] All videos tagged with correct test/section/domain in the CMS
- [ ] All videos playable in Cloudflare Stream; signed URL generation verified

### Features — End-to-End Verification

Complete each flow manually on production before checking it off. Staging verification is not sufficient — production has different secrets, different DNS, and live Stripe mode.

**Auth & Accounts**
- [ ] Parent sign-up via Google OAuth completes successfully
- [ ] DOB gate: entering a DOB under 18 shows redirect message; no account created
- [ ] Student profile created and linked to parent account
- [ ] Test enrollment selection works; at least one test enrolled
- [ ] Parent can log out and log back in; session restored correctly

**Billing**
- [ ] Stripe in live mode (STRIPE_SECRET_KEY is live key, not test key)
- [ ] Free tier: account created with no payment — correct features accessible
- [ ] Core tier: Stripe checkout completes; subscription active in DB; video library accessible
- [ ] AI tier: Stripe checkout completes; AI tutor accessible
- [ ] Premium tier: Stripe checkout completes; scheduling accessible
- [ ] Subscription canceled via Stripe dashboard: webhook received; tier reverted to Free in DB
- [ ] Payment failure simulation: past-due status correctly applied

**Assessment**
- [ ] Diagnostic test loads and delivers questions correctly
- [ ] Answers saved to Redis during test; navigation back shows previously selected answer
- [ ] Answer changed before submission; changed answer reflected in results
- [ ] Test submitted; Redis key deleted; all answers written to PostgreSQL in single transaction
- [ ] Results dashboard shows correct section scores, domain breakdown, and explanations
- [ ] Tutor can view student results from the tutor dashboard

**Content & Communication**
- [ ] Video library loads; videos gated correctly by subscription tier
- [ ] Video plays via Cloudflare Stream signed URL; signed URL expires after 1 hour
- [ ] Async message sent by student; appears in thread; tutor notified via email
- [ ] Tutor responds; student notified via email; response appears in thread
- [ ] Attempt to edit a message via the API: rejected by Prisma middleware
- [ ] Attempt to delete a message via the API: rejected by Prisma middleware

**Scheduling**
- [ ] Available slots configured in tutor dashboard
- [ ] Parent books a slot; confirmation email sent to parent and tutor with Teams link
- [ ] 24-hour reminder email fires correctly (verify in staging with shortened window)
- [ ] Session appears in "Upcoming" on parent dashboard

**AI Voice Tutor**
- [ ] AI tier user starts a session
- [ ] Student sends an on-topic message; receives text and audio response
- [ ] Off-topic input: receives topic-lock redirect; `topicLockTriggered = true` in DB
- [ ] Direct answer request: receives teaching-mode redirect
- [ ] Session cost logged in `aiSessions` table; token counts accurate
- [ ] Daily rate limit enforced: after limit is hit, session start returns correct limit message
- [ ] Session transcript stored in `aiSessionMessages` after session ends

**Analytics**
- [ ] Progress page loads after second practice test; score progression chart renders correctly
- [ ] Domain breakdown chart renders with correct data
- [ ] Parent can view student progress from parent account
- [ ] Tutor can view student progress from tutor dashboard

**Admin**
- [ ] Admin can view user list with subscription tiers
- [ ] Admin can manually update a subscription tier (for support purposes)
- [ ] Platform metrics page loads with correct counts

### Monitoring

- [ ] All CloudWatch alarms configured per `monitoring-observability.md`
- [ ] Betterstack uptime monitoring active; test alert fires and is received
- [ ] Sentry active for both Next.js and Python service; test error fires and appears in Sentry
- [ ] AI daily cost alarm threshold set; test it by manually adjusting the threshold temporarily
- [ ] EU user count metric emitting correctly; both threshold alarms configured
- [ ] Structured logs flowing to CloudWatch Log Groups for both services
- [ ] Admin dashboard metrics loading correctly

### Documentation & Support

- [ ] All runbooks in `planning/runbooks/` written and reviewed
- [ ] Help pages published (`/help/*`)
- [ ] Root README accurate and up to date
- [ ] Service READMEs accurate and up to date
- [ ] `support@scorelab.com` email active and monitored
- [ ] `privacy@scorelab.com` email active and monitored
- [ ] All planning docs updated to reflect final implementation (no stale sections)

---

## Deployment Plan

Execute in this order. Do not skip steps.

**Step 1 — Pre-deployment backup**
Take a manual RDS snapshot before any production changes. Record the snapshot ARN.

**Step 2 — Final Terraform apply**
```
terraform apply -var-file=environments/production.tfvars
```
Verify all resources healthy in AWS console after apply.

**Step 3 — Database migrations**
```
npx prisma migrate deploy
```
Verify migration log shows all migrations applied successfully.

**Step 4 — Seed production data**
Run the question bank seed script against production database. Verify question counts per section in the admin dashboard.

**Step 5 — Switch Stripe to live mode**
In Vercel production environment variables:
- Replace `STRIPE_SECRET_KEY` with the live secret key
- Replace `STRIPE_WEBHOOK_SECRET` with the live webhook secret
- Update Stripe dashboard webhook endpoint to `https://scorelab.com/api/stripe/webhook`
- Verify a test subscription flow with a real card

**Step 6 — DNS cutover**
Point `scorelab.com` to Vercel per Vercel's DNS configuration guide. Point `ai.scorelab.com` to the ALB. DNS propagation typically takes 15 minutes to 2 hours, up to 48 hours in worst case.

**Step 7 — Verify production end-to-end**
Complete the full parent sign-up → student profile → subscription purchase → diagnostic test flow using a real account on production. Verify everything works with live DNS, live Stripe, and production data.

**Step 8 — Activate monitoring**
Confirm Betterstack uptime checks are pointing to production URLs and alerts are live.

**Step 9 — Soft launch**
Invite a small group of beta users (personal network, family, trusted contacts) before public announcement. Monitor for 48 hours. Fix any issues found before broader announcement.

**Step 10 — Public announcement**
Only after soft launch is stable. See go-to-market section below.

---

## User Onboarding Flow

The first-time experience determines whether a user stays. Every step below has been designed; nothing is left to "figure it out."

```
1. Landing page — clear value proposition, pricing visible, "Get Started" CTA prominent
2. Google sign-in — one click; no forms
3. DOB gate — if triggered: "Your parent or guardian needs to complete sign-up"
4. Student profile creation — first name, DOB, grade level; minimal friction
5. Test enrollment — select ACT, SAT, or both; brief description of each
6. Subscription selection — pricing page embedded in the flow; default highlights AI tier
7. Stripe checkout — redirect; return to dashboard on success
8. Expectation-setting screen (shown once, on first post-payment login):
   "A quick word before you start..."
   - Making mistakes on practice tests is how you improve on the real test
   - The AI tutor will guide you through problems — it won't just give you answers
   - Your tutor reviews your results before every session
   - Any questions? Message your tutor anytime.
   [Get started →]
9. Dashboard — prominent CTA: "Start your [ACT/SAT] diagnostic"
```

### Key Onboarding Metrics to Track (First 30 Days)

| Metric | What it tells you |
|---|---|
| Sign-up completion rate (step 1 → step 7) | Where users are dropping off in the flow |
| Diagnostic completion rate (started vs. submitted) | Whether the test UX is working |
| Time from sign-up to first diagnostic start | How quickly users engage with the core product |
| Subscription conversion rate (Free → paid) | How compelling the value proposition is |
| Day-7 retention (still active after 7 days) | Whether users are finding ongoing value |

---

## Go-to-Market

ScoreLab V1 is a local and personal-network launch. There is no advertising budget and no SEO authority yet. The go-to-market strategy is built on trust and credibility, not reach.

### Phase 1 — Personal Network (Pre-launch to Month 1)

- Direct outreach to parents in the Ocala/Marion County community with high school students preparing for ACT/SAT
- Leverage the teaching network — former colleagues, school administrators, parent-teacher organization contacts
- Tutoring directory listings: Care.com, Tutor.com tutor profiles, Wyzant (list ScoreLab as the platform)
- Facebook Groups: Marion County and Ocala parent groups

### Phase 2 — Credibility Building (Month 1–3)

- Collect testimonials from early users (with permission) — parents who saw score improvement
- Create content around ACT/SAT preparation — blog posts or short videos; these also begin building SEO over time
- LinkedIn presence: post about the platform's engineering and educational approach; positions it for both tutoring clients and potential employers reviewing the portfolio

### Phase 3 — Expansion (Month 3+)

- Broaden tutoring directory listings nationally
- Consider Google Ads targeting ACT/SAT prep in Central Florida (test small budget)
- Referral program: existing subscribers get a discount for referring a new subscriber

### What ScoreLab Does Not Do at Launch

- No paid social media advertising
- No influencer partnerships
- No outreach to schools as an institutional client (FERPA complexity)
- No aggressive SEO content farm

---

## Post-Launch Monitoring Plan

### Week 1 — Watch Everything

Every alarm is treated as worth investigating. The first week reveals configuration issues, edge cases in user flows, and unexpected usage patterns that testing never surfaced.

Daily checks:
- CloudWatch dashboard: error rates, response times, ECS task health
- Sentry: any new error types
- Betterstack: uptime status
- AI session cost: running total vs. projected
- New sign-ups: how many, which tier, did they complete the diagnostic

### Month 1 Retrospective

At the end of the first month, review:

| Question | Data source |
|---|---|
| Where are users dropping off in onboarding? | Sign-up funnel analytics |
| Are users completing the diagnostic? | `testAttempts` table — COMPLETED vs. ABANDONED |
| Which features are being used? Which aren't? | Video views, message count, AI session count, sessions booked |
| What are users asking about in messages? | Message content (thematic review) |
| Any security or abuse patterns? | Topic-lock logs, rate limit hits, anomalous AI usage |
| Is the AI cost tracking with projections? | `aiSessions` cost totals vs. `costs-budget.md` projections |
| What broke that monitoring didn't catch? | Sentry + user-reported issues |

### Month 2–3 — Stabilize and Iterate

By Month 2, the platform should be stable enough to shift from "keep it running" to "make it better." Priorities informed by Month 1 data:

- Fix the highest-friction points in the onboarding flow
- Expand the question bank based on which domains students are struggling with most
- Add video content for the most-viewed domains
- Begin building toward the next content expansion (additional practice tests, more video coverage)

### 90-Day Checkpoint

At 90 days, run a formal review against the launch goals:

- [ ] Platform has been stable (no P1 incidents unresolved for more than 2 hours)
- [ ] At least [N] paying subscribers on Core tier or above
- [ ] At least [N] diagnostic tests completed
- [ ] First subscription renewals processed successfully (no payment failures from misconfiguration)
- [ ] No COPPA compliance issues identified
- [ ] EU user count below GDPR threshold
- [ ] All Phase 5 runbooks have been verified (at least read through, ideally tested)

If the 90-day checkpoint passes cleanly, the platform is operationally mature. Begin planning V2 features.
