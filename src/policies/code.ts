import type { Issue, Policy } from "../core/types.js";
import { fromIssues, pass, skip } from "../core/types.js";
import { isCodeFile, scanLines, toIssues, truncate } from "./helpers.js";

const TODO_RE = /(?:^|[^A-Za-z])(TODO|FIXME|XXX|HACK|BUG)\b/;

export const todoDetection: Policy = {
  id: "code/todos",
  title: "TODO / FIXME detection",
  description: "Flags TODO, FIXME, XXX, HACK, and BUG markers in changed files.",
  stages: ["pre-commit", "check", "review"],
  enabled: (c) => c.code.todos !== "off",
  async run(ctx) {
    const level = ctx.config.code.todos === "error" ? "error" : "warning";
    const matches = await scanLines(
      ctx,
      (f) => isCodeFile(f.path),
      (line) => TODO_RE.test(line) && !line.includes("hanfani-allow"),
    );
    if (matches.length === 0) return pass(this);
    return fromIssues(
      this,
      toIssues(
        matches,
        level,
        (m) => `Marker found: "${truncate(m.text, 60)}"`,
        "Resolve it or add `hanfani-allow` on the line to acknowledge.",
      ),
    );
  },
};

const DEBUG_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\bconsole\.(log|debug|trace)\s*\(/, label: "console.log" },
  { re: /\bdebugger\b/, label: "debugger" },
  { re: /\bprint\s*\(/, label: "print()" }, // python
  { re: /\bfmt\.Print(ln|f)?\s*\(/, label: "fmt.Print" }, // go
  { re: /\bSystem\.out\.print/, label: "System.out.print" }, // java
  { re: /\bvar_dump\s*\(|\bdd\s*\(/, label: "var_dump/dd" }, // php
];

export const debugStatements: Policy = {
  id: "code/debug-statements",
  title: "Debug statement detection",
  description: "Flags leftover debug statements such as console.log or debugger.",
  stages: ["pre-commit", "check", "review"],
  enabled: (c) => c.code.debugStatements !== "off",
  async run(ctx) {
    const level = ctx.config.code.debugStatements === "warn" ? "warning" : "error";
    const extra = ctx.config.code.debugPatterns.map((p) => ({
      re: new RegExp(p),
      label: "custom",
    }));
    const patterns = [...DEBUG_PATTERNS, ...extra];

    const issues: Issue[] = [];
    for (const file of ctx.files) {
      if (!isCodeFile(file.path)) continue;
      const content = await file.read();
      if (content === null || content.includes("\u0000")) continue;
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (line.includes("hanfani-allow")) continue;
        const hit = patterns.find((p) => p.re.test(line));
        if (hit) {
          issues.push({
            level,
            message: `Debug statement (${hit.label}): "${truncate(line.trim(), 60)}"`,
            file: file.path,
            line: i + 1,
            hint: "Remove it before committing, or add `hanfani-allow` to keep it.",
          });
        }
      }
    }
    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};

const LINE_COMMENT_RE = /^\s*(\/\/|#|--)\s?(.*)$/;
const NARRATING_RE =
  /^(import|export|define|declare|initialize|create|return|set|get|increment|decrement|loop|call|call the|handle|do|assign|instantiate)\b/i;

export const commentStyle: Policy = {
  id: "comments/style",
  title: "Comment style",
  description:
    "Discourages redundant, narrating comments and excessive comment density.",
  stages: ["pre-commit", "check", "review"],
  enabled: (c) => c.comments.style !== "off",
  async run(ctx) {
    if (ctx.config.comments.style === "off") return skip(this);
    const level = ctx.config.comments.style === "strict" ? "error" : "warning";
    const issues: Issue[] = [];

    for (const file of ctx.files) {
      if (!isCodeFile(file.path)) continue;
      const content = await file.read();
      if (content === null || content.includes("\u0000")) continue;
      const lines = content.split(/\r?\n/);
      let commentLines = 0;
      let codeLines = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const m = LINE_COMMENT_RE.exec(line);
        if (m) {
          commentLines++;
          const text = (m[2] ?? "").trim();
          if (text && NARRATING_RE.test(text) && !line.includes("hanfani-allow")) {
            issues.push({
              level,
              message: `Narrating comment: "${truncate(text, 60)}"`,
              file: file.path,
              line: i + 1,
              hint: "Prefer comments that explain intent, not what the code literally does.",
            });
          }
        } else if (line.trim() !== "") {
          codeLines++;
        }
      }

      const total = commentLines + codeLines;
      if (total >= 20) {
        const density = commentLines / total;
        if (density > ctx.config.comments.maxDensity) {
          issues.push({
            level: "warning",
            message: `High comment density (${Math.round(density * 100)}%).`,
            file: file.path,
            hint: `Keep it under ${Math.round(ctx.config.comments.maxDensity * 100)}%.`,
          });
        }
      }
    }

    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};
