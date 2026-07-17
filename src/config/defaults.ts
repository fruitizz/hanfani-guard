import { configSchema, type HanfaniConfig } from "./schema.js";

/** The fully-resolved default configuration (all schema defaults applied). */
export function defaultConfig(): HanfaniConfig {
  return configSchema.parse({});
}

/** Template written to disk by `hanfani init`. */
export const CONFIG_TEMPLATE = `import { defineConfig } from "@hanfani/guard/config";

/**
 * Hanfani Guard configuration.
 *
 * Configure your coding, Git, and project policies once. Hanfani Guard then
 * enforces them automatically on every commit and push, so you never have to
 * repeat the same instructions to your AI coding assistant again.
 *
 * Run \`hanfani check\` to validate, or \`hanfani doctor\` to inspect your setup.
 */
export default defineConfig({
  commits: {
    conventional: true,
    body: false,
    coAuthors: false,
  },

  comments: {
    style: "minimal",
  },

  testing: {
    required: false,
    changedFilesOnly: true,
  },

  github: {
    requireCI: false,
  },

  code: {
    todos: "warn",
    debugStatements: "error",
    duplication: "warn",
    syntax: "error",
  },

  security: {
    secrets: "error",
  },

  regression: {
    enabled: false,
  },

  hooks: {
    preCommit: true,
    commitMsg: true,
    prePush: false,
  },
});
`;
