# Contributing to Continue FIM

Continue FIM accepts focused changes to VS Code FIM completion, model providers, model configuration, the Models Sidebar, and the FIM Console. Chat, Agent, Edit, MCP, indexing, account, CLI, and JetBrains features are outside the project scope.

## Set up the repository

Requirements:

- Node.js 20.20.1 or newer
- npm
- VS Code 1.70 or newer for extension testing

Install the locked dependencies:

```bash
npm ci
npm ci --prefix packages/config-types
npm ci --prefix packages/fetch
npm ci --prefix packages/llm-info
npm ci --prefix packages/openai-adapters
npm ci --prefix core
npm ci --prefix gui
npm ci --prefix extensions/vscode
```

## Validate a change

Run the same checks used by CI:

```bash
npm run typecheck
npm run test
npm run build
npm run package
```

The VSIX is written to `extensions/vscode/build/continue-fim-<version>.vsix`.

## Submit a change

1. Create a branch from the repository's default branch.
2. Keep the change limited to one concern.
3. Add or update focused FIM tests when behavior changes.
4. Update user-facing documentation when configuration or commands change.
5. Open a pull request with the validation commands and results.

New source contributions are submitted under Apache-2.0 unless explicitly stated otherwise. Preserve existing copyright, license, and attribution notices in derived files.
