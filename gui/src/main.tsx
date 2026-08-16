import type {
  FimSidebarEvent,
  FimSidebarRequest,
} from "core/config/fimProtocol";
import type {
  FimConfigSnapshot,
  FimModelConfig,
} from "core/config/FimConfigService";
import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom/client";

import "./index.css";

declare const vscode: { postMessage(message: FimSidebarRequest): void };

const providerNames = [
  "anthropic",
  "askSage",
  "azure",
  "bedrock",
  "bedrockimport",
  "cerebras",
  "clawrouter",
  "cloudflare",
  "cohere",
  "cometapi",
  "deepinfra",
  "deepseek",
  "docker",
  "fireworks",
  "flowise",
  "function-network",
  "gemini",
  "groq",
  "huggingface-inference-api",
  "huggingface-tei",
  "huggingface-tgi",
  "inception",
  "kindo",
  "lemonade",
  "llama.cpp",
  "llamafile",
  "llamastack",
  "lmstudio",
  "mimo",
  "minimax",
  "mistral",
  "mock",
  "moonshot",
  "msty",
  "ncompass",
  "nebius",
  "nous",
  "novita",
  "nvidia",
  "ollama",
  "openai",
  "openrouter",
  "ovhcloud",
  "relace",
  "replicate",
  "sagemaker",
  "sambanova",
  "scaleway",
  "siliconflow",
  "tars",
  "tensorix",
  "test",
  "text-gen-webui",
  "together",
  "venice",
  "vertexai",
  "vllm",
  "voyage",
  "watsonx",
  "xAI",
  "zAI",
] as const;

const providerLabels: Partial<Record<(typeof providerNames)[number], string>> =
  {
    deepseek: "DeepSeek",
    lmstudio: "LM Studio",
    openai: "OpenAI",
    openrouter: "OpenRouter",
    xAI: "xAI",
    zAI: "zAI",
  };

function Icon({
  children,
  size = 16,
}: {
  children: React.ReactNode;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill="none"
      height={size}
      viewBox="0 0 16 16"
      width={size}
    >
      {children}
    </svg>
  );
}

function PlusIcon() {
  return (
    <Icon>
      <path d="M8 3v10M3 8h10" />
    </Icon>
  );
}

function BackIcon() {
  return (
    <Icon>
      <path d="m10 3-5 5 5 5" />
    </Icon>
  );
}

function ChevronIcon({ expanded = false }: { expanded?: boolean }) {
  return (
    <Icon>
      <path d={expanded ? "m3 6 5 5 5-5" : "m6 3 5 5-5 5"} />
    </Icon>
  );
}

function CheckIcon() {
  return (
    <Icon>
      <path d="m3 8 3 3 7-7" />
    </Icon>
  );
}

function RefreshIcon() {
  return (
    <Icon>
      <path d="M13 5V2l-1.4 1.4A5.5 5.5 0 1 0 13.3 9M13 2h-3" />
    </Icon>
  );
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <Icon>
      <path d="M1.5 8s2.3-4 6.5-4 6.5 4 6.5 4-2.3 4-6.5 4-6.5-4-6.5-4Z" />
      <circle cx="8" cy="8" r="1.7" />
      {hidden && <path d="m2 2 12 12" />}
    </Icon>
  );
}

function TrashIcon() {
  return (
    <Icon size={15}>
      <path d="M3.5 5h9M6 5V3.5h4V5m-5 0 .5 8h5l.5-8M6.8 7v4M9.2 7v4" />
    </Icon>
  );
}

function FimModelsApp() {
  const [snapshot, setSnapshot] = useState<FimConfigSnapshot>();
  const [operationError, setOperationError] = useState<string>();
  const [showAdd, setShowAdd] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [providerKey, setProviderKey] = useState<string>("openai");
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({
    name: "",
    model: "",
    apiKey: "",
    apiBase: "",
    contextLength: "",
    temperature: "",
    maxTokens: "",
    extraOptions: "{}",
  });
  const pendingAddName = useRef<string>();

  const modelOptions = useMemo(() => {
    return Array.from(new Set(fetchedModels));
  }, [fetchedModels]);

  useEffect(() => {
    const listener = (event: MessageEvent<FimSidebarEvent>) => {
      const message = event.data;
      switch (message.type) {
        case "configState":
          setSnapshot(message.snapshot);
          setOperationError(undefined);
          if (
            pendingAddName.current &&
            message.snapshot.config.models.some(
              (model) => model.name === pendingAddName.current,
            )
          ) {
            pendingAddName.current = undefined;
            setIsSaving(false);
            setShowAdd(false);
          }
          break;
        case "fetchProviderModelsResult":
          setFetchedModels(
            message.models.map((model) => model.modelId ?? model.name),
          );
          setIsFetchingModels(false);
          break;
        case "operationError":
          setOperationError(message.message);
          pendingAddName.current = undefined;
          setIsFetchingModels(false);
          setIsSaving(false);
          break;
      }
    };
    window.addEventListener("message", listener);
    vscode.postMessage({ type: "ready" });
    return () => window.removeEventListener("message", listener);
  }, []);

  function resetForm() {
    setFields({
      name: "",
      model: "",
      apiKey: "",
      apiBase: "",
      contextLength: "",
      temperature: "",
      maxTokens: "",
      extraOptions: "{}",
    });
    setFetchedModels([]);
    setProviderKey("openai");
    setShowAdvanced(false);
    setShowApiKey(false);
    setOperationError(undefined);
    setIsFetchingModels(false);
    setIsSaving(false);
    pendingAddName.current = undefined;
  }

  function openAddForm() {
    resetForm();
    setShowAdd(true);
  }

  function closeAddForm() {
    resetForm();
    setShowAdd(false);
  }

  function changeProvider(provider: string) {
    setProviderKey(provider);
    setFetchedModels([]);
    setFields((current) => ({
      ...current,
      model: "",
      apiKey: "",
      apiBase: "",
      contextLength: "",
      temperature: "",
      maxTokens: "",
      extraOptions: "{}",
    }));
  }

  function post(message: FimSidebarRequest) {
    setOperationError(undefined);
    vscode.postMessage(message);
  }

  function updateField(key: string, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
  }

  function addModel(event: FormEvent) {
    event.preventDefault();
    let extraOptions: Record<string, unknown>;
    let contextLength: number | undefined;
    let temperature: number | undefined;
    let maxTokens: number | undefined;
    try {
      extraOptions = JSON.parse(fields.extraOptions || "{}");
      if (
        !extraOptions ||
        Array.isArray(extraOptions) ||
        typeof extraOptions !== "object"
      ) {
        throw new Error("Provider options must be a JSON object.");
      }

      if (fields.contextLength.trim()) {
        contextLength = Number(fields.contextLength);
        if (!Number.isInteger(contextLength) || contextLength <= 0) {
          throw new Error("Context length must be a positive integer.");
        }
      }
      if (fields.temperature.trim()) {
        temperature = Number(fields.temperature);
        if (!Number.isFinite(temperature) || temperature < 0) {
          throw new Error("Temperature must be a non-negative number.");
        }
      }
      if (fields.maxTokens.trim()) {
        maxTokens = Number(fields.maxTokens);
        if (!Number.isInteger(maxTokens) || maxTokens <= 0) {
          throw new Error("Max output tokens must be a positive integer.");
        }
      }
    } catch (error) {
      setOperationError(
        error instanceof Error
          ? error.message
          : "Invalid provider options JSON.",
      );
      return;
    }

    const additionalCompletionOptions =
      extraOptions.completionOptions !== null &&
      typeof extraOptions.completionOptions === "object" &&
      !Array.isArray(extraOptions.completionOptions)
        ? (extraOptions.completionOptions as Record<string, unknown>)
        : {};
    const completionOptions = {
      ...additionalCompletionOptions,
      ...(temperature !== undefined ? { temperature } : {}),
      ...(maxTokens !== undefined ? { maxTokens } : {}),
    };
    const model: FimModelConfig = {
      ...extraOptions,
      name: fields.name.trim(),
      provider: providerKey,
      model: fields.model.trim(),
      ...(fields.apiKey ? { apiKey: fields.apiKey } : {}),
      ...(fields.apiBase ? { apiBase: fields.apiBase } : {}),
      ...(contextLength !== undefined ? { contextLength } : {}),
      ...(Object.keys(completionOptions).length > 0
        ? { completionOptions }
        : {}),
    };
    pendingAddName.current = model.name;
    setIsSaving(true);
    post({ type: "addModel", model });
  }

  const errors = [
    ...(snapshot?.errors ?? []),
    ...(snapshot?.warnings ?? []),
    ...(operationError ? [operationError] : []),
  ];
  const models = snapshot?.config.models ?? [];
  const selectedModel = snapshot?.selectedModel;

  if (showAdd) {
    return (
      <main className="page page--form">
        <button className="back-button" onClick={closeAddForm} type="button">
          <BackIcon />
          Configurations
        </button>

        <h1 className="screen-title">Add configuration</h1>

        <form className="configuration-form" onSubmit={addModel}>
          <div className="field">
            <label className="field-label" htmlFor="provider">
              Provider
            </label>
            <select
              id="provider"
              value={providerKey}
              onChange={(event) => changeProvider(event.target.value)}
            >
              {providerNames.map((name) => (
                <option key={name} value={name}>
                  {providerLabels[name] ?? name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="display-name">
              Name
            </label>
            <input
              id="display-name"
              required
              placeholder="DeepSeek Autocomplete"
              value={fields.name}
              onChange={(event) => updateField("name", event.target.value)}
            />
          </div>

          <div className="field">
            <div className="label-row">
              <label className="field-label" htmlFor="model-id">
                Model
              </label>
              <button
                aria-label="Fetch available models"
                className={`icon-button ${isFetchingModels ? "icon-button--loading" : ""}`}
                disabled={isFetchingModels}
                onClick={() => {
                  setIsFetchingModels(true);
                  post({
                    type: "fetchProviderModels",
                    requestId: crypto.randomUUID(),
                    provider: providerKey,
                    apiKey: fields.apiKey,
                    apiBase: fields.apiBase,
                  });
                }}
                title="Fetch available models"
                type="button"
              >
                <RefreshIcon />
              </button>
            </div>
            <input
              id="model-id"
              required
              list="model-options"
              placeholder="Model name or ID"
              value={fields.model}
              onChange={(event) => updateField("model", event.target.value)}
            />
            <datalist id="model-options">
              {modelOptions.map((model) => (
                <option key={model} value={model} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="api-key">
              API key
            </label>
            <div className="input-with-action">
              <input
                id="api-key"
                type={showApiKey ? "text" : "password"}
                autoComplete="off"
                value={fields.apiKey}
                onChange={(event) => updateField("apiKey", event.target.value)}
              />
              <button
                aria-label={showApiKey ? "Hide API key" : "Show API key"}
                className="input-action"
                onClick={() => setShowApiKey((current) => !current)}
                title={showApiKey ? "Hide API key" : "Show API key"}
                type="button"
              >
                <EyeIcon hidden={showApiKey} />
              </button>
            </div>
          </div>

          <button
            aria-expanded={showAdvanced}
            className="advanced-toggle"
            onClick={() => setShowAdvanced((current) => !current)}
            type="button"
          >
            <ChevronIcon expanded={showAdvanced} />
            Advanced settings
          </button>

          {showAdvanced && (
            <div className="advanced-fields">
              <div className="field">
                <label className="field-label" htmlFor="context-length">
                  Context length
                </label>
                <input
                  id="context-length"
                  min="1"
                  placeholder="128000"
                  step="1"
                  type="number"
                  value={fields.contextLength}
                  onChange={(event) =>
                    updateField("contextLength", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="temperature">
                  Temperature
                </label>
                <input
                  id="temperature"
                  min="0"
                  placeholder="0.0"
                  step="0.1"
                  type="number"
                  value={fields.temperature}
                  onChange={(event) =>
                    updateField("temperature", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="max-tokens">
                  Max output tokens
                </label>
                <input
                  id="max-tokens"
                  min="1"
                  placeholder="256"
                  step="1"
                  type="number"
                  value={fields.maxTokens}
                  onChange={(event) =>
                    updateField("maxTokens", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="api-base">
                  API base
                </label>
                <input
                  id="api-base"
                  placeholder="https://api.example.com/v1"
                  value={fields.apiBase}
                  onChange={(event) =>
                    updateField("apiBase", event.target.value)
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="provider-options">
                  Additional provider options
                </label>
                <textarea
                  id="provider-options"
                  rows={5}
                  spellCheck={false}
                  value={fields.extraOptions}
                  onChange={(event) =>
                    updateField("extraOptions", event.target.value)
                  }
                />
              </div>
            </div>
          )}

          {operationError && (
            <div className="form-error" role="alert">
              {operationError}
            </div>
          )}

          <div className="form-actions">
            <button
              className="button button--ghost"
              disabled={isSaving}
              onClick={closeAddForm}
              type="button"
            >
              Cancel
            </button>
            <button
              className="button button--primary"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Adding…" : "Add"}
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="page">
      {errors.length > 0 && (
        <section className="notice" role="status">
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </section>
      )}

      <section className="configuration-section">
        <h2>Active configuration</h2>
        <select
          id="selected-model"
          aria-label="Active configuration"
          value={selectedModel?.name ?? ""}
          disabled={!models.length}
          onChange={(event) =>
            post({ type: "selectModel", name: event.target.value })
          }
        >
          {!models.length && <option>No configurations</option>}
          {models.map((model) => (
            <option key={model.name} value={model.name}>
              {model.name}
            </option>
          ))}
        </select>
      </section>

      <section className="configuration-section configuration-section--list">
        <div className="section-heading">
          <h2>Configurations</h2>
          <button
            aria-label="Add configuration"
            className="icon-button icon-button--add"
            onClick={openAddForm}
            title="Add configuration"
            type="button"
          >
            <PlusIcon />
          </button>
        </div>

        <div className="configuration-list">
          {models.length === 0 && (
            <div className="empty-state">No configurations</div>
          )}
          {models.map((model) => {
            const isActive = model.name === selectedModel?.name;
            return (
              <div
                className={`configuration-row ${isActive ? "configuration-row--active" : ""}`}
                key={model.name}
              >
                <button
                  className="configuration-select"
                  onClick={() =>
                    post({ type: "selectModel", name: model.name })
                  }
                  type="button"
                >
                  <span>{model.name}</span>
                  {isActive && <CheckIcon />}
                </button>
                <button
                  aria-label={`Delete ${model.name}`}
                  className="row-action"
                  onClick={() =>
                    post({ type: "deleteModel", name: model.name })
                  }
                  title={`Delete ${model.name}`}
                  type="button"
                >
                  <TrashIcon />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <FimModelsApp />
  </React.StrictMode>,
);
