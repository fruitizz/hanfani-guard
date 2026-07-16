import { loadConfig, type LoadedConfig } from "../config/loader.js";
import { Engine } from "../core/engine.js";
import { builtinPolicies } from "../policies/index.js";
import { log } from "../utils/logger.js";

export function createEngine(): Engine {
  return new Engine(builtinPolicies);
}

export async function loadConfigOrExit(cwd: string): Promise<LoadedConfig> {
  try {
    return await loadConfig(cwd);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}
