import { describe, expect, it, vi } from "vitest";

import { LLMLogger } from "../logger.js";
import Deepseek from "./Deepseek.js";
import { LLMClasses } from "./index.js";

function fimResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const text of chunks) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ choices: [{ text }] })}\n\n`,
            ),
          );
        }
        controller.close();
      },
    }) as any,
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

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
            : (Provider.defaultOptions?.model ?? "fim-test-model"),
        title: `${providerName}-test`,
        uniqueId: "provider-test",
        logger,
        apiKey: "test-key",
      });
      expect(llm.providerName).toBe(providerName);
    }

    expect(providerNames.size).toBe(LLMClasses.length);
  });

  it("sends DeepSeek FIM through the official beta completions API", async () => {
    const llm = new Deepseek({
      apiKey: "test-key",
      apiBase: "https://api.deepseek.com/",
      model: "deepseek-v4-flash",
    });
    const fetch = vi.fn().mockResolvedValue(fimResponse(["account.name"]));
    (llm as any).fetch = fetch;
    (llm as any).useOpenAIAdapterFor = [];

    for await (const _chunk of llm.streamFim(
      "function label(account) {\n  return ",
      "\n}",
      new AbortController().signal,
      {
        log: false,
        maxTokens: 64,
        temperature: 0,
        topP: 1,
        stop: ["<END>"],
      },
    )) {
      // Drain the response so the request lifecycle completes.
    }

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(url.toString()).toBe("https://api.deepseek.com/beta/completions");
    expect(JSON.parse(request.body)).toEqual({
      model: "deepseek-v4-flash",
      prompt: "function label(account) {\n  return ",
      suffix: "\n}",
      max_tokens: 64,
      temperature: 0,
      top_p: 1,
      stop: ["<END>"],
      stream: true,
    });
  });
});
