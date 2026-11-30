import type { AtlasClient } from "./client";
import taxonomyFixture from "./fixtures/taxonomy.json";
import contentFixture from "./fixtures/content.json";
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

// In-memory AtlasClient backed by JSON fixtures that mirror the Atlas seed
// taxonomy (atlas#8). Used by every unit test for delivery, scoring, and
// results, and by local development when ATLAS_BASE_URL is not set.
//
// Behaves like Atlas where it matters to callers: unknown IDs reject with
// NOT_FOUND, bad sample parameters reject with VALIDATION_ERROR, and every
// result is a fresh copy so callers can never mutate the fixtures.

export interface AtlasFixtures {
  subjects: AtlasSubject[];
  sections: AtlasSection[];
  domains: AtlasDomain[];
  questions: AtlasQuestion[];
  scaleTables: AtlasScaleTable[];
}

export const defaultAtlasFixtures: AtlasFixtures = {
  subjects: taxonomyFixture.subjects as AtlasSubject[],
  sections: taxonomyFixture.sections as AtlasSection[],
  domains: taxonomyFixture.domains as AtlasDomain[],
  questions: contentFixture.questions as AtlasQuestion[],
  scaleTables: contentFixture.scaleTables as AtlasScaleTable[],
};

export interface FakeAtlasClientOptions {
  fixtures?: AtlasFixtures;
  // Injectable so sampling is deterministic in tests. Returns [0, 1).
  random?: () => number;
}

export class FakeAtlasClient implements AtlasClient {
  private readonly data: AtlasFixtures;
  private readonly random: () => number;

  constructor(options: FakeAtlasClientOptions = {}) {
    this.data = structuredClone(options.fixtures ?? defaultAtlasFixtures);
    this.random = options.random ?? Math.random;
  }

  async getSubjects(): Promise<AtlasSubject[]> {
    return copy(this.data.subjects);
  }

  async getSections(subjectId: AtlasId): Promise<AtlasSection[]> {
    this.requireOne(this.data.subjects, subjectId, "Subject");
    return copy(this.data.sections.filter((s) => s.subjectId === subjectId));
  }

  async getDomains(sectionId: AtlasId): Promise<AtlasDomain[]> {
    this.requireOne(this.data.sections, sectionId, "Section");
    return copy(this.data.domains.filter((d) => d.sectionId === sectionId));
  }

  async getQuestion(questionId: AtlasId): Promise<AtlasQuestion> {
    return copy(this.requireOne(this.data.questions, questionId, "Question"));
  }

  async listDomainQuestions(domainId: AtlasId, filters: QuestionFilters = {}): Promise<AtlasQuestion[]> {
    this.requireOne(this.data.domains, domainId, "Domain");
    return copy(this.matching(domainId, filters));
  }

  async sampleQuestions(params: SampleQuestionsParams): Promise<AtlasQuestion[]> {
    if (!Number.isInteger(params.count) || params.count < 1) {
      throw new AtlasError("VALIDATION_ERROR", "count must be a positive integer", {
        status: 400,
        details: { count: params.count },
      });
    }
    this.requireOne(this.data.domains, params.domainId, "Domain");

    // Partial Fisher-Yates: a uniform, non-repeating draw of up to `count`.
    const pool = this.matching(params.domainId, params);
    const n = Math.min(params.count, pool.length);
    for (let i = 0; i < n; i++) {
      const j = i + Math.floor(this.random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return copy(pool.slice(0, n));
  }

  async getScaleTable(sectionId: AtlasId, version?: number): Promise<AtlasScaleTable> {
    this.requireOne(this.data.sections, sectionId, "Section");
    const table = this.data.scaleTables.find((t) =>
      t.sectionId === sectionId && (version === undefined ? t.active : t.version === version),
    );
    if (!table) {
      const which = version === undefined ? "active scale table" : `scale table version ${version}`;
      throw new AtlasError("NOT_FOUND", `No ${which} for section ${sectionId}`, { status: 404 });
    }
    return copy(table);
  }

  // Only active questions are served, matching Atlas read endpoints.
  private matching(domainId: AtlasId, filters: QuestionFilters): AtlasQuestion[] {
    return this.data.questions.filter(
      (q) =>
        q.domainId === domainId &&
        q.active &&
        (filters.difficulty === undefined || q.difficulty === filters.difficulty) &&
        (filters.questionType === undefined || q.questionType === filters.questionType),
    );
  }

  private requireOne<T extends { id: AtlasId }>(items: T[], id: AtlasId, label: string): T {
    const item = items.find((i) => i.id === id);
    if (!item) throw new AtlasError("NOT_FOUND", `${label} ${id} not found`, { status: 404 });
    return item;
  }
}

function copy<T>(value: T): T {
  return structuredClone(value);
}
