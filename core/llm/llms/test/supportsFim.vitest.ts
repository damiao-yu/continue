import { describe, expect, it } from "vitest";

import Anthropic from "../Anthropic.js";
import Deepseek from "../Deepseek.js";
import FunctionNetwork from "../FunctionNetwork.js";
import Mistral from "../Mistral.js";
import OpenAI from "../OpenAI.js";
import Vllm from "../Vllm.js";

describe("supportsFim", () => {
  it.each([
    [Vllm, "any-model", false],
    [Anthropic, "claude-3-5-sonnet-latest", false],
    [FunctionNetwork, "any-model", false],
    [OpenAI, "codestral", false],
    [Mistral, "codestral", true],
    [Deepseek, "deepseek-v4-flash", true],
    [Deepseek, "deepseek-v4-pro", true],
    [Deepseek, "deepseek-r1", false],
    [Deepseek, "deepseek-reasoner", false],
  ] as const)("%s with %s returns %s", (LLMClass, model, expected) => {
    const llm = new LLMClass({ model, apiKey: "test-key" });
    expect(llm.supportsFim()).toBe(expected);
  });
});
