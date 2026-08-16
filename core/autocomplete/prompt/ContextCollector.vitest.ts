import { describe, expect, it } from "vitest";

import { ContextCollector } from "./ContextCollector.js";

describe("ContextCollector", () => {
  it("falls back to available context when semantic lookup exceeds deadline", async () => {
    const never = new Promise<any[]>(() => undefined);
    const collector = new ContextCollector(
      { getWorkspaceDirs: async () => ["file:///"] } as any,
      {
        getRootPathSnippets: () => never,
      } as any,
      () => never,
      5,
    );
    const helper = {
      filepath: "file:///current.ts",
      fullPrefix: "const value = ",
      fullSuffix: ";",
      lang: {},
      options: { useRecentlyEdited: true, onlyMyCode: false },
      input: {
        recentlyEditedRanges: [
          {
            filepath: "file:///edited.ts",
            lines: ["export const edited = true;"],
            range: {
              start: { line: 0, character: 0 },
              end: { line: 0, character: 27 },
            },
          },
        ],
      },
    } as any;

    const started = Date.now();
    const result = await collector.collect(helper);
    expect(Date.now() - started).toBeLessThan(100);
    expect(result).toEqual([
      expect.objectContaining({
        source: "recent-edit",
        filepath: "file:///edited.ts",
      }),
    ]);
  });

  it("reads definitions for imported symbols used near the cursor", async () => {
    const requestedPositions: any[] = [];
    const collector = new ContextCollector(
      {
        getWorkspaceDirs: async () => ["file:///"],
        gotoDefinition: async (location: any) => {
          requestedPositions.push(location.position);
          return [
            {
              filepath: "file:///model.ts",
              range: {
                start: { line: 0, character: 0 },
                end: { line: 0, character: 36 },
              },
            },
          ];
        },
        readRangeInFile: async () => "export interface Model { id: string }",
      } as any,
      {
        getRootPathSnippets: async () => [],
      } as any,
      async () => [],
    );

    const result = await collector.collect({
      filepath: "file:///current.ts",
      fullPrefix:
        'import { Model, unused } from "./model";\nconst model: Model = ',
      fullSuffix: ";",
      lang: {},
      options: {
        useImports: true,
        useRecentlyEdited: false,
        onlyMyCode: false,
      },
      input: { recentlyEditedRanges: [] },
    } as any);

    expect(result).toEqual([
      expect.objectContaining({
        source: "import",
        filepath: "file:///model.ts",
      }),
    ]);
    expect(requestedPositions).toHaveLength(1);
  });
});
