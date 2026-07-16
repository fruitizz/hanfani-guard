/**
 * Public library API for Hanfani Guard.
 *
 * Use this to embed the governance engine in your own tooling, or to author
 * custom policies. The CLI (`hanfani`) is built on top of these exports.
 */

export { defineConfig } from "./config/index.js";
export {
  configSchema,
  defaultConfig,
  loadConfig,
  findConfigFile,
  CONFIG_FILENAMES,
  ConfigError,
  type HanfaniConfig,
  type HanfaniUserConfig,
  type LoadedConfig,
} from "./config/index.js";

export { Engine, summarize, type EngineRun, type EngineSummary } from "./core/engine.js";
export { buildContext, isIgnored } from "./core/context.js";
export { report, type ReportOptions } from "./core/reporter.js";
export {
  parseCommitMessage,
  sanitizeCommitMessage,
  type ParsedCommit,
  type SanitizeResult,
} from "./core/commit-message.js";
export {
  pass,
  skip,
  fromIssues,
  type Policy,
  type PolicyContext,
  type PolicyResult,
  type PolicyStatus,
  type Issue,
  type IssueLevel,
  type Stage,
  type FileEntry,
} from "./core/types.js";

export { Git } from "./git/git.js";
export {
  installHooks,
  uninstallHooks,
  hookStatus,
  resolveHooksDir,
  SUPPORTED_HOOKS,
  type HookName,
} from "./git/hooks.js";

export { builtinPolicies, getPolicyById } from "./policies/index.js";
