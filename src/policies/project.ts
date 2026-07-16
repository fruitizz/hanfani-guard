import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import type { Policy } from "../core/types.js";
import { fromIssues, pass } from "../core/types.js";

export const requireCI: Policy = {
  id: "github/require-ci",
  title: "GitHub Actions CI present",
  description: "Requires at least one GitHub Actions workflow file.",
  stages: ["check", "pre-push", "review"],
  enabled: (c) => c.github.requireCI,
  async run(ctx) {
    const dir = path.join(ctx.cwd, ctx.config.github.workflowsDir);
    if (!existsSync(dir)) {
      return fromIssues(this, [
        {
          level: "error",
          message: `No workflows directory found at ${ctx.config.github.workflowsDir}.`,
          hint: "Add a GitHub Actions workflow, or set `github.requireCI: false`.",
        },
      ]);
    }
    const entries = await readdir(dir).catch(() => [] as string[]);
    const workflows = entries.filter((e) => /\.(ya?ml)$/.test(e));
    if (workflows.length === 0) {
      return fromIssues(this, [
        {
          level: "error",
          message: `No workflow files (*.yml) found in ${ctx.config.github.workflowsDir}.`,
        },
      ]);
    }
    return pass(this, `${workflows.length} workflow(s) found`);
  },
};

export const requireReadme: Policy = {
  id: "docs/require-readme",
  title: "Documentation present",
  description: "Requires a README-style file at the repository root.",
  stages: ["check", "review"],
  enabled: (c) => c.docs.requireReadme,
  run(ctx) {
    const found = ctx.config.docs.files.find((f) =>
      existsSync(path.join(ctx.cwd, f)),
    );
    if (found) return pass(this, found);
    return fromIssues(this, [
      {
        level: "error",
        message: "No README found at the repository root.",
        hint: `Expected one of: ${ctx.config.docs.files.join(", ")}.`,
      },
    ]);
  },
};

export const regressionGuard: Policy = {
  id: "regression/guard",
  title: "Regression guard",
  description:
    "Warns on changes that risk breaking existing behavior, such as deleted " +
    "source or test files.",
  stages: ["pre-commit", "check", "pre-push", "review"],
  enabled: (c) => c.regression.enabled,
  async run(ctx) {
    // Deleted tracked files are a common source of silent regressions.
    const staged =
      ctx.stage === "pre-commit" || ctx.stage === "commit-msg"
        ? await ctx.git.run(["diff", "--cached", "--name-only", "--diff-filter=D"])
        : await ctx.git.run(["diff", "--name-only", "--diff-filter=D"]);
    const deleted = staged.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const issues = deleted
      .filter((f) => /\.(ts|tsx|js|jsx|py|go|rs|java|rb|php|cs)$/.test(f))
      .map((f) => ({
        level: "warning" as const,
        message: `Source file deleted: ${f}`,
        file: f,
        hint: "Confirm no public behavior depends on it, or acknowledge the removal.",
      }));

    if (ctx.config.regression.guardPublicApi) {
      const apiDeleted = deleted.filter((f) =>
        /(index\.(ts|js)|public-api|api\/|exports?\.)/.test(f),
      );
      for (const f of apiDeleted) {
        issues.push({
          level: "warning" as const,
          message: `Public API surface changed: ${f} was deleted.`,
          file: f,
          hint: "This may be a breaking change — bump a major version if published.",
        });
      }
    }

    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};
