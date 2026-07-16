import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Git } from "./git.js";

export const SUPPORTED_HOOKS = ["pre-commit", "commit-msg", "pre-push"] as const;
export type HookName = (typeof SUPPORTED_HOOKS)[number];

/** Marker line used to detect (and safely manage) hooks we created. */
const MARKER = "# >>> hanfani-guard managed hook >>>";
const END_MARKER = "# <<< hanfani-guard managed hook <<<";

function scriptFor(hook: HookName): string {
  return `#!/bin/sh
${MARKER}
# This hook is managed by Hanfani Guard. Re-run \`hanfani init\` to update it,
# or \`hanfani doctor\` to inspect it. Remove it with \`hanfani uninstall\`.
if command -v hanfani >/dev/null 2>&1; then
  hanfani hook ${hook} "$@"
elif [ -x "./node_modules/.bin/hanfani" ]; then
  "./node_modules/.bin/hanfani" hook ${hook} "$@"
else
  npx --no-install hanfani hook ${hook} "$@"
fi
${END_MARKER}
`;
}

export async function resolveHooksDir(git: Git): Promise<string | null> {
  const res = await git.run(["rev-parse", "--git-path", "hooks"]);
  if (res.code !== 0) return null;
  const p = res.stdout.trim();
  return path.isAbsolute(p) ? p : path.join(git.cwd, p);
}

export interface HookStatus {
  hook: HookName;
  exists: boolean;
  managed: boolean;
}

export async function hookStatus(git: Git): Promise<HookStatus[]> {
  const dir = await resolveHooksDir(git);
  const out: HookStatus[] = [];
  for (const hook of SUPPORTED_HOOKS) {
    if (!dir) {
      out.push({ hook, exists: false, managed: false });
      continue;
    }
    const file = path.join(dir, hook);
    if (!existsSync(file)) {
      out.push({ hook, exists: false, managed: false });
      continue;
    }
    const content = await readFile(file, "utf8").catch(() => "");
    out.push({ hook, exists: true, managed: content.includes(MARKER) });
  }
  return out;
}

export interface InstallResult {
  installed: HookName[];
  skipped: { hook: HookName; reason: string }[];
}

export async function installHooks(
  git: Git,
  hooks: HookName[],
  { force = false }: { force?: boolean } = {},
): Promise<InstallResult> {
  const dir = await resolveHooksDir(git);
  if (!dir) throw new Error("Could not resolve the Git hooks directory.");
  await mkdir(dir, { recursive: true });

  const result: InstallResult = { installed: [], skipped: [] };
  for (const hook of hooks) {
    const file = path.join(dir, hook);
    if (existsSync(file) && !force) {
      const content = await readFile(file, "utf8").catch(() => "");
      if (!content.includes(MARKER)) {
        result.skipped.push({
          hook,
          reason: "an existing non-Hanfani hook is present (use --force)",
        });
        continue;
      }
    }
    await writeFile(file, scriptFor(hook), "utf8");
    await chmod(file, 0o755);
    result.installed.push(hook);
  }
  return result;
}

export async function uninstallHooks(git: Git): Promise<HookName[]> {
  const dir = await resolveHooksDir(git);
  if (!dir) return [];
  const removed: HookName[] = [];
  for (const hook of SUPPORTED_HOOKS) {
    const file = path.join(dir, hook);
    if (!existsSync(file)) continue;
    const content = await readFile(file, "utf8").catch(() => "");
    if (content.includes(MARKER)) {
      await rm(file);
      removed.push(hook);
    }
  }
  return removed;
}
