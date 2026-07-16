import type { HanfaniConfig } from "../config/schema.js";
import type { Git } from "../git/git.js";

/** Lifecycle stages a policy can participate in. */
export type Stage = "check" | "pre-commit" | "commit-msg" | "pre-push" | "review";

export type IssueLevel = "error" | "warning" | "info";

export interface Issue {
  level: IssueLevel;
  message: string;
  /** Repository-relative file path, when the issue is file-scoped. */
  file?: string;
  /** 1-based line number, when known. */
  line?: number;
  /** A short, actionable hint on how to resolve the issue. */
  hint?: string;
}

export type PolicyStatus = "pass" | "fail" | "warn" | "skip";

export interface PolicyResult {
  policyId: string;
  title: string;
  status: PolicyStatus;
  issues: Issue[];
  /** Optional note shown for skipped/passed policies. */
  note?: string;
}

export interface FileEntry {
  /** Repository-relative path. */
  path: string;
  /** Lazily-read contents (staged version during commit, else working tree). */
  read: () => Promise<string | null>;
}

export interface PolicyContext {
  stage: Stage;
  cwd: string;
  config: HanfaniConfig;
  git: Git;
  /** Whether the repo has at least one commit. */
  hasCommits: boolean;
  /** Files relevant to this run (staged for commit stages, changed otherwise). */
  files: FileEntry[];
  /** For `commit-msg`: the proposed commit message. */
  commitMessage?: string;
  /** Whether we can automatically fix issues in this run. */
  allowFix: boolean;
}

export interface Policy {
  /** Stable, kebab-case identifier, e.g. `commits/conventional`. */
  id: string;
  /** Human-readable title. */
  title: string;
  /** Longer description of what the policy enforces. */
  description: string;
  /** Stages during which this policy runs. */
  stages: Stage[];
  /** Whether the policy is enabled given the resolved config. */
  enabled: (config: HanfaniConfig) => boolean;
  /** Execute the policy against the provided context. */
  run: (ctx: PolicyContext) => Promise<PolicyResult> | PolicyResult;
}

/** Helper to construct a passing result. */
export function pass(policy: Pick<Policy, "id" | "title">, note?: string): PolicyResult {
  return { policyId: policy.id, title: policy.title, status: "pass", issues: [], note };
}

/** Helper to construct a skipped result. */
export function skip(policy: Pick<Policy, "id" | "title">, note?: string): PolicyResult {
  return { policyId: policy.id, title: policy.title, status: "skip", issues: [], note };
}

/** Build a result whose status is derived from the issues' severities. */
export function fromIssues(
  policy: Pick<Policy, "id" | "title">,
  issues: Issue[],
  note?: string,
): PolicyResult {
  const hasError = issues.some((i) => i.level === "error");
  const hasWarn = issues.some((i) => i.level === "warning");
  const status: PolicyStatus = hasError ? "fail" : hasWarn ? "warn" : "pass";
  return { policyId: policy.id, title: policy.title, status, issues, note };
}
