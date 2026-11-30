import "server-only";
import { CachedAtlasClient } from "./cached-client";
import { MemoryCacheStore, type CacheStore } from "./cache-store";
import { FakeAtlasClient } from "./fake-client";
import { HttpAtlasClient } from "./http-client";
import { RedisCacheStore } from "./redis-store";
import type { AtlasClient } from "./client";
import type { AtlasSubject } from "./types";

// Public entry point for Atlas content. Server-only: the Atlas API key and the
// unstripped answer key must never reach a client bundle.
//
// Selection, from environment:
//   ATLAS_BASE_URL + ATLAS_API_KEY set -> HttpAtlasClient
//   neither set, outside production    -> FakeAtlasClient (local dev before Atlas is hosted)
//   production without both            -> startup error, never a silent fake
//   REDIS_URL set                      -> Redis cache, otherwise in-memory (dev only)

export type { AtlasClient } from "./client";
export { CachedAtlasClient } from "./cached-client";
export { toPublicQuestion, type PublicQuestion, type PublicAnswerChoice } from "./public-question";
export * from "./types";

export function createAtlas(env: NodeJS.ProcessEnv = process.env): CachedAtlasClient {
  const isProduction = env.NODE_ENV === "production";
  const baseUrl = env.ATLAS_BASE_URL;
  const apiKey = env.ATLAS_API_KEY;

  let inner: AtlasClient;
  if (baseUrl && apiKey) {
    inner = new HttpAtlasClient({ baseUrl, apiKey });
  } else if (baseUrl || apiKey) {
    throw new Error("ATLAS_BASE_URL and ATLAS_API_KEY must be set together");
  } else if (isProduction) {
    throw new Error("ATLAS_BASE_URL and ATLAS_API_KEY are required in production");
  } else {
    inner = new FakeAtlasClient();
  }

  let cache: CacheStore;
  if (env.REDIS_URL) {
    cache = new RedisCacheStore(env.REDIS_URL);
  } else if (isProduction) {
    throw new Error("REDIS_URL is required in production");
  } else {
    cache = new MemoryCacheStore();
  }

  return new CachedAtlasClient(inner, cache);
}

const globalForAtlas = global as unknown as { atlas: CachedAtlasClient | undefined };

// Lazily created so importing this module never needs Atlas env at build time.
export function getAtlas(): CachedAtlasClient {
  if (!globalForAtlas.atlas) globalForAtlas.atlas = createAtlas();
  return globalForAtlas.atlas;
}

// Resolves product-level test names ("ACT", "SAT") to Atlas subjects. Atlas
// subject names are stable identifiers; display text comes from displayName.
export async function getSubjectsByName(names: readonly string[]): Promise<AtlasSubject[]> {
  const subjects = await getAtlas().getSubjects();
  return names.map((name) => {
    const subject = subjects.find((s) => s.name === name && s.active);
    if (!subject) throw new Error(`Atlas has no active subject named ${name}`);
    return subject;
  });
}
