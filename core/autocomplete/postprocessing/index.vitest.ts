import { describe, expect, it } from "vitest";

import { postprocessCompletion } from "./index.js";

describe("postprocessCompletion", () => {
  const mockLLM = { model: "test-model" } as any;

  it.each([
    {
      name: "removes an outer fenced code block",
      completion:
        "```typescript\nfunction hello() {\n  return 'world';\n}\n```",
      expected: "function hello() {\n  return 'world';\n}",
    },
    {
      name: "removes only an opening fence",
      completion: "```javascript\nconst x = 5;\nconsole.log(x);",
      expected: "const x = 5;\nconsole.log(x);",
    },
    {
      name: "removes only a closing fence",
      completion: "const y = 10;\nconsole.log(y);\n```",
      expected: "const y = 10;\nconsole.log(y);",
    },
    {
      name: "preserves template literals",
      completion: "const str = `template ${literal}`;\nconsole.log(str);",
      expected: "const str = `template ${literal}`;\nconsole.log(str);",
    },
    {
      name: "preserves unfenced code",
      completion: "function test() {\n  return true;\n}",
      expected: "function test() {\n  return true;\n}",
    },
  ])("$name", ({ completion, expected }) => {
    expect(
      postprocessCompletion({
        completion,
        llm: mockLLM,
        prefix: "",
        suffix: "",
      }),
    ).toBe(expected);
  });

  it("rejects an empty completion", () => {
    expect(
      postprocessCompletion({
        completion: "",
        llm: mockLLM,
        prefix: "",
        suffix: "",
      }),
    ).toBeUndefined();
  });
});
