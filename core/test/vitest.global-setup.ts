import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export default async function setup() {
  const directory = path.join(os.tmpdir(), "continue-fim-tests");
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
  process.env.CONTINUE_GLOBAL_DIR = directory;
}
