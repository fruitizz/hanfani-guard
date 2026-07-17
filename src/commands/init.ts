import { writeFile } from "node:fs/promises";
import path from "node:path";
import * as clack from "@clack/prompts";
import { CONFIG_TEMPLATE } from "../config/defaults.js";
import { findConfigFile } from "../config/loader.js";
import { Git } from "../git/git.js";
import { installHooks, type HookName } from "../git/hooks.js";
import { banner } from "../utils/banner.js";
import { pc } from "../utils/logger.js";
import { VERSION } from "../version.js";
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

  banner(VERSION);
  clack.intro(pc.inverse(pc.bold(" Initializing Hanfani Guard ")));

  if (existing && !opts.force) {
    clack.log.warn(`Config already exists: ${pc.cyan(path.relative(cwd, existing))}`);
    clack.log.message(pc.dim("Use --force to overwrite."));
  } else {
    await writeFile(configPath, CONFIG_TEMPLATE, "utf8");
    clack.log.success(`Created ${pc.cyan("hanfani.config.ts")}`);
  }

  const git = new Git(cwd);
  const isRepo = await git.isRepo();

  if (!isRepo) {
    clack.log.warn("Not a Git repository — skipping hook installation.");
    clack.log.message(
      pc.dim("Run `git init` first, then `hanfani init` again to add hooks."),
    );
    finish();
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
      clack.log.info("No hooks enabled in config — skipping.");
    } else {
      const s = clack.spinner();
      s.start("Installing Git hooks");
      const result = await installHooks(git, wanted, { force: opts.force });
      s.stop(`Installed ${result.installed.length} Git hook(s)`);
      for (const h of result.installed) {
        clack.log.success(`Installed ${pc.cyan(h)} hook`);
      }
      for (const skipped of result.skipped) {
        clack.log.warn(`Skipped ${skipped.hook} hook: ${skipped.reason}`);
      }
    }
  } else {
    clack.log.info("Hook installation skipped (--no-hooks).");
  }

  finish();
  return 0;
}

function finish(): void {
  clack.note(
    [
      `${pc.dim("•")} Edit ${pc.cyan("hanfani.config.ts")} to match your policies.`,
      `${pc.dim("•")} Run ${pc.cyan("hanfani check")} to validate your working tree.`,
      `${pc.dim("•")} Run ${pc.cyan("hanfani doctor")} to verify your setup.`,
    ].join("\n"),
    "Next steps",
  );
  clack.outro(pc.green("Hanfani Guard is ready."));
}
