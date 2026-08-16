import type {
  FileType,
  IDE,
  IdeInfo,
  Location,
  Range,
  RangeInFile,
  SignatureHelp,
} from "core";
import * as vscode from "vscode";

import {
  executeGotoProvider,
  executeSignatureHelpProvider,
} from "./autocomplete/lsp";
import { VsCodeIdeUtils } from "./util/ideUtils";

/** The VS Code surface required by the FIM context pipeline. */
export class VsCodeIde {
  readonly ideUtils = new VsCodeIdeUtils();

  constructor(private readonly context: vscode.ExtensionContext) {}

  async gotoDefinition(location: Location): Promise<RangeInFile[]> {
    return executeGotoProvider({
      uri: vscode.Uri.parse(location.filepath),
      line: location.position.line,
      character: location.position.character,
      name: "vscode.executeDefinitionProvider",
    });
  }

  async gotoTypeDefinition(location: Location): Promise<RangeInFile[]> {
    return executeGotoProvider({
      uri: vscode.Uri.parse(location.filepath),
      line: location.position.line,
      character: location.position.character,
      name: "vscode.executeTypeDefinitionProvider",
    });
  }

  async getSignatureHelp(location: Location): Promise<SignatureHelp | null> {
    return executeSignatureHelpProvider({
      uri: vscode.Uri.parse(location.filepath),
      line: location.position.line,
      character: location.position.character,
      name: "vscode.executeSignatureHelpProvider",
    });
  }

  onDidChangeActiveTextEditor(callback: (uri: string) => void): void {
    this.context.subscriptions.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (editor) callback(editor.document.uri.toString());
      }),
    );
  }

  async getWorkspaceDirs(): Promise<string[]> {
    return this.ideUtils.getWorkspaceDirectories().map((uri) => uri.toString());
  }

  async readFile(fileUri: string): Promise<string> {
    try {
      const uri = vscode.Uri.parse(fileUri);
      const notebook = vscode.workspace.notebookDocuments.find(
        (document) => document.uri.toString() === uri.toString(),
      );
      if (notebook) {
        return notebook.getCells().map((cell) => cell.document.getText()).join("\n\n");
      }
      const openDocument = vscode.workspace.textDocuments.find(
        (document) => document.uri.toString() === uri.toString(),
      );
      if (openDocument) return openDocument.getText();

      const stat = await this.ideUtils.stat(uri);
      if (!stat || stat.size > 1_000_000) return "";
      const bytes = await this.ideUtils.readFile(uri);
      return bytes ? new TextDecoder().decode(bytes) : "";
    } catch {
      return "";
    }
  }

  async readRangeInFile(fileUri: string, range: Range): Promise<string> {
    return this.ideUtils.readRangeInFile(
      vscode.Uri.parse(fileUri),
      new vscode.Range(
        range.start.line,
        range.start.character,
        range.end.line,
        range.end.character,
      ),
    );
  }

  async listDir(dir: string): Promise<[string, FileType][]> {
    const entries = await this.ideUtils.readDirectory(vscode.Uri.parse(dir));
    return (entries ?? []) as unknown as [string, FileType][];
  }

  async getClipboardContent(): Promise<{ text: string; copiedAt: string }> {
    return {
      text: await vscode.env.clipboard.readText(),
      copiedAt: new Date().toISOString(),
    };
  }

  async getDiff(includeUnstaged: boolean): Promise<string[]> {
    return this.ideUtils.getDiff(includeUnstaged);
  }

  async getRepoName(fileUri: string): Promise<string | undefined> {
    const repo = await this.ideUtils.getRepo(vscode.Uri.parse(fileUri));
    const remote =
      repo?.state.remotes.find((candidate) => candidate.name === "origin") ??
      repo?.state.remotes[0];
    return remote?.fetchUrl?.replace(/\.git$/, "").split("/").slice(-2).join("/");
  }

  async getUniqueId(): Promise<string> {
    return vscode.env.machineId;
  }

  async getIdeInfo(): Promise<IdeInfo> {
    const version = String(this.context.extension.packageJSON.version ?? "0.0.0");
    return {
      ideType: "vscode",
      name: vscode.env.appName,
      version: vscode.version,
      remoteName: vscode.env.remoteName ?? "local",
      extensionVersion: version,
      isPrerelease: version.includes("-"),
    };
  }

  asCoreIde(): IDE {
    return this as unknown as IDE;
  }
}
