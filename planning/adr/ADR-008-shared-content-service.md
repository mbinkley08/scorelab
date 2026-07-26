# ADR-008 — Extract Skills/Question Bank into a Shared Content Service (Atlas)
**Date:** 2026-07-25
**Status:** Accepted

## Decision

The skills taxonomy and question bank — previously modeled as ScoreLab's own `tests`, `testSections`, `domains`, `questions`, and `answerChoices` tables — are extracted into a standalone service, Atlas, with its own database. ScoreLab consumes Atlas over HTTPS with a service-to-service API key, the same pattern already used for the Next.js ↔ Python AI service boundary. Atlas is also consumed by Project Sauron, and later Project Mimir.

## Context

ScoreLab is the first of a planned three-product ecosystem (ScoreLab, Project Sauron, Project Mimir) that all need the same underlying curriculum data: skills/domains and the questions that test them. Project Sauron's classroom assignment/test generation needs the exact same shape of data as ScoreLab's diagnostic/practice tests — subject → section → domain/skill → question → answer choices, with each wrong answer choice tied to a specific student misconception.

This decision point arrived at a low-cost moment: ScoreLab had not yet seeded any real question bank content, so no data migration was required — only a schema/architecture decision.

## Alternatives Considered

- **Shared database, direct access from each app's ORM.** Rejected — this project's own standing engineering principle (`best-practices.md`) requires services to communicate only over HTTP APIs, never share schema/code directly. Direct multi-app access to one schema means a migration in one app can silently break another, and permanently couples ScoreLab, Sauron, and Mimir's release cycles at the database layer.
- **Master service + synced local read-replicas per app.** More resilient (no runtime dependency on Atlas for question delivery) but adds real complexity — an event bus, sync logic, and drift risk — that isn't justified before any app has production question-bank traffic to protect against latency/availability issues.
- **Keep content in ScoreLab, let Sauron call ScoreLab's API for it.** Rejected — this makes ScoreLab a dependency of Sauron for something neither app's core mission owns (tutoring vs. classroom management), and doesn't generalize cleanly to Mimir later.

## Reasoning

A dedicated Content Service is the correct fit given the existing service-boundary principle and the fact that no migration cost exists yet. It keeps each app's core mission-specific data (ScoreLab's test attempts/answers, Sauron's assignment records) local to that app, while the genuinely shared vocabulary (what skills exist, what questions test them, what a wrong answer means) lives in exactly one place.

## Tradeoffs

- ScoreLab's test delivery now has a runtime dependency on Atlas's availability; mitigated by the existing Redis question-bank cache (`questions:{testId}:{sectionId}`, 1 hour TTL), which was already planned for performance and now also provides a degree of resilience.
- Cross-service references (`testId`, `sectionId`, `questionId` stored as opaque strings in ScoreLab's tables) are not enforced by a database-level foreign key — referential integrity is enforced at the application layer (validated against the Atlas API at write time) instead of the database layer. This is a deliberate, standard tradeoff at any service boundary.
- Atlas itself does not yet have a finalized stack/hosting decision — this ADR establishes the boundary, not the implementation. See `Atlas/planning/architecture.md` "Open Questions."
