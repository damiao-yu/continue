import * as vscode from "vscode";

let continueOutputChannel: vscode.OutputChannel | undefined;
let autocompleteSummary = { cancelled: 0, noSuggestion: 0 };
let autocompleteSummaryTimer: ReturnType<typeof setInterval> | undefined;

const AUTOCOMPLETE_SUMMARY_INTERVAL_MS = 30_000;

export function initializeContinueOutputChannel(
  context: vscode.ExtensionContext,
): vscode.OutputChannel {
  if (!continueOutputChannel) {
    continueOutputChannel = vscode.window.createOutputChannel("Continue");
    context.subscriptions.push(continueOutputChannel);
    autocompleteSummaryTimer = setInterval(
      flushAutocompleteSummary,
      AUTOCOMPLETE_SUMMARY_INTERVAL_MS,
    );
    context.subscriptions.push({
      dispose: () => {
        if (autocompleteSummaryTimer) {
          clearInterval(autocompleteSummaryTimer);
          autocompleteSummaryTimer = undefined;
        }
      },
    });
  }
  return continueOutputChannel;
}

function appendLog(level: "INFO" | "WARN" | "ERROR", message: string): void {
  continueOutputChannel?.appendLine(
    `[${new Date().toISOString()}] ${level} ${message}`,
  );
}

export function logContinueInfo(message: string): void {
  appendLog("INFO", message);
}

export function logContinueWarning(message: string): void {
  appendLog("WARN", message);
}

export function logAutocompleteConfiguration(
  model: { underlyingProviderName: string; model: string } | null | undefined,
  enabled: boolean,
): void {
  if (!model) {
    logContinueWarning(
      `Autocomplete model is not configured: enabled=${enabled}`,
    );
    return;
  }
  logContinueInfo(
    `Autocomplete configured: provider=${model.underlyingProviderName} ` +
      `model=${model.model} enabled=${enabled}`,
  );
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return error.stack || `${error.name}: ${error.message}`;
  }
  if (typeof error === "string") {
    return error;
  }
  try {
    return JSON.stringify(error, null, 2);
  } catch {
    return String(error);
  }
}

export function logContinueError(message: string, error: unknown): void {
  appendLog("ERROR", `${message}\n${formatError(error)}`);
}

export function recordAutocompleteSummary(
  result: "cancelled" | "noSuggestion",
): void {
  autocompleteSummary[result]++;
}

export function flushAutocompleteSummary(): void {
  const { cancelled, noSuggestion } = autocompleteSummary;
  if (cancelled === 0 && noSuggestion === 0) {
    return;
  }
  autocompleteSummary = { cancelled: 0, noSuggestion: 0 };
  logContinueInfo(
    `Autocomplete summary: cancelled=${cancelled} noSuggestion=${noSuggestion}`,
  );
}

export function showContinueOutputChannel(): boolean {
  if (!continueOutputChannel) {
    return false;
  }
  continueOutputChannel.show(true);
  return true;
}
