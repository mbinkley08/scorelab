import type { AtlasClient } from "./client";
import {
  ATLAS_SERVER_ERROR_CODES,
  AtlasError,
  type AtlasDomain,
  type AtlasErrorCode,
  type AtlasId,
  type AtlasQuestion,
  type AtlasScaleTable,
  type AtlasSection,
  type AtlasSubject,
  type QuestionFilters,
  type SampleQuestionsParams,
} from "./types";

// The only code in ScoreLab that talks to Atlas over HTTP. Swapped for the
// client generated from Atlas's OpenAPI spec once Atlas Phase 1 publishes it.

export interface HttpAtlasClientOptions {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
  // Injectable for unit tests.
  fetchFn?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 5000;
// Guards against a misbehaving cursor looping forever.
const MAX_PAGES = 100;

const STATUS_TO_CODE: Record<number, AtlasErrorCode> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
};

type Query = Record<string, string | number | undefined>;

export class HttpAtlasClient implements AtlasClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: HttpAtlasClientOptions) {
    if (!options.baseUrl) throw new Error("HttpAtlasClient requires baseUrl");
    if (!options.apiKey) throw new Error("HttpAtlasClient requires apiKey");
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  getSubjects(): Promise<AtlasSubject[]> {
    return this.getAll<AtlasSubject>("/subjects");
  }

  getSections(subjectId: AtlasId): Promise<AtlasSection[]> {
    return this.getAll<AtlasSection>(`/subjects/${enc(subjectId)}/sections`);
  }

  getDomains(sectionId: AtlasId): Promise<AtlasDomain[]> {
    return this.getAll<AtlasDomain>(`/sections/${enc(sectionId)}/domains`);
  }

  getQuestion(questionId: AtlasId): Promise<AtlasQuestion> {
    return this.getOne<AtlasQuestion>(`/questions/${enc(questionId)}`);
  }

  listDomainQuestions(domainId: AtlasId, filters: QuestionFilters = {}): Promise<AtlasQuestion[]> {
    return this.getAll<AtlasQuestion>(`/domains/${enc(domainId)}/questions`, {
      difficulty: filters.difficulty,
      questionType: filters.questionType,
    });
  }

  sampleQuestions(params: SampleQuestionsParams): Promise<AtlasQuestion[]> {
    return this.getAll<AtlasQuestion>("/questions/sample", {
      domainId: params.domainId,
      count: params.count,
      difficulty: params.difficulty,
      questionType: params.questionType,
    });
  }

  getScaleTable(sectionId: AtlasId, version?: number): Promise<AtlasScaleTable> {
    return this.getOne<AtlasScaleTable>(`/sections/${enc(sectionId)}/scale-table`, { version });
  }

  // ─── Transport ────────────────────────────────────────────────────────────

  private async getOne<T>(path: string, query: Query = {}): Promise<T> {
    const body = await this.request(path, query);
    if (!isObject(body)) {
      throw new AtlasError("INVALID_RESPONSE", `Atlas returned a non-object body for ${path}`);
    }
    return body as T;
  }

  // Accepts either a bare array or the cursor envelope { data, nextCursor },
  // following cursors until the collection is exhausted.
  private async getAll<T>(path: string, query: Query = {}): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < MAX_PAGES; page++) {
      const body = await this.request(path, { ...query, cursor });

      if (Array.isArray(body)) return [...items, ...(body as T[])];

      if (!isObject(body) || !Array.isArray(body.data)) {
        throw new AtlasError("INVALID_RESPONSE", `Atlas returned an unexpected collection shape for ${path}`);
      }
      items.push(...(body.data as T[]));

      const next = body.nextCursor;
      if (next === null || next === undefined) return items;
      if (typeof next !== "string") {
        throw new AtlasError("INVALID_RESPONSE", `Atlas returned a non-string nextCursor for ${path}`);
      }
      cursor = next;
    }

    throw new AtlasError("INVALID_RESPONSE", `Atlas pagination for ${path} exceeded ${MAX_PAGES} pages`);
  }

  private async request(path: string, query: Query): Promise<unknown> {
    const url = new URL(`${this.baseUrl}/api/v1${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: "GET",
        headers: { "X-Internal-API-Key": this.apiKey, Accept: "application/json" },
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
    } catch (cause) {
      throw new AtlasError("NETWORK_ERROR", `Atlas request to ${path} failed`, { cause });
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (cause) {
      if (!response.ok) {
        throw new AtlasError(fallbackCode(response.status), `Atlas returned ${response.status} for ${path}`, {
          status: response.status,
          cause,
        });
      }
      throw new AtlasError("INVALID_RESPONSE", `Atlas returned non-JSON for ${path}`, {
        status: response.status,
        cause,
      });
    }

    if (!response.ok) throw toAtlasError(body, response.status, path);
    return body;
  }
}

function toAtlasError(body: unknown, status: number, path: string): AtlasError {
  const error = isObject(body) && isObject(body.error) ? body.error : null;
  const code = error?.code;
  if (error && typeof code === "string" && ATLAS_SERVER_ERROR_CODES.includes(code as AtlasErrorCode)) {
    const message = typeof error.message === "string" ? error.message : `Atlas returned ${status}`;
    return new AtlasError(code as AtlasErrorCode, message, { status, details: error.details });
  }
  return new AtlasError(fallbackCode(status), `Atlas returned ${status} for ${path} without a valid error envelope`, {
    status,
  });
}

function fallbackCode(status: number): AtlasErrorCode {
  return STATUS_TO_CODE[status] ?? "INTERNAL_ERROR";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function enc(id: AtlasId): string {
  return encodeURIComponent(id);
}
