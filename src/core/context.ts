import { readFile } from "node:fs/promises";
import path from "node:path";
import type { HanfaniConfig } from "../config/schema.js";
import { Git } from "../git/git.js";
import type { FileEntry, PolicyContext, Stage } from "./types.js";

export function isIgnored(file: string, config: HanfaniConfig): boolean {
  const normalized = file.replace(/\\/g, "/");
  return config.ignore.some((pattern) => normalized.includes(pattern));
}

interface BuildContextOptions {
  stage: Stage;
  cwd: string;
  config: HanfaniConfig;
  git?: Git;
  commitMessage?: string;
  /** Override the file list (used by pre-push where files come from a range). */
  files?: string[];
  allowFix?: boolean;
}

export async function buildContext(
  opts: BuildContextOptions,
): Promise<PolicyContext> {
  const git = opts.git ?? new Git(opts.cwd);
  const hasCommits = (await git.isRepo()) ? await git.hasCommits() : false;

  let rawFiles: string[];
  if (opts.files) {
    rawFiles = opts.files;
  } else if (opts.stage === "pre-commit" || opts.stage === "commit-msg") {
    rawFiles = await git.stagedFiles();
  } else {
    rawFiles = await git.changedFiles();
  }

  const useStaged = opts.stage === "pre-commit" || opts.stage === "commit-msg";

  const files: FileEntry[] = rawFiles
    .filter((f) => !isIgnored(f, opts.config))
    .map((f) => ({
      path: f,
      read: async () => {
        if (useStaged) {
          const staged = await git.readStaged(f);
          if (staged !== null) return staged;
        }
        try {
          return await readFile(path.join(opts.cwd, f), "utf8");
        } catch {
          return null;
        }
      },
    }));

  return {
    stage: opts.stage,
    cwd: opts.cwd,
    config: opts.config,
    git,
    hasCommits,
    files,
    commitMessage: opts.commitMessage,
    allowFix: opts.allowFix ?? false,
  };
}
