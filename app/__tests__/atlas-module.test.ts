import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("server-only", () => ({}));

const { createAtlas, toPublicQuestion, CachedAtlasClient } = await import("@/lib/atlas");
const { FakeAtlasClient } = await import("@/lib/atlas/fake-client");

describe("createAtlas — environment selection", () => {
  it("uses the fixture fake outside production when Atlas env is unset", () => {
    const atlas = createAtlas({ NODE_ENV: "development" } as NodeJS.ProcessEnv);
    expect(atlas).toBeInstanceOf(CachedAtlasClient);
  });

  it("refuses to start in production without Atlas credentials", () => {
    expect(() => createAtlas({ NODE_ENV: "production", REDIS_URL: "redis://r" } as NodeJS.ProcessEnv)).toThrow(
      /required in production/,
    );
  });

  it("refuses to start in production without Redis", () => {
    expect(() =>
      createAtlas({
        NODE_ENV: "production",
        ATLAS_BASE_URL: "https://atlas",
        ATLAS_API_KEY: "k",
      } as NodeJS.ProcessEnv),
    ).toThrow(/REDIS_URL/);
  });

  it("rejects a half-configured Atlas (URL without key, or key without URL)", () => {
    expect(() => createAtlas({ NODE_ENV: "development", ATLAS_BASE_URL: "https://atlas" } as NodeJS.ProcessEnv)).toThrow(
      /set together/,
    );
    expect(() => createAtlas({ NODE_ENV: "development", ATLAS_API_KEY: "k" } as NodeJS.ProcessEnv)).toThrow(
      /set together/,
    );
  });
});

describe("toPublicQuestion — answer key never reaches the browser", () => {
  it("strips isCorrect, commonMistake, explanation, and lookFor", async () => {
    const atlas = new FakeAtlasClient();
    for (const id of ["q-act-alg-1", "q-act-writing-1"]) {
      const serialized = JSON.stringify(toPublicQuestion(await atlas.getQuestion(id)));
      for (const field of ["isCorrect", "commonMistake", "explanation", "lookFor"]) {
        expect(serialized, `${id} leaked ${field}`).not.toContain(`"${field}"`);
      }
    }
  });

  it("keeps what the student needs to answer", async () => {
    const q = toPublicQuestion(await new FakeAtlasClient().getQuestion("q-act-alg-1"));
    expect(q.body).toContain("8 + 5");
    expect(q.answerChoices.map((c) => c.choiceLetter)).toEqual(["A", "B", "C", "D"]);
  });

  it("does not forward fields Atlas adds later", async () => {
    const q = { ...(await new FakeAtlasClient().getQuestion("q-act-alg-1")), futureSecret: "x" };
    expect(toPublicQuestion(q)).not.toHaveProperty("futureSecret");
  });
});

// Acceptance criterion (#53): no ScoreLab code outside lib/atlas talks to Atlas
// over HTTP. Scans source for the markers an Atlas HTTP call would need.
describe("Atlas service boundary", () => {
  const root = path.resolve(__dirname, "..");
  const scanDirs = ["app", "lib", "components", "types", "proxy.ts"];
  const markers = ["ATLAS_BASE_URL", "ATLAS_API_KEY", "/api/v1/questions", "/api/v1/subjects", "/api/v1/sections"];

  function sourceFiles(target: string): string[] {
    const full = path.join(root, target);
    if (!fs.existsSync(full)) return [];
    if (fs.statSync(full).isFile()) return [full];
    return fs.readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
      const rel = path.join(target, entry.name);
      if (entry.isDirectory()) {
        return ["generated", "node_modules", ".next"].includes(entry.name) ? [] : sourceFiles(rel);
      }
      return /\.(ts|tsx|js|mjs)$/.test(entry.name) ? [path.join(root, rel)] : [];
    });
  }

  it("keeps Atlas HTTP access inside lib/atlas", () => {
    const atlasDir = path.join(root, "lib", "atlas") + path.sep;
    const offenders = scanDirs
      .flatMap(sourceFiles)
      .filter((file) => !file.startsWith(atlasDir))
      .filter((file) => {
        const text = fs.readFileSync(file, "utf8");
        return markers.some((m) => text.includes(m));
      })
      .map((file) => path.relative(root, file));
    expect(offenders).toEqual([]);
  });
});
