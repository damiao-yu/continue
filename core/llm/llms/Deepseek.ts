import { streamSse } from "@continuedev/fetch";
import { getDeepSeekFimEndpoint } from "@continuedev/openai-adapters";
import { CompletionOptions, LLMOptions } from "../../index.js";
import { osModelsEditPrompt } from "../templates/edit.js";

import OpenAI from "./OpenAI.js";

class Deepseek extends OpenAI {
  static providerName = "deepseek";
  protected supportsReasoningField = false;
  protected supportsReasoningDetailsField = false;
  protected supportsReasoningContentField = true;
  static defaultOptions: Partial<LLMOptions> = {
    apiBase: "https://api.deepseek.com/",
    model: "deepseek-v4-flash",
    promptTemplates: {
      edit: osModelsEditPrompt,
    },
    useLegacyCompletionsEndpoint: false,
  };
  maxStopWords: number | undefined = 16;

  supportsFim(): boolean {
    // FIM is supported on DeepSeek V4 models (flash and pro) in non-thinking mode.
    // Reasoning models (deepseek-r1, deepseek-reasoner) do not support FIM.
    const model = (this.model ?? "").toLowerCase();
    if (model.includes("r1") || model.includes("reasoner")) {
      return false;
    }
    return true;
  }

  async *_streamFim(
    prefix: string,
    suffix: string,
    signal: AbortSignal,
    options: CompletionOptions,
  ): AsyncGenerator<string> {
    const endpoint = getDeepSeekFimEndpoint(this.apiBase!);
    const resp = await this.fetch(endpoint, {
      method: "POST",
      body: JSON.stringify({
        model: options.model,
        prompt: prefix,
        suffix,
        max_tokens: options.maxTokens,
        temperature: options.temperature,
        top_p: options.topP,
        stop: options.stop,
        stream: true,
      }),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      signal,
    });
    for await (const chunk of streamSse(resp)) {
      yield chunk.choices[0].text;
    }
  }
}

export default Deepseek;
