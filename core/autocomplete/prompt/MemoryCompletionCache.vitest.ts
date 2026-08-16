import { describe, expect, it } from "vitest";

import {
  CompletionCacheScope,
  MemoryCompletionCache,
} from "./MemoryCompletionCache.js";

const scope: CompletionCacheScope = {
  promptVersion: "fim-prompt-v2",
  provider: "deepseek",
  model: "deepseek-v4-flash",
  filepath: "file:///src/a.ts",
  contextFingerprint: "context-a",
  suffix: "\n}",
};

describe("MemoryCompletionCache", () => {
  it("supports exact and typed-through hits", () => {
    const cache = new MemoryCompletionCache();
    cache.put(scope, "const value = ", "calculateValue();");

    expect(cache.get(scope, "const value = ")).toEqual({
      completion: "calculateValue();",
      kind: "exact",
    });
    expect(cache.get(scope, "const value = calc")).toEqual({
      completion: "ulateValue();",
      kind: "typed-through",
    });
  });

  it("misses when model, context, suffix, file, or typed text changes", () => {
    const cache = new MemoryCompletionCache();
    cache.put(scope, "prefix", "Completion");

    for (const changed of [
      { ...scope, model: "other" },
      { ...scope, contextFingerprint: "context-b" },
      { ...scope, suffix: "different" },
      { ...scope, filepath: "file:///src/b.ts" },
    ]) {
      expect(cache.get(changed, "prefix")).toBeUndefined();
    }
    expect(cache.get(scope, "prefixWrong")).toBeUndefined();
  });

  it("evicts the least recently used entry", () => {
    const cache = new MemoryCompletionCache(2);
    const a = { ...scope, filepath: "a" };
    const b = { ...scope, filepath: "b" };
    const c = { ...scope, filepath: "c" };
    cache.put(a, "a", "A");
    cache.put(b, "b", "B");
    expect(cache.get(a, "a")?.completion).toBe("A");
    cache.put(c, "c", "C");

    expect(cache.get(a, "a")?.completion).toBe("A");
    expect(cache.get(b, "b")).toBeUndefined();
    expect(cache.get(c, "c")?.completion).toBe("C");
  });
});
