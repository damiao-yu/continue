import { describe, expect, it } from "vitest";

import { selectFimContext } from "./ContextSelector.js";
import type { FimContextCandidate } from "./types.js";

const candidates: FimContextCandidate[] = [
  {
    source: "recent-edit",
    filepath: "file:///z.ts",
    content: "const unrelated = true;",
  },
  {
    source: "ast",
    filepath: "file:///current.ts",
    content: "class OuterScope {}",
  },
  {
    source: "import",
    filepath: "file:///model.ts",
    content: "export interface UserAccount { id: string }",
  },
  {
    source: "lsp",
    filepath: "file:///service.ts",
    content: "export function loadUserAccount(): UserAccount",
  },
];

describe("selectFimContext", () => {
  it("uses deterministic semantic priority and relevance", () => {
    const input = {
      candidates,
      currentFilepath: "file:///current.ts",
      currentFileWindow: "function run() {}",
      cursorContext: "const account: UserAccount = loadUserAccount()",
      modelName: "deepseek-v4-flash",
      tokenBudget: 10_000,
    };
    const first = selectFimContext(input);
    const second = selectFimContext(input);

    expect(first).toEqual(second);
    expect(first.map((item) => item.source)).toEqual([
      "lsp",
      "import",
      "ast",
      "recent-edit",
    ]);
  });

  it("deduplicates content and excludes duplicate current-file context", () => {
    const selected = selectFimContext({
      candidates: [
        ...candidates,
        { ...candidates[2], source: "lsp" },
        {
          source: "ast",
          filepath: "file:///current.ts",
          content: "function run() {}",
        },
      ],
      currentFilepath: "file:///current.ts",
      currentFileWindow: "function run() {}",
      cursorContext: "UserAccount",
      modelName: "deepseek-v4-flash",
      tokenBudget: 10_000,
    });
    expect(
      selected.filter((item) => item.content.includes("UserAccount")),
    ).toHaveLength(2);
    expect(selected.some((item) => item.content === "function run() {}")).toBe(
      false,
    );
  });
});
