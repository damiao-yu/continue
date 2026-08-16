import type { FetchedModel } from "../llm/fetchModels.js";
import type { FimConfigSnapshot, FimModelConfig } from "./FimConfigService.js";

export type FimSidebarRequest =
  | { type: "ready" }
  | { type: "addModel"; model: FimModelConfig }
  | { type: "deleteModel"; name: string }
  | { type: "selectModel"; name: string }
  | { type: "openConfig" }
  | {
      type: "fetchProviderModels";
      requestId: string;
      provider: string;
      apiKey?: string;
      apiBase?: string;
    };

export type FimSidebarEvent =
  | { type: "configState"; snapshot: FimConfigSnapshot }
  | {
      type: "fetchProviderModelsResult";
      requestId: string;
      models: FetchedModel[];
    }
  | { type: "operationError"; requestId?: string; message: string };
