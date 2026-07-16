import type { HanfaniConfig } from "../config/schema.js";

const CONVENTIONAL_RE =
  /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?: (?<subject>.+)$/;

export interface ParsedCommit {
  /** All lines with comment lines (starting with #) removed. */
  lines: string[];
  subject: string;
  body: string[];
  trailers: string[];
  conventional: {
    matched: boolean;
    type?: string;
    scope?: string;
    breaking: boolean;
    subject?: string;
  };
}

const TRAILER_RE = /^[A-Za-z][A-Za-z-]*:\s?.+$/;

export function parseCommitMessage(message: string): ParsedCommit {
  const allLines = message.split(/\r?\n/);
  // Drop scissors section and comment lines that git itself would strip.
  const lines: string[] = [];
  for (const line of allLines) {
    if (line.startsWith("# ------------------------ >8")) break;
    if (line.startsWith("#")) continue;
    lines.push(line);
  }
  // Trim trailing blank lines.
  while (lines.length && lines[lines.length - 1]!.trim() === "") lines.pop();

  const subject = lines[0] ?? "";
  const rest = lines.slice(1);

  // A trailing block of trailer-formatted lines is treated as trailers.
  const trailers: string[] = [];
  const bodyLines = [...rest];
  while (bodyLines.length) {
    const last = bodyLines[bodyLines.length - 1]!;
    if (last.trim() === "") {
      bodyLines.pop();
      continue;
    }
    if (TRAILER_RE.test(last.trim())) {
      trailers.unshift(bodyLines.pop()!.trim());
    } else {
      break;
    }
  }
  while (bodyLines.length && bodyLines[0]!.trim() === "") bodyLines.shift();
  while (bodyLines.length && bodyLines[bodyLines.length - 1]!.trim() === "")
    bodyLines.pop();

  const m = CONVENTIONAL_RE.exec(subject.trim());
  const conventional = m?.groups
    ? {
        matched: true,
        type: m.groups.type,
        scope: m.groups.scope,
        breaking: m.groups.bang === "!",
        subject: m.groups.subject,
      }
    : { matched: false, breaking: false };

  return { lines, subject, body: bodyLines, trailers, conventional };
}

const SIGNATURE_PATTERNS = [
  /generated with/i,
  /co-?authored-?by/i,
  /🤖/,
  /\bclaude\b.*\bcode\b/i,
  /\bcursor\b.*\bagent\b/i,
];

export interface SanitizeResult {
  message: string;
  removed: string[];
}

/**
 * Rewrite a commit message according to the configured commit policies:
 * optionally stripping the body, `Co-authored-by:` trailers, tool signatures,
 * and any user-defined forbidden trailers. Deterministic and idempotent.
 */
export function sanitizeCommitMessage(
  message: string,
  config: HanfaniConfig,
): SanitizeResult {
  const parsed = parseCommitMessage(message);
  const removed: string[] = [];

  const forbidden = config.commits.forbiddenTrailers.map(
    (p) => new RegExp(p, "i"),
  );

  const keptTrailers = parsed.trailers.filter((t) => {
    if (!config.commits.coAuthors && /^co-?authored-?by:/i.test(t)) {
      removed.push(t);
      return false;
    }
    if (
      config.commits.blockSignatures &&
      SIGNATURE_PATTERNS.some((re) => re.test(t))
    ) {
      removed.push(t);
      return false;
    }
    if (forbidden.some((re) => re.test(t))) {
      removed.push(t);
      return false;
    }
    return true;
  });

  let body = config.commits.body ? parsed.body : [];
  if (!config.commits.body && parsed.body.length) {
    removed.push(...parsed.body.filter((l) => l.trim()));
  }

  // Strip signature lines that leaked into the body even when bodies allowed.
  if (config.commits.blockSignatures) {
    body = body.filter((line) => {
      if (line.trim() && SIGNATURE_PATTERNS.some((re) => re.test(line))) {
        removed.push(line);
        return false;
      }
      return true;
    });
  }

  const out: string[] = [parsed.subject];
  if (body.length) {
    out.push("");
    out.push(...body);
  }
  if (keptTrailers.length) {
    out.push("");
    out.push(...keptTrailers);
  }

  return { message: out.join("\n").trimEnd() + "\n", removed };
}
