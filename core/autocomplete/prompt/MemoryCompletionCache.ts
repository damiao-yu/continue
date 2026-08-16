import { createHash } from "node:crypto";

export interface CompletionCacheScope {
  promptVersion: string;
  provider: string;
  model: string;
  filepath: string;
  contextFingerprint: string;
  suffix: string;
}

interface CacheEntry {
  scopeKey: string;
  prefix: string;
  completion: string;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function scopeKey(scope: CompletionCacheScope): string {
  return [
    scope.promptVersion,
    scope.provider,
    scope.model,
    scope.filepath,
    scope.contextFingerprint,
    hash(scope.suffix),
  ].join("\0");
}

export class MemoryCompletionCache {
  private entries = new Map<string, CacheEntry>();

  constructor(private readonly capacity = 256) {}

  get(
    scope: CompletionCacheScope,
    prefix: string,
  ): { completion: string; kind: "exact" | "typed-through" } | undefined {
    const expectedScope = scopeKey(scope);
    let best: CacheEntry | undefined;
    for (const entry of this.entries.values()) {
      if (
        entry.scopeKey === expectedScope &&
        prefix.startsWith(entry.prefix) &&
        (!best || entry.prefix.length > best.prefix.length)
      ) {
        best = entry;
      }
    }
    if (!best) return undefined;
    const typed = prefix.slice(best.prefix.length);
    if (!best.completion.startsWith(typed)) return undefined;
    this.touch(best);
    return {
      completion: best.completion.slice(typed.length),
      kind: typed.length === 0 ? "exact" : "typed-through",
    };
  }

  put(scope: CompletionCacheScope, prefix: string, completion: string): void {
    const key = `${scopeKey(scope)}\0${hash(prefix)}`;
    this.entries.delete(key);
    this.entries.set(key, { scopeKey: scopeKey(scope), prefix, completion });
    while (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (!oldest) break;
      this.entries.delete(oldest);
    }
  }

  clear(): void {
    this.entries.clear();
  }

  private touch(entry: CacheEntry): void {
    for (const [key, candidate] of this.entries) {
      if (candidate === entry) {
        this.entries.delete(key);
        this.entries.set(key, entry);
        return;
      }
    }
  }
}
