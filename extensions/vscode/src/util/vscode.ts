import { randomBytes } from "node:crypto";

import * as vscode from "vscode";

export function getNonce(): string {
  return randomBytes(24).toString("base64url");
}

export function getExtensionUri(): vscode.Uri {
  return vscode.extensions.getExtension("fim-local.continue-fim")!.extensionUri;
}
