import fs from "node:fs";
import path from "node:path";

import YAML from "yaml";

import type {
  ILLM,
  ILLMLogger,
  LLMOptions,
  RequestOptions,
  TabAutocompleteOptions,
} from "../index.js";
import { LLMClasses } from "../llm/llms/index.js";
import { getContinueGlobalPath } from "../util/paths.js";

export interface FimModelConfig {
  name: string;
  provider: string;
  model: string;
  apiKey?: string;
  apiBase?: string;
  contextLength?: number;
  completionOptions?: Record<string, unknown>;
  autocompleteOptions?: Record<string, unknown>;
  requestOptions?: RequestOptions;
  [providerSpecificField: string]: unknown;
}

export interface FimConfig {
  schema: "fim-v1";
  selectedModel?: string;
  models: FimModelConfig[];
  requestOptions?: RequestOptions;
  tabAutocompleteOptions?: Partial<TabAutocompleteOptions>;
}

export interface FimConfigSnapshot {
  configPath: string;
  config: FimConfig;
  selectedModel?: FimModelConfig;
  warnings: string[];
  errors: string[];
}

const DEFAULT_CONFIG: FimConfig = {
  schema: "fim-v1",
  models: [],
};

const ALLOWED_TOP_LEVEL_KEYS = new Set([
  "schema",
  "selectedModel",
  "models",
  "requestOptions",
  "tabAutocompleteOptions",
]);

export class FimConfigService {
  readonly configPath: string;

  private snapshot: FimConfigSnapshot;

  private selectedLlm?: ILLM;
  private listeners = new Set<(snapshot: FimConfigSnapshot) => void>();

  constructor(
    private readonly llmLogger: ILLMLogger,
    private readonly uniqueId: string,
    configPath = path.join(getContinueGlobalPath(), "config.yaml"),
  ) {
    this.configPath = configPath;
    this.snapshot = {
      configPath,
      config: DEFAULT_CONFIG,
      warnings: [],
      errors: [],
    };
  }

  async initialize(): Promise<void> {
    const dir = path.dirname(this.configPath);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(this.configPath)) {
      fs.writeFileSync(this.configPath, YAML.stringify(DEFAULT_CONFIG), {
        mode: 0o600,
      });
    }
    await this.reload();
  }

  dispose(): void {
    fs.unwatchFile(this.configPath);
    this.listeners.clear();
  }

  watch(): void {
    fs.watchFile(this.configPath, { interval: 500 }, () => {
      void this.reload();
    });
  }

  onDidChange(listener: (snapshot: FimConfigSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): FimConfigSnapshot {
    return this.snapshot;
  }

  getSelectedModel(): ILLM | undefined {
    return this.selectedLlm;
  }

  async loadConfig(): Promise<{
    config?: {
      selectedModelByRole: { autocomplete?: ILLM };
      modelsByRole: { autocomplete: ILLM[] };
      tabAutocompleteOptions?: Partial<TabAutocompleteOptions>;
      experimental?: { enableStaticContextualization?: boolean };
    };
  }> {
    return {
      config: {
        selectedModelByRole: { autocomplete: this.selectedLlm },
        modelsByRole: {
          autocomplete: this.selectedLlm ? [this.selectedLlm] : [],
        },
        tabAutocompleteOptions: this.snapshot.config.tabAutocompleteOptions,
      },
    };
  }

  async reload(): Promise<FimConfigSnapshot> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let config = DEFAULT_CONFIG;

    try {
      const raw = YAML.parse(fs.readFileSync(this.configPath, "utf8"));
      config = this.validate(raw);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }

    let selectedModel: FimModelConfig | undefined;
    let selectedLlm: ILLM | undefined;

    if (errors.length === 0) {
      selectedModel = config.models.find(
        (model) => model.name === config.selectedModel,
      );
      if (!selectedModel && config.models.length > 0) {
        selectedModel = config.models[0];
        warnings.push(
          config.selectedModel
            ? `Selected model "${config.selectedModel}" does not exist; using "${selectedModel.name}".`
            : `No selectedModel configured; using "${selectedModel.name}".`,
        );
      }

      if (selectedModel) {
        try {
          selectedLlm = this.createLlm(selectedModel, config.requestOptions);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }
    }

    this.selectedLlm = selectedLlm;
    this.snapshot = {
      configPath: this.configPath,
      config,
      selectedModel,
      warnings,
      errors,
    };
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
    return this.snapshot;
  }

  async addModel(model: FimModelConfig): Promise<void> {
    const config = this.requireWritableConfig();
    if (config.models.some((candidate) => candidate.name === model.name)) {
      throw new Error(`A model named "${model.name}" already exists.`);
    }
    config.models.push(model);
    config.selectedModel = model.name;
    await this.write(this.validate(config));
  }

  async deleteModel(name: string): Promise<void> {
    const config = this.requireWritableConfig();
    const nextModels = config.models.filter((model) => model.name !== name);
    if (nextModels.length === config.models.length) {
      throw new Error(`Model "${name}" does not exist.`);
    }
    config.models = nextModels;
    if (config.selectedModel === name) {
      config.selectedModel = nextModels[0]?.name;
    }
    await this.write(config);
  }

  async selectModel(name: string): Promise<void> {
    const config = this.requireWritableConfig();
    if (!config.models.some((model) => model.name === name)) {
      throw new Error(`Model "${name}" does not exist.`);
    }
    config.selectedModel = name;
    await this.write(config);
  }

  private requireWritableConfig(): FimConfig {
    if (this.snapshot.errors.length > 0) {
      throw new Error(
        "The FIM config is invalid. Fix it before making changes from the sidebar.",
      );
    }
    return structuredClone(this.snapshot.config);
  }

  private async write(config: FimConfig): Promise<void> {
    fs.writeFileSync(this.configPath, YAML.stringify(config), { mode: 0o600 });
    fs.chmodSync(this.configPath, 0o600);
    await this.reload();
  }

  private validate(value: unknown): FimConfig {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("config.yaml must contain a YAML object.");
    }
    const record = value as Record<string, unknown>;
    const unknownKeys = Object.keys(record).filter(
      (key) => !ALLOWED_TOP_LEVEL_KEYS.has(key),
    );
    if (unknownKeys.length > 0) {
      throw new Error(
        `Unsupported fim-v1 fields: ${unknownKeys.join(", ")}. Legacy Continue configs are not migrated automatically.`,
      );
    }
    if (record.schema !== "fim-v1") {
      throw new Error(
        'Unsupported config schema. Expected schema: "fim-v1". Legacy Continue configs are not migrated automatically.',
      );
    }
    if (!Array.isArray(record.models)) {
      throw new Error("models must be an array.");
    }

    const models = record.models.map((candidate, index) => {
      if (
        !candidate ||
        typeof candidate !== "object" ||
        Array.isArray(candidate)
      ) {
        throw new Error(`models[${index}] must be an object.`);
      }
      const model = candidate as Record<string, unknown>;
      for (const key of ["name", "provider", "model"] as const) {
        if (typeof model[key] !== "string" || model[key].trim() === "") {
          throw new Error(
            `models[${index}].${key} must be a non-empty string.`,
          );
        }
      }
      for (const key of ["apiKey", "apiBase"] as const) {
        if (model[key] !== undefined && typeof model[key] !== "string") {
          throw new Error(`models[${index}].${key} must be a string.`);
        }
      }
      if (
        model.contextLength !== undefined &&
        (typeof model.contextLength !== "number" ||
          !Number.isInteger(model.contextLength) ||
          model.contextLength <= 0)
      ) {
        throw new Error(
          `models[${index}].contextLength must be a positive integer.`,
        );
      }
      for (const key of [
        "completionOptions",
        "autocompleteOptions",
        "requestOptions",
      ] as const) {
        if (
          model[key] !== undefined &&
          (!model[key] ||
            typeof model[key] !== "object" ||
            Array.isArray(model[key]))
        ) {
          throw new Error(`models[${index}].${key} must be an object.`);
        }
      }
      return model as unknown as FimModelConfig;
    });

    const duplicate = models.find(
      (model, index) =>
        models.findIndex((candidate) => candidate.name === model.name) !==
        index,
    );
    if (duplicate) {
      throw new Error(
        `Model names must be unique; found duplicate "${duplicate.name}".`,
      );
    }
    if (
      record.selectedModel !== undefined &&
      typeof record.selectedModel !== "string"
    ) {
      throw new Error("selectedModel must be a string when provided.");
    }
    for (const key of ["requestOptions", "tabAutocompleteOptions"] as const) {
      if (
        record[key] !== undefined &&
        (!record[key] ||
          typeof record[key] !== "object" ||
          Array.isArray(record[key]))
      ) {
        throw new Error(`${key} must be an object.`);
      }
    }

    return {
      schema: "fim-v1",
      selectedModel: record.selectedModel as string | undefined,
      models,
      requestOptions: record.requestOptions as RequestOptions | undefined,
      tabAutocompleteOptions: record.tabAutocompleteOptions as
        | Partial<TabAutocompleteOptions>
        | undefined,
    };
  }

  private createLlm(
    model: FimModelConfig,
    globalRequestOptions?: RequestOptions,
  ): ILLM {
    const providerClass = LLMClasses.find(
      (candidate) => candidate.providerName === model.provider,
    );
    if (!providerClass) {
      throw new Error(`Unknown model provider "${model.provider}".`);
    }

    const options: LLMOptions = {
      ...model,
      contextLength:
        model.contextLength ??
        (model.provider === "deepseek" &&
        model.model.toLowerCase().startsWith("deepseek-v4")
          ? 1_000_000
          : undefined),
      title: model.name,
      uniqueId: this.uniqueId,
      logger: this.llmLogger,
      completionOptions: {
        ...(model.completionOptions ?? {}),
        model: model.model,
      },
      autocompleteOptions: model.autocompleteOptions,
      requestOptions: {
        ...(globalRequestOptions ?? {}),
        ...(model.requestOptions ?? {}),
      },
    } as LLMOptions;

    return new providerClass(options);
  }
}
