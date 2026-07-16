import type { Policy } from "../core/types.js";
import { fromIssues, pass, skip } from "../core/types.js";

function matchesAny(file: string, patterns: string[]): boolean {
  const f = file.replace(/\\/g, "/");
  return patterns.some((p) => f.includes(p));
}

export const requiredTests: Policy = {
  id: "testing/required",
  title: "Required tests",
  description:
    "Requires that changes to source files are accompanied by test changes.",
  stages: ["pre-commit", "check", "pre-push", "review"],
  enabled: (c) => c.testing.required,
  run(ctx) {
    const { testing } = ctx.config;
    const files = ctx.files.map((f) => f.path);

    if (files.length === 0) return skip(this, "no changed files");

    const sourceFiles = files.filter(
      (f) =>
        matchesAny(f, testing.sourcePatterns) &&
        !matchesAny(f, testing.testPatterns),
    );
    const testFiles = files.filter((f) => matchesAny(f, testing.testPatterns));

    if (sourceFiles.length === 0) return pass(this, "no source changes");
    if (testFiles.length > 0) return pass(this);

    return fromIssues(this, [
      {
        level: "error",
        message: `${sourceFiles.length} source file(s) changed without any test changes.`,
        hint: "Add or update tests, or set `testing.required: false`.",
      },
    ]);
  },
};
