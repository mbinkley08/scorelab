# Costs & Budget — ScoreLab

*All figures current as of April 2026. Re-verify before launch and quarterly thereafter — cloud and API pricing changes frequently.*

---

## 1. Anthropic API (Claude — AI Voice Tutor + Analytics)

Pricing is per million tokens. Every AI Voice Tutor session consumes input tokens (system prompt + conversation history + student message) and output tokens (AI response).

### Current Model Pricing

| Model | Input (per MTok) | Output (per MTok) | Best for |
|---|---|---|---|
| Claude Sonnet | ~$3.00 | ~$15.00 | Full AI tutoring sessions — best quality |
| Claude Haiku | ~$0.80 | ~$4.00 | Short, fast responses (async message suggestions, analytics summaries) |

### Per-Session Cost Estimate (AI Voice Tutor, 30 minutes)

A 30-minute session with ~25 back-and-forth exchanges, conversation history growing each turn:

| | Tokens | Cost (Sonnet) | Cost (Haiku) |
|---|---|---|---|
| Input (prompt + history + student) | ~60,000 | ~$0.18 | ~$0.05 |
| Output (AI responses) | ~8,000 | ~$0.12 | ~$0.03 |
| **Session total** | | **~$0.30** | **~$0.08** |

### Prompt Caching (Implement Day One)

Anthropic's prompt caching stores the system prompt and question bank context at ~10% of the normal input cost. Since the system prompt (topic guardrails, teaching methodology, test content context) is large and identical across all sessions, caching it cuts session costs significantly.

**With caching applied to system prompt (~2,000 tokens, cached):**
- Cached input cost: ~$0.006 instead of ~$0.06 per session
- Effective session cost (Sonnet, cached): **~$0.20–0.22**
- Effective session cost (Haiku, cached): **~$0.05–0.06**

**This is not an optimization — it is a day-one implementation requirement.** Do not launch without caching in place.

### Monthly API Cost Projections (Sonnet, with caching)

| Active AI users | Sessions/user/month | Monthly Anthropic cost |
|---|---|---|
| 10 | 10 | ~$20 |
| 50 | 10 | ~$100 |
| 100 | 10 | ~$200 |
| 250 | 10 | ~$500 |
| 500 | 10 | ~$1,000 |

These figures assume all AI users are on Sonnet. Haiku can be used for lower-stakes interactions (short analytics summaries, message drafts) to cut costs further.

---

## 2. TTS — Text-to-Speech (Voice Layer of AI Tutor)

The AI Voice Tutor has two components: Claude generates the text, TTS converts it to speech. These are billed separately.

### Provider Comparison

| Provider | Cost | Voice Quality | Notes |
|---|---|---|---|
| **AWS Polly** | ~$4/million characters | Robotic but intelligible | Cheapest option; acceptable for V1 |
| **OpenAI TTS** | ~$15/million characters | Very natural | Best cost-to-quality ratio |
| **ElevenLabs** | ~$300/million characters | Best-in-class | ~20x OpenAI; too expensive at scale |

### Per-Session Cost Estimate (30 minutes, ~10,000 characters of AI speech)

| Provider | Cost per session |
|---|---|
| AWS Polly | ~$0.04 |
| OpenAI TTS | ~$0.15 |
| ElevenLabs | ~$3.00 |

**Decision (to be confirmed in ADR):** OpenAI TTS for V1 — natural-sounding voice, predictable pricing, simple API. ElevenLabs is ruled out at scale. Polly is available as a fallback if costs need cutting.

### Monthly TTS Cost Projections (OpenAI TTS)

| Active AI users | Sessions/user/month | Monthly TTS cost |
|---|---|---|
| 10 | 10 | ~$15 |
| 50 | 10 | ~$75 |
| 100 | 10 | ~$150 |
| 250 | 10 | ~$375 |

---

## 3. Infrastructure — AWS Hosting

### Per-Service Monthly Estimates

| Service | Purpose | Monthly estimate |
|---|---|---|
| RDS PostgreSQL (db.t3.small) | Primary database | ~$35 |
| ECS Fargate — Next.js | Main web app (or Vercel — see note) | ~$25 |
| ECS Fargate — Python/FastAPI | AI + analytics service | ~$20 |
| ElastiCache Redis (cache.t3.micro) | Sessions, rate limiting, caching | ~$15 |
| S3 | Video storage, static assets | ~$5–15 (scales with library size) |
| CloudFront | CDN for video delivery + frontend | ~$5–40 (scales with views) |
| ALB (Application Load Balancer) | HTTPS routing | ~$18 |
| AWS Secrets Manager | API keys, DB credentials, JWT keys | ~$5 |
| Route 53 | DNS | ~$1 |
| ACM (TLS certificates) | HTTPS | Free |
| **Total (AWS only)** | | **~$130–$175/month** |

### Vercel Alternative for Next.js

Vercel Pro ($20/month) can replace ECS Fargate + ALB for the Next.js frontend, saving ~$43/month but introducing vendor dependency for frontend deployments.

**Tradeoff:** Vercel is faster to deploy and simpler to operate; ECS gives full infrastructure control and keeps everything on one provider. This is an ADR decision — evaluate at infrastructure planning phase.

### Storage Scaling Note

S3 + CloudFront video costs grow with both library size and viewer volume:
- S3 storage: $0.023/GB/month. 100 videos at ~500MB each = $1.15/month. 1,000 videos = $11.50/month.
- CloudFront delivery: $0.085/GB transferred. 500 students watching 5 videos/month at 100MB avg = 25GB = ~$2.13/month. At 5,000 students = ~$21/month.

---

## 4. Video Hosting — Cloudflare Stream Alternative

Raw S3 + CloudFront requires manual transcoding and adaptive bitrate configuration. Cloudflare Stream handles this automatically.

| | S3 + CloudFront | Cloudflare Stream |
|---|---|---|
| Storage | $0.023/GB/month | $5/1,000 min stored |
| Delivery | $0.085/GB | $1/1,000 min delivered |
| Transcoding | Manual (FFmpeg or MediaConvert) | Automatic |
| Adaptive bitrate | Manual | Automatic |
| Player | Custom or third-party | Built-in |

**For 100 videos at 10 min avg:**
- Cloudflare Stream storage: ~$5/month
- Cloudflare Stream delivery (500 students, 5 views/month): 25,000 min delivered = $25/month
- Total: ~$30/month

**Recommendation:** Evaluate Cloudflare Stream at infrastructure phase. The operational simplicity likely justifies the cost over raw S3 + CloudFront once the video library grows beyond ~50 videos.

---

## 5. Payment Processing — Stripe

- **Transaction fee:** 2.9% + $0.30 per successful charge
- **Subscription management:** Included in standard Stripe billing
- **No monthly platform fee** for standard Stripe usage

**Per subscription charge examples:**

| Subscription price | Stripe fee | Net revenue |
|---|---|---|
| $19.99/month | ~$0.88 | ~$19.11 |
| $34.99/month | ~$1.32 | ~$33.67 |
| $49.99/month | ~$1.75 | ~$48.24 |

Stripe fees are a cost of doing business, not a variable to optimize until volume is significant.

---

## 6. Monthly Total Estimates by Scale

Combines infrastructure + Anthropic + TTS. Does not include one-time setup costs (domain, design assets, etc.).

### Pre-Launch / Development (~0 paying users)

| Category | Monthly |
|---|---|
| AWS infrastructure | ~$80 (reduced: no CDN load, minimal compute) |
| Anthropic (dev/testing) | ~$20 |
| TTS (dev/testing) | ~$5 |
| GitHub Pro (planned, #58; required to enforce branch protection on a private repo; covers Atlas and Sauron too) | ~$4 |
| **Total** | **~$109/month** |

### Launch (~50 paying users, ~20 on AI tier)

| Category | Monthly |
|---|---|
| AWS infrastructure | ~$150 |
| Anthropic (20 AI users × 10 sessions) | ~$40 |
| TTS (20 AI users × 10 sessions) | ~$30 |
| **Total** | **~$220/month** |

### Growing (~250 paying users, ~100 on AI tier)

| Category | Monthly |
|---|---|
| AWS infrastructure | ~$200 |
| Anthropic (100 AI users × 10 sessions) | ~$200 |
| TTS (100 AI users × 10 sessions) | ~$150 |
| **Total** | **~$550/month** |

### Scale (~500 paying users, ~250 on AI tier)

| Category | Monthly |
|---|---|
| AWS infrastructure | ~$300 |
| Anthropic (250 AI users × 10 sessions) | ~$500 |
| TTS (250 AI users × 10 sessions) | ~$375 |
| **Total** | **~$1,175/month** |

---

## 7. Subscription Pricing Implications

Using the 250-user scenario (~$550/month operating cost), with 250 subscribers at a blended average of $30/month:

- Gross revenue: ~$7,500/month
- Operating costs: ~$550/month
- Stripe fees (~3%): ~$225/month
- **Gross margin: ~$6,725/month (~90%)**

AI API costs scale linearly with AI-tier users, but they remain a small fraction of revenue at reasonable subscription prices. The key constraint: the AI tier subscription must be priced high enough that the Anthropic + TTS cost per user (~$3–5/month for 10 sessions) is a small fraction of the subscription price.

**Minimum viable AI tier price:** ~$25/month covers all AI costs with comfortable margin.

---

## 8. One-Time / Setup Costs

| Item | Estimated cost |
|---|---|
| Domain name (scorelab.com or similar) | $10–20/year |
| SSL certificate | Free (ACM) |
| Initial AWS setup / Terraform | Dev time only |
| Google OAuth2 app registration | Free |
| Microsoft Teams integration | Free (OAuth app registration) |
| Stripe account setup | Free |

---

## 9. Cost Monitoring Strategy

- **AWS Cost Explorer + billing alerts:** Alert at 80% and 100% of monthly budget threshold
- **Anthropic usage dashboard:** Monitor token consumption per user to catch runaway sessions early
- **Per-session cost logging:** Log estimated token count per AI session in the database — enables cost attribution per user and detection of abuse (e.g., a single user running 100 sessions in a day)
- **Rate limiting:** Per-user limits on AI Voice Tutor sessions per day/month enforced at the application layer — both a cost control and an abuse prevention measure. Documented in `security.md`.
