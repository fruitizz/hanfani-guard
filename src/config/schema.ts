import { z } from "zod";

/**
 * The configuration schema is intentionally permissive at the edges: unknown
 * keys are preserved (via `.passthrough()` on the root) so that policy plugins
 * shipped in the future can read their own namespaced options without the core
 * schema having to know about them.
 */

const commitsSchema = z
  .object({
    /** Enforce Conventional Commits (type(scope): subject). */
    conventional: z.boolean().default(true),
    /** Allow a commit body. When false, bodies are stripped/blocked. */
    body: z.boolean().default(false),
    /** Allow `Co-authored-by:` trailers. When false, they are stripped/blocked. */
    coAuthors: z.boolean().default(false),
    /** Allowed Conventional Commit types. */
    types: z
      .array(z.string())
      .default([
        "feat",
        "fix",
        "docs",
        "style",
        "refactor",
        "perf",
        "test",
        "build",
        "ci",
        "chore",
        "revert",
      ]),
    /** Maximum length of the commit subject line. */
    maxSubjectLength: z.number().int().positive().default(72),
    /** Require a scope, e.g. `feat(api): ...`. */
    requireScope: z.boolean().default(false),
    /** Block generated "signature" lines (e.g. AI tool advertisements). */
    blockSignatures: z.boolean().default(true),
    /** Extra regexes (as strings) whose matching trailer lines are stripped. */
    forbiddenTrailers: z.array(z.string()).default([]),
  })
  .default({});

const commentsSchema = z
  .object({
    /**
     * - `minimal`: warn on redundant / narrating comments and comment density.
     * - `strict`: same as minimal but reported as errors.
     * - `off`: no comment checks.
     */
    style: z.enum(["off", "minimal", "strict"]).default("minimal"),
    /** Max ratio of comment lines to code lines in a changed file. */
    maxDensity: z.number().min(0).max(1).default(0.4),
  })
  .default({});

const testingSchema = z
  .object({
    /** Require that source changes are accompanied by test changes. */
    required: z.boolean().default(false),
    /** Only evaluate the files changed in this commit/diff. */
    changedFilesOnly: z.boolean().default(true),
    /** Glob-ish substrings that identify source files. */
    sourcePatterns: z
      .array(z.string())
      .default(["src/", "lib/", "app/"]),
    /** Substrings that identify test files. */
    testPatterns: z
      .array(z.string())
      .default([".test.", ".spec.", "__tests__/", "/tests/", "/test/"]),
  })
  .default({});

const githubSchema = z
  .object({
    /** Require at least one GitHub Actions workflow to exist. */
    requireCI: z.boolean().default(false),
    /** Directory that must contain workflow files. */
    workflowsDir: z.string().default(".github/workflows"),
  })
  .default({});

const codeSchema = z
  .object({
    /** Detect leftover task markers in changed files. */
    todos: z.enum(["off", "warn", "error"]).default("warn"),
    /** Detect leftover debug output in changed files. */
    debugStatements: z.enum(["off", "warn", "error"]).default("error"),
    /** Extra debug-statement regexes (as strings). */
    debugPatterns: z.array(z.string()).default([]),
    /** Detect copy-pasted / duplicated blocks within and across changed files. */
    duplication: z.enum(["off", "warn", "error"]).default("warn"),
    /** Minimum number of significant (non-trivial) lines a duplicated block must span. */
    duplicationMinLines: z.number().int().positive().default(6),
    /** Reject changed JS/TS/JSX files that fail to parse (syntax / parse errors). */
    syntax: z.enum(["off", "warn", "error"]).default("error"),
  })
  .default({});

const securitySchema = z
  .object({
    /** Scan changed files for hardcoded secrets. */
    secrets: z.enum(["off", "warn", "error"]).default("error"),
    /** Extra secret-detection regexes (as strings). */
    patterns: z.array(z.string()).default([]),
  })
  .default({});

const regressionSchema = z
  .object({
    /** Detect changes likely to break existing behavior. */
    enabled: z.boolean().default(false),
    /** Warn when public API files are deleted or shrink significantly. */
    guardPublicApi: z.boolean().default(true),
  })
  .default({});

const docsSchema = z
  .object({
    /** Require a README-style file at the repository root. */
    requireReadme: z.boolean().default(false),
    /** Accepted documentation filenames. */
    files: z
      .array(z.string())
      .default(["README.md", "README.mdx", "README.rst", "README.txt"]),
  })
  .default({});

const hooksSchema = z
  .object({
    preCommit: z.boolean().default(true),
    commitMsg: z.boolean().default(true),
    prePush: z.boolean().default(false),
  })
  .default({});

export const configSchema = z
  .object({
    /** Files matching these substrings are ignored by file-scanning policies. */
    ignore: z
      .array(z.string())
      .default([
        "node_modules/",
        "dist/",
        "build/",
        "coverage/",
        ".git/",
        "package-lock.json",
        "pnpm-lock.yaml",
        "yarn.lock",
      ]),
    /** Explicitly disable individual policies by id. */
    disable: z.array(z.string()).default([]),
    commits: commitsSchema,
    comments: commentsSchema,
    testing: testingSchema,
    github: githubSchema,
    code: codeSchema,
    security: securitySchema,
    regression: regressionSchema,
    docs: docsSchema,
    hooks: hooksSchema,
  })
  .passthrough();

export type HanfaniConfig = z.infer<typeof configSchema>;
export type HanfaniUserConfig = z.input<typeof configSchema>;
