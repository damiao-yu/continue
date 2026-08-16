const fs = require("node:fs");

const esbuild = require("esbuild");

const flags = process.argv.slice(2);
const buildOptions = {
  entryPoints: ["src/extension.ts"],
  bundle: true,
  outfile: "out/extension.js",
  external: ["vscode", "./xhr-sync-worker.js"],
  format: "cjs",
  platform: "node",
  target: "node20",
  minify: flags.includes("--minify"),
  sourcemap: flags.includes("--sourcemap"),
  loader: { ".node": "file" },
  metafile: true,
};

async function build() {
  fs.mkdirSync("out", { recursive: true });
  fs.mkdirSync("build", { recursive: true });
  if (flags.includes("--watch")) {
    const context = await esbuild.context(buildOptions);
    await context.watch();
    console.log("VS Code Extension esbuild watching");
    return;
  }
  const result = await esbuild.build(buildOptions);
  fs.writeFileSync("build/meta.json", JSON.stringify(result.metafile, null, 2));
  console.log("VS Code Extension esbuild complete");
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
