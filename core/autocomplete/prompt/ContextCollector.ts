import type { IDE } from "../../index.js";
import { findUriInDirs } from "../../util/uri.js";
import type { ContextRetrievalService } from "../context/ContextRetrievalService.js";
import type { GetLspDefinitionsFunction } from "../types.js";
import type { HelperVars } from "../util/HelperVars.js";
import type { FimContextCandidate, FimContextSource } from "./types.js";

const DEFAULT_DEADLINE_MS = 100;
const IMPORT_STATEMENT_PATTERN =
  /import\s+(?:type\s+)?[\s\S]*?\s+from\s+["'][^"']+["'];?/g;

function positionAt(
  contents: string,
  offset: number,
): {
  line: number;
  character: number;
} {
  const before = contents.slice(0, offset).split("\n");
  return { line: before.length - 1, character: before.at(-1)?.length ?? 0 };
}

function identifiers(contents: string): Set<string> {
  return new Set(contents.match(/[A-Za-z_$][\w$]*/g) ?? []);
}

async function withinDeadline<T>(
  operation: Promise<T>,
  fallback: T,
  deadlineMs: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      operation.catch(() => fallback),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), deadlineMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function tag(
  source: FimContextSource,
  snippets: Array<{ filepath: string; content: string }>,
): FimContextCandidate[] {
  return snippets.map((snippet) => ({ ...snippet, source }));
}

export class ContextCollector {
  constructor(
    private readonly ide: IDE,
    private readonly retrieval: ContextRetrievalService,
    private readonly getDefinitionsFromLsp: GetLspDefinitionsFunction,
    private readonly deadlineMs = DEFAULT_DEADLINE_MS,
  ) {}

  private async collectImportDefinitions(
    helper: HelperVars,
  ): Promise<FimContextCandidate[]> {
    if (helper.options.useImports === false) return [];

    const contents = helper.fullPrefix + helper.fullSuffix;
    const importStatements = Array.from(
      contents.matchAll(IMPORT_STATEMENT_PATTERN),
    );
    if (importStatements.length === 0) return [];

    const codeNearCursor = `${helper.fullPrefix
      .replace(IMPORT_STATEMENT_PATTERN, "")
      .split("\n")
      .slice(-20)
      .join("\n")}\n${helper.fullSuffix.split("\n").slice(0, 10).join("\n")}`;
    const nearbySymbols = identifiers(codeNearCursor);
    const lookups: Promise<FimContextCandidate[]>[] = [];
    const lookedUp = new Set<string>();

    for (const statement of importStatements) {
      const statementText = statement[0];
      const statementOffset = statement.index ?? 0;
      const fromOffset = statementText.search(/\sfrom\s/);
      const bindings =
        fromOffset < 0 ? statementText : statementText.slice(0, fromOffset);
      for (const symbol of identifiers(bindings)) {
        if (
          lookedUp.has(symbol) ||
          !nearbySymbols.has(symbol) ||
          ["import", "from", "type", "as"].includes(symbol)
        ) {
          continue;
        }
        const symbolOffset = statementText.indexOf(symbol);
        if (symbolOffset < 0) continue;
        lookedUp.add(symbol);
        lookups.push(
          (async () => {
            const definitions = await this.ide.gotoDefinition({
              filepath: helper.filepath,
              position: positionAt(contents, statementOffset + symbolOffset),
            });
            return Promise.all(
              definitions.slice(0, 2).map(async (definition) => ({
                source: "import" as const,
                filepath: definition.filepath,
                range: definition.range,
                content: await this.ide.readRangeInFile(
                  definition.filepath,
                  definition.range,
                ),
              })),
            );
          })(),
        );
      }
    }

    return (await Promise.all(lookups)).flat();
  }

  async collect(helper: HelperVars): Promise<FimContextCandidate[]> {
    const lsp = this.getDefinitionsFromLsp(
      helper.filepath,
      helper.fullPrefix + helper.fullSuffix,
      helper.fullPrefix.length,
      this.ide,
      helper.lang,
    );

    const [lspSnippets, importSnippets, astSnippets] = await Promise.all([
      withinDeadline(lsp, [], this.deadlineMs),
      withinDeadline(
        this.collectImportDefinitions(helper),
        [],
        this.deadlineMs,
      ),
      withinDeadline(
        this.retrieval.getRootPathSnippets(helper),
        [],
        this.deadlineMs,
      ),
    ]);

    const recentEdits: FimContextCandidate[] = helper.options.useRecentlyEdited
      ? helper.input.recentlyEditedRanges.map((entry) => ({
          source: "recent-edit",
          filepath: entry.filepath,
          content: entry.lines.join("\n"),
          range: entry.range,
        }))
      : [];

    const candidates = [
      ...tag("lsp", lspSnippets),
      ...tag("import", importSnippets),
      ...tag("ast", astSnippets),
      ...recentEdits,
    ];
    if (!helper.options.onlyMyCode) return candidates;
    const workspaceDirs = await this.ide.getWorkspaceDirs();
    return candidates.filter(
      (candidate) =>
        !!findUriInDirs(candidate.filepath, workspaceDirs).foundInDir,
    );
  }
}
