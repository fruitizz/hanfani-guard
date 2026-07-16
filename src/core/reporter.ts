import { pc, symbols } from "../utils/logger.js";
import type { EngineRun } from "./engine.js";
import type { Issue, PolicyResult } from "./types.js";

function statusSymbol(result: PolicyResult): string {
  switch (result.status) {
    case "pass":
      return symbols.pass;
    case "fail":
      return symbols.fail;
    case "warn":
      return symbols.warn;
    default:
      return symbols.skip;
  }
}

function issueLine(issue: Issue): string {
  const loc = issue.file
    ? pc.cyan(issue.file) + (issue.line ? pc.dim(`:${issue.line}`) : "")
    : "";
  const badge =
    issue.level === "error"
      ? pc.red("error")
      : issue.level === "warning"
        ? pc.yellow("warn")
        : pc.blue("info");
  const parts = [`    ${symbols.arrow} ${badge}`, issue.message];
  if (loc) parts.push(pc.dim("(") + loc + pc.dim(")"));
  let line = parts.join(" ");
  if (issue.hint) line += `\n      ${pc.dim("hint:")} ${pc.dim(issue.hint)}`;
  return line;
}

export interface ReportOptions {
  /** Hide policies that passed. */
  quiet?: boolean;
  /** Emit machine-readable JSON instead of a human report. */
  json?: boolean;
}

export function report(run: EngineRun, opts: ReportOptions = {}): string {
  if (opts.json) {
    return JSON.stringify(
      { stage: run.stage, summary: run.summary, results: run.results },
      null,
      2,
    );
  }

  const lines: string[] = [];
  for (const result of run.results) {
    if (opts.quiet && result.status === "pass") continue;
    const note = result.note ? pc.dim(` — ${result.note}`) : "";
    lines.push(`${statusSymbol(result)} ${pc.bold(result.title)}${note}`);
    for (const issue of result.issues) lines.push(issueLine(issue));
  }

  const s = run.summary;
  const parts = [
    s.passed ? pc.green(`${s.passed} passed`) : "",
    s.failed ? pc.red(`${s.failed} failed`) : "",
    s.warned ? pc.yellow(`${s.warned} warned`) : "",
    s.skipped ? pc.dim(`${s.skipped} skipped`) : "",
  ].filter(Boolean);

  lines.push("");
  lines.push(pc.dim("─".repeat(40)));
  lines.push(parts.join(pc.dim(" · ")) || pc.dim("no policies ran"));
  if (s.errors || s.warnings) {
    const detail = [
      s.errors ? pc.red(`${s.errors} error(s)`) : "",
      s.warnings ? pc.yellow(`${s.warnings} warning(s)`) : "",
    ]
      .filter(Boolean)
      .join(pc.dim(", "));
    lines.push(detail);
  }

  return lines.join("\n");
}
