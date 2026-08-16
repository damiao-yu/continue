import * as vscode from "vscode";

import type { GitExtension, Repository } from "../otherExtensions/git";

const missingSchemes = new Set<string>();

export class VsCodeIdeUtils {
  getWorkspaceDirectories(): vscode.Uri[] {
    return vscode.workspace.workspaceFolders?.map((folder) => folder.uri) ?? [];
  }

  async readFile(uri: vscode.Uri): Promise<Uint8Array | null> {
    const openDocument = vscode.workspace.textDocuments.find(
      (document) => document.uri.toString() === uri.toString(),
    );
    if (openDocument) return Buffer.from(openDocument.getText(), "utf8");
    return this.fsOperation(uri, (target) => vscode.workspace.fs.readFile(target));
  }

  async stat(uri: vscode.Uri): Promise<vscode.FileStat | null> {
    return this.fsOperation(uri, (target) => vscode.workspace.fs.stat(target));
  }

  async readDirectory(
    uri: vscode.Uri,
  ): Promise<[string, vscode.FileType][] | null> {
    return this.fsOperation(uri, (target) => vscode.workspace.fs.readDirectory(target));
  }

  async readRangeInFile(uri: vscode.Uri, range: vscode.Range): Promise<string> {
    const bytes = await this.readFile(uri);
    if (!bytes) return "";
    const lines = new TextDecoder().decode(bytes).split("\n");
    if (range.start.line === range.end.line) {
      return (lines[range.start.line] ?? "").slice(
        range.start.character,
        range.end.character,
      );
    }
    const selected = lines.slice(range.start.line, range.end.line + 1);
    if (selected.length === 0) return "";
    selected[0] = selected[0].slice(range.start.character);
    selected[selected.length - 1] = selected[selected.length - 1].slice(
      0,
      range.end.character,
    );
    return selected.join("\n");
  }

  private async fsOperation<T>(
    uri: vscode.Uri,
    operation: (uri: vscode.Uri) => Thenable<T>,
  ): Promise<T | null> {
    if (missingSchemes.has(uri.scheme)) return null;
    try {
      return await operation(uri);
    } catch (error: any) {
      if (error?.name === "ENOPRO" || error?.message?.includes("ENOPRO")) {
        missingSchemes.add(uri.scheme);
        return null;
      }
      throw error;
    }
  }

  private gitApi() {
    const extension = vscode.extensions.getExtension<GitExtension>("vscode.git");
    if (!extension?.isActive) return undefined;
    return extension.exports.getAPI(1);
  }

  async getRepo(uri: vscode.Uri): Promise<Repository | undefined> {
    return this.gitApi()?.getRepository(uri) ?? undefined;
  }

  async getDiff(includeUnstaged: boolean): Promise<string[]> {
    try {
      const diffs: string[] = [];
      for (const repo of this.gitApi()?.repositories ?? []) {
        diffs.push(await repo.diff(true));
        if (includeUnstaged) diffs.push(await repo.diff(false));
      }
      return diffs.filter(Boolean);
    } catch (error) {
      console.warn("Unable to collect Git diff context", error);
      return [];
    }
  }
}
