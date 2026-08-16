import { createHash } from "node:crypto";
import Handlebars from "handlebars";

import type { CompletionOptions, ILLM } from "../../index.js";
import {
  countTokens,
  getTokenCountingBufferSafety,
  pruneLinesFromBottom,
  pruneLinesFromTop,
} from "../../llm/countTokens.js";
import { getUriPathBasename } from "../../util/uri.js";
import type { AutocompleteSnippet } from "../snippets/types.js";
import { AutocompleteSnippetType } from "../snippets/types.js";
import {
  getTemplateForModel,
  type AutocompleteTemplate,
} from "../templating/AutocompleteTemplate.js";
import { formatSnippets } from "../templating/formatting.js";
import { getStopTokens } from "../templating/getStopTokens.js";
import type { HelperVars } from "../util/HelperVars.js";
import { selectFimContext } from "./ContextSelector.js";
import type { FimContextCandidate, FimPrompt } from "./types.js";

export const FIM_PROMPT_VERSION = "fim-prompt-v2" as const;
export const DEFAULT_FIM_PROMPT_BUDGET = 16_384;
const REPOSITORY_BUDGET_RATIO = 0.25;
const PREFIX_BUDGET_RATIO = 0.7;

function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function getTemplate(helper: HelperVars): AutocompleteTemplate {
  if (helper.options.template) {
    return { template: helper.options.template, completionOptions: {} };
  }
  return getTemplateForModel(helper.modelName);
}

function renderTemplate(
  template: AutocompleteTemplate["template"],
  prefix: string,
  suffix: string,
  helper: HelperVars,
  reponame: string,
): string {
  if (typeof template === "function") {
    return template(
      prefix,
      suffix,
      helper.filepath,
      reponame,
      helper.lang.name,
      [],
      helper.workspaceUris,
    );
  }
  return Handlebars.compile(template)({
    prefix,
    suffix,
    filename: getUriPathBasename(helper.filepath),
    reponame,
    language: helper.lang.name,
  });
}

function pruneCurrentFile(
  helper: HelperVars,
  budget: number,
): { prefix: string; suffix: string } {
  const total = countTokens(
    helper.fullPrefix + helper.fullSuffix,
    helper.modelName,
  );
  if (total <= budget) {
    return { prefix: helper.fullPrefix, suffix: helper.fullSuffix || "\n" };
  }
  const prefixBudget = Math.floor(budget * PREFIX_BUDGET_RATIO);
  const suffixBudget = Math.max(0, budget - prefixBudget);
  return {
    prefix: pruneLinesFromTop(
      helper.fullPrefix,
      prefixBudget,
      helper.modelName,
    ),
    suffix:
      pruneLinesFromBottom(helper.fullSuffix, suffixBudget, helper.modelName) ||
      "\n",
  };
}

export interface BuildFimPromptInput {
  helper: HelperVars;
  llm: ILLM;
  candidates: FimContextCandidate[];
  workspaceDirs: string[];
}

export interface BuiltFimPrompt {
  prompt: FimPrompt;
  completionOptions: Partial<CompletionOptions>;
}

export function buildFimPrompt({
  helper,
  llm,
  candidates,
  workspaceDirs,
}: BuildFimPromptInput): BuiltFimPrompt {
  const outputTokens = llm.completionOptions.maxTokens ?? 256;
  const available = Math.max(
    1,
    llm.contextLength -
      outputTokens -
      getTokenCountingBufferSafety(llm.contextLength),
  );
  const promptBudget = Math.max(
    1,
    Math.min(
      helper.options.maxPromptTokens || DEFAULT_FIM_PROMPT_BUDGET,
      available,
    ),
  );
  const repositoryBudget = Math.floor(promptBudget * REPOSITORY_BUDGET_RATIO);
  const cursorContext = `${helper.fullPrefix.split("\n").slice(-20).join("\n")}\n${helper.fullSuffix
    .split("\n")
    .slice(0, 10)
    .join("\n")}`;

  const preliminaryCurrent = pruneCurrentFile(
    helper,
    promptBudget - repositoryBudget,
  );
  const selected = selectFimContext({
    candidates,
    currentFilepath: helper.filepath,
    currentFileWindow: preliminaryCurrent.prefix + preliminaryCurrent.suffix,
    cursorContext,
    modelName: helper.modelName,
    tokenBudget: repositoryBudget,
  });
  const snippets: AutocompleteSnippet[] = selected.map((candidate) => ({
    filepath: candidate.filepath,
    content: candidate.content,
    type: AutocompleteSnippetType.Code,
  }));
  const repositoryRaw = selected
    .map(
      (candidate) =>
        `${candidate.source}\0${candidate.filepath}\0${candidate.content}`,
    )
    .join("\0\0");
  const selectedContentTokens = selected.reduce(
    (sum, candidate) => sum + countTokens(candidate.content, helper.modelName),
    0,
  );
  const current = pruneCurrentFile(
    helper,
    Math.max(1, promptBudget - selectedContentTokens),
  );
  const reponame = getUriPathBasename(workspaceDirs[0] ?? "myproject");
  const autocompleteTemplate = getTemplate(helper);

  const assemble = (currentPrefix: string, currentSuffix: string) => {
    let assembledPrefix = currentPrefix;
    let assembledSuffix = currentSuffix;
    if (autocompleteTemplate.compilePrefixSuffix) {
      [assembledPrefix, assembledSuffix] =
        autocompleteTemplate.compilePrefixSuffix(
          assembledPrefix,
          assembledSuffix,
          helper.filepath,
          reponame,
          snippets,
          helper.workspaceUris,
        );
    } else if (snippets.length > 0) {
      assembledPrefix = `${formatSnippets(helper, snippets, workspaceDirs)}\n${assembledPrefix}`;
    }
    return { prefix: assembledPrefix, suffix: assembledSuffix };
  };

  let finalCurrent = current;
  let { prefix, suffix } = assemble(finalCurrent.prefix, finalCurrent.suffix);
  const assembledTokens = countTokens(prefix + suffix, helper.modelName);
  if (assembledTokens > promptBudget) {
    const currentTokens = countTokens(
      current.prefix + current.suffix,
      helper.modelName,
    );
    const repositoryOverhead = Math.max(0, assembledTokens - currentTokens);
    finalCurrent = pruneCurrentFile(
      helper,
      Math.max(1, promptBudget - repositoryOverhead),
    );
    ({ prefix, suffix } = assemble(finalCurrent.prefix, finalCurrent.suffix));
  }

  const fallbackPrompt = renderTemplate(
    autocompleteTemplate.template,
    prefix,
    suffix,
    helper,
    reponame,
  );
  const sources: Record<string, number> = {};
  for (const candidate of selected) {
    sources[candidate.source] = (sources[candidate.source] ?? 0) + 1;
  }
  const prefixTokens = countTokens(prefix, helper.modelName);
  const suffixTokens = countTokens(suffix, helper.modelName);
  const repositoryTokens =
    selected.length === 0
      ? 0
      : Math.max(
          0,
          prefixTokens +
            suffixTokens -
            countTokens(
              finalCurrent.prefix + finalCurrent.suffix,
              helper.modelName,
            ),
        );
  const completionOptions = {
    ...(autocompleteTemplate.completionOptions ?? {}),
  };

  return {
    prompt: {
      version: FIM_PROMPT_VERSION,
      prefix,
      suffix,
      fallbackPrompt,
      contextFingerprint: fingerprint(repositoryRaw),
      stats: {
        totalTokens: prefixTokens + suffixTokens,
        prefixTokens,
        suffixTokens,
        repositoryTokens,
        sources,
      },
    },
    completionOptions: {
      ...completionOptions,
      stop: getStopTokens(
        completionOptions,
        helper.lang,
        helper.modelName,
        llm.providerName,
      ),
    },
  };
}
