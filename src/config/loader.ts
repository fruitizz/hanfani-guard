import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { configSchema, type HanfaniConfig } from "./schema.js";
import { defaultConfig } from "./defaults.js";

/**
 * A user's `hanfani.config.ts` imports `defineConfig` from
 * `@hanfani/guard/config`. When the CLI is installed globally or run via `npx`,
 * that package is not present in the target project's `node_modules`, so we
 * alias those specifiers to the CLI's own bundled modules. These resolve
 * relative to this module, which at runtime lives inside the package's `dist/`.
 */
function selfAliases(): Record<string, string> {
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const config = path.join(dir, "config/index.js");
    const root = path.join(dir, "index.js");
    const aliases: Record<string, string> = {};
    if (existsSync(config)) aliases["@hanfani/guard/config"] = config;
    if (existsSync(root)) aliases["@hanfani/guard"] = root;
    return aliases;
  } catch {
    return {};
  }
}

export const CONFIG_FILENAMES = [
  "hanfani.config.ts",
  "hanfani.config.mts",
  "hanfani.config.js",
  "hanfani.config.mjs",
  "hanfani.config.cjs",
  "hanfani.config.json",
];

export interface LoadedConfig {
  /** The validated, fully-resolved configuration. */
  config: HanfaniConfig;
  /** Absolute path of the config file that was loaded, if any. */
  filepath: string | null;
  /** Whether defaults were used because no config file was found. */
  usedDefaults: boolean;
}

/** Find the nearest config file starting at `dir` and walking up to `stopAt`. */
export function findConfigFile(dir: string, stopAt?: string): string | null {
  let current = path.resolve(dir);
  const root = stopAt ? path.resolve(stopAt) : path.parse(current).root;

  // Walk up the directory tree until we find a config file or hit the boundary.
  while (true) {
    for (const name of CONFIG_FILENAMES) {
      const candidate = path.join(current, name);
      if (existsSync(candidate)) return candidate;
    }
    if (current === root) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

async function importConfigFile(filepath: string): Promise<unknown> {
  if (filepath.endsWith(".json")) {
    const { readFile } = await import("node:fs/promises");
    return JSON.parse(await readFile(filepath, "utf8"));
  }
  // jiti transpiles TS/ESM/CJS config files on the fly so users can author
  // `hanfani.config.ts` without a build step.
  const jiti = createJiti(import.meta.url, {
    interopDefault: true,
    alias: selfAliases(),
  });
  const mod = (await jiti.import(filepath)) as { default?: unknown } | unknown;
  if (mod && typeof mod === "object" && "default" in mod) {
    return (mod as { default: unknown }).default;
  }
  return mod;
}

export async function loadConfig(
  cwd: string = process.cwd(),
  stopAt?: string,
): Promise<LoadedConfig> {
  const filepath = findConfigFile(cwd, stopAt);
  if (!filepath) {
    return { config: defaultConfig(), filepath: null, usedDefaults: true };
  }

  let raw: unknown;
  try {
    raw = await importConfigFile(filepath);
  } catch (err) {
    throw new ConfigError(
      `Failed to load config at ${filepath}: ${(err as Error).message}`,
    );
  }

  const parsed = configSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new ConfigError(`Invalid config at ${filepath}:\n${issues}`);
  }

  return { config: parsed.data, filepath, usedDefaults: false };
}

export class ConfigError extends Error {
  override name = "ConfigError";
}
