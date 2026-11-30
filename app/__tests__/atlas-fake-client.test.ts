import { describe, it, expect } from "vitest";
import { FakeAtlasClient, defaultAtlasFixtures } from "@/lib/atlas/fake-client";
import { AtlasError } from "@/lib/atlas/types";

// A sequence-driven RNG so sampling order is deterministic.
function seq(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("FakeAtlasClient — taxonomy (matches atlas#8)", () => {
  const atlas = new FakeAtlasClient();

  it("serves ACT and SAT subjects", async () => {
    const subjects = await atlas.getSubjects();
    expect(subjects.map((s) => s.name)).toEqual(["ACT", "SAT"]);
  });

  it("serves the five ACT sections with official format facts", async () => {
    const sections = await atlas.getSections("act");
    expect(sections.map((s) => [s.displayName, s.timeLimitMinutes, s.questionCount])).toEqual([
      ["Math", 60, 60],
      ["English", 45, 75],
      ["Reading", 35, 40],
      ["Science", 35, 40],
      ["Writing", 40, 1],
    ]);
  });

  it("serves the two SAT sections", async () => {
    const sections = await atlas.getSections("sat");
    expect(sections.map((s) => s.displayName)).toEqual(["Math", "Reading and Writing"]);
  });

  it("serves the 23 domains from the seeded taxonomy", () => {
    expect(defaultAtlasFixtures.domains).toHaveLength(23);
  });

  it("serves domains scoped to their section", async () => {
    const domains = await atlas.getDomains("act-math");
    expect(domains.map((d) => d.name)).toEqual([
      "Number & Quantity",
      "Algebra",
      "Functions",
      "Geometry",
      "Statistics & Probability",
    ]);
    expect(domains.every((d) => d.sectionId === "act-math")).toBe(true);
  });

  it("rejects unknown IDs with NOT_FOUND, like Atlas", async () => {
    await expect(atlas.getSections("nope")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(atlas.getDomains("nope")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(atlas.getQuestion("nope")).rejects.toBeInstanceOf(AtlasError);
  });
});

describe("FakeAtlasClient — fixture content rules", () => {
  it("every multiple-choice question has exactly one correct choice", () => {
    for (const q of defaultAtlasFixtures.questions.filter((q) => q.questionType === "Multiple Choice")) {
      expect(q.answerChoices.filter((c) => c.isCorrect), q.id).toHaveLength(1);
    }
  });

  it("every wrong choice carries a commonMistake (Atlas standing principle)", () => {
    for (const q of defaultAtlasFixtures.questions) {
      for (const c of q.answerChoices.filter((c) => !c.isCorrect)) {
        expect(c.commonMistake, `${q.id} ${c.choiceLetter}`).toBeTruthy();
      }
    }
  });

  it("Grid-In and Essay questions have no answer choices", () => {
    for (const q of defaultAtlasFixtures.questions.filter((q) => q.questionType !== "Multiple Choice")) {
      expect(q.answerChoices, q.id).toEqual([]);
    }
  });

  it("every question points at a domain in its own section", () => {
    for (const q of defaultAtlasFixtures.questions) {
      const domain = defaultAtlasFixtures.domains.find((d) => d.id === q.domainId);
      expect(domain?.sectionId, q.id).toBe(q.sectionId);
    }
  });
});

describe("FakeAtlasClient — questions", () => {
  it("lists a domain's questions with optional filters", async () => {
    const atlas = new FakeAtlasClient();
    expect(await atlas.listDomainQuestions("act-math-algebra")).toHaveLength(3);
    expect(await atlas.listDomainQuestions("act-math-algebra", { difficulty: "TWO" })).toHaveLength(1);
    expect(await atlas.listDomainQuestions("act-math-algebra", { questionType: "Grid-In" })).toHaveLength(0);
  });

  it("never serves inactive questions", async () => {
    const fixtures = structuredClone(defaultAtlasFixtures);
    fixtures.questions[0].active = false;
    const atlas = new FakeAtlasClient({ fixtures });
    const ids = (await atlas.listDomainQuestions("act-math-algebra")).map((q) => q.id);
    expect(ids).not.toContain(fixtures.questions[0].id);
  });

  it("returns copies, so callers cannot mutate the fixtures", async () => {
    const atlas = new FakeAtlasClient();
    const q = await atlas.getQuestion("q-act-alg-1");
    q.answerChoices[0].isCorrect = false;
    expect((await atlas.getQuestion("q-act-alg-1")).answerChoices[0].isCorrect).toBe(true);
  });
});

describe("FakeAtlasClient — sampleQuestions", () => {
  it("returns a non-repeating sample of the requested size", async () => {
    const atlas = new FakeAtlasClient({ random: seq(0.9, 0.1, 0.5) });
    const sample = await atlas.sampleQuestions({ domainId: "act-math-algebra", count: 2 });
    expect(sample).toHaveLength(2);
    expect(new Set(sample.map((q) => q.id)).size).toBe(2);
  });

  it("returns every question when count exceeds the pool", async () => {
    const atlas = new FakeAtlasClient();
    const sample = await atlas.sampleQuestions({ domainId: "act-math-algebra", count: 50 });
    expect(sample).toHaveLength(3);
  });

  it("is driven by the injected RNG", async () => {
    const a = await new FakeAtlasClient({ random: seq(0) }).sampleQuestions({ domainId: "act-math-algebra", count: 1 });
    const b = await new FakeAtlasClient({ random: seq(0.99) }).sampleQuestions({ domainId: "act-math-algebra", count: 1 });
    expect(a[0].id).toBe("q-act-alg-1");
    expect(b[0].id).toBe("q-act-alg-3");
  });

  it("rejects a non-positive or fractional count with VALIDATION_ERROR", async () => {
    const atlas = new FakeAtlasClient();
    await expect(atlas.sampleQuestions({ domainId: "act-math-algebra", count: 0 })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await expect(atlas.sampleQuestions({ domainId: "act-math-algebra", count: 1.5 })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });
});

describe("FakeAtlasClient — scale tables (Atlas ADR-007)", () => {
  const atlas = new FakeAtlasClient();

  it("returns the active table when no version is given", async () => {
    const table = await atlas.getScaleTable("act-math");
    expect(table).toMatchObject({ version: 2, active: true });
  });

  it("returns a historical version when asked, to reproduce old scores", async () => {
    const table = await atlas.getScaleTable("act-math", 1);
    expect(table).toMatchObject({ version: 1, active: false });
  });

  it("rejects a missing version or a section with no table with NOT_FOUND", async () => {
    await expect(atlas.getScaleTable("act-math", 9)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(atlas.getScaleTable("act-science")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
