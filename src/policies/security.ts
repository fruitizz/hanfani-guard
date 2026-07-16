import type { Issue, Policy } from "../core/types.js";
import { fromIssues, pass } from "../core/types.js";
import { isTextFile, truncate } from "./helpers.js";

interface SecretRule {
  label: string;
  re: RegExp;
  /**
   * When true, lines that look like placeholders / env references are exempt.
   * Only the low-specificity "generic assigned secret" rule opts in; structured
   * provider tokens (AWS, GitHub, Stripe, …) are distinctive enough that they
   * should always be flagged, even inside example strings.
   */
  exemptPlaceholders?: boolean;
}

/**
 * Deterministic, high-signal secret patterns. These favour precision over
 * recall to keep false positives low in a pre-commit context.
 */
const SECRET_RULES: SecretRule[] = [
  { label: "AWS Access Key ID", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { label: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { label: "Stripe secret key", re: /\bsk_(live|test)_[0-9a-zA-Z]{16,}\b/ },
  { label: "Private key block", re: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { label: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  {
    label: "Generic assigned secret",
    re: /\b(password|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i,
    exemptPlaceholders: true,
  },
];

const PLACEHOLDER_RE =
  /(example|dummy|placeholder|changeme|your[_-]?|xxxx|<[^>]+>|\$\{|process\.env|import\.meta\.env|os\.environ)/i;

export const secretScan: Policy = {
  id: "security/secrets",
  title: "Secret scanning",
  description: "Detects hardcoded credentials and secrets in changed files.",
  stages: ["pre-commit", "check", "review", "pre-push"],
  enabled: (c) => c.security.secrets !== "off",
  async run(ctx) {
    const level = ctx.config.security.secrets === "warn" ? "warning" : "error";
    const rules = [
      ...SECRET_RULES,
      ...ctx.config.security.patterns.map((p) => ({
        label: "custom",
        re: new RegExp(p),
        exemptPlaceholders: true,
      })),
    ];

    const issues: Issue[] = [];
    for (const file of ctx.files) {
      if (!isTextFile(file.path)) continue;
      const content = await file.read();
      if (content === null || content.includes("\u0000")) continue;
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (line.includes("hanfani-allow")) continue;
        for (const rule of rules) {
          if (rule.re.test(line)) {
            // Skip obvious placeholders / env references for low-specificity rules.
            if (rule.exemptPlaceholders && PLACEHOLDER_RE.test(line)) continue;
            issues.push({
              level,
              message: `Possible ${rule.label} in code: "${truncate(line.trim(), 50)}"`,
              file: file.path,
              line: i + 1,
              hint: "Move it to an environment variable or secret manager.",
            });
            break;
          }
        }
      }
    }
    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};
