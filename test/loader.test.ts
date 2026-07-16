import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ConfigError, findConfigFile, loadConfig } from "../src/config/loader.js";

const created: string[] = [];
function tmp(): string {
  const d = mkdtempSync(path.join(tmpdir(), "hanfani-loader-"));
  created.push(d);
  return d;
}
afterEach(() => {
  while (created.length) rmSync(created.pop()!, { recursive: true, force: true });
});

describe("findConfigFile", () => {
  it("finds the nearest config walking up the tree", () => {
    const root = tmp();
    const cfg = path.join(root, "hanfani.config.json");
    writeFileSync(cfg, "{}");
    const nested = path.join(root, "a", "b");
    mkdirSync(nested, { recursive: true });
    expect(findConfigFile(nested, root)).toBe(cfg);
  });

  it("returns null when no config exists", () => {
    const root = tmp();
    expect(findConfigFile(root, root)).toBeNull();
  });
});

describe("loadConfig", () => {
  it("falls back to defaults when no config is present", async () => {
    const root = tmp();
    const res = await loadConfig(root, root);
    expect(res.usedDefaults).toBe(true);
    expect(res.filepath).toBeNull();
    expect(res.config.commits.conventional).toBe(true);
  });

  it("loads and validates a JSON config, merging defaults", async () => {
    const root = tmp();
    writeFileSync(
      path.join(root, "hanfani.config.json"),
      JSON.stringify({ commits: { body: true } }),
    );
    const res = await loadConfig(root, root);
    expect(res.usedDefaults).toBe(false);
    expect(res.config.commits.body).toBe(true);
    // Untouched keys keep their defaults.
    expect(res.config.commits.conventional).toBe(true);
  });

  it("loads an ESM config module via jiti", async () => {
    const root = tmp();
    writeFileSync(
      path.join(root, "hanfani.config.mjs"),
      "export default { comments: { style: 'strict' } };\n",
    );
    const res = await loadConfig(root, root);
    expect(res.config.comments.style).toBe("strict");
  });

  it("throws a ConfigError on invalid config", async () => {
    const root = tmp();
    writeFileSync(
      path.join(root, "hanfani.config.json"),
      JSON.stringify({ comments: { style: "loud" } }),
    );
    await expect(loadConfig(root, root)).rejects.toBeInstanceOf(ConfigError);
  });
});
