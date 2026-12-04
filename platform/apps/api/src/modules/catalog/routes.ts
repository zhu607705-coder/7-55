import type { FastifyInstance } from "fastify";
import { chapterListSchema, type Chapter } from "@755/contracts";
import { ReadMicroCache } from "../http/read-cache.js";

export interface CatalogReader {
  listPublicChapters(): Promise<Chapter[]>;
}
export function registerCatalog(
  app: FastifyInstance,
  catalog: CatalogReader,
  readCacheTtlMs = 0,
) {
  const cache = new ReadMicroCache(readCacheTtlMs, 4);
  app.get("/api/v1/chapters", async (request, reply) =>
    cache.sendJson("chapters", request, reply, async () => {
      const items = await catalog.listPublicChapters();
      return chapterListSchema.parse({ items });
    }),
  );
}
