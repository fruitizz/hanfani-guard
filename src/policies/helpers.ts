import type { FileEntry, Issue, PolicyContext } from "../core/types.js";

/** File extensions we treat as source code for line-based scanning. */
export const CODE_EXTENSIONS = new Set([
  "js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts",
  "py", "rb", "go", "rs", "java", "kt", "kts", "cs", "php",
  "c", "h", "cpp", "cc", "hpp", "swift", "scala", "sh", "bash",
  "vue", "svelte",
]);

/** Extensions that are plausibly text (for secret scanning etc.). */
export const TEXT_EXTENSIONS = new Set([
  ...CODE_EXTENSIONS,
  "json", "yaml", "yml", "toml", "ini", "env", "cfg", "conf",
  "md", "mdx", "txt", "xml", "html", "css", "scss",
  "properties", "gradle", "tf",
]);

export function extname(file: string): string {
  const base = file.split("/").pop() ?? file;
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
}

export function isCodeFile(file: string): boolean {
  return CODE_EXTENSIONS.has(extname(file));
}

export function isTextFile(file: string): boolean {
  const ext = extname(file);
  return ext === "" || TEXT_EXTENSIONS.has(ext);
}

export interface ScanMatch {
  file: string;
  line: number;
  text: string;
}

/**
 * Scan the context's files line-by-line, invoking `test` on each line and
 * collecting matches. Comment/string awareness is intentionally shallow — the
 * goal is deterministic, fast, low-false-positive heuristics, not parsing.
 */
export async function scanLines(
  ctx: PolicyContext,
  filter: (file: FileEntry) => boolean,
  test: (line: string, file: string, lineNo: number) => boolean,
): Promise<ScanMatch[]> {
  const matches: ScanMatch[] = [];
  for (const file of ctx.files) {
    if (!filter(file)) continue;
    const content = await file.read();
    if (content === null) continue;
    if (content.includes("\u0000")) continue; // binary
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (test(line, file.path, i + 1)) {
        matches.push({ file: file.path, line: i + 1, text: line.trim() });
      }
    }
  }
  return matches;
}

export function truncate(s: string, n = 80): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export function toIssues(
  matches: ScanMatch[],
  level: Issue["level"],
  message: (m: ScanMatch) => string,
  hint?: string,
): Issue[] {
  return matches.map((m) => ({
    level,
    message: message(m),
    file: m.file,
    line: m.line,
    hint,
  }));
}
