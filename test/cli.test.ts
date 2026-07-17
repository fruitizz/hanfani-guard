import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(here, "..", "dist", "cli.js");
const hasCli = existsSync(CLI);

function hasGit(): boolean {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

interface RunResult {
  code: number;
  stdout: string;
}

function run(args: string[], cwd?: string): RunResult {
  try {
    const stdout = execFileSync("node", [CLI, ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? 1, stdout: (e.stdout ?? "") + (e.stderr ?? "") };
  }
}

// These exercise the built binary. When `dist/` has not been built yet they
// are skipped so `npm test` still works standalone.
describe.skipIf(!hasCli)("cli (built binary)", () => {
  it("prints the version", async () => {
    const { VERSION } = await import("../src/version.js");
    const r = run(["--version"]);
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toBe(VERSION);
  });

  it("lists built-in policies", () => {
    const r = run(["policies"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("commits/conventional");
    expect(r.stdout).toContain("security/secrets");
  });

  it("errors clearly outside a git repository", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "hanfani-cli-nogit-"));
    try {
      const r = run(["-C", dir, "check"]);
      expect(r.code).toBe(1);
      expect(r.stdout.toLowerCase()).toContain("not a git repository");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Regression guard: a config that imports `@hanfani/guard/config` must load
  // even when the package is NOT installed in the target project (global/npx).
  it.skipIf(!hasGit())(
    "loads a config importing @hanfani/guard/config without a local install",
    () => {
      const dir = mkdtempSync(path.join(tmpdir(), "hanfani-cli-alias-"));
      try {
        execFileSync("git", ["init", "-q"], { cwd: dir });
        writeFileSync(
          path.join(dir, "hanfani.config.ts"),
          `import { defineConfig } from "@hanfani/guard/config";\n` +
            `export default defineConfig({ comments: { style: "strict" } });\n`,
        );
        const r = run(["-C", dir, "doctor", "--json"]);
        const parsed = JSON.parse(r.stdout) as {
          checks: { name: string; status: string }[];
        };
        const cfg = parsed.checks.find((c) => c.name === "Configuration");
        expect(cfg?.status).toBe("ok");
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});
