import { describe, it, expect, vi, beforeEach } from "vitest";
import { CachedAtlasClient, CACHE_TTL_SECONDS, cacheKeys } from "@/lib/atlas/cached-client";
import { MemoryCacheStore, type CacheStore } from "@/lib/atlas/cache-store";
import { FakeAtlasClient } from "@/lib/atlas/fake-client";
import { AtlasError } from "@/lib/atlas/types";
import type { AtlasClient } from "@/lib/atlas/client";

// Wraps every FakeAtlasClient method in a spy so tests can count Atlas calls.
function spiedAtlas() {
  const fake = new FakeAtlasClient();
  const inner = {
    getSubjects: vi.fn(() => fake.getSubjects()),
    getSections: vi.fn((id: string) => fake.getSections(id)),
    getDomains: vi.fn((id: string) => fake.getDomains(id)),
    getQuestion: vi.fn((id: string) => fake.getQuestion(id)),
    listDomainQuestions: vi.fn((id: string) => fake.listDomainQuestions(id)),
    sampleQuestions: vi.fn((p: Parameters<AtlasClient["sampleQuestions"]>[0]) => fake.sampleQuestions(p)),
    getScaleTable: vi.fn((id: string, v?: number) => fake.getScaleTable(id, v)),
  } satisfies AtlasClient;
  return inner;
}

class BrokenCacheStore implements CacheStore {
  get = vi.fn(async (): Promise<string | null> => {
    throw new Error("ECONNREFUSED");
  });
  set = vi.fn(async (): Promise<void> => {
    throw new Error("ECONNREFUSED");
  });
}

let inner: ReturnType<typeof spiedAtlas>;
let now: number;
let store: MemoryCacheStore;
let atlas: CachedAtlasClient;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  inner = spiedAtlas();
  now = 1_000_000;
  store = new MemoryCacheStore(() => now);
  atlas = new CachedAtlasClient(inner, store);
});

describe("CachedAtlasClient — section question pool", () => {
  it("caches under questions:{testId}:{sectionId} (planning/data.md)", async () => {
    await atlas.getSectionQuestionPool("act", "act-math");
    expect(await store.get("questions:act:act-math")).not.toBeNull();
  });

  it("collects every active question across the section's domains", async () => {
    const pool = await atlas.getSectionQuestionPool("act", "act-math");
    expect(pool.map((q) => q.id).sort()).toEqual(["q-act-alg-1", "q-act-alg-2", "q-act-alg-3", "q-act-geo-1"]);
  });

  it("serves a hit from cache with no Atlas call", async () => {
    await atlas.getSectionQuestionPool("act", "act-math");
    const callsAfterMiss = inner.listDomainQuestions.mock.calls.length;
    await atlas.getSectionQuestionPool("act", "act-math");
    expect(inner.listDomainQuestions.mock.calls.length).toBe(callsAfterMiss);
  });

  it("calls Atlas again once the 1 hour TTL expires", async () => {
    await atlas.getSectionQuestionPool("act", "act-math");
    const callsAfterMiss = inner.listDomainQuestions.mock.calls.length;
    now += CACHE_TTL_SECONDS.questionPool * 1000;
    await atlas.getSectionQuestionPool("act", "act-math");
    expect(inner.listDomainQuestions.mock.calls.length).toBeGreaterThan(callsAfterMiss);
  });

  it("rejects a section that does not belong to the test, and caches nothing", async () => {
    await expect(atlas.getSectionQuestionPool("sat", "act-math")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await store.get("questions:sat:act-math")).toBeNull();
  });

  it("skips inactive (superseded) domains", async () => {
    inner.getDomains.mockResolvedValueOnce([
      { id: "act-math-algebra", sectionId: "act-math", name: "Algebra", active: false, supersededByDomainIds: ["x"] },
      { id: "act-math-geometry", sectionId: "act-math", name: "Geometry", active: true, supersededByDomainIds: [] },
    ]);
    const pool = await atlas.getSectionQuestionPool("act", "act-math");
    expect(pool.map((q) => q.id)).toEqual(["q-act-geo-1"]);
  });
});

describe("CachedAtlasClient — taxonomy", () => {
  it("caches subjects, sections, and domains", async () => {
    await atlas.getSubjects();
    await atlas.getSubjects();
    await atlas.getSections("act");
    await atlas.getSections("act");
    await atlas.getDomains("act-math");
    await atlas.getDomains("act-math");
    expect(inner.getSubjects).toHaveBeenCalledTimes(1);
    expect(inner.getSections).toHaveBeenCalledTimes(1);
    expect(inner.getDomains).toHaveBeenCalledTimes(1);
  });
});

describe("CachedAtlasClient — scale tables", () => {
  it("caches a requested version with the long TTL", async () => {
    await atlas.getScaleTable("act-math", 1);
    now += CACHE_TTL_SECONDS.activeScaleTable * 1000 * 5;
    await atlas.getScaleTable("act-math", 1);
    expect(inner.getScaleTable).toHaveBeenCalledTimes(1);
  });

  it("caches the active table with the short TTL, so a newly published version is picked up", async () => {
    await atlas.getScaleTable("act-math");
    await atlas.getScaleTable("act-math");
    expect(inner.getScaleTable).toHaveBeenCalledTimes(1);
    now += CACHE_TTL_SECONDS.activeScaleTable * 1000;
    await atlas.getScaleTable("act-math");
    expect(inner.getScaleTable).toHaveBeenCalledTimes(2);
  });

  it("also stores the active table under its concrete version", async () => {
    const active = await atlas.getScaleTable("act-math");
    const byVersion = await atlas.getScaleTable("act-math", active.version);
    expect(byVersion).toEqual(active);
    expect(inner.getScaleTable).toHaveBeenCalledTimes(1);
    expect(await store.get(cacheKeys.scaleTable("act-math", active.version))).not.toBeNull();
  });
});

describe("CachedAtlasClient — pass-through", () => {
  it("never caches samples, so every call is a fresh draw", async () => {
    await atlas.sampleQuestions({ domainId: "act-math-algebra", count: 1 });
    await atlas.sampleQuestions({ domainId: "act-math-algebra", count: 1 });
    expect(inner.sampleQuestions).toHaveBeenCalledTimes(2);
  });
});

describe("CachedAtlasClient — failures", () => {
  it("falls back to Atlas when Redis is down, on both read and write", async () => {
    const broken = new BrokenCacheStore();
    const client = new CachedAtlasClient(inner, broken);
    const pool = await client.getSectionQuestionPool("act", "act-math");
    expect(pool).toHaveLength(4);
    expect(broken.get).toHaveBeenCalled();
    expect(broken.set).toHaveBeenCalled();
  });

  it("treats a corrupt cache entry as a miss", async () => {
    await store.set(cacheKeys.subjects(), "{not json", 60);
    const subjects = await atlas.getSubjects();
    expect(subjects).toHaveLength(2);
    expect(inner.getSubjects).toHaveBeenCalledTimes(1);
  });

  it("never caches an Atlas error; the next call retries Atlas", async () => {
    inner.getSubjects.mockRejectedValueOnce(new AtlasError("INTERNAL_ERROR", "boom", { status: 500 }));
    await expect(atlas.getSubjects()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(await atlas.getSubjects()).toHaveLength(2);
    expect(inner.getSubjects).toHaveBeenCalledTimes(2);
  });
});
