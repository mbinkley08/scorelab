# ADR-003 — Live Session Scheduling: Microsoft Graph API vs. Manual Teams Links
**Date:** 2026-04-19
**Status:** Accepted

## Decision
Use **manually entered Teams links** for V1. The data model is designed so that programmatic link generation via Microsoft Graph API can be added in V2+ without a schema change.

## Context
When a live 1:1 session is booked, the student and parent need a Microsoft Teams meeting link. Two approaches were evaluated: generate the link programmatically at booking time via the Microsoft Graph API, or have the tutor manually create the Teams meeting and paste the link into the scheduling system.

## Alternatives Considered

**Microsoft Graph API (programmatic):**
- Register an Azure AD application with `OnlineMeetings.ReadWrite` and `Calendars.ReadWrite` OAuth scopes
- On session booking, call the Graph API to create an online meeting, which returns a join URL
- Store the join URL in `scheduledSessions.teamsLink`
- Requires: Azure AD app registration, admin consent flow for delegated permissions (or application-level permissions), OAuth token management, and handling token refresh

Ruled out for V1 because: the Azure AD app registration and permission consent process adds significant setup complexity — particularly `OnlineMeetings.ReadWrite` which may require admin consent from the Microsoft 365 tenant. With one tutor in V1, the manual process is equivalent in practice and takes zero engineering time to implement. The complexity is not justified until multi-tutor scheduling makes programmatic link generation a necessity.

**Cal.com embedded scheduling:**
- Use Cal.com's embeddable booking widget with Microsoft Teams integration built in
- Handles availability, booking, reminders, and meeting link generation as a managed service

Ruled out because: Cal.com introduces a third-party dependency for a core scheduling flow. ScoreLab needs to store session records in its own database (for tutor prep data, post-session notes, and analytics). Delegating the booking flow to an embedded third-party widget makes that harder to control and creates a data synchronization problem.

## Reasoning

For V1 with a single tutor:

- The tutor creates a reusable personal meeting link in Microsoft Teams (or a new link per session) and pastes it into the booking record when confirming the session
- This takes the tutor ~30 seconds per session and requires no engineering
- From the student and parent's perspective, the experience is identical — they receive a Teams link in their confirmation email
- The `scheduledSessions.teamsLink` field stores the URL regardless of how it was generated — the data model does not need to change when Graph API is added later

**Why this is the right V1 decision:** The scheduling system's complexity in V1 is in building the booking flow (calendar UI, availability slots, confirmation emails, reminders) — not in link generation. Solving the hard problem (booking UX) while deferring the easy-to-add enhancement (API-generated links) is correct sequencing.

## Tradeoffs
- **Manual tutor step:** The tutor must remember to paste a Teams link when confirming a booking. Mitigated by: the booking confirmation workflow in the admin/tutor UI can prompt for the link explicitly before the confirmation email is sent.
- **Does not scale to multi-tutor without Graph API:** When V2+ introduces multiple tutors, manual link entry becomes operationally messy. That is the correct trigger to implement Graph API — not before.
- **Reusable links vs. per-session links:** A tutor using their personal meeting room link means different students could theoretically collide if sessions overlap. Mitigated by: the tutor manages their Teams calendar and ensures no overlap. A per-session generated link (still manual) eliminates this entirely.
