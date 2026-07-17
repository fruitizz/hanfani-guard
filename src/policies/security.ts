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
 *
 * Structured provider tokens (AWS, GitHub, Stripe, …) carry enough distinctive
 * shape that they are always flagged, even inside example strings. Only the
 * low-specificity generic rules opt into placeholder exemption.
 */
const SECRET_RULES: SecretRule[] = [
  // --- Cloud providers -----------------------------------------------------
  { label: "AWS Access Key ID", re: /\b(?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16}\b/ },
  {
    label: "AWS Secret Access Key",
    re: /\baws_?secret_?access_?key\b\s*[:=]\s*['"]?[A-Za-z0-9/+=]{40}['"]?/i,
    exemptPlaceholders: true,
  },
  {
    label: "Azure storage connection string",
    re: /\bAccountKey=[A-Za-z0-9/+=]{40,}\b/,
  },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { label: "Google OAuth client secret", re: /\bGOCSPX-[A-Za-z0-9_-]{20,}\b/ },
  {
    label: "Google service account private key id",
    re: /"private_key_id"\s*:\s*"[0-9a-f]{40}"/,
  },
  { label: "Firebase cloud messaging key", re: /\bAAAA[A-Za-z0-9_-]{7}:[A-Za-z0-9_-]{140,}\b/ },

  // --- Source hosts / CI ----------------------------------------------------
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { label: "GitHub fine-grained PAT", re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { label: "GitLab personal access token", re: /\bglpat-[A-Za-z0-9_-]{20,}\b/ },
  { label: "npm access token", re: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { label: "PyPI upload token", re: /\bpypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}\b/ },
  { label: "Doppler token", re: /\bdp\.(?:pt|st|ct|sa)\.[A-Za-z0-9]{40,}\b/ },

  // --- Payments -------------------------------------------------------------
  { label: "Stripe secret key", re: /\b[sr]k_(live|test)_[0-9a-zA-Z]{16,}\b/ },
  { label: "Square access token", re: /\b(?:sq0atp-|sq0csp-|EAAA)[A-Za-z0-9_-]{22,}\b/ },
  { label: "PayPal/Braintree token", re: /\baccess_token\$production\$[0-9a-z]{16}\$[0-9a-f]{32}\b/ },

  // --- Communications / messaging ------------------------------------------
  { label: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: "Slack webhook URL", re: /https:\/\/hooks\.slack\.com\/services\/T[A-Za-z0-9_]+\/B[A-Za-z0-9_]+\/[A-Za-z0-9]{16,}/ },
  { label: "SendGrid API key", re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/ },
  { label: "Mailgun API key", re: /\bkey-[0-9a-f]{32}\b/ },
  { label: "Twilio API key", re: /\bSK[0-9a-f]{32}\b/ },
  { label: "Twilio account SID", re: /\bAC[0-9a-f]{32}\b/ },
  { label: "Postmark server token", re: /\bpostmark[_-]?(?:server[_-]?)?token\b\s*[:=]\s*['"]?[0-9a-f-]{36}['"]?/i, exemptPlaceholders: true },
  { label: "Discord bot token", re: /\b[MNO][A-Za-z0-9_-]{23}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,}\b/ },
  { label: "Telegram bot token", re: /\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/ },

  // --- SaaS / dev tools -----------------------------------------------------
  { label: "OpenAI API key", re: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/ },
  { label: "Anthropic API key", re: /\bsk-ant-[A-Za-z0-9_-]{90,}\b/ },
  { label: "Hugging Face token", re: /\bhf_[A-Za-z0-9]{34,}\b/ },
  { label: "Shopify access token", re: /\bshp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}\b/ },
  { label: "Linear API key", re: /\blin_api_[A-Za-z0-9]{40}\b/ },
  { label: "Figma access token", re: /\bfigd_[A-Za-z0-9_-]{40,}\b/ },
  { label: "Datadog API key", re: /\bdd[ap]i_[A-Za-z0-9]{32,}\b/ },
  { label: "Databricks token", re: /\bdapi[0-9a-f]{32}\b/ },
  { label: "Postman API key", re: /\bPMAK-[A-Za-z0-9]{24}-[A-Za-z0-9]{34}\b/ },
  { label: "Cloudflare API token", re: /\bcloudflare[_-]?(?:api[_-]?)?token\b\s*[:=]\s*['"]?[A-Za-z0-9_-]{40}['"]?/i, exemptPlaceholders: true },

  // --- Generic shapes -------------------------------------------------------
  { label: "Private key block", re: /-----BEGIN (RSA |DSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { label: "JWT", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  {
    label: "Credentials in URL",
    re: /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s:@]{4,}@[^/\s]+/i,
    exemptPlaceholders: true,
  },
  {
    label: "Bearer / authorization token",
    re: /\b(authorization|bearer)\b['"]?\s*[:=]\s*['"]?(bearer\s+)?[A-Za-z0-9_.\-+/]{20,}['"]?/i,
    exemptPlaceholders: true,
  },
  {
    label: "Generic assigned secret",
    re: /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|encryption[_-]?key)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i,
    exemptPlaceholders: true,
  },
];

const PLACEHOLDER_RE =
  /(example|dummy|sample|placeholder|redacted|changeme|your[_-]?|my[_-]?secret|xxxx|\*\*\*|<[^>]+>|\$\{|process\.env|import\.meta\.env|os\.environ|getenv|env\[|System\.getenv)/i;

/**
 * Extract the quoted value assigned to a secret-like identifier. The identifier
 * is matched on a substring basis (so camelCase names like `apiToken` or
 * `clientSecret` are covered, not just snake_case) with the value captured in
 * group 2.
 */
const ASSIGNMENT_VALUE_RE =
  /(?:^|[^A-Za-z0-9_])([A-Za-z0-9_]*(?:secret|token|passwd|password|pwd|apikey|api_key|accesskey|access_key|auth|credential|privatekey|private_key|encryptionkey|encryption_key)[A-Za-z0-9_]*)\s*[:=]\s*['"]([^'"\s]{16,})['"]/i;

/**
 * Shannon entropy in bits per character. Random, high-entropy strings assigned
 * to secret-like variables are flagged even when they match no known provider
 * shape — this catches rotated or bespoke credentials.
 */
function shannonEntropy(value: string): number {
  const freq = new Map<string, number>();
  for (const ch of value) freq.set(ch, (freq.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of freq.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/** True when a secret-like assignment holds a high-entropy, non-placeholder value. */
function looksLikeHighEntropySecret(line: string): boolean {
  const m = ASSIGNMENT_VALUE_RE.exec(line);
  if (!m) return false;
  const value = m[2]!;
  if (PLACEHOLDER_RE.test(line)) return false;
  // Require both length and randomness to avoid flagging ordinary identifiers.
  return value.length >= 20 && shannonEntropy(value) >= 3.8;
}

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
        let matched = false;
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
            matched = true;
            break;
          }
        }
        // Entropy fallback: catch bespoke/rotated credentials that match no
        // known provider shape but are clearly random secrets.
        if (!matched && looksLikeHighEntropySecret(line)) {
          issues.push({
            level,
            message: `Possible hardcoded secret (high entropy) in code: "${truncate(line.trim(), 50)}"`,
            file: file.path,
            line: i + 1,
            hint: "Move it to an environment variable or secret manager.",
          });
        }
      }
    }
    return issues.length ? fromIssues(this, issues) : pass(this);
  },
};
