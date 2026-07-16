import type { HanfaniUserConfig } from "./schema.js";

/**
 * Identity helper that provides type-checking and editor autocompletion for
 * `hanfani.config.ts`. It performs no runtime transformation — validation is
 * done when the config is loaded.
 */
export function defineConfig(config: HanfaniUserConfig): HanfaniUserConfig {
  return config;
}

export { configSchema } from "./schema.js";
export type { HanfaniConfig, HanfaniUserConfig } from "./schema.js";
export { defaultConfig, CONFIG_TEMPLATE } from "./defaults.js";
export {
  loadConfig,
  findConfigFile,
  CONFIG_FILENAMES,
  ConfigError,
  type LoadedConfig,
} from "./loader.js";
