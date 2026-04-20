# Certifications — ScoreLab

---

## Purpose

This file tracks certifications worth pursuing alongside ScoreLab development, organized by when they are most relevant. The goal is twofold: build genuine knowledge that makes the implementation better, and earn credentials that demonstrate that knowledge to future employers.

Certifications are listed with phase timing because sequence matters — an AWS architecture cert is most valuable when you're about to design AWS infrastructure, not a year before or after.

---

## Pre-Phase 0 — Before Building Starts

These are worth completing before any code is written. They inform the decisions being made right now.

### AWS Cloud Practitioner
**Cert:** AWS Certified Cloud Practitioner (CLF-C02)
**Provider:** AWS / Amazon
**Effort:** ~10–20 hours study; ~$100 exam fee
**Relevance:** Foundational AWS literacy — services, pricing model, shared responsibility model, global infrastructure. A prerequisite mindset for the Solutions Architect Associate. If you're already comfortable navigating the AWS console and understand the core services (EC2, S3, RDS, IAM, VPC), this cert can be skipped and you go straight to SAA.
**Job signal:** Entry-level credential. Valuable as a baseline; the Solutions Architect Associate is the one that moves the needle with employers.

### PMI Agile Certified Practitioner (PMI-ACP)
**Cert:** PMI-ACP
**Provider:** Project Management Institute
**Effort:** 21 hours of Agile training required; ~$435 PMI member / $495 non-member exam fee
**Relevance:** ScoreLab is being built with disciplined project management — phases, milestones, documented decisions. The PMI-ACP formalizes the Agile/Scrum experience from Redpoint and gives it a credential. Pairs well with the software engineering background to position for engineering lead or engineering manager roles.
**Job signal:** Strong differentiator for roles that blend technical and leadership responsibilities. Rare in pure engineering candidates.

---

## Phase 0 — Infrastructure & Foundation

### AWS Solutions Architect — Associate
**Cert:** AWS Certified Solutions Architect – Associate (SAA-C03)
**Provider:** AWS / Amazon
**Effort:** ~40–60 hours study; ~$150 exam fee
**Relevance:** This is the most directly applicable certification to what ScoreLab is building. VPC design, ECS Fargate, RDS, ElastiCache, S3, CloudFront, ALB, IAM, Secrets Manager, Route 53, ACM — every AWS service in ScoreLab's architecture is covered in this exam. Pursuing this cert during Phase 0 infrastructure work means the study material and the hands-on work reinforce each other.
**Job signal:** One of the most recognized and requested cloud credentials in software engineering job postings. Appeared frequently in the job posting analysis that shaped the Project Bourne stack.
**Recommended study:** Adrian Cantrill's SAA-C03 course (most thorough); AWS official practice exams.

### GitHub Actions (GitHub Certifications)
**Cert:** GitHub Actions
**Provider:** GitHub
**Effort:** ~5–10 hours; free exam (as of 2026)
**Relevance:** The CI/CD pipelines built in Phase 0 are the foundation of the entire deployment workflow. The GitHub Actions cert covers workflow syntax, triggers, environments, secrets, and runners — exactly what's being built. Study and implementation happen simultaneously.
**Job signal:** Newer credential, growing recognition. Signals modern DevOps fluency without requiring a heavy DevOps-specific cert.

---

## Phase 2–3 — Content, Communication & Compliance

### IAPP CIPP/US — Certified Information Privacy Professional (United States)
**Cert:** CIPP/US
**Provider:** International Association of Privacy Professionals (IAPP)
**Effort:** ~30–40 hours study; ~$550 exam fee (includes one-year IAPP membership)
**Relevance:** ScoreLab handles children's data under COPPA, billing data under PCI-adjacent practices, and user communications with legal protection requirements. The CIPP/US covers US federal and state privacy law — COPPA, CCPA, FERPA, HIPAA, and the emerging landscape of state privacy laws. Pursuing this cert before Phase 5's COPPA audit means the audit is informed by genuine privacy law knowledge, not just a checklist.
**Job signal:** Rare among software engineers. Privacy expertise is increasingly required as companies face regulatory scrutiny. A CIPP/US alongside a software engineering background is a genuine differentiator — most privacy professionals are lawyers or compliance officers, not engineers who can also build the systems.

### CompTIA Security+
**Cert:** CompTIA Security+ (SY0-701)
**Provider:** CompTIA
**Effort:** ~40–60 hours study; ~$404 exam fee
**Relevance:** Security+ covers foundational security concepts — threat models, authentication, cryptography, network security, vulnerability management, incident response. Most of what's in `security.md` maps to Security+ topic areas. Pursuing this cert during the phases where security controls are being implemented reinforces both.
**Job signal:** The most widely recognized baseline security credential. Required or preferred in many enterprise software engineering roles. DoD 8570 approved (relevant if government contract work ever comes up).

---

## Phase 4–5 — AI, Launch & Hardening

### AWS Security Specialty
**Cert:** AWS Certified Security – Specialty (SCS-C02)
**Provider:** AWS / Amazon
**Effort:** ~40–60 hours study; ~$300 exam fee
**Prerequisite:** AWS Solutions Architect Associate (or equivalent experience)
**Relevance:** Goes deep on AWS-specific security — IAM policies, Secrets Manager, KMS, GuardDuty, Security Hub, WAF, Shield, VPC security controls. Phase 5's security review and OWASP audit are the right moment to have this depth. The exam validates that the platform's AWS security posture is correct, not just plausible.
**Job signal:** Strong signal for senior engineering roles at companies with mature cloud security requirements.

### IAAP CPACC — Certified Professional in Accessibility Core Competencies
**Cert:** CPACC
**Provider:** International Association of Accessibility Professionals (IAAP)
**Effort:** ~20–30 hours study; ~$425 exam fee
**Relevance:** ScoreLab targets students 14–18, a population that includes users with disabilities who deserve equal access to educational tools. The WCAG 2.1 AA commitment in `ux-design.md` is the technical implementation; the CPACC is the foundational knowledge behind it. Pursuing this before launch reinforces the accessibility audit in Phase 5.
**Job signal:** Differentiator in ed-tech and consumer-facing product engineering roles. Accessibility expertise is increasingly a hiring signal as ADA litigation against websites increases.

---

## Post-Launch / V2

These are worth pursuing after the platform is live and the immediate implementation pressure is off.

### AWS Developer Associate
**Cert:** AWS Certified Developer – Associate (DVA-C02)
**Provider:** AWS / Amazon
**Effort:** ~30–40 hours study; ~$150 exam fee
**Relevance:** Complements the Solutions Architect Associate with deeper developer-focused content — CodePipeline, Lambda, DynamoDB, SDK usage, serverless patterns. Most relevant as ScoreLab's feature set expands and more AWS services come into play.
**Job signal:** Good complement to SAA. The pair (SAA + DVA) covers both architecture and implementation depth.

### AWS Machine Learning Specialty
**Cert:** AWS Certified Machine Learning – Specialty (MLS-C01)
**Provider:** AWS / Amazon
**Effort:** ~60–80 hours study; ~$300 exam fee
**Relevance:** As the AI Voice Tutor evolves and analytics become more sophisticated, ML fundamentals become more relevant. This cert covers SageMaker, model training/deployment, feature engineering, and AI/ML service integration on AWS. Most applicable when ScoreLab's analytics layer expands beyond SQL aggregations into predictive modeling.
**Job signal:** High value. AI/ML engineering is the most in-demand skill area in the current market. An engineer who can do both traditional backend work and AI/ML integration with a cert to back it is well-positioned.

### Python Institute — PCAP (Certified Associate in Python Programming)
**Cert:** PCAP-31-03
**Provider:** Python Institute
**Effort:** ~20 hours study; ~$295 exam fee
**Relevance:** The Python/FastAPI AI service is a significant part of the platform. The PCAP formalizes Python knowledge that's been applied practically. Not a priority while building — more valuable once the service is live and Python is an established part of the demonstrated skill set.
**Job signal:** Moderate. Python proficiency is demonstrated more by the codebase itself than by a cert. More valuable in combination with the AI/ML or data engineering angle.

---

## Summary Table

| Certification | Phase | Priority | Est. cost | Job signal |
|---|---|---|---|---|
| AWS Cloud Practitioner | Pre-0 | If needed as foundation | ~$100 | Low (entry-level) |
| PMI-ACP | Pre-0 | High | ~$495 | High (rare in engineers) |
| AWS Solutions Architect Associate | Phase 0 | **Highest** | ~$150 | Very high |
| GitHub Actions | Phase 0 | Medium | Free | Medium (growing) |
| IAPP CIPP/US | Phase 2–3 | High | ~$550 | Very high (rare in engineers) |
| CompTIA Security+ | Phase 2–3 | High | ~$404 | High |
| AWS Security Specialty | Phase 4–5 | Medium | ~$300 | High |
| IAAP CPACC | Phase 4–5 | Medium | ~$425 | Medium (differentiator in ed-tech) |
| AWS Developer Associate | Post-launch | Medium | ~$150 | Medium |
| AWS Machine Learning Specialty | Post-launch | High | ~$300 | Very high |
| Python Institute PCAP | Post-launch | Low | ~$295 | Low–medium |

---

## Integration with Job Search

When applying for roles during or after ScoreLab development, check this list against the job's required and preferred qualifications. If a posting requires or prefers a cert that's on this list and not yet completed, it surfaces as a priority.

The most universally applicable sequence for the current job market:
1. AWS Solutions Architect Associate (Phase 0)
2. CompTIA Security+ (Phase 2–3)
3. IAPP CIPP/US (Phase 2–3)
4. AWS Machine Learning Specialty (post-launch)

These four, combined with the ScoreLab codebase as a portfolio artifact, cover the majority of mid-to-senior software engineering job requirements across modern enterprise and product companies.
</thinking>
