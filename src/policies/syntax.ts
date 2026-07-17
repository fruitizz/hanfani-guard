import ts from "typescript";
import type { Issue, Policy } from "../core/types.js";
import { fromIssues, pass } from "../core/types.js";
import { extname, truncate } from "./helpers.js";

/**
 * Syntax / parse validation.
 *
 * Regex- and line-based policies happily scan code that does not even parse, so
 * a developer who skips running or building their code can commit a file that
 * later blows up with "Parsing ecmascript source code failed". This policy
 * feeds every changed JS/TS/JSX file through the TypeScript parser (syntax only,
 * no type-checking) and reports the exact parse errors, so unparseable code is
 * caught before it lands.
 */

/** Extensions the TypeScript parser understands. Others (py, go, …) are ignored. */
const SCRIPT_KINDS: Record<string, ts.ScriptKind> = {
  ts: ts.ScriptKind.TS,
  mts: ts.ScriptKind.TS,
  cts: ts.ScriptKind.TS,
  tsx: ts.ScriptKind.TSX,
  // Parse plain JS permissively as JSX so embedded JSX is not a false positive.
  js: ts.ScriptKind.JSX,
  jsx: ts.ScriptKind.JSX,
  mjs: ts.ScriptKind.JSX,
  cjs: ts.ScriptKind.JSX,
};

interface ParseDiagnostic {
  start?: number;
  messageText: string | ts.DiagnosticMessageChain;
  category: ts.DiagnosticCategory;
}

export const syntaxCheck: Policy = {
  id: "code/syntax",
  title: "Syntax / parse validation",
  description:
    "Rejects changed JS/TS/JSX files that fail to parse (syntax / parse errors).",
  stages: ["pre-commit", "check", "review", "pre-push"],
  enabled: (c) => c.code.syntax !== "off",
  async run(ctx) {
    const level = ctx.config.code.syntax === "warn" ? "warning" : "error";
    const issues: Issue[] = [];

    for (const file of ctx.files) {
      const kind = SCRIPT_KINDS[extname(file.path)];
      if (kind === undefined) continue;
      const content = await file.read();
      if (content === null || content.includes("\u0000")) continue;

      const source = ts.createSourceFile(
        file.path,
        content,
        ts.ScriptTarget.Latest,
        /* setParentNodes */ false,
        kind,
      );

      // `parseDiagnostics` holds purely syntactic errors; it is not on the
      // public typings but is stable across TypeScript versions.
      const diagnostics =
        (source as unknown as { parseDiagnostics?: ParseDiagnostic[] })
          .parseDiagnostics ?? [];

      for (const d of diagnostics) {
        if (d.category !== ts.DiagnosticCategory.Error) continue;
        const message = ts.flattenDiagnosticMessageText(d.messageText, " ");
        const line =
          d.start !== undefined
            ? source.getLineAndCharacterOfPosition(d.start).line + 1
            : undefined;
        issues.push({
          level,
          message: `Parse error: ${truncate(message, 80)}`,
          file: file.path,
          line,
          hint: "The file does not parse. Fix the syntax before committing.",
        });
      }
    }

    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};
