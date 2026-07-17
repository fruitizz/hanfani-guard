#!/usr/bin/env node
import { Command } from "commander";
import { runInit } from "./commands/init.js";
import { runCheck } from "./commands/check.js";
import { runCommit } from "./commands/commit.js";
import { runReview } from "./commands/review.js";
import { runDoctor } from "./commands/doctor.js";
import { runHook } from "./commands/hook.js";
import { runUninstall } from "./commands/uninstall.js";
import { builtinPolicies } from "./policies/index.js";
import { banner } from "./utils/banner.js";
import { log, pc } from "./utils/logger.js";
import { VERSION } from "./version.js";

function exit(code: number | Promise<number>): void {
  Promise.resolve(code).then(
    (c) => process.exit(c),
    (err) => {
      log.error((err as Error).message);
      process.exit(1);
    },
  );
}

const program = new Command();

program
  .name("hanfani")
  .description(
    "Deterministic AI governance CLI. Configure your coding, Git, and project\n" +
      "policies once — Hanfani Guard enforces them automatically on every commit.",
  )
  .version(VERSION, "-v, --version")
  .option("-C, --cwd <dir>", "run as if in this directory", process.cwd());

function cwdOf(cmd: Command): string {
  return cmd.optsWithGlobals().cwd ?? process.cwd();
}

program
  .command("init")
  .description("create hanfani.config.ts and install Git hooks")
  .option("--no-hooks", "skip installing Git hooks")
  .option("-f, --force", "overwrite existing config / hooks")
  .action(function (this: Command, opts) {
    exit(runInit({ cwd: cwdOf(this), hooks: opts.hooks, force: opts.force }));
  });

program
  .command("check")
  .description("run all configured policies against your changes")
  .option("--json", "output machine-readable JSON")
  .option("-q, --quiet", "only show policies that did not pass")
  .option(
    "--stage <stage>",
    "stage to run: check | pre-commit | pre-push | review",
    "check",
  )
  .action(function (this: Command, opts) {
    exit(
      runCheck({
        cwd: cwdOf(this),
        json: opts.json,
        quiet: opts.quiet,
        stage: opts.stage,
      }),
    );
  });

program
  .command("commit")
  .description("validate policies, sanitize the message, then commit")
  .option("-m, --message <msg>", "commit message (otherwise generated)")
  .option("--dry-run", "validate and print the message without committing")
  .option("--json", "output machine-readable JSON")
  .action(function (this: Command, opts) {
    exit(
      runCommit({
        cwd: cwdOf(this),
        message: opts.message,
        dryRun: opts.dryRun,
        json: opts.json,
      }),
    );
  });

program
  .command("review")
  .description("audit the whole repository and report recommendations")
  .option("--json", "output machine-readable JSON")
  .action(function (this: Command, opts) {
    exit(runReview({ cwd: cwdOf(this), json: opts.json }));
  });

program
  .command("doctor")
  .description("verify installation, hooks, and configuration")
  .option("--json", "output machine-readable JSON")
  .action(function (this: Command, opts) {
    exit(runDoctor({ cwd: cwdOf(this), json: opts.json }));
  });

program
  .command("uninstall")
  .description("remove Hanfani-managed Git hooks")
  .action(function (this: Command) {
    exit(runUninstall({ cwd: cwdOf(this) }));
  });

program
  .command("policies")
  .description("list all built-in policies")
  .action(() => {
    log.title("Built-in policies");
    for (const p of builtinPolicies) {
      log.raw(`${pc.bold(p.id)} ${pc.dim(`[${p.stages.join(", ")}]`)}`);
      log.raw(`  ${pc.dim(p.description)}`);
    }
    log.raw("");
    exit(0);
  });

// Internal command invoked by the installed Git hook scripts.
program
  .command("hook <name> [args...]")
  .description("(internal) run policies for a Git hook")
  .allowUnknownOption(true)
  .action(function (this: Command, name: string, args: string[]) {
    exit(runHook({ cwd: cwdOf(this), hook: name, args: args ?? [] }));
  });

// Show the banner + help when invoked with no command.
if (process.argv.length <= 2) {
  banner(VERSION);
  program.outputHelp();
  process.exit(0);
}

program.parseAsync(process.argv).catch((err) => {
  log.error((err as Error).message);
  process.exit(1);
});
