import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { CONFIG_TEMPLATE } from "../config/defaults.js";
import { findConfigFile } from "../config/loader.js";
import { Git } from "../git/git.js";
import { installHooks, type HookName } from "../git/hooks.js";
import { log, pc, symbols } from "../utils/logger.js";
import { loadConfigOrExit } from "./shared.js";

export interface InitOptions {
  cwd: string;
  hooks?: boolean;
  force?: boolean;
  json?: boolean;
}

export async function runInit(opts: InitOptions): Promise<number> {
  const cwd = opts.cwd;
  const configPath = path.join(cwd, "hanfani.config.ts");
  const existing = findConfigFile(cwd, cwd);

  log.title("Initializing Hanfani Guard");

  if (existing && !opts.force) {
    log.warn(`Config already exists: ${path.relative(cwd, existing)}`);
    log.dim("  Use --force to overwrite.");
  } else {
    await writeFile(configPath, CONFIG_TEMPLATE, "utf8");
    log.success(`Created ${pc.cyan("hanfani.config.ts")}`);
  }

  const git = new Git(cwd);
  const isRepo = await git.isRepo();

  if (!isRepo) {
    log.warn("Not a Git repository — skipping hook installation.");
    log.dim("  Run `git init` first, then `hanfani init` again to add hooks.");
    printNextSteps();
    return 0;
  }

  const installHooksRequested = opts.hooks ?? true;
  if (installHooksRequested) {
    const { config } = await loadConfigOrExit(cwd);
    const wanted: HookName[] = [];
    if (config.hooks.preCommit) wanted.push("pre-commit");
    if (config.hooks.commitMsg) wanted.push("commit-msg");
    if (config.hooks.prePush) wanted.push("pre-push");

    if (wanted.length === 0) {
      log.dim("  No hooks enabled in config — skipping.");
    } else {
      const result = await installHooks(git, wanted, { force: opts.force });
      for (const h of result.installed) {
        log.success(`Installed ${pc.cyan(h)} hook`);
      }
      for (const s of result.skipped) {
        log.warn(`Skipped ${s.hook} hook: ${s.reason}`);
      }
    }
  } else {
    log.dim("  Hook installation skipped (--no-hooks).");
  }

  printNextSteps();
  return 0;
}

function printNextSteps(): void {
  log.raw("");
  log.raw(pc.bold("Next steps:"));
  log.raw(`  ${symbols.bullet} Edit ${pc.cyan("hanfani.config.ts")} to match your policies.`);
  log.raw(`  ${symbols.bullet} Run ${pc.cyan("hanfani check")} to validate your working tree.`);
  log.raw(`  ${symbols.bullet} Run ${pc.cyan("hanfani doctor")} to verify your setup.`);
  log.raw("");
}
