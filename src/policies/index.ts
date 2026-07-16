import type { Policy } from "../core/types.js";
import { conventionalCommits, noCoAuthors, noCommitBody } from "./commits.js";
import { commentStyle, debugStatements, todoDetection } from "./code.js";
import { secretScan } from "./security.js";
import { requiredTests } from "./testing.js";
import { regressionGuard, requireCI, requireReadme } from "./project.js";

/** All policies shipped with Hanfani Guard, in report order. */
export const builtinPolicies: Policy[] = [
  conventionalCommits,
  noCommitBody,
  noCoAuthors,
  todoDetection,
  debugStatements,
  commentStyle,
  secretScan,
  requiredTests,
  requireCI,
  requireReadme,
  regressionGuard,
];

export function getPolicyById(id: string): Policy | undefined {
  return builtinPolicies.find((p) => p.id === id);
}

export {
  conventionalCommits,
  noCommitBody,
  noCoAuthors,
  todoDetection,
  debugStatements,
  commentStyle,
  secretScan,
  requiredTests,
  requireCI,
  requireReadme,
  regressionGuard,
};
