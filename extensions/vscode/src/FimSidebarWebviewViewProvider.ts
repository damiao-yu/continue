import type {
  FimSidebarEvent,
  FimSidebarRequest,
} from "core/config/fimProtocol";
import { FimConfigService } from "core/config/FimConfigService";
import { fetchModels } from "core/llm/fetchModels";
import * as vscode from "vscode";

import { getNonce } from "./util/vscode";

export class FimSidebarWebviewViewProvider
  implements vscode.WebviewViewProvider, vscode.Disposable
{
  static readonly viewType = "continueFim.modelsView";

  private webview?: vscode.Webview;
  private readonly disposeConfigListener: () => void;

  constructor(
    private readonly extensionContext: vscode.ExtensionContext,
    private readonly configService: FimConfigService,
  ) {
    this.disposeConfigListener = configService.onDidChange((snapshot) => {
      this.post({ type: "configState", snapshot });
    });
  }

  dispose(): void {
    this.disposeConfigListener();
    this.webview = undefined;
  }

  async openConfig(): Promise<void> {
    const document = await vscode.workspace.openTextDocument(
      vscode.Uri.file(this.configService.configPath),
    );
    await vscode.window.showTextDocument(document);
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.webview = webviewView.webview;
    this.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionContext.extensionUri, "gui"),
      ],
    };
    this.webview.html = this.getHtml(this.webview);
    this.webview.onDidReceiveMessage(
      (message: FimSidebarRequest) => void this.handleMessage(message),
      undefined,
      this.extensionContext.subscriptions,
    );
    webviewView.onDidDispose(() => {
      this.webview = undefined;
    });
  }

  private async handleMessage(message: FimSidebarRequest): Promise<void> {
    try {
      switch (message.type) {
        case "ready":
          this.post({
            type: "configState",
            snapshot: this.configService.getSnapshot(),
          });
          break;
        case "addModel":
          await this.configService.addModel(message.model);
          break;
        case "deleteModel":
          await this.configService.deleteModel(message.name);
          break;
        case "selectModel":
          await this.configService.selectModel(message.name);
          break;
        case "openConfig": {
          await this.openConfig();
          break;
        }
        case "fetchProviderModels": {
          const models = await fetchModels(
            message.provider,
            message.apiKey,
            message.apiBase,
          );
          this.post({
            type: "fetchProviderModelsResult",
            requestId: message.requestId,
            models,
          });
          break;
        }
      }
    } catch (error) {
      const event: FimSidebarEvent = {
        type: "operationError",
        requestId: "requestId" in message ? message.requestId : undefined,
        message: error instanceof Error ? error.message : String(error),
      };
      this.post(event);
    }
  }

  private post(event: FimSidebarEvent): void {
    void this.webview?.postMessage(event);
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = getNonce();
    const isDevelopment =
      this.extensionContext.extensionMode === vscode.ExtensionMode.Development;
    const scriptUri = isDevelopment
      ? "http://localhost:5173/src/main.tsx"
      : webview
          .asWebviewUri(
            vscode.Uri.joinPath(
              this.extensionContext.extensionUri,
              "gui/assets/index.js",
            ),
          )
          .toString();
    const styleUri = isDevelopment
      ? "http://localhost:5173/src/index.css"
      : webview
          .asWebviewUri(
            vscode.Uri.joinPath(
              this.extensionContext.extensionUri,
              "gui/assets/index.css",
            ),
          )
          .toString();

    return `<!doctype html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <link href="${styleUri}" rel="stylesheet" />
          <title>FIM Models</title>
        </head>
        <body>
          <div id="root"></div>
          <script>const vscode = acquireVsCodeApi();</script>
          <script type="module" nonce="${nonce}" src="${scriptUri}"></script>
        </body>
      </html>`;
  }
}
