import type { LLMInteractionItem } from "core";
import { describe, expect, it } from "vitest";

import { appendItemsToLLMLog, type LLMLog } from "./useLLMLog";

const initialLog: LLMLog = {
  loading: true,
  interactions: new Map(),
  order: [],
};

describe("FIM console log", () => {
  it("collects a complete FIM interaction", () => {
    const common = { interactionId: "fim-1", timestamp: 1 };
    const items: LLMInteractionItem[] = [
      {
        ...common,
        kind: "startFim",
        prefix: "const value = ",
        suffix: ";",
        options: { model: "qwen-coder" },
        provider: "openai",
      },
      { ...common, kind: "chunk", chunk: "42" },
      {
        ...common,
        kind: "success",
        promptTokens: 3,
        generatedTokens: 1,
        thinkingTokens: 0,
        usage: undefined,
      },
    ];

    const log = appendItemsToLLMLog(initialLog, items);

    expect(log.order).toEqual(["fim-1"]);
    expect(log.interactions.get("fim-1")?.start?.prefix).toBe(
      "const value = ",
    );
    expect(log.interactions.get("fim-1")?.results[0][0].chunk).toBe("42");
    expect(log.interactions.get("fim-1")?.end?.kind).toBe("success");
  });

  it("ignores events that did not begin with a FIM request", () => {
    const log = appendItemsToLLMLog(initialLog, [
      {
        interactionId: "unknown",
        timestamp: 1,
        kind: "chunk",
        chunk: "not retained",
      },
    ]);

    expect(log.order).toEqual([]);
    expect(log.interactions.size).toBe(0);
  });
});
