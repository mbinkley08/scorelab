# Legal & Compliance — ScoreLab

---

## Overview

ScoreLab operates at the intersection of three high-sensitivity legal domains: children's privacy (COPPA), financial transactions (Stripe, subscriptions), and educational services. This document tracks what is legally required, what we've decided to do, and when each item must be completed before going live.

**This document does not constitute legal advice.** Before launch, a Florida-licensed attorney should review the Terms of Service and Privacy Policy. Before collecting money, a CPA should confirm Florida sales tax obligations.

---

## Pre-Launch Legal Checklist

These items block going live. Nothing in this list is optional.

| Item | Required before | Status |
|---|---|---|
| Florida business registration (sunbiz.org) | Stripe live mode enabled | Not started |
| Federal EIN obtained | Stripe live mode enabled | Not started |
| Privacy Policy published at /privacy | Any user data collected | Not started |
| Terms of Service published at /terms | Sign-up goes live | Not started |
| COPPA privacy notice for children's data | Any student profile created | Not started |
| DMCA agent registered with U.S. Copyright Office | Video uploads go live | Not started |
| Attorney review of ToS and Privacy Policy | Launch | Not started |
| Florida sales tax determination | Stripe live mode enabled | Not started |

---

## Business Registration

### Florida (sunbiz.org)

Before the platform collects any real payments, the business must be registered with the Florida Division of Corporations at **sunbiz.org**.

- Register as an LLC (recommended for liability protection) or other entity type
- Processing time: approximately 1–2 weeks for standard filing; 1–3 business days for expedited
- Annual report required each year to maintain active status
- Cost: ~$125 filing fee for an LLC

**Do this before Phase 0 Stripe live mode goes live.** Stripe requires a legal business entity to process real payments. Test mode works without it; live mode does not.

### Federal EIN

An Employer Identification Number (EIN) is required by Stripe for business accounts and for tax reporting. Obtain from the IRS at **irs.gov** after the Florida LLC is formed.

- Free to obtain; immediate issuance via the IRS online application
- Required on Stripe's business verification form
- Required for any 1099 filings if future tutors are paid as contractors

### Florida Sales Tax on Digital Services

Florida's Department of Revenue has evolving guidance on sales tax for SaaS and digital subscription services. Some digital services are taxable in Florida; others are not. The classification depends on whether the service is considered a "communication service" or a "data processing service."

**Action required:** Consult a Florida CPA or tax attorney before going live to determine whether ScoreLab subscriptions are subject to Florida sales tax. If they are, Stripe Tax can be configured to calculate and collect it automatically.

Do not assume subscriptions are exempt without a professional determination.

---

## COPPA — Children's Online Privacy Protection Act

### What It Requires

COPPA applies to online services that collect personal information from children under 13. Key requirements:
1. Post a privacy policy that clearly describes data collection practices for children
2. Obtain verifiable parental consent before collecting any PII from a child under 13
3. Allow parents to review, correct, and delete their child's data
4. Do not condition participation on providing more information than necessary
5. Maintain reasonable security for children's data

### Our Approach (More Protective Than Required)

ScoreLab gates at age 18 — not 13. Any user under 18 requires a parent account as the legal owner. This decision:
- Completely covers the COPPA requirement (all under-13 users have a parent account owner)
- Eliminates ambiguity for the 13–17 range (teenagers whose data we would still need to handle carefully)
- Simplifies the legal structure: the parent is always the account holder, the consent giver, and the billing party
- Reduces liability: no independent minor accounts at any age

### What This Means Operationally

- The DOB gate must be implemented correctly: server-side age calculation from submitted DOB, not client-side
- Under-18 users who attempt to sign up independently see a redirect message; no account is created, no data is stored
- Parent consent is documented at sign-up (ToS acceptance + explicit acknowledgment that they are creating an account for a minor)
- Parents can request review, correction, or deletion of all student data at any time via a documented process (email request to the privacy contact address)
- Data minimization for student profiles: see `data.md` for what is and is not collected

### COPPA Privacy Notice Requirements

The Privacy Policy must include a dedicated section for children's data that covers:
- What personal information is collected from or about children
- How the information is used
- Whether and how the information is disclosed to third parties
- The parent's right to review, correct, and delete the child's information
- The parent's right to refuse further collection of the child's information
- Contact information for submitting parental rights requests

---

## Terms of Service

The ToS is a legally binding agreement between ScoreLab and the user (parent). Key sections required:

### Eligibility
- Users must be 18 or older to create an account
- By creating an account, users confirm they are 18+ and are creating the account on behalf of any minor student profiles

### Subscriptions & Billing
- Description of each subscription tier and what it includes
- Billing cycle (monthly)
- Cancellation policy: users may cancel at any time; access continues until the end of the current billing period; no prorated refunds for partial periods
- Refund policy: first-time subscribers may request a full refund within 7 days of the first charge if they are unsatisfied; no refunds after 7 days
- Price change notice: 30 days advance notice before any price increase

### Acceptable Use
What users may not do:
- Share account credentials or subscription access with non-subscribers
- Use the platform for any purpose other than educational test preparation
- Attempt to circumvent subscription gating, rate limits, or AI guardrails
- Use the AI tutor to generate content for purposes other than learning (academic dishonesty for real assignments is a violation)
- Harass, threaten, or send inappropriate messages to tutors or other users

### Tutor Conduct
- Tutors agree to maintain professional conduct in all communications
- Tutors acknowledge that all messages are permanently recorded and uneditable
- Tutors are responsible for the accuracy of content they upload to the video library

### AI Tutor Disclosure
- The AI Voice Tutor is an artificial intelligence system, not a human tutor
- AI responses are generated and may contain errors; they are educational guidance, not guaranteed correct answers
- ScoreLab does not guarantee any specific score improvement as a result of using the AI tutor
- Users acknowledge the AI is constrained to educational topics and will redirect off-topic requests

### Immutable Messaging Acknowledgment
- Users acknowledge that all messages sent through the platform are permanently stored
- Messages cannot be edited or deleted by the sender, the recipient, or ScoreLab
- This policy exists to protect both tutors and students and to maintain an honest record of all communications

### Intellectual Property
- Video content uploaded by tutors remains the intellectual property of the tutor
- By uploading content, tutors grant ScoreLab a non-exclusive license to display the content to subscribers
- Students do not acquire any rights to platform content by accessing it

### Limitation of Liability
- Standard limitation clause: ScoreLab's liability is limited to the amount paid in the last 3 months
- No liability for score outcomes, test results, or academic performance
- No liability for third-party service outages (Google, Stripe, Cloudflare, Microsoft Teams)

### Governing Law & Dispute Resolution
- Governing law: State of Florida
- Disputes resolved by binding arbitration (not class action) — standard consumer SaaS clause
- Arbitration seat: Ocala, Florida

### Modifications
- ScoreLab may update the ToS with 30 days notice
- Continued use after notice constitutes acceptance

---

## Privacy Policy

The Privacy Policy must be published at `scorelab.com/privacy` before any user data is collected. Key sections:

### Information We Collect

| Data | Source | Purpose |
|---|---|---|
| Email address, name | Parent account creation via Google OAuth | Account management, communications |
| Student first name, date of birth, grade level | Parent during sign-up | Service delivery, COPPA compliance |
| Test answers and scores | Student during platform use | Service delivery, progress analytics |
| AI session transcripts | Student during AI tutor sessions | Service delivery, safety monitoring |
| Message content | Student and tutor during messaging | Service delivery, safety record |
| Payment information | Stripe (we never see card data) | Subscription billing |
| Usage data (pages visited, features used) | Automated collection | Platform improvement |

### Third Parties We Share Data With

| Third party | Data shared | Purpose |
|---|---|---|
| Google (OAuth) | Email, name | Authentication only |
| Stripe | Billing info, subscription status | Payment processing |
| Anthropic | AI session messages (anonymized) | AI tutor response generation |
| OpenAI | AI response text | TTS voice synthesis |
| Cloudflare | Video content | Video storage and delivery |
| AWS | All application data | Hosting infrastructure |
| Sentry | Error logs (no PII per scrubbing rules) | Error tracking |

We do not sell personal information. We do not share personal information with advertising networks.

### Children's Privacy (COPPA Section)
Dedicated section as required by COPPA — see COPPA section above for required contents.

### Data Retention
- Active account data: retained for the duration of the subscription plus 90 days
- Financial records: 7 years (standard accounting requirement)
- Message history: retained indefinitely (legal protection for tutors and students)
- AI session transcripts: 1 year, then purged unless a hold is active
- Deleted account data: purged within 30 days of deletion request (except financial records)

### User Rights
- **Access:** Parents may request a copy of all data held for their account and student profiles
- **Correction:** Parents may correct inaccurate data (name, grade level, etc.)
- **Deletion:** Parents may request deletion of all data; see deletion procedure in `data.md`
- **Portability:** Parents may request an export of student test results and progress data in CSV format
- Requests are processed within 30 days; submitted to [privacy contact email]

### California Residents (CCPA)
ScoreLab does not sell personal information. California residents have the right to know what information is collected and to request deletion. Submit requests to [privacy contact email].

### Contact
All privacy-related requests and questions: [privacy@scorelab.com or equivalent]

---

## Cookie Policy

ScoreLab uses only necessary cookies. No advertising cookies, no third-party tracking cookies.

| Cookie | Type | Purpose | Consent required |
|---|---|---|---|
| `next-auth.session-token` | httpOnly, Secure | Authentication session | No — strictly necessary |
| `next-auth.csrf-token` | httpOnly | CSRF protection | No — strictly necessary |
| Stripe cookies (if loaded) | Third-party, Secure | Fraud prevention for payments | No — strictly necessary for checkout |

Because only strictly necessary cookies are used, a cookie consent banner is not legally required under GDPR or CCPA. The cookie usage is disclosed in the Privacy Policy. If analytics cookies are added in the future, consent must be obtained before setting them.

---

## DMCA Compliance

ScoreLab hosts user-uploaded video content (tutor recordings). As a content host, DMCA safe harbor protection (Section 512) applies if:

1. A DMCA agent is registered with the U.S. Copyright Office
2. A takedown procedure is posted and followed

**Required before video uploads go live:**
- Register a DMCA agent at copyright.gov (one-time registration, $6 fee, renewed every 3 years)
- Post a DMCA takedown notice procedure at `scorelab.com/dmca`
- Define an internal process for receiving, evaluating, and acting on takedown notices within the legally required timeframe

ToS must state that tutors are responsible for ensuring their content does not infringe third-party copyrights (e.g., no reproducing ACT/SAT questions verbatim without license).

---

## Laws That Do Not Apply (with Explanation)

### FERPA

FERPA (Family Educational Rights and Privacy Act) applies to educational institutions that receive federal funding. ScoreLab is a private tutoring service — not a school, not receiving Title I or any other federal educational funding.

**FERPA does not apply to ScoreLab in V1.**

If ScoreLab ever partners with a school district, receives federal education funding, or becomes a vendor to a FERPA-covered institution, this changes immediately. Flag and re-evaluate at that point.

### HIPAA

ScoreLab does not collect health information. HIPAA does not apply.

### GDPR

GDPR applies to processing personal data of EU residents. ScoreLab V1 is marketed to US residents, hosted in US data centers (AWS us-east-1), and does not actively solicit EU users.

**Practical approach for V1:** Add a statement to the Privacy Policy that the service is designed for US residents and that data is stored in the United States.

**EU user threshold trigger:** The admin dashboard tracks a count of users by country code (inferred from Google OAuth profile locale at sign-up and stored as a non-sensitive `countryCode` field on the `users` table). When EU-based user accounts reach **25 paying subscribers**, a CloudWatch alarm fires and the following actions are required before accepting additional EU sign-ups:

1. Engage a GDPR-qualified attorney to assess compliance obligations
2. Determine whether a Data Processing Agreement (DPA) is needed with Anthropic, OpenAI, Stripe, and Cloudflare
3. Evaluate whether a Data Protection Officer (DPO) is required
4. Update the Privacy Policy with GDPR-required disclosures (lawful basis for processing, data subject rights, EU-specific contact)
5. Implement a mechanism for EU users to exercise GDPR rights (access, erasure, portability, objection)

The 25-user threshold is a practical trigger — not a legal safe harbor. Technically GDPR applies from the first EU resident. The threshold exists because building full GDPR compliance for zero EU users is premature; 25 paying EU users is a meaningful enough signal that EU is part of the actual user base and compliance can no longer be deferred.

If the EU user count reaches 10 (below the alarm threshold), it is noted in the admin dashboard as a leading indicator — no action required yet, but not invisible.

---

## AI Disclosure Requirements

The FTC has issued guidance that businesses must clearly disclose when consumers are interacting with AI systems.

**ScoreLab's approach:**
- The AI tutor feature is explicitly branded as "AI Tutor" throughout the UI
- First AI session includes a welcome message that identifies the responder as an AI
- ToS section on AI tutor explicitly states it is an artificial intelligence system
- The AI is never presented as a human tutor or given a human name designed to deceive

This satisfies FTC AI transparency guidance without additional action.

---

## Accessibility — ADA Compliance

Title III of the ADA has been interpreted by courts to apply to websites as places of public accommodation. WCAG 2.1 AA is the accepted compliance standard.

ScoreLab's WCAG 2.1 AA commitment is documented in `ux-design.md` and enforced through automated testing (axe-core) and manual testing before each phase launch.

An accessibility statement should be published at `scorelab.com/accessibility` before launch, describing:
- The platform's commitment to accessibility
- The WCAG standard targeted (2.1 AA)
- Known limitations and their workarounds
- Contact information for accessibility-related feedback
