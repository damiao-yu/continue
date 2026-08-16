import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../llm/countTokens.js", () => ({
  countTokens: (value: string) => value.length,
  getTokenCountingBufferSafety: () => 0,
  pruneLinesFromTop: (value: string, budget: number) => value.slice(-budget),
  pruneLinesFromBottom: (value: string, budget: number) =>
    value.slice(0, budget),
}));

import { buildFimPrompt } from "./FimPromptBuilder.js";

function helper(maxPromptTokens = 16_384) {
  return {
    filepath: "file:///workspace/src/current.ts",
    modelName: "deepseek-v4-flash",
    fullPrefix: "p".repeat(20_000),
    fullSuffix: "s".repeat(8_000),
    workspaceUris: ["file:///workspace"],
    lang: {
      name: "TypeScript",
      singleLineComment: "//",
      topLevelKeywords: [],
    },
    options: { maxPromptTokens },
  } as any;
}

function llm(contextLength: number) {
  return {
    contextLength,
    model: "deepseek-v4-flash",
    providerName: "deepseek",
    completionOptions: { maxTokens: 256 },
  } as any;
}

describe("buildFimPrompt", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    [8_000, 7_744],
    [32_000, 16_384],
    [128_000, 16_384],
    [1_000_000, 16_384],
  ])("adapts the prompt budget for a %i token model", (window, maximum) => {
    const result = buildFimPrompt({
      helper: helper(),
      llm: llm(window),
      candidates: [],
      workspaceDirs: ["file:///workspace"],
    });
    expect(result.prompt.stats.totalTokens).toBeLessThanOrEqual(maximum);
  });

  it("honors an explicit larger override within the model window", () => {
    const result = buildFimPrompt({
      helper: helper(24_000),
      llm: llm(128_000),
      candidates: [],
      workspaceDirs: ["file:///workspace"],
    });
    expect(result.prompt.stats.totalTokens).toBe(24_000);
  });

  it("reports zero repository tokens when no context was selected", () => {
    const result = buildFimPrompt({
      helper: helper(),
      llm: llm(32_000),
      candidates: [],
      workspaceDirs: ["file:///workspace"],
    });
    expect(result.prompt.stats.repositoryTokens).toBe(0);
    expect(result.prompt.stats.sources).toEqual({});
  });

  it("keeps repository context stable at the start of the native prefix", () => {
    const result = buildFimPrompt({
      helper: helper(),
      llm: llm(1_000_000),
      candidates: [
        {
          source: "import",
          filepath: "file:///workspace/src/model.ts",
          content: "export interface User { id: string }",
        },
      ],
      workspaceDirs: ["file:///workspace"],
    });
    expect(result.prompt.prefix).toContain("Path: src/model.ts");
    expect(result.prompt.prefix.indexOf("Path: src/model.ts")).toBeLessThan(
      result.prompt.prefix.indexOf("pppp"),
    );
    expect(result.prompt.stats.sources).toEqual({ import: 1 });
  });
});
