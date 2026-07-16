import { defaultConfig } from "../src/config/defaults.js";
import type { HanfaniConfig, HanfaniUserConfig } from "../src/config/schema.js";
import { configSchema } from "../src/config/schema.js";
import type { FileEntry, PolicyContext, Stage } from "../src/core/types.js";
import { Git } from "../src/git/git.js";

export function makeConfig(overrides: HanfaniUserConfig = {}): HanfaniConfig {
  return configSchema.parse(overrides);
}

export function makeFiles(map: Record<string, string>): FileEntry[] {
  return Object.entries(map).map(([path, content]) => ({
    path,
    read: async () => content,
  }));
}

export function makeContext(opts: {
  stage?: Stage;
  config?: HanfaniConfig;
  files?: Record<string, string>;
  commitMessage?: string;
}): PolicyContext {
  return {
    stage: opts.stage ?? "check",
    cwd: process.cwd(),
    config: opts.config ?? defaultConfig(),
    git: new Git(process.cwd()),
    hasCommits: true,
    files: makeFiles(opts.files ?? {}),
    commitMessage: opts.commitMessage,
    allowFix: false,
  };
}
