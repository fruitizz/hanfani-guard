import { Git } from "../git/git.js";
import { uninstallHooks } from "../git/hooks.js";
import { log, pc } from "../utils/logger.js";

export interface UninstallOptions {
  cwd: string;
}

export async function runUninstall(opts: UninstallOptions): Promise<number> {
  const git = new Git(opts.cwd);
  if (!(await git.isRepo())) {
    log.error("Not a Git repository.");
    return 1;
  }
  const removed = await uninstallHooks(git);
  if (removed.length === 0) {
    log.info("No Hanfani-managed hooks were installed.");
  } else {
    for (const h of removed) log.success(`Removed ${pc.cyan(h)} hook`);
  }
  log.dim("  Your hanfani.config.ts was left untouched.");
  return 0;
}
