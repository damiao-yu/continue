import { describe, expect, it } from "vitest";

import { LLMLogger } from "../logger.js";
import { LLMClasses } from "./index.js";

describe("FIM provider registry", () => {
  it("constructs every registered provider from model configuration", () => {
    const logger = new LLMLogger();
    const providerNames = new Set<string>();

    for (const Provider of LLMClasses) {
      const providerName = Provider.providerName;
      expect(providerName).toBeTruthy();
      expect(providerNames.has(providerName)).toBe(false);
      providerNames.add(providerName);

      const llm = new Provider({
        model:
          providerName === "vertexai"
            ? "gemini-2.0-flash"
            : Provider.defaultOptions?.model ?? "fim-test-model",
        title: `${providerName}-test`,
        uniqueId: "provider-test",
        logger,
        apiKey: "test-key",
      });
      expect(llm.providerName).toBe(providerName);
    }

    expect(providerNames.size).toBe(LLMClasses.length);
  });
});
