import type {
  FimSidebarEvent,
  FimSidebarRequest,
} from "core/config/fimProtocol";
import type {
  FimConfigSnapshot,
  FimModelConfig,
} from "core/config/FimConfigService";
import React, { FormEvent, useEffect, useMemo, useState } from "react";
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

function FimModelsApp() {
  const [snapshot, setSnapshot] = useState<FimConfigSnapshot>();
  const [operationError, setOperationError] = useState<string>();
  const [showAdd, setShowAdd] = useState(false);
  const [providerKey, setProviderKey] = useState<string>("openai");
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});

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
          break;
        case "fetchProviderModelsResult":
          setFetchedModels(
            message.models.map((model) => model.modelId ?? model.name),
          );
          break;
        case "operationError":
          setOperationError(message.message);
          break;
      }
    };
    window.addEventListener("message", listener);
    vscode.postMessage({ type: "ready" });
    return () => window.removeEventListener("message", listener);
  }, []);

  useEffect(() => {
    setFields({
      name: "",
      model: "",
      apiKey: "",
      apiBase: "",
      extraOptions: "{}",
    });
    setFetchedModels([]);
  }, [providerKey]);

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
    try {
      extraOptions = JSON.parse(fields.extraOptions || "{}");
      if (
        !extraOptions ||
        Array.isArray(extraOptions) ||
        typeof extraOptions !== "object"
      ) {
        throw new Error("Provider options must be a JSON object.");
      }
    } catch (error) {
      setOperationError(
        error instanceof Error
          ? error.message
          : "Invalid provider options JSON.",
      );
      return;
    }
    const model: FimModelConfig = {
      ...extraOptions,
      name: fields.name.trim(),
      provider: providerKey,
      model: fields.model.trim(),
      ...(fields.apiKey ? { apiKey: fields.apiKey } : {}),
      ...(fields.apiBase ? { apiBase: fields.apiBase } : {}),
    };
    post({ type: "addModel", model });
    setShowAdd(false);
  }

  const errors = [
    ...(snapshot?.errors ?? []),
    ...(snapshot?.warnings ?? []),
    ...(operationError ? [operationError] : []),
  ];
  const models = snapshot?.config.models ?? [];
  const selectedModel = snapshot?.selectedModel;
  const configStatus = !snapshot
    ? "Loading configuration"
    : snapshot.errors.length > 0
      ? "Configuration needs attention"
      : "Configuration ready";

  return (
    <main className="page">
      <header className="header">
        <div className="header-copy">
          <div className="eyebrow">
            <span
              className={`status-dot ${snapshot?.errors.length ? "status-dot--error" : ""}`}
            />
            {configStatus}
          </div>
          <h1>Model settings</h1>
          <p>Choose the provider used for inline code completion.</p>
        </div>
        <button
          className="button button--secondary button--compact"
          onClick={() => post({ type: "openConfig" })}
        >
          Open config
        </button>
      </header>

      {errors.length > 0 && (
        <section className="notice" role="status">
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </section>
      )}

      <section className="card selected-card">
        <div className="section-heading">
          <div>
            <h2>Active model</h2>
            <p>New completion requests use this model.</p>
          </div>
          {selectedModel && <span className="badge">Selected</span>}
        </div>
        <label className="field-label" htmlFor="selected-model">
          Autocomplete model
        </label>
        <select
          id="selected-model"
          value={selectedModel?.name ?? ""}
          disabled={!models.length}
          onChange={(event) =>
            post({ type: "selectModel", name: event.target.value })
          }
        >
          {!models.length && <option>No models configured</option>}
          {models.map((model) => (
            <option key={model.name} value={model.name}>
              {model.name} — {model.provider}/{model.model}
            </option>
          ))}
        </select>
        {selectedModel && (
          <div className="model-summary">
            <span>{selectedModel.provider}</span>
            <span className="separator">/</span>
            <span>{selectedModel.model}</span>
          </div>
        )}
      </section>

      <section className="models-section">
        <div className="section-heading section-heading--list">
          <div>
            <h2>Configured models</h2>
            <p>
              {models.length} {models.length === 1 ? "model" : "models"}
            </p>
          </div>
          <button
            className={`button ${showAdd ? "button--secondary" : "button--primary"}`}
            onClick={() => setShowAdd(!showAdd)}
          >
            {showAdd ? "Cancel" : "Add model"}
          </button>
        </div>

        <div className="models">
          {models.length === 0 && (
            <div className="empty-state">
              <strong>No autocomplete model yet</strong>
              <span>Add a provider and model to enable FIM completion.</span>
            </div>
          )}
          {models.map((model) => (
            <article
              className={`model ${model.name === selectedModel?.name ? "model--selected" : ""}`}
              key={model.name}
            >
              <div className="model-copy">
                <div className="model-title-row">
                  <strong>{model.name}</strong>
                  {model.name === selectedModel?.name && (
                    <span className="model-marker">Active</span>
                  )}
                </div>
                <small>
                  {model.provider} · {model.model}
                </small>
              </div>
              <button
                className="button button--danger button--compact"
                title={`Delete ${model.name}`}
                onClick={() => post({ type: "deleteModel", name: model.name })}
              >
                Delete
              </button>
            </article>
          ))}
        </div>
      </section>

      {showAdd && (
        <form className="card form" onSubmit={addModel}>
          <div className="section-heading">
            <div>
              <h2>Add autocomplete model</h2>
              <p>Provider-specific values are stored in your local YAML.</p>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="provider">
              Provider
            </label>
            <select
              id="provider"
              value={providerKey}
              onChange={(event) => setProviderKey(event.target.value)}
            >
              {providerNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="display-name">
              Display name
            </label>
            <input
              id="display-name"
              required
              placeholder="My autocomplete model"
              value={fields.name ?? ""}
              onChange={(event) => updateField("name", event.target.value)}
            />
          </div>

          <div className="field">
            <div className="label-row">
              <label className="field-label" htmlFor="model-id">
                Model ID
              </label>
              <button
                type="button"
                className="button button--ghost button--compact"
                onClick={() =>
                  post({
                    type: "fetchProviderModels",
                    requestId: crypto.randomUUID(),
                    provider: providerKey,
                    apiKey: fields.apiKey,
                    apiBase: fields.apiBase,
                  })
                }
              >
                Fetch models
              </button>
            </div>
            <input
              id="model-id"
              required
              list="model-options"
              placeholder="Model name or ID"
              value={fields.model ?? ""}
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
              API key <span className="optional">Optional</span>
            </label>
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              value={fields.apiKey ?? ""}
              onChange={(event) => updateField("apiKey", event.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="api-base">
              API base <span className="optional">Optional</span>
            </label>
            <input
              id="api-base"
              placeholder="https://api.example.com/v1"
              value={fields.apiBase ?? ""}
              onChange={(event) => updateField("apiBase", event.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="provider-options">
              Provider options <span className="optional">JSON</span>
            </label>
            <textarea
              id="provider-options"
              rows={5}
              spellCheck={false}
              value={fields.extraOptions ?? "{}"}
              onChange={(event) =>
                updateField("extraOptions", event.target.value)
              }
            />
          </div>

          <div className="form-actions">
            <button
              className="button button--secondary"
              type="button"
              onClick={() => setShowAdd(false)}
            >
              Cancel
            </button>
            <button className="button button--primary" type="submit">
              Save and select
            </button>
          </div>
        </form>
      )}
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <FimModelsApp />
  </React.StrictMode>,
);
