import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";

import { LLMLogger } from "../llm/logger.js";
import { FimConfigService } from "./FimConfigService.js";

const temporaryDirectories: string[] = [];

function createService(contents?: unknown) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "continue-fim-"));
  temporaryDirectories.push(directory);
  const configPath = path.join(directory, "config.yaml");
  if (contents !== undefined) {
    fs.writeFileSync(configPath, YAML.stringify(contents));
  }
  return {
    configPath,
    service: new FimConfigService(new LLMLogger(), "test-id", configPath),
  };
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("FimConfigService", () => {
  it("creates an empty fim-v1 config when none exists", async () => {
    const { configPath, service } = createService();
    await service.initialize();

    expect(service.getSnapshot().config).toEqual({
      schema: "fim-v1",
      models: [],
    });
    expect(YAML.parse(fs.readFileSync(configPath, "utf8"))).toEqual({
      schema: "fim-v1",
      models: [],
    });
  });

  it("rejects legacy configs without overwriting them", async () => {
    const legacy = { name: "legacy", version: "1", models: [] };
    const { configPath, service } = createService(legacy);
    const before = fs.readFileSync(configPath, "utf8");

    await service.initialize();

    expect(service.getSnapshot().errors[0]).toContain(
      "Legacy Continue configs",
    );
    expect(fs.readFileSync(configPath, "utf8")).toBe(before);
  });

  it("rejects duplicate model names", async () => {
    const { service } = createService({
      schema: "fim-v1",
      models: [
        { name: "codestral", provider: "mistral", model: "codestral-latest" },
        { name: "codestral", provider: "mistral", model: "codestral-2" },
      ],
    });
    await service.initialize();

    expect(service.getSnapshot().errors[0]).toContain("must be unique");
  });

  it("rejects malformed declared option fields", async () => {
    const { service } = createService({
      schema: "fim-v1",
      requestOptions: "not-an-object",
      models: [],
    });
    await service.initialize();

    expect(service.getSnapshot().errors[0]).toContain(
      "requestOptions must be an object",
    );
  });

  it("falls back to the first model and preserves provider fields", async () => {
    const { service } = createService({
      schema: "fim-v1",
      selectedModel: "missing",
      models: [
        {
          name: "local",
          provider: "ollama",
          model: "qwen2.5-coder",
          apiBase: "http://localhost:11434",
          customProviderOption: { enabled: true },
        },
      ],
    });
    await service.initialize();

    const snapshot = service.getSnapshot();
    expect(snapshot.selectedModel?.name).toBe("local");
    expect(snapshot.warnings[0]).toContain('does not exist; using "local"');
    expect(snapshot.config.models[0].customProviderOption).toEqual({
      enabled: true,
    });
    expect(service.getSelectedModel()?.title).toBe("local");
  });

  it("adds, selects, and deletes models while keeping selectedModel valid", async () => {
    const { service } = createService({ schema: "fim-v1", models: [] });
    await service.initialize();

    await service.addModel({ name: "one", provider: "ollama", model: "one" });
    await service.addModel({ name: "two", provider: "ollama", model: "two" });
    expect(service.getSnapshot().config.selectedModel).toBe("two");

    await service.selectModel("one");
    await service.deleteModel("one");
    expect(service.getSnapshot().config.selectedModel).toBe("two");

    await expect(
      service.addModel({ name: "two", provider: "ollama", model: "duplicate" }),
    ).rejects.toThrow("already exists");
  });

  it("stops providing a model when the model list is empty", async () => {
    const { service } = createService({ schema: "fim-v1", models: [] });
    await service.initialize();

    expect(service.getSelectedModel()).toBeUndefined();
    expect(
      (await service.loadConfig()).config?.modelsByRole.autocomplete,
    ).toEqual([]);
  });

  it("uses the DeepSeek V4 1M context window unless explicitly overridden", async () => {
    const { service } = createService({
      schema: "fim-v1",
      models: [
        {
          name: "deepseek",
          provider: "deepseek",
          model: "deepseek-v4-flash",
          apiKey: "test-key",
        },
      ],
    });
    await service.initialize();
    expect(service.getSelectedModel()?.contextLength).toBe(1_000_000);
  });

  it("passes explicit context and completion settings to the provider", async () => {
    const { service } = createService({
      schema: "fim-v1",
      models: [
        {
          name: "deepseek",
          provider: "deepseek",
          model: "deepseek-coder",
          apiKey: "test-key",
          contextLength: 128_000,
          completionOptions: {
            temperature: 0,
            maxTokens: 256,
          },
        },
      ],
    });
    await service.initialize();

    const model = service.getSelectedModel();
    expect(model?.contextLength).toBe(128_000);
    expect(model?.completionOptions.temperature).toBe(0);
    expect(model?.completionOptions.maxTokens).toBe(256);
  });

  it("rejects invalid context lengths", async () => {
    const { service } = createService({
      schema: "fim-v1",
      models: [
        {
          name: "invalid",
          provider: "deepseek",
          model: "deepseek-coder",
          contextLength: 0,
        },
      ],
    });
    await service.initialize();

    expect(service.getSnapshot().errors[0]).toContain(
      "contextLength must be a positive integer",
    );
  });
});
