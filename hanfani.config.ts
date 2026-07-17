import { defineConfig } from "@hanfani/guard/config";

/**
 * Hanfani Guard configuration.
 *
 * Configure your coding, Git, and project policies once. Hanfani Guard then
 * enforces them automatically on every commit and push, so you never have to
 * repeat the same instructions to your AI coding assistant again.
 *
 * Run `hanfani check` to validate, or `hanfani doctor` to inspect your setup.
 */
export default defineConfig({
  // Hanfani Guard governs its own repository. A few files intentionally contain
  // the exact patterns the scanners look for (the rule definitions and the test
  // fixtures), so they are excluded from content scanning here.
  ignore: [
    "node_modules/",
    "dist/",
    "build/",
    "coverage/",
    ".git/",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "src/policies/code.ts",
    "src/policies/security.ts",
    "test/",
  ],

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
