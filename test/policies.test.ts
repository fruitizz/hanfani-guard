import { describe, expect, it } from "vitest";
import { conventionalCommits, noCoAuthors } from "../src/policies/commits.js";
import { debugStatements, todoDetection } from "../src/policies/code.js";
import { codeDuplication } from "../src/policies/duplication.js";
import { syntaxCheck } from "../src/policies/syntax.js";
import { secretScan } from "../src/policies/security.js";
import { requiredTests } from "../src/policies/testing.js";
import { makeConfig, makeContext } from "./helpers.js";

describe("commits/conventional", () => {
  it("passes a valid conventional subject", async () => {
    const ctx = makeContext({ stage: "commit-msg", commitMessage: "feat(api): add x" });
    const r = await conventionalCommits.run(ctx);
    expect(r.status).toBe("pass");
  });

  it("fails a non-conventional subject", async () => {
    const ctx = makeContext({ stage: "commit-msg", commitMessage: "added stuff" });
    const r = await conventionalCommits.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("rejects unknown types", async () => {
    const ctx = makeContext({ stage: "commit-msg", commitMessage: "wibble: x" });
    const r = await conventionalCommits.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("exempts merge commits", async () => {
    const ctx = makeContext({ stage: "commit-msg", commitMessage: "Merge branch 'main'" });
    const r = await conventionalCommits.run(ctx);
    expect(r.status).toBe("pass");
  });
});

describe("commits/no-co-authors", () => {
  it("fails when a co-author trailer is present", async () => {
    const ctx = makeContext({
      stage: "commit-msg",
      commitMessage: "fix: y\n\nCo-authored-by: AI <ai@x.com>",
    });
    const r = await noCoAuthors.run(ctx);
    expect(r.status).toBe("fail");
  });
});

describe("code/debug-statements", () => {
  it("flags console.log as error by default", async () => {
    const ctx = makeContext({ files: { "src/a.ts": 'console.log("x")' } });
    const r = await debugStatements.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("respects hanfani-allow", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": 'console.log("x") // hanfani-allow' },
    });
    const r = await debugStatements.run(ctx);
    expect(r.status).toBe("pass");
  });
});

describe("code/todos", () => {
  it("warns on TODO markers", async () => {
    const ctx = makeContext({ files: { "src/a.ts": "// TODO: later" } });
    const r = await todoDetection.run(ctx);
    expect(r.status).toBe("warn");
  });
});

describe("security/secrets", () => {
  it("detects an AWS access key id", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": 'const k = "AKIAIOSFODNN7EXAMPLE"' },
    });
    const r = await secretScan.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("ignores env references and placeholders", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": 'const k = process.env.API_KEY || "your-key-here"' },
    });
    const r = await secretScan.run(ctx);
    expect(r.status).toBe("pass");
  });

  const providerCases: Array<[string, string]> = [
    ["GitHub fine-grained PAT", `const t = "github_pat_${"A".repeat(30)}"`],
    ["GitLab PAT", `const t = "glpat-${"a".repeat(20)}"`],
    ["OpenAI key", `const t = "sk-proj-${"a".repeat(30)}"`],
    ["Anthropic key", `const t = "sk-ant-${"a".repeat(95)}"`],
    ["npm token", `const t = "npm_${"a".repeat(36)}"`],
    ["SendGrid key", `const t = "SG.${"a".repeat(22)}.${"b".repeat(43)}"`],
    ["Slack webhook", `const u = "https://hooks.slack.com/services/T${"A".repeat(8)}/B${"C".repeat(8)}/${"z".repeat(24)}"`],
    ["Twilio SID", `const t = "AC${"a".repeat(32)}"`],
    ["Google OAuth secret", `const t = "GOCSPX-${"a".repeat(24)}"`],
    ["Stripe restricted key", `const t = "rk_live_${"a".repeat(24)}"`],
    ["credentials in URL", `const u = "postgres://admin:s3cr3tP4ss@db.internal.acme.io:5432/app"`],
  ];

  for (const [name, content] of providerCases) {
    it(`detects ${name}`, async () => {
      const ctx = makeContext({ files: { "src/a.ts": content } });
      const r = await secretScan.run(ctx);
      expect(r.status).toBe("fail");
    });
  }

  it("flags a high-entropy assigned secret with no known shape", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": 'const apiToken = "gT7xQ2vLpZ9kW4mB8nR1cE6sD3aF5hJ0"' },
    });
    const r = await secretScan.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("does not flag low-entropy or short assignments", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": 'const token = "aaaaaaaaaaaaaaaaaaaaaaaa"' },
    });
    const r = await secretScan.run(ctx);
    expect(r.status).toBe("pass");
  });

  it("respects hanfani-allow on secret lines", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": 'const k = "AKIAIOSFODNN7EXAMPLE" // hanfani-allow' },
    });
    const r = await secretScan.run(ctx);
    expect(r.status).toBe("pass");
  });
});

describe("code/duplication", () => {
  const block = [
    "function computeTotal(items) {",
    "  let total = 0;",
    "  for (const item of items) {",
    "    total = total + item.price * item.qty;",
    "    total = total - item.discountAmount;",
    "  }",
    "  return roundToCents(total);",
    "}",
  ].join("\n");

  it("flags the same block copy-pasted across two files", async () => {
    const ctx = makeContext({
      files: {
        "src/cart.ts": `${block}\n`,
        "src/checkout.ts": `${block}\n`,
      },
    });
    const r = await codeDuplication.run(ctx);
    expect(r.status).toBe("warn");
    expect(r.issues.length).toBeGreaterThan(0);
  });

  it("flags a block duplicated within a single file", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": `${block}\n\nconst gap = 1;\n\n${block}\n` },
    });
    const r = await codeDuplication.run(ctx);
    expect(r.status).toBe("warn");
  });

  it("can be raised to error", async () => {
    const config = makeConfig({ code: { duplication: "error" } });
    const ctx = makeContext({
      config,
      files: { "src/cart.ts": `${block}\n`, "src/checkout.ts": `${block}\n` },
    });
    const r = await codeDuplication.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("does not flag distinct code", async () => {
    const ctx = makeContext({
      files: {
        "src/a.ts": `${block}\n`,
        "src/b.ts": "export const answer = 42;\nexport const label = 'b';\n",
      },
    });
    const r = await codeDuplication.run(ctx);
    expect(r.status).toBe("pass");
  });

  it("respects hanfani-allow inside a duplicated block", async () => {
    const allowed = block
      .split("\n")
      .map((l) => `${l} // hanfani-allow`)
      .join("\n");
    const ctx = makeContext({
      files: { "src/a.ts": `${allowed}\n`, "src/b.ts": `${allowed}\n` },
    });
    const r = await codeDuplication.run(ctx);
    expect(r.status).toBe("pass");
  });
});

describe("code/syntax", () => {
  it("passes valid TypeScript", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": "export const add = (a: number, b: number): number => a + b;\n" },
    });
    const r = await syntaxCheck.run(ctx);
    expect(r.status).toBe("pass");
  });

  it("fails on a TypeScript parse error", async () => {
    const ctx = makeContext({
      files: { "src/a.ts": "export function broken( {\n  return 1;\n}\n" },
    });
    const r = await syntaxCheck.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("fails on an unterminated string / bad JSX", async () => {
    const ctx = makeContext({
      files: { "src/a.tsx": "export const El = () => <div>oops;\n" },
    });
    const r = await syntaxCheck.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("accepts JSX inside a .js file", async () => {
    const ctx = makeContext({
      files: { "src/a.js": "export const El = () => <div>hi</div>;\n" },
    });
    const r = await syntaxCheck.run(ctx);
    expect(r.status).toBe("pass");
  });

  it("ignores non-JS/TS files", async () => {
    const ctx = makeContext({
      files: { "src/a.py": "def f(:\n  pass\n" },
    });
    const r = await syntaxCheck.run(ctx);
    expect(r.status).toBe("pass");
  });

  it("can be downgraded to a warning", async () => {
    const config = makeConfig({ code: { syntax: "warn" } });
    const ctx = makeContext({
      config,
      files: { "src/a.ts": "const x = (;\n" },
    });
    const r = await syntaxCheck.run(ctx);
    expect(r.status).toBe("warn");
  });
});

describe("testing/required", () => {
  const config = makeConfig({ testing: { required: true } });

  it("fails when source changes without tests", async () => {
    const ctx = makeContext({ config, files: { "src/a.ts": "x" } });
    const r = await requiredTests.run(ctx);
    expect(r.status).toBe("fail");
  });

  it("passes when tests accompany source", async () => {
    const ctx = makeContext({
      config,
      files: { "src/a.ts": "x", "src/a.test.ts": "y" },
    });
    const r = await requiredTests.run(ctx);
    expect(r.status).toBe("pass");
  });
});
