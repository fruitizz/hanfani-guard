import { loadConfig } from "../config/loader.js";
import { Git } from "../git/git.js";
import { hookStatus, resolveHooksDir } from "../git/hooks.js";
import { builtinPolicies } from "../policies/index.js";
import { log, pc, symbols } from "../utils/logger.js";

export interface DoctorOptions {
  cwd: string;
  json?: boolean;
}

interface Check {
  name: string;
  status: "ok" | "warn" | "fail";
  detail?: string;
}

export async function runDoctor(opts: DoctorOptions): Promise<number> {
  const checks: Check[] = [];
  const git = new Git(opts.cwd);

  const nodeMajor = Number(process.versions.node.split(".")[0]);
  checks.push({
    name: "Node.js version",
    status: nodeMajor >= 18 ? "ok" : "fail",
    detail: `v${process.versions.node} (requires >= 18)`,
  });

  const isRepo = await git.isRepo();
  checks.push({
    name: "Git repository",
    status: isRepo ? "ok" : "fail",
    detail: isRepo ? (await git.root()) ?? undefined : "run `git init`",
  });

  // Config
  let enabledCount = 0;
  try {
    const loaded = await loadConfig(opts.cwd);
    if (loaded.usedDefaults) {
      checks.push({
        name: "Configuration",
        status: "warn",
        detail: "no hanfani.config.* found — using defaults (run `hanfani init`)",
      });
    } else {
      checks.push({
        name: "Configuration",
        status: "ok",
        detail: loaded.filepath ?? undefined,
      });
    }
    enabledCount = builtinPolicies.filter(
      (p) => !loaded.config.disable.includes(p.id) && p.enabled(loaded.config),
    ).length;
  } catch (err) {
    checks.push({
      name: "Configuration",
      status: "fail",
      detail: (err as Error).message.split("\n")[0],
    });
  }

  checks.push({
    name: "Policies enabled",
    status: enabledCount > 0 ? "ok" : "warn",
    detail: `${enabledCount}/${builtinPolicies.length} built-in policies active`,
  });

  // Hooks
  if (isRepo) {
    const dir = await resolveHooksDir(git);
    const statuses = await hookStatus(git);
    const managed = statuses.filter((s) => s.managed).map((s) => s.hook);
    const foreign = statuses.filter((s) => s.exists && !s.managed).map((s) => s.hook);
    checks.push({
      name: "Git hooks directory",
      status: dir ? "ok" : "fail",
      detail: dir ?? undefined,
    });
    checks.push({
      name: "Managed hooks",
      status: managed.length > 0 ? "ok" : "warn",
      detail:
        managed.length > 0
          ? managed.join(", ")
          : "none installed — run `hanfani init`",
    });
    if (foreign.length > 0) {
      checks.push({
        name: "Foreign hooks",
        status: "warn",
        detail: `${foreign.join(", ")} exist but are not managed by Hanfani`,
      });
    }
  }

  if (opts.json) {
    log.raw(JSON.stringify({ checks }, null, 2));
    return checks.some((c) => c.status === "fail") ? 1 : 0;
  }

  log.title("Hanfani Guard doctor");
  for (const c of checks) {
    const sym =
      c.status === "ok"
        ? symbols.pass
        : c.status === "warn"
          ? symbols.warn
          : symbols.fail;
    const detail = c.detail ? pc.dim(` — ${c.detail}`) : "";
    log.raw(`${sym} ${c.name}${detail}`);
  }

  const failed = checks.filter((c) => c.status === "fail").length;
  const warned = checks.filter((c) => c.status === "warn").length;
  log.raw("");
  if (failed === 0 && warned === 0) {
    log.success("Everything looks healthy.");
  } else {
    log.raw(
      [
        failed ? pc.red(`${failed} problem(s)`) : "",
        warned ? pc.yellow(`${warned} warning(s)`) : "",
      ]
        .filter(Boolean)
        .join(pc.dim(", ")),
    );
  }
  log.raw("");

  return failed === 0 ? 0 : 1;
}
