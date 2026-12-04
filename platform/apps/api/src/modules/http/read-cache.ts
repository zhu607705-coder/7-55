import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

interface CacheEntry {
  expiresAt: number;
  etag: string;
  body: string;
}

export function weakEtag(body: string): string {
  return `W/"${createHash("sha256").update(body).digest("hex").slice(0, 24)}"`;
}

export function matchesIfNoneMatch(
  header: string | string[] | undefined,
  etag: string,
): boolean {
  if (!header) return false;
  const normalized = etag.replace(/^W\//, "");
  const raw = Array.isArray(header) ? header.join(",") : header;
  return raw
    .split(",")
    .map((part) => part.trim())
    .some((token) => token === "*" || token.replace(/^W\//, "") === normalized);
}

export class ReadMicroCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs = 0, maxEntries = 64) {
    this.ttlMs = Math.max(0, ttlMs);
    this.maxEntries = Math.max(1, maxEntries);
  }

  invalidate(): void {
    this.entries.clear();
  }

  async sendJson(
    key: string,
    request: FastifyRequest,
    reply: FastifyReply,
    compute: () => Promise<unknown>,
  ) {
    const now = Date.now();
    let entry = this.ttlMs > 0 ? this.entries.get(key) : undefined;
    if (entry && entry.expiresAt <= now) {
      this.entries.delete(key);
      entry = undefined;
    }
    if (!entry) {
      const value = await compute();
      const body = JSON.stringify(value);
      entry = { expiresAt: now + this.ttlMs, etag: weakEtag(body), body };
      if (this.ttlMs > 0) {
        if (this.entries.size >= this.maxEntries) {
          const oldest = this.entries.keys().next().value;
          if (oldest !== undefined) this.entries.delete(oldest);
        }
        this.entries.set(key, entry);
      }
    }
    reply.header("ETag", entry.etag);
    if (matchesIfNoneMatch(request.headers["if-none-match"], entry.etag)) {
      return reply.code(304).send();
    }
    reply.type("application/json; charset=utf-8");
    return reply.send(entry.body);
  }
}
