import { buildContext } from "../core/context.js";
import { report } from "../core/reporter.js";
import { sanitizeCommitMessage, parseCommitMessage } from "../core/commit-message.js";
import { Git } from "../git/git.js";
import { log, pc, symbols } from "../utils/logger.js";
import { createEngine, loadConfigOrExit } from "./shared.js";

export interface CommitOptions {
  cwd: string;
  message?: string;
  dryRun?: boolean;
  json?: boolean;
  extraArgs?: string[];
}

/**
 * Deterministically suggest a Conventional Commit subject from staged files.
 * This is intentionally simple and rule-based (no AI) so results are
 * predictable; users can always override with `-m`.
 */
export function suggestSubject(files: string[]): string {
  if (files.length === 0) return "chore: update";
  const only = (test: (f: string) => boolean) => files.every(test);
  const some = (test: (f: string) => boolean) => files.some(test);

  const isTest = (f: string) =>
    /(\.test\.|\.spec\.|__tests__\/|\/tests?\/)/.test(f);
  const isDocs = (f: string) => /\.(md|mdx|rst|txt)$/i.test(f) || /docs?\//.test(f);
  const isCI = (f: string) => /\.github\/workflows\//.test(f);
  const isBuild = (f: string) =>
    /(package\.json|tsconfig|Dockerfile|\.config\.|Makefile|pnpm-lock|yarn\.lock)/.test(f);

  let type = "chore";
  if (only(isTest)) type = "test";
  else if (only(isDocs)) type = "docs";
  else if (only(isCI)) type = "ci";
  else if (only(isBuild)) type = "build";
  else if (some((f) => /(src|lib|app)\//.test(f))) type = "feat";

  const dirs = new Set(
    files
      .map((f) => f.split("/").slice(0, -1)[0])
      .filter((d): d is string => !!d && d !== "." && !d.startsWith(".")),
  );
  const scope = dirs.size === 1 ? [...dirs][0] : undefined;
  const scopePart = scope && scope !== "src" ? `(${scope})` : "";

  const summary =
    files.length === 1
      ? `update ${files[0]!.split("/").pop()}`
      : `update ${files.length} files`;

  return `${type}${scopePart}: ${summary}`;
}

export async function runCommit(opts: CommitOptions): Promise<number> {
  const { config } = await loadConfigOrExit(opts.cwd);
  const git = new Git(opts.cwd);

  if (!(await git.isRepo())) {
    log.error("Not a Git repository.");
    return 1;
  }

  const staged = await git.stagedFiles();
  if (staged.length === 0) {
    log.error("No staged changes. Stage files with `git add` first.");
    return 1;
  }

  const rawMessage = opts.message ?? suggestSubject(staged);
  const generated = !opts.message;

  const { message, removed } = sanitizeCommitMessage(rawMessage, config);

  log.title("Preparing commit");
  if (generated) {
    log.info(`Generated subject: ${pc.bold(parseCommitMessage(message).subject)}`);
    log.dim("  (pass -m \"...\" to provide your own)");
  }
  for (const r of removed) {
    log.raw(`${symbols.warn} ${pc.dim("stripped:")} ${pc.strikethrough(r)}`);
  }

  const ctx = await buildContext({
    stage: "commit-msg",
    cwd: opts.cwd,
    config,
    git,
    commitMessage: message,
  });

  const engine = createEngine();

  // Run both commit-msg and pre-commit policies so `hanfani commit` is a
  // one-stop validated commit.
  const msgRun = await engine.run(ctx);
  const preCtx = await buildContext({
    stage: "pre-commit",
    cwd: opts.cwd,
    config,
    git,
  });
  const preRun = await engine.run(preCtx);

  const combined = {
    stage: "commit-msg" as const,
    results: [...msgRun.results, ...preRun.results],
    summary: {
      ...msgRun.summary,
      passed: msgRun.summary.passed + preRun.summary.passed,
      failed: msgRun.summary.failed + preRun.summary.failed,
      warned: msgRun.summary.warned + preRun.summary.warned,
      skipped: msgRun.summary.skipped + preRun.summary.skipped,
      errors: msgRun.summary.errors + preRun.summary.errors,
      warnings: msgRun.summary.warnings + preRun.summary.warnings,
      ok: msgRun.summary.ok && preRun.summary.ok,
    },
  };

  log.raw("");
  log.raw(report(combined, { json: opts.json, quiet: false }));

  if (!combined.summary.ok) {
    log.raw("");
    log.error("Commit blocked by policy. Fix the errors above and retry.");
    return 1;
  }

  if (opts.dryRun) {
    log.raw("");
    log.info("Dry run — no commit created. Final message:");
    log.raw(pc.dim("  " + message.trim().replace(/\n/g, "\n  ")));
    return 0;
  }

  // We already validated; skip hooks to avoid double-running the engine.
  const res = await git.commit(message, ["--no-verify", ...(opts.extraArgs ?? [])]);
  if (res.code !== 0) {
    log.error(`git commit failed:\n${res.stderr || res.stdout}`);
    return res.code;
  }

  log.raw("");
  log.success("Commit created.");
  log.raw(pc.dim(res.stdout.trim()));
  return 0;
}
