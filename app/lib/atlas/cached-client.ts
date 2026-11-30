import type { AtlasClient } from "./client";
import { CacheUnavailableError, type CacheStore } from "./cache-store";
import {
  AtlasError,
  type AtlasDomain,
  type AtlasId,
  type AtlasQuestion,
  type AtlasScaleTable,
  type AtlasSection,
  type AtlasSubject,
  type QuestionFilters,
  type SampleQuestionsParams,
} from "./types";

// Redis cache layer in front of any AtlasClient (planning/data.md "Redis").
//
// Rules:
// - A cache miss calls Atlas, never a local database query
// - Any cache failure (Redis down, corrupt entry) is treated as a miss
// - Atlas errors are never cached; the next call retries Atlas
// - sampleQuestions and getQuestion pass straight through: a sample must be a
//   fresh random draw, and single-question reads use the section pool instead

export const CACHE_TTL_SECONDS = {
  // planning/data.md: questions:{testId}:{sectionId}, 1 hour
  questionPool: 60 * 60,
  taxonomy: 60 * 60,
  // The active pointer can move when Atlas publishes a new version.
  activeScaleTable: 60 * 60,
  // A published version is never edited (Atlas ADR-007), so it can live long.
  versionedScaleTable: 60 * 60 * 24 * 30,
} as const;

export const cacheKeys = {
  questionPool: (testId: AtlasId, sectionId: AtlasId) => `questions:${testId}:${sectionId}`,
  subjects: () => "taxonomy:subjects",
  sections: (subjectId: AtlasId) => `taxonomy:sections:${subjectId}`,
  domains: (sectionId: AtlasId) => `taxonomy:domains:${sectionId}`,
  scaleTable: (sectionId: AtlasId, version: number | "active") =>
    `scale-table:${sectionId}:${version === "active" ? "active" : `v${version}`}`,
};

export class CachedAtlasClient implements AtlasClient {
  constructor(
    private readonly inner: AtlasClient,
    private readonly cache: CacheStore,
  ) {}

  getSubjects(): Promise<AtlasSubject[]> {
    return this.cached(cacheKeys.subjects(), CACHE_TTL_SECONDS.taxonomy, () => this.inner.getSubjects());
  }

  getSections(subjectId: AtlasId): Promise<AtlasSection[]> {
    return this.cached(cacheKeys.sections(subjectId), CACHE_TTL_SECONDS.taxonomy, () =>
      this.inner.getSections(subjectId),
    );
  }

  getDomains(sectionId: AtlasId): Promise<AtlasDomain[]> {
    return this.cached(cacheKeys.domains(sectionId), CACHE_TTL_SECONDS.taxonomy, () =>
      this.inner.getDomains(sectionId),
    );
  }

  getQuestion(questionId: AtlasId): Promise<AtlasQuestion> {
    return this.inner.getQuestion(questionId);
  }

  listDomainQuestions(domainId: AtlasId, filters?: QuestionFilters): Promise<AtlasQuestion[]> {
    return this.inner.listDomainQuestions(domainId, filters);
  }

  sampleQuestions(params: SampleQuestionsParams): Promise<AtlasQuestion[]> {
    return this.inner.sampleQuestions(params);
  }

  async getScaleTable(sectionId: AtlasId, version?: number): Promise<AtlasScaleTable> {
    if (version !== undefined) {
      return this.cached(cacheKeys.scaleTable(sectionId, version), CACHE_TTL_SECONDS.versionedScaleTable, () =>
        this.inner.getScaleTable(sectionId, version),
      );
    }

    const table = await this.cached(
      cacheKeys.scaleTable(sectionId, "active"),
      CACHE_TTL_SECONDS.activeScaleTable,
      () => this.inner.getScaleTable(sectionId),
    );
    // Also store it under its concrete version, which is what a stored result
    // records and later re-reads to reproduce a historical score.
    await this.write(
      cacheKeys.scaleTable(sectionId, table.version),
      table,
      CACHE_TTL_SECONDS.versionedScaleTable,
    );
    return table;
  }

  // Every active question in a section, across all of its active domains.
  // Cached under questions:{testId}:{sectionId} so test delivery can assemble
  // a diagnostic from one Redis read instead of one Atlas call per domain.
  async getSectionQuestionPool(testId: AtlasId, sectionId: AtlasId): Promise<AtlasQuestion[]> {
    return this.cached(cacheKeys.questionPool(testId, sectionId), CACHE_TTL_SECONDS.questionPool, async () => {
      const sections = await this.getSections(testId);
      if (!sections.some((s) => s.id === sectionId)) {
        throw new AtlasError("NOT_FOUND", `Section ${sectionId} does not belong to test ${testId}`, {
          status: 404,
        });
      }
      const domains = (await this.getDomains(sectionId)).filter((d) => d.active);
      const perDomain = await Promise.all(domains.map((d) => this.inner.listDomainQuestions(d.id)));
      return perDomain.flat();
    });
  }

  // ─── Cache plumbing ───────────────────────────────────────────────────────

  private async cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const hit = await this.read<T>(key);
    if (hit !== null) return hit;
    const value = await load();
    await this.write(key, value, ttlSeconds);
    return value;
  }

  private async read<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.cache.get(key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch (err) {
      logCacheFailure("read", key, err);
      return null;
    }
  }

  private async write(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.cache.set(key, JSON.stringify(value), ttlSeconds);
    } catch (err) {
      logCacheFailure("write", key, err);
    }
  }
}

function logCacheFailure(op: "read" | "write", key: string, err: unknown): void {
  // An outage is logged once by the store itself; don't repeat it per key.
  if (err instanceof CacheUnavailableError) return;
  console.warn(`[atlas-cache] ${op} failed for ${key}, falling back to Atlas`, err instanceof Error ? err.message : err);
}
