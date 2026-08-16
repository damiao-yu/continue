import {
  AutocompleteConfigProvider,
  CompletionProvider,
} from "core/autocomplete/CompletionProvider";
import { processSingleLineCompletion } from "core/autocomplete/util/processSingleLineCompletion";
import type {
  AutocompleteInput,
  AutocompleteOutcome,
} from "core/autocomplete/util/types";
import type { ILLM } from "core";
import * as vscode from "vscode";

import { handleLLMError } from "../util/errorHandling";
import {
  logContinueError,
  logContinueInfo,
  recordAutocompleteSummary,
} from "../util/continueOutputChannel";
import { VsCodeIde } from "../VsCodeIde";
import { getDefinitionsFromLsp } from "./lsp";
import { RecentlyEditedTracker } from "./recentlyEdited";
import {
  getStatusBarStatus,
  setupStatusBar,
  StatusBarStatus,
  stopStatusBarLoading,
} from "./statusBar";

export class ContinueCompletionProvider
  implements vscode.InlineCompletionItemProvider, vscode.Disposable
{
  private readonly completionProvider: CompletionProvider;

  readonly recentlyEditedTracker: RecentlyEditedTracker;

  _lastShownCompletion: AutocompleteOutcome | undefined;

  constructor(
    private readonly configProvider: AutocompleteConfigProvider & {
      getSelectedModel(): ILLM | undefined;
    },
    private readonly ide: VsCodeIde,
  ) {
    this.recentlyEditedTracker = new RecentlyEditedTracker(ide.ideUtils);
    this.completionProvider = new CompletionProvider(
      configProvider,
      ide.asCoreIde(),
      async () => configProvider.getSelectedModel(),
      this.onError.bind(this),
      getDefinitionsFromLsp,
    );
  }

  accept(completionId: string): void {
    this.completionProvider.accept(completionId);
  }

  cancel(): void {
    this.completionProvider.cancel();
  }

  dispose(): void {
    this.cancel();
    this.recentlyEditedTracker.dispose();
    this.completionProvider.dispose();
  }

  private async onError(error: unknown): Promise<void> {
    logContinueError("Autocomplete request failed", error);
    if (await handleLLMError(error)) {
      return;
    }
    const detail = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`FIM autocomplete error: ${detail}`);
  }

  async provideInlineCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
    context: vscode.InlineCompletionContext,
    token: vscode.CancellationToken,
  ): Promise<vscode.InlineCompletionItem[] | null | undefined> {
    if (
      token.isCancellationRequested ||
      getStatusBarStatus() !== StatusBarStatus.Enabled ||
      document.uri.scheme === "vscode-scm"
    ) {
      return null;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.selections.length > 1) {
      return null;
    }

    const selectedCompletionInfo = context.selectedCompletionInfo;
    if (selectedCompletionInfo) {
      const typedText = document.getText(selectedCompletionInfo.range);
      const typedLength =
        selectedCompletionInfo.range.end.character -
        selectedCompletionInfo.range.start.character;
      if (
        typedLength < 4 ||
        !selectedCompletionInfo.text.startsWith(typedText)
      ) {
        return null;
      }
    }

    const abortController = new AbortController();
    let requestSettled = false;
    token.onCancellationRequested(() => {
      abortController.abort();
      if (!requestSettled) {
        recordAutocompleteSummary("cancelled");
      }
    });

    try {
      const completionId = crypto.randomUUID();
      const wasManuallyTriggered =
        context.triggerKind === vscode.InlineCompletionTriggerKind.Invoke;
      if (wasManuallyTriggered) {
        logContinueInfo("Autocomplete request started: trigger=manual");
      }

      let pos = { line: position.line, character: position.character };
      let manuallyPassFileContents: string | undefined;

      if (document.uri.scheme === "vscode-notebook-cell") {
        const notebook = vscode.workspace.notebookDocuments.find((candidate) =>
          candidate
            .getCells()
            .some(
              (cell) =>
                cell.document.uri.toString() === document.uri.toString(),
            ),
        );
        if (notebook) {
          const cells = notebook.getCells();
          manuallyPassFileContents = cells
            .map((cell) => {
              const text = cell.document.getText();
              return cell.kind === vscode.NotebookCellKind.Markup
                ? `\"\"\"${text}\"\"\"`
                : text;
            })
            .join("\n\n");
          for (const cell of cells) {
            if (cell.document.uri.toString() === document.uri.toString()) {
              break;
            }
            pos.line += cell.document.getText().split("\n").length + 1;
          }
        }
      } else if (document.isUntitled) {
        manuallyPassFileContents = document.getText();
      }

      const input: AutocompleteInput = {
        completionId,
        filepath: document.uri.toString(),
        pos,
        manuallyPassFileContents,
        selectedCompletionInfo,
        isUntitledFile: document.isUntitled,
        recentlyEditedRanges:
          await this.recentlyEditedTracker.getRecentlyEditedRanges(),
      };

      setupStatusBar(undefined, true);
      const outcome =
        await this.completionProvider.provideInlineCompletionItems(
          input,
          abortController.signal,
          wasManuallyTriggered,
        );
      requestSettled = true;

      if (!outcome?.completion) {
        if (!abortController.signal.aborted) {
          recordAutocompleteSummary("noSuggestion");
        }
        return null;
      }

      logContinueInfo(
        `Autocomplete completed: trigger=${wasManuallyTriggered ? "manual" : "automatic"} ` +
          `provider=${outcome.modelProvider} model=${outcome.modelName} ` +
          `lines=${outcome.numLines} duration=${outcome.time}ms ` +
          `cacheHit=${outcome.cacheHit}${outcome.cacheHitType ? `:${outcome.cacheHitType}` : ""} ` +
          `promptTokens=${outcome.promptStats?.totalTokens ?? "unknown"} ` +
          `repoTokens=${outcome.promptStats?.repositoryTokens ?? "unknown"} ` +
          `contextSources=${JSON.stringify(outcome.promptStats?.sources ?? {})}`,
      );

      if (selectedCompletionInfo) {
        outcome.completion = selectedCompletionInfo.text + outcome.completion;
      }
      if (
        !this.willDisplay(
          selectedCompletionInfo,
          abortController.signal,
          outcome,
        )
      ) {
        return null;
      }

      const startPos = selectedCompletionInfo?.range.start ?? position;
      let range = new vscode.Range(startPos, startPos);
      let completionText = outcome.completion;

      if (completionText.split("\n").length <= 1) {
        const currentText = document
          .lineAt(startPos)
          .text.substring(startPos.character);
        const processed = processSingleLineCompletion(
          completionText,
          currentText,
          startPos.character,
        );
        if (!processed) {
          return undefined;
        }
        completionText = processed.completionText;
        if (processed.range) {
          range = new vscode.Range(
            new vscode.Position(startPos.line, processed.range.start),
            new vscode.Position(startPos.line, processed.range.end),
          );
        }
      } else {
        range = new vscode.Range(startPos, document.lineAt(startPos).range.end);
      }

      this.completionProvider.markDisplayed(completionId, outcome);
      this._lastShownCompletion = outcome;

      const item = new vscode.InlineCompletionItem(completionText, range, {
        title: "Log Autocomplete Outcome",
        command: "continueFim.logAutocompleteOutcome",
        arguments: [completionId],
      });
      (item as { completeBracketPairs?: boolean }).completeBracketPairs = true;
      return [item];
    } finally {
      stopStatusBarLoading();
    }
  }

  private willDisplay(
    selectedCompletionInfo: vscode.SelectedCompletionInfo | undefined,
    abortSignal: AbortSignal,
    outcome: AutocompleteOutcome,
  ): boolean {
    if (
      selectedCompletionInfo &&
      !outcome.completion.startsWith(selectedCompletionInfo.text)
    ) {
      return false;
    }
    return !abortSignal.aborted;
  }
}
