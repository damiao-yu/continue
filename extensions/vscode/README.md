# Continue FIM

Continue FIM is a focused VS Code extension for provider-agnostic inline code completion. It includes FIM completion, model configuration, a model-provider picker, and an optional request console. Chat, Agent, Edit, Next Edit, indexing, MCP, and account features are not included.

## Configure a model

Open **Continue FIM: Open Model Settings** and add an autocomplete model, or edit `~/.continue/config.yaml` directly:

```yaml
schema: fim-v1
selectedModel: Qwen Coder
models:
  - name: Qwen Coder
    provider: openai
    model: qwen2.5-coder:7b
    apiBase: http://localhost:11434/v1
```

Model names must be unique. Provider-specific properties can be added to the model object and are passed to the provider.

## Use completion

Inline completion is enabled by default. Use **Continue FIM: Toggle Autocomplete** to pause it or **Continue FIM: Force Autocomplete** to request a completion immediately.

Enable `continueFim.enableConsole` only when prompt and response capture is acceptable for your workspace. The console is disabled by default because FIM prompts can contain source code.

## License

Continue FIM is licensed under Apache-2.0 and derived from [Continue](https://github.com/continuedev/continue). The distributed VSIX includes the original license and attribution notices.
