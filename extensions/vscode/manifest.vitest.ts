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
    expect(manifest.repository).toEqual({
      type: "git",
      url: "git+https://github.com/damiao-yu/continue-fim.git",
    });
    expect(manifest.homepage).toBe(
      "https://github.com/damiao-yu/continue-fim#readme",
    );
    expect(manifest.bugs).toEqual({
      url: "https://github.com/damiao-yu/continue-fim/issues",
    });
    expect(JSON.stringify(manifest)).not.toContain(
      "github.com/continuedev/continue",
    );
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

  it("does not stage SQLite native bindings", () => {
    const prepackage = fs.readFileSync(
      path.join(__dirname, "scripts/prepackage.js"),
      "utf8",
    );

    expect(prepackage).not.toContain("node_sqlite3.node");
    expect(prepackage).not.toContain('"out/build"');
  });

  it("ships the Apache license and upstream attribution", () => {
    const license = fs.readFileSync(path.join(__dirname, "LICENSE.txt"), "utf8");
    const notice = fs.readFileSync(path.join(__dirname, "NOTICE.txt"), "utf8");

    expect(license).toContain("Apache License, Version 2.0");
    expect(license).toContain("Copyright 2023 Continue");
    expect(notice).toContain("Copyright 2023 Continue Dev, Inc.");
    expect(notice).toContain("github.com/continuedev/continue");
  });
});
