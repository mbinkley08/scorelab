// Typed shapes of Atlas's v1 API (Atlas planning/architecture.md "API Surface",
// Atlas planning/data.md). Replaced by types generated from Atlas's OpenAPI
// spec (openapi-typescript) once Atlas Phase 1 publishes it.
//
// Every Atlas ID is an opaque string to ScoreLab: never parsed, never compared
// by name, never given a local foreign key (ADR-008, Atlas ADR-003).

export type AtlasId = string;

export type AtlasDifficulty = "ONE" | "TWO" | "THREE" | "FOUR" | "FIVE";

export interface AtlasSubject {
  id: AtlasId;
  name: string;
  displayName: string;
  active: boolean;
}

export interface AtlasSection {
  id: AtlasId;
  subjectId: AtlasId;
  name: string;
  displayName: string;
  timeLimitMinutes: number | null;
  questionCount: number | null;
}

export interface AtlasDomain {
  id: AtlasId;
  sectionId: AtlasId;
  name: string;
  active: boolean;
  // Set when the domain was split (Atlas ADR-003); the old ID still resolves.
  supersededByDomainIds: AtlasId[];
}

export interface AtlasAnswerChoice {
  id: AtlasId;
  choiceLetter: string;
  body: string;
  isCorrect: boolean;
  // The misconception behind this choice when it is wrong; null when correct.
  commonMistake: string | null;
}

export interface AtlasQuestion {
  id: AtlasId;
  sectionId: AtlasId;
  domainId: AtlasId;
  questionType: string;
  // Inline LaTeX math delimiters, rendered client-side.
  body: string;
  explanation: string;
  difficulty: AtlasDifficulty;
  active: boolean;
  // Canonical rubric (Atlas ADR-005). ScoreLab never overrides these.
  points: number | null;
  lookFor: string | null;
  // Empty for Grid-In and Essay questions.
  answerChoices: AtlasAnswerChoice[];
}

export interface AtlasScaleTableEntry {
  rawMin: number;
  rawMax: number;
  scaled: number;
}

export interface AtlasScaleTable {
  id: AtlasId;
  sectionId: AtlasId;
  version: number;
  effectiveFrom: string;
  active: boolean;
  entries: AtlasScaleTableEntry[];
}

export interface QuestionFilters {
  difficulty?: AtlasDifficulty;
  questionType?: string;
}

export interface SampleQuestionsParams extends QuestionFilters {
  domainId: AtlasId;
  count: number;
}

// Atlas's documented error codes, plus two that only the client can produce
// (Atlas unreachable, or a response that does not match the contract).
export type AtlasErrorCode =
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE";

export const ATLAS_SERVER_ERROR_CODES: readonly AtlasErrorCode[] = [
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "INTERNAL_ERROR",
];

export class AtlasError extends Error {
  readonly code: AtlasErrorCode;
  readonly status: number | null;
  readonly details: unknown;

  constructor(
    code: AtlasErrorCode,
    message: string,
    options: { status?: number | null; details?: unknown; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "AtlasError";
    this.code = code;
    this.status = options.status ?? null;
    this.details = options.details;
  }
}
