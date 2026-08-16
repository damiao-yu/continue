import type { Range } from "../../index.js";

export type FimContextSource = "lsp" | "import" | "ast" | "recent-edit";

export interface FimContextCandidate {
  source: FimContextSource;
  filepath: string;
  content: string;
  range?: Range;
}

export interface FimPromptStats {
  totalTokens: number;
  prefixTokens: number;
  suffixTokens: number;
  repositoryTokens: number;
  sources: Record<string, number>;
}

export interface FimPrompt {
  version: "fim-prompt-v2";
  prefix: string;
  suffix: string;
  fallbackPrompt: string;
  contextFingerprint: string;
  stats: FimPromptStats;
}
