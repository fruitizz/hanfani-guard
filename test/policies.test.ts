import { describe, expect, it } from "vitest";
import { conventionalCommits, noCoAuthors } from "../src/policies/commits.js";
import { debugStatements, todoDetection } from "../src/policies/code.js";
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
