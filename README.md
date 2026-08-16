# Continue FIM

Continue FIM is a VS Code extension for inline fill-in-the-middle code completion. It has no Chat, Agent, Edit, MCP, indexing, account, CLI, or JetBrains interface.

## Requirements

- Node.js 20.20.1 or newer
- npm
- VS Code 1.70 or newer
- A completion model endpoint, such as Ollama or an API provider

## Configure a model

The extension reads only `~/.continue/config.yaml`. It does not load or migrate `config.json`, `config.ts`, workspace configuration, profiles, or remote configuration.

Create a local Ollama configuration:

```yaml
schema: fim-v1
selectedModel: qwen-local
models:
  - name: qwen-local
    provider: ollama
    model: qwen2.5-coder:7b
    apiBase: http://localhost:11434
tabAutocompleteOptions:
  debounceDelay: 250
```

Model names must be unique. Provider-specific fields are accepted on each model object. API keys entered in the Models Sidebar are stored as plaintext in this YAML file.

Open **FIM Models** in the Activity Bar to add, delete, or select a model. If `selectedModel` is missing or invalid, the first configured model is used and the Sidebar displays a warning. With no configured model, no completion request is sent.

## Use completion

- Type normally to request inline completion.
- Run **Continue FIM: Force Autocomplete** to request one immediately.
- Run **Continue FIM: Toggle Autocomplete** or use the status bar menu to enable or disable completion.
- Enable `continueFim.pauseTabAutocompleteOnBattery` to pause requests while on battery power.

## Inspect FIM requests

Set `continueFim.enableConsole` to `true`, then open **Continue FIM Console** in the Panel. The Console shows the FIM prefix, suffix, request options, streamed output, usage, and terminal status for up to 50 interactions.

Console capture is disabled by default because prompts can contain source code. Disabling it clears the in-memory log.

## Build

```bash
npm run typecheck
npm run test
npm run build
npm run package
```

`npm run package` writes a VSIX under `extensions/vscode/build/`. The package includes the two Webview entry points, the FIM extension bundle, the in-memory completion cache, the Tree-sitter runtime, and Tree-sitter language parsers. It excludes SQLite, ONNX Runtime, LanceDB, embedding models, CLI, IntelliJ, Chat GUI assets, and documentation sites.

## Repository layout

- `core/autocomplete/`: FIM context, generation, filtering, caching, and post-processing
- `core/llm/`: provider implementations and provider model discovery
- `core/config/FimConfigService.ts`: strict `fim-v1` configuration
- `extensions/vscode/`: VS Code runtime, Sidebar, Console, manifest, and packaging
- `gui/`: Models Sidebar and FIM Console Webviews
- `packages/`: configuration types, fetch utilities, model metadata, and provider adapters

## License

Continue FIM is licensed under Apache-2.0. It is derived from [Continue](https://github.com/continuedev/continue); the original copyright and attribution are retained in [LICENSE](LICENSE) and [NOTICE](NOTICE).
