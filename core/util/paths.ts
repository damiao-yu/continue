import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CONTINUE_GLOBAL_DIR = path.join(os.homedir(), ".continue");

export function getContinueGlobalPath(): string {
  fs.mkdirSync(CONTINUE_GLOBAL_DIR, { recursive: true });
  return CONTINUE_GLOBAL_DIR;
}

export function getTabAutocompleteCacheSqlitePath(): string {
  const cacheDirectory = path.join(getContinueGlobalPath(), "cache");
  fs.mkdirSync(cacheDirectory, { recursive: true });
  return path.join(cacheDirectory, "autocomplete.sqlite");
}

export function getGlobalContinueIgnorePath(): string {
  const ignorePath = path.join(getContinueGlobalPath(), ".continueignore");
  if (!fs.existsSync(ignorePath)) {
    fs.writeFileSync(ignorePath, "", { mode: 0o600 });
  }
  return ignorePath;
}
