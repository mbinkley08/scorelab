import type {
  AtlasDomain,
  AtlasId,
  AtlasQuestion,
  AtlasScaleTable,
  AtlasSection,
  AtlasSubject,
  QuestionFilters,
  SampleQuestionsParams,
} from "./types";

// The single entry point ScoreLab uses to read Atlas content. Delivery,
// scoring, and results depend on this interface, never on Atlas directly.
//
// Implementations:
//   HttpAtlasClient   - calls Atlas over HTTP (the only Atlas HTTP code in ScoreLab)
//   FakeAtlasClient   - in-memory, fixture-backed, used by unit tests and local dev
//   CachedAtlasClient - wraps either one with the Redis cache layer
//
// Every method rejects with AtlasError on failure.
export interface AtlasClient {
  getSubjects(): Promise<AtlasSubject[]>;
  getSections(subjectId: AtlasId): Promise<AtlasSection[]>;
  getDomains(sectionId: AtlasId): Promise<AtlasDomain[]>;
  getQuestion(questionId: AtlasId): Promise<AtlasQuestion>;
  // Every question in a domain (all pages), optionally filtered.
  listDomainQuestions(domainId: AtlasId, filters?: QuestionFilters): Promise<AtlasQuestion[]>;
  // Random, non-repeating sample from one domain. Never cached: each call must
  // be a fresh draw.
  sampleQuestions(params: SampleQuestionsParams): Promise<AtlasQuestion[]>;
  // Omit version for the active table; pass it to reproduce a historical score.
  getScaleTable(sectionId: AtlasId, version?: number): Promise<AtlasScaleTable>;
}
