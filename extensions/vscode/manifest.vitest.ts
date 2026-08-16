import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, "package.json"), "utf8"),
);

describe("FIM-only VS Code manifest", () => {
  it("uses an independent local extension identity", () => {
    expect(manifest.name).toBe("continue-fim");
    expect(manifest.publisher).toBe("fim-local");
    expect(manifest.displayName).toBe("Continue FIM");
    expect(manifest.qna).toBe(false);
    for (const upstreamLink of ["repository", "homepage", "bugs"]) {
      expect(manifest).not.toHaveProperty(upstreamLink);
    }
  });

  it("contributes only FIM settings and views", () => {
    expect(
      Object.keys(manifest.contributes.configuration.properties).sort(),
    ).toEqual([
      "continueFim.enableConsole",
      "continueFim.enableTabAutocomplete",
      "continueFim.pauseTabAutocompleteOnBattery",
    ]);
    expect(Object.keys(manifest.contributes.views).sort()).toEqual([
      "continueFim",
      "continueFimConsole",
    ]);
  });

  it("does not expose removed product commands", () => {
    const serialized = JSON.stringify(manifest.contributes).toLowerCase();
    for (const removed of [
      "chat",
      "agent",
      "nextedit",
      "quickedit",
      "apply",
      "indexing",
      "mcp",
      "history",
      "promptfile",
      "terminaldebug",
    ]) {
      expect(serialized).not.toContain(removed);
    }
  });

  it("stages SQLite in a runtime bindings lookup directory", () => {
    const prepackage = fs.readFileSync(
      path.join(__dirname, "scripts/prepackage.js"),
      "utf8",
    );

    expect(prepackage).toContain('"out/Release/node_sqlite3.node"');
    expect(prepackage).not.toContain('"out/build"');
  });
});
