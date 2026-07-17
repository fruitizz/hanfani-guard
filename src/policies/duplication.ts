import { createHash } from "node:crypto";
import type { Issue, Policy } from "../core/types.js";
import { fromIssues, pass } from "../core/types.js";
import { isCodeFile } from "./helpers.js";

/**
 * Copy-paste / component duplication detection.
 *
 * The scanner normalises source lines (whitespace collapsed, trivial
 * punctuation-only lines dropped) and slides a window of `minLines` significant
 * lines across every changed code file. Windows are hashed; the first time a
 * hash is seen it is recorded as the "origin", and any later occurrence — in the
 * same file or a different one — is reported as a duplicated block that points
 * back at the origin. This catches whole functions or components that have been
 * copy-pasted rather than extracted into a shared unit.
 *
 * The heuristic favours precision: it ignores imports, blank lines, and lines
 * made up only of brackets/keywords, so ordinary boilerplate does not trip it.
 */

/** A source line that survived normalisation, with its original 1-based number. */
interface SigLine {
  no: number;
  norm: string;
}

/** Lines that carry no structural meaning on their own — never anchor a block. */
const TRIVIAL_RE = /^[\s{}()\[\];,.]*$/;
const IMPORT_RE = /^\s*(import|export|from|using|#include|require\()/;
const COMMENT_RE = /^\s*(\/\/|#|\*|\/\*|--)/;

/** Collapse whitespace and strip line-trailing noise for stable comparison. */
function normalize(line: string): string {
  return line.replace(/\s+/g, " ").trim();
}

/** Significant lines of a file: skip blanks, comments, imports, trivial punctuation. */
function significantLines(content: string): SigLine[] {
  const out: SigLine[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!;
    if (raw.includes("hanfani-allow")) continue;
    if (TRIVIAL_RE.test(raw)) continue;
    if (COMMENT_RE.test(raw)) continue;
    if (IMPORT_RE.test(raw)) continue;
    const norm = normalize(raw);
    if (norm.length < 3) continue;
    out.push({ no: i + 1, norm });
  }
  return out;
}

function hashWindow(window: SigLine[]): string {
  const h = createHash("sha1");
  h.update(window.map((l) => l.norm).join("\n"));
  return h.digest("hex");
}

interface Origin {
  file: string;
  startLine: number;
  endLine: number;
}

export const codeDuplication: Policy = {
  id: "code/duplication",
  title: "Code / component duplication",
  description:
    "Flags copy-pasted blocks of code or components duplicated within or across changed files.",
  stages: ["pre-commit", "check", "review"],
  enabled: (c) => c.code.duplication !== "off",
  async run(ctx) {
    const level = ctx.config.code.duplication === "error" ? "error" : "warning";
    const minLines = Math.max(3, ctx.config.code.duplicationMinLines);

    // Read every changed code file once.
    const files: { path: string; sig: SigLine[] }[] = [];
    for (const file of ctx.files) {
      if (!isCodeFile(file.path)) continue;
      const content = await file.read();
      if (content === null || content.includes("\u0000")) continue;
      const sig = significantLines(content);
      if (sig.length >= minLines) files.push({ path: file.path, sig });
    }

    const seen = new Map<string, Origin>();
    const issues: Issue[] = [];
    // Track the last reported end-position per file to collapse overlapping
    // windows of one long duplicated region into a single finding.
    const reportedUntil = new Map<string, number>();

    for (const { path, sig } of files) {
      for (let i = 0; i + minLines <= sig.length; i++) {
        const window = sig.slice(i, i + minLines);
        const startLine = window[0]!.no;
        const endLine = window[window.length - 1]!.no;
        const key = hashWindow(window);
        const origin = seen.get(key);

        if (!origin) {
          seen.set(key, { file: path, startLine, endLine });
          continue;
        }

        // Skip if this window overlaps a block we already reported in this file.
        if (startLine <= (reportedUntil.get(path) ?? -1)) continue;

        const sameFile = origin.file === path;
        const where = sameFile
          ? `earlier in this file (line ${origin.startLine})`
          : `${origin.file}:${origin.startLine}`;
        issues.push({
          level,
          message: `Duplicated block of ${minLines}+ lines — matches ${where}.`,
          file: path,
          line: startLine,
          hint: "Extract the shared logic into a reusable function, component, or module.",
        });
        reportedUntil.set(path, endLine);
      }
    }

    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};
