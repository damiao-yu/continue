import { describe, expect, it } from "vitest";

import {
  buildDeepSeekFimRequestBody,
  getDeepSeekFimEndpoint,
} from "./DeepSeek.js";

describe("getDeepSeekFimEndpoint", () => {
  it.each([
    "https://api.deepseek.com",
    "https://api.deepseek.com/",
    "https://api.deepseek.com/beta",
    "https://api.deepseek.com/beta/",
  ])("normalizes %s to the DeepSeek FIM endpoint", (apiBase) => {
    expect(getDeepSeekFimEndpoint(apiBase).toString()).toBe(
      "https://api.deepseek.com/beta/completions",
    );
  });

  it("preserves a custom base path without duplicating beta", () => {
    expect(
      getDeepSeekFimEndpoint(
        "https://gateway.example.com/deepseek/beta/",
      ).toString(),
    ).toBe("https://gateway.example.com/deepseek/beta/completions");
  });
});

describe("buildDeepSeekFimRequestBody", () => {
  it("only includes parameters supported by the DeepSeek FIM API", () => {
    const request = buildDeepSeekFimRequestBody({
      model: "deepseek-v4-flash",
      prompt: "function fib(n) {",
      suffix: "\n}",
      max_tokens: 32,
      temperature: 0,
      top_p: 1,
      stop: ["<END>"],
      stream: true,
      frequency_penalty: 0.5,
      presence_penalty: 0.5,
    });

    expect(request).toEqual({
      model: "deepseek-v4-flash",
      prompt: "function fib(n) {",
      suffix: "\n}",
      max_tokens: 32,
      temperature: 0,
      top_p: 1,
      stop: ["<END>"],
      stream: true,
    });
    expect(request).not.toHaveProperty("frequency_penalty");
    expect(request).not.toHaveProperty("presence_penalty");
  });
});
