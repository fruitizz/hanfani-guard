import { readFile, writeFile } from "node:fs/promises";
import { buildContext } from "../core/context.js";
import { report } from "../core/reporter.js";
import { sanitizeCommitMessage } from "../core/commit-message.js";
import type { Stage } from "../core/types.js";
import { Git } from "../git/git.js";
import { log, pc } from "../utils/logger.js";
import { createEngine, loadConfigOrExit } from "./shared.js";

export interface HookOptions {
  cwd: string;
  hook: string;
  args: string[];
}

const HOOK_TO_STAGE: Record<string, Stage> = {
  "pre-commit": "pre-commit",
  "commit-msg": "commit-msg",
  "pre-push": "pre-push",
};

/** Read the ref range from a pre-push hook's stdin to scope the file list. */
async function prePushFiles(git: Git): Promise<string[] | undefined> {
  const input = await readStdin();
  if (!input) return undefined;
  const files = new Set<string>();
  for (const line of input.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    const [, localSha, , remoteSha] = parts;
    if (!localSha || localSha === "0".repeat(40)) continue;
    const base =
      !remoteSha || remoteSha === "0".repeat(40) ? `${localSha}~1` : remoteSha;
    const changed = await git.filesChangedSince(base).catch(() => []);
    for (const f of changed) files.add(f);
  }
  return files.size > 0 ? [...files] : undefined;
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve("");
    let data = "";
    const timer = setTimeout(() => resolve(data), 200);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => {
      clearTimeout(timer);
      resolve(data);
    });
    process.stdin.on("error", () => resolve(data));
  });
}

export async function runHook(opts: HookOptions): Promise<number> {
  const stage = HOOK_TO_STAGE[opts.hook];
  if (!stage) {
    log.error(`Unknown hook: ${opts.hook}`);
    return 1;
  }

  const { config } = await loadConfigOrExit(opts.cwd);
  const git = new Git(opts.cwd);

  let commitMessage: string | undefined;
  let files: string[] | undefined;

  if (stage === "commit-msg") {
    const msgFile = opts.args[0];
    if (!msgFile) {
      log.error("commit-msg hook did not receive a message file path.");
      return 1;
    }
    const original = await readFile(msgFile, "utf8");
    // Auto-fix: deterministically strip disallowed body/co-authors/signatures
    // before validation, and write the cleaned message back.
    const { message, removed } = sanitizeCommitMessage(original, config);
    if (removed.length > 0) {
      await writeFile(msgFile, message, "utf8");
      log.raw(pc.dim(`hanfani: cleaned commit message (removed ${removed.length} line(s))`));
    }
    commitMessage = message;
  }

  if (stage === "pre-push") {
    files = await prePushFiles(git);
  }

  const ctx = await buildContext({
    stage,
    cwd: opts.cwd,
    config,
    git,
    commitMessage,
    files,
  });

  const engine = createEngine();
  const run = await engine.run(ctx);

  if (!run.summary.ok || run.summary.warnings > 0) {
    log.raw(report(run, { quiet: true }));
  }

  if (!run.summary.ok) {
    log.raw("");
    log.error(`Hanfani Guard blocked this ${opts.hook}. Fix the errors above.`);
    log.dim("  Bypass (not recommended): git commit --no-verify");
    return 1;
  }
  return 0;
}
