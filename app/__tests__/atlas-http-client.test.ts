import { describe, it, expect, vi } from "vitest";
import { HttpAtlasClient } from "@/lib/atlas/http-client";
import { AtlasError } from "@/lib/atlas/types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function clientWith(...responses: Array<Response | Error>) {
  const fetchFn = vi.fn();
  for (const r of responses) {
    if (r instanceof Error) fetchFn.mockRejectedValueOnce(r);
    else fetchFn.mockResolvedValueOnce(r);
  }
  const client = new HttpAtlasClient({
    baseUrl: "https://atlas.internal/",
    apiKey: "test-key",
    fetchFn: fetchFn as unknown as typeof fetch,
  });
  return { client, fetchFn };
}

function calledUrl(fetchFn: ReturnType<typeof vi.fn>, call = 0): URL {
  return fetchFn.mock.calls[call][0] as URL;
}

describe("HttpAtlasClient — requests", () => {
  it("sends the internal API key on every request", async () => {
    const { client, fetchFn } = clientWith(jsonResponse([]));
    await client.getSubjects();
    const init = fetchFn.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)["X-Internal-API-Key"]).toBe("test-key");
  });

  it("builds versioned /api/v1 URLs and trims a trailing slash on the base URL", async () => {
    const { client, fetchFn } = clientWith(jsonResponse([]));
    await client.getSections("act");
    expect(calledUrl(fetchFn).toString()).toBe("https://atlas.internal/api/v1/subjects/act/sections");
  });

  it("URL-encodes IDs", async () => {
    const { client, fetchFn } = clientWith(jsonResponse({ id: "a/b" }));
    await client.getQuestion("a/b");
    expect(calledUrl(fetchFn).pathname).toBe("/api/v1/questions/a%2Fb");
  });

  it("passes sample criteria as query params and omits unset ones", async () => {
    const { client, fetchFn } = clientWith(jsonResponse([]));
    await client.sampleQuestions({ domainId: "d1", count: 3, difficulty: "TWO" });
    const url = calledUrl(fetchFn);
    expect(url.pathname).toBe("/api/v1/questions/sample");
    expect(Object.fromEntries(url.searchParams)).toEqual({ domainId: "d1", count: "3", difficulty: "TWO" });
  });

  it("passes the scale table version only when given", async () => {
    const { client, fetchFn } = clientWith(jsonResponse({ version: 2 }), jsonResponse({ version: 1 }));
    await client.getScaleTable("act-math");
    await client.getScaleTable("act-math", 1);
    expect(calledUrl(fetchFn, 0).search).toBe("");
    expect(calledUrl(fetchFn, 1).searchParams.get("version")).toBe("1");
  });

  it("requires a base URL and API key", () => {
    expect(() => new HttpAtlasClient({ baseUrl: "", apiKey: "k" })).toThrow();
    expect(() => new HttpAtlasClient({ baseUrl: "https://a", apiKey: "" })).toThrow();
  });
});

describe("HttpAtlasClient — collections and pagination", () => {
  it("accepts a bare array", async () => {
    const { client } = clientWith(jsonResponse([{ id: "act" }]));
    expect(await client.getSubjects()).toEqual([{ id: "act" }]);
  });

  it("follows nextCursor until it is null and concatenates pages", async () => {
    const { client, fetchFn } = clientWith(
      jsonResponse({ data: [{ id: "q1" }], nextCursor: "c2" }),
      jsonResponse({ data: [{ id: "q2" }], nextCursor: null }),
    );
    const questions = await client.listDomainQuestions("d1", { questionType: "Multiple Choice" });
    expect(questions.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(calledUrl(fetchFn, 1).searchParams.get("cursor")).toBe("c2");
    expect(calledUrl(fetchFn, 1).searchParams.get("questionType")).toBe("Multiple Choice");
  });

  it("rejects an unexpected collection shape with INVALID_RESPONSE", async () => {
    const { client } = clientWith(jsonResponse({ items: [] }));
    await expect(client.getSubjects()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("rejects a non-object single resource with INVALID_RESPONSE", async () => {
    const { client } = clientWith(jsonResponse([1, 2]));
    await expect(client.getQuestion("q1")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});

describe("HttpAtlasClient — error mapping", () => {
  it.each([
    [404, "NOT_FOUND"],
    [400, "VALIDATION_ERROR"],
    [401, "UNAUTHORIZED"],
    [403, "FORBIDDEN"],
    [500, "INTERNAL_ERROR"],
  ] as const)("maps a %i error envelope to %s with message and details", async (status, code) => {
    const { client } = clientWith(
      jsonResponse({ error: { code, message: "from atlas", details: { field: "x" } } }, status),
    );
    const err = await client.getQuestion("q1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AtlasError);
    expect(err).toMatchObject({ code, status, message: "from atlas", details: { field: "x" } });
  });

  it("falls back to the HTTP status when the envelope is missing", async () => {
    const { client } = clientWith(jsonResponse({ oops: true }, 404));
    await expect(client.getQuestion("q1")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });

  it("falls back to the HTTP status when the envelope has an unknown code", async () => {
    const { client } = clientWith(jsonResponse({ error: { code: "TEAPOT", message: "?" } }, 403));
    await expect(client.getQuestion("q1")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("maps a non-JSON error body (e.g. a proxy 502 page) to INTERNAL_ERROR", async () => {
    const { client } = clientWith(new Response("<html>Bad Gateway</html>", { status: 502 }));
    await expect(client.getQuestion("q1")).rejects.toMatchObject({ code: "INTERNAL_ERROR", status: 502 });
  });

  it("maps a non-JSON success body to INVALID_RESPONSE", async () => {
    const { client } = clientWith(new Response("not json", { status: 200 }));
    await expect(client.getQuestion("q1")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("maps a network failure or timeout to NETWORK_ERROR", async () => {
    const { client } = clientWith(new TypeError("fetch failed"));
    const err = await client.getSubjects().catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "NETWORK_ERROR", status: null });
    expect((err as AtlasError).cause).toBeInstanceOf(TypeError);
  });

  it("never includes the API key in an error message", async () => {
    const { client } = clientWith(new TypeError("fetch failed"));
    const err = (await client.getSubjects().catch((e: unknown) => e)) as AtlasError;
    expect(err.message).not.toContain("test-key");
  });
});
