/**
 * This is the entry point for the extension.
 */

import { setupCa } from "core/util/ca";
import * as vscode from "vscode";

import {
  initializeContinueOutputChannel,
  logContinueError,
  logContinueInfo,
  showContinueOutputChannel,
} from "./util/continueOutputChannel";

async function dynamicImportAndActivate(context: vscode.ExtensionContext) {
  await setupCa();
  const { activateExtension } = await import("./activation/activate");
  return await activateExtension(context);
}

export function activate(context: vscode.ExtensionContext) {
  initializeContinueOutputChannel(context);
  const version = context.extension?.packageJSON?.version ?? "unknown";
  logContinueInfo(`Continue ${version} activation started`);
  return dynamicImportAndActivate(context)
    .then((api) => {
      logContinueInfo("Continue extension activated");
      return api;
    })
    .catch((e) => {
      logContinueError("Error activating the Continue extension", e);
      console.log("Error activating extension: ", e);
      vscode.window
        .showWarningMessage(
          "Error activating the Continue extension.",
          "View Logs",
          "Retry",
        )
        .then((selection) => {
          if (selection === "View Logs") {
            if (!showContinueOutputChannel()) {
              vscode.commands.executeCommand("workbench.action.toggleDevTools");
            }
          } else if (selection === "Retry") {
            // Reload VS Code window
            vscode.commands.executeCommand("workbench.action.reloadWindow");
          }
        });
    });
}

export function deactivate() {}
