# ADR-001 — Video Hosting: Cloudflare Stream vs. S3 + CloudFront
**Date:** 2026-04-19
**Status:** Accepted

## Decision
Use **Cloudflare Stream** for video storage, transcoding, and delivery.

## Context
The video library requires a way to store tutor-recorded videos, transcode them for reliable playback across device types and connection speeds (adaptive bitrate), deliver them via CDN, and gate access to subscribers only. Two viable approaches were evaluated.

## Alternatives Considered

**S3 + CloudFront + AWS MediaConvert + custom player:**
- Store raw video files in S3
- Transcode via AWS MediaConvert (or FFmpeg in a Lambda/container) to HLS/DASH with multiple bitrate renditions
- Deliver via CloudFront CDN
- Use a third-party player (Video.js, Plyr) or the browser's native `<video>` tag

Ruled out because: transcoding is non-trivial configuration work (MediaConvert job templates, output group settings, bitrate ladder decisions) and is not a differentiating engineering challenge for this product. Adding a custom player introduces another dependency. The total cost difference at early scale is minimal. This path exists as a fallback if Cloudflare Stream becomes untenable.

## Reasoning

Cloudflare Stream handles upload, transcoding (adaptive bitrate, automatic), and delivery in one service with a clean API. Key factors:

- **Operational simplicity:** No transcoding pipeline to build or maintain. A POST to the Stream API returns a video ID; Cloudflare handles everything else.
- **Built-in adaptive bitrate:** Cloudflare automatically generates multiple quality renditions. Students on slow connections get a lower bitrate without any platform configuration.
- **Signed URL support:** Cloudflare Stream supports time-limited signed URLs natively — required for subscription gating (prevents link sharing).
- **Cost at early scale:** ~$5/month for 1,000 minutes of stored video + delivery-based billing. Comparable to or cheaper than the AWS equivalent when MediaConvert and engineering time are factored in.
- **Player included:** The Cloudflare Stream player works out of the box; no third-party player dependency required.

## Tradeoffs
- **Vendor dependency:** Video storage is coupled to Cloudflare. Migration would require downloading all videos and re-uploading to a new service. Acceptable because video migration is a straightforward operational task, not a code change.
- **Not co-located with AWS infrastructure:** Cloudflare is a separate vendor from the primary AWS stack. One additional account, one additional API key. Minor operational overhead.
- **Pricing model scales with usage:** Delivery costs grow with video views. At high scale, a raw S3+CloudFront setup may become cheaper. Re-evaluate at 10,000+ monthly video views.
