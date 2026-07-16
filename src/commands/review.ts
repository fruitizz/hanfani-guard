import { existsSync } from "node:fs";
import path from "node:path";
import { buildContext } from "../core/context.js";
import { report } from "../core/reporter.js";
import type { Issue } from "../core/types.js";
import { Git } from "../git/git.js";
import { log, pc, symbols } from "../utils/logger.js";
import { createEngine, loadConfigOrExit } from "./shared.js";

export interface ReviewOptions {
  cwd: string;
  json?: boolean;
}

interface Recommendation {
  level: Issue["level"];
  message: string;
  hint?: string;
}

/** Repository-level heuristics that don't depend on a specific diff. */
async function auditRepository(
  git: Git,
  cwd: string,
  files: string[],
): Promise<Recommendation[]> {
  const recs: Recommendation[] = [];

  const hasCI = existsSync(path.join(cwd, ".github/workflows")) ||
    existsSync(path.join(cwd, ".gitlab-ci.yml")) ||
    files.some((f) => /\.github\/workflows\/.+\.ya?ml$/.test(f));
  if (!hasCI) {
    recs.push({
      level: "warning",
      message: "No CI configuration detected.",
      hint: "Add a .github/workflows/*.yml pipeline to run checks automatically.",
    });
  }

  const hasTests = files.some((f) =>
    /(\.test\.|\.spec\.|__tests__\/|\/tests?\/)/.test(f),
  );
  if (!hasTests) {
    recs.push({
      level: "warning",
      message: "No test files detected in the repository.",
      hint: "Add tests to protect against regressions.",
    });
  }

  const hasReadme = ["README.md", "README.mdx", "README.rst", "README.txt"].some(
    (f) => existsSync(path.join(cwd, f)),
  );
  if (!hasReadme) {
    recs.push({
      level: "warning",
      message: "No README found.",
      hint: "Document how to install, configure, and use the project.",
    });
  }

  if (!existsSync(path.join(cwd, ".gitignore"))) {
    recs.push({
      level: "warning",
      message: "No .gitignore found.",
      hint: "Add one to avoid committing build artifacts and secrets.",
    });
  }

  const email = await git.configGet("user.email");
  const name = await git.configGet("user.name");
  if (!email || !name) {
    recs.push({
      level: "info",
      message: "Git identity (user.name / user.email) is not fully configured.",
    });
  }

  const hasLicense = ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING"].some(
    (f) => existsSync(path.join(cwd, f)),
  );
  if (!hasLicense) {
    recs.push({
      level: "info",
      message: "No LICENSE file found.",
      hint: "Add a license to clarify how others may use the project.",
    });
  }

  return recs;
}

export async function runReview(opts: ReviewOptions): Promise<number> {
  const { config } = await loadConfigOrExit(opts.cwd);
  const git = new Git(opts.cwd);

  if (!(await git.isRepo())) {
    log.error("Not a Git repository.");
    return 1;
  }

  const trackedFiles = await git.lsFiles();

  // Run review-stage policies across ALL tracked files, not just a diff.
  const ctx = await buildContext({
    stage: "review",
    cwd: opts.cwd,
    config,
    git,
    files: trackedFiles,
  });
  const engine = createEngine();
  const run = await engine.run(ctx);

  const recs = await auditRepository(git, opts.cwd, trackedFiles);

  if (opts.json) {
    log.raw(
      JSON.stringify(
        { summary: run.summary, results: run.results, recommendations: recs },
        null,
        2,
      ),
    );
    return run.summary.ok && !recs.some((r) => r.level === "error") ? 0 : 1;
  }

  log.title("Repository review");
  log.dim(`  ${trackedFiles.length} tracked files\n`);

  log.raw(pc.bold("Policies"));
  log.raw(report(run, { quiet: false }));

  log.raw("");
  log.raw(pc.bold("Recommendations"));
  if (recs.length === 0) {
    log.raw(`${symbols.pass} Nothing to recommend — looking good.`);
  } else {
    for (const r of recs) {
      const badge =
        r.level === "error"
          ? pc.red("error")
          : r.level === "warning"
            ? pc.yellow("warn")
            : pc.blue("info");
      log.raw(`  ${symbols.arrow} ${badge} ${r.message}`);
      if (r.hint) log.raw(`      ${pc.dim("hint:")} ${pc.dim(r.hint)}`);
    }
  }
  log.raw("");

  return run.summary.ok ? 0 : 1;
}
