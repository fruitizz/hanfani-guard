import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import path from "node:path";

const execFileAsync = promisify(execFile);

export interface GitExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

/** Thin, promise-based wrapper around the `git` binary. */
export class Git {
  constructor(public readonly cwd: string = process.cwd()) {}

  async run(args: string[]): Promise<GitExecResult> {
    try {
      const { stdout, stderr } = await execFileAsync("git", args, {
        cwd: this.cwd,
        maxBuffer: 64 * 1024 * 1024,
      });
      return { stdout, stderr, code: 0 };
    } catch (err) {
      const e = err as { stdout?: string; stderr?: string; code?: number };
      return {
        stdout: e.stdout ?? "",
        stderr: e.stderr ?? (err as Error).message,
        code: typeof e.code === "number" ? e.code : 1,
      };
    }
  }

  async isRepo(): Promise<boolean> {
    const res = await this.run(["rev-parse", "--is-inside-work-tree"]);
    return res.code === 0 && res.stdout.trim() === "true";
  }

  async root(): Promise<string | null> {
    const res = await this.run(["rev-parse", "--show-toplevel"]);
    return res.code === 0 ? res.stdout.trim() : null;
  }

  async currentBranch(): Promise<string | null> {
    const res = await this.run(["rev-parse", "--abbrev-ref", "HEAD"]);
    return res.code === 0 ? res.stdout.trim() : null;
  }

  async hasCommits(): Promise<boolean> {
    const res = await this.run(["rev-parse", "--verify", "HEAD"]);
    return res.code === 0;
  }

  /** Files staged for the next commit (added/copied/modified/renamed). */
  async stagedFiles(): Promise<string[]> {
    const res = await this.run([
      "diff",
      "--cached",
      "--name-only",
      "--diff-filter=ACMR",
    ]);
    return splitLines(res.stdout);
  }

  /** Files changed in the working tree relative to HEAD (or all tracked). */
  async changedFiles(): Promise<string[]> {
    const staged = await this.stagedFiles();
    const res = await this.run([
      "diff",
      "--name-only",
      "--diff-filter=ACMR",
    ]);
    const unstaged = splitLines(res.stdout);
    return unique([...staged, ...unstaged]);
  }

  /** Files that differ between `base` and the current HEAD (for pre-push). */
  async filesChangedSince(base: string): Promise<string[]> {
    const res = await this.run([
      "diff",
      "--name-only",
      "--diff-filter=ACMR",
      `${base}...HEAD`,
    ]);
    return splitLines(res.stdout);
  }

  /** Read a staged blob's contents (the version that will be committed). */
  async readStaged(file: string): Promise<string | null> {
    const res = await this.run(["show", `:${file}`]);
    return res.code === 0 ? res.stdout : null;
  }

  /** Read a file from the working tree. */
  async readWorking(file: string): Promise<string | null> {
    try {
      return await readFile(path.join(this.cwd, file), "utf8");
    } catch {
      return null;
    }
  }

  async commit(message: string, extraArgs: string[] = []): Promise<GitExecResult> {
    return this.run(["commit", "-m", message, ...extraArgs]);
  }

  /** All tracked files in the repository. */
  async lsFiles(): Promise<string[]> {
    const res = await this.run(["ls-files"]);
    return splitLines(res.stdout);
  }

  /** Read a single git config value, or null if unset. */
  async configGet(key: string): Promise<string | null> {
    const res = await this.run(["config", "--get", key]);
    return res.code === 0 && res.stdout.trim() ? res.stdout.trim() : null;
  }
}

function splitLines(s: string): string[] {
  return s
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}
