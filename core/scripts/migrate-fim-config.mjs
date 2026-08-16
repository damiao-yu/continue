#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import YAML from "yaml";

const FIM_TOP_LEVEL_KEYS = new Set([
  "schema",
  "selectedModel",
  "models",
  "requestOptions",
  "tabAutocompleteOptions",
]);

function parseArguments(argv) {
  let configPath = path.join(os.homedir(), ".continue", "config.yaml");
  let write = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--write") {
      write = true;
    } else if (argument === "--config") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error("--config requires a file path");
      }
      configPath = path.resolve(value);
      index += 1;
    } else if (argument.startsWith("--config=")) {
      configPath = path.resolve(argument.slice("--config=".length));
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return { configPath, write };
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertNonEmptyString(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value.trim();
}

function migrateModel(model, index) {
  if (!isObject(model)) {
    throw new Error(`models[${index}] must be an object`);
  }

  const {
    roles: _roles,
    title,
    defaultCompletionOptions,
    completionOptions,
    ...providerFields
  } = model;

  const name = assertNonEmptyString(
    model.name ?? title,
    `models[${index}].name`,
  );
  const provider = assertNonEmptyString(
    model.provider,
    `models[${index}].provider`,
  );
  const modelId = assertNonEmptyString(model.model, `models[${index}].model`);

  if (
    defaultCompletionOptions !== undefined &&
    !isObject(defaultCompletionOptions)
  ) {
    throw new Error(
      `models[${index}].defaultCompletionOptions must be an object`,
    );
  }
  if (completionOptions !== undefined && !isObject(completionOptions)) {
    throw new Error(`models[${index}].completionOptions must be an object`);
  }

  const mergedCompletionOptions = {
    ...(defaultCompletionOptions ?? {}),
    ...(completionOptions ?? {}),
  };

  return {
    ...providerFields,
    name,
    provider,
    model: modelId,
    ...(Object.keys(mergedCompletionOptions).length > 0
      ? { completionOptions: mergedCompletionOptions }
      : {}),
  };
}

function migrateConfig(legacyConfig) {
  if (!isObject(legacyConfig)) {
    throw new Error("config.yaml must contain a YAML object");
  }

  if (
    legacyConfig.schema === "fim-v1" &&
    Object.keys(legacyConfig).every((key) => FIM_TOP_LEVEL_KEYS.has(key))
  ) {
    return { config: legacyConfig, alreadyMigrated: true };
  }

  if (!Array.isArray(legacyConfig.models)) {
    throw new Error("Legacy config must contain a models array");
  }

  const autocompleteModels = legacyConfig.models.filter((model) =>
    Array.isArray(model?.roles) ? model.roles.includes("autocomplete") : false,
  );
  if (autocompleteModels.length === 0) {
    throw new Error(
      'No model with roles containing "autocomplete" was found; no changes were made.',
    );
  }

  const models = autocompleteModels.map(migrateModel);
  const names = new Set();
  for (const model of models) {
    if (names.has(model.name)) {
      throw new Error(`Duplicate autocomplete model name: "${model.name}"`);
    }
    names.add(model.name);
  }

  const requestedSelection = legacyConfig.selectedModel;
  const selectedModel = names.has(requestedSelection)
    ? requestedSelection
    : models[0].name;

  return {
    alreadyMigrated: false,
    config: {
      schema: "fim-v1",
      selectedModel,
      models,
      ...(isObject(legacyConfig.requestOptions)
        ? { requestOptions: legacyConfig.requestOptions }
        : {}),
      ...(isObject(legacyConfig.tabAutocompleteOptions)
        ? { tabAutocompleteOptions: legacyConfig.tabAutocompleteOptions }
        : {}),
    },
  };
}

function createBackupPath(configPath) {
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  return `${configPath}.pre-fim-${timestamp}.bak`;
}

function writeConfig(configPath, config) {
  const backupPath = createBackupPath(configPath);
  const temporaryPath = `${configPath}.fim-migration-${process.pid}.tmp`;

  fs.copyFileSync(configPath, backupPath, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(backupPath, 0o600);

  try {
    fs.writeFileSync(temporaryPath, YAML.stringify(config), { mode: 0o600 });
    fs.renameSync(temporaryPath, configPath);
    fs.chmodSync(configPath, 0o600);
  } catch (error) {
    fs.rmSync(temporaryPath, { force: true });
    throw error;
  }

  return backupPath;
}

function main() {
  const { configPath, write } = parseArguments(process.argv.slice(2));
  if (!fs.existsSync(configPath)) {
    throw new Error(`Config file does not exist: ${configPath}`);
  }

  const legacyConfig = YAML.parse(fs.readFileSync(configPath, "utf8"));
  const result = migrateConfig(legacyConfig);

  if (result.alreadyMigrated) {
    console.log(`Already using fim-v1: ${configPath}`);
    return;
  }

  console.log(`Config: ${configPath}`);
  console.log(
    `Autocomplete models: ${result.config.models
      .map((model) => model.name)
      .join(", ")}`,
  );
  console.log(`Selected model: ${result.config.selectedModel}`);

  if (!write) {
    console.log(
      "Dry run only; rerun with --write to create a backup and migrate.",
    );
    return;
  }

  const backupPath = writeConfig(configPath, result.config);
  console.log(`Backup: ${backupPath}`);
  console.log("Migration complete.");
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
