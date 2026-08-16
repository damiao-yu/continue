import { countTokens } from "../../llm/countTokens.js";
import type { FimContextCandidate, FimContextSource } from "./types.js";

const SOURCE_PRIORITY: Record<FimContextSource, number> = {
  lsp: 0,
  import: 0,
  ast: 1,
  "recent-edit": 2,
};

const SYMBOL_SPLIT = /[\s.,/#!$%^&*;:{}=\-_`~()[\]]/g;

function symbols(value: string): Set<string> {
  return new Set(
    value
      .split(SYMBOL_SPLIT)
      .map((part) => part.trim())
      .filter((part) => part.length > 1),
  );
}

function similarity(candidate: string, cursorContext: Set<string>): number {
  const candidateSymbols = symbols(candidate);
  if (candidateSymbols.size === 0 || cursorContext.size === 0) return 0;
  let shared = 0;
  for (const symbol of candidateSymbols) {
    if (cursorContext.has(symbol)) shared++;
  }
  return shared / new Set([...candidateSymbols, ...cursorContext]).size;
}

function rangeKey(candidate: FimContextCandidate): string {
  const range = candidate.range;
  return range
    ? `${range.start.line}:${range.start.character}-${range.end.line}:${range.end.character}`
    : "";
}

export interface ContextSelectionInput {
  candidates: FimContextCandidate[];
  currentFilepath: string;
  currentFileWindow: string;
  cursorContext: string;
  modelName: string;
  tokenBudget: number;
  maxSnippets?: number;
  maxPerFile?: number;
}

export function selectFimContext({
  candidates,
  currentFilepath,
  currentFileWindow,
  cursorContext,
  modelName,
  tokenBudget,
  maxSnippets = 8,
  maxPerFile = 2,
}: ContextSelectionInput): FimContextCandidate[] {
  const cursorSymbols = symbols(cursorContext);
  const ranked = candidates
    .filter((candidate) => {
      const content = candidate.content.trim();
      if (!content) return false;
      if (
        candidate.filepath === currentFilepath &&
        (candidate.source !== "ast" || currentFileWindow.includes(content))
      ) {
        return false;
      }
      return true;
    })
    .map((candidate) => ({
      candidate,
      priority: SOURCE_PRIORITY[candidate.source],
      relevance: similarity(candidate.content, cursorSymbols),
    }))
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        b.relevance - a.relevance ||
        a.candidate.filepath.localeCompare(b.candidate.filepath) ||
        rangeKey(a.candidate).localeCompare(rangeKey(b.candidate)) ||
        a.candidate.content.localeCompare(b.candidate.content),
    );

  const selected: FimContextCandidate[] = [];
  const seenContent = new Set<string>();
  const perFile = new Map<string, number>();
  let remaining = Math.max(0, tokenBudget);
  for (const { candidate } of ranked) {
    if (selected.length >= maxSnippets) break;
    const normalizedContent = candidate.content.trim();
    if (seenContent.has(normalizedContent)) continue;
    const fileCount = perFile.get(candidate.filepath) ?? 0;
    if (fileCount >= maxPerFile) continue;
    const cost = countTokens(candidate.content, modelName) + 16;
    if (cost > remaining) continue;
    selected.push(candidate);
    seenContent.add(normalizedContent);
    perFile.set(candidate.filepath, fileCount + 1);
    remaining -= cost;
  }
  return selected;
}
