const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const extensionDirectory = path.resolve(__dirname, "..");
const repositoryDirectory = path.resolve(extensionDirectory, "../..");
const guiDirectory = path.join(repositoryDirectory, "gui");
const coreDirectory = path.join(repositoryDirectory, "core");

function runNpm(args, cwd) {
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", args, {
    cwd,
    stdio: "inherit",
  });
}

function copyDirectory(source, destination) {
  if (!fs.existsSync(source)) return;
  fs.cpSync(source, destination, { recursive: true, dereference: true });
}

function copyFile(source, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

const treeSitterLanguages = [
  "bash",
  "c",
  "c_sharp",
  "cpp",
  "css",
  "elisp",
  "elixir",
  "elm",
  "embedded_template",
  "go",
  "html",
  "java",
  "javascript",
  "json",
  "lua",
  "ocaml",
  "php",
  "python",
  "ql",
  "rescript",
  "ruby",
  "rust",
  "solidity",
  "systemrdl",
  "toml",
  "tsx",
  "typescript",
];

fs.rmSync(path.join(extensionDirectory, "out"), {
  recursive: true,
  force: true,
});
fs.rmSync(path.join(extensionDirectory, "gui"), {
  recursive: true,
  force: true,
});
fs.rmSync(path.join(extensionDirectory, "bin"), {
  recursive: true,
  force: true,
});
for (const filename of fs.readdirSync(extensionDirectory)) {
  if (filename.endsWith(".vsix")) {
    fs.rmSync(path.join(extensionDirectory, filename), { force: true });
  }
}
const buildDirectory = path.join(extensionDirectory, "build");
if (fs.existsSync(buildDirectory)) {
  for (const filename of fs.readdirSync(buildDirectory)) {
    if (filename.endsWith(".vsix")) {
      fs.rmSync(path.join(buildDirectory, filename), { force: true });
    }
  }
}

runNpm(["run", "build"], guiDirectory);
copyDirectory(
  path.join(guiDirectory, "dist"),
  path.join(extensionDirectory, "gui"),
);

runNpm(["run", "esbuild-base", "--", "--minify"], extensionDirectory);

for (const language of treeSitterLanguages) {
  const filename = `tree-sitter-${language}.wasm`;
  copyFile(
    path.join(coreDirectory, "node_modules/tree-sitter-wasms/out", filename),
    path.join(extensionDirectory, "out/tree-sitter-wasms", filename),
  );
}
copyFile(
  path.join(coreDirectory, "vendor/tree-sitter.wasm"),
  path.join(extensionDirectory, "out/tree-sitter.wasm"),
);
copyFile(
  path.join(
    coreDirectory,
    "node_modules/sqlite3/build/Release/node_sqlite3.node",
  ),
  path.join(extensionDirectory, "out/Release/node_sqlite3.node"),
);

if (
  !fs.existsSync(path.join(extensionDirectory, "out/Release/node_sqlite3.node"))
) {
  throw new Error("SQLite native binding was not staged for the VSIX");
}

console.log("Continue FIM prepackage complete");
