import { describe, expect, it } from "vitest";

import { getStopTokens } from "./getStopTokens.js";

const language = {
  name: "TypeScript",
  singleLineComment: "//",
  topLevelKeywords: [],
  endOfLine: [";"],
} as any;

describe("getStopTokens", () => {
  it("does not truncate legitimate /src/ paths for DeepSeek FIM", () => {
    expect(
      getStopTokens(undefined, language, "deepseek-v4-flash", "deepseek"),
    ).not.toContain("/src/");
  });

  it("retains model-specific and configured stop tokens", () => {
    const stops = getStopTokens(
      { stop: ["custom"] },
      language,
      "starcoder2",
      "ollama",
    );
    expect(stops).toContain("custom");
    expect(stops).toContain("<file_sep>");
  });
});
