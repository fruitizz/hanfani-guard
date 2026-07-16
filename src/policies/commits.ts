import { parseCommitMessage } from "../core/commit-message.js";
import type { Issue, Policy } from "../core/types.js";
import { fromIssues, pass, skip } from "../core/types.js";

export const conventionalCommits: Policy = {
  id: "commits/conventional",
  title: "Conventional Commits",
  description:
    "Requires commit subjects to follow the Conventional Commits format, " +
    "e.g. `feat(scope): add thing`.",
  stages: ["commit-msg"],
  enabled: (c) => c.commits.conventional,
  run(ctx) {
    if (!ctx.commitMessage) return skip(this, "no commit message available");
    const parsed = parseCommitMessage(ctx.commitMessage);
    const issues: Issue[] = [];
    const { commits } = ctx.config;

    if (parsed.subject.trim() === "") {
      issues.push({ level: "error", message: "Commit subject is empty." });
      return fromIssues(this, issues);
    }

    // Merge/revert/fixup commits are exempt from the format requirement.
    if (/^(Merge|Revert|fixup!|squash!)/.test(parsed.subject)) {
      return pass(this, "merge/revert/fixup commit");
    }

    if (!parsed.conventional.matched) {
      issues.push({
        level: "error",
        message: `Subject "${parsed.subject}" is not a Conventional Commit.`,
        hint: "Use `type(scope): subject`, e.g. `fix(auth): handle expired tokens`.",
      });
      return fromIssues(this, issues);
    }

    const { type, scope, subject } = parsed.conventional;
    if (type && !commits.types.includes(type)) {
      issues.push({
        level: "error",
        message: `Type "${type}" is not allowed.`,
        hint: `Allowed types: ${commits.types.join(", ")}.`,
      });
    }
    if (commits.requireScope && !scope) {
      issues.push({
        level: "error",
        message: "A scope is required, e.g. `feat(scope): ...`.",
      });
    }
    if (subject && subject[0] === subject[0]?.toUpperCase() && /[a-z]/i.test(subject[0]!)) {
      issues.push({
        level: "warning",
        message: "Subject should start with a lowercase letter.",
      });
    }
    if (subject?.endsWith(".")) {
      issues.push({
        level: "warning",
        message: "Subject should not end with a period.",
      });
    }
    if (parsed.subject.length > commits.maxSubjectLength) {
      issues.push({
        level: "warning",
        message: `Subject is ${parsed.subject.length} chars (max ${commits.maxSubjectLength}).`,
      });
    }

    return fromIssues(this, issues);
  },
};

export const noCommitBody: Policy = {
  id: "commits/no-body",
  title: "No commit body",
  description: "Blocks commit bodies when disabled in config.",
  stages: ["commit-msg"],
  enabled: (c) => c.commits.body === false,
  run(ctx) {
    if (!ctx.commitMessage) return skip(this, "no commit message available");
    const parsed = parseCommitMessage(ctx.commitMessage);
    if (parsed.body.length === 0) return pass(this);
    return fromIssues(this, [
      {
        level: "error",
        message: "Commit body is not allowed by policy.",
        hint: "Run `hanfani commit` to strip bodies automatically, or set `commits.body: true`.",
      },
    ]);
  },
};

export const noCoAuthors: Policy = {
  id: "commits/no-co-authors",
  title: "No Co-authored-by trailers",
  description:
    "Blocks `Co-authored-by:` trailers and AI tool signature lines when disabled.",
  stages: ["commit-msg"],
  enabled: (c) => c.commits.coAuthors === false || c.commits.blockSignatures,
  run(ctx) {
    if (!ctx.commitMessage) return skip(this, "no commit message available");
    const parsed = parseCommitMessage(ctx.commitMessage);
    const issues: Issue[] = [];
    const { commits } = ctx.config;

    if (!commits.coAuthors) {
      for (const t of parsed.trailers) {
        if (/^co-?authored-?by:/i.test(t)) {
          issues.push({
            level: "error",
            message: `Co-author trailer not allowed: "${t}".`,
            hint: "Run `hanfani commit` to strip it, or set `commits.coAuthors: true`.",
          });
        }
      }
    }

    if (commits.blockSignatures) {
      const sig = /generated with|🤖|\bclaude code\b|\bcursor agent\b/i;
      for (const line of [...parsed.body, ...parsed.trailers]) {
        if (sig.test(line)) {
          issues.push({
            level: "error",
            message: `Tool signature line not allowed: "${line.trim()}".`,
            hint: "Run `hanfani commit` to strip signatures automatically.",
          });
        }
      }
    }

    return fromIssues(this, issues);
  },
};
