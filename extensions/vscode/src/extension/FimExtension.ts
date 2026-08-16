import { FimConfigService } from "core/config/FimConfigService";
import { LLMLogger } from "core/llm/logger";
import { EXTENSION_NAME } from "core/util/constants";
import * as vscode from "vscode";

import { ContinueConsoleWebviewViewProvider } from "../ContinueConsoleWebviewViewProvider";
import { FimSidebarWebviewViewProvider } from "../FimSidebarWebviewViewProvider";
import { ContinueCompletionProvider } from "../autocomplete/completionProvider";
import {
  getStatusBarStatus,
  monitorBatteryChanges,
  setupStatusBar,
  StatusBarStatus,
} from "../autocomplete/statusBar";
import { Battery } from "../util/battery";
import { logContinueInfo } from "../util/continueOutputChannel";
import { VsCodeIde } from "../VsCodeIde";

export class FimExtension implements vscode.Disposable {
  private constructor(
    private readonly configService: FimConfigService,
    private readonly battery: Battery,
  ) {}

  static async create(context: vscode.ExtensionContext): Promise<FimExtension> {
    const ide = new VsCodeIde(context);
    const llmLogger = new LLMLogger();
    const configService = new FimConfigService(llmLogger, vscode.env.machineId);
    await configService.initialize();
    configService.watch();

    const sidebar = new FimSidebarWebviewViewProvider(context, configService);
    const consoleView = new ContinueConsoleWebviewViewProvider(
      vscode.env.machineId,
      context,
      llmLogger,
    );
    const completionProvider = new ContinueCompletionProvider(
      configService,
      ide,
    );
    const battery = new Battery();

    context.subscriptions.push(
      sidebar,
      battery,
      configService,
      completionProvider,
      consoleView,
      vscode.window.registerWebviewViewProvider(
        FimSidebarWebviewViewProvider.viewType,
        sidebar,
        { webviewOptions: { retainContextWhenHidden: true } },
      ),
      vscode.window.registerWebviewViewProvider(
        ContinueConsoleWebviewViewProvider.viewType,
        consoleView,
      ),
      vscode.languages.registerInlineCompletionItemProvider(
        [{ pattern: "**" }],
        completionProvider,
      ),
      monitorBatteryChanges(battery),
    );

    const extension = new FimExtension(configService, battery);
    extension.registerCommands(context, completionProvider, consoleView);

    const enabled =
      vscode.workspace
        .getConfiguration(EXTENSION_NAME)
        .get<boolean>("enableTabAutocomplete") ?? true;
    setupStatusBar(
      enabled ? StatusBarStatus.Enabled : StatusBarStatus.Disabled,
      false,
      configService.getSnapshot().errors.length > 0,
    );

    context.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (
          event.affectsConfiguration(`${EXTENSION_NAME}.enableTabAutocomplete`)
        ) {
          const isEnabled =
            vscode.workspace
              .getConfiguration(EXTENSION_NAME)
              .get<boolean>("enableTabAutocomplete") ?? true;
          setupStatusBar(
            isEnabled ? StatusBarStatus.Enabled : StatusBarStatus.Disabled,
          );
        }
      }),
    );

    configService.onDidChange((snapshot) => {
      setupStatusBar(undefined, false, snapshot.errors.length > 0);
      if (snapshot.errors.length > 0) {
        logContinueInfo(`FIM config error: ${snapshot.errors.join("; ")}`);
      }
    });

    return extension;
  }

  dispose(): void {
    this.configService.dispose();
    this.battery.dispose();
  }

  private registerCommands(
    context: vscode.ExtensionContext,
    completionProvider: ContinueCompletionProvider,
    consoleView: ContinueConsoleWebviewViewProvider,
  ): void {
    const register = (name: string, callback: (...args: any[]) => unknown) => {
      context.subscriptions.push(
        vscode.commands.registerCommand(name, callback),
      );
    };

    register("continueFim.toggleTabAutocompleteEnabled", async () => {
      const config = vscode.workspace.getConfiguration(EXTENSION_NAME);
      const enabled = config.get<boolean>("enableTabAutocomplete") ?? true;
      await config.update(
        "enableTabAutocomplete",
        !enabled,
        vscode.ConfigurationTarget.Global,
      );
    });

    register("continueFim.forceAutocomplete", async () => {
      await vscode.commands.executeCommand("editor.action.inlineSuggest.hide");
      await vscode.commands.executeCommand(
        "editor.action.inlineSuggest.trigger",
      );
    });

    register("continueFim.logAutocompleteOutcome", (completionId: string) => {
      completionProvider.accept(completionId);
    });

    register("continueFim.openConfigPage", async () => {
      await vscode.commands.executeCommand(
        "workbench.view.extension.continueFim",
      );
    });

    register("continueFim.clearConsole", () => consoleView.clearLog());

    register("continueFim.openTabAutocompleteConfigMenu", async () => {
      const snapshot = this.configService.getSnapshot();
      const currentStatus = getStatusBarStatus();
      const toggleLabel =
        currentStatus === StatusBarStatus.Enabled
          ? "$(circle-slash) Disable autocomplete"
          : "$(check) Enable autocomplete";
      const modelItems = snapshot.config.models.map((model) => ({
        label:
          model.name === snapshot.selectedModel?.name
            ? `$(check) ${model.name}`
            : model.name,
        detail: `${model.provider} · ${model.model}`,
        modelName: model.name,
      }));
      const selected = await vscode.window.showQuickPick(
        [
          { label: "$(gear) Open model settings", modelName: undefined },
          { label: toggleLabel, modelName: undefined },
          ...modelItems,
        ],
        { placeHolder: "FIM autocomplete" },
      );
      if (!selected) {
        return;
      }
      if (selected.label === "$(gear) Open model settings") {
        await vscode.commands.executeCommand("continueFim.openConfigPage");
      } else if (selected.label === toggleLabel) {
        await vscode.commands.executeCommand(
          "continueFim.toggleTabAutocompleteEnabled",
        );
      } else if (selected.modelName) {
        await this.configService.selectModel(selected.modelName);
      }
    });
  }
}
