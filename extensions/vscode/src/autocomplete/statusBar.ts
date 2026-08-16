import { EXTENSION_NAME } from "core/util/constants";
import * as vscode from "vscode";

import { Battery } from "../util/battery";

export enum StatusBarStatus {
  Disabled,
  Enabled,
  Paused,
}

let currentStatus: StatusBarStatus | undefined;
let item: vscode.StatusBarItem | undefined;
let hasConfigError = false;
let loadingTimeout: NodeJS.Timeout | undefined;

function label(status: StatusBarStatus | undefined, loading = false): string {
  if (hasConfigError) {
    return "$(alert) Continue FIM";
  }
  if (loading) {
    return "$(loading~spin) Continue FIM";
  }
  switch (status) {
    case StatusBarStatus.Enabled:
      return "$(check) Continue FIM";
    case StatusBarStatus.Paused:
      return "$(debug-pause) Continue FIM";
    case StatusBarStatus.Disabled:
      return "$(circle-slash) Continue FIM";
    default:
      return "Continue FIM";
  }
}

function tooltip(status: StatusBarStatus | undefined): string {
  if (hasConfigError) {
    return "FIM model configuration has errors";
  }
  switch (status) {
    case StatusBarStatus.Enabled:
      return "FIM autocomplete is enabled";
    case StatusBarStatus.Paused:
      return "FIM autocomplete is paused while on battery";
    default:
      return "FIM autocomplete is disabled";
  }
}

export function setupStatusBar(
  status: StatusBarStatus | undefined,
  loading = false,
  error?: boolean,
): void {
  if (error !== undefined) {
    hasConfigError = error;
  }
  if (status !== undefined) {
    currentStatus = status;
  }
  if (!item) {
    item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
    item.command = "continueFim.openTabAutocompleteConfigMenu";
    item.show();
  }
  item.text = label(currentStatus, loading);
  item.tooltip = tooltip(currentStatus);
}

export function stopStatusBarLoading(): void {
  if (loadingTimeout) {
    clearTimeout(loadingTimeout);
  }
  loadingTimeout = setTimeout(() => setupStatusBar(currentStatus, false), 100);
}

export function getStatusBarStatus(): StatusBarStatus | undefined {
  return currentStatus;
}

export function monitorBatteryChanges(battery: Battery): vscode.Disposable {
  return battery.onChangeAC((acConnected) => {
    const config = vscode.workspace.getConfiguration(EXTENSION_NAME);
    if (!(config.get<boolean>("enableTabAutocomplete") ?? true)) {
      setupStatusBar(StatusBarStatus.Disabled);
      return;
    }
    const pauseOnBattery =
      config.get<boolean>("pauseTabAutocompleteOnBattery") ?? false;
    setupStatusBar(
      acConnected || !pauseOnBattery
        ? StatusBarStatus.Enabled
        : StatusBarStatus.Paused,
    );
  });
}
