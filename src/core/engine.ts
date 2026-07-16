import type { HanfaniConfig } from "../config/schema.js";
import type { Policy, PolicyContext, PolicyResult, Stage } from "./types.js";

export interface EngineSummary {
  passed: number;
  failed: number;
  warned: number;
  skipped: number;
  errors: number;
  warnings: number;
  /** True when no policy failed (errors present). */
  ok: boolean;
}

export interface EngineRun {
  stage: Stage;
  results: PolicyResult[];
  summary: EngineSummary;
}

export class Engine {
  constructor(private readonly policies: Policy[]) {}

  /** Policies that are enabled and registered for the given stage. */
  selectPolicies(config: HanfaniConfig, stage: Stage): Policy[] {
    return this.policies.filter(
      (p) =>
        p.stages.includes(stage) &&
        !config.disable.includes(p.id) &&
        p.enabled(config),
    );
  }

  async run(ctx: PolicyContext): Promise<EngineRun> {
    const selected = this.selectPolicies(ctx.config, ctx.stage);
    const results: PolicyResult[] = [];

    for (const policy of selected) {
      try {
        results.push(await policy.run(ctx));
      } catch (err) {
        results.push({
          policyId: policy.id,
          title: policy.title,
          status: "fail",
          issues: [
            {
              level: "error",
              message: `Policy crashed: ${(err as Error).message}`,
            },
          ],
        });
      }
    }

    return { stage: ctx.stage, results, summary: summarize(results) };
  }
}

export function summarize(results: PolicyResult[]): EngineSummary {
  let passed = 0;
  let failed = 0;
  let warned = 0;
  let skipped = 0;
  let errors = 0;
  let warnings = 0;

  for (const r of results) {
    if (r.status === "pass") passed++;
    else if (r.status === "fail") failed++;
    else if (r.status === "warn") warned++;
    else if (r.status === "skip") skipped++;
    for (const issue of r.issues) {
      if (issue.level === "error") errors++;
      else if (issue.level === "warning") warnings++;
    }
  }

  return { passed, failed, warned, skipped, errors, warnings, ok: failed === 0 };
}
