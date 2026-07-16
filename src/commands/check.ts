import { buildContext } from "../core/context.js";
import { report } from "../core/reporter.js";
import type { Stage } from "../core/types.js";
import { Git } from "../git/git.js";
import { log, pc } from "../utils/logger.js";
import { createEngine, loadConfigOrExit } from "./shared.js";

export interface CheckOptions {
  cwd: string;
  stage?: Stage;
  json?: boolean;
  quiet?: boolean;
  commitMessage?: string;
  files?: string[];
}

export async function runCheck(opts: CheckOptions): Promise<number> {
  const { config } = await loadConfigOrExit(opts.cwd);
  const git = new Git(opts.cwd);
  const stage: Stage = opts.stage ?? "check";

  if (!(await git.isRepo())) {
    if (opts.json) {
      log.raw(JSON.stringify({ error: "not a git repository" }));
    } else {
      log.error("Not a Git repository. Run `git init` first.");
    }
    return 1;
  }

  const ctx = await buildContext({
    stage,
    cwd: opts.cwd,
    config,
    git,
    commitMessage: opts.commitMessage,
    files: opts.files,
  });

  const engine = createEngine();
  const run = await engine.run(ctx);

  if (!opts.json && !opts.quiet) {
    log.raw(pc.dim(`Running ${run.results.length} ${stage} policies…\n`));
  }
  log.raw(report(run, { json: opts.json, quiet: opts.quiet }));

  return run.summary.ok ? 0 : 1;
}
